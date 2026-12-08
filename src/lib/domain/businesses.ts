import { and, eq, isNull, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import {
  businessStatusUpdates,
  businessWhys,
  businesses,
  kpis,
  milestones,
  projects,
  tasks,
  type Business,
} from "@/db/schema";
import { slugify } from "@/lib/utils";
import { templateByKey } from "@/lib/templates";
import { priorityLabel, labelOf, LIFECYCLE_STAGES, HEALTH } from "@/lib/constants";
import type { StatusUpdateInput } from "@/lib/validation";
import { logActivity } from "./activity";
import { recordReversible, snapshot } from "./reversible";
import type { Actor } from "./tasks";

export async function getBusinessBySlug(tx: Tx, ownerId: string, slug: string) {
  const [b] = await tx
    .select()
    .from(businesses)
    .where(and(eq(businesses.ownerId, ownerId), eq(businesses.slug, slug), isNull(businesses.deletedAt)))
    .limit(1);
  return b ?? null;
}

export async function getBusiness(tx: Tx, ownerId: string, id: string) {
  const [b] = await tx
    .select()
    .from(businesses)
    .where(and(eq(businesses.ownerId, ownerId), eq(businesses.id, id), isNull(businesses.deletedAt)))
    .limit(1);
  return b ?? null;
}

const STATUS_FIELDS = [
  "whereNow",
  "recentlyCompleted",
  "workingOn",
  "notWorking",
  "blockers",
  "nextStep",
  "weekOutcome",
  "needsDecision",
  "needsOthers",
  "notNow",
  "nextReviewDate",
] as const;

/**
 * Save a status report (any subset of fields). Always writes a history row and logs
 * attribute changes (priority, lifecycle, health) to the activity history.
 */
export async function updateBusinessStatus(
  tx: Tx,
  ownerId: string,
  businessId: string,
  input: StatusUpdateInput,
  opts: { actor?: Actor; source?: string } = {},
) {
  const before = await getBusiness(tx, ownerId, businessId);
  if (!before) throw new Error("Business not found.");
  const patch: Partial<Business> = {};
  for (const f of STATUS_FIELDS) if (input[f] !== undefined) (patch as Record<string, unknown>)[f] = input[f];
  if (input.lifecycleStage) patch.lifecycleStage = input.lifecycleStage;
  if (input.health) patch.health = input.health;
  if (input.priority) {
    patch.priority = input.priority;
    patch.priorityConfirmed = true;
  }
  const hasReport = STATUS_FIELDS.some((f) => input[f] !== undefined) || Boolean(input.note);
  if (hasReport || input.health) patch.statusUpdatedAt = new Date();

  const [after] = await tx.update(businesses).set(patch).where(and(eq(businesses.id, businessId), eq(businesses.ownerId, ownerId))).returning();

  await tx.insert(businessStatusUpdates).values({
    ownerId,
    businessId,
    lifecycleStage: input.lifecycleStage ?? null,
    health: input.health ?? null,
    priority: input.priority ?? null,
    whereNow: input.whereNow ?? null,
    recentlyCompleted: input.recentlyCompleted ?? null,
    workingOn: input.workingOn ?? null,
    notWorking: input.notWorking ?? null,
    blockers: input.blockers ?? null,
    nextStep: input.nextStep ?? null,
    weekOutcome: input.weekOutcome ?? null,
    needsDecision: input.needsDecision ?? null,
    needsOthers: input.needsOthers ?? null,
    notNow: input.notNow ?? null,
    nextReviewDate: input.nextReviewDate ?? null,
    note: input.note ?? null,
    source: opts.source ?? opts.actor ?? "user",
  });

  const actor = opts.actor ?? "user";
  if (input.priority && input.priority !== before.priority) {
    await logActivity(tx, ownerId, {
      businessId,
      entityType: "business",
      entityId: businessId,
      action: "business.priority_changed",
      summary: `Priority ${priorityLabel(before.priority)} → ${priorityLabel(input.priority)}`,
      actor,
    });
  }
  if (input.lifecycleStage && input.lifecycleStage !== before.lifecycleStage) {
    await logActivity(tx, ownerId, {
      businessId,
      entityType: "business",
      entityId: businessId,
      action: "business.lifecycle_changed",
      summary: `Lifecycle ${labelOf(LIFECYCLE_STAGES, before.lifecycleStage)} → ${labelOf(LIFECYCLE_STAGES, input.lifecycleStage)}`,
      actor,
    });
  }
  if (input.health && input.health !== before.health) {
    await logActivity(tx, ownerId, {
      businessId,
      entityType: "business",
      entityId: businessId,
      action: "business.health_changed",
      summary: `Health ${labelOf(HEALTH, before.health)} → ${labelOf(HEALTH, input.health)}`,
      actor,
    });
  }
  if (hasReport) {
    await logActivity(tx, ownerId, {
      businessId,
      entityType: "business",
      entityId: businessId,
      action: "business.status_updated",
      summary: input.nextStep ? `Status updated — next: ${input.nextStep}` : "Status report updated",
      actor,
    });
  }
  const reversibleId = await recordReversible(tx, ownerId, {
    source: actor,
    label: `Status update for ${before.name}`,
    operations: [{ entity: "business", id: businessId, op: "update", before: snapshot(before as unknown as Record<string, unknown>, patch), after: patch }],
  });
  return { business: after, reversibleId };
}

export async function uniqueSlug(tx: Tx, ownerId: string, name: string) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; i < 100; i++) {
    const [exists] = await tx
      .select({ id: businesses.id })
      .from(businesses)
      .where(and(eq(businesses.ownerId, ownerId), eq(businesses.slug, slug)))
      .limit(1);
    if (!exists) return slug;
    slug = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}

export type CreateBusinessInput = {
  name: string;
  type: string;
  relationship: "owned" | "consultancy" | "client" | "future";
  role?: string | null;
  businessModel?: string | null;
  website?: string | null;
  description?: string | null;
  mission?: string | null;
  targetMarkets?: string[];
  strategicObjective?: string | null;
  whereNow?: string | null;
  nextStep?: string | null;
  priority: Business["priority"];
  lifecycleStage: Business["lifecycleStage"];
  activityThresholdDays?: number | null;
  accentColor: string;
  secondaryColor?: string | null;
  whyStarted?: string | null;
  whySuccess?: string | null;
  whyOpportunity?: string | null;
  initialMilestones?: string | null;
  isConfidential?: boolean;
  useTemplateFolders?: boolean;
  evaluation?: Record<string, string>;
};

export async function createBusiness(tx: Tx, ownerId: string, input: CreateBusinessInput, actor: Actor = "user") {
  const template = templateByKey(input.type);
  const slug = await uniqueSlug(tx, ownerId, input.name);
  const [{ maxOrder }] = await tx
    .select({ maxOrder: sql<number>`coalesce(max(${businesses.sortOrder}), 0)::int` })
    .from(businesses)
    .where(eq(businesses.ownerId, ownerId));
  const [b] = await tx
    .insert(businesses)
    .values({
      ownerId,
      slug,
      name: input.name,
      shortName: input.name.split(/\s+/)[0],
      aliases: [input.name.toLowerCase()],
      type: template.key,
      relationship: input.relationship ?? template.relationship,
      role: input.role || template.defaultRole,
      businessModel: input.businessModel ?? null,
      website: input.website ?? null,
      description: input.description ?? null,
      mission: input.mission ?? null,
      targetMarkets: input.targetMarkets ?? [],
      strategicObjective: input.strategicObjective ?? null,
      whereNow: input.whereNow ?? null,
      nextStep: input.nextStep ?? null,
      priority: input.priority ?? null,
      priorityConfirmed: input.priority != null,
      lifecycleStage: input.lifecycleStage,
      activityThresholdDays: input.activityThresholdDays ?? null,
      accentColor: input.accentColor,
      secondaryColor: input.secondaryColor ?? null,
      isConfidential: input.isConfidential ?? template.confidential,
      hiddenModules: template.hiddenModules,
      health: "no_recent_update",
      statusUpdatedAt: input.whereNow || input.nextStep ? new Date() : null,
      sortOrder: (maxOrder ?? 0) + 1,
    })
    .returning();

  const whys = [
    input.whyStarted && { kind: "why_started", content: input.whyStarted, isPrimary: true },
    input.whyOpportunity && { kind: "opportunity", content: input.whyOpportunity, isPrimary: false },
    input.whySuccess && { kind: "success", content: input.whySuccess, isPrimary: false },
  ].filter(Boolean) as { kind: string; content: string; isPrimary: boolean }[];
  if (input.evaluation) {
    for (const [k, v] of Object.entries(input.evaluation)) if (v?.trim()) whys.push({ kind: `evaluation_${k}`.slice(0, 40), content: v.trim(), isPrimary: false });
  }
  if (whys.length) await tx.insert(businessWhys).values(whys.map((w, i) => ({ ownerId, businessId: b.id, ...w, sortOrder: i })));

  if (input.useTemplateFolders !== false && template.folders.length) {
    await tx.insert(projects).values(
      template.folders.map((name, i) => ({ ownerId, businessId: b.id, name, status: "proposed" as const, isSuggested: true, sortOrder: i })),
    );
  }
  if (template.kpis.length) {
    await tx.insert(kpis).values(
      template.kpis.map((k) => ({ ownerId, businessId: b.id, name: k.name, unit: k.unit ?? null, direction: k.direction ?? "increase", isSuggested: true })),
    );
  }
  const ms = (input.initialMilestones ?? "")
    .split("\n")
    .map((s) => s.replace(/^\s*[-*•\d.)]+\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 20);
  if (ms.length) await tx.insert(milestones).values(ms.map((title, i) => ({ ownerId, businessId: b.id, title, sortOrder: i })));
  if (input.nextStep) {
    await tx.insert(tasks).values({ ownerId, businessId: b.id, title: input.nextStep.slice(0, 300), status: "planned", priority: "p1", source: "manual" });
  }
  await tx.insert(businessStatusUpdates).values({
    ownerId,
    businessId: b.id,
    lifecycleStage: input.lifecycleStage,
    priority: input.priority ?? null,
    whereNow: input.whereNow ?? null,
    nextStep: input.nextStep ?? null,
    note: "Business created.",
    source: actor,
  });
  await logActivity(tx, ownerId, { businessId: b.id, entityType: "business", entityId: b.id, action: "business.created", summary: `Created ${b.name}`, actor });
  return b;
}

export async function setBusinessArchived(tx: Tx, ownerId: string, businessId: string, archived: boolean, actor: Actor = "user") {
  const before = await getBusiness(tx, ownerId, businessId);
  if (!before) throw new Error("Business not found.");
  const patch = archived
    ? { archivedAt: new Date(), lifecycleStage: "archived" as const }
    : { archivedAt: null, lifecycleStage: before.lifecycleStage === "archived" ? ("planning" as const) : before.lifecycleStage };
  await tx.update(businesses).set(patch).where(and(eq(businesses.id, businessId), eq(businesses.ownerId, ownerId)));
  await logActivity(tx, ownerId, {
    businessId,
    entityType: "business",
    entityId: businessId,
    action: archived ? "business.archived" : "business.restored",
    summary: archived ? `Archived ${before.name} (history kept)` : `Restored ${before.name}`,
    actor,
  });
  return recordReversible(tx, ownerId, {
    source: actor,
    label: archived ? `Archive ${before.name}` : `Restore ${before.name}`,
    operations: [{ entity: "business", id: businessId, op: "update", before: snapshot(before as unknown as Record<string, unknown>, patch), after: patch }],
  });
}

export async function pauseBusiness(tx: Tx, ownerId: string, businessId: string, until: string | null, reason: string | null, actor: Actor = "user") {
  const before = await getBusiness(tx, ownerId, businessId);
  if (!before) throw new Error("Business not found.");
  await tx
    .update(businesses)
    .set({ pausedUntil: until, pauseReason: reason })
    .where(and(eq(businesses.id, businessId), eq(businesses.ownerId, ownerId)));
  await logActivity(tx, ownerId, {
    businessId,
    entityType: "business",
    entityId: businessId,
    action: until ? "business.paused" : "business.resumed",
    summary: until ? `Paused intentionally until ${until}${reason ? ` — ${reason}` : ""}` : "Pause lifted",
    actor,
  });
  return recordReversible(tx, ownerId, {
    source: actor,
    label: until ? `Pause ${before.name}` : `Resume ${before.name}`,
    operations: [{ entity: "business", id: businessId, op: "update", before: { pausedUntil: before.pausedUntil, pauseReason: before.pauseReason }, after: { pausedUntil: until, pauseReason: reason } }],
  });
}
