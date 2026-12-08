"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { archiveBusinessAction, pauseBusinessAction, saveBusinessSettingsAction } from "@/app/actions/businesses";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { BUSINESS_MODULES } from "@/lib/constants";

export type SettingsBusiness = {
  id: string;
  name: string;
  shortName: string | null;
  aliases: string[];
  role: string | null;
  businessModel: string | null;
  website: string | null;
  description: string | null;
  mission: string | null;
  tagline: string | null;
  targetMarkets: string[];
  futureMarkets: string[];
  strategicObjective: string | null;
  accentColor: string;
  secondaryColor: string | null;
  offerings: string[];
  relationship: string;
  isConfidential: boolean;
  activityThresholdDays: number | null;
  pausedUntil: string | null;
  pauseReason: string | null;
  hiddenModules: string[];
  archivedAt: string | null;
};

export function BusinessSettings({ business: b }: { business: SettingsBusiness }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [confirmName, setConfirmName] = React.useState("");

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid grid-cols-1 gap-3 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              start(async () => {
                const res = await saveBusinessSettingsAction(b.id, fd);
                if (report(res, { success: "Settings saved" })) router.refresh();
              });
            }}
          >
            <Field label="Name">
              <Input name="name" defaultValue={b.name} required />
            </Field>
            <Field label="Short name">
              <Input name="shortName" defaultValue={b.shortName ?? ""} />
            </Field>
            <Field label="Other names (for search and brain dumps)" hint="Comma separated">
              <Input name="aliases" defaultValue={b.aliases.join(", ")} />
            </Field>
            <Field label="Website">
              <Input name="website" defaultValue={b.website ?? ""} />
            </Field>
            <Field label="Tagline">
              <Input name="tagline" defaultValue={b.tagline ?? ""} />
            </Field>
            <Field label="Your role">
              <Input name="role" defaultValue={b.role ?? ""} />
            </Field>
            <div className="md:col-span-2">
              <Field label="Description">
                <Textarea name="description" defaultValue={b.description ?? ""} rows={3} />
              </Field>
            </div>
            <Field label="Mission">
              <Textarea name="mission" defaultValue={b.mission ?? ""} rows={2} />
            </Field>
            <Field label="Strategic objective">
              <Textarea name="strategicObjective" defaultValue={b.strategicObjective ?? ""} rows={2} />
            </Field>
            <Field label="Business model">
              <Textarea name="businessModel" defaultValue={b.businessModel ?? ""} rows={2} />
            </Field>
            <Field label="Products or services" hint="One per line">
              <Textarea name="offerings" defaultValue={b.offerings.join("\n")} rows={3} />
            </Field>
            <Field label="Target markets" hint="Comma separated">
              <Input name="targetMarkets" defaultValue={b.targetMarkets.join(", ")} />
            </Field>
            <Field label="Future markets" hint="Comma separated">
              <Input name="futureMarkets" defaultValue={b.futureMarkets.join(", ")} />
            </Field>
            <Field label="Relationship">
              <Select name="relationship" defaultValue={b.relationship}>
                <option value="owned">Owned</option>
                <option value="consultancy">Consultancy</option>
                <option value="client">Client</option>
                <option value="future">Future</option>
              </Select>
            </Field>
            <Field label="Inactivity reminder after (days)" hint="Blank uses the priority default">
              <Input name="activityThresholdDays" type="number" min={1} max={365} defaultValue={b.activityThresholdDays ?? ""} />
            </Field>
            <div className="flex items-end gap-3">
              <Field label="Brand colour">
                <Input name="accentColor" type="color" defaultValue={b.accentColor} className="h-10 w-20 p-1" />
              </Field>
              <Field label="Second colour">
                <Input name="secondaryColor" type="color" defaultValue={b.secondaryColor ?? b.accentColor} className="h-10 w-20 p-1" />
              </Field>
            </div>
            <div className="flex items-end">
              <Checkbox name="isConfidential" defaultChecked={b.isConfidential} label="Confidential (client or consultancy material is never suggested for publishing)" />
            </div>
            <input type="hidden" name="pausedUntil" value={b.pausedUntil ?? ""} />
            <input type="hidden" name="pauseReason" value={b.pauseReason ?? ""} />
            <input type="hidden" name="modulesShown" value="1" />
            <fieldset className="md:col-span-2">
              <legend className="mb-2 text-[12.5px] font-medium">Visible tabs</legend>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {BUSINESS_MODULES.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 text-[13px]">
                    <input type="checkbox" name="visibleModules" value={k} defaultChecked={!b.hiddenModules.includes(k)} className="accent-[var(--primary)]" />
                    {l}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="md:col-span-2">
              <Button type="submit" disabled={pending}>
                Save settings
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pause</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">A paused business gets no inactivity reminders and no daily recommendations until the date you choose.</p>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              start(async () => {
                const res = await pauseBusinessAction(b.id, fd);
                if (report(res)) router.refresh();
              });
            }}
          >
            <Field label="Paused until">
              <Input name="until" type="date" defaultValue={b.pausedUntil ?? ""} />
            </Field>
            <Field label="Reason">
              <Input name="reason" defaultValue={b.pauseReason ?? ""} placeholder="Optional" />
            </Field>
            <Button type="submit" variant="outline" disabled={pending}>
              {b.pausedUntil ? "Update pause" : "Pause"}
            </Button>
            {b.pausedUntil ? (
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const fd = new FormData();
                    fd.set("until", "");
                    const res = await pauseBusinessAction(b.id, fd);
                    if (report(res)) router.refresh();
                  })
                }
              >
                Resume now
              </Button>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card className="border-rose-500/30">
        <CardHeader>
          <CardTitle>{b.archivedAt ? "Restore business" : "Archive business"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {b.archivedAt ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await archiveBusinessAction(b.id, false);
                  if (report(res)) router.refresh();
                })
              }
            >
              Restore {b.name}
            </Button>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Archiving hides the business from navigation and planning. Nothing is deleted and you can restore it. Type the business name to confirm.</p>
              <div className="flex flex-wrap gap-2">
                <Input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} placeholder={b.name} aria-label="Type the business name to confirm" className="max-w-xs" />
                <Button
                  variant="danger"
                  disabled={pending || confirmName.trim() !== b.name}
                  onClick={() =>
                    start(async () => {
                      const res = await archiveBusinessAction(b.id, true, confirmName.trim());
                      if (report(res)) router.push("/");
                    })
                  }
                >
                  Archive
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
