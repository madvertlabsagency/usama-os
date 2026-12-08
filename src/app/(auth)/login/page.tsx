import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { countUsers } from "@/lib/auth/core";
import { LoginForm } from "../auth-forms";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  if ((await countUsers(getDb())) === 0) redirect("/setup");
  const { next } = await searchParams;
  return <LoginForm next={next} />;
}
