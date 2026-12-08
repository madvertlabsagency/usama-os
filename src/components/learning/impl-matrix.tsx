"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { saveImplementationAction } from "@/app/actions/learning";
import { report } from "@/components/feedback";
import { BusinessLogo, type BrandLike } from "@/components/biz/logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const IMPL_STAGES: [string, string][] = [
  ["learned", "Learned"],
  ["understood", "Understood"],
  ["planned", "Planned"],
  ["implementing", "Implementing"],
  ["implemented", "Implemented"],
  ["testing", "Testing"],
  ["results_measured", "Results measured"],
  ["optimized", "Optimised"],
  ["documented", "Documented"],
];

type Impl = { id: string; conceptId: string; businessId: string; stage: string; plan: string | null; successCriteria: string | null; expectedResult: string | null; actualResult: string | null; lessonsLearned: string | null; followUpDate: string | null };

export function ImplMatrix({ concepts, businesses, impls }: { concepts: { id: string; title: string }[]; businesses: (BrandLike & { id: string })[]; impls: Impl[] }) {
  const router = useRouter();
  const [cell, setCell] = React.useState<{ conceptId: string; businessId: string } | null>(null);
  const [pending, start] = React.useTransition();
  const find = (c: string, b: string) => impls.find((i) => i.conceptId === c && i.businessId === b);
  const current = cell ? find(cell.conceptId, cell.businessId) : undefined;
  const stageIdx = (s: string) => IMPL_STAGES.findIndex(([k]) => k === s);

  return (
    <>
      <div className="glass overflow-x-auto rounded-2xl">
        <table className="w-full min-w-[640px] border-collapse text-[12.5px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-medium">Concept</th>
              {businesses.map((b) => (
                <th key={b.id} className="px-2 py-2 font-medium" title={b.name}>
                  <div className="flex flex-col items-center gap-1">
                    <BusinessLogo business={b} size="xs" />
                    <span className="max-w-[72px] truncate text-[11px] text-muted-foreground">{b.shortName ?? b.name}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {concepts.map((c) => (
              <tr key={c.id} className="border-t border-border">
                <td className="sticky left-0 z-10 max-w-[220px] truncate bg-card px-3 py-2 font-medium" title={c.title}>
                  {c.title}
                </td>
                {businesses.map((b) => {
                  const i = find(c.id, b.id);
                  const idx = i ? stageIdx(i.stage) : -1;
                  return (
                    <td key={b.id} className="px-1 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => setCell({ conceptId: c.id, businessId: b.id })}
                        className={cn("h-8 w-full min-w-[64px] rounded-lg border text-[11px] transition-colors", i ? "border-transparent font-medium text-white" : "border-dashed border-border text-muted-foreground hover:bg-accent")}
                        style={i ? { background: `linear-gradient(135deg, ${b.accentColor}, ${b.secondaryColor ?? b.accentColor})`, opacity: 0.45 + (idx / (IMPL_STAGES.length - 1)) * 0.55 } : undefined}
                        aria-label={`${c.title} in ${b.name}: ${i ? IMPL_STAGES[idx]?.[1] : "not applied"}`}
                      >
                        {i ? IMPL_STAGES[idx]?.[1] : "+"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={!!cell} onOpenChange={(o) => !o && setCell(null)}>
        {cell ? (
          <DialogContent title={concepts.find((c) => c.id === cell.conceptId)?.title ?? "Implementation"} description={`Applied to ${businesses.find((b) => b.id === cell.businessId)?.name}`}>
            <form
              key={`${cell.conceptId}-${cell.businessId}`}
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
                start(async () => {
                  const res = await saveImplementationAction(current?.id ?? null, { ...fd, conceptId: cell.conceptId, businessId: cell.businessId } as never);
                  if (report(res)) {
                    setCell(null);
                    router.refresh();
                  }
                });
              }}
            >
              <Field label="Stage">
                <Select name="stage" defaultValue={current?.stage ?? "planned"}>
                  {IMPL_STAGES.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="How will you apply it here?">
                <Textarea name="plan" rows={3} defaultValue={current?.plan ?? ""} />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Success looks like">
                  <Textarea name="successCriteria" rows={2} defaultValue={current?.successCriteria ?? ""} />
                </Field>
                <Field label="Expected result">
                  <Textarea name="expectedResult" rows={2} defaultValue={current?.expectedResult ?? ""} />
                </Field>
                <Field label="Actual result (only once measured)">
                  <Textarea name="actualResult" rows={2} defaultValue={current?.actualResult ?? ""} />
                </Field>
                <Field label="Lessons learned">
                  <Textarea name="lessonsLearned" rows={2} defaultValue={current?.lessonsLearned ?? ""} />
                </Field>
              </div>
              <Field label="Follow up on">
                <Input name="followUpDate" type="date" defaultValue={current?.followUpDate ?? ""} />
              </Field>
              <Button type="submit" disabled={pending}>
                Save
              </Button>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
