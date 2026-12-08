import Link from "next/link";
import { ArrowRight, Compass, Quote, Radar, Sparkles } from "lucide-react";
import { BusinessCard } from "@/components/biz/business-card";
import { BusinessLogo, bizStyle } from "@/components/biz/logo";
import { HealthBadge, PriorityBadge } from "@/components/biz/badges";
import { AddTaskButton } from "@/components/biz/add-task-button";
import { TaskRow } from "@/components/tasks/task-row";
import { Button } from "@/components/ui/button";
import { EmptyState, SectionTitle, Stat } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { loadDashboard } from "@/lib/domain/dashboard";
import { formatDate, greeting, minutesLabel } from "@/lib/dates";
import { HEALTH, PRIORITY_RANK, labelOf } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { PortfolioEntry } from "@/lib/domain/portfolio";

export const metadata = { title: "Executive Dashboard" };

const VIEWS = [
  ["cards", "Cards"],
  ["priority", "By priority"],
  ["health", "By health"],
  ["table", "Table"],
] as const;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view = "cards" } = await searchParams;
  const now = new Date();
  const { user, d } = await userTx(async (tx, user) => ({ user, d: await loadDashboard(tx, user, now) }));
  const firstName = user.name.split(" ")[0] || "there";
  const active = d.portfolio.filter((e) => e.section !== "future" && e.section !== "paused");
  const parked = d.portfolio.filter((e) => !active.includes(e));
  const attention = d.portfolio.filter((e) => e.inactivity.state === "due").length;
  const focusOutcomes = d.todayTasks.filter((t) => t.isFocusOutcome);
  const todayList = (focusOutcomes.length ? focusOutcomes : d.todayTasks).slice(0, 6);
  const spot = d.spotlight;
  const missingLogos = d.portfolio.filter((e) => !e.business.logoAssetId).length;
  const unconfirmed = d.portfolio.filter((e) => !e.business.priorityConfirmed);

  return (
    <div className="space-y-8 animate-in">
      {/* Hero */}
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{formatDate(d.today, { weekday: true, year: true })}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-[32px]">
            {greeting(d.hour)}, <span className="text-brand">{firstName}</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {d.todayTasks.length
              ? `${d.todayTasks.length} task${d.todayTasks.length === 1 ? "" : "s"} on today's list${d.week.overdue ? `, ${d.week.overdue} overdue` : ""}.`
              : "Nothing scheduled for today yet."}{" "}
            {d.focus[0] ? `Suggested focus: ${d.focus[0].name}.` : ""} {attention ? `${attention} business${attention === 1 ? "" : "es"} could use a check-in.` : "Every active business has recent progress."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/today">
            <Button tabIndex={-1}>
              Start today <ArrowRight />
            </Button>
          </Link>
          <Link href="/week">
            <Button variant="outline" tabIndex={-1}>
              Weekly planner
            </Button>
          </Link>
        </div>
      </section>

      {unconfirmed.length ? (
        <Link href="/onboarding" className="glass flex items-center gap-3 rounded-2xl border-amber-500/30 px-4 py-3 text-[13px] hover:bg-muted">
          <span className="flex -space-x-2">
            {unconfirmed.slice(0, 5).map((e) => (
              <BusinessLogo key={e.business.id} business={e.business} size="sm" className="ring-2 ring-background" />
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="font-medium">Confirm priorities.</span>{" "}
            <span className="text-muted-foreground">
              {unconfirmed.map((e) => e.business.name).slice(0, 3).join(", ")}
              {unconfirmed.length > 3 ? ` and ${unconfirmed.length - 3} more` : ""} {unconfirmed.length === 1 ? "has" : "have"} no confirmed priority yet. It takes two minutes.
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>
      ) : null}

      {missingLogos ? (
        <Link href="/settings/logos" className="glass flex items-center gap-3 rounded-2xl px-4 py-3 text-[13px] hover:bg-muted">
          <span className="flex -space-x-2">
            {d.portfolio
              .filter((e) => !e.business.logoAssetId)
              .slice(0, 5)
              .map((e) => (
                <BusinessLogo key={e.business.id} business={e.business} size="sm" className="ring-2 ring-background" />
              ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="font-medium">Add your brand logos.</span>{" "}
            <span className="text-muted-foreground">{missingLogos} business{missingLogos === 1 ? " is" : "es are"} still shown with a monogram. Upload each logo once and it appears everywhere.</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>
      ) : null}

      {/* Remember why you started */}
      {spot ? <WhySpotlight entry={spot.entry} reason={spot.reason} /> : null}

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Completed this week" value={d.week.completed} hint="Tasks marked done since Monday" />
        <Stat label="Time logged this week" value={d.week.minutes ? minutesLabel(d.week.minutes) : "0h"} hint="From work and learning sessions" />
        <Stat label="Overdue" value={<span className={d.week.overdue ? "text-rose-400" : ""}>{d.week.overdue}</span>} hint={d.week.overdue ? "Reschedule, delegate or finish" : "All clear"} />
        {d.mission ? (
          <Link href="/learning" className="block">
            <Stat
              label={d.mission.name}
              value={d.mission.started ? `Day ${d.mission.dayNumber}/${d.mission.totalDays}` : "Not started"}
              hint={`${d.mission.loggedHours}h logged${d.mission.targetHours ? ` of ${d.mission.targetHours}h` : ""}`}
            />
          </Link>
        ) : (
          <Stat label="Learning" value="—" hint="No active program" />
        )}
      </section>

      {/* Today + focus + alerts */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="glass rounded-2xl p-4 xl:col-span-2">
          <SectionTitle action={<AddTaskButton when="today" label="Add for today" />}>{focusOutcomes.length ? "Today's top outcomes" : "Today"}</SectionTitle>
          {todayList.length ? (
            <div className="-mx-1.5 space-y-0.5">
              {todayList.map((t) => (
                <TaskRow key={t.id} task={t} today={d.today} />
              ))}
              {d.todayTasks.length > todayList.length ? (
                <Link href="/today" className="block px-3 pt-2 text-xs text-muted-foreground hover:text-foreground">
                  View all {d.todayTasks.length} on Today →
                </Link>
              ) : null}
            </div>
          ) : (
            <EmptyState title="Nothing planned for today yet" description="Open Today to accept a suggested plan based on deadlines, priorities and your focus businesses." action={<Link href="/today"><Button size="sm" tabIndex={-1}>Plan today</Button></Link>} />
          )}
        </div>
        <div className="space-y-4">
          <div className="glass rounded-2xl p-4">
            <SectionTitle>
              <span className="inline-flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5" /> Where to focus
              </span>
            </SectionTitle>
            {d.focus.length ? (
              <ol className="space-y-3">
                {d.focus.map((f, i) => {
                  const e = d.portfolio.find((p) => p.business.id === f.businessId);
                  return (
                    <li key={f.businessId} className="flex gap-3">
                      <span className="mt-0.5 w-4 text-xs font-semibold text-muted-foreground tabular-nums">{i + 1}</span>
                      {e ? <BusinessLogo business={e.business} size="sm" /> : null}
                      <div className="min-w-0 flex-1">
                        <Link href={e ? `/b/${e.business.slug}` : "#"} className="text-[13.5px] font-medium hover:underline">
                          {f.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">{f.reasons.slice(0, 3).join(" · ")}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">No active businesses to rank yet.</p>
            )}
          </div>
          <div className="glass rounded-2xl p-4">
            <SectionTitle action={<Link href="/alerts" className="text-xs text-muted-foreground hover:text-foreground">All</Link>}>
              <span className="inline-flex items-center gap-1.5">
                <Radar className="h-3.5 w-3.5" /> Needs a check-in
              </span>
            </SectionTitle>
            {d.alerts.length ? (
              <ul className="space-y-2.5">
                {d.alerts.map((a) => (
                  <li key={a.id}>
                    <Link href={`/alerts#${a.id}`} className="block rounded-lg px-2 py-1.5 -mx-2 hover:bg-muted">
                      <p className={cn("text-[13px] font-medium", a.severity === "critical" ? "text-rose-400" : "")}>{a.title}</p>
                      <p className="line-clamp-2 text-xs text-muted-foreground">{a.body.split("\n").find((l) => l.startsWith("Suggested next action")) ?? a.body.split("\n")[0]}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No neglect alerts. Steady progress across your active businesses.</p>
            )}
          </div>
        </div>
      </section>

      {/* Portfolio */}
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Portfolio</h2>
            <p className="text-xs text-muted-foreground">
              {active.length} active · {parked.length} parked or future. Health shown is the explainable assessment; open a business to see the reasons.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5 text-[12.5px]">
            {VIEWS.map(([v, l]) => (
              <Link key={v} href={v === "cards" ? "/" : `/?view=${v}`} scroll={false} className={cn("rounded-md px-2.5 py-1", view === v ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {l}
              </Link>
            ))}
          </div>
        </div>
        {view === "table" ? (
          <PortfolioTable entries={d.portfolio} />
        ) : view === "priority" || view === "health" ? (
          <Grouped entries={active} by={view} today={d.today} now={now} />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {active.map((e) => (
              <BusinessCard key={e.business.id} entry={e} today={d.today} now={now} />
            ))}
          </div>
        )}
        {parked.length && view !== "table" ? (
          <div className="mt-6">
            <SectionTitle>Parked & future ventures</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {parked.map((e) => (
                <Link key={e.business.id} href={`/b/${e.business.slug}`} className="glass flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] hover:bg-muted" style={bizStyle(e.business)}>
                  <BusinessLogo business={e.business} size="sm" />
                  <span>{e.business.name}</span>
                  <span className="text-xs text-muted-foreground">{e.inactivity.state === "exempt" ? "No alerts while parked" : ""}</span>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function WhySpotlight({ entry, reason }: { entry: PortfolioEntry; reason: "neglected" | "daily" }) {
  const b = entry.business;
  const inact = entry.inactivity;
  return (
    <section className="glass sheen relative overflow-hidden rounded-3xl" style={bizStyle(b)}>
      <div className="bg-biz-soft absolute inset-0" aria-hidden />
      <div aria-hidden className="bg-biz absolute -top-24 -right-24 h-72 w-72 rounded-full opacity-25 blur-3xl" />
      <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
        <BusinessLogo business={b} size="xl" glow />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            {reason === "neglected" ? `Remember why you started · ${b.name}` : `Today's reminder · ${b.name}`}
          </p>
          <blockquote className="mt-2 flex gap-2 text-[15px] leading-relaxed sm:text-[17px]">
            <Quote className="mt-1 h-4 w-4 shrink-0 text-biz" />
            <span className="text-balance">{entry.signals.primaryWhy}</span>
          </blockquote>
          {inact.state === "due" ? (
            <p className="mt-3 text-[13px] text-muted-foreground">
              No meaningful progress for {inact.inactiveDays} days. <span className="text-foreground">Next step: {inact.alert.context.nextAction}</span> (about {inact.alert.context.estimateMinutes} min)
            </p>
          ) : b.nextStep ? (
            <p className="mt-3 text-[13px] text-muted-foreground">
              Next step: <span className="text-foreground">{b.nextStep}</span>
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
          <Link href={`/b/${b.slug}/why`}>
            <Button variant="outline" size="sm" tabIndex={-1}>
              <Sparkles /> Full WHY
            </Button>
          </Link>
          <Link href="/vision">
            <Button variant="ghost" size="sm" tabIndex={-1}>
              Vision Board <ArrowRight />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}

function Grouped({ entries, by, today, now }: { entries: PortfolioEntry[]; by: "priority" | "health"; today: string; now: Date }) {
  const groups = new Map<string, PortfolioEntry[]>();
  for (const e of entries) {
    const key = by === "priority" ? (e.business.priority ?? "unset") : e.assessment.health;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const order = by === "priority" ? [...groups.keys()].sort((a, b) => (PRIORITY_RANK[a] ?? 3.5) - (PRIORITY_RANK[b] ?? 3.5)) : HEALTH.map(([v]) => v).filter((v) => groups.has(v));
  return (
    <div className="space-y-6">
      {order.map((k) => (
        <div key={k}>
          <div className="mb-2 flex items-center gap-2">
            {by === "priority" ? <PriorityBadge priority={k === "unset" ? null : k} /> : <HealthBadge health={k} />}
            <span className="text-xs text-muted-foreground">{groups.get(k)!.length}</span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {groups.get(k)!.map((e) => (
              <BusinessCard key={e.business.id} entry={e} today={today} now={now} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function PortfolioTable({ entries }: { entries: PortfolioEntry[] }) {
  return (
    <div className="glass overflow-x-auto rounded-2xl">
      <table className="w-full min-w-[760px] text-[13px]">
        <thead className="text-left text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th className="px-4 py-2.5 font-medium">Business</th>
            <th className="px-3 py-2.5 font-medium">Priority</th>
            <th className="px-3 py-2.5 font-medium">Health</th>
            <th className="px-3 py-2.5 font-medium">Open</th>
            <th className="px-3 py-2.5 font-medium">Overdue</th>
            <th className="px-3 py-2.5 font-medium">This week</th>
            <th className="px-3 py-2.5 font-medium">Next step</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.business.id} className="border-b border-border last:border-0 hover:bg-muted/60">
              <td className="px-4 py-2.5">
                <Link href={`/b/${e.business.slug}`} className="flex items-center gap-2.5 font-medium hover:underline">
                  <BusinessLogo business={e.business} size="sm" />
                  {e.business.name}
                </Link>
              </td>
              <td className="px-3 py-2.5">
                <PriorityBadge priority={e.business.priority} confirmed={e.business.priorityConfirmed} />
              </td>
              <td className="px-3 py-2.5" title={e.assessment.reasons.join("\n")}>
                <HealthBadge health={e.assessment.health} />
              </td>
              <td className="px-3 py-2.5 tabular-nums">{e.signals.openTasks}</td>
              <td className={cn("px-3 py-2.5 tabular-nums", e.signals.overdue && "text-rose-400")}>{e.signals.overdue}</td>
              <td className="px-3 py-2.5 tabular-nums">{e.signals.meaningfulThisWeek}</td>
              <td className="max-w-xs truncate px-3 py-2.5 text-muted-foreground">{e.business.nextStep ?? "Not set"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 py-2 text-[11px] text-muted-foreground">Health labels: {HEALTH.map(([v]) => labelOf(HEALTH, v)).join(" · ")}. Hover a health badge for its reasons.</p>
    </div>
  );
}
