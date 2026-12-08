"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { createTaskAction } from "@/app/actions/tasks";
import { captureInboxAction } from "@/app/actions/inbox";
import { report } from "@/components/feedback";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Kbd } from "@/components/ui/misc";
import { PRIORITIES } from "@/lib/constants";
import type { NavBusiness } from "@/lib/domain/nav";
import { cn } from "@/lib/utils";
import type { QuickAddDefaults } from "./shell-context";

export function QuickAdd({
  open,
  onOpenChange,
  defaults,
  businesses,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaults: QuickAddDefaults;
  businesses: NavBusiness[];
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"task" | "dump">(defaults.mode ?? "task");
  const [pending, start] = React.useTransition();
  React.useEffect(() => {
    if (open) setMode(defaults.mode ?? "task");
  }, [open, defaults.mode]);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      if (mode === "dump") {
        const res = await captureInboxAction(String(fd.get("content") ?? ""), "quick");
        if (report(res)) {
          onOpenChange(false);
          router.refresh();
        }
        return;
      }
      const res = await createTaskAction(fd);
      if (report(res, { success: "Task added" })) {
        onOpenChange(false);
        router.refresh();
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Quick capture" description="Add a task, or dump thoughts into the Inbox to organise later.">
        <div className="mb-4 inline-flex rounded-lg border border-border bg-muted p-0.5 text-[13px]">
          {(["task", "dump"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn("rounded-md px-3 py-1", mode === m ? "bg-card-solid font-medium shadow-sm" : "text-muted-foreground")}
            >
              {m === "task" ? "Task" : "Brain dump"}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-3.5">
          {mode === "dump" ? (
            <Field label="What's on your mind?" hint="English, Urdu or Roman Urdu. One thought per line works best.">
              <Textarea name="content" rows={7} autoFocus required placeholder={"Kal SewLoomCraft ke 5 products publish karne hain\nFollow up with DSQ on the landing page"} />
            </Field>
          ) : (
            <>
              <Field label="Task">
                <Input name="title" autoFocus required placeholder="What needs to happen?" maxLength={300} />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Business">
                  <Select name="businessId" defaultValue={defaults.businessId ?? ""}>
                    <option value="">No business</option>
                    {businesses.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="When" hint='e.g. "today", "kal", "next fri 3pm", "15 dec"'>
                  <Input name="when" defaultValue={defaults.when ?? ""} placeholder="Optional" />
                </Field>
                <Field label="Priority">
                  <Select name="priority" defaultValue="p2">
                    {PRIORITIES.slice(0, 4).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Estimate (minutes)">
                  <Input name="estimateMinutes" type="number" min={0} step={5} placeholder="Optional" />
                </Field>
              </div>
              {defaults.projectId ? <input type="hidden" name="projectId" value={defaults.projectId} /> : null}
            </>
          )}
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Open anywhere with <Kbd>Q</Kbd>
            </span>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : mode === "dump" ? "Capture" : "Add task"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
