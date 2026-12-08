/**
 * Deterministic natural-language date parsing for English, Roman Urdu and Urdu.
 * Used by quick add, brain dump splitting and as a fallback when AI is unavailable.
 */
import { addDays, isISODate, startOfWeek, weekdayOf, type ISODate } from "@/lib/dates";

const WEEKDAYS: Record<string, number> = {
  sunday: 0, sun: 0, itwar: 0, itwaar: 0, "اتوار": 0,
  monday: 1, mon: 1, peer: 1, pir: 1, "پیر": 1,
  tuesday: 2, tue: 2, tues: 2, mangal: 2, "منگل": 2,
  wednesday: 3, wed: 3, budh: 3, budhwar: 3, "بدھ": 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4, jumerat: 4, jumeraat: 4, "جمعرات": 4,
  friday: 5, fri: 5, jumma: 5, juma: 5, jummah: 5, "جمعہ": 5,
  saturday: 6, sat: 6, "ہفتہ": 6,
};

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

export type ParsedWhen = { date: ISODate | null; time: string | null; matches: string[] };

function nextWeekday(today: ISODate, target: number, forceNextWeek = false): ISODate {
  const wd = weekdayOf(today);
  let diff = (target - wd + 7) % 7;
  if (diff === 0) diff = forceNextWeek ? 7 : 0;
  if (forceNextWeek && diff < 7) {
    // "next friday" = the friday of next week
    const nextMonday = addDays(startOfWeek(today, 1), 7);
    return addDays(nextMonday, (target - 1 + 7) % 7);
  }
  return addDays(today, diff);
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function parseTime(text: string): { time: string | null; match: string | null } {
  const t = text.toLowerCase();
  let m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (m) {
    let h = Number(m[1]) % 12;
    if (m[3] === "pm") h += 12;
    const min = m[2] ? Number(m[2]) : 0;
    if (h < 24 && min < 60) return { time: `${pad(h)}:${pad(min)}`, match: m[0] };
  }
  m = t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m) return { time: `${pad(Number(m[1]))}:${m[2]}`, match: m[0] };
  m = t.match(/\b(\d{1,2})\s*baje\b/);
  if (m) {
    const h = Number(m[1]);
    // "3 baje" during working hours → assume afternoon for 1–7.
    const hour = h >= 1 && h <= 7 ? h + 12 : h;
    if (hour < 24) return { time: `${pad(hour)}:00`, match: m[0] };
  }
  return { time: null, match: null };
}

export function parseWhen(text: string, today: ISODate): ParsedWhen {
  const lower = ` ${text.toLowerCase()} `;
  const matches: string[] = [];
  let date: ISODate | null = null;

  const tryRe = (re: RegExp, fn: (m: RegExpMatchArray) => ISODate | null) => {
    if (date) return;
    const m = lower.match(re);
    if (m) {
      const d = fn(m);
      if (d) {
        date = d;
        matches.push(m[0].trim());
      }
    }
  };

  tryRe(/\b(\d{4}-\d{2}-\d{2})\b/, (m) => (isISODate(m[1]) ? m[1] : null));
  tryRe(/\b(day after tomorrow|parson|parso|parsun)\b|پرسوں/, () => addDays(today, 2));
  tryRe(/\b(today|tonight|aaj|aj|abhi)\b|آج/, () => today);
  tryRe(/\b(tomorrow|tmrw|kal|kl)\b|کل/, () => addDays(today, 1));
  tryRe(/\b(?:in|within)\s+(\d{1,2})\s+days?\b|\b(\d{1,2})\s+din\s+(?:mein|me|main)\b/, (m) => addDays(today, Number(m[1] ?? m[2])));
  tryRe(/\b(next week|agle hafte|agla hafta|agle week|next hafte)\b|اگلے ہفتے/, () => addDays(startOfWeek(today, 1), 7));
  tryRe(/\b(this week|is hafte|iss hafte|is week)\b|اس ہفتے/, () => addDays(startOfWeek(today, 1), 4));
  tryRe(/\b(end of (?:the )?month|mahine ke end|month end)\b/, () => {
    const [y, mo] = today.split("-").map(Number);
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return `${y}-${pad(mo)}-${pad(last)}`;
  });
  // next <weekday>
  tryRe(/\bnext\s+([a-z]+)\b|\bagle\s+([a-z]+)\b/, (m) => {
    const key = (m[1] ?? m[2]) as string;
    return key in WEEKDAYS ? nextWeekday(today, WEEKDAYS[key], true) : null;
  });
  // weekday (English / Roman Urdu / Urdu)
  if (!date) {
    for (const [word, wd] of Object.entries(WEEKDAYS)) {
      const isAscii = /^[a-z]+$/.test(word);
      const re = isAscii ? new RegExp(`\\b${word}\\b`) : new RegExp(word);
      const m = lower.match(re);
      if (m && (word.length > 3 || !isAscii)) {
        date = nextWeekday(today, wd);
        matches.push(m[0].trim());
        break;
      }
    }
  }
  // 15 dec / dec 15 / 15/12
  tryRe(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/, (m) => monthDay(today, Number(m[1]), MONTHS[m[2]]));
  tryRe(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/, (m) => monthDay(today, Number(m[2]), MONTHS[m[1]]));
  tryRe(/\b(\d{1,2})\/(\d{1,2})\b/, (m) => monthDay(today, Number(m[1]), Number(m[2])));

  const t = parseTime(text);
  if (t.match) matches.push(t.match);
  return { date, time: t.time, matches };
}

function monthDay(today: ISODate, day: number, month: number): ISODate | null {
  if (!month || day < 1 || day > 31) return null;
  const year = Number(today.slice(0, 4));
  let candidate = `${year}-${pad(month)}-${pad(day)}`;
  if (!isISODate(candidate)) return null;
  if (candidate < addDays(today, -60)) candidate = `${year + 1}-${pad(month)}-${pad(day)}`;
  return candidate;
}
