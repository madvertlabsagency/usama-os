import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "Integrations" };
export const dynamic = "force-dynamic";

type Row = { name: string; purpose: string; connected: boolean; how: string };

export default function IntegrationsPage() {
  // Only the presence of server-side configuration is checked; values are never shown or sent to the browser.
  const has = (...keys: string[]) => keys.every((k) => Boolean(process.env[k]));
  const rows: Row[] = [
    { name: "Anthropic (Claude)", purpose: "AI Chief of Staff", connected: has("ANTHROPIC_API_KEY"), how: "Set ANTHROPIC_API_KEY on the server." },
    { name: "OpenAI", purpose: "Optional second AI provider", connected: has("OPENAI_API_KEY"), how: "Set OPENAI_API_KEY on the server." },
    { name: "Email (Resend)", purpose: "Digest and reminder emails", connected: has("RESEND_API_KEY", "NOTIFY_EMAIL_FROM"), how: "Set RESEND_API_KEY and NOTIFY_EMAIL_FROM, then turn email on in Settings." },
    { name: "Phone push", purpose: "Notifications on your phone", connected: has("VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"), how: "Set VAPID keys, install the app, then allow notifications." },
    { name: "Scheduled jobs", purpose: "Neglect scans and reminders while the app is closed", connected: has("CRON_SECRET"), how: "Set CRON_SECRET and schedule /api/cron/tick." },
    { name: "Calendar link (Google / iPhone)", purpose: "Deadlines and reminders in your phone's calendar", connected: false, how: "Available: a one-way private link. Set it up in Settings → Calendar & reminders." },
    { name: "Shopify / Meta Ads", purpose: "Store and ad results", connected: false, how: "Not built yet. Record results as KPIs; nothing is imported or estimated." },
  ];
  return (
    <div className="animate-in mx-auto max-w-3xl">
      <PageHeader title="Integrations" description="What is actually connected. Nothing is shown as connected unless it is configured and working." />
      <div className="space-y-2">
        {rows.map((r) => (
          <Card key={r.name}>
            <CardContent className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium">{r.name}</div>
                <div className="text-xs text-muted-foreground">{r.purpose}</div>
              </div>
              <div className="text-xs text-muted-foreground sm:max-w-[260px] sm:text-right">{r.connected ? "Configured on the server." : r.how}</div>
              <Badge tone={r.connected ? "green" : "slate"}>{r.connected ? "Configured" : "Not connected"}</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
