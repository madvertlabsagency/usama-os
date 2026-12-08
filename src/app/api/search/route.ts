import { and, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getDb, withUser } from "@/db";
import { businesses, decisions, goals, ideas, learningConcepts, notes, projects, sops, tasks } from "@/db/schema";

type Hit = { type: string; id: string; title: string; subtitle?: string | null; href: string };

/** Owner-scoped search across the main records (RLS + explicit owner filter). */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return Response.json({ results: [] });
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

  const results = await withUser(getDb(), user.id, async (tx) => {
    const own = <T extends { ownerId: unknown }>(t: T) => eq((t as unknown as typeof tasks).ownerId, user.id);
    const [biz, ts, ps, gs, ds, is, ns, ss, cs] = await Promise.all([
      tx.select({ id: businesses.id, title: businesses.name, slug: businesses.slug, sub: businesses.tagline }).from(businesses).where(and(own(businesses), isNull(businesses.deletedAt), or(ilike(businesses.name, like), ilike(businesses.description, like)) as SQL)).limit(5),
      tx.select({ id: tasks.id, title: tasks.title, sub: tasks.status }).from(tasks).where(and(own(tasks), isNull(tasks.deletedAt), ilike(tasks.title, like))).limit(8),
      tx.select({ id: projects.id, title: projects.name }).from(projects).where(and(own(projects), isNull(projects.deletedAt), ilike(projects.name, like))).limit(5),
      tx.select({ id: goals.id, title: goals.title }).from(goals).where(and(own(goals), isNull(goals.deletedAt), ilike(goals.title, like))).limit(5),
      tx.select({ id: decisions.id, title: decisions.title }).from(decisions).where(and(own(decisions), isNull(decisions.deletedAt), ilike(decisions.title, like))).limit(5),
      tx.select({ id: ideas.id, title: ideas.title }).from(ideas).where(and(own(ideas), isNull(ideas.deletedAt), ilike(ideas.title, like))).limit(5),
      tx.select({ id: notes.id, title: notes.title }).from(notes).where(and(own(notes), isNull(notes.deletedAt), or(ilike(notes.title, like), ilike(notes.body, like)) as SQL)).limit(5),
      tx.select({ id: sops.id, title: sops.title }).from(sops).where(and(own(sops), isNull(sops.deletedAt), ilike(sops.title, like))).limit(5),
      tx.select({ id: learningConcepts.id, title: learningConcepts.title }).from(learningConcepts).where(and(own(learningConcepts), isNull(learningConcepts.deletedAt), ilike(learningConcepts.title, like))).limit(5),
    ]);
    const out: Hit[] = [
      ...biz.map((r) => ({ type: "Business", id: r.id, title: r.title, subtitle: r.sub, href: `/b/${r.slug}` })),
      ...ts.map((r) => ({ type: "Task", id: r.id, title: r.title, subtitle: r.sub.replace(/_/g, " "), href: `/tasks?task=${r.id}` })),
      ...ps.map((r) => ({ type: "Project", id: r.id, title: r.title, href: `/projects?q=${encodeURIComponent(r.title)}` })),
      ...gs.map((r) => ({ type: "Goal", id: r.id, title: r.title, href: `/goals?q=${encodeURIComponent(r.title)}` })),
      ...ds.map((r) => ({ type: "Decision", id: r.id, title: r.title, href: `/decisions?q=${encodeURIComponent(r.title)}` })),
      ...is.map((r) => ({ type: "Idea", id: r.id, title: r.title, href: `/ideas?q=${encodeURIComponent(r.title)}` })),
      ...ns.map((r) => ({ type: "Note", id: r.id, title: r.title, href: `/journal?q=${encodeURIComponent(r.title)}` })),
      ...ss.map((r) => ({ type: "SOP", id: r.id, title: r.title, href: `/sops?q=${encodeURIComponent(r.title)}` })),
      ...cs.map((r) => ({ type: "Concept", id: r.id, title: r.title, href: `/learning/concepts?q=${encodeURIComponent(r.title)}` })),
    ];
    return out;
  });
  return Response.json({ results }, { headers: { "Cache-Control": "private, no-store" } });
}
