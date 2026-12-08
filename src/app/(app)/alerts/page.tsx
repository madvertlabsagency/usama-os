import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { AlarmClock, CalendarPlus, Check, RotateCcw } from "lucide-react";
import { businesses, intelligenceAlerts } from "@/db/schema";
import { alertAction, scheduleAlertAction } from "@/app/actions/alerts";
import { BusinessLogo, bizStyle } from "@/components/biz/logo";
import { ActionButton } from "@/components/common/action-button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { maybeRunScan } from "@/lib/domain/dashboard";
import { formatDate, timeAgo } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata = { title: "Neglect Alerts" };

type Ctx = { why?: string | null; strategicGoal?: string | null; blocker?: string | null; atStake?: string | null; nextAction?: string; estimateMinutes?: number; inactiveDays?: number; thresholdDays?: number; referenceDate?: string };

export default async function AlertsPage() {
  const { rows, now } = await userTx(async (tx, user) => {
    await maybeRunScan(tx, user.id, user.timezone);
    const list = await tx
      .select({ alert: intelligenceAlerts, business: businesses })
      .from(intelligenceAlerts)
      .leftJoin(businesses, eq(businesses.id, intelligenceAlerts.businessId))
      .where(and(eq(intelligenceAlerts.ownerId, user.id), inArray(intelligenceAlerts.status, ["open", "snoozed"])))
      .orderBy(desc(intelligenceAlerts.createdAt))
      .limit(100);
    return { rows: list, now: new Date().getTime() };
  });
  const open = rows.filter((r) => r.alert.status === "open" || (r.alert.snoozedUntil && r.alert.snoozedUntil.getTime() <= now));
  const snoozed = rows.filter((r) => !open.includes(r));

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        title="Neglect alerts"
        description="When an active business goes quiet longer than its priority allows, it appears here with why it matters and one realistic next step. Parked and paused ventures never appear."
      />
      {open.length ? (
        <div className="space-y-4">
          {open.map(({ alert: a, business: b }) => {
            const c = (a.context ?? {}) as Ctx;
            return (
              <article key={a.id} style={b ? bizStyle(b) : undefined} className="glass relative overflow-hidden rounded-2xl">
                <div className={cn("absolute inset-y-0 left-0 w-1", a.severity === "critical" ? "bg-rose-500" : "bg-biz")} />
                <div className="flex flex-col gap-4 p-4 pl-5 sm:flex-row">
                  {b ? (
                    <Link href={`/b/${b.slug}`} className="shrink-0">
                      <BusinessLogo business={b} size="lg" glow />
                    </Link>
                  ) : null}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div>
                      <h2 className="text-[15px] font-semibold">{a.title}</h2>
                      <p className="text-[13.5px] text-muted-foreground">{a.body}</p>
                    </div>
                    {c.why ? (
                      <p className="bg-biz-soft rounded-xl border border-border px-3 py-2 text-[13px]">
                        <span className="text-biz font-semibold">Why you started: </span>
                        {c.why}
                      </p>
                    ) : null}
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
                      {c.strategicGoal ? (
                        <div>
                          <dt className="inline font-medium">Goal at stake: </dt>
                          <dd className="inline text-muted-foreground">{c.strategicGoal}</dd>
                        </div>
                      ) : null}
                      {c.blocker ? (
                        <div>
                          <dt className="inline font-medium">Recorded blocker: </dt>
                          <dd className="inline text-muted-foreground">{c.blocker}</dd>
                        </div>
                      ) : null}
                      {c.atStake ? (
                        <div>
                          <dt className="inline font-medium">What waiting costs: </dt>
                          <dd className="inline text-muted-foreground">{c.atStake}</dd>
                        </div>
                      ) : null}
                      {c.referenceDate ? (
                        <div>
                          <dt className="inline font-medium">Last meaningful progress: </dt>
                          <dd className="inline text-muted-foreground">{formatDate(c.referenceDate)}</dd>
                        </div>
                      ) : null}
                    </dl>
                    {c.nextAction ? (
                      <p className="text-[13.5px]">
                        <span className="font-medium">A realistic next step: </span>
                        {c.nextAction}
                        {c.estimateMinutes ? <span className="text-muted-foreground"> (about {c.estimateMinutes} min)</span> : null}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <ActionButton size="sm" action={scheduleAlertAction.bind(null, a.id)}>
                        <CalendarPlus /> Do it today
                      </ActionButton>
                      <ActionButton size="sm" variant="outline" action={alertAction.bind(null, a.id, "snooze", 2)}>
                        <AlarmClock /> Remind me in 2 days
                      </ActionButton>
                      <ActionButton size="sm" variant="ghost" action={alertAction.bind(null, a.id, "resolve", 2)}>
                        <Check /> Handled
                      </ActionButton>
                      {b ? (
                        <Link href={`/b/${b.slug}/settings`} className="inline-flex h-8 items-center rounded-lg px-3 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground">
                          Pause this business instead
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No neglect alerts" description="Every active business has had meaningful progress within its review window." />
      )}
      {snoozed.length ? (
        <section>
          <h2 className="mb-2 text-[13px] font-semibold text-muted-foreground">Snoozed</h2>
          <ul className="space-y-1.5">
            {snoozed.map(({ alert: a }) => (
              <li key={a.id} className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate">{a.title}</span>
                <span className="text-xs text-muted-foreground">until {a.snoozedUntil ? timeAgo(a.snoozedUntil).replace(" ago", "") : "later"}</span>
                <ActionButton size="icon-sm" variant="ghost" aria-label="Bring back now" action={alertAction.bind(null, a.id, "reopen", 2)}>
                  <RotateCcw />
                </ActionButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
