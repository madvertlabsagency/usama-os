import Link from "next/link";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { MessageSquarePlus, Trash2 } from "lucide-react";
import { aiConversations, aiMessages, aiToolExecutions } from "@/db/schema";
import { deleteConversationAction } from "@/app/actions/ai";
import { ChatClient, type ChatItem } from "@/components/ai/chat-client";
import { ActionButton } from "@/components/common/action-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { getPreferences } from "@/lib/domain/prefs";
import { aiConfigured } from "@/lib/ai/chat";
import { cn } from "@/lib/utils";

export const metadata = { title: "AI Chief of Staff" };

const MODE_LABEL: Record<string, string> = { suggest_only: "Suggest only", smart_assistant: "Smart assistant", review_required: "Review required" };

export default async function AiPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const configured = aiConfigured();
  const d = await userTx(async (tx, user) => {
    const prefs = await getPreferences(tx, user.id);
    const convs = await tx.select().from(aiConversations).where(and(eq(aiConversations.ownerId, user.id), isNull(aiConversations.deletedAt))).orderBy(desc(aiConversations.updatedAt)).limit(40);
    const current = convs.find((c) => c.id === sp.c) ?? null;
    let items: ChatItem[] = [];
    if (current) {
      const [msgs, acts] = await Promise.all([
        tx.select().from(aiMessages).where(and(eq(aiMessages.ownerId, user.id), eq(aiMessages.conversationId, current.id))).orderBy(asc(aiMessages.createdAt)),
        tx.select().from(aiToolExecutions).where(and(eq(aiToolExecutions.ownerId, user.id), eq(aiToolExecutions.conversationId, current.id))).orderBy(asc(aiToolExecutions.createdAt)),
      ]);
      const timeline: { at: number; item: ChatItem }[] = [
        ...msgs.filter((m) => m.content.trim()).map((m) => ({ at: m.createdAt.getTime(), item: { kind: "message" as const, id: m.id, role: m.role as "user" | "assistant", text: m.content } })),
        ...acts.map((a) => ({ at: a.createdAt.getTime(), item: { kind: "action" as const, id: a.id, status: a.status, risk: a.riskLevel, summary: a.instruction ?? a.toolName, error: a.error } })),
      ];
      items = timeline.sort((a, b) => a.at - b.at).map((t) => t.item);
    }
    return { prefs, convs, current, items };
  });

  if (!configured) {
    return (
      <div className="animate-in mx-auto max-w-2xl">
        <PageHeader title="AI Chief of Staff" description="Optional. Everything else in Founder OS works without it." />
        <Card>
          <CardContent className="space-y-3 pt-5 text-sm">
            <p className="font-medium">Not connected yet.</p>
            <p className="text-muted-foreground">To switch it on, add an Anthropic API key to the server as ANTHROPIC_API_KEY. The key stays on the server and is never sent to your browser.</p>
            <p className="text-muted-foreground">Once connected it can read your businesses, tasks and plans, explain what to focus on and why, and make changes for you. Risky changes (deleting, pausing, bulk moves, priority and money records) always wait for your approval, and every change can be undone.</p>
            <Link href="/settings/integrations" className="inline-block underline">
              See what is connected
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="animate-in grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
      <aside className="space-y-2">
        <Link href="/ai">
          <Button variant="outline" size="sm" className="w-full" tabIndex={-1}>
            <MessageSquarePlus /> New conversation
          </Button>
        </Link>
        <ul className="hidden space-y-0.5 lg:block">
          {d.convs.map((c) => (
            <li key={c.id} className="group flex items-center">
              <Link href={`/ai?c=${c.id}`} className={cn("min-w-0 flex-1 truncate rounded-lg px-2.5 py-1.5 text-[13px] hover:bg-accent", c.id === d.current?.id && "bg-accent font-medium")}>
                {c.title}
              </Link>
              <ActionButton size="icon-sm" variant="ghost" className="opacity-0 group-hover:opacity-100" aria-label="Delete conversation" confirm="Delete this conversation?" redirectTo="/ai" action={deleteConversationAction.bind(null, c.id)}>
                <Trash2 />
              </ActionButton>
            </li>
          ))}
        </ul>
      </aside>
      <section className="min-w-0">
        <PageHeader
          title={d.current?.title ?? "AI Chief of Staff"}
          description={`Mode: ${MODE_LABEL[d.prefs.aiPermissionMode] ?? d.prefs.aiPermissionMode} · Model: ${d.current?.model ?? d.prefs.aiModel}. Change these in Settings.`}
        />
        <ChatClient key={d.current?.id ?? "new"} conversationId={d.current?.id ?? null} items={d.items} />
      </section>
    </div>
  );
}
