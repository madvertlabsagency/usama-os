import { and, asc, eq, isNull } from "drizzle-orm";
import { LogoUploader } from "@/components/biz/logo-uploader";
import { PageHeader } from "@/components/ui/misc";
import { businesses } from "@/db/schema";
import { userTx } from "@/lib/db";

export const metadata = { title: "Brand logos" };

export default async function LogosPage() {
  const list = await userTx((tx, user) =>
    tx
      .select({
        id: businesses.id,
        name: businesses.name,
        shortName: businesses.shortName,
        accentColor: businesses.accentColor,
        secondaryColor: businesses.secondaryColor,
        logoAssetId: businesses.logoAssetId,
        wordmarkAssetId: businesses.wordmarkAssetId,
      })
      .from(businesses)
      .where(and(eq(businesses.ownerId, user.id), isNull(businesses.deletedAt)))
      .orderBy(asc(businesses.sortOrder)),
  );
  const missing = list.filter((b) => !b.logoAssetId).length;
  return (
    <div className="animate-in">
      <PageHeader
        eyebrow="Settings"
        title="Brand logos"
        description={`Upload each business's logo once and it appears everywhere — sidebar, dashboard, Vision Board, tasks and search. Drag an image onto a card or use the button. PNG, JPG or WebP up to 2 MB. Logos are stored privately in your database, never in a public folder.${missing ? ` ${missing} still use a monogram.` : ""}`}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((b) => (
          <LogoUploader key={b.id} business={b} />
        ))}
      </div>
    </div>
  );
}
