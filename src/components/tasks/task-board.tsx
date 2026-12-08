"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { Kanban, List, Plus, Search, X } from "lucide-react";
import { bulkTaskAction, updateTaskAction } from "@/app/actions/tasks";
import { report } from "@/components/feedback";
import { useShell } from "@/components/shell/shell-context";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/misc";
import { PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import { addDays, relativeDay, startOfWeek, type ISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { TaskRow, type TaskRowData } from "./task-row";

const VIEWS: [string, string][] = [
  ["all", "All open"],
  ["today", "Today"],
  ["this_week", "This week"],
  ["upcoming", "Upcoming"],
  ["overdue", "Overdue"],
  ["high_priority", "High priority"],
  ["waiting", "Waiting"],
  ["delegated", "Delegated"],
  ["blocked", "Blocked"],
  ["unscheduled", "Unscheduled"],
  ["suggested", "Suggested"],
  ["completed", "Completed"],
];
const BOARD_COLUMNS = ["backlog", "planned", "in_progress", "waiting", "blocked", "in_review", "completed"] as const;

function groupByDate(tasks: TaskRowData[], today: ISODate) {
  const weekEnd = addDays(startOfWeek(today, 1), 6);
  const groups: [string, TaskRowData[]][] = [
    ["Overdue", []],
    ["Today", []],
    ["Tomorrow", []],
    ["Later this week", []],
    ["Later", []],
    ["No date", []],
    ["Completed", []],
  ];
  const at = (label: string) => groups.find((g) => g[0] === label)![1];
  for (const t of tasks) {
    const d = t.dueDate ?? t.plannedFor ?? null;
    if (t.status === "completed") at("Completed").push(t);
    else if (!d) at("No date").push(t);
    else if (d < today) at("Overdue").push(t);
    else if (d === today) at("Today").push(t);
    else if (d === addDays(today, 1)) at("Tomorrow").push(t);
    else if (d <= weekEnd) at("Later this week").push(t);
    else at("Later").push(t);
  }
  return groups.filter(([, l]) => l.length);
}

export function TaskBoard({
  tasks,
  today,
  businesses,
  view,
  layout,
  fixedBusinessId,
  basePath,
}: {
  tasks: TaskRowData[];
  today: ISODate;
  businesses: { id: string; name: string }[];
  view: string;
  layout: "list" | "board";
  fixedBusinessId?: string | null;
  basePath?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { openQuickAdd } = useShell();
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [q, setQ] = React.useState(params.get("q") ?? "");
  const [pending, start] = React.useTransition();
  const base = basePath ?? pathname;

  const setParam = (k: string, v: string | null) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    router.push(`${base}?${p.toString()}`, { scroll: false });
  };

  React.useEffect(() => setSelected(new Set()), [view, tasks.length]);

  const filtered = q ? tasks.filter((t) => t.title.toLowerCase().includes(q.toLowerCase())) : tasks;
  const ids = [...selected];

  function bulk(op: Parameters<typeof bulkTaskAction>[0]["op"], value?: string | null) {
    start(async () => {
      const res = await bulkTaskAction({ ids, op, value });
      if (report(res, { success: `${ids.length} task${ids.length === 1 ? "" : "s"} updated` })) {
        setSelected(new Set());
        router.refresh();
      }
    });
  }

  return (
    <div>
      <div className="no-scrollbar -mx-4 mb-3 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {VIEWS.map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => setParam("view", v === "all" ? null : v)}
            className={cn("shrink-0 rounded-lg px-2.5 py-1 text-[12.5px]", view === v ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-40 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter tasks" className="h-8 pl-8" aria-label="Filter tasks" />
        </div>
        {!fixedBusinessId ? (
          <Select value={params.get("business") ?? ""} onChange={(e) => setParam("business", e.target.value || null)} className="h-8 w-auto" aria-label="Business">
            <option value="">All businesses</option>
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        ) : null}
        <Select value={params.get("priority") ?? ""} onChange={(e) => setParam("priority", e.target.value || null)} className="h-8 w-auto" aria-label="Priority">
          <option value="">Any priority</option>
          {PRIORITIES.slice(0, 4).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
        <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
          <button type="button" aria-label="List view" aria-pressed={layout === "list"} onClick={() => setParam("layout", null)} className={cn("rounded-md p-1.5", layout === "list" ? "bg-accent" : "text-muted-foreground")}>
            <List className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Board view" aria-pressed={layout === "board"} onClick={() => setParam("layout", "board")} className={cn("rounded-md p-1.5", layout === "board" ? "bg-accent" : "text-muted-foreground")}>
            <Kanban className="h-4 w-4" />
          </button>
        </div>
        <Button size="sm" className="ml-auto" onClick={() => openQuickAdd({ businessId: fixedBusinessId })}>
          <Plus /> New task
        </Button>
      </div>

      {selected.size > 0 ? (
        <div className="glass-solid sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-1.5 rounded-xl px-3 py-2 text-[13px]">
          <span className="mr-1 font-medium">{selected.size} selected</span>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => bulk("complete")}>
            Complete
          </Button>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => bulk("move_today")}>
            Today
          </Button>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => bulk("move_tomorrow")}>
            Tomorrow
          </Button>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => bulk("move_next_week")}>
            Next week
          </Button>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => bulk("not_this_week")}>
            Not this week
          </Button>
          <Select className="h-8 w-auto" aria-label="Set priority" value="" onChange={(e) => e.target.value && bulk("set_priority", e.target.value)}>
            <option value="">Priority…</option>
            {PRIORITIES.slice(0, 4).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="ghost" className="text-danger" disabled={pending} onClick={() => bulk("delete")}>
            Delete
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Clear selection" className="ml-auto" onClick={() => setSelected(new Set())}>
            <X />
          </Button>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState
          title={view === "completed" ? "No completed tasks yet" : "No tasks here"}
          description={view === "suggested" ? "Suggested tasks come from your business context. Accept them by scheduling or editing." : "Add a task, or switch view."}
          action={<Button size="sm" onClick={() => openQuickAdd({ businessId: fixedBusinessId })}><Plus /> New task</Button>}
        />
      ) : layout === "board" ? (
        <Board tasks={filtered} today={today} />
      ) : (
        <div className="space-y-5">
          {groupByDate(filtered, today).map(([label, list]) => (
            <section key={label}>
              <div className="mb-1 flex items-center gap-2 px-1">
                <input
                  type="checkbox"
                  aria-label={`Select all in ${label}`}
                  className="h-3.5 w-3.5 accent-[var(--primary)]"
                  checked={list.every((t) => selected.has(t.id))}
                  onChange={(e) =>
                    setSelected((s) => {
                      const n = new Set(s);
                      for (const t of list) e.target.checked ? n.add(t.id) : n.delete(t.id);
                      return n;
                    })
                  }
                />
                <h3 className={cn("text-[12px] font-semibold tracking-wide uppercase", label === "Overdue" ? "text-rose-400" : "text-muted-foreground")}>{label}</h3>
                <span className="text-[11px] text-muted-foreground">{list.length}</span>
              </div>
              <div className="glass rounded-2xl p-1">
                {list.map((t) => (
                  <TaskRow
                    key={t.id}
                    task={t}
                    today={today}
                    showBusiness={!fixedBusinessId}
                    selected={selected.has(t.id)}
                    onSelect={(v) =>
                      setSelected((s) => {
                        const n = new Set(s);
                        v ? n.add(t.id) : n.delete(t.id);
                        return n;
                      })
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function Board({ tasks, today }: { tasks: TaskRowData[]; today: ISODate }) {
  const router = useRouter();
  const { openTask } = useShell();
  const [local, setLocal] = React.useState(tasks);
  React.useEffect(() => setLocal(tasks), [tasks]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }));

  async function onDragEnd(e: DragEndEvent) {
    const id = String(e.active.id);
    const status = e.over?.id ? String(e.over.id) : null;
    const t = local.find((x) => x.id === id);
    if (!status || !t || t.status === status) return;
    setLocal((l) => l.map((x) => (x.id === id ? { ...x, status } : x)));
    const res = await updateTaskAction(id, { status });
    if (!report(res, { success: `Moved to ${TASK_STATUSES.find(([v]) => v === status)?.[1]}` })) setLocal(tasks);
    router.refresh();
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
        {BOARD_COLUMNS.map((col) => (
          <Column key={col} id={col} label={TASK_STATUSES.find(([v]) => v === col)?.[1] ?? col} count={local.filter((t) => t.status === col).length}>
            {local
              .filter((t) => t.status === col)
              .map((t) => (
                <Card key={t.id} task={t} today={today} onOpen={() => openTask(t.id)} />
              ))}
          </Column>
        ))}
      </div>
    </DndContext>
  );
}

function Column({ id, label, count, children }: { id: string; label: string; count: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={cn("glass flex w-72 shrink-0 flex-col rounded-2xl p-2 transition-colors", isOver && "ring-2 ring-primary/50")}>
      <div className="flex items-center justify-between px-2 py-1.5 text-[12px] font-semibold text-muted-foreground uppercase">
        {label}
        <span className="tabular-nums">{count}</span>
      </div>
      <div className="flex min-h-24 flex-col gap-2">{children}</div>
    </div>
  );
}

function Card({ task, today, onOpen }: { task: TaskRowData; today: ISODate; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn("cursor-grab rounded-xl border border-border bg-card-solid p-3 text-[13px] shadow-sm active:cursor-grabbing", isDragging && "z-50 opacity-90 shadow-2xl")}
    >
      <div className="font-medium">{task.title}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
        {task.businessName ? (
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: task.businessColor ?? undefined }} />
            {task.businessName}
          </span>
        ) : null}
        {task.dueDate ? <span className={task.dueDate < today && task.status !== "completed" ? "text-rose-400" : ""}>{relativeDay(task.dueDate, today)}</span> : null}
        <span className="ml-auto font-semibold">{task.priority.toUpperCase()}</span>
      </div>
    </div>
  );
}

