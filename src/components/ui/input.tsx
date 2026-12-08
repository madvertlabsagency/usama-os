"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

/** Fields provide their label id so controls get a clean accessible name (aria-labelledby). */
const FieldCtx = React.createContext<string | undefined>(undefined);
function useLabelledBy(props: { "aria-label"?: string; "aria-labelledby"?: string }) {
  const id = React.useContext(FieldCtx);
  return props["aria-label"] || props["aria-labelledby"] ? {} : id ? { "aria-labelledby": id } : {};
}

const base =
  "w-full rounded-lg border border-input bg-card-solid/60 px-3 text-sm text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 disabled:opacity-60";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  const a = useLabelledBy(props);
  return <input ref={ref} className={cn(base, "h-9", className)} {...a} {...props} />;
});

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, rows = 3, ...props }, ref) {
    const a = useLabelledBy(props);
    return <textarea ref={ref} rows={rows} className={cn(base, "py-2 leading-relaxed", className)} {...a} {...props} />;
  },
);

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  const a = useLabelledBy(props);
  return (
    <select ref={ref} className={cn(base, "h-9 pr-8", className)} {...a} {...props}>
      {children}
    </select>
  );
});

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-[13px] font-medium text-foreground", className)} {...props} />;
}

export function Field({
  label,
  hint,
  children,
  className,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  const id = React.useId();
  return (
    <FieldCtx.Provider value={`${id}-label`}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <label id={`${id}-label`} htmlFor={htmlFor} className="text-[13px] font-medium text-foreground">
          {label}
        </label>
        {children}
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
    </FieldCtx.Provider>
  );
}

export function Checkbox({ className, label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: React.ReactNode }) {
  const box = <input type="checkbox" className={cn("h-4 w-4 shrink-0 rounded border-input accent-[var(--primary)]", label ? "mt-0.5" : "", className)} {...props} />;
  if (!label) return box;
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      {box}
      <span>{label}</span>
    </label>
  );
}
