import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import { learningConcepts } from "@/db/schema";
import { reviseConceptAction } from "@/app/actions/learning";
import { ActionButton } from "@/components/common/action-button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";

export const metadata = { title: "Revision" };

const LEVELS: [number, string][] = [
  [1, "Forgot"],
  [2, "Shaky"],
  [3, "OK"],
  [4, "Good"],
  [5, "Can teach it"],
];

export default async function RevisionPage() {
  const d = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const due = await tx
      .select()
      .from(learningConcepts)
      .where(and(eq(learningConcepts.ownerId, user.id), isNull(learningConcepts.deletedAt), or(lte(learningConcepts.nextRevisionDate, today), isNull(learningConcepts.nextRevisionDate))))
      .orderBy(asc(learningConcepts.nextRevisionDate))
      .limit(50);
    return { due, today };
  });
  return (
    <div className="animate-in mx-auto max-w-3xl">
      <PageHeader title="Revision" description="Concepts due for review. Rate how well you remember each one; the next review is spaced out accordingly (1 day to 4 months)." />
      {d.due.length ? (
        <ul className="space-y-3">
          {d.due.map((c) => (
            <li key={c.id} className="glass rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-[15px] font-semibold">{c.title}</h2>
                <span className="text-xs text-muted-foreground">{c.nextRevisionDate ? `Due ${formatDate(c.nextRevisionDate)}` : "Never revised"}</span>
              </div>
              {c.summary ? <p className="mt-1 text-[13.5px] whitespace-pre-line text-muted-foreground">{c.summary}</p> : null}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {LEVELS.map(([v, l]) => (
                  <ActionButton key={v} size="sm" variant={v >= 4 ? "primary" : "outline"} action={reviseConceptAction.bind(null, c.id, v)}>
                    {l}
                  </ActionButton>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nothing due for revision" description="Add concepts in Concepts & Terms and they will come back here on a spaced schedule." />
      )}
    </div>
  );
}
