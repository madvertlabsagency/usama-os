import { addDays, type ISODate } from "@/lib/dates";

/** Spaced-revision intervals in days, by how many times a concept has been revised. */
export const REVISION_INTERVALS = [1, 3, 7, 14, 30, 60, 120];

/**
 * Next revision date. Low understanding (1–2) restarts the short cycle; 3 keeps the step;
 * 4–5 moves one step further. Deterministic and explainable.
 */
export function nextRevision(today: ISODate, revisionCount: number, understanding: number): ISODate {
  const step = Math.max(0, Math.min(REVISION_INTERVALS.length - 1, revisionCount - 1));
  const idx = understanding <= 2 ? 0 : understanding === 3 ? step : Math.min(REVISION_INTERVALS.length - 1, step + 1);
  return addDays(today, REVISION_INTERVALS[idx]);
}
