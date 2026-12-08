import Link from "next/link";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { Plus } from "lucide-react";
import { businesses } from "@/db/schema";
import { archiveBusinessAction } from "@/app/actions/businesses";
import { BusinessCard } from "@/components/biz/business-card";
import { BusinessLogo } from "@/components/biz/logo";
import { ActionButton } from "@/components/common/action-button";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { loadPortfolio } from "@/lib/domain/portfolio";
import { todayISO } from "@/lib/dates";

export const metadata = { title: "Businesses" };

export default async function BusinessesPage() {
  const d = await userTx(async (tx, user) => {
    const now = new Date();
    const [portfolio, archived] = await Promise.all([
      loadPortfolio(tx, user.id, user.timezone, now),
      tx.select().from(businesses).where(and(eq(businesses.ownerId, user.id), isNull(businesses.deletedAt), isNotNull(businesses.archivedAt))),
    ]);
    return { portfolio, archived, today: todayISO(user.timezone, now), now };
  });
  const active = d.portfolio.filter((e) => e.section !== "future" && e.section !== "paused");
  const later = d.portfolio.filter((e) => !active.includes(e));
  return (
    <div className="animate-in space-y-8">
      <PageHeader
        title="Businesses"
        description="Every venture you run, consult for or plan — each with its own status, priority, WHY and workspace."
        actions={
          <Link href="/businesses/new">
            <Button tabIndex={-1}>
              <Plus /> Add business
            </Button>
          </Link>
        }
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {active.map((e) => (
          <BusinessCard key={e.business.id} entry={e} today={d.today} now={d.now} />
        ))}
      </div>
      {later.length ? (
        <section>
          <h2 className="mb-3 text-[15px] font-semibold">Paused, parked & future</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {later.map((e) => (
              <BusinessCard key={e.business.id} entry={e} today={d.today} now={d.now} />
            ))}
          </div>
        </section>
      ) : null}
      {d.archived.length ? (
        <section>
          <h2 className="mb-2 text-[13px] font-semibold text-muted-foreground">Archived</h2>
          <ul className="space-y-1.5">
            {d.archived.map((b) => (
              <li key={b.id} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 text-[13.5px]">
                <BusinessLogo business={b} size="sm" />
                <span className="flex-1">{b.name}</span>
                <ActionButton size="sm" variant="outline" action={archiveBusinessAction.bind(null, b.id, false, undefined)}>
                  Restore
                </ActionButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
