/**
 * Minimal RFC 5545 (iCalendar) writer for the private subscription feed. Pure and tested.
 * All-day items remind at 09:00 on the day; timed items 15 minutes before.
 */
import { addDays, zonedToInstant, type ISODate } from "@/lib/dates";

export type FeedItem = {
  uid: string;
  title: string;
  description?: string | null;
  url?: string | null;
  location?: string | null;
  /** All-day item on a local date… */
  date?: ISODate;
  /** …or a timed item. */
  start?: Date;
  end?: Date | null;
  remind?: boolean;
};

export function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Fold lines longer than 75 octets (UTF-8 safe), continuation lines start with a space. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74;
    if (curBytes + b > limit) {
      out.push(cur);
      cur = "";
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  if (cur) out.push(cur);
  return out.join("\r\n ");
}

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const dateValue = (d: ISODate) => d.replace(/-/g, "");

export function timedFromLocal(date: ISODate, time: string, tz: string): Date {
  return zonedToInstant(date, time, tz);
}

export function buildIcs(items: FeedItem[], opts: { name: string; tz: string; now?: Date }): string {
  const now = opts.now ?? new Date();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Founder OS//Calendar feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(opts.name)}`,
    `X-WR-TIMEZONE:${opts.tz}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const it of items) {
    lines.push("BEGIN:VEVENT", `UID:${it.uid}`, `DTSTAMP:${utc(now)}`, `SUMMARY:${escapeText(it.title)}`);
    if (it.date) {
      lines.push(`DTSTART;VALUE=DATE:${dateValue(it.date)}`, `DTEND;VALUE=DATE:${dateValue(addDays(it.date, 1))}`, "TRANSP:TRANSPARENT");
    } else if (it.start) {
      const end = it.end && it.end > it.start ? it.end : new Date(it.start.getTime() + 30 * 60_000);
      lines.push(`DTSTART:${utc(it.start)}`, `DTEND:${utc(end)}`);
    } else continue;
    if (it.description) lines.push(`DESCRIPTION:${escapeText(it.description)}`);
    if (it.location) lines.push(`LOCATION:${escapeText(it.location)}`);
    if (it.url) lines.push(`URL:${it.url}`);
    if (it.remind !== false) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(it.title)}`, it.date ? "TRIGGER;RELATED=START:PT9H" : "TRIGGER:-PT15M", "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
