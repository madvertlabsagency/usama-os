import Link from "next/link";
import { and, eq, gte, isNull, lte, notInArray } from "drizzle-orm";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { businesses, calendarEvents, goals, milestones, tasks } from "@/db/schema";
import { EntitySection } from "@/components/entities/entity-page";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { addDays, addMonths, eachDay, endOfMonth, startOfMonth, startOfWeek, todayISO, zonedParts } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata = { title: "Calendar" };

type Item = { id: string; date: string; title: string; kind: "task" | "milestone" | "goal" | "event"; color: string | null; time?: string | null };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const d = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const anchor = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? `${sp.m}-01` : startOfMonth(today);
    const from = startOfWeek(startOfMonth(anchor));
    const to = addDays(startOfWeek(endOfMonth(anchor)), 6);
    const [ts, ms, gs, es] = await Promise.all([
      tx
        .select({ id: tasks.id, title: tasks.title, date: tasks.dueDate, time: tasks.dueTime, color: businesses.accentColor })
        .from(tasks)
        .leftJoin(businesses, eq(businesses.id, tasks.businessId))
        .where(and(eq(tasks.ownerId, user.id), isNull(tasks.deletedAt), notInArray(tasks.status, ["cancelled"]), gte(tasks.dueDate, from), lte(tasks.dueDate, to))),
      tx
        .select({ id: milestones.id, title: milestones.title, date: milestones.dueDate, color: businesses.accentColor })
        .from(milestones)
        .leftJoin(businesses, eq(businesses.id, milestones.businessId))
        .where(and(eq(milestones.ownerId, user.id), isNull(milestones.deletedAt), gte(milestones.dueDate, from), lte(milestones.dueDate, to))),
      tx
        .select({ id: goals.id, title: goals.title, date: goals.targetDate, color: businesses.accentColor })
        .from(goals)
        .leftJoin(businesses, eq(businesses.id, goals.businessId))
        .where(and(eq(goals.ownerId, user.id), isNull(goals.deletedAt), gte(goals.targetDate, from), lte(goals.targetDate, to))),
      tx
        .select({ id: calendarEvents.id, title: calendarEvents.title, startsAt: calendarEvents.startsAt, allDay: calendarEvents.allDay, color: businesses.accentColor })
        .from(calendarEvents)
        .leftJoin(businesses, eq(businesses.id, calendarEvents.businessId))
        .where(and(eq(calendarEvents.ownerId, user.id), isNull(calendarEvents.deletedAt), gte(calendarEvents.startsAt, new Date(`${from}T00:00:00Z`)), lte(calendarEvents.startsAt, new Date(`${addDays(to, 1)}T00:00:00Z`)))),
    ]);
    const items: Item[] = [
      ...es.map((e) => {
        const p = zonedParts(e.startsAt, user.timezone);
        return { id: e.id, date: p.date, title: e.title, kind: "event" as const, color: e.color, time: e.allDay ? null : `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}` };
      }),
      ...ms.map((m) => ({ id: m.id, date: m.date!, title: m.title, kind: "milestone" as const, color: m.color })),
      ...gs.map((g) => ({ id: g.id, date: g.date!, title: g.title, kind: "goal" as const, color: g.color })),
      ...ts.map((t) => ({ id: t.id, date: t.date!, title: t.title, kind: "task" as const, color: t.color, time: t.time })),
    ];
    return { today, anchor, from, to, items };
  });
  const days = eachDay(d.from, d.to);
  const month = d.anchor.slice(0, 7);
  const label = new Date(`${d.anchor}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const byDay = new Map<string, Item[]>();
  for (const i of d.items) byDay.set(i.date, [...(byDay.get(i.date) ?? []), i]);
  const KIND_LABEL = { task: "", milestone: "Milestone: ", goal: "Goal: ", event: "" };

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        title="Calendar"
        description="Deadlines, milestones, goals and meetings in one view."
        actions={
          <div className="flex items-center gap-1">
            <Link href="/settings/calendar" className="mr-1 rounded-xl px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
              Phone calendar & reminders
            </Link>
            <Link href={`/calendar?m=${addMonths(d.anchor, -1).slice(0, 7)}`} aria-label="Previous month">
              <Button variant="ghost" size="icon" tabIndex={-1}>
                <ChevronLeft />
              </Button>
            </Link>
            <span className="min-w-[140px] text-center text-sm font-medium">{label}</span>
            <Link href={`/calendar?m=${addMonths(d.anchor, 1).slice(0, 7)}`} aria-label="Next month">
              <Button variant="ghost" size="icon" tabIndex={-1}>
                <ChevronRight />
              </Button>
            </Link>
          </div>
        }
      />
      <div className="glass overflow-hidden rounded-2xl">
        <div className="grid grid-cols-7 border-b border-border text-center text-[11px] font-medium text-muted-foreground">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => (
            <div key={x} className="py-2">
              {x}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const items = byDay.get(day) ?? [];
            const inMonth = day.startsWith(month);
            return (
              <div key={day} className={cn("min-h-[72px] border-r border-b border-border p-1 sm:min-h-[108px] sm:p-1.5", !inMonth && "bg-muted/30 text-muted-foreground")}>
                <div className={cn("mb-1 flex h-6 w-6 items-center justify-center rounded-full text-[11.5px]", day === d.today && "bg-brand font-semibold text-white")}>{Number(day.slice(8))}</div>
                <ul className="space-y-0.5">
                  {items.slice(0, 4).map((i) => (
                    <li key={`${i.kind}-${i.id}`} className="flex items-center gap-1 truncate rounded px-1 text-[10.5px] leading-4 sm:text-[11px]" style={{ background: `${i.color ?? "#6366f1"}1f` }} title={`${KIND_LABEL[i.kind]}${i.title}`}>
                      <span className="hidden h-1.5 w-1.5 shrink-0 rounded-full sm:inline-block" style={{ background: i.color ?? "#6366f1" }} />
                      <span className="truncate">
                        {i.time ? `${i.time} ` : ""}
                        {KIND_LABEL[i.kind]}
                        {i.title}
                      </span>
                    </li>
                  ))}
                  {items.length > 4 ? <li className="px-1 text-[10.5px] text-muted-foreground">+{items.length - 4} more</li> : null}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
      <EntitySection defKey="calendar_event" layout="list" title="Meetings & events" />
    </div>
  );
}
