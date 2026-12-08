"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Trash2 } from "lucide-react";
import { discardInboxAction, processDumpAction } from "@/app/actions/inbox";
import { report } from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { VoiceInput } from "@/components/voice/voice-input";
import { interpretDump, type BusinessRef, type DumpItem } from "@/lib/parse/braindump";
import { formatDate, timeAgo } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Row = DumpItem & { include: boolean; key: number };
type Entry = { id: string; content: string; source: string; createdAt: string };

const KINDS: [DumpItem["kind"], string][] = [
  ["task", "Task"],
  ["idea", "Idea"],
  ["decision", "Decision"],
  ["note", "Note"],
];

export function BrainDump({ businesses, entries, today, canPolish = false }: { businesses: (BusinessRef & { color: string })[]; entries: Entry[]; today: string; canPolish?: boolean }) {
  const router = useRouter();
  const [raw, setRaw] = React.useState("");
  const [entryId, setEntryId] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [pending, start] = React.useTransition();
  const ref = React.useRef<HTMLTextAreaElement>(null);

  const interpret = () => {
    const items = interpretDump(raw, businesses, today);
    setRows(items.map((it, i) => ({ ...it, include: true, key: i })));
  };
  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);
  const chosen = rows?.filter((r) => r.include) ?? [];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <div className="glass rounded-2xl p-4">
          <Textarea
            ref={ref}
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              setRows(null);
            }}
            rows={8}
            aria-label="Brain dump"
            placeholder={"Write everything on your mind, one thought per line. English, Urdu or Roman Urdu all work.\n\nMarkhor: supplier se PVC patch pricing confirm karni hai kal\nMadvert Labs client report Friday tak\nIdea: SewLoomCraft ke liye bundle offer\nDecided: Kyvera ads paused until January"}
            className="min-h-[180px] text-[14px] leading-relaxed"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <VoiceInput
              canPolish={canPolish}
              onText={(t) => {
                setRaw((prev) => (prev.trim() ? `${prev.trim()}\n${t}` : t));
                setRows(null);
              }}
            />
            <Button onClick={interpret} disabled={!raw.trim()}>
              <Sparkles /> Sort it for me
            </Button>
            {entryId ? <Badge tone="violet">Processing an inbox item</Badge> : null}
            <span className="text-xs text-muted-foreground">Nothing is saved until you review the preview.</span>
          </div>
        </div>

        {rows ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Preview ({chosen.length} of {rows.length} selected)</h2>
              <span className="text-xs text-muted-foreground">Rule-based sorting — check each line.</span>
            </div>
            {rows.map((r) => {
              const biz = businesses.find((b) => b.id === r.businessId);
              return (
                <div key={r.key} className={cn("glass rounded-2xl p-3", !r.include && "opacity-50")}>
                  <div className="flex items-start gap-2">
                    <input type="checkbox" checked={r.include} onChange={(e) => update(r.key, { include: e.target.checked })} aria-label="Include" className="mt-2.5 h-4 w-4 accent-[var(--primary)]" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Input value={r.title} onChange={(e) => update(r.key, { title: e.target.value })} aria-label="Title" className="font-medium" />
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <Select aria-label="Type" value={r.kind} onChange={(e) => update(r.key, { kind: e.target.value as DumpItem["kind"] })}>
                          {KINDS.map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </Select>
                        <Select aria-label="Business" value={r.businessId ?? ""} onChange={(e) => update(r.key, { businessId: e.target.value || null })}>
                          <option value="">No business</option>
                          {businesses.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </Select>
                        {r.kind === "task" ? (
                          <>
                            <Input type="date" aria-label="Due date" value={r.dueDate ?? ""} onChange={(e) => update(r.key, { dueDate: e.target.value || null, status: e.target.value && r.status === "backlog" ? "planned" : r.status })} />
                            <Select aria-label="Priority" value={r.priority} onChange={(e) => update(r.key, { priority: e.target.value as DumpItem["priority"] })}>
                              <option value="p0">P0 Critical</option>
                              <option value="p1">P1 High</option>
                              <option value="p2">P2 Medium</option>
                              <option value="p3">P3 Low</option>
                            </Select>
                          </>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                        {biz ? (
                          <span className="inline-flex items-center gap-1">
                            <span className="h-2 w-2 rounded-full" style={{ background: biz.color }} /> {biz.name}
                          </span>
                        ) : null}
                        {r.dueDate ? <span>· {formatDate(r.dueDate, { weekday: true })}</span> : null}
                        {r.status === "waiting" ? <span>· waiting on someone</span> : null}
                        {r.status === "completed" ? <span>· already done</span> : null}
                        {r.reasons.length ? <span>· {r.reasons.join("; ")}</span> : null}
                        <Badge tone={r.confidence === "high" ? "green" : r.confidence === "medium" ? "amber" : "slate"}>{r.confidence} confidence</Badge>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                disabled={pending || !chosen.length}
                onClick={() =>
                  start(async () => {
                    const res = await processDumpAction({
                      entryId,
                      raw,
                      items: chosen.map((r) => ({ kind: r.kind, title: r.title, text: r.text, businessId: r.businessId, dueDate: r.dueDate, dueTime: r.dueTime, priority: r.priority, status: r.status })),
                    });
                    if (report(res, { success: res.ok ? `Saved ${res.data?.summary}` : undefined })) {
                      setRaw("");
                      setRows(null);
                      setEntryId(null);
                      router.refresh();
                    }
                  })
                }
              >
                Save {chosen.length} item{chosen.length === 1 ? "" : "s"}
              </Button>
              <Button variant="ghost" onClick={() => setRows(null)}>
                Back to editing
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <aside>
        <h2 className="mb-2 text-[15px] font-semibold">Captured, not yet sorted ({entries.length})</h2>
        {entries.length ? (
          <ul className="space-y-2">
            {entries.map((e) => (
              <li key={e.id} className="glass rounded-xl p-3">
                <p className="line-clamp-4 text-[13.5px] whitespace-pre-line">{e.content}</p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[11px] text-muted-foreground">{timeAgo(e.createdAt)}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto h-7"
                    onClick={() => {
                      setRaw(e.content);
                      setEntryId(e.id);
                      setRows(null);
                      ref.current?.focus();
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Sort
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Discard"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const res = await discardInboxAction(e.id);
                        if (report(res)) router.refresh();
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Inbox zero. Use Quick add (Q) anywhere to capture a thought in a second.</p>
        )}
      </aside>
    </div>
  );
}
