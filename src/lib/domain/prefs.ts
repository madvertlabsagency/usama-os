import { eq } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { userPreferences, type Preferences } from "@/db/schema";

export async function getPreferences(tx: Tx, ownerId: string): Promise<Preferences> {
  const [row] = await tx.select().from(userPreferences).where(eq(userPreferences.ownerId, ownerId)).limit(1);
  if (row) return row;
  const [created] = await tx.insert(userPreferences).values({ ownerId }).onConflictDoNothing().returning();
  if (created) return created;
  const [again] = await tx.select().from(userPreferences).where(eq(userPreferences.ownerId, ownerId)).limit(1);
  return again;
}
