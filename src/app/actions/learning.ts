"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { implementations, learningConcepts, learningSessions } from "@/db/schema";
import { recordReversible } from "@/lib/domain/reversible";
import { runAction, UserError } from "@/lib/action";
import { logActivity } from "@/lib/domain/activity";
import { nextRevision } from "@/lib/intelligence/revision";
import { assertRefsOwnedSimple } from "@/lib/domain/ownership";
import { optDate, optText } from "@/lib/validation";

const uuid = z.uuid();

/** Record a revision with a self-rated understanding (1–5); schedules the next one. */
export async function reviseConceptAction(id: string, understanding: number) {
  return runAction(async ({ tx, user, today }) => {
    const u = z.number().int().min(1).max(5).parse(understanding);
    const [c] = await tx.select().from(learningConcepts).where(and(eq(learningConcepts.ownerId, user.id), eq(learningConcepts.id, uuid.parse(id)))).limit(1);
    if (!c) throw new UserError("Concept not found.");
    const next = nextRevision(today, c.revisionCount + 1, u);
    await tx.update(learningConcepts).set({ understanding: u, revisionCount: c.revisionCount + 1, lastRevisedAt: new Date(), nextRevisionDate: next, updatedAt: new Date() }).where(eq(learningConcepts.id, c.id));
    await logActivity(tx, user.id, { entityType: "concept", entityId: c.id, action: "concept.revised", summary: `Revised: ${c.title}` });
    return { next };
  }, { message: "Revision recorded" });
}

const STAGES = ["learned", "understood", "planned", "implementing", "implemented", "testing", "results_measured", "optimized", "documented"] as const;

const implSchema = z.object({
  conceptId: uuid,
  businessId: uuid,
  stage: z.enum(STAGES).default("planned"),
  plan: optText(2000),
  successCriteria: optText(1000),
  expectedResult: optText(1000),
  actualResult: optText(2000),
  lessonsLearned: optText(2000),
  evidence: optText(2000),
  implementedOn: optDate,
  followUpDate: optDate,
});

/** Create or update a concept → business implementation. Advancing the stage is meaningful progress. */
export async function saveImplementationAction(id: string | null, input: z.input<typeof implSchema>) {
  return runAction(async ({ tx, user }) => {
    const data = implSchema.parse(input);
    await assertRefsOwnedSimple(tx, user.id, { concept: data.conceptId, business: data.businessId });
    let before: typeof implementations.$inferSelect | undefined;
    if (id) {
      [before] = await tx.select().from(implementations).where(and(eq(implementations.ownerId, user.id), eq(implementations.id, uuid.parse(id)))).limit(1);
      if (!before) throw new UserError("Implementation not found.");
    }
    const [row] = before
      ? await tx.update(implementations).set({ ...data, updatedAt: new Date() }).where(eq(implementations.id, before.id)).returning()
      : await tx.insert(implementations).values({ ...data, ownerId: user.id, relevance: "accepted" }).returning();
    const advanced = !before || STAGES.indexOf(data.stage) > STAGES.indexOf(before.stage as (typeof STAGES)[number]);
    if (advanced) {
      await logActivity(tx, user.id, {
        businessId: data.businessId,
        entityType: "implementation",
        entityId: row.id,
        action: "implementation.advanced",
        summary: `Learning applied — stage: ${data.stage.replace(/_/g, " ")}`,
        meaningful: STAGES.indexOf(data.stage) >= STAGES.indexOf("implementing"),
      });
    }
    return { id: row.id };
  }, { message: "Saved" });
}

const sessionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minutes: z.coerce.number().int().min(1).max(16 * 60),
  courseId: z.preprocess((v) => (v === "" ? null : v), z.uuid().nullable()),
  kind: z.enum(["study", "revision", "test", "practice"]).default("study"),
  notes: optText(1000),
});

/** Log a study session for Mission 90 (or any course). */
export async function logLearningSessionAction(fd: FormData) {
  const raw = Object.fromEntries(fd);
  return runAction(async ({ tx, user }) => {
    const data = sessionSchema.parse(raw);
    await assertRefsOwnedSimple(tx, user.id, { course: data.courseId });
    const [row] = await tx.insert(learningSessions).values({ ...data, ownerId: user.id }).returning();
    await logActivity(tx, user.id, { entityType: "learning_session", entityId: row.id, action: "learning.session_logged", summary: `Studied ${data.minutes} min (${data.kind})` });
    const reversibleId = await recordReversible(tx, user.id, { source: "user", label: "Log study session", operations: [{ entity: "learning_session", id: row.id, op: "create" }] });
    return { id: row.id, reversibleId };
  }, { message: "Study session logged" });
}
