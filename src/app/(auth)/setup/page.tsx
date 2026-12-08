import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { countUsers } from "@/lib/auth/core";
import { SetupForm } from "../auth-forms";

export const metadata = { title: "Set up" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if ((await countUsers(getDb())) > 0) redirect("/login");
  return <SetupForm needsToken={Boolean(process.env.SETUP_TOKEN) || process.env.NODE_ENV === "production"} />;
}
