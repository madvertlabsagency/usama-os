"use server";
import { BUSINESS_MODULES } from "@/lib/constants";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { businesses, businessWhys } from "@/db/schema";
import { runAction, UserError } from "@/lib/action";
import { logActivity } from "@/lib/domain/activity";
import { createBusiness, getBusiness, pauseBusiness, setBusinessArchived, updateBusinessStatus } from "@/lib/domain/businesses";
import { setBusinessLogo, storeImage } from "@/lib/domain/media";
import { recordReversible, snapshot } from "@/lib/domain/reversible";
import { businessCreateSchema, businessSettingsSchema, formToObject, optDate, optText, statusUpdateSchema } from "@/lib/validation";

const id = z.uuid();

export async function updateStatusAction(businessId: string, input: FormData | Record<string, unknown>) {
  const raw = input instanceof FormData ? formToObject(input) : input;
  return runAction(async ({ tx, user }) => {
    const data = statusUpdateSchema.parse(raw);
    await updateBusinessStatus(tx, user.id, id.parse(businessId), data, { actor: "user" });
    return { businessId };
  }, { message: "Status updated" });
}

export async function createBusinessAction(fd: FormData) {
  const raw = formToObject(fd);
  const evaluation: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (k.startsWith("eval_") && typeof v === "string") evaluation[k.slice(5)] = v;
  return runAction(async ({ tx, user }) => {
    const data = businessCreateSchema.parse({ ...raw, evaluation });
    const b = await createBusiness(tx, user.id, { ...data, targetMarkets: data.targetMarkets ?? [] }, "user");
    return { slug: b.slug, id: b.id };
  }, { message: "Business created" });
}

export async function saveBusinessSettingsAction(businessId: string, fd: FormData) {
  const raw = formToObject(fd);
  if (fd.get("modulesShown")) {
    const visible = new Set(fd.getAll("visibleModules").map(String));
    raw.hiddenModules = BUSINESS_MODULES.map(([k]) => k as string).filter((k) => !visible.has(k));
  }
  return runAction(async ({ tx, user }) => {
    const data = businessSettingsSchema.parse(raw);
    const before = await getBusiness(tx, user.id, id.parse(businessId));
    if (!before) throw new UserError("Business not found.");
    const [after] = await tx
      .update(businesses)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(businesses.ownerId, user.id), eq(businesses.id, before.id)))
      .returning();
    const reversibleId = await recordReversible(tx, user.id, {
      source: "user",
      label: `Edit settings of ${before.name}`,
      operations: [{ entity: "business", id: before.id, op: "update", before: snapshot(before, data), after: snapshot(after, data) }],
    });
    await logActivity(tx, user.id, { businessId: before.id, entityType: "business", entityId: before.id, action: "business.settings_updated", summary: `Updated settings of ${after.name}` });
    return { slug: after.slug, reversibleId };
  }, { message: "Settings saved" });
}

export async function uploadLogoAction(businessId: string, slot: "logo" | "wordmark", fd: FormData) {
  const file = fd.get("file");
  return runAction(async ({ tx, user }) => {
    if (!(file instanceof File) || file.size === 0) throw new UserError("Choose an image file.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const stored = await storeImage(tx, user.id, bytes, file.name.slice(0, 200), slot);
    if (!stored.ok) throw new UserError(stored.error);
    await setBusinessLogo(tx, user.id, id.parse(businessId), slot === "wordmark" ? "wordmark" : "logo", stored.id);
    return { assetId: stored.id };
  }, { message: slot === "wordmark" ? "Wordmark updated" : "Logo updated" });
}

export async function removeLogoAction(businessId: string, slot: "logo" | "wordmark") {
  return runAction(async ({ tx, user }) => {
    await setBusinessLogo(tx, user.id, id.parse(businessId), slot === "wordmark" ? "wordmark" : "logo", null);
    return { businessId };
  }, { message: "Logo removed" });
}

/** Archiving a whole business is high-impact: the UI asks for explicit confirmation first. */
export async function archiveBusinessAction(businessId: string, archived: boolean, confirmName?: string) {
  return runAction(async ({ tx, user }) => {
    const b = await getBusiness(tx, user.id, id.parse(businessId));
    if (!b) throw new UserError("Business not found.");
    if (archived && confirmName?.trim().toLowerCase() !== b.name.toLowerCase()) throw new UserError("Type the business name exactly to confirm archiving.");
    const reversibleId = await setBusinessArchived(tx, user.id, b.id, archived, "user");
    return { reversibleId };
  }, { message: archived ? "Business archived" : "Business restored" });
}

export async function pauseBusinessAction(businessId: string, fd: FormData) {
  return runAction(async ({ tx, user }) => {
    const until = optDate.parse(fd.get("until"));
    const reason = optText(500).parse(fd.get("reason"));
    const reversibleId = await pauseBusiness(tx, user.id, id.parse(businessId), until, reason, "user");
    return { reversibleId };
  }, { message: "Pause updated" });
}

const whySchema = z.object({ kind: z.string().min(1).max(40), content: z.string().trim().min(1).max(4000), isPrimary: z.boolean().optional() });

export async function saveWhyAction(businessId: string, whyId: string | null, input: z.input<typeof whySchema>) {
  return runAction(async ({ tx, user }) => {
    const data = whySchema.parse(input);
    const bid = id.parse(businessId);
    if (!(await getBusiness(tx, user.id, bid))) throw new UserError("Business not found.");
    if (data.isPrimary) {
      await tx.update(businessWhys).set({ isPrimary: false }).where(and(eq(businessWhys.ownerId, user.id), eq(businessWhys.businessId, bid)));
    }
    if (whyId) {
      await tx
        .update(businessWhys)
        .set({ kind: data.kind, content: data.content, isPrimary: data.isPrimary ?? false, updatedAt: new Date() })
        .where(and(eq(businessWhys.ownerId, user.id), eq(businessWhys.id, id.parse(whyId))));
    } else {
      await tx.insert(businessWhys).values({ ownerId: user.id, businessId: bid, kind: data.kind, content: data.content, isPrimary: data.isPrimary ?? false, sortOrder: 99 });
    }
    await logActivity(tx, user.id, { businessId: bid, entityType: "why", entityId: whyId ?? bid, action: "why.updated", summary: "Updated strategic WHY" });
    return { businessId: bid };
  }, { message: "WHY saved" });
}

export async function deleteWhyAction(whyId: string) {
  return runAction(async ({ tx, user }) => {
    const [row] = await tx
      .delete(businessWhys)
      .where(and(eq(businessWhys.ownerId, user.id), eq(businessWhys.id, id.parse(whyId))))
      .returning();
    if (!row) throw new UserError("Not found.");
    const reversibleId = await recordReversible(tx, user.id, { source: "user", label: "Delete WHY", operations: [{ entity: "why", id: row.id, op: "delete", before: row as unknown as Record<string, unknown> }] });
    return { reversibleId };
  }, { message: "Removed" });
}
