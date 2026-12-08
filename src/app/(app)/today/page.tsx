import Link from "next/link";
import { and, eq, gte, inArray, isNull } from "drizzle-orm";
import { CheckCircle2 } from "lucide-react";
import { businessWhys, tasks as tasksTable } from "@/db/schema";
import { AddTaskButton } from "@/components/biz/add-task-button";
import { TaskRow } from "@/components/tasks/task-row";
import { EveningReview, FocusMode, SuggestedPlan, TopOutcomes } from "@/components/today/today-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, Progress } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { getDailyPlan, getWeekPlan, startOfWeek, suggestTodayPlan } from "@/lib/domain/planning";
import { getPreferences } from "@/lib/domain/prefs";
import { listTasks } from "@/lib/domain/tasks";
import { formatDate, todayISO, zonedParts, zonedToInstant } from "@/lib/dates";

export const metadata = { title: "Today" };

export default async function TodayPage() {
  const d = await userTx(async (tx, user) => {
    const now = new Date();
    const today = todayISO(user.timezone, now);
    const [prefs, plan, week, todayTasks, overdue] = await Promise.all([
      getPreferences(tx, user.id),
      getDailyPlan(tx, user.id, today),
      getWeekPlan(tx, user.id, startOfWeek(today)),
      listTasks(tx, user.id, { view: "today" }, today),
      listTasks(tx, user.id, { view: "overdue" }, today),
    ]);
    const capacityHours = plan?.availableHours ?? prefs.dailyCapacityHours;
    const suggestion = await suggestTodayPlan(tx, user.id, today, capacityHours, week?.focusBusinessIds ?? []);
    const plannedIds = new Set(todayTasks.map((t) => t.id));
    const doneToday = await tx
      .select({ id: tasksTable.id, title: tasksTable.title })
      .from(tasksTable)
      .where(and(eq(tasksTable.ownerId, user.id), eq(tasksTable.status, "completed"), isNull(tasksTable.deletedAt), gte(tasksTable.completedAt, zonedToInstant(today, "00:00", user.timezone))));
    const bizIds = [...new Set([...todayTasks, ...overdue].map((t) => t.businessId).filter(Boolean))] as string[];
    const whys = bizIds.length
      ? await tx
          .select({ businessId: businessWhys.businessId, content: businessWhys.content, isPrimary: businessWhys.isPrimary })
          .from(businessWhys)
          .where(and(eq(businessWhys.ownerId, user.id), inArray(businessWhys.businessId, bizIds)))
      : [];
    const whyBy = new Map<string, string>();
    for (const w of whys.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))) if (w.businessId && !whyBy.has(w.businessId)) whyBy.set(w.businessId, w.content);
    return {
      today,
      hour: zonedParts(now, user.timezone).hour,
      plan,
      todayTasks,
      overdue,
      doneToday,
      capacityHours,
      suggestion: { ...suggestion, items: suggestion.items.filter((i) => !plannedIds.has(i.taskId)) },
      whyBy,
    };
  });

  const open = [...d.overdue.filter((t) => !d.todayTasks.some((x) => x.id === t.id)), ...d.todayTasks];
  const plannedMinutes = d.todayTasks.reduce((a, t) => a + (t.estimateMinutes ?? 45), 0);
  const capMin = Math.round(d.capacityHours * 60);
  const total = open.length + d.doneToday.length;
  const focusTasks = open.map((t) => ({
    id: t.id,
    title: t.title,
    businessId: t.businessId,
    businessName: t.businessName,
    color: t.businessColor,
    why: t.businessId ? (d.whyBy.get(t.businessId) ?? null) : null,
    estimateMinutes: t.estimateMinutes,
  }));

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        eyebrow={formatDate(d.today, { weekday: true, year: true })}
        title="Today's execution"
        description="Three outcomes, a realistic list, and one thing at a time."
        actions={
          <div className="flex gap-2">
            <FocusMode tasks={focusTasks} date={d.today} />
            <AddTaskButton when="today" variant="primary" label="Add for today" />
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Top 3 outcomes</CardTitle>
            </CardHeader>
            <CardContent>
              <TopOutcomes date={d.today} initial={d.plan?.topOutcomes ?? []} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>
                Today&apos;s list <span className="font-normal text-muted-foreground">({open.length} open)</span>
              </CardTitle>
              <Link href="/tasks?view=today" className="text-xs text-muted-foreground hover:text-foreground">
                Open in Tasks
              </Link>
            </CardHeader>
            <CardContent className="space-y-1">
              {open.length ? (
                open.map((t) => <TaskRow key={t.id} task={t} today={d.today} />)
              ) : (
                <EmptyState title="Nothing planned yet" description="Pick from the suggestions, or add what matters most today." />
              )}
              {d.doneToday.length ? (
                <div className="pt-3">
                  <div className="mb-1 text-[11.5px] font-medium text-muted-foreground">Done today</div>
                  {d.doneToday.map((t) => (
                    <div key={t.id} className="flex items-center gap-2 py-1 text-[13px] text-muted-foreground line-through">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" /> {t.title}
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>End-of-day review</CardTitle>
            </CardHeader>
            <CardContent>
              <EveningReview
                date={d.today}
                reviewed={Boolean(d.plan?.reviewedAt)}
                initial={{
                  eveningAccomplished: d.plan?.eveningAccomplished ?? null,
                  eveningUnfinished: d.plan?.eveningUnfinished ?? null,
                  eveningBlockers: d.plan?.eveningBlockers ?? null,
                  eveningTomorrow: d.plan?.eveningTomorrow ?? null,
                }}
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Progress & capacity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="mb-1 flex justify-between text-[13px]">
                  <span>Completed</span>
                  <span className="tabular-nums">
                    {d.doneToday.length} / {total}
                  </span>
                </div>
                <Progress value={total ? (d.doneToday.length / total) * 100 : 0} />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[13px]">
                  <span>Planned time</span>
                  <span className="tabular-nums">
                    {Math.round((plannedMinutes / 60) * 10) / 10}h / {d.capacityHours}h
                  </span>
                </div>
                <Progress value={capMin ? Math.min(100, (plannedMinutes / capMin) * 100) : 0} color={plannedMinutes > capMin ? "#f59e0b" : undefined} />
                {plannedMinutes > capMin ? (
                  <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">More is planned than you have time for. Move something to tomorrow or Not This Week.</p>
                ) : (
                  <p className="mt-1.5 text-xs text-muted-foreground">Tasks without an estimate count as 45 min.</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Suggested for today</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-xs text-muted-foreground">Overdue, due today, in progress, then high-priority work in this week&apos;s focus businesses. Parked and paused ventures are left out.</p>
              <SuggestedPlan date={d.today} items={d.suggestion.items} capacityMinutes={Math.max(0, capMin - plannedMinutes)} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
