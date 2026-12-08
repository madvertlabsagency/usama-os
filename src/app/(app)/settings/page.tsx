import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AccountCard, SettingsForm } from "@/components/settings/settings-form";
import { InstallAppButton } from "@/components/pwa/pwa";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { getPreferences } from "@/lib/domain/prefs";
import { and, eq, gte, sql } from "drizzle-orm";
import { aiUsage } from "@/db/schema";
import { startOfMonth, todayISO, zonedToInstant } from "@/lib/dates";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const d = await userTx(async (tx, user) => {
    const monthStart = zonedToInstant(startOfMonth(todayISO(user.timezone)), "00:00", user.timezone);
    const [{ spent }] = await tx
      .select({ spent: sql<number>`coalesce(sum(${aiUsage.costUsd}),0)` })
      .from(aiUsage)
      .where(and(eq(aiUsage.ownerId, user.id), gte(aiUsage.createdAt, monthStart)));
    return { user, prefs: await getPreferences(tx, user.id), aiSpentThisMonth: Number(spent) };
  });
  const p = d.prefs;
  return (
    <div className="animate-in mx-auto max-w-4xl space-y-4">
      <PageHeader title="Settings" actions={<InstallAppButton />} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          ["/settings/logos", "Brand logos", "Upload each business's logo"],
          ["/settings/data", "Your data", "Export everything"],
          ["/settings/calendar", "Calendar & reminders", "Add your deadlines to Google or iPhone calendar"],
          ["/settings/integrations", "Integrations", "What is connected"],
        ].map(([href, t, s]) => (
          <Link key={href} href={href} className="glass flex items-center gap-3 rounded-xl px-4 py-3 hover:bg-accent">
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-medium">{t}</div>
              <div className="text-xs text-muted-foreground">{s}</div>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        ))}
      </div>
      <SettingsForm
        s={{
          name: d.user.name,
          email: d.user.email,
          timezone: d.user.timezone,
          dailyCapacityHours: p.dailyCapacityHours,
          weeklyCapacityHours: p.weeklyCapacityHours,
          weekStartsOn: p.weekStartsOn,
          staleUpdateDays: p.staleUpdateDays,
          thresholds: p.inactivityThresholds,
          inAppNotifications: p.inAppNotifications,
          emailNotifications: p.emailNotifications,
          pushNotifications: p.pushNotifications,
          dailyDigest: p.dailyDigest,
          weeklyDigest: p.weeklyDigest,
          quietHoursStart: p.quietHoursStart,
          quietHoursEnd: p.quietHoursEnd,
          aiProvider: p.aiProvider,
          aiModel: p.aiModel,
          aiPermissionMode: p.aiPermissionMode,
          aiEffort: p.aiEffort,
          aiMonthlyBudgetUsd: p.aiMonthlyBudgetUsd,
          aiSpentThisMonth: d.aiSpentThisMonth,
          emailReady: Boolean(process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL_FROM),
          pushReady: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
        }}
      />
      <AccountCard />
    </div>
  );
}
