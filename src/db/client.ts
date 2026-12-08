/**
 * Database client factory (usable from Next.js server code, scripts and tests).
 *
 * Authorization model:
 *   withUser(userId, fn) opens a transaction, sets `app.user_id` and switches to the
 *   non-privileged `founder_app` role, so PostgreSQL Row Level Security enforces
 *   owner isolation on every query in `fn` — even if application code forgets a filter.
 *   withSystem(fn) uses the base connection role (auth, cron bookkeeping only).
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

export function createDb(url: string) {
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and configure it.");
  const client = postgres(url, {
    // Supabase transaction pooler (port 6543) does not support prepared statements.
    prepare: false,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 15,
    onnotice: () => {},
  });
  const db = drizzle({ client, schema, casing: "snake_case" });
  return Object.assign(db, { $client: client });
}

export type Db = ReturnType<typeof createDb>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function withUser<T>(db: Db, userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID_RE.test(userId)) throw new Error("Invalid user id");
  return db.transaction(async (tx) => {
    // One round trip: set_config('role', …, true) is equivalent to SET LOCAL ROLE.
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true), set_config('role', 'founder_app', true)`);
    return fn(tx);
  });
}

export async function withSystem<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(fn);
}
