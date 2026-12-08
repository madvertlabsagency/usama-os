import { scriptDb } from "./_db";
import { runCronTick } from "../src/lib/domain/cron";

const db = scriptDb();
runCronTick(db)
  .then((r) => console.log("Cron tick:", r))
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => db.$client.end());
