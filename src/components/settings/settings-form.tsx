"use client";
import { AI_MODEL_OPTIONS } from "@/lib/ai/pricing";
import * as React from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { changePasswordAction, signOutEverywhereAction } from "@/app/actions/auth";
import { saveSettingsAction } from "@/app/actions/settings";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";

export type SettingsData = {
  name: string;
  email: string;
  timezone: string;
  dailyCapacityHours: number;
  weeklyCapacityHours: number;
  weekStartsOn: number;
  staleUpdateDays: number;
  thresholds: Record<string, number | null>;
  inAppNotifications: boolean;
  emailNotifications: boolean;
  pushNotifications: boolean;
  dailyDigest: boolean;
  weeklyDigest: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  aiProvider: string;
  aiModel: string;
  aiPermissionMode: string;
  aiEffort: string;
  aiMonthlyBudgetUsd: number | null;
  aiSpentThisMonth: number;
  emailReady: boolean;
  pushReady: boolean;
};

const ZONES = ["Asia/Karachi", "Asia/Dubai", "Asia/Riyadh", "Europe/London", "America/New_York", "America/Los_Angeles", "UTC"];

export function SettingsForm({ s }: { s: SettingsData }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await saveSettingsAction(fd);
          if (report(res)) router.refresh();
        });
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name">
            <Input name="name" defaultValue={s.name} required />
          </Field>
          <Field label="Email" hint="Used to sign in">
            <Input value={s.email} disabled readOnly />
          </Field>
          <Field label="Time zone" hint="'Today' and reminders follow this">
            <Input name="timezone" defaultValue={s.timezone} list="tz-list" />
          </Field>
          <datalist id="tz-list">
            {ZONES.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Planning & capacity</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Hours per day">
            <Input name="dailyCapacityHours" type="number" step={0.5} min={0.5} max={18} defaultValue={s.dailyCapacityHours} />
          </Field>
          <Field label="Hours per week">
            <Input name="weeklyCapacityHours" type="number" step={1} min={1} max={120} defaultValue={s.weeklyCapacityHours} />
          </Field>
          <Field label="Week starts on">
            <Select name="weekStartsOn" defaultValue={String(s.weekStartsOn)}>
              <option value="1">Monday</option>
              <option value="0">Sunday</option>
              <option value="6">Saturday</option>
            </Select>
          </Field>
          <Field label="Status counts as stale after (days)">
            <Input name="staleUpdateDays" type="number" min={1} max={60} defaultValue={s.staleUpdateDays} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Neglect reminders</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-xs text-muted-foreground">Days without meaningful progress before a business is flagged, by priority. Leave blank for no reminders. Parked and Someday businesses never get reminders. Each business can also override this in its own settings.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {(
              [
                ["p0", "P0"],
                ["p1", "P1"],
                ["p2", "P2"],
                ["p3", "P3"],
                ["unset", "Not set"],
              ] as const
            ).map(([k, l]) => (
              <Field key={k} label={l}>
                <Input name={`thr_${k}`} type="number" min={1} max={365} defaultValue={s.thresholds[k] ?? ""} />
              </Field>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notifications</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Checkbox name="inAppNotifications" defaultChecked={s.inAppNotifications} label="In-app notifications" />
          <Checkbox name="emailNotifications" defaultChecked={s.emailNotifications} disabled={!s.emailReady} label={s.emailReady ? "Email notifications" : "Email notifications (not configured on the server yet)"} />
          <Checkbox name="pushNotifications" defaultChecked={s.pushNotifications} disabled={!s.pushReady} label={s.pushReady ? "Phone push notifications" : "Phone push (not configured on the server yet)"} />
          <Checkbox name="dailyDigest" defaultChecked={s.dailyDigest} label="Daily digest" />
          <Checkbox name="weeklyDigest" defaultChecked={s.weeklyDigest} label="Weekly digest" />
          <div className="grid max-w-sm grid-cols-2 gap-3">
            <Field label="Quiet hours from">
              <Input name="quietHoursStart" type="time" defaultValue={s.quietHoursStart} />
            </Field>
            <Field label="Until">
              <Input name="quietHoursEnd" type="time" defaultValue={s.quietHoursEnd} />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>AI Chief of Staff</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Permission mode">
            <Select name="aiPermissionMode" defaultValue={s.aiPermissionMode}>
              <option value="suggest_only">Suggest only — never changes anything</option>
              <option value="smart_assistant">Smart assistant — safe changes, asks for risky ones</option>
              <option value="review_required">Review required — asks before every change</option>
            </Select>
          </Field>
          <Field label="Provider">
            <Select name="aiProvider" defaultValue={s.aiProvider}>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI</option>
            </Select>
          </Field>
          <Field label="Model">
            <Select name="aiModel" defaultValue={s.aiModel}>
              {AI_MODEL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
              {!AI_MODEL_OPTIONS.some((m) => m.id === s.aiModel) && <option value={s.aiModel}>{s.aiModel} (price unknown)</option>}
            </Select>
          </Field>
          <Field label="Thinking effort">
            <Select name="aiEffort" defaultValue={s.aiEffort}>
              <option value="low">Low (fast)</option>
              <option value="medium">Medium</option>
              <option value="high">High (thorough)</option>
            </Select>
          </Field>
          <Field label="Monthly budget (USD)" hint={`Spent this month: $${s.aiSpentThisMonth.toFixed(2)}. AI stops when the budget is reached. Blank for no limit`}>
            <Input name="aiMonthlyBudgetUsd" type="number" min={0} step={0.5} defaultValue={s.aiMonthlyBudgetUsd ?? ""} />
          </Field>
          <p className="self-end text-xs text-muted-foreground sm:col-span-2">Deleting, archiving, bulk, financial and outside-communication actions always ask you first, whatever the mode.</p>
        </CardContent>
      </Card>

      <div className="glass-solid sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 rounded-2xl p-3 lg:bottom-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </form>
  );
}

export function AccountCard() {
  const [state, action, pending] = useActionState(changePasswordAction, undefined);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Account security</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form action={action} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Current password">
            <Input name="current" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="New password">
            <Input name="next" type="password" autoComplete="new-password" required />
          </Field>
          <Field label="Repeat new password">
            <Input name="confirm" type="password" autoComplete="new-password" required />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-3">
            <Button type="submit" size="sm" variant="outline" disabled={pending}>
              Change password
            </Button>
            {state?.error ? <span className="text-sm text-rose-500">{state.error}</span> : null}
            {state?.ok ? <span className="text-sm text-emerald-600">Password changed.</span> : null}
          </div>
        </form>
        <form action={signOutEverywhereAction}>
          <Button type="submit" size="sm" variant="ghost">
            Sign out on all devices
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
