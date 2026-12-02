/**
 * Opening hours from src/salon.json as one short line for a phone screen, in the times a customer
 * reads on the salon door ("8:00 AM to 10:00 PM").
 * Days next to each other with the same hours are joined:
 * "Mon–Sat 8:00 AM to 10:00 PM · Sun closed".
 */

/** "08:00" -> "8:00 AM", "22:00" -> "10:00 PM", "00:00" -> "12:00 AM", "12:00" -> "12:00 PM". */
export function twelveHour(time: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m) return time.trim();
  const hour = Number(m[1]);
  const suffix = hour < 12 ? "AM" : "PM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${m[2]} ${suffix}`;
}

/** "08:00-22:00" -> "8:00 AM to 10:00 PM"; anything else (for example "closed") is kept as it is. */
function hoursLabel(value: string): string {
  const [start, end] = value.split("-").map((part) => part.trim());
  if (!start || !end) return value.trim();
  return `${twelveHour(start)} to ${twelveHour(end)}`;
}

export function openingHoursText(hours: Record<string, string>): string {
  const groups: { first: string; last: string; hours: string }[] = [];
  for (const [day, value] of Object.entries(hours)) {
    const short = day.slice(0, 3);
    const prev = groups[groups.length - 1];
    if (prev && prev.hours === value) prev.last = short;
    else groups.push({ first: short, last: short, hours: value });
  }
  return groups
    .map((g) => `${g.first === g.last ? g.first : `${g.first}–${g.last}`} ${hoursLabel(g.hours)}`)
    .join(" · ");
}
