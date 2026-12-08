import "dotenv/config";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "../src/db/client";
import { databaseUrl } from "../src/db/url";

export async function runMigrations(url: string) {
  const db = createDb(url);
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.$client.end();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = databaseUrl();
  if (!url) {
    console.log("DATABASE_URL is not set; skipping migrations.");
    process.exit(0);
  }
  runMigrations(url)
    .then(() => console.log("Migrations applied."))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
