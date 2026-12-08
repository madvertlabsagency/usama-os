"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Clock, Hourglass, Repeat } from "lucide-react";
import { toggleTaskAction } from "@/app/actions/tasks";
import { report } from "@/components/feedback";
import { BusinessLogo } from "@/components/biz/logo";
import { useShell } from "@/components/shell/shell-context";
import { Badge } from "@/components/ui/badge";
import { relativeDay, minutesLabel, type ISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type TaskRowData = {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  dueTime: string | null;
  plannedFor?: string | null;
  estimateMinutes: number | null;
  waitingOn?: string | null;
  recurrence?: unknown;
  businessId: string | null;
  businessName?: string | null;
  businessColor?: string | null;
  businessSecondary?: string | null;
  businessLogo?: string | null;
  projectName?: string | null;
  assigneeName?: string | null;
  subtaskCount?: number;
  tags?: string[];
};

const PRI: Record<string, string> = { p0: "text-rose-400", p1: "text-amber-400", p2: "text-sky-400", p3: "text-muted-foreground" };

export function TaskCheckbox({ id, done, title }: { id: string; done: boolean; title: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [optimistic, setOptimistic] = React.useState(done);
  React.useEffect(() => setOptimistic(done), [done]);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={optimistic}
      aria-label={optimistic ? `Mark "${title}" as not done` : `Complete "${title}"`}
      disabled={pending}
      onClick={(e) => {
        e.stopPropagation();
        const next = !optimistic;
        setOptimistic(next);
        start(async () => {
          const res = await toggleTaskAction(id, next);
          if (!report(res, { success: next ? "Completed" : "Reopened" })) setOptimistic(!next);
          router.refresh();
        });
      }}
      className={cn(
        "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-all",
        optimistic ? "border-transparent bg-brand text-white" : "border-muted-foreground/40 hover:border-primary",
      )}
    >
      {optimistic ? (
        <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" aria-hidden>
          <path d="M2.5 6.2l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </button>
  );
}

export function TaskRow({
  task,
  today,
  showBusiness = true,
  selected,
  onSelect,
  extra,
  className,
}: {
  task: TaskRowData;
  today: ISODate;
  showBusiness?: boolean;
  selected?: boolean;
  onSelect?: (v: boolean) => void;
  extra?: React.ReactNode;
  className?: string;
}) {
  const { openTask } = useShell();
  const done = task.status === "completed";
  const overdue = !done && task.dueDate && task.dueDate < today;
  return (
    <div
      className={cn(
        "group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-muted",
        selected && "bg-accent",
        className,
      )}
    >
      {onSelect ? (
        <input
          type="checkbox"
          checked={!!selected}
          onChange={(e) => onSelect(e.target.checked)}
          aria-label={`Select "${task.title}"`}
          className="h-3.5 w-3.5 shrink-0 accent-[var(--primary)] opacity-60 group-hover:opacity-100 data-[on=true]:opacity-100"
          data-on={selected}
        />
      ) : null}
      <TaskCheckbox id={task.id} done={done} title={task.title} />
      <button type="button" onClick={() => openTask(task.id)} className="min-w-0 flex-1 text-left">
        <div className={cn("truncate text-[13.5px]", done && "text-muted-foreground line-through")}>{task.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-muted-foreground">
          {showBusiness && task.businessName ? (
            <span className="inline-flex items-center gap-1.5">
              <BusinessLogo business={{ name: task.businessName, accentColor: task.businessColor ?? "#6366f1", secondaryColor: task.businessSecondary, logoAssetId: task.businessLogo }} size="xs" className="!h-3.5 !w-3.5 !rounded" />
              {task.businessName}
            </span>
          ) : null}
          {task.projectName ? <span className="truncate">{task.projectName}</span> : null}
          {task.dueDate ? (
            <span className={cn("inline-flex items-center gap-1", overdue && "text-rose-400")}>
              {overdue ? <AlertCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
              {relativeDay(task.dueDate, today)}
              {task.dueTime ? ` ${task.dueTime}` : ""}
            </span>
          ) : null}
          {task.estimateMinutes ? <span>{minutesLabel(task.estimateMinutes)}</span> : null}
          {task.status === "waiting" ? (
            <span className="inline-flex items-center gap-1 text-amber-400">
              <Hourglass className="h-3 w-3" />
              {task.waitingOn ? `Waiting on ${task.waitingOn}` : "Waiting"}
            </span>
          ) : null}
          {task.status === "blocked" ? <span className="text-rose-400">Blocked</span> : null}
          {task.assigneeName ? <span>→ {task.assigneeName}</span> : null}
          {task.recurrence ? <Repeat className="h-3 w-3" aria-label="Recurring" /> : null}
          {task.subtaskCount ? <span>{task.subtaskCount} subtasks</span> : null}
        </div>
      </button>
      {extra}
      <span className={cn("hidden text-[11px] font-semibold sm:inline", PRI[task.priority])}>{task.priority.toUpperCase()}</span>
      {task.tags?.includes("suggested") ? <Badge tone="violet" className="hidden md:inline-flex">Suggested</Badge> : null}
    </div>
  );
}
