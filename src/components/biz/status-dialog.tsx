"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { updateStatusAction } from "@/app/actions/businesses";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/input";
import { HEALTH, LIFECYCLE_STAGES, PRIORITIES } from "@/lib/constants";

export type StatusBusiness = {
  id: string;
  name: string;
  lifecycleStage: string;
  health: string;
  priority: string | null;
  whereNow: string | null;
  workingOn: string | null;
  blockers: string | null;
  nextStep: string | null;
  weekOutcome: string | null;
  needsDecision?: string | null;
  needsOthers?: string | null;
  recentlyCompleted?: string | null;
  notWorking?: string | null;
  notNow?: string | null;
};

export function StatusDialog({ business, trigger, full = false }: { business: StatusBusiness; trigger: React.ReactNode; full?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={`Update ${business.name}`} description="A quick, honest snapshot. Leave anything you don't know empty." side={full ? "right" : "center"}>
        <form
          className="space-y-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const res = await updateStatusAction(business.id, fd);
              if (report(res)) {
                setOpen(false);
                router.refresh();
              }
            });
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Stage">
              <Select name="lifecycleStage" defaultValue={business.lifecycleStage}>
                {LIFECYCLE_STAGES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Health">
              <Select name="health" defaultValue={business.health}>
                {HEALTH.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority">
              <Select name="priority" defaultValue={business.priority ?? ""}>
                <option value="">Not set</option>
                {PRIORITIES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Where things stand">
            <Textarea name="whereNow" defaultValue={business.whereNow ?? ""} rows={2} />
          </Field>
          <Field label="Working on now">
            <Textarea name="workingOn" defaultValue={business.workingOn ?? ""} rows={2} />
          </Field>
          <Field label="Blockers" hint="Recording a blocker pauses neglect pressure and asks for a blocker review instead.">
            <Textarea name="blockers" defaultValue={business.blockers ?? ""} rows={2} />
          </Field>
          <Field label="Next step">
            <Textarea name="nextStep" defaultValue={business.nextStep ?? ""} rows={2} />
          </Field>
          {full ? (
            <>
              <Field label="Recently completed">
                <Textarea name="recentlyCompleted" defaultValue={business.recentlyCompleted ?? ""} rows={2} />
              </Field>
              <Field label="What is not working">
                <Textarea name="notWorking" defaultValue={business.notWorking ?? ""} rows={2} />
              </Field>
              <Field label="Outcome for this week">
                <Textarea name="weekOutcome" defaultValue={business.weekOutcome ?? ""} rows={2} />
              </Field>
              <Field label="Decision needed">
                <Textarea name="needsDecision" defaultValue={business.needsDecision ?? ""} rows={2} />
              </Field>
              <Field label="Needed from others">
                <Textarea name="needsOthers" defaultValue={business.needsOthers ?? ""} rows={2} />
              </Field>
              <Field label="Deliberately not now">
                <Textarea name="notNow" defaultValue={business.notNow ?? ""} rows={2} />
              </Field>
            </>
          ) : (
            <Field label="Outcome for this week">
              <Textarea name="weekOutcome" defaultValue={business.weekOutcome ?? ""} rows={2} />
            </Field>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save update"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
