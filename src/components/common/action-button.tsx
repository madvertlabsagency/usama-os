"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/validation";
import { report } from "@/components/feedback";
import { Button, type ButtonProps } from "@/components/ui/button";

/**
 * Runs a bound Server Action and reports the real outcome (toast + undo when available).
 * Success is only shown after the server confirms the write.
 */
export function ActionButton({
  action,
  children,
  success,
  confirm,
  redirectTo,
  ...props
}: { action: () => Promise<ActionResult<unknown>>; success?: string; confirm?: string; redirectTo?: string } & Omit<ButtonProps, "onClick">) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button
      {...props}
      disabled={pending || props.disabled}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const res = await action();
          if (report(res, success ? { success } : undefined)) {
            if (redirectTo) router.push(redirectTo);
            else router.refresh();
          }
        });
      }}
    >
      {children}
    </Button>
  );
}
