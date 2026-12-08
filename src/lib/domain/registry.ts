import * as s from "@/db/schema";

/** Tables that support generic undo / entity operations. Keys are stable entity names. */
export const ENTITY_TABLES = {
  task: s.tasks,
  business: s.businesses,
  project: s.projects,
  goal: s.goals,
  milestone: s.milestones,
  weekly_target: s.weeklyTargets,
  decision: s.decisions,
  idea: s.ideas,
  note: s.notes,
  document: s.documents,
  reminder: s.reminders,
  delegation: s.delegations,
  team_member: s.teamMembers,
  transaction: s.financialTransactions,
  kpi: s.kpis,
  kpi_measurement: s.kpiMeasurements,
  sop: s.sops,
  system: s.systems,
  course: s.courses,
  lesson: s.lessons,
  concept: s.learningConcepts,
  implementation: s.implementations,
  portfolio_item: s.portfolioItems,
  opportunity: s.opportunities,
  memory: s.memoryRecords,
  vision_area: s.visionAreas,
  why: s.businessWhys,
  calendar_event: s.calendarEvents,
  time_entry: s.timeEntries,
  learning_session: s.learningSessions,
  inbox_entry: s.inboxEntries,
  deferral: s.focusDeferrals,
  alignment: s.strategicAlignments,
} as const;

export type EntityName = keyof typeof ENTITY_TABLES;

export function hasColumn(entity: EntityName, column: string): boolean {
  const table = ENTITY_TABLES[entity] as unknown as Record<string, unknown>;
  return column in table;
}
