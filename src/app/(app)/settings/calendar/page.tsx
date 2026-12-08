import { eq } from "drizzle-orm";
import { businesses, users } from "@/db/schema";
import { CalendarConnect } from "@/components/settings/calendar-connect";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";

export const metadata = { title: "Calendar link" };
export const dynamic = "force-dynamic";

export default async function CalendarSettingsPage() {
  const d = await userTx(async (tx, user) => {
    const [u] = await tx.select({ token: users.calendarFeedToken, conf: users.calendarIncludeConfidential }).from(users).where(eq(users.id, user.id));
    const biz = await tx.select({ conf: businesses.isConfidential }).from(businesses).where(eq(businesses.ownerId, user.id));
    return { token: u?.token ?? null, conf: u?.conf ?? false, hasConfidential: biz.some((b) => b.conf) };
  });
  return (
    <div className="animate-in mx-auto max-w-3xl">
      <PageHeader title="Calendar & reminders" description="See your deadlines in Google Calendar or your iPhone calendar, and get reminded on your phone." />
      <CalendarConnect token={d.token} includeConfidential={d.conf} hasConfidential={d.hasConfidential} />
    </div>
  );
}
