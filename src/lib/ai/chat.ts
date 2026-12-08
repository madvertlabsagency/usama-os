import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { and, asc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { getDb, withUser } from "@/db";
import { aiConversations, aiMessages, aiToolExecutions, aiUsage } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/core";
import { getPreferences } from "@/lib/domain/prefs";
import { startOfMonth, todayISO, zonedToInstant } from "@/lib/dates";
import { costUsd, priceKnown } from "./pricing";
import { SYSTEM_PROMPT, turnContext } from "./prompt";
import { permissionFor, TOOL_BY_NAME, toolSchemas, type PermissionMode } from "./tools";

const MAX_STEPS = 8;

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export type ChatResult = { ok: true; conversationId: string } | { ok: false; error: string; conversationId?: string };

/** Merge consecutive same-role turns so the history always alternates (deterministic, so replay stays identical). */
function alternate(rows: { role: string; raw: unknown }[]): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  for (const r of rows) {
    const content = (Array.isArray(r.raw) ? r.raw : [{ type: "text", text: String(r.raw ?? "") }]) as Anthropic.ContentBlockParam[];
    const last = out.at(-1);
    if (last && last.role === r.role) last.content = [...(last.content as Anthropic.ContentBlockParam[]), ...content];
    else out.push({ role: r.role as "user" | "assistant", content: [...content] });
  }
  return out;
}

/**
 * One founder message → model ↔ tools loop → stored transcript.
 * History is append-only and replayed verbatim; the system prompt and tool list never change.
 */
export async function runChatTurn(user: SessionUser, conversationId: string | null, text: string): Promise<ChatResult> {
  if (!aiConfigured()) return { ok: false, error: "AI is not connected. Founder OS works fully without it; add an Anthropic API key on the server to enable the Chief of Staff." };
  const db = getDb();
  const today = todayISO(user.timezone);

  const setup = await withUser(db, user.id, async (tx) => {
    const prefs = await getPreferences(tx, user.id);
    if (prefs.aiProvider !== "anthropic") return { error: "Only the Anthropic provider is built so far. Switch the provider to Anthropic in Settings." } as const;
    if (prefs.aiMonthlyBudgetUsd != null && !priceKnown(prefs.aiModel)) {
      return { error: `A monthly budget is set, but the price of "${prefs.aiModel}" is not known, so spending cannot be tracked. Choose a listed model in Settings.` } as const;
    }
    if (prefs.aiMonthlyBudgetUsd != null) {
      const [{ spent }] = await tx
        .select({ spent: sql<number>`coalesce(sum(${aiUsage.costUsd}),0)` })
        .from(aiUsage)
        .where(and(eq(aiUsage.ownerId, user.id), gte(aiUsage.createdAt, zonedToInstant(startOfMonth(today), "00:00", user.timezone))));
      if (Number(spent) >= prefs.aiMonthlyBudgetUsd) return { error: `This month's AI budget of $${prefs.aiMonthlyBudgetUsd} has been reached. Raise it in Settings to continue.` } as const;
    }
    let conv = conversationId
      ? (await tx.select().from(aiConversations).where(and(eq(aiConversations.ownerId, user.id), eq(aiConversations.id, conversationId))).limit(1))[0]
      : undefined;
    if (conversationId && !conv) return { error: "Conversation not found." } as const;
    if (!conv) {
      [conv] = await tx.insert(aiConversations).values({ ownerId: user.id, provider: "anthropic", model: prefs.aiModel, title: text.slice(0, 60) }).returning();
    }
    const history = await tx.select({ role: aiMessages.role, raw: aiMessages.raw, createdAt: aiMessages.createdAt }).from(aiMessages).where(and(eq(aiMessages.ownerId, user.id), eq(aiMessages.conversationId, conv.id))).orderBy(asc(aiMessages.createdAt), asc(aiMessages.id));
    const lastAssistant = [...history].reverse().find((h) => h.role === "assistant")?.createdAt ?? new Date(0);
    const decidedRows = await tx
      .select({ toolName: aiToolExecutions.toolName, status: aiToolExecutions.status, instruction: aiToolExecutions.instruction })
      .from(aiToolExecutions)
      .where(and(eq(aiToolExecutions.ownerId, user.id), eq(aiToolExecutions.conversationId, conv.id), isNotNull(aiToolExecutions.decidedAt), gte(aiToolExecutions.decidedAt, lastAssistant)));
    const decided = decidedRows.map((d) => `${d.instruction ?? d.toolName}: ${d.status === "executed" ? "approved and done" : d.status}`);
    const context = await turnContext(tx, user.id, user.timezone, today, prefs.aiPermissionMode as PermissionMode, decided);
    const content: Anthropic.ContentBlockParam[] = [
      { type: "text", text: context },
      { type: "text", text },
    ];
    await tx.insert(aiMessages).values({ ownerId: user.id, conversationId: conv.id, role: "user", content: text, raw: content });
    await tx.update(aiConversations).set({ updatedAt: new Date() }).where(eq(aiConversations.id, conv.id));
    return { conv, prefs, messages: alternate([...history, { role: "user", raw: content }]) } as const;
  });
  if ("error" in setup) return { ok: false, error: setup.error ?? "Something went wrong.", conversationId: conversationId ?? undefined };

  const { conv, prefs } = setup;
  const messages = setup.messages;
  const mode = prefs.aiPermissionMode as PermissionMode;
  const client = new Anthropic();
  const tools = toolSchemas();

  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const stream = client.messages.stream({
        model: conv.model,
        max_tokens: 16000,
        system: [{ type: "text", text: SYSTEM_PROMPT }],
        tools,
        messages,
        cache_control: { type: "ephemeral" },
        output_config: { effort: prefs.aiEffort as "low" | "medium" | "high" },
      });
      const message = await stream.finalMessage();
      const u = message.usage;
      const usage = { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 };
      const textOut = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n\n");
      await withUser(db, user.id, async (tx) => {
        await tx.insert(aiUsage).values({ ownerId: user.id, provider: "anthropic", model: conv.model, feature: "chat", inputTokens: usage.input, outputTokens: usage.output, cacheReadTokens: usage.cacheRead, cacheWriteTokens: usage.cacheWrite, costUsd: costUsd(conv.model, usage) ?? 0 });
        await tx.insert(aiMessages).values({ ownerId: user.id, conversationId: conv.id, role: "assistant", content: textOut, raw: message.content, inputTokens: usage.input, outputTokens: usage.output });
      });
      messages.push({ role: "assistant", content: message.content });

      if (message.stop_reason === "pause_turn") continue;
      const calls = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (message.stop_reason !== "tool_use" || !calls.length) break;

      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const call of calls) results.push(await handleCall(user, conv.id, mode, today, call, text));
      await withUser(db, user.id, (tx) => tx.insert(aiMessages).values({ ownerId: user.id, conversationId: conv.id, role: "user", content: "", raw: results }));
      messages.push({ role: "user", content: results });
    }
    return { ok: true, conversationId: conv.id };
  } catch (err) {
    const msg =
      err instanceof Anthropic.AuthenticationError
        ? "The Anthropic API key was rejected. Check it on the server."
        : err instanceof Anthropic.RateLimitError
          ? "The AI is rate-limited right now. Try again in a minute."
          : err instanceof Anthropic.APIError
            ? `The AI service returned an error (${err.status ?? "unknown"}). Nothing was changed by this message.`
            : "The AI request failed. Nothing was changed by this message.";
    return { ok: false, error: msg, conversationId: conv.id };
  }
}

async function handleCall(user: SessionUser, conversationId: string, mode: PermissionMode, today: string, call: Anthropic.ToolUseBlock, instruction: string): Promise<Anthropic.ToolResultBlockParam> {
  const db = getDb();
  const def = TOOL_BY_NAME.get(call.name);
  if (!def) return { type: "tool_result", tool_use_id: call.id, is_error: true, content: `Unknown tool ${call.name}` };
  const parsed = def.schema.safeParse(call.input);
  if (!parsed.success) return { type: "tool_result", tool_use_id: call.id, is_error: true, content: `Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` };
  const input = parsed.data as never;
  const summary = (def.summarize as (i: unknown) => string)(input);

  if (permissionFor(mode, def.risk) === "propose") {
    const [row] = await withUser(db, user.id, (tx) =>
      tx.insert(aiToolExecutions).values({ ownerId: user.id, conversationId, toolName: def.name, input: parsed.data as object, riskLevel: def.risk, status: "proposed", instruction: summary, interpretedIntent: instruction.slice(0, 500) }).returning({ id: aiToolExecutions.id }),
    );
    return { type: "tool_result", tool_use_id: call.id, content: JSON.stringify({ status: "awaiting_approval", proposalId: row.id, action: summary, note: "Not executed. The founder approves or rejects it in the app." }) };
  }

  try {
    const outcome = await withUser(db, user.id, async (tx) => {
      const out = await (def.run as (c: unknown, i: unknown) => Promise<{ result: unknown; reversibleId?: string | null }>)({ tx, ownerId: user.id, tz: user.timezone, today }, input);
      if (def.risk !== "read") {
        await tx.insert(aiToolExecutions).values({ ownerId: user.id, conversationId, toolName: def.name, input: parsed.data as object, riskLevel: def.risk, status: "executed", instruction: summary, result: out.result as object, reversibleActionId: out.reversibleId ?? null, undoAvailable: Boolean(out.reversibleId), executedAt: new Date() });
      }
      return out;
    });
    return { type: "tool_result", tool_use_id: call.id, content: JSON.stringify(def.risk === "read" ? outcome.result : { status: "done", ...((outcome.result as object) ?? {}) }) };
  } catch (e) {
    const message = e instanceof Error ? e.message : "failed";
    if (def.risk !== "read") {
      await withUser(db, user.id, (tx) => tx.insert(aiToolExecutions).values({ ownerId: user.id, conversationId, toolName: def.name, input: parsed.data as object, riskLevel: def.risk, status: "failed", instruction: summary, error: message.slice(0, 500) })).catch(() => {});
    }
    return { type: "tool_result", tool_use_id: call.id, is_error: true, content: `Failed, nothing was saved: ${message}` };
  }
}

/** Run a proposal the founder approved. */
export async function executeProposal(user: SessionUser, executionId: string) {
  return withUser(getDb(), user.id, async (tx) => {
    const [ex] = await tx.select().from(aiToolExecutions).where(and(eq(aiToolExecutions.ownerId, user.id), eq(aiToolExecutions.id, executionId))).limit(1);
    if (!ex) throw new Error("Proposal not found.");
    if (ex.status !== "proposed") throw new Error("This proposal was already handled.");
    const def = TOOL_BY_NAME.get(ex.toolName);
    if (!def) throw new Error("Unknown action.");
    const input = def.schema.parse(ex.input) as never;
    const out = await (def.run as (c: unknown, i: unknown) => Promise<{ result: unknown; reversibleId?: string | null }>)({ tx, ownerId: user.id, tz: user.timezone, today: todayISO(user.timezone) }, input);
    await tx
      .update(aiToolExecutions)
      .set({ status: "executed", result: out.result as object, reversibleActionId: out.reversibleId ?? null, undoAvailable: Boolean(out.reversibleId), executedAt: new Date(), decidedAt: new Date() })
      .where(eq(aiToolExecutions.id, ex.id));
    return { reversibleId: out.reversibleId ?? null, summary: ex.instruction };
  });
}

export async function rejectProposal(user: SessionUser, executionId: string) {
  return withUser(getDb(), user.id, async (tx) => {
    const res = await tx
      .update(aiToolExecutions)
      .set({ status: "rejected", decidedAt: new Date() })
      .where(and(eq(aiToolExecutions.ownerId, user.id), eq(aiToolExecutions.id, executionId), eq(aiToolExecutions.status, "proposed")))
      .returning({ id: aiToolExecutions.id });
    if (!res.length) throw new Error("This proposal was already handled.");
  });
}

