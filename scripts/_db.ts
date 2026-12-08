import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { createDb } from "../src/db/client";
import { databaseUrl } from "../src/db/url";

export function scriptDb() {
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set (.env.local).");
  return createDb(url);
}

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
