import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BusinessLogo, bizStyle } from "@/components/biz/logo";
import { TargetList } from "@/components/planning/target-list";
import { CarryForward, NotThisWeek, WeekPlanForm } from "@/components/week/week-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, Progress } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { capacityCheck, getWeekPlan, listDeferrals, listWeekTargets, recommendFocus, startOfWeek, weekMinutesByBusiness, weekTasks } from "@/lib/domain/planning";
import { loadPortfolio } from "@/lib/domain/portfolio";
import { getPreferences } from "@/lib/domain/prefs";
import { addDays, formatDate, isISODate, minutesLabel, todayISO } from "@/lib/dates";

export const metadata = { title: "Weekly Planner" };

export default async function WeekPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const d = await userTx(async (tx, user) => {
    const now = new Date();
    const today = todayISO(user.timezone, now);
    const weekStart = startOfWeek(isISODate(sp.w) ? sp.w : today);
    const prevWeek = addDays(weekStart, -7);
    const [prefs, plan, targets, tasks, prevTasks, prevTargets, deferrals, minutes, portfolio] = await Promise.all([
      getPreferences(tx, user.id),
      getWeekPlan(tx, user.id, weekStart),
      listWeekTargets(tx, user.id, weekStart),
      weekTasks(tx, user.id, weekStart),
      weekTasks(tx, user.id, prevWeek),
      listWeekTargets(tx, user.id, prevWeek),
      listDeferrals(tx, user.id, "week", weekStart),
      weekMinutesByBusiness(tx, user.id, weekStart),
      loadPortfolio(tx, user.id, user.timezone, now),
    ]);
    return { today, weekStart, prevWeek, prefs, plan, targets, tasks, prevTasks, prevTargets, deferrals, minutes, portfolio };
  });

  const recs = recommendFocus(d.portfolio, d.today);
  const recBy = new Map(recs.slice(0, 3).map((r) => [r.businessId, r.reasons]));
  const active = d.portfolio.filter((e) => e.section !== "future" && e.section !== "paused").map((e) => e.business);
  const open = d.tasks.filter((t) => !["completed", "cancelled"].includes(t.task.status));
  const done = d.tasks.length - open.length;
  const plannedMinutes = open.reduce((a, t) => a + (t.task.estimateMinutes ?? 45), 0) + d.targets.reduce((a, t) => a + (t.target.estimatedHours ?? 0) * 60, 0);
  const cap = capacityCheck(plannedMinutes, d.plan?.availableHours ?? d.prefs.weeklyCapacityHours);
  const isCurrent = d.weekStart === startOfWeek(d.today);
  const carryTasks = d.prevTasks.filter((t) => !["completed", "cancelled"].includes(t.task.status) && !(t.task.plannedFor && t.task.plannedFor >= d.weekStart) && !(t.task.dueDate && t.task.dueDate >= d.weekStart));
  const carryTargets = d.prevTargets.filter((t) => ["planned", "in_progress"].includes(t.target.status));

  const byBiz = new Map<string, typeof open>();
  for (const t of open) {
    const k = t.task.businessId ?? "none";
    byBiz.set(k, [...(byBiz.get(k) ?? []), t]);
  }

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        eyebrow={`${formatDate(d.weekStart, { weekday: true })} – ${formatDate(addDays(d.weekStart, 6), { weekday: true, year: true })}`}
        title="Weekly planner"
        description="Decide what this week is for, what you will deliberately not do, and check it fits the hours you really have."
        actions={
          <div className="flex items-center gap-1">
            <Link href={`/week?w=${addDays(d.weekStart, -7)}`} aria-label="Previous week">
              <Button variant="ghost" size="icon" tabIndex={-1}>
                <ChevronLeft />
              </Button>
            </Link>
            {!isCurrent ? (
              <Link href="/week">
                <Button variant="outline" size="sm" tabIndex={-1}>
                  This week
                </Button>
              </Link>
            ) : null}
            <Link href={`/week?w=${addDays(d.weekStart, 7)}`} aria-label="Next week">
              <Button variant="ghost" size="icon" tabIndex={-1}>
                <ChevronRight />
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Plan</CardTitle>
            </CardHeader>
            <CardContent>
              <WeekPlanForm
                key={d.weekStart}
                weekStart={d.weekStart}
                plan={d.plan ? { topOutcomes: d.plan.topOutcomes, focusBusinessIds: d.plan.focusBusinessIds, availableHours: d.plan.availableHours, learningHours: d.plan.learningHours, notes: d.plan.notes, status: d.plan.status } : null}
                businesses={active.map((b) => ({ id: b.id, name: b.name, shortName: b.shortName, accentColor: b.accentColor, secondaryColor: b.secondaryColor, logoAssetId: b.logoAssetId, recommended: recBy.get(b.id) ?? null }))}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Weekly targets</CardTitle>
            </CardHeader>
            <CardContent>
              <TargetList
                weekStart={d.weekStart}
                businesses={active.map((b) => ({ id: b.id, name: b.name }))}
                targets={d.targets.map((r) => ({ ...r.target, businessName: r.businessName, businessColor: r.businessColor }))}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>
                Tasks this week <span className="font-normal text-muted-foreground">({open.length} open, {done} done)</span>
              </CardTitle>
              <Link href="/tasks?view=this_week" className="text-xs text-muted-foreground hover:text-foreground">
                Manage in Tasks
              </Link>
            </CardHeader>
            <CardContent className="space-y-4">
              {open.length ? (
                [...byBiz.entries()].map(([k, list]) => {
                  const b = active.find((x) => x.id === k) ?? d.portfolio.find((e) => e.business.id === k)?.business;
                  return (
                    <div key={k} style={b ? bizStyle(b) : undefined}>
                      <div className="mb-1.5 flex items-center gap-2 text-[13px] font-medium">
                        {b ? <BusinessLogo business={b} size="xs" /> : null}
                        {b?.name ?? "No business"}
                        <span className="text-xs font-normal text-muted-foreground">
                          {list.length} · {minutesLabel(list.reduce((a, t) => a + (t.task.estimateMinutes ?? 45), 0))}
                        </span>
                      </div>
                      <ul className="space-y-1 border-l-2 border-[var(--b1,var(--border))] pl-3">
                        {list.map((t) => (
                          <li key={t.task.id} className="flex items-center justify-between gap-2 text-[13.5px]">
                            <span className="truncate">{t.task.title}</span>
                            <span className="shrink-0 text-[11.5px] text-muted-foreground">{t.task.dueDate ? formatDate(t.task.dueDate, { weekday: true }) : t.task.plannedFor ? formatDate(t.task.plannedFor, { weekday: true }) : ""}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-muted-foreground">No tasks are planned or due this week yet.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Capacity</CardTitle>
            </CardHeader>
            <CardContent>
              <Progress value={cap.availableMinutes ? Math.min(100, (cap.plannedMinutes / cap.availableMinutes) * 100) : 0} color={cap.overBy ? "#f59e0b" : undefined} />
              <p className={cap.overBy ? "mt-2 text-sm text-amber-600 dark:text-amber-400" : "mt-2 text-sm text-muted-foreground"}>{cap.message}</p>
              <p className="mt-1 text-xs text-muted-foreground">Open tasks (45 min if not estimated) plus target hours.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Suggested focus</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3">
                {recs.slice(0, 4).map((r, i) => {
                  const b = d.portfolio.find((e) => e.business.id === r.businessId)?.business;
                  return (
                    <li key={r.businessId} className="flex gap-2.5">
                      {b ? <BusinessLogo business={b} size="sm" /> : null}
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium">
                          {i + 1}. {r.name}
                        </div>
                        <ul className="text-[11.5px] text-muted-foreground">
                          {r.reasons.slice(0, 3).map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ul>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Not this week</CardTitle>
            </CardHeader>
            <CardContent>
              <NotThisWeek
                weekStart={d.weekStart}
                deferrals={d.deferrals.map(({ deferral: x }) => ({ id: x.id, title: x.title, reason: x.reason, revisitOn: x.revisitOn }))}
                candidates={open.map((t) => ({ id: t.task.id, title: t.task.title, businessId: t.task.businessId, status: t.task.status }))}
              />
            </CardContent>
          </Card>

          {isCurrent ? (
            <Card>
              <CardHeader>
                <CardTitle>Unfinished from last week</CardTitle>
              </CardHeader>
              <CardContent>
                <CarryForward fromWeek={d.prevWeek} tasks={carryTasks.map((t) => ({ id: t.task.id, title: t.task.title }))} targets={carryTargets.map((t) => ({ id: t.target.id, title: t.target.title }))} />
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Time logged this week</CardTitle>
            </CardHeader>
            <CardContent>
              {d.minutes.size ? (
                <ul className="space-y-1.5 text-[13px]">
                  {[...d.minutes.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, m]) => (
                      <li key={k} className="flex justify-between">
                        <span>{d.portfolio.find((e) => e.business.id === k)?.business.name ?? "General"}</span>
                        <span className="tabular-nums text-muted-foreground">{minutesLabel(m)}</span>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No time logged yet. Focus mode on Today logs it for you.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
