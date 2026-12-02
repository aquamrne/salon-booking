/**
 * The salon's opening hours, as the salon.json lines look: { Monday: "08:00-22:00", Sunday: "08:00-16:00" }.
 * Times become minutes from midnight so they compare with the booking maths in scheduling.ts.
 */

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export type WeeklyHours = Record<string, string>;
export type OpenHours = { open: number; close: number };

/** "2026-09-14" -> "Monday". Null when the string is not a real YYYY-MM-DD date. */
export function dayName(date: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  return DAYS[parsed.getUTCDay()];
}

/** The hours the salon is open on that date, in minutes from midnight; null when closed. */
export function hoursOn(schedule: WeeklyHours, date: string): OpenHours | null {
  const day = dayName(date);
  if (!day) return null;
  const value = schedule[day] ?? "closed";
  const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const open = Number(m[1]) * 60 + Number(m[2]);
  const close = Number(m[3]) * 60 + Number(m[4]);
  return close > open ? { open, close } : null;
}

/** Could a service of `duration` minutes start at `start` on `date`, inside opening hours? */
export function fitsOpeningHours(schedule: WeeklyHours, date: string, start: number, duration: number): boolean {
  const hours = hoursOn(schedule, date);
  if (!hours || duration <= 0) return false;
  return start >= hours.open && start + duration <= hours.close;
}
