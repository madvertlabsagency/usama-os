"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Copy, Plus, Trash2, X } from "lucide-react";
import { addTaskCommentAction, createTaskAction, deleteTaskAction, duplicateTaskAction, getTaskDetailAction, updateTaskAction } from "@/app/actions/tasks";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { PRIORITIES, TASK_STATUSES, WORK_TYPES } from "@/lib/constants";
import type { NavBusiness } from "@/lib/domain/nav";
import type { ChecklistItem, Recurrence, Task } from "@/db/schema";
import { formatInstant } from "@/lib/dates";
import { TaskCheckbox } from "./task-row";

type Detail = {
  task: Task;
  subtasks: Task[];
  projects: { id: string; name: string }[];
  members: { id: string; name: string }[];
  comments: { id: string; body: string; createdAt: Date }[];
};

export function TaskSheet({ id, onClose, businesses }: { id: string | null; onClose: () => void; businesses: NavBusiness[] }) {
  const router = useRouter();
  const [detail, setDetail] = React.useState<Detail | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [checklist, setChecklist] = React.useState<ChecklistItem[]>([]);
  const [pending, start] = React.useTransition();
  const [newSub, setNewSub] = React.useState("");
  const [comment, setComment] = React.useState("");

  const load = React.useCallback(async (taskId: string) => {
    const res = await getTaskDetailAction(taskId);
    if (res.ok && res.data) {
      setDetail(res.data as Detail);
      setChecklist((res.data.task.checklist as ChecklistItem[]) ?? []);
      setError(null);
    } else if (!res.ok) setError(res.error);
  }, []);

  React.useEffect(() => {
    setDetail(null);
    setError(null);
    if (id) void load(id);
  }, [id, load]);

  const t = detail?.task;

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!t) return;
    const fd = new FormData(e.currentTarget);
    const freq = String(fd.get("freq") || "");
    const recurrence: Recurrence | null = freq ? { freq: freq as Recurrence["freq"], interval: Math.max(1, Number(fd.get("interval") || 1)) } : null;
    const patch: Record<string, unknown> = {
      title: fd.get("title"),
      description: fd.get("description"),
      status: fd.get("status"),
      priority: fd.get("priority"),
      businessId: fd.get("businessId"),
      projectId: fd.get("businessId") === (t.businessId ?? "") ? fd.get("projectId") : "",
      dueDate: fd.get("dueDate"),
      dueTime: fd.get("dueTime"),
      plannedFor: fd.get("plannedFor"),
      startDate: fd.get("startDate"),
      estimateMinutes: fd.get("estimateMinutes"),
      actualMinutes: fd.get("actualMinutes"),
      assigneeId: fd.get("assigneeId"),
      waitingOn: fd.get("waitingOn"),
      tags: fd.get("tags"),
      workType: fd.get("workType"),
      recurrence,
      checklist,
      isFocusOutcome: fd.get("isFocusOutcome") === "on",
    };
    start(async () => {
      const res = await updateTaskAction(t.id, patch);
      if (report(res)) {
        router.refresh();
        onClose();
      }
    });
  }

  return (
    <Dialog open={!!id} onOpenChange={(v) => !v && onClose()}>
      <DialogContent title={t ? "Task" : "Loading task"} side="right" description={t ? `Created ${formatInstant(t.createdAt)}` : undefined}>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {!t && !error ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
        {t ? (
          <div className="space-y-6">
            <form key={t.id + String(t.updatedAt)} onSubmit={save} className="space-y-3.5">
              <Field label="Title">
                <Input name="title" defaultValue={t.title} required maxLength={300} />
              </Field>
              <Field label="Notes">
                <Textarea name="description" defaultValue={t.description ?? ""} rows={3} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Status">
                  <Select name="status" defaultValue={t.status}>
                    {TASK_STATUSES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Priority">
                  <Select name="priority" defaultValue={t.priority}>
                    {PRIORITIES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Business">
                  <Select name="businessId" defaultValue={t.businessId ?? ""}>
                    <option value="">None</option>
                    {businesses.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Project">
                  <Select name="projectId" defaultValue={t.projectId ?? ""}>
                    <option value="">None</option>
                    {detail!.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Due date">
                  <Input type="date" name="dueDate" defaultValue={t.dueDate ?? ""} />
                </Field>
                <Field label="Due time">
                  <Input type="time" name="dueTime" defaultValue={t.dueTime ?? ""} />
                </Field>
                <Field label="Planned for">
                  <Input type="date" name="plannedFor" defaultValue={t.plannedFor ?? ""} />
                </Field>
                <Field label="Start date">
                  <Input type="date" name="startDate" defaultValue={t.startDate ?? ""} />
                </Field>
                <Field label="Estimate (min)">
                  <Input type="number" min={0} step={5} name="estimateMinutes" defaultValue={t.estimateMinutes ?? ""} />
                </Field>
                <Field label="Actual (min)">
                  <Input type="number" min={0} step={5} name="actualMinutes" defaultValue={t.actualMinutes ?? ""} />
                </Field>
                <Field label="Assigned to">
                  <Select name="assigneeId" defaultValue={t.assigneeId ?? ""}>
                    <option value="">Me</option>
                    {detail!.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Waiting on">
                  <Input name="waitingOn" defaultValue={t.waitingOn ?? ""} placeholder="Person or event" />
                </Field>
                <Field label="Type of work">
                  <Select name="workType" defaultValue={t.workType ?? ""}>
                    <option value="">Not set</option>
                    {WORK_TYPES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Tags" hint="Comma separated">
                  <Input name="tags" defaultValue={(t.tags ?? []).join(", ")} />
                </Field>
                <Field label="Repeats">
                  <Select name="freq" defaultValue={(t.recurrence as Recurrence | null)?.freq ?? ""}>
                    <option value="">Does not repeat</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </Select>
                </Field>
                <Field label="Every (interval)">
                  <Input type="number" min={1} max={12} name="interval" defaultValue={(t.recurrence as Recurrence | null)?.interval ?? 1} />
                </Field>
              </div>
              <Checkbox name="isFocusOutcome" defaultChecked={t.isFocusOutcome} label="One of today's top outcomes" />

              <div>
                <div className="mb-1.5 text-[13px] font-medium">Checklist</div>
                <div className="space-y-1">
                  {checklist.map((c, i) => (
                    <div key={c.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={c.done}
                        aria-label={c.text}
                        onChange={(e) => setChecklist((l) => l.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      <Input value={c.text} onChange={(e) => setChecklist((l) => l.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} className="h-8" />
                      <Button variant="ghost" size="icon-sm" aria-label="Remove item" onClick={() => setChecklist((l) => l.filter((_, j) => j !== i))}>
                        <X />
                      </Button>
                    </div>
                  ))}
                  <Button variant="ghost" size="sm" onClick={() => setChecklist((l) => [...l, { id: crypto.randomUUID(), text: "", done: false }])}>
                    <Plus /> Add item
                  </Button>
                </div>
              </div>

              <div className="sticky bottom-0 -mx-5 flex flex-wrap items-center gap-2 border-t border-border bg-[var(--popover)] px-5 py-3">
                <Button type="submit" disabled={pending}>
                  {pending ? "Saving…" : "Save"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() =>
                    start(async () => {
                      const r = await duplicateTaskAction(t.id);
                      if (report(r)) router.refresh();
                    })
                  }
                >
                  <Copy /> Duplicate
                </Button>
                <Button
                  variant="ghost"
                  className="ml-auto text-danger"
                  onClick={() =>
                    start(async () => {
                      const r = await deleteTaskAction(t.id);
                      if (report(r)) {
                        router.refresh();
                        onClose();
                      }
                    })
                  }
                >
                  <Trash2 /> Delete
                </Button>
              </div>
            </form>

            <section>
              <div className="mb-2 text-[13px] font-medium">Subtasks</div>
              <div className="space-y-1">
                {detail!.subtasks.map((s) => (
                  <div key={s.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-muted">
                    <TaskCheckbox id={s.id} done={s.status === "completed"} title={s.title} />
                    <span className={s.status === "completed" ? "text-sm text-muted-foreground line-through" : "text-sm"}>{s.title}</span>
                  </div>
                ))}
              </div>
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSub.trim()) return;
                  start(async () => {
                    const r = await createTaskAction({ title: newSub, parentTaskId: t.id, businessId: t.businessId ?? "", projectId: t.projectId ?? "", priority: t.priority });
                    if (report(r, { success: "Subtask added" })) {
                      setNewSub("");
                      await load(t.id);
                      router.refresh();
                    }
                  });
                }}
              >
                <Input value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder="Add a subtask" className="h-8" />
                <Button type="submit" size="sm" variant="secondary" disabled={pending}>
                  Add
                </Button>
              </form>
            </section>

            <section>
              <div className="mb-2 text-[13px] font-medium">Comments</div>
              <div className="space-y-2">
                {detail!.comments.map((c) => (
                  <div key={c.id} className="rounded-lg bg-muted px-3 py-2 text-sm">
                    <p className="whitespace-pre-wrap">{c.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{formatInstant(c.createdAt)}</p>
                  </div>
                ))}
              </div>
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!comment.trim()) return;
                  start(async () => {
                    const r = await addTaskCommentAction(t.id, comment);
                    if (report(r)) {
                      setComment("");
                      await load(t.id);
                    }
                  });
                }}
              >
                <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment or progress note" className="h-8" />
                <Button type="submit" size="sm" variant="secondary" disabled={pending}>
                  Post
                </Button>
              </form>
            </section>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
