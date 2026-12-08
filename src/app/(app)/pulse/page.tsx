import { BusinessCard } from "@/components/biz/business-card";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { loadPortfolio } from "@/lib/domain/portfolio";
import { PULSE_SECTIONS } from "@/lib/intelligence/pulse";
import { todayISO } from "@/lib/dates";

export const metadata = { title: "Business Pulse" };

export default async function PulsePage() {
  const d = await userTx(async (tx, user) => {
    const now = new Date();
    return { portfolio: await loadPortfolio(tx, user.id, user.timezone, now), today: todayISO(user.timezone, now), now };
  });
  return (
    <div className="animate-in space-y-8">
      <PageHeader title="Business Pulse" description="Every venture sorted by what it needs from you right now. Each placement comes with its reasons." />
      {PULSE_SECTIONS.map((s) => {
        const list = d.portfolio.filter((e) => e.section === s.key);
        if (!list.length) return null;
        return (
          <section key={s.key}>
            <div className="mb-3">
              <h2 className="text-[15px] font-semibold">
                {s.title} <span className="font-normal text-muted-foreground">({list.length})</span>
              </h2>
              <p className="text-xs text-muted-foreground">{s.description}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {list.map((e) => (
                <BusinessCard key={e.business.id} entry={e} today={d.today} now={d.now} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
