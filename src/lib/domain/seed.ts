import { eq } from "drizzle-orm";
import type { Tx } from "@/db/client";
import * as s from "@/db/schema";
import {
  DEFAULT_SCHEDULED_JOBS,
  SEED_BUSINESSES,
  SEED_FINANCE_CATEGORIES,
  SEED_LEARNING,
  SEED_MEMORY,
  SEED_PROFILE,
  VISION_AREAS,
} from "@/lib/seed-data";
import { computeNextRun } from "@/lib/intelligence/schedule";

/** Ensure preference/profile rows and default scheduled jobs exist (idempotent). */
export async function ensureUserDefaults(tx: Tx, ownerId: string, timezone = "Asia/Karachi") {
  await tx.insert(s.userPreferences).values({ ownerId }).onConflictDoNothing();
  await tx.insert(s.founderProfiles).values({ ownerId }).onConflictDoNothing();
  const now = new Date();
  for (const job of DEFAULT_SCHEDULED_JOBS) {
    await tx
      .insert(s.scheduledJobs)
      .values({
        ownerId,
        kind: job.kind,
        timeOfDay: job.timeOfDay,
        daysOfWeek: job.daysOfWeek,
        dayOfMonth: job.dayOfMonth ?? null,
        enabled: job.enabled,
        timezone,
        nextRunAt: computeNextRun({ timeOfDay: job.timeOfDay, daysOfWeek: job.daysOfWeek, dayOfMonth: job.dayOfMonth ?? null, timezone }, now),
      })
      .onConflictDoNothing();
  }
}

/**
 * Seed the founder's initial workspace from BUSINESS_CONTEXT.md.
 * Idempotent: does nothing if the user already has businesses.
 */
export async function seedWorkspace(tx: Tx, ownerId: string, timezone = "Asia/Karachi") {
  await ensureUserDefaults(tx, ownerId, timezone);
  const existing = await tx.select({ id: s.businesses.id }).from(s.businesses).where(eq(s.businesses.ownerId, ownerId)).limit(1);
  if (existing.length) return { seeded: false };

  await tx
    .update(s.founderProfiles)
    .set({ ...SEED_PROFILE })
    .where(eq(s.founderProfiles.ownerId, ownerId));

  const visionRows = await tx
    .insert(s.visionAreas)
    .values(VISION_AREAS.map((v, i) => ({ ownerId, title: v.title, description: v.description, horizon: "2027+", sortOrder: i })))
    .returning({ id: s.visionAreas.id });

  for (const [index, b] of SEED_BUSINESSES.entries()) {
    const [biz] = await tx
      .insert(s.businesses)
      .values({
        ownerId,
        slug: b.slug,
        name: b.name,
        shortName: b.shortName,
        aliases: b.aliases,
        type: b.type,
        relationship: b.relationship,
        role: b.role,
        businessModel: b.businessModel ?? null,
        website: b.website ?? null,
        description: b.description,
        mission: b.mission,
        tagline: b.tagline ?? null,
        targetMarkets: b.targetMarkets,
        futureMarkets: b.futureMarkets ?? [],
        strategicObjective: b.strategicObjective,
        accentColor: b.accentColor,
        secondaryColor: b.secondaryColor,
        offerings: b.offerings ?? [],
        lifecycleStage: b.lifecycleStage,
        priority: b.priority,
        priorityConfirmed: b.priorityConfirmed,
        isConfidential: b.isConfidential,
        hiddenModules: b.hiddenModules ?? [],
        whereNow: b.whereNow ?? null,
        nextStep: b.nextStep,
        health: "no_recent_update",
        sortOrder: index,
      })
      .returning({ id: s.businesses.id });

    if (b.whys.length) {
      await tx.insert(s.businessWhys).values(
        b.whys.map((w, i) => ({ ownerId, businessId: biz.id, kind: w.kind, content: w.content, isPrimary: Boolean(w.isPrimary), sortOrder: i })),
      );
    }

    const projectIdByFolder = new Map<string, string>();
    if (b.folders.length) {
      const projectRows = await tx
        .insert(s.projects)
        .values(
          b.folders.map((name, i) => ({
            ownerId,
            businessId: biz.id,
            name,
            status: "proposed" as const,
            priority: b.priority === "parked" ? ("parked" as const) : ("p2" as const),
            sortOrder: i,
            isSuggested: true,
          })),
        )
        .returning({ id: s.projects.id, name: s.projects.name });
      for (const p of projectRows) projectIdByFolder.set(p.name, p.id);
    }

    if (b.objectives.length) {
      await tx.insert(s.goals).values(
        b.objectives.map((title) => ({
          ownerId,
          businessId: biz.id,
          type: "vision" as const,
          title,
          measureType: "qualitative",
          status: "not_started" as const,
          priority: b.priority === "parked" ? ("parked" as const) : ("p2" as const),
        })),
      );
    }

    if (b.milestones.length) {
      await tx.insert(s.milestones).values(
        b.milestones.map((m, i) => ({
          ownerId,
          businessId: biz.id,
          title: m.title,
          acceptanceCriteria: m.acceptanceCriteria ?? null,
          status: "planned" as const,
          isSuggested: true,
          sortOrder: i,
        })),
      );
    }

    if (b.tasks.length) {
      await tx.insert(s.tasks).values(
        b.tasks.map((t, i) => ({
          ownerId,
          businessId: biz.id,
          projectId: t.folder ? projectIdByFolder.get(t.folder) ?? null : null,
          title: t.title,
          status: "backlog" as const,
          priority: b.priority === "p0" ? ("p1" as const) : ("p2" as const),
          estimateMinutes: t.estimateMinutes ?? null,
          workType: t.workType ?? null,
          source: "seed_suggestion",
          tags: ["suggested"],
          sortOrder: i,
        })),
      );
    }

    if (b.kpis.length) {
      await tx.insert(s.kpis).values(
        b.kpis.map((k) => ({
          ownerId,
          businessId: biz.id,
          name: k.name,
          unit: k.unit ?? null,
          direction: k.direction ?? "increase",
          frequency: k.frequency ?? "weekly",
          isSuggested: true,
        })),
      );
    }

    if (b.vision.length) {
      await tx.insert(s.strategicAlignments).values(
        b.vision.map((vi) => ({ ownerId, visionAreaId: visionRows[vi].id, businessId: biz.id, strength: 2 })),
      );
    }

    await tx.insert(s.businessStatusUpdates).values({
      ownerId,
      businessId: biz.id,
      lifecycleStage: b.lifecycleStage,
      priority: b.priority,
      whereNow: b.whereNow ?? null,
      nextStep: b.nextStep,
      note: "Initial workspace created from business context.",
      source: "seed",
    });
  }

  const [program] = await tx
    .insert(s.learningPrograms)
    .values({ ownerId, ...SEED_LEARNING.program })
    .returning({ id: s.learningPrograms.id });
  await tx.insert(s.courses).values(
    SEED_LEARNING.courses.map((c, i) => ({
      ownerId,
      programId: program.id,
      title: c.title,
      instructor: c.instructor,
      status: "in_progress",
      sortOrder: i,
      notes: "Add the actual modules and lessons as you study them.",
    })),
  );

  await tx.insert(s.memoryRecords).values(SEED_MEMORY.map((m) => ({ ownerId, ...m, source: "seed" })));

  await tx
    .insert(s.financialCategories)
    .values([
      ...SEED_FINANCE_CATEGORIES.income.map((name) => ({ ownerId, name, kind: "income" })),
      ...SEED_FINANCE_CATEGORIES.expense.map((name) => ({ ownerId, name, kind: "expense" })),
    ])
    .onConflictDoNothing();

  return { seeded: true };
}
