"use server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { businesses, userPreferences } from "@/db/schema";
import { runAction, UserError } from "@/lib/action";
import { updateBusinessStatus } from "@/lib/domain/businesses";
import { LIFECYCLE_STAGES, PRIORITIES } from "@/lib/constants";
import type { StatusUpdateInput } from "@/lib/validation";

const priorityKeys = PRIORITIES.map(([k]) => k) as [string, ...string[]];
const stageKeys = LIFECYCLE_STAGES.map(([k]) => k) as [string, ...string[]];

const schema = z.object({
  rows: z
    .array(
      z.object({
        businessId: z.uuid(),
        // null keeps it "Not set" — nothing is assigned on the founder's behalf.
        priority: z.enum(priorityKeys).nullable(),
        lifecycleStage: z.enum(stageKeys),
      }),
    )
    .max(200),
  dailyCapacityHours: z.coerce.number().min(0.5).max(18),
  weeklyCapacityHours: z.coerce.number().min(1).max(120),
});

/** Saves the founder's own confirmation of each business's priority and stage, in one transaction. */
export async function completeOnboardingAction(input: z.input<typeof schema>) {
  return runAction(async ({ tx, user }) => {
    const data = schema.parse(input);
    const owned = await tx
      .select({ id: businesses.id, priority: businesses.priority, priorityConfirmed: businesses.priorityConfirmed, lifecycleStage: businesses.lifecycleStage })
      .from(businesses)
      .where(and(eq(businesses.ownerId, user.id), isNull(businesses.deletedAt)));
    const byId = new Map(owned.map((b) => [b.id, b]));
    let changed = 0;
    for (const row of data.rows) {
      const cur = byId.get(row.businessId);
      if (!cur) throw new UserError("One of these businesses no longer exists. Reload and try again.");
      const priorityChanged = row.priority !== null && (row.priority !== cur.priority || !cur.priorityConfirmed);
      const stageChanged = row.lifecycleStage !== cur.lifecycleStage;
      if (!priorityChanged && !stageChanged) continue;
      await updateBusinessStatus(
        tx,
        user.id,
        row.businessId,
        // Not a status report, so the "last updated" date is left alone.
        {
          ...(priorityChanged ? { priority: row.priority } : {}),
          ...(stageChanged ? { lifecycleStage: row.lifecycleStage } : {}),
        } as StatusUpdateInput,
        { actor: "user" },
      );
      changed++;
    }
    await tx
      .insert(userPreferences)
      .values({ ownerId: user.id, onboardingCompletedAt: new Date(), dailyCapacityHours: data.dailyCapacityHours, weeklyCapacityHours: data.weeklyCapacityHours })
      .onConflictDoUpdate({
        target: userPreferences.ownerId,
        set: { onboardingCompletedAt: new Date(), dailyCapacityHours: data.dailyCapacityHours, weeklyCapacityHours: data.weeklyCapacityHours, updatedAt: new Date() },
      });
    return { changed };
  }, { message: "Onboarding saved" });
}
