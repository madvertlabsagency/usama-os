import Link from "next/link";
import { ArrowRight, Minus, Quote, TrendingDown, TrendingUp } from "lucide-react";
import { BusinessLogo, bizStyle } from "@/components/biz/logo";
import { HealthBadge, LifecycleBadge, PriorityBadge } from "@/components/biz/badges";
import { StatusDialog } from "@/components/biz/status-dialog";
import { AddTaskButton } from "@/components/biz/add-task-button";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import type { PortfolioEntry } from "@/lib/domain/portfolio";
import { formatDate, relativeDay, timeAgo, type ISODate } from "@/lib/dates";
import { cn, truncate } from "@/lib/utils";

export function MomentumIcon({ trend, className }: { trend: string; className?: string }) {
  if (trend === "up") return <TrendingUp className={cn("h-3.5 w-3.5 text-emerald-400", className)} />;
  if (trend === "down") return <TrendingDown className={cn("h-3.5 w-3.5 text-rose-400", className)} />;
  return <Minus className={cn("h-3.5 w-3.5 text-muted-foreground", className)} />;
}

export function BusinessCard({ entry, today, now }: { entry: PortfolioEntry; today: ISODate; now: Date }) {
  const b = entry.business;
  const s = entry.signals;
  const health = entry.assessment.health;
  const inact = entry.inactivity;
  const neglected = inact.state === "due";
  return (
    <article className="glass sheen group flex flex-col overflow-hidden rounded-2xl transition-transform duration-200 hover:-translate-y-0.5" style={bizStyle(b)}>
      <div className="bg-biz-soft relative px-4 pt-4 pb-3">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-biz opacity-90" />
        <div className="flex items-start gap-3">
          <Link href={`/b/${b.slug}`} className="shrink-0" aria-label={`Open ${b.name}`}>
            <BusinessLogo business={b} size="lg" glow />
          </Link>
          <div className="min-w-0 flex-1">
            <Link href={`/b/${b.slug}`} className="block truncate text-[15px] font-semibold tracking-tight hover:underline">
              {b.name}
            </Link>
            <p className="truncate text-xs text-muted-foreground">{b.role ?? b.type.replace(/_/g, " ")}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              <HealthBadge health={health} />
              <PriorityBadge priority={b.priority} confirmed={b.priorityConfirmed} />
              <LifecycleBadge stage={b.lifecycleStage} />
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 px-4 pt-3 pb-4 text-[13px]">
        {s.primaryWhy ? (
          <p className="flex gap-2 text-muted-foreground">
            <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-biz" />
            <span className="line-clamp-2 italic">{s.primaryWhy}</span>
          </p>
        ) : null}

        {neglected ? (
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/8 px-3 py-2 text-[12.5px]">
            <span className="font-medium text-amber-500">No meaningful progress for {inact.alert.context.inactiveDays} days.</span>{" "}
            <span className="text-muted-foreground">{truncate(String(inact.alert.context.nextAction ?? ""), 110)}</span>
          </div>
        ) : null}

        <dl className="space-y-1.5">
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted-foreground">Next step</dt>
            <dd className="min-w-0 flex-1">{b.nextStep ? <span className="line-clamp-2">{b.nextStep}</span> : <span className="text-muted-foreground italic">Not set</span>}</dd>
          </div>
          {s.topTask ? (
            <div className="flex gap-2">
              <dt className="w-20 shrink-0 text-muted-foreground">Top task</dt>
              <dd className="min-w-0 flex-1 truncate">
                {s.topTask.title}
                {s.topTask.dueDate ? <span className="ml-1 text-xs text-muted-foreground">· {relativeDay(s.topTask.dueDate, today)}</span> : null}
              </dd>
            </div>
          ) : null}
          {s.nextMilestone ? (
            <div className="flex gap-2">
              <dt className="w-20 shrink-0 text-muted-foreground">Milestone</dt>
              <dd className="min-w-0 flex-1 truncate">
                {s.nextMilestone.title}
                {s.nextMilestone.dueDate ? <span className="ml-1 text-xs text-muted-foreground">· {formatDate(s.nextMilestone.dueDate)}</span> : null}
              </dd>
            </div>
          ) : null}
          {b.blockers ? (
            <div className="flex gap-2">
              <dt className="w-20 shrink-0 text-rose-400">Blocker</dt>
              <dd className="line-clamp-2 min-w-0 flex-1">{b.blockers}</dd>
            </div>
          ) : null}
        </dl>

        {entry.progress ? (
          <div>
            <div className="mb-1 flex justify-between text-[11.5px] text-muted-foreground">
              <span>{entry.progress.label}</span>
              <span className="tabular-nums">{Math.round(entry.progress.value)}%</span>
            </div>
            <Progress value={entry.progress.value} color={b.accentColor} />
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-3 text-[11.5px] text-muted-foreground">
          <span className="inline-flex items-center gap-1" title={entry.momentum.explanation}>
            <MomentumIcon trend={entry.momentum.trend} /> {s.meaningfulThisWeek} this week
          </span>
          <span>{s.lastMeaningfulAt ? `Progress ${timeAgo(s.lastMeaningfulAt, now)}` : "No progress logged yet"}</span>
          <span className="tabular-nums">
            {s.openTasks} open{s.overdue ? <span className="text-rose-400"> · {s.overdue} overdue</span> : null}
          </span>
          {entry.statusStale ? <span className="text-amber-500">Status needs update</span> : null}
        </div>
        <div className="-mx-1.5 -mb-1.5 flex items-center gap-1">
          <StatusDialog business={b} trigger={<Button variant="ghost" size="sm">Update status</Button>} />
          <AddTaskButton businessId={b.id} />
          <Link href={`/b/${b.slug}`} className="ml-auto">
            <Button variant="ghost" size="sm" tabIndex={-1}>
              Open <ArrowRight />
            </Button>
          </Link>
        </div>
      </div>
    </article>
  );
}
