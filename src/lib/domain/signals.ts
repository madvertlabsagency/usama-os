/**
 * Per-business execution signals used by the dashboard, Business Pulse and the neglect engine.
 * All queries are owner-scoped and run under RLS (inside withUser).
 */
import { sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { addDays, startOfWeek, type ISODate } from "@/lib/dates";

export type BusinessSignals = {
  openTasks: number;
  overdue: number;
  waiting: number;
  blockedTasks: number;
  dueThisWeek: number;
  postponed: number;
  lastCompletedTaskAt: Date | null;
  lastMeaningfulAt: Date | null;
  lastMeaningfulSummary: string | null;
  meaningfulThisWeek: number;
  meaningfulLastWeek: number;
  lastDecisionAt: Date | null;
  lastSessionAt: Date | null;
  lastMilestoneAt: Date | null;
  milestonesTotal: number;
  milestonesAchieved: number;
  overdueMilestones: number;
  nextMilestone: { id: string; title: string; dueDate: string | null; status: string } | null;
  topTask: { id: string; title: string; dueDate: string | null; priority: string; estimateMinutes: number | null; status: string } | null;
  firstWaitingTitle: string | null;
  weekTarget: { id: string; title: string; status: string; currentValue: number | null; targetValue: number | null; unit: string | null } | null;
  weekTargetsTotal: number;
  weekTargetsAchieved: number;
  primaryWhy: string | null;
  minutesThisWeek: number;
};

export function emptySignals(): BusinessSignals {
  return {
    openTasks: 0,
    overdue: 0,
    waiting: 0,
    blockedTasks: 0,
    dueThisWeek: 0,
    postponed: 0,
    lastCompletedTaskAt: null,
    lastMeaningfulAt: null,
    lastMeaningfulSummary: null,
    meaningfulThisWeek: 0,
    meaningfulLastWeek: 0,
    lastDecisionAt: null,
    lastSessionAt: null,
    lastMilestoneAt: null,
    milestonesTotal: 0,
    milestonesAchieved: 0,
    overdueMilestones: 0,
    nextMilestone: null,
    topTask: null,
    firstWaitingTitle: null,
    weekTarget: null,
    weekTargetsTotal: 0,
    weekTargetsAchieved: 0,
    primaryWhy: null,
    minutesThisWeek: 0,
  };
}

type Row = Record<string, unknown>;
const d = (v: unknown) => (v == null ? null : v instanceof Date ? v : new Date(String(v)));
const n = (v: unknown) => (v == null ? 0 : Number(v));

const OPEN = sql`('completed','cancelled')`;

export async function loadSignals(tx: Tx, ownerId: string, today: ISODate, now = new Date()): Promise<Map<string, BusinessSignals>> {
  const weekStart = startOfWeek(today, 1);
  const weekEnd = addDays(weekStart, 6);
  const since7 = new Date(now.getTime() - 7 * 86400_000);
  const since14 = new Date(now.getTime() - 14 * 86400_000);
  const map = new Map<string, BusinessSignals>();
  const get = (id: unknown) => {
    const key = String(id);
    if (!map.has(key)) map.set(key, emptySignals());
    return map.get(key)!;
  };

  const taskAgg = (await tx.execute(sql`
    select business_id,
      count(*) filter (where status not in ${OPEN})::int as open,
      count(*) filter (where status not in ${OPEN} and due_date < ${today}::date)::int as overdue,
      count(*) filter (where status = 'waiting')::int as waiting,
      count(*) filter (where status = 'blocked')::int as blocked,
      count(*) filter (where status not in ${OPEN} and due_date between ${weekStart}::date and ${weekEnd}::date)::int as due_week,
      count(*) filter (where status not in ${OPEN} and postpone_count >= 2)::int as postponed,
      max(completed_at) filter (where status = 'completed') as last_completed
    from tasks
    where owner_id = ${ownerId} and deleted_at is null and business_id is not null and parent_task_id is null
    group by business_id`)) as unknown as Row[];
  for (const r of taskAgg) {
    const s = get(r.business_id);
    s.openTasks = n(r.open);
    s.overdue = n(r.overdue);
    s.waiting = n(r.waiting);
    s.blockedTasks = n(r.blocked);
    s.dueThisWeek = n(r.due_week);
    s.postponed = n(r.postponed);
    s.lastCompletedTaskAt = d(r.last_completed);
  }

  const act = (await tx.execute(sql`
    select business_id,
      max(created_at) filter (where is_meaningful) as last_meaningful,
      count(*) filter (where is_meaningful and created_at >= ${since7.toISOString()}::timestamptz)::int as this_week,
      count(*) filter (where is_meaningful and created_at >= ${since14.toISOString()}::timestamptz and created_at < ${since7.toISOString()}::timestamptz)::int as last_week,
      max(created_at) filter (where action = 'decision.recorded') as last_decision,
      max(created_at) filter (where action = 'work_session.logged') as last_session,
      max(created_at) filter (where action = 'milestone.achieved') as last_milestone
    from activity_events
    where owner_id = ${ownerId} and business_id is not null
    group by business_id`)) as unknown as Row[];
  for (const r of act) {
    const s = get(r.business_id);
    s.lastMeaningfulAt = d(r.last_meaningful);
    s.meaningfulThisWeek = n(r.this_week);
    s.meaningfulLastWeek = n(r.last_week);
    s.lastDecisionAt = d(r.last_decision);
    s.lastSessionAt = d(r.last_session);
    s.lastMilestoneAt = d(r.last_milestone);
  }

  const lastSummary = (await tx.execute(sql`
    select distinct on (business_id) business_id, summary
    from activity_events
    where owner_id = ${ownerId} and business_id is not null and is_meaningful
    order by business_id, created_at desc`)) as unknown as Row[];
  for (const r of lastSummary) get(r.business_id).lastMeaningfulSummary = String(r.summary);

  const ms = (await tx.execute(sql`
    select business_id,
      count(*) filter (where status <> 'cancelled')::int as total,
      count(*) filter (where status = 'achieved')::int as achieved,
      count(*) filter (where status in ('planned','in_progress') and due_date < ${today}::date)::int as overdue
    from milestones
    where owner_id = ${ownerId} and deleted_at is null and business_id is not null
    group by business_id`)) as unknown as Row[];
  for (const r of ms) {
    const s = get(r.business_id);
    s.milestonesTotal = n(r.total);
    s.milestonesAchieved = n(r.achieved);
    s.overdueMilestones = n(r.overdue);
  }

  const nextMs = (await tx.execute(sql`
    select distinct on (business_id) business_id, id, title, due_date, status
    from milestones
    where owner_id = ${ownerId} and deleted_at is null and business_id is not null and status in ('planned','in_progress')
    order by business_id, due_date asc nulls last, sort_order asc`)) as unknown as Row[];
  for (const r of nextMs) {
    get(r.business_id).nextMilestone = { id: String(r.id), title: String(r.title), dueDate: (r.due_date as string) ?? null, status: String(r.status) };
  }

  const top = (await tx.execute(sql`
    select distinct on (business_id) business_id, id, title, due_date, priority, estimate_minutes, status
    from tasks
    where owner_id = ${ownerId} and deleted_at is null and business_id is not null and parent_task_id is null
      and status in ('inbox','backlog','planned','in_progress','in_review')
    order by business_id, (status = 'in_progress') desc, priority asc, due_date asc nulls last, sort_order asc, created_at asc`)) as unknown as Row[];
  for (const r of top) {
    get(r.business_id).topTask = {
      id: String(r.id),
      title: String(r.title),
      dueDate: (r.due_date as string) ?? null,
      priority: String(r.priority),
      estimateMinutes: r.estimate_minutes == null ? null : Number(r.estimate_minutes),
      status: String(r.status),
    };
  }

  const waiting = (await tx.execute(sql`
    select distinct on (business_id) business_id, title
    from tasks
    where owner_id = ${ownerId} and deleted_at is null and business_id is not null and status = 'waiting'
    order by business_id, updated_at asc`)) as unknown as Row[];
  for (const r of waiting) get(r.business_id).firstWaitingTitle = String(r.title);

  const targets = (await tx.execute(sql`
    select business_id, id, title, status, current_value, target_value, unit
    from weekly_targets
    where owner_id = ${ownerId} and business_id is not null and week_start = ${weekStart}::date
    order by business_id, created_at asc`)) as unknown as Row[];
  for (const r of targets) {
    const s = get(r.business_id);
    s.weekTargetsTotal += 1;
    if (r.status === "achieved") s.weekTargetsAchieved += 1;
    if (!s.weekTarget) {
      s.weekTarget = {
        id: String(r.id),
        title: String(r.title),
        status: String(r.status),
        currentValue: r.current_value == null ? null : Number(r.current_value),
        targetValue: r.target_value == null ? null : Number(r.target_value),
        unit: (r.unit as string) ?? null,
      };
    }
  }

  const whys = (await tx.execute(sql`
    select distinct on (business_id) business_id, content
    from business_whys
    where owner_id = ${ownerId} and business_id is not null
    order by business_id, is_primary desc, sort_order asc`)) as unknown as Row[];
  for (const r of whys) get(r.business_id).primaryWhy = String(r.content);

  const time = (await tx.execute(sql`
    select business_id, coalesce(sum(minutes), 0)::int as minutes
    from time_entries
    where owner_id = ${ownerId} and business_id is not null and date between ${weekStart}::date and ${weekEnd}::date
    group by business_id`)) as unknown as Row[];
  for (const r of time) get(r.business_id).minutesThisWeek = n(r.minutes);

  return map;
}
