"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, withUser } from "@/db";
import { aiConversations } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { executeProposal, rejectProposal, runChatTurn } from "@/lib/ai/chat";
import { polishTranscript } from "@/lib/ai/polish";
import type { ActionResult } from "@/lib/validation";

export async function sendAiMessageAction(conversationId: string | null, text: string): Promise<ActionResult<{ conversationId: string }>> {
  const user = await requireUser();
  const msg = z.string().trim().min(1, "Write a message first").max(8000).safeParse(text);
  if (!msg.success) return { ok: false, error: msg.error.issues[0]?.message ?? "Invalid message" };
  const cid = conversationId ? z.uuid().parse(conversationId) : null;
  const res = await runChatTurn(user, cid, msg.data);
  revalidatePath("/ai");
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, data: { conversationId: res.conversationId } };
}

export async function approveProposalAction(id: string): Promise<ActionResult<{ reversibleId: string | null }>> {
  const user = await requireUser();
  try {
    const r = await executeProposal(user, z.uuid().parse(id));
    revalidatePath("/", "layout");
    return { ok: true, data: { reversibleId: r.reversibleId }, message: `Done: ${r.summary ?? "approved"}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? `Not done: ${e.message}` : "Not done — nothing was changed." };
  }
}

export async function rejectProposalAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await rejectProposal(user, z.uuid().parse(id));
    revalidatePath("/ai");
    return { ok: true, message: "Rejected — nothing was changed" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not update the proposal." };
  }
}

export async function deleteConversationAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  await withUser(getDb(), user.id, (tx) => tx.update(aiConversations).set({ deletedAt: new Date() }).where(and(eq(aiConversations.ownerId, user.id), eq(aiConversations.id, z.uuid().parse(id)))));
  revalidatePath("/ai");
  return { ok: true, message: "Conversation deleted" };
}

export async function polishVoiceAction(transcript: string, output: string): Promise<ActionResult<{ text: string }>> {
  const user = await requireUser();
  const t = z.string().trim().min(1, "Nothing was heard").max(20000).safeParse(transcript);
  if (!t.success) return { ok: false, error: t.error.issues[0]?.message ?? "Invalid transcript" };
  const out = z.enum(["roman", "urdu", "english"]).catch("roman").parse(output);
  const res = await polishTranscript(user, t.data, out);
  if ("error" in res) return { ok: false, error: res.error ?? "Not cleaned up." };
  return { ok: true, data: { text: res.text } };
}
