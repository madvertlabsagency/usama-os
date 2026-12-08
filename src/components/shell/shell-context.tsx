"use client";
import * as React from "react";

export type QuickAddDefaults = { businessId?: string | null; projectId?: string | null; when?: string; mode?: "task" | "dump" };

type ShellCtx = {
  openQuickAdd: (defaults?: QuickAddDefaults) => void;
  openPalette: () => void;
  openTask: (id: string) => void;
};

export const ShellContext = React.createContext<ShellCtx>({ openQuickAdd: () => {}, openPalette: () => {}, openTask: () => {} });

export function useShell() {
  return React.useContext(ShellContext);
}
