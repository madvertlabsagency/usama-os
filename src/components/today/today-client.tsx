"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Pause, Play, Target, X } from "lucide-react";
import { acceptPlanAction, logTimeAction, saveDailyPlanAction } from "@/app/actions/planning";
import { toggleTaskAction } from "@/app/actions/tasks";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function TopOutcomes({ date, initial }: { date: string; initial: string[] }) {
  const router = useRouter();
  const [vals, setVals] = React.useState(() => [0, 1, 2].map((i) => initial[i] ?? ""));
  const [pending, start] = React.useTransition();
  const dirty = vals.some((v, i) => v !== (initial[i] ?? ""));
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveDailyPlanAction(date, { topOutcomes: vals.map((v) => v.trim()).filter(Boolean) });
          if (report(res, { success: "Today's outcomes saved" })) router.refresh();
        });
      }}
    >
      {vals.map((v, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="bg-brand flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white">{i + 1}</span>
          <Input value={v} onChange={(e) => setVals((s) => s.map((x, j) => (j === i ? e.target.value : x)))} placeholder={i === 0 ? "The one result that would make today a win" : "Another important outcome"} aria-label={`Outcome ${i + 1}`} />
        </div>
      ))}
      {dirty ? (
        <Button size="sm" type="submit" disabled={pending}>
          Save outcomes
        </Button>
      ) : null}
    </form>
  );
}

export type Suggestion = { taskId: string; title: string; businessName: string | null; minutes: number; reason: string };

export function SuggestedPlan({ date, items, capacityMinutes }: { date: string; items: Suggestion[]; capacityMinutes: number }) {
  const router = useRouter();
  const [picked, setPicked] = React.useState(() => new Set(items.map((i) => i.taskId)));
  const [pending, start] = React.useTransition();
  const minutes = items.filter((i) => picked.has(i.taskId)).reduce((a, i) => a + i.minutes, 0);
  if (!items.length) return <p className="text-sm text-muted-foreground">No suggestions: nothing is overdue, due today or high priority in a focus business.</p>;
  return (
    <div className="space-y-2">
      <ul className="space-y-1.5">
        {items.map((i) => (
          <li key={i.taskId}>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card px-3 py-2 text-[13.5px] hover:bg-accent/60">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--primary)]"
                checked={picked.has(i.taskId)}
                onChange={(e) =>
                  setPicked((s) => {
                    const n = new Set(s);
                    if (e.target.checked) n.add(i.taskId);
                    else n.delete(i.taskId);
                    return n;
                  })
                }
              />
              <span className="min-w-0 flex-1">
                <span className="block">{i.title}</span>
                <span className="text-[11.5px] text-muted-foreground">
                  {i.businessName ? `${i.businessName} · ` : ""}
                  {i.reason} · ~{i.minutes} min
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          disabled={pending || !picked.size}
          onClick={() =>
            start(async () => {
              const res = await acceptPlanAction(date, [...picked]);
              if (report(res)) router.refresh();
            })
          }
        >
          Plan these for today
        </Button>
        <span className={cn("text-xs", minutes > capacityMinutes ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
          {Math.round((minutes / 60) * 10) / 10}h of {Math.round((capacityMinutes / 60) * 10) / 10}h available
          {minutes > capacityMinutes ? " — more than you have; untick something." : ""}
        </span>
      </div>
    </div>
  );
}

export type FocusTask = { id: string; title: string; businessId: string | null; businessName: string | null; color: string | null; why: string | null; estimateMinutes: number | null };

export function FocusMode({ tasks, date }: { tasks: FocusTask[]; date: string }) {
  const router = useRouter();
  const [active, setActive] = React.useState<FocusTask | null>(null);
  const [running, setRunning] = React.useState(false);
  const [seconds, setSeconds] = React.useState(0);
  const [pending, start] = React.useTransition();

  React.useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  const finish = (completed: boolean) =>
    start(async () => {
      const minutes = Math.max(1, Math.round(seconds / 60));
      if (seconds >= 60) {
        const res = await logTimeAction({ date, minutes, businessId: active?.businessId ?? "", taskId: active?.id ?? "", description: active?.title ?? "", kind: "work" });
        if (!report(res, { success: `Logged ${minutes} min` })) return;
      }
      if (completed && active) {
        const res = await toggleTaskAction(active.id, true);
        if (!report(res, { success: "Done. Nice work." })) return;
      }
      setActive(null);
      setRunning(false);
      setSeconds(0);
      router.refresh();
    });

  if (!active)
    return (
      <Button variant="outline" size="sm" disabled={!tasks.length} onClick={() => tasks[0] && (setActive(tasks[0]), setRunning(true))}>
        <Target /> Start focus mode
      </Button>
    );

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4 backdrop-blur-xl" role="dialog" aria-modal="true" aria-label="Focus mode">
      <div className="absolute inset-0 opacity-40" style={{ background: `radial-gradient(60% 50% at 50% 30%, ${active.color ?? "#6366f1"}55, transparent 70%)` }} />
      <div className="relative w-full max-w-lg text-center">
        <button type="button" onClick={() => finish(false)} className="absolute -top-10 right-0 rounded-full p-2 text-muted-foreground hover:bg-accent" aria-label="Leave focus mode">
          <X className="h-5 w-5" />
        </button>
        <p className="text-sm font-medium text-muted-foreground">{active.businessName ?? "Focus"}</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{active.title}</h2>
        {active.why ? <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground italic">“{active.why}”</p> : null}
        <div className="mt-8 font-mono text-6xl font-semibold tabular-nums sm:text-7xl">
          {mm}:{ss}
        </div>
        {active.estimateMinutes ? <p className="mt-1 text-xs text-muted-foreground">Estimated {active.estimateMinutes} min</p> : null}
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={() => setRunning((r) => !r)}>
            {running ? <Pause /> : <Play />} {running ? "Pause" : "Resume"}
          </Button>
          <Button onClick={() => finish(true)} disabled={pending}>
            Mark done{seconds >= 60 ? " and log time" : ""}
          </Button>
          <Button variant="ghost" onClick={() => finish(false)} disabled={pending}>
            Stop{seconds >= 60 ? " and log time" : ""}
          </Button>
        </div>
        {tasks.length > 1 ? (
          <div className="mt-6">
            <label className="text-xs text-muted-foreground" htmlFor="focus-switch">
              Switch task
            </label>
            <select
              id="focus-switch"
              className="mx-auto mt-1 block max-w-full rounded-lg border border-border bg-card px-2 py-1 text-sm"
              value={active.id}
              onChange={(e) => {
                const t = tasks.find((x) => x.id === e.target.value);
                if (t) {
                  setActive(t);
                  setSeconds(0);
                }
              }}
            >
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function EveningReview({
  date,
  initial,
  reviewed,
}: {
  date: string;
  initial: { eveningAccomplished: string | null; eveningUnfinished: string | null; eveningBlockers: string | null; eveningTomorrow: string | null };
  reviewed: boolean;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <form
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await saveDailyPlanAction(date, {
            eveningAccomplished: String(fd.get("a") ?? ""),
            eveningUnfinished: String(fd.get("u") ?? ""),
            eveningBlockers: String(fd.get("b") ?? ""),
            eveningTomorrow: String(fd.get("t") ?? ""),
            reviewed: true,
          });
          if (report(res)) router.refresh();
        });
      }}
    >
      <Field label="What got done">
        <Textarea name="a" rows={3} defaultValue={initial.eveningAccomplished ?? ""} />
      </Field>
      <Field label="What didn't, and why">
        <Textarea name="u" rows={3} defaultValue={initial.eveningUnfinished ?? ""} />
      </Field>
      <Field label="Blockers">
        <Textarea name="b" rows={2} defaultValue={initial.eveningBlockers ?? ""} />
      </Field>
      <Field label="First thing tomorrow">
        <Textarea name="t" rows={2} defaultValue={initial.eveningTomorrow ?? ""} />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" size="sm" disabled={pending}>
          {reviewed ? "Update review" : "Close the day"}
        </Button>
        {reviewed ? <span className="text-xs text-muted-foreground">Reviewed today.</span> : null}
      </div>
    </form>
  );
}
