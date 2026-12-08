import { addDays, parseISODate, todayISO, weekdayOf, zonedToInstant } from "@/lib/dates";

export type ScheduleSpec = {
  timeOfDay: string; // HH:MM in `timezone`
  daysOfWeek: number[]; // 0=Sun..6=Sat
  dayOfMonth: number | null;
  timezone: string;
};

/** Next instant strictly after `after` when a job with this schedule should run. */
export function computeNextRun(spec: ScheduleSpec, after: Date): Date {
  const start = todayISO(spec.timezone, after);
  for (let i = 0; i < 400; i++) {
    const day = addDays(start, i);
    if (spec.dayOfMonth) {
      if (parseISODate(day).getUTCDate() !== spec.dayOfMonth) continue;
    } else if (!spec.daysOfWeek.includes(weekdayOf(day))) {
      continue;
    }
    const at = zonedToInstant(day, spec.timeOfDay, spec.timezone);
    if (at.getTime() > after.getTime()) return at;
  }
  return new Date(after.getTime() + 86400_000);
}

/** Is `now` inside quiet hours (HH:MM–HH:MM, may wrap midnight) in `tz`? */
export function inQuietHours(start: string, end: string, hour: number, minute: number): boolean {
  const toMin = (s: string) => {
    const [h, m] = s.split(":").map(Number);
    return h * 60 + m;
  };
  const s = toMin(start);
  const e = toMin(end);
  const n = hour * 60 + minute;
  if (s === e) return false;
  return s < e ? n >= s && n < e : n >= s || n < e;
}
