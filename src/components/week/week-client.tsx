"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Ban, CheckCircle2, Undo2 } from "lucide-react";
import { carryForwardAction, deferAction, releaseDeferralAction, saveWeekPlanAction } from "@/app/actions/planning";
import { report } from "@/components/feedback";
import { BusinessLogo, bizStyle, type BrandLike } from "@/components/biz/logo";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Biz = BrandLike & { id: string; recommended?: string[] | null };

export function WeekPlanForm({
  weekStart,
  plan,
  businesses,
}: {
  weekStart: string;
  plan: { topOutcomes: string[]; focusBusinessIds: string[]; availableHours: number | null; learningHours: number | null; notes: string | null; status: string } | null;
  businesses: Biz[];
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [outcomes, setOutcomes] = React.useState(() => [0, 1, 2, 3, 4].map((i) => plan?.topOutcomes[i] ?? ""));
  const [focus, setFocus] = React.useState(() => new Set(plan?.focusBusinessIds ?? []));
  const [hours, setHours] = React.useState(plan?.availableHours != null ? String(plan.availableHours) : "");
  const [learning, setLearning] = React.useState(plan?.learningHours != null ? String(plan.learningHours) : "");
  const [notes, setNotes] = React.useState(plan?.notes ?? "");

  const save = (status: "draft" | "approved") =>
    start(async () => {
      const res = await saveWeekPlanAction(weekStart, {
        topOutcomes: outcomes.map((o) => o.trim()).filter(Boolean),
        focusBusinessIds: [...focus],
        availableHours: hours,
        learningHours: learning,
        notes,
        status,
      });
      if (report(res, { success: status === "approved" ? "Week plan approved" : "Draft saved" })) router.refresh();
    });

  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 text-[13px] font-semibold">Top outcomes for the week</h3>
        <div className="space-y-2">
          {outcomes.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="bg-brand flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white">{i + 1}</span>
              <Input value={o} onChange={(e) => setOutcomes((s) => s.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Weekly outcome ${i + 1}`} placeholder={i < 3 ? "An outcome that matters this week" : "Optional"} />
            </div>
          ))}
        </div>
      </div>
      <div>
        <h3 className="mb-1 text-[13px] font-semibold">Focus businesses</h3>
        <p className="mb-2 text-xs text-muted-foreground">Choose two or three. Daily suggestions favour them.</p>
        <div className="flex flex-wrap gap-2">
          {businesses.map((b) => {
            const on = focus.has(b.id);
            return (
              <button
                type="button"
                key={b.id}
                style={bizStyle(b)}
                aria-pressed={on}
                onClick={() =>
                  setFocus((s) => {
                    const n = new Set(s);
                    if (on) n.delete(b.id);
                    else n.add(b.id);
                    return n;
                  })
                }
                className={cn("flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-[13px] transition-all", on ? "bg-biz-soft ring-biz border-transparent font-medium ring-2" : "border-border bg-card hover:bg-accent")}
                title={b.recommended?.join(" · ") ?? undefined}
              >
                <BusinessLogo business={b} size="xs" />
                {b.shortName ?? b.name}
                {b.recommended ? <span className="text-biz text-[10px] font-semibold tracking-wide uppercase">Suggested</span> : null}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Field label="Hours available this week">
          <Input type="number" min={0} max={120} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} />
        </Field>
        <Field label="Of which learning">
          <Input type="number" min={0} max={60} step={0.5} value={learning} onChange={(e) => setLearning(e.target.value)} />
        </Field>
      </div>
      <Field label="Notes">
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => save("approved")} disabled={pending}>
          <CheckCircle2 /> {plan?.status === "approved" ? "Update approved plan" : "Approve week plan"}
        </Button>
        <Button variant="ghost" onClick={() => save("draft")} disabled={pending}>
          Save draft
        </Button>
        {plan?.status === "approved" ? <span className="text-xs text-emerald-600 dark:text-emerald-400">Approved</span> : null}
      </div>
    </div>
  );
}

export type WeekTaskLite = { id: string; title: string; businessId: string | null; status: string };

export function NotThisWeek({
  weekStart,
  deferrals,
  candidates,
}: {
  weekStart: string;
  deferrals: { id: string; title: string; reason: string | null; revisitOn: string | null }[];
  candidates: WeekTaskLite[];
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [taskId, setTaskId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [reason, setReason] = React.useState("");
  return (
    <div className="space-y-3">
      {deferrals.length ? (
        <ul className="space-y-1.5">
          {deferrals.map((d) => (
            <li key={d.id} className="flex items-start gap-2 rounded-xl border border-border bg-card px-3 py-2 text-[13.5px]">
              <Ban className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div>{d.title}</div>
                {d.reason || d.revisitOn ? (
                  <div className="text-[11.5px] text-muted-foreground">
                    {d.reason}
                    {d.revisitOn ? `${d.reason ? " · " : ""}revisit ${formatDate(d.revisitOn)}` : ""}
                  </div>
                ) : null}
              </div>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Bring back"
                title="Bring back"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await releaseDeferralAction(d.id);
                    if (report(res)) router.refresh();
                  })
                }
              >
                <Undo2 />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing set aside yet. Saying no on purpose protects the week.</p>
      )}
      <form
        className="space-y-2 rounded-xl border border-dashed border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          const t = candidates.find((c) => c.id === taskId);
          start(async () => {
            const res = await deferAction({ scope: "week", title: t?.title ?? title, reason, revisitOn: "", taskId: t?.id ?? "", businessId: t?.businessId ?? "", weekStart });
            if (report(res)) {
              setTaskId("");
              setTitle("");
              setReason("");
              router.refresh();
            }
          });
        }}
      >
        <select aria-label="Task to set aside" className="h-9 w-full rounded-lg border border-border bg-card px-2 text-sm" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
          <option value="">Something not in the task list…</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        {!taskId ? <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What are you saying no to this week?" aria-label="What to set aside" /> : null}
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why (optional)" aria-label="Reason" />
        <Button size="sm" variant="outline" type="submit" disabled={pending || (!taskId && !title.trim())}>
          <Ban /> Not this week
        </Button>
      </form>
    </div>
  );
}

export function CarryForward({ fromWeek, tasks, targets }: { fromWeek: string; tasks: { id: string; title: string }[]; targets: { id: string; title: string }[] }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [sel, setSel] = React.useState(() => new Set([...tasks, ...targets].map((x) => x.id)));
  if (!tasks.length && !targets.length) return <p className="text-sm text-muted-foreground">Nothing unfinished from last week.</p>;
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {[...targets.map((t) => ({ ...t, k: "Target" })), ...tasks.map((t) => ({ ...t, k: "Task" }))].map((x) => (
          <li key={x.id}>
            <label className="flex cursor-pointer items-center gap-2 text-[13.5px]">
              <input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" checked={sel.has(x.id)} onChange={() => toggle(x.id)} />
              <span className="text-[11px] text-muted-foreground">{x.k}</span> {x.title}
            </label>
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        variant="outline"
        disabled={pending || !sel.size}
        onClick={() =>
          start(async () => {
            const res = await carryForwardAction(
              fromWeek,
              tasks.filter((t) => sel.has(t.id)).map((t) => t.id),
              targets.filter((t) => sel.has(t.id)).map((t) => t.id),
            );
            if (report(res)) router.refresh();
          })
        }
      >
        <ArrowRightLeft /> Carry {sel.size} into this week
      </Button>
    </div>
  );
}
