"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { completeOnboardingAction } from "@/app/actions/onboarding";
import { report } from "@/components/feedback";
import { BusinessLogo, bizStyle, type BrandLike } from "@/components/biz/logo";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { LIFECYCLE_STAGES, PRIORITIES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type OnboardingBusiness = BrandLike & {
  id: string;
  tagline: string | null;
  role: string | null;
  priority: string | null;
  priorityConfirmed: boolean;
  lifecycleStage: string;
};

export function OnboardingForm({ businesses, daily, weekly }: { businesses: OnboardingBusiness[]; daily: number; weekly: number }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [rows, setRows] = React.useState(() =>
    Object.fromEntries(businesses.map((b) => [b.id, { priority: b.priorityConfirmed ? (b.priority ?? "") : "", lifecycleStage: b.lifecycleStage }])),
  );
  const [hours, setHours] = React.useState({ daily: String(daily), weekly: String(weekly) });
  const unset = businesses.filter((b) => !rows[b.id].priority).length;

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await completeOnboardingAction({
            rows: businesses.map((b) => ({ businessId: b.id, priority: rows[b.id].priority || null, lifecycleStage: rows[b.id].lifecycleStage })),
            dailyCapacityHours: hours.daily,
            weeklyCapacityHours: hours.weekly,
          });
          if (report(res, { success: "Saved. Your command center is ready." })) router.push("/");
        });
      }}
    >
      <section>
        <h2 className="text-[15px] font-semibold">1. Confirm each business</h2>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          Priorities are yours to set. Anything you leave as “Not set” stays that way and is shown as needing confirmation. Parked and Someday businesses never get inactivity reminders.
        </p>
        <div className="space-y-2">
          {businesses.map((b) => {
            const r = rows[b.id];
            const set = (patch: Partial<typeof r>) => setRows((s) => ({ ...s, [b.id]: { ...s[b.id], ...patch } }));
            return (
              <div key={b.id} style={bizStyle(b)} className={cn("glass relative flex flex-col gap-3 overflow-hidden rounded-2xl p-3 sm:flex-row sm:items-center", !r.priority && "ring-1 ring-amber-500/40")}>
                <div className="bg-biz absolute inset-y-0 left-0 w-1" />
                <div className="flex min-w-0 flex-1 items-center gap-3 pl-1">
                  <BusinessLogo business={b} size="md" />
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium">{b.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{b.tagline ?? b.role ?? ""}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:w-[360px]">
                  <Select aria-label={`${b.name} priority`} value={r.priority} onChange={(e) => set({ priority: e.target.value })}>
                    <option value="">Not set</option>
                    {PRIORITIES.map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </Select>
                  <Select aria-label={`${b.name} stage`} value={r.lifecycleStage} onChange={(e) => set({ lifecycleStage: e.target.value })}>
                    {LIFECYCLE_STAGES.filter(([k]) => k !== "archived").map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-[15px] font-semibold">2. Your real capacity</h2>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">Used to warn you before you plan more than you can do. You can change it any time in Settings.</p>
        <div className="grid max-w-md grid-cols-2 gap-3">
          <Field label="Focused hours per day">
            <Input type="number" min={0.5} max={18} step={0.5} value={hours.daily} onChange={(e) => setHours((h) => ({ ...h, daily: e.target.value }))} />
          </Field>
          <Field label="Hours per week">
            <Input type="number" min={1} max={120} step={1} value={hours.weekly} onChange={(e) => setHours((h) => ({ ...h, weekly: e.target.value }))} />
          </Field>
        </div>
      </section>

      <div className="glass-solid sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center gap-3 rounded-2xl p-3 lg:bottom-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : "Save and open my dashboard"}
        </Button>
        <span className="text-sm text-muted-foreground">{unset ? `${unset} ${unset === 1 ? "business" : "businesses"} still without a priority — that is fine, you can set it later.` : "All priorities confirmed."}</span>
      </div>
    </form>
  );
}
