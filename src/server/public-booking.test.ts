import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { startApp } from "./test-helpers.ts";
import { dayName, fitsOpeningHours, hoursOn } from "./opening-hours.ts";

const salon = JSON.parse(readFileSync(new URL("../salon.json", import.meta.url), "utf8")) as {
  opening_hours: Record<string, string>;
  hair_colours: { name: string; hex: string }[];
};

// The public booking page: customers book without the owner password, inside the salon's
// opening hours from src/salon.json, and never see another customer's details.

type Service = { id: number; name: string; duration: number; price: number };
type Call = (method: string, path: string, body?: object) => Promise<{ status: number; body: any }>;

/** The next date whose weekday is `target` (0 = Sunday), always in the future. */
function nextWeekday(target: number): string {
  const d = new Date();
  const delta = ((target - d.getUTCDay() + 7) % 7) || 7;
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

async function serviceNamed(call: Call, name: string): Promise<Service> {
  const res = await call("GET", "/api/public/booking-info");
  const found = (res.body.services as Service[]).find((s) => s.name === name);
  assert.ok(found, `${name} is one of the salon's services`);
  return found;
}

test("opening hours come from salon.json, per weekday", () => {
  assert.equal(dayName("2026-09-14"), "Monday");
  assert.equal(dayName("2026-09-13"), "Sunday");
  assert.equal(dayName("2026-02-30"), null, "a date that does not exist");
  assert.equal(dayName("14-09-2026"), null);
  assert.deepEqual(hoursOn(salon.opening_hours, "2026-09-14"), { open: 480, close: 1320 }, "Monday 8:00-22:00");
  assert.deepEqual(hoursOn(salon.opening_hours, "2026-09-13"), { open: 480, close: 960 }, "Sunday 8:00-16:00");
  assert.equal(fitsOpeningHours(salon.opening_hours, "2026-09-14", 480, 90), true);
  assert.equal(fitsOpeningHours(salon.opening_hours, "2026-09-14", 465, 90), false, "starts before opening");
  assert.equal(fitsOpeningHours(salon.opening_hours, "2026-09-14", 1260, 90), false, "ends after closing");
});

test("a customer sees the services and free times without signing in", async (t) => {
  const { guest } = await startApp(t);
  const date = nextWeekday(1);

  const res = await guest("GET", `/api/public/booking-info?date=${date}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.hours, { open: "08:00", close: "22:00" });

  const names = (res.body.services as Service[]).map((s) => s.name);
  for (const name of ["Perm", "Bleach", "Extensions", "Haircut"]) {
    assert.ok(names.includes(name), `${name} is on the booking page`);
  }
  assert.ok(!JSON.stringify(res.body).includes("Test Customer"), "no customer names on a public page");

  const perm = await serviceNamed(guest, "Perm");
  const info = await guest("GET", `/api/public/booking-info?date=${date}&service_id=${perm.id}`);
  assert.ok(info.body.slots.includes("08:00"));
  assert.ok(!info.body.slots.includes("21:00"), "a 90-minute perm cannot start at 21:00: it would run past 22:00");
  assert.ok(info.body.slots.length > 0);
});

test("a booking inside opening hours is created, with a staff member and the service price", async (t) => {
  const { guest, db } = await startApp(t);
  const date = nextWeekday(1);
  const perm = await serviceNamed(guest, "Perm");

  const booked = await guest("POST", "/api/public/bookings", {
    service_id: perm.id, scheduled_date: date, start_time: "10:00",
    name: "Test Customer E", email: "test.e@example.com", phone: "555-0105",
  });
  assert.equal(booked.status, 201);
  assert.match(booked.body.appointment.identifier, /^APT-\d+$/);
  assert.equal(booked.body.appointment.end_time, "11:30");
  assert.equal(booked.body.appointment.total_price, perm.price);
  assert.equal(booked.body.appointment.hair_colour, "", "a perm does not ask for a dye");

  const row = db.prepare(
    `SELECT a.staff_id, cl.email FROM appointments a JOIN clients cl ON cl.id = a.client_id WHERE a.identifier = ?`,
  ).get(booked.body.appointment.identifier) as { staff_id: number | null; email: string } | undefined;
  assert.ok(row?.staff_id, "a staff member is assigned");
  assert.equal(row?.email, "test.e@example.com");
});

test("a time that is taken is refused for the booking and back-to-back is allowed", async (t) => {
  const { guest, db } = await startApp(t);
  db.exec("UPDATE staff SET active = 0 WHERE id != 1");
  const date = nextWeekday(1);
  const perm = await serviceNamed(guest, "Perm");
  const book = (start_time: string, name = "Test Customer F") => guest("POST", "/api/public/bookings", {
    service_id: perm.id, scheduled_date: date, start_time, name, email: "test.f@example.com", phone: "555-0106",
  });

  assert.equal((await book("10:00")).status, 201);
  const taken = await book("10:00");
  assert.equal(taken.status, 409);
  assert.match(taken.body.error, /already taken/i);
  assert.equal((await book("11:30")).status, 201, "the next client sits down when the last one gets up");
});

test("bookings outside opening hours are refused, including on Sunday", async (t) => {
  const { guest } = await startApp(t);
  const perm = await serviceNamed(guest, "Perm");
  const book = (scheduled_date: string, start_time: string) => guest("POST", "/api/public/bookings", {
    service_id: perm.id, scheduled_date, start_time, name: "Test Customer G", email: "test.g@example.com",
  });

  assert.equal((await book(nextWeekday(1), "07:00")).status, 400, "before the salon opens");
  assert.equal((await book(nextWeekday(1), "21:00")).status, 400, "would run past closing time");
  assert.equal((await book(nextWeekday(0), "15:00")).status, 400, "Sunday closes at 4:00 PM");
  assert.equal((await book(nextWeekday(0), "08:00")).status, 201, "Sunday opens at 8:00 AM");
});

test("a dye service needs one of the salon's colours, and the choice is saved", async (t) => {
  const { guest, db } = await startApp(t);
  const date = nextWeekday(1);
  const services = (await guest("GET", `/api/public/booking-info?date=${date}`)).body.services as (Service & { colour_choice: number })[];
  const bleach = services.find((s) => s.name === "Bleach");
  const haircut = services.find((s) => s.name === "Haircut");
  assert.equal(bleach?.colour_choice, 1, "bleach asks for a colour");
  assert.equal(haircut?.colour_choice, 0, "a haircut does not");

  const book = (patch: object) => guest("POST", "/api/public/bookings", {
    service_id: bleach!.id, scheduled_date: date, start_time: "10:00",
    name: "Test Customer I", email: "test.i@example.com", ...patch,
  });

  const missing = await book({});
  assert.equal(missing.status, 400);
  assert.match(missing.body.error, /Choose a hair colour/i);

  const unknown = await book({ hair_colour: "Neon Green" });
  assert.equal(unknown.status, 400, "only the salon's own dyes are accepted");

  const dye = salon.hair_colours[2].name;
  const booked = await book({ hair_colour: dye });
  assert.equal(booked.status, 201);
  assert.equal(booked.body.appointment.hair_colour, dye);
  const row = db.prepare("SELECT hair_colour FROM appointments WHERE identifier = ?")
    .get(booked.body.appointment.identifier) as { hair_colour: string } | undefined;
  assert.equal(row?.hair_colour, dye);
});

test("a day in the past is refused", async (t) => {
  const { guest } = await startApp(t);
  const perm = await serviceNamed(guest, "Perm");
  const res = await guest("POST", "/api/public/bookings", {
    service_id: perm.id, scheduled_date: "2020-01-06", start_time: "10:00", name: "Test Customer H",
  });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /passed/i);
});
