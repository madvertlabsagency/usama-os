import { TaskBoard } from "@/components/tasks/task-board";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { listNavBusinesses } from "@/lib/domain/nav";
import { TASK_VIEWS, listTasks, type TaskView } from "@/lib/domain/tasks";
import { todayISO } from "@/lib/dates";

export const metadata = { title: "Master Tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view = (TASK_VIEWS.some(([v]) => v === sp.view) ? sp.view : "all") as TaskView;
  const layout = sp.layout === "board" ? "board" : "list";
  const data = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const [tasks, businesses] = await Promise.all([
      listTasks(tx, user.id, { view: layout === "board" && view === "all" ? undefined : view, businessId: sp.business ?? null, priority: sp.priority ?? null }, today),
      listNavBusinesses(tx, user.id),
    ]);
    return { tasks, businesses, today };
  });
  return (
    <div className="animate-in">
      <PageHeader title="Master Tasks" description="Every task across every business. Select several to reschedule, reprioritise or complete them at once." />
      <TaskBoard tasks={data.tasks} today={data.today} businesses={data.businesses} view={view} layout={layout} />
    </div>
  );
}
