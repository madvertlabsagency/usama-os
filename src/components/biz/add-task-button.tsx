"use client";
import { Plus } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useShell } from "@/components/shell/shell-context";

export function AddTaskButton({ businessId, projectId, when, label = "Add task", ...props }: { businessId?: string | null; projectId?: string | null; when?: string; label?: string } & ButtonProps) {
  const { openQuickAdd } = useShell();
  return (
    <Button variant="ghost" size="sm" onClick={() => openQuickAdd({ businessId, projectId, when })} {...props}>
      <Plus /> {label}
    </Button>
  );
}
