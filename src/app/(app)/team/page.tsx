import { EntitySection } from "@/components/entities/entity-page";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { listTasks, type TaskRow } from "@/lib/domain/tasks";
import { formatDate, todayISO } from "@/lib/dates";

export const metadata = { title: "Team & Delegation" };

export default async function TeamPage() {
  const d = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const [delegated, waiting] = await Promise.all([listTasks(tx, user.id, { view: "delegated" }, today), listTasks(tx, user.id, { view: "waiting" }, today)]);
    return { delegated, waiting, today };
  });
  return (
    <div className="animate-in space-y-8">
      <PageHeader title="Team & delegation" description="Who helps with what, what you have handed over, and what you are waiting on." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 text-[15px] font-semibold">Delegated ({d.delegated.length})</h2>
          <PeopleTaskList rows={d.delegated} today={d.today} empty="Assign a task to a team member and it appears here." />
        </div>
        <div>
          <h2 className="mb-2 text-[15px] font-semibold">Waiting for others ({d.waiting.length})</h2>
          <PeopleTaskList rows={d.waiting} today={d.today} empty="Nothing is waiting on anyone." />
        </div>
      </div>
      <EntitySection defKey="team_member" title="People" />
    </div>
  );
}

function PeopleTaskList({ rows, empty, today }: { rows: TaskRow[]; empty: string; today: string }) {
  return rows.length ? (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {rows.map((t) => (
        <li key={t.id} className="flex items-center gap-2 px-3 py-2 text-[13.5px]">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: t.businessColor ?? "var(--muted-foreground)" }} />
          <span className="min-w-0 flex-1 truncate">{t.title}</span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {t.waitingOn ?? ""}
            {t.dueDate ? ` · ${t.dueDate < today ? "overdue " : ""}${formatDate(t.dueDate)}` : ""}
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-muted-foreground">{empty}</p>
  );
}
