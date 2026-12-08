"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Send, ShieldAlert, X } from "lucide-react";
import { approveProposalAction, rejectProposalAction, sendAiMessageAction } from "@/app/actions/ai";
import { report } from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { VoiceInput } from "@/components/voice/voice-input";
import { cn } from "@/lib/utils";

export type ChatItem =
  | { kind: "message"; id: string; role: "user" | "assistant"; text: string }
  | { kind: "action"; id: string; status: string; risk: string; summary: string; error: string | null };

const SUGGESTIONS = ["What should I focus on today, and why?", "Which business have I neglected, and what is one small next step?", "Plan my week across my focus businesses.", "Markhor Patches ka readiness review kaise shuru karun?"];

export function ChatClient({ conversationId, items }: { conversationId: string | null; items: ChatItem[] }) {
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [pending, start] = React.useTransition();
  const [optimistic, setOptimistic] = React.useState<string | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [items.length, optimistic]);

  const send = (msg: string) => {
    if (!msg.trim() || pending) return;
    setOptimistic(msg);
    setText("");
    start(async () => {
      const res = await sendAiMessageAction(conversationId, msg);
      setOptimistic(null);
      if (!res.ok) {
        report(res);
        setText(msg);
        return;
      }
      if (!conversationId && res.data) router.push(`/ai?c=${res.data.conversationId}`);
      else router.refresh();
    });
  };

  return (
    <div className="flex min-h-[60dvh] flex-col">
      <div className="flex-1 space-y-4 pb-4">
        {!items.length && !optimistic ? (
          <div className="py-8 text-center">
            <p className="text-sm text-muted-foreground">Ask anything about your businesses. Answers are based on your own records.</p>
            <div className="mx-auto mt-4 flex max-w-xl flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="glass rounded-full px-3 py-1.5 text-[13px] hover:bg-accent">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {items.map((it) => (it.kind === "message" ? <Bubble key={it.id} role={it.role} text={it.text} /> : <ActionCard key={it.id} item={it} />))}
        {optimistic ? (
          <>
            <Bubble role="user" text={optimistic} />
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Reading your records and thinking…
            </div>
          </>
        ) : null}
        <div ref={endRef} />
      </div>
      <form
        className="glass-solid sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex flex-col gap-1 rounded-2xl p-2 lg:bottom-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
          rows={text.includes("\n") ? Math.min(8, text.split("\n").length) : 1}
          dir="auto"
          placeholder="Message your Chief of Staff… or tap the mic and speak"
          aria-label="Message"
          className="max-h-60 min-h-[44px] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
        />
        <div className="flex items-center justify-between gap-2">
          <VoiceInput canPolish onText={(t) => setText((prev) => (prev.trim() ? `${prev.trim()}\n${t}` : t))} />
          <Button type="submit" size="icon" disabled={pending || !text.trim()} aria-label="Send">
            {pending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        </div>
      </form>
    </div>
  );
}

function Bubble({ role, text }: { role: "user" | "assistant"; text: string }) {
  return (
    <div className={cn("flex", role === "user" ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[88%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap", role === "user" ? "bg-brand text-white" : "glass")}>{text}</div>
    </div>
  );
}

function ActionCard({ item }: { item: Extract<ChatItem, { kind: "action" }> }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const tone = item.status === "executed" ? "green" : item.status === "proposed" ? "amber" : item.status === "failed" ? "red" : "slate";
  const label = { executed: "Done", proposed: "Needs your approval", rejected: "Rejected", failed: "Failed — nothing saved", undone: "Undone" }[item.status] ?? item.status;
  return (
    <div className="mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-xl border border-dashed border-border bg-card/60 px-3 py-2 text-[13px]">
      {item.risk === "high" ? <ShieldAlert className="h-4 w-4 text-amber-500" /> : null}
      <span className="min-w-0 flex-1">{item.summary}</span>
      <Badge tone={tone as "green"}>{label}</Badge>
      {item.status === "proposed" ? (
        <span className="flex gap-1">
          <Button
            size="sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await approveProposalAction(item.id);
                if (report(res)) router.refresh();
              })
            }
          >
            <Check /> Approve
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await rejectProposalAction(item.id);
                if (report(res)) router.refresh();
              })
            }
          >
            <X /> Reject
          </Button>
        </span>
      ) : null}
      {item.error ? <span className="w-full text-xs text-rose-500">{item.error}</span> : null}
    </div>
  );
}
