import { AppShell } from "@/components/shell/app-shell";
import { userTx } from "@/lib/db";
import { listNavBusinesses, shellCounts } from "@/lib/domain/nav";
import { todayISO } from "@/lib/dates";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, businesses, counts } = await userTx(async (tx, user) => ({
    user,
    businesses: await listNavBusinesses(tx, user.id),
    counts: await shellCounts(tx, user.id, todayISO(user.timezone)),
  }));
  return (
    <AppShell user={{ name: user.name, email: user.email }} businesses={businesses} counts={counts}>
      {children}
    </AppShell>
  );
}
