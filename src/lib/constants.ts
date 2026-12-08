/** Client-safe labels and option lists for enums. */
export const LIFECYCLE_STAGES = [
  ["idea", "Idea"],
  ["research", "Research"],
  ["planning", "Planning"],
  ["pre_launch", "Pre-launch"],
  ["launching", "Launching"],
  ["operational", "Operational"],
  ["growth", "Growth"],
  ["scaling", "Scaling"],
  ["expansion", "Expansion"],
  ["paused", "Paused"],
  ["parked", "Parked"],
  ["archived", "Archived"],
] as const;

export const HEALTH = [
  ["on_track", "On Track"],
  ["needs_attention", "Needs Attention"],
  ["at_risk", "At Risk"],
  ["blocked", "Blocked"],
  ["no_recent_update", "No Recent Update"],
] as const;

export const PRIORITIES = [
  ["p0", "P0 — Critical"],
  ["p1", "P1 — High"],
  ["p2", "P2 — Medium"],
  ["p3", "P3 — Low"],
  ["someday", "Someday"],
  ["parked", "Parked"],
] as const;

export const PRIORITY_SHORT: Record<string, string> = {
  p0: "P0",
  p1: "P1",
  p2: "P2",
  p3: "P3",
  someday: "Someday",
  parked: "Parked",
};

export const PRIORITY_RANK: Record<string, number> = { p0: 0, p1: 1, p2: 2, p3: 3, someday: 4, parked: 5 };

/** Label for a possibly-unset business priority. */
export function priorityLabel(p: string | null | undefined, short = true) {
  if (!p) return "Not set";
  return short ? (PRIORITY_SHORT[p] ?? p) : labelOf(PRIORITIES, p);
}
export function priorityRank(p: string | null | undefined) {
  return p ? (PRIORITY_RANK[p] ?? 3.5) : 3.5; // unset sorts between P3 and Someday
}

export const TASK_STATUSES = [
  ["inbox", "Inbox"],
  ["backlog", "Backlog"],
  ["planned", "Planned"],
  ["in_progress", "In Progress"],
  ["waiting", "Waiting"],
  ["blocked", "Blocked"],
  ["in_review", "In Review"],
  ["completed", "Completed"],
  ["cancelled", "Cancelled"],
] as const;

export const OPEN_TASK_STATUSES = ["inbox", "backlog", "planned", "in_progress", "waiting", "blocked", "in_review"] as const;

export const GOAL_TYPES = [
  ["vision", "Long-term vision"],
  ["annual", "Annual goal"],
  ["quarterly", "Quarterly goal"],
  ["monthly", "Monthly target"],
  ["weekly", "Weekly target"],
  ["daily", "Daily outcome"],
] as const;

export const GOAL_STATUSES = [
  ["not_started", "Not started"],
  ["in_progress", "In progress"],
  ["achieved", "Achieved"],
  ["missed", "Missed"],
  ["paused", "Paused"],
  ["cancelled", "Cancelled"],
] as const;

export const MILESTONE_STATUSES = [
  ["planned", "Planned"],
  ["in_progress", "In progress"],
  ["achieved", "Achieved"],
  ["missed", "Missed"],
  ["cancelled", "Cancelled"],
] as const;

export const PROJECT_STATUSES = [
  ["proposed", "Proposed"],
  ["active", "Active"],
  ["on_hold", "On hold"],
  ["completed", "Completed"],
  ["archived", "Archived"],
] as const;

export const IMPLEMENTATION_STAGES = [
  ["learned", "Learned"],
  ["understood", "Understood"],
  ["planned", "Planned"],
  ["implementing", "Implementing"],
  ["implemented", "Implemented"],
  ["testing", "Testing"],
  ["results_measured", "Results measured"],
  ["optimized", "Optimized"],
  ["documented", "Documented"],
] as const;

export const CURRENCIES = ["PKR", "USD", "AED", "EUR"] as const;

export const WHY_KINDS = [
  ["why_started", "Why did I start this?"],
  ["opportunity", "What opportunity does it represent?"],
  ["strategic_importance", "Why is it strategically important?"],
  ["long_term_benefit", "What long-term benefit does it create?"],
  ["neglect_cost", "What happens if I neglect it?"],
  ["skills", "What skills will I develop?"],
  ["relationships", "What relationships will I strengthen?"],
  ["financial", "What financial opportunities could it create?"],
  ["future_doors", "What future doors could it open?"],
  ["vision_link", "How does it connect to my long-term vision?"],
  ["success", "What would success look like?"],
  ["pause_criteria", "What would justify pausing or discontinuing it?"],
  ["reminder", "Reminder to myself"],
] as const;

export const MEMORY_CATEGORIES = [
  ["identity", "Who I am"],
  ["background", "Professional background"],
  ["skill", "Skills"],
  ["business", "Businesses"],
  ["relationship", "Business relationships"],
  ["role", "Consultancy roles"],
  ["ambition", "Strategic ambitions"],
  ["vision", "Long-term vision"],
  ["learning", "Learning programs"],
  ["preference", "Working preferences"],
  ["challenge", "Recurring challenges"],
  ["principle", "Business principles"],
  ["decision", "Past decisions"],
  ["achievement", "Achievements"],
  ["commitment", "Current commitments"],
  ["future_venture", "Future ventures"],
] as const;

export const MEMORY_CERTAINTY = [
  ["confirmed_fact", "Confirmed fact"],
  ["preference", "User preference"],
  ["historical", "Historical information"],
  ["ai_suggestion", "AI-generated suggestion"],
  ["assumption", "Unverified assumption"],
] as const;

export const WORK_TYPES = [
  ["growth", "Growth"],
  ["maintenance", "Maintenance"],
  ["revenue", "Revenue-generating"],
  ["client", "Client delivery"],
  ["admin", "Admin"],
  ["learning", "Learning"],
] as const;

export const BUSINESS_MODULES = [
  ["status", "Current Status"],
  ["why", "Strategic WHY"],
  ["goals", "Goals"],
  ["targets", "Weekly Targets"],
  ["milestones", "Milestones"],
  ["projects", "Projects"],
  ["tasks", "Tasks"],
  ["roadmap", "Roadmap"],
  ["kpis", "KPIs"],
  ["finance", "Finance"],
  ["team", "Team & Delegation"],
  ["sops", "SOPs"],
  ["notes", "Notes & Documents"],
  ["decisions", "Decisions"],
  ["learning", "Learning Implementation"],
  ["activity", "Activity History"],
] as const;

export function labelOf(list: readonly (readonly [string, string])[], value: string | null | undefined): string {
  if (!value) return "Not set";
  return list.find(([v]) => v === value)?.[1] ?? value;
}

export const HEALTH_TONE: Record<string, "green" | "amber" | "red" | "slate" | "violet"> = {
  on_track: "green",
  needs_attention: "amber",
  at_risk: "red",
  blocked: "red",
  no_recent_update: "slate",
};

export const ACCENT_COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#64748b",
  "#84cc16",
];
