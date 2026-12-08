import { config } from "dotenv";
import { runMigrations } from "../scripts/migrate";

export default async function setup() {
  config({ path: ".env.local", quiet: true });
  const url = process.env.TEST_DATABASE_URL ?? (process.env.DATABASE_URL ?? "").replace(/\/founder_os(\?|$)/, "/founder_os_test$1");
  if (!url.includes("test")) throw new Error("Refusing to run tests against a non-test database.");
  await runMigrations(url);
}
