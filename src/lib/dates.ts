/**
 * Calendar-date helpers. Plain dates are ISO strings (YYYY-MM-DD) and all arithmetic is
 * done in UTC on those strings, so results never drift with server timezone.
 * "Today" is always computed in the founder's timezone (default Asia/Karachi).
 */
export const DEFAULT_TZ = "Asia/Karachi";

export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, "0");

export function toISODate(d: Date): ISODate {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function isISODate(s: unknown): s is ISODate {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseISODate(s).getTime());
}

/** Wall-clock parts of an instant in a timezone. */
export function zonedParts(instant: Date, tz = DEFAULT_TZ) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const parts = Object.fromEntries(fmt.formatToParts(instant).map((p) => [p.type, p.value]));
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: `${parts.year}-${parts.month}-${parts.day}` as ISODate,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: weekdayMap[parts.weekday as string] ?? 0,
  };
}

export function todayISO(tz = DEFAULT_TZ, now = new Date()): ISODate {
  return zonedParts(now, tz).date;
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = parseISODate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return toISODate(d);
}

export function addMonths(date: ISODate, months: number): ISODate {
  const d = parseISODate(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toISODate(d);
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(date: ISODate): number {
  return parseISODate(date).getUTCDay();
}

/** Start of the week containing `date` (default Monday). */
export function startOfWeek(date: ISODate, weekStartsOn = 1): ISODate {
  const wd = weekdayOf(date);
  const diff = (wd - weekStartsOn + 7) % 7;
  return addDays(date, -diff);
}

export function startOfMonth(date: ISODate): ISODate {
  return `${date.slice(0, 7)}-01`;
}

export function endOfMonth(date: ISODate): ISODate {
  return addDays(addMonths(startOfMonth(date), 1), -1);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseISODate(a).getTime() - parseISODate(b).getTime()) / 86400000);
}

export function daysBetweenInstants(later: Date, earlier: Date, tz = DEFAULT_TZ): number {
  return diffDays(todayISO(tz, later), todayISO(tz, earlier));
}

export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(date: ISODate | null | undefined, opts: { weekday?: boolean; year?: boolean } = {}): string {
  if (!date) return "Not set";
  const d = parseISODate(date);
  const base = `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
  const withYear = opts.year ? `${base} ${d.getUTCFullYear()}` : base;
  return opts.weekday ? `${WEEKDAYS_SHORT[d.getUTCDay()]}, ${withYear}` : withYear;
}

/** Human relative label relative to `today`: Today, Tomorrow, Yesterday, in 3d, 2d overdue… */
export function relativeDay(date: ISODate | null | undefined, today: ISODate): string {
  if (!date) return "No date";
  const n = diffDays(date, today);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  if (n > 1 && n < 7) return WEEKDAYS_SHORT[weekdayOf(date)];
  if (n < 0) return `${-n}d overdue`;
  return formatDate(date);
}

export function formatInstant(instant: Date | string | null | undefined, tz = DEFAULT_TZ): string {
  if (!instant) return "Never";
  const d = typeof instant === "string" ? new Date(instant) : instant;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function timeAgo(instant: Date | string | null | undefined, now = new Date()): string {
  if (!instant) return "Never";
  const d = typeof instant === "string" ? new Date(instant) : instant;
  const s = Math.max(0, Math.round((now.getTime() - d.getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  return `${months}mo ago`;
}

/** Convert a wall-clock date+time in `tz` to a UTC instant. Handles fixed offsets and DST. */
export function zonedToInstant(date: ISODate, time: string, tz = DEFAULT_TZ): Date {
  const [h, m] = time.split(":").map(Number);
  const guess = new Date(`${date}T${pad(h)}:${pad(m)}:00Z`);
  // Find the offset of tz at the guess instant and correct (two passes for DST edges).
  let instant = guess;
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(instant, tz);
    const asUTC = Date.UTC(
      Number(p.date.slice(0, 4)),
      Number(p.date.slice(5, 7)) - 1,
      Number(p.date.slice(8, 10)),
      p.hour,
      p.minute,
    );
    const offset = asUTC - instant.getTime();
    instant = new Date(guess.getTime() - offset);
  }
  return instant;
}

export function greeting(hour: number): string {
  if (hour < 5) return "Working late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function minutesLabel(minutes: number | null | undefined): string {
  if (!minutes) return "0m";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
