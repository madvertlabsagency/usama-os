import { describe, expect, it } from "vitest";
import { buildIcs, escapeText, foldLine, timedFromLocal } from "@/lib/calendar/ics";

describe("calendar feed (.ics)", () => {
  const now = new Date("2026-12-08T07:00:00Z");
  it("writes all-day items with a 9:00 reminder and timed items 15 minutes before", () => {
    const ics = buildIcs(
      [
        { uid: "task-1@founder-os", title: "Confirm PVC pricing · Markhor Patches", date: "2026-12-09" },
        { uid: "task-2@founder-os", title: "Client call", start: timedFromLocal("2026-12-10", "15:30", "Asia/Karachi") },
      ],
      { name: "Founder OS", tz: "Asia/Karachi", now },
    );
    expect(ics).toContain("DTSTART;VALUE=DATE:20261209");
    expect(ics).toContain("DTEND;VALUE=DATE:20261210");
    expect(ics).toContain("TRIGGER;RELATED=START:PT9H");
    expect(ics).toContain("DTSTART:20261210T103000Z"); // 15:30 Karachi = 10:30 UTC
    expect(ics).toContain("TRIGGER:-PT15M");
    expect(ics.split("BEGIN:VEVENT")).toHaveLength(3);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("escapes special characters and folds long lines without breaking Urdu text", () => {
    const bs = "\\";
    expect(escapeText("a,b;c\nd\\e")).toBe(`a${bs},b${bs};c${bs}nd${bs}${bs}e`);
    const long = "SUMMARY:" + "مارخور پیچز ".repeat(20);
    const folded = foldLine(long);
    for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n ").join("")).toBe(long);
  });
});
