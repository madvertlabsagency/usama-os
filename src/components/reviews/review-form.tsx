"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { saveReviewAction } from "@/app/actions/reviews";
import { report } from "@/components/feedback";
import { BusinessLogo, type BrandLike } from "@/components/biz/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Textarea } from "@/components/ui/input";

export function ReviewForm({
  kind,
  period,
  questions,
  businesses,
  initial,
  metrics,
  completed,
}: {
  kind: "weekly" | "monthly";
  period: string;
  questions: [string, string][];
  businesses: (BrandLike & { id: string; summary: string })[];
  initial: { answers: Record<string, string>; businessNotes: Record<string, string> };
  metrics: Record<string, unknown>;
  completed: boolean;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const ref = React.useRef<HTMLFormElement>(null);
  const submit = (complete: boolean) => {
    const fd = new FormData(ref.current!);
    const answers: Record<string, string> = {};
    const businessNotes: Record<string, string> = {};
    for (const [k, v] of fd.entries()) {
      if (k.startsWith("q_")) answers[k.slice(2)] = String(v);
      else if (k.startsWith("b_") && String(v).trim()) businessNotes[k.slice(2)] = String(v);
    }
    start(async () => {
      const res = await saveReviewAction(kind, period, { answers, businessNotes, complete }, metrics);
      if (report(res)) router.refresh();
    });
  };
  return (
    <form ref={ref} className="space-y-4" onSubmit={(e) => (e.preventDefault(), submit(true))}>
      <Card>
        <CardHeader>
          <CardTitle>Reflection</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {questions.map(([k, l]) => (
            <Field key={k} label={l}>
              <Textarea name={`q_${k}`} rows={2} defaultValue={initial.answers[k] ?? ""} />
            </Field>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Business by business</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {businesses.map((b) => (
            <div key={b.id} className="flex gap-3">
              <BusinessLogo business={b} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-medium">{b.name}</div>
                <div className="mb-1 text-[11.5px] text-muted-foreground">{b.summary}</div>
                <Textarea name={`b_${b.id}`} rows={1} defaultValue={initial.businessNotes[b.id] ?? ""} aria-label={`${b.name} note`} placeholder="One line: what happened and what is next" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
      <div className="glass-solid sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center gap-2 rounded-2xl p-3 lg:bottom-3">
        <Button type="submit" disabled={pending}>
          {completed ? "Update review" : "Complete review"}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => submit(false)}>
          Save draft
        </Button>
        {completed ? <span className="text-xs text-emerald-600 dark:text-emerald-400">Completed</span> : null}
      </div>
    </form>
  );
}
