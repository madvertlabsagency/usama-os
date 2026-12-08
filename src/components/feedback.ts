"use client";
import { toast } from "sonner";
import { undoAction } from "@/app/actions/tasks";
import type { ActionResult } from "@/lib/validation";

/** Show the real outcome of a server action. Success only when the server confirmed it. */
export function report<T>(res: ActionResult<T>, opts: { success?: string; undo?: boolean } = {}): res is { ok: true; data?: T } {
  if (!res.ok) {
    toast.error(res.error);
    return false;
  }
  const data = res.data as { reversibleId?: string | null; reversibleIds?: string[] } | undefined;
  const ids = data?.reversibleIds ?? (data?.reversibleId ? [data.reversibleId] : []);
  const message = opts.success ?? res.message ?? "Saved";
  if (opts.undo !== false && ids.length) {
    toast.success(message, {
      action: {
        label: "Undo",
        onClick: async () => {
          const u = await undoAction(ids);
          if (u.ok) toast.success("Undone");
          else toast.error(u.error);
        },
      },
    });
  } else toast.success(message);
  return true;
}
