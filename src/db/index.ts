import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import * as schema from "./schema";
import { createDb } from "./client";

export { schema };
export type { Db, Tx } from "./client";
export { withUser, withSystem } from "./client";

const globalForDb = globalThis as unknown as { __fosDb?: ReturnType<typeof createDb> };

export function getDb() {
  if (!globalForDb.__fosDb) globalForDb.__fosDb = createDb(process.env.DATABASE_URL!);
  return globalForDb.__fosDb;
}

// Re-exported for convenience in route handlers.
export { drizzle, postgres, sql };
