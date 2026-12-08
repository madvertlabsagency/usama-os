import { and, eq, gte } from "drizzle-orm";
import { activityEvents } from "@/db/schema";
import { BusinessLogo, bizStyle } from "@/components/biz/logo";
import { MomentumIcon } from "@/components/biz/business-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { loadPortfolio } from "@/lib/domain/portfolio";
import { addDays, eachDay, formatDate, startOfWeek, todayISO, zonedParts } from "@/lib/dates";

export const metadata = { title: "Momentum" };

export default async function MomentumPage() {
  const d = await userTx(async (tx, user) => {
    const now = new Date();
    const today = todayISO(user.timezone, now);
    const [events, portfolio] = await Promise.all([
      tx
        .select({ businessId: activityEvents.businessId, createdAt: activityEvents.createdAt })
        .from(activityEvents)
        .where(and(eq(activityEvents.ownerId, user.id), eq(activityEvents.isMeaningful, true), gte(activityEvents.createdAt, new Date(now.getTime() - 92 * 86400000)))),
      loadPortfolio(tx, user.id, user.timezone, now),
    ]);
    return { today, events: events.map((e) => ({ businessId: e.businessId, date: zonedParts(e.createdAt, user.timezone).date })), portfolio };
  });

  const start = startOfWeek(addDays(d.today, -7 * 12));
  const days = eachDay(start, d.today);
  const perDay = new Map<string, number>();
  for (const e of d.events) perDay.set(e.date, (perDay.get(e.date) ?? 0) + 1);
  const max = Math.max(1, ...perDay.values());
  const weeks: string[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const activeDays = [...perDay.keys()].filter((k) => k >= start).length;
  let streak = 0;
  for (let day = d.today; perDay.get(day); day = addDays(day, -1)) streak++;

  const weekStarts = Array.from({ length: 8 }, (_, i) => startOfWeek(addDays(d.today, -7 * (7 - i))));
  const active = d.portfolio.filter((e) => e.section !== "future");

  return (
    <div className="animate-in space-y-6">
      <PageHeader title="Momentum" description="Only meaningful progress counts here — completed work, decisions, milestones, logged work sessions, improved KPIs. Admin edits do not." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_300px]">
        <Card>
          <CardHeader>
            <CardTitle>Last 13 weeks</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <div className="flex gap-1">
              {weeks.map((w) => (
                <div key={w[0]} className="flex flex-col gap-1">
                  {w.map((day) => {
                    const n = perDay.get(day) ?? 0;
                    return (
                      <div
                        key={day}
                        title={`${formatDate(day, { weekday: true })}: ${n} meaningful action${n === 1 ? "" : "s"}`}
                        className="h-3.5 w-3.5 rounded-[4px] border border-border/50"
                        style={{ background: n ? `color-mix(in oklab, var(--primary) ${25 + (n / max) * 75}%, transparent)` : "var(--muted)" }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Rows are Monday to Sunday. Darker means more meaningful actions that day.</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid grid-cols-2 gap-4 pt-5 lg:grid-cols-1">
            <div>
              <div className="text-3xl font-semibold tabular-nums">{streak}</div>
              <div className="text-xs text-muted-foreground">day streak of meaningful progress</div>
            </div>
            <div>
              <div className="text-3xl font-semibold tabular-nums">{activeDays}</div>
              <div className="text-xs text-muted-foreground">active days in 13 weeks</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>By business — last 8 weeks</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {active.map((e) => {
            const counts = weekStarts.map((ws) => d.events.filter((x) => x.businessId === e.business.id && x.date >= ws && x.date <= addDays(ws, 6)).length);
            const peak = Math.max(1, ...counts);
            return (
              <div key={e.business.id} style={bizStyle(e.business)} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex w-56 shrink-0 items-center gap-2">
                  <BusinessLogo business={e.business} size="sm" />
                  <span className="truncate text-[13.5px] font-medium">{e.business.name}</span>
                  <MomentumIcon trend={e.momentum.trend} />
                </div>
                <div className="flex h-10 flex-1 items-end gap-1">
                  {counts.map((n, i) => (
                    <div key={weekStarts[i]} className="flex h-full flex-1 items-end" title={`Week of ${formatDate(weekStarts[i])}: ${n}`}>
                      <div className="bg-biz w-full rounded-t" style={{ height: `${n ? Math.max(12, (n / peak) * 100) : 4}%`, opacity: n ? 0.9 : 0.15, minHeight: 2 }} />
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground sm:w-64">{e.momentum.explanation}</p>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
