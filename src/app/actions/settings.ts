"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { userPreferences, users } from "@/db/schema";
import { runAction, UserError } from "@/lib/action";
import { bool, optNumber } from "@/lib/validation";

const thr = z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int().min(1).max(365).nullable());
const hhmm = z.string().regex(/^\d{2}:\d{2}$/);

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  timezone: z.string().trim().min(1).max(64),
  dailyCapacityHours: z.coerce.number().min(0.5).max(18),
  weeklyCapacityHours: z.coerce.number().min(1).max(120),
  weekStartsOn: z.coerce.number().int().min(0).max(6),
  staleUpdateDays: z.coerce.number().int().min(1).max(60),
  thr_p0: thr,
  thr_p1: thr,
  thr_p2: thr,
  thr_p3: thr,
  thr_unset: thr,
  inAppNotifications: bool,
  emailNotifications: bool,
  pushNotifications: bool,
  dailyDigest: bool,
  weeklyDigest: bool,
  quietHoursStart: hhmm,
  quietHoursEnd: hhmm,
  aiProvider: z.enum(["anthropic", "openai"]),
  aiModel: z.string().trim().min(1).max(80),
  aiPermissionMode: z.enum(["suggest_only", "smart_assistant", "review_required"]),
  aiEffort: z.enum(["low", "medium", "high"]),
  aiMonthlyBudgetUsd: optNumber,
});

export async function saveSettingsAction(fd: FormData) {
  const raw = Object.fromEntries(fd);
  return runAction(async ({ tx, user }) => {
    const d = schema.parse(raw);
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: d.timezone });
    } catch {
      throw new UserError("That time zone is not recognised. Use a name like Asia/Karachi.");
    }
    // Email and push can only be switched on once they are configured on the server.
    if (d.emailNotifications && !(process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL_FROM)) throw new UserError("Email is not configured on the server yet, so it cannot be turned on.");
    if (d.pushNotifications && !(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)) throw new UserError("Phone push is not configured on the server yet, so it cannot be turned on.");
    await tx.update(users).set({ name: d.name, timezone: d.timezone, updatedAt: new Date() }).where(eq(users.id, user.id));
    const prefs = {
      dailyCapacityHours: d.dailyCapacityHours,
      weeklyCapacityHours: d.weeklyCapacityHours,
      weekStartsOn: d.weekStartsOn,
      staleUpdateDays: d.staleUpdateDays,
      inactivityThresholds: { p0: d.thr_p0, p1: d.thr_p1, p2: d.thr_p2, p3: d.thr_p3, unset: d.thr_unset, someday: null, parked: null },
      inAppNotifications: d.inAppNotifications,
      emailNotifications: d.emailNotifications,
      pushNotifications: d.pushNotifications,
      dailyDigest: d.dailyDigest,
      weeklyDigest: d.weeklyDigest,
      quietHoursStart: d.quietHoursStart,
      quietHoursEnd: d.quietHoursEnd,
      aiProvider: d.aiProvider,
      aiModel: d.aiModel,
      aiPermissionMode: d.aiPermissionMode,
      aiEffort: d.aiEffort,
      aiMonthlyBudgetUsd: d.aiMonthlyBudgetUsd,
      updatedAt: new Date(),
    };
    await tx.insert(userPreferences).values({ ownerId: user.id, ...prefs }).onConflictDoUpdate({ target: userPreferences.ownerId, set: prefs });
    return { ok: true };
  }, { message: "Settings saved" });
}
