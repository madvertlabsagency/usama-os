import { and, eq, isNull } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getDb, withUser } from "@/db";
import { businesses, financialTransactions } from "@/db/schema";
import { ENTITY_TABLES } from "@/lib/domain/registry";

const csvCell = (v: unknown) => {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Owner-only data export: /api/export/transactions (CSV) or /api/export/all (JSON). */
export async function GET(_req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const stamp = new Date().toISOString().slice(0, 10);

  if (kind === "transactions") {
    const rows = await withUser(getDb(), user.id, (tx) =>
      tx
        .select({ t: financialTransactions, business: businesses.name })
        .from(financialTransactions)
        .leftJoin(businesses, eq(businesses.id, financialTransactions.businessId))
        .where(and(eq(financialTransactions.ownerId, user.id), isNull(financialTransactions.deletedAt))),
    );
    const cols = ["date", "kind", "business", "description", "counterparty", "amount", "currency", "exchangeRate", "baseCurrency", "status", "dueDate", "paymentMethod", "reference", "notes"] as const;
    const lines = [cols.join(",")];
    for (const r of rows) {
      const rec: Record<string, unknown> = { ...r.t, business: r.business };
      lines.push(cols.map((c) => csvCell(rec[c])).join(","));
    }
    return new Response(lines.join("\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="founder-os-transactions-${stamp}.csv"`, "Cache-Control": "private, no-store" },
    });
  }

  if (kind === "all") {
    const data = await withUser(getDb(), user.id, async (tx) => {
      const out: Record<string, unknown[]> = {};
      for (const [name, table] of Object.entries(ENTITY_TABLES)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const t = table as any;
        out[name] = await tx.select().from(t).where(eq(t.ownerId, user.id));
      }
      return out;
    });
    const body = JSON.stringify({ exportedAt: new Date().toISOString(), format: "founder-os/v1", note: "Logo image bytes are not included.", data }, null, 2);
    return new Response(body, {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="founder-os-export-${stamp}.json"`, "Cache-Control": "private, no-store" },
    });
  }
  return new Response("Not found", { status: 404 });
}
