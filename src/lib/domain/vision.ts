import { and, asc, eq, isNull } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { businesses, businessWhys, strategicAlignments, visionAreas } from "@/db/schema";

export async function loadVisionBoard(tx: Tx, ownerId: string) {
  const [bizRows, whyRows, areaRows, alignRows] = await Promise.all([
    tx
      .select()
      .from(businesses)
      .where(and(eq(businesses.ownerId, ownerId), isNull(businesses.deletedAt), isNull(businesses.archivedAt)))
      .orderBy(asc(businesses.sortOrder)),
    tx.select().from(businessWhys).where(eq(businessWhys.ownerId, ownerId)).orderBy(asc(businessWhys.sortOrder), asc(businessWhys.createdAt)),
    tx.select().from(visionAreas).where(eq(visionAreas.ownerId, ownerId)).orderBy(asc(visionAreas.sortOrder)),
    tx.select().from(strategicAlignments).where(eq(strategicAlignments.ownerId, ownerId)),
  ]);
  const areaById = new Map(areaRows.map((a) => [a.id, a]));
  const ventures = bizRows.map((b) => {
    const whys = whyRows.filter((w) => w.businessId === b.id);
    const areas = alignRows
      .filter((a) => a.businessId === b.id)
      .map((a) => areaById.get(a.visionAreaId))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
    return {
      business: b,
      primary: whys.find((w) => w.isPrimary) ?? whys.find((w) => w.kind === "why_started") ?? null,
      represents: whys.filter((w) => ["strategic_importance", "long_term_benefit", "future_doors", "financial", "skills", "relationships", "opportunity"].includes(w.kind)),
      success: whys.find((w) => w.kind === "success") ?? null,
      reminder: whys.find((w) => w.kind === "reminder") ?? null,
      areas,
    };
  });
  const areas = areaRows.map((a) => ({ ...a, businessCount: new Set(alignRows.filter((x) => x.visionAreaId === a.id && x.businessId).map((x) => x.businessId)).size }));
  return { ventures, areas };
}

/** Split a paragraph like "A. B. C." into readable bullet points. */
export function toPoints(text: string): string[] {
  return text
    .split(/(?<=\.)\s+(?=[A-Z])/)
    .map((s) => s.trim().replace(/\.$/, ""))
    .filter(Boolean);
}
