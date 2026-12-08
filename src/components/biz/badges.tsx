import { Badge } from "@/components/ui/badge";
import { HEALTH, HEALTH_TONE, LIFECYCLE_STAGES, labelOf, priorityLabel } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function HealthBadge({ health, className }: { health: string; className?: string }) {
  return (
    <Badge tone={HEALTH_TONE[health] ?? "slate"} className={className}>
      <span className={cn("h-1.5 w-1.5 rounded-full", { on_track: "bg-emerald-400", needs_attention: "bg-amber-400", at_risk: "bg-rose-400", blocked: "bg-rose-500", no_recent_update: "bg-slate-400" }[health])} />
      {labelOf(HEALTH, health)}
    </Badge>
  );
}

export function PriorityBadge({ priority, confirmed = true, className }: { priority: string | null; confirmed?: boolean; className?: string }) {
  if (!priority) {
    return (
      <Badge tone="amber" className={className} title="Priority not set — confirm it">
        Priority not set
      </Badge>
    );
  }
  const tone = priority === "p0" ? "red" : priority === "p1" ? "amber" : priority === "p2" ? "blue" : "slate";
  return (
    <Badge tone={tone} className={className} title={confirmed ? undefined : "Suggested priority — not yet confirmed"}>
      {priorityLabel(priority)}
      {confirmed ? "" : "?"}
    </Badge>
  );
}

export function LifecycleBadge({ stage, className }: { stage: string; className?: string }) {
  return (
    <Badge tone="neutral" className={className}>
      {labelOf(LIFECYCLE_STAGES, stage)}
    </Badge>
  );
}
