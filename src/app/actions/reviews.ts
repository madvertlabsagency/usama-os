"use server";
import { z } from "zod";
import { monthlyReviews, weeklyReviews } from "@/db/schema";
import { runAction } from "@/lib/action";
import { logActivity } from "@/lib/domain/activity";
import { startOfMonth, startOfWeek } from "@/lib/dates";

const schema = z.object({
  answers: z.record(z.string().max(60), z.string().max(5000)),
  businessNotes: z.record(z.uuid(), z.string().max(3000)).default({}),
  complete: z.boolean().default(false),
});

/** Save a weekly or monthly review (draft or completed). Metrics are computed, never typed in. */
export async function saveReviewAction(kind: "weekly" | "monthly", period: string, input: z.input<typeof schema>, metrics: Record<string, unknown> | null) {
  return runAction(async ({ tx, user }) => {
    const data = schema.parse(input);
    const p = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(period);
    const values = { answers: data.answers, businessNotes: data.businessNotes, metrics, updatedAt: new Date(), ...(data.complete ? { completedAt: new Date() } : {}) };
    if (kind === "weekly") {
      const weekStart = startOfWeek(p);
      await tx.insert(weeklyReviews).values({ ownerId: user.id, weekStart, ...values }).onConflictDoUpdate({ target: [weeklyReviews.ownerId, weeklyReviews.weekStart], set: values });
    } else {
      const month = startOfMonth(p);
      await tx.insert(monthlyReviews).values({ ownerId: user.id, month, ...values }).onConflictDoUpdate({ target: [monthlyReviews.ownerId, monthlyReviews.month], set: values });
    }
    if (data.complete) await logActivity(tx, user.id, { entityType: `${kind}_review`, action: `review.${kind}_completed`, summary: `Completed the ${kind} review` });
    return { ok: true };
  }, { message: input.complete ? "Review completed" : "Draft saved" });
}
