"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { deleteTargetAction, saveTargetAction } from "@/app/actions/planning";
import { report } from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export type TargetData = {
  id: string;
  title: string;
  businessId: string | null;
  kind: string;
  targetValue: number | null;
  currentValue: number | null;
  unit: string | null;
  status: string;
  estimatedHours: number | null;
  businessName?: string | null;
  businessColor?: string | null;
};

const STATUSES: [string, string][] = [
  ["planned", "Planned"],
  ["in_progress", "In progress"],
  ["achieved", "Achieved"],
  ["missed", "Missed"],
  ["carried_over", "Carried over"],
  ["dropped", "Dropped"],
];

export function TargetList({ targets, weekStart, businesses, fixedBusinessId }: { targets: TargetData[]; weekStart: string; businesses: { id: string; name: string }[]; fixedBusinessId?: string | null }) {
  const router = useRouter();
  const [adding, setAdding] = React.useState(false);
  const [pending, start] = React.useTransition();

  const save = (id: string | null, patch: Record<string, unknown>, after?: () => void) =>
    start(async () => {
      const res = await saveTargetAction(weekStart, id, patch);
      if (report(res)) {
        after?.();
        router.refresh();
      }
    });

  return (
    <div className="space-y-2">
      {targets.map((t) => {
        const pct = t.targetValue ? Math.min(100, ((t.currentValue ?? 0) / t.targetValue) * 100) : t.status === "achieved" ? 100 : 0;
        return (
          <div key={t.id} className={cn("rounded-xl border border-border bg-card px-3 py-2.5", t.status === "achieved" && "opacity-80")}>
            <div className="flex flex-wrap items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className={cn("text-[13.5px] font-medium", t.status === "achieved" && "line-through")}>{t.title}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
                  {t.businessName && !fixedBusinessId ? (
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.businessColor ?? undefined }} />
                      {t.businessName}
                    </span>
                  ) : null}
                  <Badge tone={t.kind === "maintenance" ? "slate" : "violet"}>{t.kind === "maintenance" ? "Maintenance" : "Growth"}</Badge>
                  {t.estimatedHours ? <span>{t.estimatedHours}h planned</span> : null}
                </div>
              </div>
              <Select
                aria-label="Target status"
                className="h-8 w-auto"
                value={t.status}
                disabled={pending}
                onChange={(e) => save(t.id, { ...t, status: e.target.value })}
              >
                {STATUSES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Remove target"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await deleteTargetAction(t.id);
                    if (report(res)) router.refresh();
                  })
                }
              >
                <Trash2 />
              </Button>
            </div>
            {t.targetValue != null ? (
              <div className="mt-2 flex items-center gap-2">
                <Input
                  type="number"
                  step="any"
                  aria-label="Current value"
                  defaultValue={t.currentValue ?? ""}
                  className="h-7 w-24"
                  onBlur={(e) => {
                    const v = e.target.value === "" ? null : Number(e.target.value);
                    if (v !== t.currentValue) save(t.id, { ...t, currentValue: v ?? "" });
                  }}
                />
                <span className="text-xs text-muted-foreground tabular-nums">
                  / {t.targetValue} {t.unit ?? ""}
                </span>
                <Progress value={pct} className="flex-1" color={t.businessColor ?? undefined} />
              </div>
            ) : null}
          </div>
        );
      })}
      {adding ? (
        <form
          className="space-y-3 rounded-xl border border-border bg-card p-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            save(null, Object.fromEntries(fd), () => setAdding(false));
          }}
        >
          <Field label="Target for this week">
            <Input name="title" required autoFocus placeholder="e.g. Publish 5 products" />
          </Field>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {fixedBusinessId ? (
              <input type="hidden" name="businessId" value={fixedBusinessId} />
            ) : (
              <Field label="Business">
                <Select name="businessId" defaultValue="">
                  <option value="">None</option>
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Type">
              <Select name="kind" defaultValue="growth">
                <option value="growth">Growth</option>
                <option value="maintenance">Maintenance</option>
              </Select>
            </Field>
            <Field label="Target number">
              <Input name="targetValue" type="number" step="any" placeholder="Optional" />
            </Field>
            <Field label="Unit">
              <Input name="unit" placeholder="products" />
            </Field>
            <Field label="Hours needed">
              <Input name="estimatedHours" type="number" step="0.5" min={0} placeholder="Optional" />
            </Field>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              Add target
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
          <Plus /> Add weekly target
        </Button>
      )}
    </div>
  );
}
