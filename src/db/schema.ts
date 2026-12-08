/**
 * Founder OS — relational schema (Drizzle ORM, PostgreSQL).
 *
 * Conventions (see DATABASE_SCHEMA.md):
 *  - Every user-owned table has `owner_id` → users.id. Row Level Security policies
 *    (drizzle/0001_security.sql) restrict the `founder_app` role to rows where
 *    owner_id = app.current_user_id(). All app queries run under that role.
 *  - Column names are snake_case in SQL (drizzle `casing: "snake_case"`).
 *  - Plain calendar dates (deadlines, plans) are `date` strings (YYYY-MM-DD) to avoid
 *    timezone drift; instants are `timestamptz`.
 *  - Important records are soft-deleted via `deleted_at` (recoverable).
 */
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { customType } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------
export const lifecycleStageEnum = pgEnum("lifecycle_stage", [
  "idea",
  "research",
  "planning",
  "pre_launch",
  "launching",
  "operational",
  "growth",
  "scaling",
  "expansion",
  "paused",
  "parked",
  "archived",
]);
export const healthEnum = pgEnum("execution_health", [
  "on_track",
  "needs_attention",
  "at_risk",
  "blocked",
  "no_recent_update",
]);
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const priorityEnum = pgEnum("priority", ["p0", "p1", "p2", "p3", "someday", "parked"]);
export const taskStatusEnum = pgEnum("task_status", [
  "inbox",
  "backlog",
  "planned",
  "in_progress",
  "waiting",
  "blocked",
  "in_review",
  "completed",
  "cancelled",
]);
export const goalTypeEnum = pgEnum("goal_type", ["vision", "annual", "quarterly", "monthly", "weekly", "daily"]);
export const goalStatusEnum = pgEnum("goal_status", [
  "not_started",
  "in_progress",
  "achieved",
  "missed",
  "paused",
  "cancelled",
]);
export const milestoneStatusEnum = pgEnum("milestone_status", [
  "planned",
  "in_progress",
  "achieved",
  "missed",
  "cancelled",
]);
export const projectStatusEnum = pgEnum("project_status", ["proposed", "active", "on_hold", "completed", "archived"]);
export const implementationStageEnum = pgEnum("implementation_stage", [
  "learned",
  "understood",
  "planned",
  "implementing",
  "implemented",
  "testing",
  "results_measured",
  "optimized",
  "documented",
]);
export const currencyEnum = pgEnum("currency", ["PKR", "USD", "AED", "EUR"]);
export const memoryCertaintyEnum = pgEnum("memory_certainty", [
  "confirmed_fact",
  "preference",
  "historical",
  "ai_suggestion",
  "assumption",
]);
export const aiPermissionModeEnum = pgEnum("ai_permission_mode", ["suggest_only", "smart_assistant", "review_required"]);

// ---------------------------------------------------------------------------
// Column helpers
// ---------------------------------------------------------------------------
const pk = () => uuid().primaryKey().defaultRandom();
const ownerId = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const deletedAt = () => timestamp({ withTimezone: true });
const optBusiness = () => uuid().references(() => businesses.id, { onDelete: "set null" });

// ---------------------------------------------------------------------------
// Identity & auth
// ---------------------------------------------------------------------------
export const users = pgTable("users", {
  id: pk(),
  email: text().notNull().unique(),
  name: text().notNull(),
  passwordHash: text().notNull(),
  timezone: text().notNull().default("Asia/Karachi"),
  /** Secret token for the private calendar (.ics) subscription link; null = link off. */
  calendarFeedToken: text().unique(),
  calendarIncludeConfidential: boolean().notNull().default(false),
  lastLoginAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    userAgent: text(),
    ip: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId)],
);

export const authAttempts = pgTable(
  "auth_attempts",
  {
    id: pk(),
    email: text().notNull(),
    ip: text(),
    success: boolean().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.email, t.createdAt), index().on(t.ip, t.createdAt)],
);

export const userPreferences = pgTable("user_preferences", {
  ownerId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  theme: text().notNull().default("system"),
  aiPermissionMode: aiPermissionModeEnum().notNull().default("smart_assistant"),
  aiProvider: text().notNull().default("anthropic"),
  aiModel: text().notNull().default("claude-opus-5-5"),
  aiEffort: text().notNull().default("medium"),
  aiMonthlyBudgetUsd: real(),
  staleUpdateDays: integer().notNull().default(7),
  /** Inactivity review thresholds (days) per priority. null = no alerts. */
  inactivityThresholds: jsonb()
    .$type<Record<string, number | null>>()
    .notNull()
    .default({ p0: 2, p1: 4, p2: 7, p3: 14, someday: null, parked: null, unset: 7 }),
  dailyCapacityHours: real().notNull().default(6),
  weeklyCapacityHours: real().notNull().default(40),
  weekStartsOn: integer().notNull().default(1),
  baseCurrency: currencyEnum().notNull().default("PKR"),
  quietHoursStart: text().notNull().default("22:00"),
  quietHoursEnd: text().notNull().default("08:00"),
  inAppNotifications: boolean().notNull().default(true),
  emailNotifications: boolean().notNull().default(false),
  pushNotifications: boolean().notNull().default(false),
  dailyDigest: boolean().notNull().default(false),
  weeklyDigest: boolean().notNull().default(false),
  notificationKinds: jsonb().$type<Record<string, boolean>>().notNull().default({}),
  sidebar: jsonb().$type<{ collapsed?: string[]; hidden?: string[] }>().notNull().default({}),
  checkNewCommitments: boolean().notNull().default(true),
  onboardingCompletedAt: timestamp({ withTimezone: true }),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// Founder memory & strategy
// ---------------------------------------------------------------------------
export const founderProfiles = pgTable("founder_profiles", {
  ownerId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  fullName: text(),
  headline: text(),
  location: text(),
  background: text(),
  skills: text().array().notNull().default(sql`'{}'::text[]`),
  workingPreferences: text(),
  principles: text(),
  recurringChallenges: text(),
  longTermVision: text(),
  achievements: text(),
  updatedAt: updatedAt(),
});

export const memoryRecords = pgTable(
  "memory_records",
  {
    id: pk(),
    ownerId: ownerId(),
    category: text().notNull(),
    title: text().notNull(),
    content: text().notNull(),
    certainty: memoryCertaintyEnum().notNull().default("confirmed_fact"),
    businessId: optBusiness(),
    source: text().notNull().default("user"),
    tags: text().array().notNull().default(sql`'{}'::text[]`),
    pinned: boolean().notNull().default(false),
    lastUsedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.ownerId, t.category)],
);

export const visionAreas = pgTable("vision_areas", {
  id: pk(),
  ownerId: ownerId(),
  title: text().notNull(),
  description: text(),
  horizon: text().notNull().default("lifetime"),
  status: text().notNull().default("active"),
  sortOrder: integer().notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const businessTemplates = pgTable("business_templates", {
  id: pk(),
  ownerId: ownerId(),
  key: text().notNull(),
  name: text().notNull(),
  description: text(),
  config: jsonb().notNull().default({}),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------------------
// Businesses
// ---------------------------------------------------------------------------
export const businesses = pgTable(
  "businesses",
  {
    id: pk(),
    ownerId: ownerId(),
    slug: text().notNull(),
    name: text().notNull(),
    shortName: text(),
    aliases: text().array().notNull().default(sql`'{}'::text[]`),
    type: text().notNull().default("custom"),
    relationship: text().notNull().default("owned"), // owned | consultancy | client | future
    role: text(),
    businessModel: text(),
    website: text(),
    description: text(),
    mission: text(),
    tagline: text(),
    targetMarkets: text().array().notNull().default(sql`'{}'::text[]`),
    futureMarkets: text().array().notNull().default(sql`'{}'::text[]`),
    strategicObjective: text(),
    accentColor: text().notNull().default("#6366f1"),
    /** Second brand colour used for gradients. */
    secondaryColor: text(),
    /** Square logo mark and wide wordmark, stored privately in media_assets. */
    logoAssetId: uuid(),
    wordmarkAssetId: uuid(),
    /** Products or services offered (free text list). */
    offerings: text().array().notNull().default(sql`'{}'::text[]`),
    lifecycleStage: lifecycleStageEnum().notNull().default("planning"),
    health: healthEnum().notNull().default("no_recent_update"),
    /** null = "Not set" until the founder confirms it (never assigned arbitrarily). */
    priority: priorityEnum(),
    priorityConfirmed: boolean().notNull().default(false),
    isConfidential: boolean().notNull().default(false),
    activityThresholdDays: integer(),
    pausedUntil: date(),
    pauseReason: text(),
    hiddenModules: text().array().notNull().default(sql`'{}'::text[]`),
    sortOrder: integer().notNull().default(0),
    // Current status report (latest snapshot; history in business_status_updates)
    whereNow: text(),
    recentlyCompleted: text(),
    workingOn: text(),
    notWorking: text(),
    blockers: text(),
    nextStep: text(),
    weekOutcome: text(),
    needsDecision: text(),
    needsOthers: text(),
    notNow: text(),
    statusUpdatedAt: timestamp({ withTimezone: true }),
    nextReviewDate: date(),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.slug), index().on(t.ownerId, t.sortOrder)],
);

export const businessStatusUpdates = pgTable(
  "business_status_updates",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: uuid()
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    lifecycleStage: lifecycleStageEnum(),
    health: healthEnum(),
    priority: priorityEnum(),
    whereNow: text(),
    recentlyCompleted: text(),
    workingOn: text(),
    notWorking: text(),
    blockers: text(),
    nextStep: text(),
    weekOutcome: text(),
    needsDecision: text(),
    needsOthers: text(),
    notNow: text(),
    nextReviewDate: date(),
    note: text(),
    source: text().notNull().default("user"),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.businessId, t.createdAt)],
);

/** Strategic WHY reasons — many per business / project / goal. */
export const businessWhys = pgTable(
  "business_whys",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: uuid().references(() => businesses.id, { onDelete: "cascade" }),
    projectId: uuid().references((): AnyPgColumn => projects.id, { onDelete: "cascade" }),
    goalId: uuid().references((): AnyPgColumn => goals.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    content: text().notNull(),
    isPrimary: boolean().notNull().default(false),
    sortOrder: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.businessId), index().on(t.projectId), index().on(t.goalId)],
);

export const strategicAlignments = pgTable(
  "strategic_alignments",
  {
    id: pk(),
    ownerId: ownerId(),
    visionAreaId: uuid()
      .notNull()
      .references(() => visionAreas.id, { onDelete: "cascade" }),
    businessId: uuid().references(() => businesses.id, { onDelete: "cascade" }),
    goalId: uuid().references((): AnyPgColumn => goals.id, { onDelete: "cascade" }),
    projectId: uuid().references((): AnyPgColumn => projects.id, { onDelete: "cascade" }),
    strength: integer().notNull().default(2),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.visionAreaId),
    check(
      "alignment_single_target",
      sql`(case when ${t.businessId} is null then 0 else 1 end + case when ${t.goalId} is null then 0 else 1 end + case when ${t.projectId} is null then 0 else 1 end) = 1`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Execution hierarchy
// ---------------------------------------------------------------------------
export const projects = pgTable(
  "projects",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    parentProjectId: uuid().references((): AnyPgColumn => projects.id, { onDelete: "set null" }),
    name: text().notNull(),
    description: text(),
    status: projectStatusEnum().notNull().default("active"),
    priority: priorityEnum().notNull().default("p2"),
    startDate: date(),
    targetDate: date(),
    sortOrder: integer().notNull().default(0),
    isSuggested: boolean().notNull().default(false),
    completedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.businessId), index().on(t.ownerId, t.status)],
);

export const goals = pgTable(
  "goals",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    parentGoalId: uuid().references((): AnyPgColumn => goals.id, { onDelete: "set null" }),
    type: goalTypeEnum().notNull().default("quarterly"),
    title: text().notNull(),
    description: text(),
    whyItMatters: text(),
    startDate: date(),
    targetDate: date(),
    ownerName: text(),
    priority: priorityEnum().notNull().default("p2"),
    measureType: text().notNull().default("qualitative"), // numeric | qualitative
    currentValue: doublePrecision(),
    targetValue: doublePrecision(),
    unit: text(),
    manualProgress: integer().notNull().default(0),
    status: goalStatusEnum().notNull().default("not_started"),
    notes: text(),
    isSuggested: boolean().notNull().default(false),
    achievedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.businessId), index().on(t.ownerId, t.type)],
);

export const milestones = pgTable(
  "milestones",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    goalId: uuid().references(() => goals.id, { onDelete: "set null" }),
    projectId: uuid().references(() => projects.id, { onDelete: "set null" }),
    title: text().notNull(),
    description: text(),
    acceptanceCriteria: text(),
    dueDate: date(),
    status: milestoneStatusEnum().notNull().default("planned"),
    progress: integer().notNull().default(0),
    evidence: text(),
    isSuggested: boolean().notNull().default(false),
    sortOrder: integer().notNull().default(0),
    achievedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.businessId), index().on(t.ownerId, t.dueDate)],
);

export const teamMembers = pgTable("team_members", {
  id: pk(),
  ownerId: ownerId(),
  name: text().notNull(),
  email: text(),
  phone: text(),
  roleTitle: text(),
  kind: text().notNull().default("collaborator"), // employee | contractor | freelancer | collaborator | client_contact
  notes: text(),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

export const businessMembers = pgTable(
  "business_members",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: uuid()
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    teamMemberId: uuid()
      .notNull()
      .references(() => teamMembers.id, { onDelete: "cascade" }),
    role: text(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.businessId, t.teamMemberId)],
);

export type ChecklistItem = { id: string; text: string; done: boolean };
export type Recurrence = { freq: "daily" | "weekly" | "monthly"; interval: number; weekdays?: number[] };

export const tasks = pgTable(
  "tasks",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    projectId: uuid().references(() => projects.id, { onDelete: "set null" }),
    goalId: uuid().references(() => goals.id, { onDelete: "set null" }),
    milestoneId: uuid().references(() => milestones.id, { onDelete: "set null" }),
    parentTaskId: uuid().references((): AnyPgColumn => tasks.id, { onDelete: "cascade" }),
    implementationId: uuid().references((): AnyPgColumn => implementations.id, { onDelete: "set null" }),
    sopId: uuid().references((): AnyPgColumn => sops.id, { onDelete: "set null" }),
    title: text().notNull(),
    description: text(),
    priority: priorityEnum().notNull().default("p2"),
    status: taskStatusEnum().notNull().default("backlog"),
    startDate: date(),
    dueDate: date(),
    dueTime: text(),
    plannedFor: date(),
    estimateMinutes: integer(),
    actualMinutes: integer().notNull().default(0),
    assigneeId: uuid().references(() => teamMembers.id, { onDelete: "set null" }),
    waitingOn: text(),
    checklist: jsonb().$type<ChecklistItem[]>().notNull().default([]),
    tags: text().array().notNull().default(sql`'{}'::text[]`),
    notes: text(),
    expectedOutcome: text(),
    workType: text(), // growth | maintenance | revenue | admin | learning | client
    isFocusOutcome: boolean().notNull().default(false),
    source: text().notNull().default("manual"),
    recurrence: jsonb().$type<Recurrence | null>(),
    recurrenceParentId: uuid(),
    postponeCount: integer().notNull().default(0),
    sortOrder: doublePrecision().notNull().default(0),
    completedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index().on(t.ownerId, t.status),
    index().on(t.ownerId, t.dueDate),
    index().on(t.ownerId, t.plannedFor),
    index().on(t.businessId),
    index().on(t.projectId),
    index().on(t.parentTaskId),
  ],
);

export const taskDependencies = pgTable(
  "task_dependencies",
  {
    id: pk(),
    ownerId: ownerId(),
    taskId: uuid()
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    dependsOnTaskId: uuid()
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.taskId, t.dependsOnTaskId)],
);

export const taskComments = pgTable(
  "task_comments",
  {
    id: pk(),
    ownerId: ownerId(),
    taskId: uuid()
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    body: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.taskId)],
);

export const taskAttachments = pgTable(
  "task_attachments",
  {
    id: pk(),
    ownerId: ownerId(),
    taskId: uuid()
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    name: text().notNull(),
    url: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.taskId)],
);

export const delegations = pgTable(
  "delegations",
  {
    id: pk(),
    ownerId: ownerId(),
    taskId: uuid()
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    teamMemberId: uuid()
      .notNull()
      .references(() => teamMembers.id, { onDelete: "cascade" }),
    businessId: optBusiness(),
    assignedOn: date().notNull(),
    deadline: date(),
    instructions: text(),
    expectedDeliverable: text(),
    status: text().notNull().default("active"), // active | delivered | accepted | returned | cancelled
    feedback: text(),
    followUpDate: date(),
    completedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.ownerId, t.status), index().on(t.taskId)],
);

// ---------------------------------------------------------------------------
// Finance
// ---------------------------------------------------------------------------
export const financialCategories = pgTable(
  "financial_categories",
  {
    id: pk(),
    ownerId: ownerId(),
    name: text().notNull(),
    kind: text().notNull(), // income | expense
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.kind, t.name)],
);

export const financialTransactions = pgTable(
  "financial_transactions",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    date: date().notNull(),
    kind: text().notNull(), // income | expense
    categoryId: uuid().references(() => financialCategories.id, { onDelete: "set null" }),
    description: text().notNull(),
    counterparty: text(),
    amount: numeric({ precision: 16, scale: 2 }).notNull(),
    currency: currencyEnum().notNull(),
    /** User-entered rate converting `currency` → base currency. Never invented. */
    exchangeRate: numeric({ precision: 18, scale: 8 }),
    baseCurrency: currencyEnum(),
    status: text().notNull().default("paid"), // paid | pending
    dueDate: date(),
    isRecurring: boolean().notNull().default(false),
    recurrenceInterval: text(),
    paymentMethod: text(),
    reference: text(),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.ownerId, t.date), index().on(t.businessId, t.date)],
);

// ---------------------------------------------------------------------------
// KPIs, SOPs, systems
// ---------------------------------------------------------------------------
export const kpis = pgTable(
  "kpis",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: uuid()
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text(),
    unit: text(),
    direction: text().notNull().default("increase"),
    targetValue: doublePrecision(),
    frequency: text().notNull().default("weekly"),
    source: text().notNull().default("manual"),
    isSuggested: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.businessId)],
);

export const kpiMeasurements = pgTable(
  "kpi_measurements",
  {
    id: pk(),
    ownerId: ownerId(),
    kpiId: uuid()
      .notNull()
      .references(() => kpis.id, { onDelete: "cascade" }),
    date: date().notNull(),
    value: doublePrecision().notNull(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.kpiId, t.date)],
);

export const sops = pgTable("sops", {
  id: pk(),
  ownerId: ownerId(),
  businessId: optBusiness(),
  title: text().notNull(),
  department: text(),
  purpose: text(),
  trigger: text(),
  steps: text(),
  responsible: text(),
  tools: text(),
  qualityChecklist: text(),
  frequency: text(),
  status: text().notNull().default("draft"),
  version: integer().notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

export const sopVersions = pgTable(
  "sop_versions",
  {
    id: pk(),
    ownerId: ownerId(),
    sopId: uuid()
      .notNull()
      .references(() => sops.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    snapshot: jsonb().notNull(),
    changeNote: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.sopId)],
);

export const systems = pgTable("systems", {
  id: pk(),
  ownerId: ownerId(),
  businessId: optBusiness(),
  name: text().notNull(),
  description: text(),
  status: text().notNull().default("needed"), // needed | in_development | implemented | needs_improvement
  sopId: uuid().references(() => sops.id, { onDelete: "set null" }),
  ownerName: text(),
  notes: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

// ---------------------------------------------------------------------------
// Learning (Mission 90)
// ---------------------------------------------------------------------------
export const learningPrograms = pgTable("learning_programs", {
  id: pk(),
  ownerId: ownerId(),
  name: text().notNull(),
  description: text(),
  startDate: date(),
  endDate: date(),
  targetHours: real(),
  dailyTargetMinHours: real(),
  dailyTargetMaxHours: real(),
  status: text().notNull().default("active"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const courses = pgTable("courses", {
  id: pk(),
  ownerId: ownerId(),
  programId: uuid().references(() => learningPrograms.id, { onDelete: "set null" }),
  title: text().notNull(),
  instructor: text(),
  provider: text(),
  url: text(),
  status: text().notNull().default("in_progress"),
  notes: text(),
  sortOrder: integer().notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

export const courseModules = pgTable(
  "course_modules",
  {
    id: pk(),
    ownerId: ownerId(),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: text().notNull(),
    sortOrder: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.courseId)],
);

export const lessons = pgTable(
  "lessons",
  {
    id: pk(),
    ownerId: ownerId(),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    moduleId: uuid().references(() => courseModules.id, { onDelete: "set null" }),
    title: text().notNull(),
    status: text().notNull().default("not_started"), // not_started | in_progress | completed | needs_revision
    durationMinutes: integer(),
    notes: text(),
    sortOrder: integer().notNull().default(0),
    completedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.courseId)],
);

export const learningSessions = pgTable(
  "learning_sessions",
  {
    id: pk(),
    ownerId: ownerId(),
    courseId: uuid().references(() => courses.id, { onDelete: "set null" }),
    lessonId: uuid().references(() => lessons.id, { onDelete: "set null" }),
    date: date().notNull(),
    minutes: integer().notNull(),
    kind: text().notNull().default("study"), // study | revision | test | practice
    notes: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerId, t.date)],
);

export const learningConcepts = pgTable(
  "learning_concepts",
  {
    id: pk(),
    ownerId: ownerId(),
    courseId: uuid().references(() => courses.id, { onDelete: "set null" }),
    lessonId: uuid().references(() => lessons.id, { onDelete: "set null" }),
    title: text().notNull(),
    kind: text().notNull().default("concept"), // concept | term
    summary: text(),
    notes: text(),
    tags: text().array().notNull().default(sql`'{}'::text[]`),
    understanding: integer().notNull().default(2),
    nextRevisionDate: date(),
    lastRevisedAt: timestamp({ withTimezone: true }),
    revisionCount: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.ownerId, t.nextRevisionDate)],
);

/** Learning applicability + practical implementation per (concept, business). */
export const implementations = pgTable(
  "implementations",
  {
    id: pk(),
    ownerId: ownerId(),
    conceptId: uuid()
      .notNull()
      .references(() => learningConcepts.id, { onDelete: "cascade" }),
    businessId: uuid()
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    relevance: text().notNull().default("accepted"), // suggested | accepted | dismissed
    stage: implementationStageEnum().notNull().default("learned"),
    plan: text(),
    prerequisites: text(),
    successCriteria: text(),
    expectedResult: text(),
    actualResult: text(),
    lessonsLearned: text(),
    evidence: text(),
    caseStudyPotential: boolean().notNull().default(false),
    implementedOn: date(),
    followUpDate: date(),
    projectId: uuid().references(() => projects.id, { onDelete: "set null" }),
    source: text().notNull().default("user"),
    rationale: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [uniqueIndex().on(t.conceptId, t.businessId), index().on(t.businessId)],
);

export const portfolioItems = pgTable("portfolio_items", {
  id: pk(),
  ownerId: ownerId(),
  businessId: optBusiness(),
  implementationId: uuid().references(() => implementations.id, { onDelete: "set null" }),
  title: text().notNull(),
  summary: text(),
  results: text(),
  evidenceUrl: text(),
  status: text().notNull().default("idea"),
  confidential: boolean().notNull().default(true),
  permissionObtained: boolean().notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

// ---------------------------------------------------------------------------
// Knowledge: notes, documents, decisions, ideas, inbox
// ---------------------------------------------------------------------------
export const notes = pgTable(
  "notes",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    title: text().notNull(),
    body: text(),
    kind: text().notNull().default("note"), // note | journal | meeting
    entryDate: date(),
    pinned: boolean().notNull().default(false),
    tags: text().array().notNull().default(sql`'{}'::text[]`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.ownerId, t.kind)],
);

export const documents = pgTable("documents", {
  id: pk(),
  ownerId: ownerId(),
  businessId: optBusiness(),
  title: text().notNull(),
  url: text(),
  kind: text().notNull().default("link"),
  description: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

export const decisions = pgTable("decisions", {
  id: pk(),
  ownerId: ownerId(),
  businessId: optBusiness(),
  title: text().notNull(),
  context: text(),
  decision: text(),
  rationale: text(),
  alternatives: text(),
  decidedOn: date(),
  reviewDate: date(),
  outcome: text(),
  status: text().notNull().default("decided"),
  source: text().notNull().default("user"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

export const ideas = pgTable("ideas", {
  id: pk(),
  ownerId: ownerId(),
  businessId: optBusiness(),
  title: text().notNull(),
  description: text(),
  kind: text().notNull().default("idea"), // idea | venture | product | content
  status: text().notNull().default("new"), // new | exploring | not_now | parked | converted | discarded
  revisitOn: date(),
  evaluation: jsonb().$type<Record<string, string>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

export const inboxEntries = pgTable(
  "inbox_entries",
  {
    id: pk(),
    ownerId: ownerId(),
    content: text().notNull(),
    source: text().notNull().default("quick"),
    status: text().notNull().default("unprocessed"), // unprocessed | processed | discarded
    processedType: text(),
    processedId: uuid(),
    processedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerId, t.status)],
);

/** "Not This Week" and "Not Now" parking. */
export const focusDeferrals = pgTable(
  "focus_deferrals",
  {
    id: pk(),
    ownerId: ownerId(),
    scope: text().notNull(), // week | not_now
    weekStart: date(),
    title: text().notNull(),
    reason: text(),
    taskId: uuid().references(() => tasks.id, { onDelete: "cascade" }),
    projectId: uuid().references(() => projects.id, { onDelete: "cascade" }),
    businessId: optBusiness(),
    ideaId: uuid().references(() => ideas.id, { onDelete: "cascade" }),
    revisitOn: date(),
    status: text().notNull().default("parked"), // parked | released
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.ownerId, t.scope, t.status)],
);

// ---------------------------------------------------------------------------
// Planning, time & reviews
// ---------------------------------------------------------------------------
export const weeklyPlans = pgTable(
  "weekly_plans",
  {
    id: pk(),
    ownerId: ownerId(),
    weekStart: date().notNull(),
    topOutcomes: jsonb().$type<string[]>().notNull().default([]),
    focusBusinessIds: uuid().array().notNull().default(sql`'{}'::uuid[]`),
    availableHours: real(),
    learningHours: real(),
    notes: text(),
    status: text().notNull().default("draft"), // draft | approved
    approvedAt: timestamp({ withTimezone: true }),
    aiRationale: jsonb(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.weekStart)],
);

export const weeklyTargets = pgTable(
  "weekly_targets",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    weekStart: date().notNull(),
    title: text().notNull(),
    kind: text().notNull().default("growth"), // growth | maintenance
    targetValue: doublePrecision(),
    currentValue: doublePrecision(),
    unit: text(),
    status: text().notNull().default("planned"), // planned | in_progress | achieved | missed | carried_over
    estimatedHours: real(),
    notes: text(),
    carriedFromId: uuid(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.ownerId, t.weekStart), index().on(t.businessId)],
);

export const dailyPlans = pgTable(
  "daily_plans",
  {
    id: pk(),
    ownerId: ownerId(),
    date: date().notNull(),
    topOutcomes: jsonb().$type<string[]>().notNull().default([]),
    availableHours: real(),
    notes: text(),
    eveningAccomplished: text(),
    eveningUnfinished: text(),
    eveningBlockers: text(),
    eveningTomorrow: text(),
    reviewedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.date)],
);

export const timeEntries = pgTable(
  "time_entries",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    taskId: uuid().references(() => tasks.id, { onDelete: "set null" }),
    date: date().notNull(),
    startedAt: timestamp({ withTimezone: true }),
    endedAt: timestamp({ withTimezone: true }),
    minutes: integer().notNull(),
    description: text(),
    kind: text().notNull().default("execution"), // execution | deep_work | meeting | admin | learning
    workType: text(), // growth | maintenance | revenue | admin
    isMeaningful: boolean().notNull().default(true),
    source: text().notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerId, t.date), index().on(t.businessId, t.date)],
);

export const calendarEvents = pgTable(
  "calendar_events",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    title: text().notNull(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }),
    allDay: boolean().notNull().default(false),
    kind: text().notNull().default("meeting"),
    location: text(),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.ownerId, t.startsAt)],
);

export const weeklyReviews = pgTable(
  "weekly_reviews",
  {
    id: pk(),
    ownerId: ownerId(),
    weekStart: date().notNull(),
    answers: jsonb().$type<Record<string, string>>().notNull().default({}),
    businessNotes: jsonb().$type<Record<string, string>>().notNull().default({}),
    summary: text(),
    metrics: jsonb(),
    completedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.weekStart)],
);

export const monthlyReviews = pgTable(
  "monthly_reviews",
  {
    id: pk(),
    ownerId: ownerId(),
    month: date().notNull(),
    answers: jsonb().$type<Record<string, string>>().notNull().default({}),
    businessNotes: jsonb().$type<Record<string, string>>().notNull().default({}),
    summary: text(),
    metrics: jsonb(),
    completedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.month)],
);

export const dailyCheckins = pgTable(
  "daily_checkins",
  {
    id: pk(),
    ownerId: ownerId(),
    date: date().notNull(),
    rawText: text().notNull(),
    interpretation: jsonb(),
    summary: text(),
    status: text().notNull().default("interpreted"), // interpreted | applied | discarded
    appliedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.ownerId, t.date)],
);

// ---------------------------------------------------------------------------
// Intelligence
// ---------------------------------------------------------------------------
/** Every important change. `is_meaningful` marks real execution progress. */
export const activityEvents = pgTable(
  "activity_events",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: optBusiness(),
    entityType: text().notNull(),
    entityId: uuid(),
    action: text().notNull(),
    summary: text().notNull(),
    isMeaningful: boolean().notNull().default(false),
    actor: text().notNull().default("user"), // user | ai | system
    metadata: jsonb(),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.ownerId, t.createdAt),
    index().on(t.businessId, t.isMeaningful, t.createdAt),
    index().on(t.entityType, t.entityId),
  ],
);

export const intelligenceAlerts = pgTable(
  "intelligence_alerts",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: uuid().references(() => businesses.id, { onDelete: "cascade" }),
    kind: text().notNull(), // inactivity | stale_status | overdue_cluster | milestone_risk | learning_gap | capacity | blocker_check
    dedupeKey: text().notNull(),
    severity: text().notNull().default("attention"), // info | attention | critical
    title: text().notNull(),
    body: text().notNull(),
    context: jsonb(),
    status: text().notNull().default("open"), // open | snoozed | resolved | dismissed
    snoozedUntil: timestamp({ withTimezone: true }),
    resolvedAt: timestamp({ withTimezone: true }),
    lastEvaluatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.dedupeKey), index().on(t.ownerId, t.status)],
);

export const opportunities = pgTable("opportunities", {
  id: pk(),
  ownerId: ownerId(),
  title: text().notNull(),
  description: text(),
  relevance: text(),
  businessIds: uuid().array().notNull().default(sql`'{}'::uuid[]`),
  benefits: text(),
  effort: text().notNull().default("medium"),
  prerequisites: text(),
  risks: text(),
  nextAction: text(),
  status: text().notNull().default("new"), // new | evaluating | accepted | converted | not_now | dismissed
  source: text().notNull().default("user"),
  confidentialityNote: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

// ---------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------
export const aiConversations = pgTable(
  "ai_conversations",
  {
    id: pk(),
    ownerId: ownerId(),
    businessId: uuid().references(() => businesses.id, { onDelete: "set null" }),
    title: text().notNull().default("New conversation"),
    provider: text().notNull(),
    model: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index().on(t.ownerId, t.updatedAt)],
);

export const aiMessages = pgTable(
  "ai_messages",
  {
    id: pk(),
    ownerId: ownerId(),
    conversationId: uuid()
      .notNull()
      .references(() => aiConversations.id, { onDelete: "cascade" }),
    role: text().notNull(), // user | assistant
    /** Display text. */
    content: text().notNull(),
    /** Provider-native message objects for verbatim replay (append-only history). */
    raw: jsonb(),
    inputTokens: integer(),
    outputTokens: integer(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.conversationId, t.createdAt)],
);

export const reversibleActions = pgTable(
  "reversible_actions",
  {
    id: pk(),
    ownerId: ownerId(),
    source: text().notNull().default("user"), // user | ai | system
    label: text().notNull(),
    operations: jsonb().notNull(), // [{ entity, id, op, before, after }]
    undoneAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerId, t.createdAt)],
);

export const aiToolExecutions = pgTable(
  "ai_tool_executions",
  {
    id: pk(),
    ownerId: ownerId(),
    conversationId: uuid().references(() => aiConversations.id, { onDelete: "set null" }),
    messageId: uuid().references(() => aiMessages.id, { onDelete: "set null" }),
    batchId: uuid(),
    instruction: text(),
    interpretedIntent: text(),
    toolName: text().notNull(),
    input: jsonb().notNull(),
    riskLevel: text().notNull(), // read | low | high
    status: text().notNull(), // proposed | executed | failed | rejected | undone
    previousValues: jsonb(),
    newValues: jsonb(),
    result: jsonb(),
    error: text(),
    undoAvailable: boolean().notNull().default(false),
    reversibleActionId: uuid().references(() => reversibleActions.id, { onDelete: "set null" }),
    executedAt: timestamp({ withTimezone: true }),
    decidedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerId, t.createdAt), index().on(t.conversationId)],
);

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: pk(),
    ownerId: ownerId(),
    provider: text().notNull(),
    model: text().notNull(),
    feature: text().notNull(),
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    cacheReadTokens: integer().notNull().default(0),
    cacheWriteTokens: integer().notNull().default(0),
    costUsd: doublePrecision().notNull().default(0),
    success: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Scheduling & notifications
// ---------------------------------------------------------------------------
export const scheduledJobs = pgTable(
  "scheduled_jobs",
  {
    id: pk(),
    ownerId: ownerId(),
    kind: text().notNull(), // morning_briefing | evening_checkin | weekly_planning | weekly_review | monthly_review | daily_digest | weekly_digest | intelligence_scan
    enabled: boolean().notNull().default(true),
    timeOfDay: text().notNull().default("08:00"),
    daysOfWeek: integer().array().notNull().default(sql`'{0,1,2,3,4,5,6}'::int[]`),
    dayOfMonth: integer(),
    timezone: text().notNull().default("Asia/Karachi"),
    lastRunAt: timestamp({ withTimezone: true }),
    nextRunAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.kind), index().on(t.nextRunAt)],
);

export const reminders = pgTable(
  "reminders",
  {
    id: pk(),
    ownerId: ownerId(),
    title: text().notNull(),
    notes: text(),
    remindAt: timestamp({ withTimezone: true }).notNull(),
    taskId: uuid().references(() => tasks.id, { onDelete: "cascade" }),
    businessId: optBusiness(),
    goalId: uuid().references(() => goals.id, { onDelete: "cascade" }),
    status: text().notNull().default("pending"), // pending | sent | dismissed | cancelled
    sentAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.status, t.remindAt)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: pk(),
    ownerId: ownerId(),
    kind: text().notNull(),
    title: text().notNull(),
    body: text(),
    link: text(),
    businessId: uuid().references(() => businesses.id, { onDelete: "cascade" }),
    taskId: uuid().references(() => tasks.id, { onDelete: "cascade" }),
    alertId: uuid().references(() => intelligenceAlerts.id, { onDelete: "cascade" }),
    dedupeKey: text().notNull(),
    priority: text().notNull().default("normal"),
    readAt: timestamp({ withTimezone: true }),
    snoozedUntil: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.dedupeKey), index().on(t.ownerId, t.readAt, t.createdAt)],
);

export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: pk(),
    ownerId: ownerId(),
    notificationId: uuid().references(() => notifications.id, { onDelete: "cascade" }),
    channel: text().notNull(), // in_app | email | push | digest
    status: text().notNull(), // sent | failed | skipped
    detail: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerId, t.createdAt)],
);

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: pk(),
  ownerId: ownerId(),
  endpoint: text().notNull().unique(),
  p256dh: text().notNull(),
  auth: text().notNull(),
  userAgent: text(),
  createdAt: createdAt(),
});

export const integrations = pgTable(
  "integrations",
  {
    id: pk(),
    ownerId: ownerId(),
    provider: text().notNull(),
    status: text().notNull().default("not_connected"),
    settings: jsonb().notNull().default({}),
    lastSyncAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex().on(t.ownerId, t.provider)],
);

/** System-level log of cron runs (not user-owned; no app-role access). */
export const cronRuns = pgTable("cron_runs", {
  id: pk(),
  kind: text().notNull(),
  startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp({ withTimezone: true }),
  status: text().notNull().default("running"),
  details: jsonb(),
});

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type User = typeof users.$inferSelect;
export type Business = typeof businesses.$inferSelect;
export type NewBusiness = typeof businesses.$inferInsert;
export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type Goal = typeof goals.$inferSelect;
export type Milestone = typeof milestones.$inferSelect;
export type Preferences = typeof userPreferences.$inferSelect;
export type IntelligenceAlert = typeof intelligenceAlerts.$inferSelect;
export type Lifecycle = (typeof lifecycleStageEnum.enumValues)[number];
export type Health = (typeof healthEnum.enumValues)[number];
export type Priority = (typeof priorityEnum.enumValues)[number];
export type TaskStatus = (typeof taskStatusEnum.enumValues)[number];
export type GoalType = (typeof goalTypeEnum.enumValues)[number];
export type GoalStatus = (typeof goalStatusEnum.enumValues)[number];
export type MilestoneStatus = (typeof milestoneStatusEnum.enumValues)[number];
export type ImplementationStage = (typeof implementationStageEnum.enumValues)[number];
export type Currency = (typeof currencyEnum.enumValues)[number];
export type AiPermissionMode = (typeof aiPermissionModeEnum.enumValues)[number];

/** Private binary assets (business logos, avatars). Served only through an authenticated route. */
export const mediaAssets = pgTable(
  "media_assets",
  {
    id: pk(),
    ownerId: ownerId(),
    kind: text().notNull().default("logo"),
    fileName: text(),
    mimeType: text().notNull(),
    byteSize: integer().notNull(),
    sha256: text().notNull(),
    data: bytea().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerId, t.kind)],
);

export type MediaAsset = typeof mediaAssets.$inferSelect;
