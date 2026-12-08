import { and, asc, eq, isNull } from "drizzle-orm";
import { businesses } from "@/db/schema";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { getPreferences } from "@/lib/domain/prefs";

export const metadata = { title: "Set up" };

export default async function OnboardingPage() {
  const d = await userTx(async (tx, user) => {
    const [list, prefs] = await Promise.all([
      tx
        .select()
        .from(businesses)
        .where(and(eq(businesses.ownerId, user.id), isNull(businesses.deletedAt), isNull(businesses.archivedAt)))
        .orderBy(asc(businesses.sortOrder), asc(businesses.name)),
      getPreferences(tx, user.id),
    ]);
    return { list, prefs, name: user.name };
  });
  return (
    <div className="animate-in mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Welcome"
        title={`Assalam o Alaikum${d.name ? `, ${d.name.split(" ")[0]}` : ""}. Let’s confirm where everything stands.`}
        description="Your businesses are loaded from your own records. Statuses and priorities are not guessed — confirm them here in a couple of minutes."
      />
      <OnboardingForm
        daily={d.prefs.dailyCapacityHours}
        weekly={d.prefs.weeklyCapacityHours}
        businesses={d.list.map((b) => ({
          id: b.id,
          name: b.name,
          shortName: b.shortName,
          accentColor: b.accentColor,
          secondaryColor: b.secondaryColor,
          logoAssetId: b.logoAssetId,
          tagline: b.tagline,
          role: b.role,
          priority: b.priority,
          priorityConfirmed: b.priorityConfirmed,
          lifecycleStage: b.lifecycleStage,
        }))}
      />
    </div>
  );
}
