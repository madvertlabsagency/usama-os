import { and, desc, eq, gte } from "drizzle-orm";
import { businesses, timeEntries } from "@/db/schema";
import { LogTimeForm } from "@/components/time/log-time-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { listNavBusinesses } from "@/lib/domain/nav";
import { addDays, formatDate, minutesLabel, todayISO } from "@/lib/dates";

export const metadata = { title: "Time" };

export default async function TimePage() {
  const d = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const since = addDays(today, -29);
    const [rows, biz] = await Promise.all([
      tx
        .select({ e: timeEntries, name: businesses.name, color: businesses.accentColor })
        .from(timeEntries)
        .leftJoin(businesses, eq(businesses.id, timeEntries.businessId))
        .where(and(eq(timeEntries.ownerId, user.id), gte(timeEntries.date, since)))
        .orderBy(desc(timeEntries.date), desc(timeEntries.createdAt)),
      listNavBusinesses(tx, user.id),
    ]);
    return { rows, biz, today };
  });
  const week = addDays(d.today, -6);
  const totals = new Map<string, { name: string; color: string; week: number; month: number }>();
  for (const r of d.rows) {
    const k = r.e.businessId ?? "none";
    const t = totals.get(k) ?? { name: r.name ?? "General", color: r.color ?? "#94a3b8", week: 0, month: 0 };
    t.month += r.e.minutes;
    if (r.e.date >= week) t.week += r.e.minutes;
    totals.set(k, t);
  }
  const sorted = [...totals.values()].sort((a, b) => b.month - a.month);
  const max = Math.max(1, ...sorted.map((t) => t.month));
  return (
    <div className="animate-in space-y-6">
      <PageHeader title="Time" description="Where your hours actually go. Logged work on a business counts as progress for it." />
      <Card>
        <CardContent className="pt-5">
          <LogTimeForm businesses={d.biz.map((b) => ({ id: b.id, name: b.name }))} today={d.today} />
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[380px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Last 30 days by business</CardTitle>
          </CardHeader>
          <CardContent>
            {sorted.length ? (
              <ul className="space-y-3">
                {sorted.map((t) => (
                  <li key={t.name}>
                    <div className="flex justify-between text-[13px]">
                      <span>{t.name}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {minutesLabel(t.month)} <span className="text-[11px]">({minutesLabel(t.week)} this week)</span>
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${(t.month / max) * 100}%`, background: t.color }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing logged yet.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Entries</CardTitle>
          </CardHeader>
          <CardContent>
            {d.rows.length ? (
              <ul className="divide-y divide-border">
                {d.rows.map((r) => (
                  <li key={r.e.id} className="flex items-center gap-3 py-2 text-[13.5px]">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color ?? "#94a3b8" }} />
                    <span className="w-20 shrink-0 text-xs text-muted-foreground">{formatDate(r.e.date)}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {r.name ?? "General"}
                      {r.e.description ? ` — ${r.e.description}` : ""}
                    </span>
                    <span className="shrink-0 tabular-nums">{minutesLabel(r.e.minutes)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No time logged in the last 30 days" />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
