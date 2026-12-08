import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthlyReviews, weeklyReviews } from "@/db/schema";
import { ReviewForm } from "@/components/reviews/review-form";
import { Button } from "@/components/ui/button";
import { PageHeader, Stat } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { loadPortfolio } from "@/lib/domain/portfolio";
import { periodMetrics } from "@/lib/domain/review-metrics";
import { addDays, addMonths, endOfMonth, formatDate, isISODate, minutesLabel, startOfMonth, startOfWeek, todayISO } from "@/lib/dates";

const WEEKLY_Q: [string, string][] = [
  ["wins", "What went well this week?"],
  ["missed", "What did not get done, and why?"],
  ["learned", "What did you learn?"],
  ["energy", "How was your energy and focus?"],
  ["stop", "What will you stop or say no to?"],
  ["next", "What matters most next week?"],
];
const MONTHLY_Q: [string, string][] = [
  ["wins", "Biggest wins this month"],
  ["goals", "Progress against your goals"],
  ["notWorking", "What is not working?"],
  ["portfolio", "Which business deserves more, and which should slow down or pause?"],
  ["lessons", "Lessons to keep"],
  ["next", "Three priorities for next month"],
];

export async function ReviewPage({ kind, p }: { kind: "weekly" | "monthly"; p?: string }) {
  const d = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const base = isISODate(p) ? p : today;
    const from = kind === "weekly" ? startOfWeek(base) : startOfMonth(base);
    const to = kind === "weekly" ? addDays(from, 6) : endOfMonth(from);
    const [metrics, portfolio, existing] = await Promise.all([
      periodMetrics(tx, user.id, from, to, user.timezone),
      loadPortfolio(tx, user.id, user.timezone),
      kind === "weekly"
        ? tx.select().from(weeklyReviews).where(and(eq(weeklyReviews.ownerId, user.id), eq(weeklyReviews.weekStart, from))).limit(1)
        : tx.select().from(monthlyReviews).where(and(eq(monthlyReviews.ownerId, user.id), eq(monthlyReviews.month, from))).limit(1),
    ]);
    return { today, from, to, metrics, portfolio, review: existing[0] ?? null };
  });
  const m = d.metrics;
  const prev = kind === "weekly" ? addDays(d.from, -7) : addMonths(d.from, -1);
  const next = kind === "weekly" ? addDays(d.from, 7) : addMonths(d.from, 1);
  const active = d.portfolio.filter((e) => e.section !== "future");
  const quiet = active.filter((e) => e.section !== "paused" && !(m.byBusiness[e.business.id]?.meaningful ?? 0));
  const path = `/reviews/${kind}`;
  return (
    <div className="animate-in mx-auto max-w-4xl space-y-5">
      <PageHeader
        eyebrow={`${formatDate(d.from, { weekday: kind === "weekly" })} – ${formatDate(d.to, { weekday: kind === "weekly", year: true })}`}
        title={kind === "weekly" ? "Weekly review" : "Monthly review"}
        description="Look back honestly, then decide what comes next. The numbers come from your records."
        actions={
          <div className="flex items-center gap-1">
            <Link href={`${path}?p=${prev}`} aria-label="Previous">
              <Button variant="ghost" size="icon" tabIndex={-1}>
                <ChevronLeft />
              </Button>
            </Link>
            {next <= d.today ? (
              <Link href={`${path}?p=${next}`} aria-label="Next">
                <Button variant="ghost" size="icon" tabIndex={-1}>
                  <ChevronRight />
                </Button>
              </Link>
            ) : null}
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="Tasks completed" value={m.tasksCompleted} />
        <Stat label="Meaningful actions" value={m.meaningfulActions} />
        <Stat label="Time logged" value={minutesLabel(m.minutesLogged)} />
        <Stat label="Decisions" value={m.decisions} />
        <Stat label="Targets hit" value={m.targets.total ? `${m.targets.achieved}/${m.targets.total}` : "—"} />
      </div>
      {quiet.length ? (
        <p className="glass rounded-xl px-4 py-3 text-[13px]">
          <span className="font-medium">No meaningful progress recorded for: </span>
          <span className="text-muted-foreground">{quiet.map((e) => e.business.name).join(", ")}.</span> Decide for each: push, delegate, or pause on purpose.
        </p>
      ) : null}
      <ReviewForm
        key={d.from}
        kind={kind}
        period={d.from}
        questions={kind === "weekly" ? WEEKLY_Q : MONTHLY_Q}
        metrics={m as unknown as Record<string, unknown>}
        completed={Boolean(d.review?.completedAt)}
        initial={{ answers: d.review?.answers ?? {}, businessNotes: d.review?.businessNotes ?? {} }}
        businesses={active.map((e) => {
          const s = m.byBusiness[e.business.id];
          return {
            id: e.business.id,
            name: e.business.name,
            shortName: e.business.shortName,
            accentColor: e.business.accentColor,
            secondaryColor: e.business.secondaryColor,
            logoAssetId: e.business.logoAssetId,
            summary: s ? `${s.completed} tasks done · ${s.meaningful} meaningful actions · ${minutesLabel(s.minutes)} logged` : "No recorded progress in this period",
          };
        })}
      />
    </div>
  );
}
