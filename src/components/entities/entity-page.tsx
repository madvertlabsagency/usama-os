import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { listNavBusinesses } from "@/lib/domain/nav";
import { getDef } from "@/lib/entities/defs";
import { listEntity, loadRefOptions, refKindsOf } from "@/lib/entities/server";
import { EntityManager, type BrandMap } from "./entity-manager";

export async function loadEntityData(defKey: string, opts: { businessId?: string | null; where?: Record<string, unknown> } = {}) {
  return userTx(async (tx, user) => {
    const def = getDef(defKey);
    const [rows, refs, businesses] = await Promise.all([
      listEntity(tx, user.id, defKey, opts),
      loadRefOptions(tx, user.id, [...refKindsOf(def), "business"]),
      listNavBusinesses(tx, user.id),
    ]);
    const brands: BrandMap = Object.fromEntries(businesses.map((b) => [b.id, { name: b.name, accentColor: b.accentColor, secondaryColor: b.secondaryColor, logoAssetId: b.logoAssetId }]));
    return { rows, refs, brands, tz: user.timezone };
  });
}

export async function EntitySection({
  defKey,
  businessId,
  layout = "cards",
  title,
  where,
}: {
  defKey: string;
  businessId?: string | null;
  layout?: "cards" | "list";
  title?: string;
  where?: Record<string, unknown>;
}) {
  const d = await loadEntityData(defKey, { businessId, where });
  return <EntityManager defKey={defKey} rows={d.rows} refs={d.refs} tz={d.tz} brands={d.brands} businessId={businessId} layout={layout} title={title} />;
}

export async function EntityPage({ defKey, title, description, layout = "cards", eyebrow }: { defKey: string; title?: string; description?: string; layout?: "cards" | "list"; eyebrow?: string }) {
  const def = getDef(defKey);
  return (
    <div className="animate-in">
      <PageHeader title={title ?? def.title} description={description ?? def.description} eyebrow={eyebrow} />
      <EntitySection defKey={defKey} layout={layout} />
    </div>
  );
}
