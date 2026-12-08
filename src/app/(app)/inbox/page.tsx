import { and, desc, eq } from "drizzle-orm";
import { inboxEntries } from "@/db/schema";
import { BrainDump } from "@/components/inbox/brain-dump";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { listNavBusinesses } from "@/lib/domain/nav";
import { todayISO } from "@/lib/dates";

export const metadata = { title: "Inbox" };

export default async function InboxPage() {
  const d = await userTx(async (tx, user) => {
    const [entries, businesses] = await Promise.all([
      tx
        .select()
        .from(inboxEntries)
        .where(and(eq(inboxEntries.ownerId, user.id), eq(inboxEntries.status, "unprocessed")))
        .orderBy(desc(inboxEntries.createdAt))
        .limit(100),
      listNavBusinesses(tx, user.id),
    ]);
    return { entries, businesses, today: todayISO(user.timezone) };
  });
  return (
    <div className="animate-in">
      <PageHeader title="Inbox & brain dump" description="Empty your head here. Founder OS splits it into tasks, ideas, decisions and notes, recognises your businesses and dates, and lets you check everything before saving." />
      <BrainDump
        canPolish={Boolean(process.env.ANTHROPIC_API_KEY)}
        today={d.today}
        businesses={d.businesses.map((b) => ({ id: b.id, name: b.name, shortName: b.shortName, aliases: b.aliases, color: b.accentColor }))}
        entries={d.entries.map((e) => ({ id: e.id, content: e.content, source: e.source, createdAt: e.createdAt.toISOString() }))}
      />
    </div>
  );
}
