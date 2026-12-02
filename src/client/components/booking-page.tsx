import { useEffect, useState } from "preact/hooks";
import salon from "../../salon.json";
import { openingHoursText, twelveHour } from "../lib/opening-hours";
import { today } from "@/lib/dates";
import { api, ApiError } from "../api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The customer's booking page (/book). No owner password, no dashboard: pick a service,
 * a day and a free time, then leave a name. Times come from /api/public/booking-info, which
 * only knows the salon's opening hours and when each staff member is already taken.
 */

type PublicService = { id: number; name: string; duration: number; price: number; colour_choice: number };
type BookingInfo = {
  date: string;
  hours: { open: string; close: string } | null;
  services: PublicService[];
  slots: string[];
};
type Confirmation = {
  identifier: string;
  service_name: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  total_price: number;
  hair_colour: string;
};

const money = (amount: number) => `$${amount.toFixed(2)}`;

export function BookingPage() {
  const [services, setServices] = useState<PublicService[]>([]);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [date, setDate] = useState(today());
  const [info, setInfo] = useState<BookingInfo | null>(null);
  const [startTime, setStartTime] = useState<string | null>(null);
  const [colour, setColour] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [confirmed, setConfirmed] = useState<Confirmation | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const query = new URLSearchParams({ date });
    if (serviceId) query.set("service_id", String(serviceId));
    api<BookingInfo>("GET", `/api/public/booking-info?${query.toString()}`)
      .then((data) => {
        if (cancelled) return;
        setInfo(data);
        setServices(data.services);
        setStartTime(null);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof ApiError ? e.message : "Could not load the times");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [date, serviceId, refresh]);

  const book = async (event: Event) => {
    event.preventDefault();
    if (!serviceId || !startTime) {
      setError("Pick a service and a time first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ appointment: Confirmation }>("POST", "/api/public/bookings", {
        service_id: serviceId,
        scheduled_date: date,
        start_time: startTime,
        name,
        email,
        phone,
        hair_colour: colour || undefined,
      });
      setConfirmed(result.appointment);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not book that time");
      setRefresh((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  if (confirmed) {
    return (
      <main className="mx-auto w-full max-w-2xl p-4 sm:p-6">
        <div className="rounded-xl border bg-card p-6">
          <h1 className="text-2xl font-bold tracking-tight">You're booked!</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your booking number is <strong className="text-foreground">{confirmed.identifier}</strong>.
          </p>
          <dl className="mt-4 space-y-1 text-sm">
            <div className="font-medium">{confirmed.service_name}</div>
            <div>{confirmed.scheduled_date} · {twelveHour(confirmed.start_time)} to {twelveHour(confirmed.end_time)}</div>
            {confirmed.hair_colour && <div className="text-muted-foreground">Hair colour: {confirmed.hair_colour}</div>}
            <div className="text-muted-foreground">{money(confirmed.total_price)}</div>
          </dl>
          <Button
            className="mt-6 min-h-11"
            onClick={() => {
              setConfirmed(null);
              setName("");
              setEmail("");
              setPhone("");
              setColour("");
            }}
          >
            Book another appointment
          </Button>
        </div>
      </main>
    );
  }

  const slots = info?.slots ?? [];
  const selected = services.find((service) => service.id === serviceId);

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="salon-name text-3xl font-bold tracking-tight">{salon.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{salon.who}</p>
        <p className="text-sm text-muted-foreground">Open: {openingHoursText(salon.opening_hours)}</p>
      </header>

      {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      <section aria-labelledby="step-service">
        <h2 id="step-service" className="text-lg font-semibold">1. Pick a service</h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {services.map((service) => (
            <button
              key={service.id}
              type="button"
              aria-pressed={serviceId === service.id}
              onClick={() => { setServiceId(service.id); setColour(""); }}
              className={cn(
                "min-h-11 rounded-md border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                serviceId === service.id ? "border-primary bg-secondary" : "bg-card hover:bg-secondary/50",
              )}
            >
              <span className="block font-medium">{service.name}</span>
              <span className="block text-sm text-muted-foreground">{service.duration} min · {money(service.price)}</span>
            </button>
          ))}
        </div>
      </section>

      {selected?.colour_choice === 1 && (
        <section aria-labelledby="step-colour">
          <h2 id="step-colour" className="text-lg font-semibold">Pick your hair colour</h2>
          <p className="mt-1 text-sm text-muted-foreground">The dyes we have in the salon for your {selected.name.toLowerCase()}.</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {salon.hair_colours.map((dye) => (
              <button
                key={dye.name}
                type="button"
                aria-pressed={colour === dye.name}
                onClick={() => setColour(dye.name)}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-md border px-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  colour === dye.name ? "border-primary bg-secondary" : "bg-card hover:bg-secondary/50",
                )}
              >
                <span className="h-5 w-5 shrink-0 rounded-full border border-border" style={{ backgroundColor: dye.hex }} aria-hidden="true" />
                {dye.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="step-day">
        <h2 id="step-day" className="text-lg font-semibold">2. Pick a day</h2>
        <label htmlFor="booking-date" className="mt-2 block text-sm font-medium">Day</label>
        <input
          id="booking-date"
          type="date"
          min={today()}
          value={date}
          onInput={(e) => setDate((e.target as HTMLInputElement).value)}
          className="mt-1 min-h-11 w-full rounded-md border bg-card px-3 text-sm"
        />
      </section>

      <section aria-labelledby="step-time">
        <h2 id="step-time" className="text-lg font-semibold">3. Pick a time</h2>
        {!serviceId ? (
          <p className="mt-2 text-sm text-muted-foreground">Pick a service above to see the free times.</p>
        ) : loading ? (
          <p className="mt-2 text-sm text-muted-foreground">Loading times…</p>
        ) : info?.hours === null ? (
          <p className="mt-2 text-sm text-muted-foreground">The salon is closed that day. Pick another day.</p>
        ) : slots.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No free times that day. Try another day.</p>
        ) : (
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {slots.map((slot) => (
              <button
                key={slot}
                type="button"
                aria-pressed={startTime === slot}
                onClick={() => setStartTime(slot)}
                className={cn(
                  "min-h-11 rounded-md border text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  startTime === slot ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-secondary/50",
                )}
              >
                {twelveHour(slot)}
              </button>
            ))}
          </div>
        )}
      </section>

      <form onSubmit={book} className="space-y-3">
        <h2 className="text-lg font-semibold">4. Your details</h2>
        <div>
          <label htmlFor="booking-name" className="block text-sm font-medium">Name</label>
          <input
            id="booking-name"
            required
            value={name}
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
            className="mt-1 min-h-11 w-full rounded-md border bg-card px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="booking-email" className="block text-sm font-medium">Email</label>
          <input
            id="booking-email"
            type="email"
            value={email}
            onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
            className="mt-1 min-h-11 w-full rounded-md border bg-card px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="booking-phone" className="block text-sm font-medium">Phone</label>
          <input
            id="booking-phone"
            type="tel"
            value={phone}
            onInput={(e) => setPhone((e.target as HTMLInputElement).value)}
            className="mt-1 min-h-11 w-full rounded-md border bg-card px-3 text-sm"
          />
        </div>
        <Button
          type="submit"
          className="min-h-11 w-full"
          disabled={busy || !serviceId || !startTime || (selected?.colour_choice === 1 && !colour)}
        >
          {busy ? "Booking…" : "Book appointment"}
        </Button>
      </form>
    </main>
  );
}
