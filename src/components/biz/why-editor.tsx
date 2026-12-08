"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { deleteWhyAction, saveWhyAction } from "@/app/actions/businesses";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select, Textarea } from "@/components/ui/input";
import { WHY_KINDS, labelOf } from "@/lib/constants";

type Why = { id: string; kind: string; content: string; isPrimary: boolean };

export function WhyEditor({ businessId, whys }: { businessId: string; whys: Why[] }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<string | "new" | null>(whys.length ? null : "new");
  const [pending, start] = React.useTransition();
  const answered = new Set(whys.map((w) => w.kind));
  const unanswered = WHY_KINDS.filter(([k]) => !answered.has(k));

  const form = (w: Why | null) => (
    <form
      className="space-y-3 rounded-2xl border border-border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await saveWhyAction(businessId, w?.id ?? null, { kind: String(fd.get("kind")), content: String(fd.get("content") ?? ""), isPrimary: fd.get("isPrimary") === "on" });
          if (report(res)) {
            setEditing(null);
            router.refresh();
          }
        });
      }}
    >
      <Field label="Question">
        <Select name="kind" defaultValue={w?.kind ?? unanswered[0]?.[0] ?? "why_started"}>
          {WHY_KINDS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Your answer">
        <Textarea name="content" defaultValue={w?.content ?? ""} rows={4} required autoFocus />
      </Field>
      <Checkbox name="isPrimary" defaultChecked={w?.isPrimary ?? !whys.some((x) => x.isPrimary)} label="Show this as the main 'Remember why you started' reminder" />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
          Cancel
        </Button>
      </div>
    </form>
  );

  return (
    <div className="space-y-3">
      {whys.map((w) =>
        editing === w.id ? (
          <React.Fragment key={w.id}>{form(w)}</React.Fragment>
        ) : (
          <div key={w.id} className="glass group rounded-2xl p-4">
            <div className="mb-1 flex items-center gap-2 text-[11.5px] font-medium text-muted-foreground">
              {w.isPrimary ? <Star className="h-3.5 w-3.5 fill-current text-biz" /> : null}
              {w.kind.startsWith("evaluation_") ? "Evaluation note" : labelOf(WHY_KINDS, w.kind)}
              <span className="ml-auto flex gap-1 opacity-60 group-hover:opacity-100">
                <Button size="icon-sm" variant="ghost" aria-label="Edit" onClick={() => setEditing(w.id)}>
                  <Pencil />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Delete"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const res = await deleteWhyAction(w.id);
                      if (report(res)) router.refresh();
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </span>
            </div>
            <p className="text-[14px] leading-relaxed whitespace-pre-line">{w.content}</p>
          </div>
        ),
      )}
      {editing === "new" ? (
        form(null)
      ) : (
        <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
          <Plus /> Answer another question
        </Button>
      )}
      {unanswered.length ? <p className="text-xs text-muted-foreground">Still unanswered: {unanswered.slice(0, 5).map(([, l]) => l).join(" · ")}</p> : null}
    </div>
  );
}
