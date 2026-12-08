import Link from "next/link";
import { CheckCheck } from "lucide-react";
import { markNotificationsReadAction } from "@/app/actions/alerts";
import { ActionButton } from "@/components/common/action-button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { listNotifications } from "@/lib/domain/notifications";
import { formatInstant } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const d = await userTx(async (tx, user) => ({ rows: await listNotifications(tx, user.id, { limit: 150 }), tz: user.timezone }));
  const unread = d.rows.filter((n) => !n.readAt).length;
  return (
    <div className="animate-in mx-auto max-w-3xl">
      <PageHeader
        title="Notifications"
        description="Reminders, deadlines, follow-ups and check-ins. Email and phone push stay off until you set them up in Settings."
        actions={
          unread ? (
            <ActionButton variant="outline" size="sm" action={markNotificationsReadAction.bind(null, null)}>
              <CheckCheck /> Mark all read
            </ActionButton>
          ) : null
        }
      />
      {d.rows.length ? (
        <ul className="space-y-2">
          {d.rows.map((n) => (
            <li key={n.id} className={cn("glass flex gap-3 rounded-xl px-4 py-3", n.readAt && "opacity-70")}>
              <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand")} />
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-medium">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</div>
                {n.body ? <p className="text-[13px] text-muted-foreground">{n.body}</p> : null}
                <div className="mt-0.5 text-[11px] text-muted-foreground">{formatInstant(n.createdAt, d.tz)}</div>
              </div>
              {!n.readAt ? (
                <ActionButton size="sm" variant="ghost" action={markNotificationsReadAction.bind(null, n.id)}>
                  Read
                </ActionButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No notifications" description="You will see reminders and deadline warnings here." />
      )}
    </div>
  );
}
