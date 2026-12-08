import { and, eq, gte, isNull, lte, notInArray } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { businesses, calendarEvents, milestones, tasks } from "@/db/schema";
import { buildIcs, timedFromLocal, type FeedItem } from "@/lib/calendar/ics";
import { addDays, todayISO, zonedToInstant } from "@/lib/dates";

const CONFIDENTIAL_TITLE = "Confidential client work";

/** Builds the .ics feed: open tasks with due dates, open milestones, and calendar events (−14 … +180 days). */
export async function buildCalendarFeed(tx: Tx, ownerId: string, opts: { tz: string; includeConfidential: boolean; baseUrl: string | null; now?: Date }) {
  const now = opts.now ?? new Date();
  const today = todayISO(opts.tz, now);
  const from = addDays(today, -14);
  const to = addDays(today, 180);

  const bizRows = await tx.select({ id: businesses.id, name: businesses.name, slug: businesses.slug, conf: businesses.isConfidential }).from(businesses).where(eq(businesses.ownerId, ownerId));
  const biz = new Map(bizRows.map((b) => [b.id, b]));
  const label = (businessId: string | null, title: string) => {
    const b = businessId ? biz.get(businessId) : undefined;
    if (b?.conf && !opts.includeConfidential) return { title: CONFIDENTIAL_TITLE, hidden: true, b };
    return { title: b ? `${title} · ${b.name}` : title, hidden: false, b };
  };
  const link = (path: string) => (opts.baseUrl ? `${opts.baseUrl.replace(/\/$/, "")}${path}` : null);

  const [taskRows, msRows, evRows] = await Promise.all([
    tx
      .select()
      .from(tasks)
      .where(and(eq(tasks.ownerId, ownerId), isNull(tasks.deletedAt), notInArray(tasks.status, ["completed", "cancelled"]), gte(tasks.dueDate, from), lte(tasks.dueDate, to))),
    tx
      .select()
      .from(milestones)
      .where(and(eq(milestones.ownerId, ownerId), isNull(milestones.deletedAt), notInArray(milestones.status, ["achieved", "cancelled", "missed"]), gte(milestones.dueDate, from), lte(milestones.dueDate, to))),
    tx
      .select()
      .from(calendarEvents)
      .where(and(eq(calendarEvents.ownerId, ownerId), isNull(calendarEvents.deletedAt), gte(calendarEvents.startsAt, zonedToInstant(from, "00:00", opts.tz)), lte(calendarEvents.startsAt, zonedToInstant(to, "23:59", opts.tz)))),
  ]);

  const items: FeedItem[] = [];
  for (const t of taskRows) {
    if (!t.dueDate) continue;
    const l = label(t.businessId, t.title);
    const timed = t.dueTime && /^\d{1,2}:\d{2}$/.test(t.dueTime);
    items.push({
      uid: `task-${t.id}@founder-os`,
      title: l.title,
      description: l.hidden ? null : "Task due — open Founder OS to update it.",
      url: l.hidden ? null : link(`/tasks?task=${t.id}`),
      ...(timed ? { start: timedFromLocal(t.dueDate, t.dueTime!, opts.tz) } : { date: t.dueDate }),
    });
  }
  for (const m of msRows) {
    if (!m.dueDate) continue;
    const l = label(m.businessId, `Milestone: ${m.title}`);
    items.push({ uid: `milestone-${m.id}@founder-os`, title: l.title, date: m.dueDate, url: l.hidden || !l.b ? null : link(`/b/${l.b.slug}/milestones`) });
  }
  for (const e of evRows) {
    const l = label(e.businessId, e.title);
    if (e.allDay) items.push({ uid: `event-${e.id}@founder-os`, title: l.title, date: todayISO(opts.tz, e.startsAt), location: l.hidden ? null : e.location });
    else items.push({ uid: `event-${e.id}@founder-os`, title: l.title, start: e.startsAt, end: e.endsAt, location: l.hidden ? null : e.location, description: l.hidden ? null : e.notes });
  }
  return buildIcs(items, { name: "Founder OS", tz: opts.tz, now });
}
