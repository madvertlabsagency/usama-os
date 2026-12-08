import Link from "next/link";
import { and, eq, isNull } from "drizzle-orm";
import { Download } from "lucide-react";
import { businesses, financialTransactions } from "@/db/schema";
import { EntitySection } from "@/components/entities/entity-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { formatDate, startOfMonth, todayISO } from "@/lib/dates";

export const metadata = { title: "Finance" };

type Sum = { income: number; expense: number; receivable: number; payable: number };
const fmt = (n: number, c: string) => `${c} ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export default async function FinancePage() {
  const d = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const rows = await tx
      .select({ t: financialTransactions, name: businesses.name })
      .from(financialTransactions)
      .leftJoin(businesses, eq(businesses.id, financialTransactions.businessId))
      .where(and(eq(financialTransactions.ownerId, user.id), isNull(financialTransactions.deletedAt)));
    return { rows, today };
  });
  const month = startOfMonth(d.today);
  // Totals are kept per currency. Amounts in different currencies are never added together.
  const add = (m: Map<string, Sum>, key: string, t: (typeof d.rows)[number]["t"]) => {
    const s = m.get(key) ?? { income: 0, expense: 0, receivable: 0, payable: 0 };
    const amt = Number(t.amount);
    if (t.status === "pending") {
      if (t.kind === "income") s.receivable += amt;
      else s.payable += amt;
    } else if (t.kind === "income") s.income += amt;
    else s.expense += amt;
    m.set(key, s);
  };
  const thisMonth = new Map<string, Sum>();
  const byBiz = new Map<string, Sum>();
  for (const r of d.rows) {
    if (r.t.date >= month) add(thisMonth, r.t.currency, r.t);
    add(byBiz, `${r.name ?? "Personal / general"}|${r.t.currency}`, r.t);
  }
  const overdue = d.rows.filter((r) => r.t.status === "pending" && r.t.dueDate && r.t.dueDate < d.today);

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        title="Finance"
        description="Real transactions only, kept in their own currency. Founder OS never converts between currencies unless you record the rate yourself."
        actions={
          <a href="/api/export/transactions" download>
            <Button variant="outline" size="sm" tabIndex={-1}>
              <Download /> Export CSV
            </Button>
          </a>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>This month ({formatDate(month)} onwards)</CardTitle>
          </CardHeader>
          <CardContent>
            {thisMonth.size ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[...thisMonth.entries()].map(([c, s]) => (
                  <div key={c} className="rounded-xl border border-border bg-card p-3">
                    <div className="text-xs font-semibold text-muted-foreground">{c}</div>
                    <dl className="mt-1 grid grid-cols-2 gap-1 text-[13px]">
                      <dt>Income received</dt>
                      <dd className="text-right tabular-nums text-emerald-600 dark:text-emerald-400">{fmt(s.income, c)}</dd>
                      <dt>Expenses paid</dt>
                      <dd className="text-right tabular-nums text-rose-500">{fmt(s.expense, c)}</dd>
                      <dt className="font-medium">Net</dt>
                      <dd className="text-right font-medium tabular-nums">{fmt(s.income - s.expense, c)}</dd>
                      <dt className="text-muted-foreground">Pending in / out</dt>
                      <dd className="text-right text-muted-foreground tabular-nums">
                        {fmt(s.receivable, c)} / {fmt(s.payable, c)}
                      </dd>
                    </dl>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No transactions recorded this month.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Overdue payments</CardTitle>
          </CardHeader>
          <CardContent>
            {overdue.length ? (
              <ul className="space-y-1.5 text-[13px]">
                {overdue.map((r) => (
                  <li key={r.t.id} className="flex justify-between gap-2">
                    <span className="truncate">{r.t.description}</span>
                    <span className="shrink-0 tabular-nums">{fmt(Number(r.t.amount), r.t.currency)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing overdue.</p>
            )}
          </CardContent>
        </Card>
      </div>
      {byBiz.size ? (
        <Card>
          <CardHeader>
            <CardTitle>All time, by business and currency</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-[13px]">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-1 font-medium">Business</th>
                  <th className="py-1 text-right font-medium">Income</th>
                  <th className="py-1 text-right font-medium">Expenses</th>
                  <th className="py-1 text-right font-medium">Net</th>
                  <th className="py-1 text-right font-medium">Pending</th>
                </tr>
              </thead>
              <tbody>
                {[...byBiz.entries()].map(([k, s]) => {
                  const [name, c] = k.split("|");
                  return (
                    <tr key={k} className="border-t border-border">
                      <td className="py-1.5">{name}</td>
                      <td className="py-1.5 text-right tabular-nums">{fmt(s.income, c)}</td>
                      <td className="py-1.5 text-right tabular-nums">{fmt(s.expense, c)}</td>
                      <td className="py-1.5 text-right font-medium tabular-nums">{fmt(s.income - s.expense, c)}</td>
                      <td className="py-1.5 text-right text-muted-foreground tabular-nums">{fmt(s.receivable - s.payable, c)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}
      <EntitySection defKey="transaction" layout="list" title="Transactions" />
      <p className="text-xs text-muted-foreground">
        Need per-business views? Open a business and use its <Link href="/businesses" className="underline">Finance</Link> tab.
      </p>
    </div>
  );
}
