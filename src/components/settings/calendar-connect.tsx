"use client";

import * as React from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { disableCalendarFeedAction, enableCalendarFeedAction, setCalendarConfidentialAction } from "@/app/actions/calendar-feed";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function CalendarConnect({ token, includeConfidential, hasConfidential }: { token: string | null; includeConfidential: boolean; hasConfidential: boolean }) {
  const [current, setCurrent] = React.useState(token);
  const [conf, setConf] = React.useState(includeConfidential);
  const [pending, start] = React.useTransition();
  const [copied, setCopied] = React.useState(false);
  const [origin, setOrigin] = React.useState("");
  React.useEffect(() => setOrigin(window.location.origin), []);

  const url = current && origin ? `${origin}/api/calendar/feed/${current}.ics` : "";
  const webcal = url.replace(/^https?:/, "webcal:");

  const create = (confirmReplace: boolean) => {
    if (confirmReplace && !window.confirm("Make a new link? The old link stops working, so calendars using it must be subscribed again.")) return;
    start(async () => {
      const res = await enableCalendarFeedAction();
      if (report(res) && res.data) setCurrent(res.data.token);
    });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Select the link and copy it manually.");
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Your private calendar link</CardTitle>
          <CardDescription>
            Add this link to Google Calendar or your iPhone calendar once. Your open tasks with due dates, milestones and calendar events then appear there, and your phone reminds you: at 9:00 on the day for
            all-day items, 15 minutes before for timed ones.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {current ? (
            <>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Calendar link" className="h-10 min-w-0 flex-1 rounded-xl border border-border/60 bg-background/60 px-3 font-mono text-xs" />
                <Button type="button" onClick={copy} variant="secondary">
                  {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy link"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Keep this link private — anyone who has it can see your calendar items. If it leaks, make a new one.</p>
              <div className="flex flex-wrap gap-2">
                <a href={webcal} className="inline-flex h-9 items-center rounded-xl border border-border/60 px-3 text-sm hover:bg-accent">
                  Add to iPhone / Mac calendar
                </a>
                <Button type="button" variant="ghost" disabled={pending} onClick={() => create(true)}>
                  <RefreshCw /> New link
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => {
                    if (!window.confirm("Turn the calendar link off? Calendars using it will stop updating.")) return;
                    start(async () => {
                      const res = await disableCalendarFeedAction();
                      if (report(res)) setCurrent(null);
                    });
                  }}
                >
                  Turn off
                </Button>
              </div>
            </>
          ) : (
            <Button type="button" disabled={pending} onClick={() => create(false)}>
              Create my calendar link
            </Button>
          )}
          {hasConfidential ? (
            <label className="flex items-start gap-2 pt-1 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={conf}
                disabled={pending}
                onChange={(e) => {
                  const v = e.target.checked;
                  start(async () => {
                    const res = await setCalendarConfidentialAction(v);
                    if (report(res)) setConf(v);
                  });
                }}
              />
              <span>
                Show client business names and details in the calendar
                <span className="block text-xs text-muted-foreground">Off by default: items of confidential client businesses appear only as “Confidential client work”.</span>
              </span>
            </label>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How to add it</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div>
            <p className="font-medium">Google Calendar (Android and computer)</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">
              <li>Copy the link above.</li>
              <li>On a computer, open calendar.google.com → next to “Other calendars” press + → “From URL”.</li>
              <li>Paste the link and press “Add calendar”. It then appears on your phone’s Google Calendar too.</li>
              <li>For reminders: Google Calendar settings → “Founder OS” → set a default notification (for example 9:00 on the day).</li>
            </ol>
            <p className="mt-1 text-xs text-muted-foreground">Google refreshes subscribed calendars on its own schedule, usually every few hours, so new tasks can take a while to appear.</p>
          </div>
          <div>
            <p className="font-medium">iPhone</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">
              <li>Open this page in Safari and tap “Add to iPhone / Mac calendar”, then “Subscribe”.</li>
              <li>Or: Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar → paste the link.</li>
              <li>Reminders come from the alerts in the link. If you see none, turn off “Remove Alerts” for this subscription.</li>
            </ol>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
