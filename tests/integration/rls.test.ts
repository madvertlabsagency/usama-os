import { afterAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { createDb, withUser } from "@/db/client";
import { businesses, users } from "@/db/schema";
import { createUser } from "@/lib/auth/core";
import { seedWorkspace } from "@/lib/domain/seed";

const db = createDb(process.env.DATABASE_URL!);
const stamp = Date.now();
const created: string[] = [];

afterAll(async () => {
  if (created.length) await db.delete(users).where(inArray(users.id, created));
  await db.$client.end();
});

describe("row-level security", () => {
  it("isolates one founder's businesses from another", async () => {
    const a = await createUser(db, { email: `a${stamp}@test.local`, name: "A", password: "correct-horse-battery" });
    const b = await createUser(db, { email: `b${stamp}@test.local`, name: "B", password: "correct-horse-battery" });
    created.push(a.id, b.id);
    await withUser(db, a.id, (tx) => seedWorkspace(tx, a.id));

    const mine = await withUser(db, a.id, (tx) => tx.select().from(businesses));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((r) => r.ownerId === a.id)).toBe(true);
    expect(mine.some((r) => r.name === "Markhor Patches" && r.priority === null)).toBe(true);

    // B sees nothing and cannot modify A's rows, even without an ownerId filter.
    const theirs = await withUser(db, b.id, (tx) => tx.select().from(businesses));
    expect(theirs).toHaveLength(0);
    const updated = await withUser(db, b.id, (tx) => tx.update(businesses).set({ name: "hijacked" }).where(eq(businesses.id, mine[0].id)).returning());
    expect(updated).toHaveLength(0);
    await expect(withUser(db, b.id, (tx) => tx.insert(businesses).values({ ...mine[0], id: undefined, slug: `x${stamp}`, ownerId: a.id } as never))).rejects.toThrow();
  });
});
