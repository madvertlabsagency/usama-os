import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";
import { implementations, learningConcepts } from "@/db/schema";
import { ImplMatrix } from "@/components/learning/impl-matrix";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { loadPortfolio } from "@/lib/domain/portfolio";

export const metadata = { title: "Implementation Matrix" };

export default async function ImplementationPage() {
  const d = await userTx(async (tx, user) => {
    const [concepts, impls, portfolio] = await Promise.all([
      tx.select({ id: learningConcepts.id, title: learningConcepts.title }).from(learningConcepts).where(and(eq(learningConcepts.ownerId, user.id), isNull(learningConcepts.deletedAt))).orderBy(asc(learningConcepts.title)),
      tx.select().from(implementations).where(and(eq(implementations.ownerId, user.id), isNull(implementations.deletedAt))),
      loadPortfolio(tx, user.id, user.timezone),
    ]);
    return { concepts, impls, businesses: portfolio.filter((e) => e.section !== "future").map((e) => e.business) };
  });
  return (
    <div className="animate-in space-y-4">
      <PageHeader eyebrow="Mission 90" title="Learning → implementation" description="Each cell is one concept applied to one business. Moving a cell to Implementing or beyond counts as real progress for that business." />
      {d.concepts.length ? (
        <ImplMatrix
          concepts={d.concepts}
          businesses={d.businesses.map((b) => ({ id: b.id, name: b.name, shortName: b.shortName, accentColor: b.accentColor, secondaryColor: b.secondaryColor, logoAssetId: b.logoAssetId }))}
          impls={d.impls.map((i) => ({ id: i.id, conceptId: i.conceptId, businessId: i.businessId, stage: i.stage, plan: i.plan, successCriteria: i.successCriteria, expectedResult: i.expectedResult, actualResult: i.actualResult, lessonsLearned: i.lessonsLearned, followUpDate: i.followUpDate }))}
        />
      ) : (
        <EmptyState
          title="No concepts yet"
          description="Write down concepts as you learn them, then apply each one to the businesses where it fits."
          action={
            <Link href="/learning/concepts">
              <Button tabIndex={-1}>Add a concept</Button>
            </Link>
          }
        />
      )}
    </div>
  );
}
