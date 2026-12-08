import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { AlertTriangle, ArrowUpRight, Globe, Lock, Pencil } from "lucide-react";
import { businessStatusUpdates, businessWhys, implementations, kpiMeasurements, kpis, learningConcepts, milestones, projects, goals } from "@/db/schema";
import { AddTaskButton } from "@/components/biz/add-task-button";
import { HealthBadge, LifecycleBadge, PriorityBadge } from "@/components/biz/badges";
import { BusinessSettings } from "@/components/biz/business-settings";
import { BusinessLogo, bizStyle } from "@/components/biz/logo";
import { LogoUploader } from "@/components/biz/logo-uploader";
import { StatusDialog } from "@/components/biz/status-dialog";
import { WhyEditor } from "@/components/biz/why-editor";
import { EntitySection } from "@/components/entities/entity-page";
import { KpiPanel } from "@/components/kpi/kpi-panel";
import { TargetList } from "@/components/planning/target-list";
import { TaskBoard } from "@/components/tasks/task-board";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, NotSet, SectionTitle } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { recentActivity } from "@/lib/domain/activity";
import { getBusinessBySlug } from "@/lib/domain/businesses";
import { listNavBusinesses } from "@/lib/domain/nav";
import { listWeekTargets, startOfWeek } from "@/lib/domain/planning";
import { loadPortfolio } from "@/lib/domain/portfolio";
import { listTasks, type TaskView } from "@/lib/domain/tasks";
import { formatDate, formatInstant, timeAgo, todayISO } from "@/lib/dates";
import { BUSINESS_MODULES } from "@/lib/constants";
import { cn } from "@/lib/utils";

type Params = { slug: string; tab?: string[] };

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const b = await userTx((tx, user) => getBusinessBySlug(tx, user.id, slug));
  return { title: b?.name ?? "Business" };
}

const STATUS_FIELDS: [string, string][] = [
  ["whereNow", "Where it stands"],
  ["recentlyCompleted", "Recently completed"],
  ["workingOn", "Working on"],
  ["notWorking", "Not working"],
  ["blockers", "Blockers"],
  ["nextStep", "Next step"],
  ["weekOutcome", "This week's outcome"],
  ["needsDecision", "Needs a decision"],
  ["needsOthers", "Waiting on others"],
  ["notNow", "Deliberately not now"],
];

export default async function BusinessPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug, tab: tabParts } = await params;
  const sp = await searchParams;
  const tab = tabParts?.[0] ?? "status";
  const valid = tab === "settings" || BUSINESS_MODULES.some(([k]) => k === tab);
  if (!valid) notFound();

  const data = await userTx(async (tx, user) => {
    const b = await getBusinessBySlug(tx, user.id, slug);
    if (!b) return null;
    const now = new Date();
    const today = todayISO(user.timezone, now);
    const portfolio = await loadPortfolio(tx, user.id, user.timezone, now);
    const entry = portfolio.find((p) => p.business.id === b.id) ?? null;
    const whys = await tx
      .select()
      .from(businessWhys)
      .where(and(eq(businessWhys.ownerId, user.id), eq(businessWhys.businessId, b.id)))
      .orderBy(desc(businessWhys.isPrimary), businessWhys.createdAt);
    return { b, today, tz: user.timezone, entry, whys, now };
  });
  if (!data) notFound();
  const { b, today, tz, entry, whys } = data;
  const hidden = new Set(b.hiddenModules);
  const tabs = [...BUSINESS_MODULES.filter(([k]) => !hidden.has(k) || k === tab), ["settings", "Settings"] as const];
  const primaryWhy = whys.find((w) => w.isPrimary) ?? whys.find((w) => w.kind === "why_started") ?? null;
  const paused = b.pausedUntil && b.pausedUntil >= today;

  return (
    <div className="animate-in space-y-5" style={bizStyle(b)}>
      <header className="glass sheen relative overflow-hidden rounded-3xl">
        <div className="bg-biz absolute inset-0 opacity-[0.16] dark:opacity-25" />
        <div className="absolute -top-24 -right-16 h-64 w-64 rounded-full bg-biz opacity-25 blur-3xl" />
        <div className="relative flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <BusinessLogo business={b} size="xl" glow />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{b.name}</h1>
              {b.isConfidential ? (
                <Badge tone="slate">
                  <Lock className="h-3 w-3" /> Confidential
                </Badge>
              ) : null}
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{b.tagline ?? b.role ?? b.description?.slice(0, 140) ?? b.type.replace(/_/g, " ")}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <HealthBadge health={entry?.assessment.health ?? b.health} />
              <PriorityBadge priority={b.priority} confirmed={b.priorityConfirmed} />
              <LifecycleBadge stage={b.lifecycleStage} />
              {paused ? <Badge tone="slate">Paused until {formatDate(b.pausedUntil)}</Badge> : null}
              {b.website ? (
                <a href={b.website.startsWith("http") ? b.website : `https://${b.website}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                  <Globe className="h-3 w-3" /> {b.website.replace(/^https?:\/\//, "")}
                </a>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusDialog business={b} full trigger={<Button size="sm"><Pencil /> Update status</Button>} />
            <AddTaskButton businessId={b.id} variant="outline" />
          </div>
        </div>
        {primaryWhy ? (
          <div className="relative border-t border-border/60 px-5 py-3 sm:px-6">
            <span className="text-biz text-[11px] font-semibold tracking-wider uppercase">Remember why</span>
            <p className="line-clamp-2 text-[13.5px] leading-relaxed">{primaryWhy.content}</p>
          </div>
        ) : null}
      </header>

      <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" aria-label="Business sections">
        {tabs.map(([k, l]) => (
          <Link
            key={k}
            href={k === "status" ? `/b/${b.slug}` : `/b/${b.slug}/${k}`}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors",
              k === tab ? "bg-biz text-white shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            aria-current={k === tab ? "page" : undefined}
          >
            {l}
          </Link>
        ))}
      </nav>

      {tab === "status" ? <StatusTab b={b} entry={entry} tz={tz} /> : null}
      {tab === "why" ? (
        <div className="max-w-3xl">
          <SectionTitle>Strategic WHY</SectionTitle>
          <p className="mb-4 text-sm text-muted-foreground">Your own words about why {b.name} matters. The most important one is shown on the dashboard and whenever this business goes quiet.</p>
          <WhyEditor businessId={b.id} whys={whys.map((w) => ({ id: w.id, kind: w.kind, content: w.content, isPrimary: w.isPrimary }))} />
        </div>
      ) : null}
      {tab === "goals" ? <EntitySection defKey="goal" businessId={b.id} /> : null}
      {tab === "milestones" ? <EntitySection defKey="milestone" businessId={b.id} layout="list" /> : null}
      {tab === "projects" ? <EntitySection defKey="project" businessId={b.id} /> : null}
      {tab === "decisions" ? <EntitySection defKey="decision" businessId={b.id} layout="list" /> : null}
      {tab === "notes" ? (
        <div className="space-y-8">
          <EntitySection defKey="note" businessId={b.id} title="Notes" />
          <EntitySection defKey="document" businessId={b.id} title="Documents & links" layout="list" />
        </div>
      ) : null}
      {tab === "sops" ? (
        <div className="space-y-8">
          <EntitySection defKey="sop" businessId={b.id} title="SOPs" />
          <EntitySection defKey="system" businessId={b.id} title="Systems" />
        </div>
      ) : null}
      {tab === "finance" ? <EntitySection defKey="transaction" businessId={b.id} layout="list" title="Transactions" /> : null}
      {tab === "tasks" ? <TasksTab businessId={b.id} view={sp.view} layout={sp.layout} /> : null}
      {tab === "targets" ? <TargetsTab businessId={b.id} today={today} /> : null}
      {tab === "kpis" ? <KpisTab businessId={b.id} today={today} color={b.accentColor} /> : null}
      {tab === "roadmap" ? <RoadmapTab businessId={b.id} today={today} /> : null}
      {tab === "team" ? <TeamTab businessId={b.id} /> : null}
      {tab === "learning" ? <LearningTab businessId={b.id} /> : null}
      {tab === "activity" ? <ActivityTab businessId={b.id} tz={tz} /> : null}
      {tab === "settings" ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_380px]">
          <BusinessSettings
            business={{
              ...b,
              pausedUntil: b.pausedUntil ?? null,
              archivedAt: b.archivedAt ? b.archivedAt.toISOString() : null,
            }}
          />
          <div>
            <Card>
              <CardHeader>
                <CardTitle>Logo</CardTitle>
              </CardHeader>
              <CardContent>
                <LogoUploader business={b} />
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type Biz = NonNullable<Awaited<ReturnType<typeof getBusinessBySlug>>>;
type Entry = Awaited<ReturnType<typeof loadPortfolio>>[number] | null;

async function StatusTab({ b, entry, tz }: { b: Biz; entry: Entry; tz: string }) {
  const history = await userTx((tx, user) =>
    tx
      .select()
      .from(businessStatusUpdates)
      .where(and(eq(businessStatusUpdates.ownerId, user.id), eq(businessStatusUpdates.businessId, b.id)))
      .orderBy(desc(businessStatusUpdates.createdAt))
      .limit(8),
  );
  const inact = entry?.inactivity;
  const rec = b as unknown as Record<string, string | null>;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        {inact?.state === "due" ? (
          <div className="glass flex gap-3 rounded-2xl border-amber-500/30 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div className="text-sm">
              <div className="font-medium">{inact.alert.title}</div>
              <p className="mt-1 text-muted-foreground">{inact.alert.body}</p>
              <p className="mt-2">
                <span className="font-medium">Suggested next action:</span> {inact.alert.context.nextAction} <span className="text-muted-foreground">(about {inact.alert.context.estimateMinutes} min)</span>
              </p>
            </div>
          </div>
        ) : null}
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Current status</CardTitle>
            <span className="text-xs text-muted-foreground">{b.statusUpdatedAt ? `Updated ${timeAgo(b.statusUpdatedAt)}` : "Never updated"}</span>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {STATUS_FIELDS.map(([k, l]) => (
                <div key={k}>
                  <dt className="text-[11.5px] font-medium text-muted-foreground">{l}</dt>
                  <dd className="mt-0.5 text-[13.5px] whitespace-pre-line">{rec[k] ? rec[k] : <NotSet>Needs update</NotSet>}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        {b.offerings.length || b.description ? (
          <Card>
            <CardHeader>
              <CardTitle>About</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-[13.5px]">
              {b.description ? <p className="leading-relaxed">{b.description}</p> : null}
              {b.strategicObjective ? (
                <p>
                  <span className="font-medium">Strategic objective:</span> {b.strategicObjective}
                </p>
              ) : null}
              {b.offerings.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {b.offerings.map((o) => (
                    <span key={o} className="bg-biz-soft rounded-full border border-border px-2.5 py-0.5 text-xs">
                      {o}
                    </span>
                  ))}
                </div>
              ) : null}
              {b.targetMarkets.length ? <p className="text-muted-foreground">Markets: {b.targetMarkets.join(", ")}</p> : null}
            </CardContent>
          </Card>
        ) : null}
      </div>
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Why this health</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-[13px]">
              {(entry?.assessment.reasons ?? ["No assessment yet."]).map((r) => (
                <li key={r} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-biz" />
                  {r}
                </li>
              ))}
            </ul>
            {entry ? <p className="mt-3 text-xs text-muted-foreground">{entry.momentum.explanation}</p> : null}
            {inact?.state === "ok" ? <p className="mt-1 text-xs text-muted-foreground">Last meaningful progress {inact.inactiveDays} day(s) ago; reminder after {inact.thresholdDays}.</p> : null}
            {inact?.state === "exempt" ? <p className="mt-1 text-xs text-muted-foreground">{inact.reason}</p> : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Status history</CardTitle>
          </CardHeader>
          <CardContent>
            {history.length ? (
              <ol className="space-y-3">
                {history.map((h) => (
                  <li key={h.id} className="border-l-2 border-border pl-3 text-[13px]">
                    <div className="text-[11.5px] text-muted-foreground">{formatInstant(h.createdAt, tz)}</div>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {h.health ? <HealthBadge health={h.health} /> : null}
                      {h.lifecycleStage ? <LifecycleBadge stage={h.lifecycleStage} /> : null}
                    </div>
                    {h.whereNow ? <p className="mt-1 line-clamp-3">{h.whereNow}</p> : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">No status updates yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

async function TasksTab({ businessId, view, layout }: { businessId: string; view?: string; layout?: string }) {
  const lay = layout === "board" ? "board" : "list";
  const v = (view ?? "all") as TaskView;
  const d = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const [tasks, businesses] = await Promise.all([listTasks(tx, user.id, { view: lay === "board" && v === "all" ? undefined : v, businessId }, today), listNavBusinesses(tx, user.id)]);
    return { tasks, businesses, today };
  });
  return <TaskBoard tasks={d.tasks} today={d.today} businesses={d.businesses} view={v} layout={lay} fixedBusinessId={businessId} />;
}

async function TargetsTab({ businessId, today }: { businessId: string; today: string }) {
  const weekStart = startOfWeek(today);
  const targets = await userTx((tx, user) => listWeekTargets(tx, user.id, weekStart));
  const mine = targets.filter((r) => r.target.businessId === businessId).map((r) => r.target);
  return (
    <div className="max-w-3xl">
      <SectionTitle>Targets for the week of {formatDate(weekStart)}</SectionTitle>
      <p className="mb-3 text-sm text-muted-foreground">Growth targets move the business forward; maintenance targets keep it running. Plan the whole week on the Weekly Planner.</p>
      <TargetList
        weekStart={weekStart}
        businesses={[]}
        fixedBusinessId={businessId}
        targets={mine.map((t) => ({ id: t.id, title: t.title, businessId: t.businessId, kind: t.kind, targetValue: t.targetValue, currentValue: t.currentValue, unit: t.unit, status: t.status, estimatedHours: t.estimatedHours }))}
      />
    </div>
  );
}

async function KpisTab({ businessId, today, color }: { businessId: string; today: string; color: string }) {
  const rows = await userTx(async (tx, user) => {
    const list = await tx.select().from(kpis).where(and(eq(kpis.ownerId, user.id), eq(kpis.businessId, businessId), isNull(kpis.deletedAt))).orderBy(kpis.createdAt);
    const ms = list.length
      ? await tx.select().from(kpiMeasurements).where(and(eq(kpiMeasurements.ownerId, user.id), inArray(kpiMeasurements.kpiId, list.map((k) => k.id)))).orderBy(kpiMeasurements.date)
      : [];
    return list.map((k) => ({
      id: k.id,
      name: k.name,
      unit: k.unit,
      direction: k.direction,
      targetValue: k.targetValue,
      frequency: k.frequency,
      isSuggested: k.isSuggested,
      measurements: ms.filter((m) => m.kpiId === k.id).map((m) => ({ date: m.date, value: m.value })),
    }));
  });
  return (
    <div className="space-y-8">
      <div>
        <SectionTitle>Record actual results</SectionTitle>
        <p className="mb-3 text-sm text-muted-foreground">Only values you enter are shown. Nothing is estimated or assumed.</p>
        <KpiPanel kpis={rows} today={today} color={color} />
      </div>
      <EntitySection defKey="kpi" businessId={businessId} layout="list" title="KPI definitions" />
    </div>
  );
}

async function RoadmapTab({ businessId, today }: { businessId: string; today: string }) {
  const d = await userTx(async (tx, user) => {
    const [ms, gs, ps] = await Promise.all([
      tx.select().from(milestones).where(and(eq(milestones.ownerId, user.id), eq(milestones.businessId, businessId), isNull(milestones.deletedAt))),
      tx.select().from(goals).where(and(eq(goals.ownerId, user.id), eq(goals.businessId, businessId), isNull(goals.deletedAt))),
      tx.select().from(projects).where(and(eq(projects.ownerId, user.id), eq(projects.businessId, businessId), isNull(projects.deletedAt))),
    ]);
    type Item = { id: string; kind: string; title: string; date: string | null; status: string };
    const items: Item[] = [
      ...gs.map((g) => ({ id: g.id, kind: "Goal", title: g.title, date: g.targetDate, status: g.status })),
      ...ms.map((m) => ({ id: m.id, kind: "Milestone", title: m.title, date: m.dueDate, status: m.status })),
      ...ps.map((p) => ({ id: p.id, kind: "Project", title: p.name, date: p.targetDate, status: p.status })),
    ];
    return items;
  });
  const dated = d.filter((i) => i.date).sort((a, b) => (a.date! < b.date! ? -1 : 1));
  const undated = d.filter((i) => !i.date);
  if (!d.length) return <EmptyState title="Nothing on the roadmap yet" description="Add goals, milestones or projects with target dates and they will appear here in order." />;
  const Row = ({ i }: { i: (typeof d)[number] }) => (
    <li className="relative pl-6">
      <span className={cn("absolute top-1.5 left-0 h-3 w-3 rounded-full border-2 border-[var(--b1)]", i.status === "achieved" || i.status === "completed" ? "bg-biz" : "bg-card")} />
      <div className="text-[11.5px] text-muted-foreground">
        {i.kind}
        {i.date ? ` · ${formatDate(i.date, { year: true })}` : ""}
        {i.date && i.date < today && !["achieved", "completed", "done"].includes(i.status) ? " · overdue" : ""}
      </div>
      <div className="text-[13.5px] font-medium">{i.title}</div>
      <div className="text-[11.5px] text-muted-foreground">{i.status.replace(/_/g, " ")}</div>
    </li>
  );
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div>
        <SectionTitle>Timeline</SectionTitle>
        {dated.length ? <ol className="space-y-4 border-l border-border pl-0">{dated.map((i) => <Row key={i.id} i={i} />)}</ol> : <p className="text-sm text-muted-foreground">No dated items yet.</p>}
      </div>
      <div>
        <SectionTitle>Not yet scheduled</SectionTitle>
        {undated.length ? <ol className="space-y-4">{undated.map((i) => <Row key={i.id} i={i} />)}</ol> : <p className="text-sm text-muted-foreground">Everything has a date.</p>}
      </div>
    </div>
  );
}

async function TeamTab({ businessId }: { businessId: string }) {
  const d = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const [waiting, delegated] = await Promise.all([listTasks(tx, user.id, { view: "waiting", businessId }, today), listTasks(tx, user.id, { view: "delegated", businessId }, today)]);
    return { waiting, delegated, today };
  });
  const list = (rows: typeof d.waiting, empty: string) =>
    rows.length ? (
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {rows.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-2 px-3 py-2 text-[13.5px]">
            <span className="truncate">{t.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{t.waitingOn ?? (t.dueDate ? formatDate(t.dueDate) : "")}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-muted-foreground">{empty}</p>
    );
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <SectionTitle>Delegated</SectionTitle>
          {list(d.delegated, "No delegated tasks for this business.")}
        </div>
        <div>
          <SectionTitle>Waiting for others</SectionTitle>
          {list(d.waiting, "Nothing is waiting on anyone.")}
        </div>
      </div>
      <EntitySection defKey="team_member" title="Team members" />
    </div>
  );
}

async function LearningTab({ businessId }: { businessId: string }) {
  const rows = await userTx((tx, user) =>
    tx
      .select({ id: implementations.id, stage: implementations.stage, plan: implementations.plan, actualResult: implementations.actualResult, concept: learningConcepts.title })
      .from(implementations)
      .innerJoin(learningConcepts, eq(learningConcepts.id, implementations.conceptId))
      .where(and(eq(implementations.ownerId, user.id), eq(implementations.businessId, businessId), isNull(implementations.deletedAt))),
  );
  return (
    <div className="max-w-3xl space-y-3">
      <div className="flex items-center justify-between">
        <SectionTitle>Learning put to work here</SectionTitle>
        <Link href="/learning/implementation" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          Implementation matrix <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {rows.length ? (
        rows.map((r) => (
          <div key={r.id} className="glass rounded-xl p-3 text-[13.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{r.concept}</span>
              <Badge tone="violet">{r.stage.replace(/_/g, " ")}</Badge>
            </div>
            {r.plan ? <p className="mt-1 text-muted-foreground">{r.plan}</p> : null}
            {r.actualResult ? <p className="mt-1">Result: {r.actualResult}</p> : null}
          </div>
        ))
      ) : (
        <EmptyState title="No concepts applied yet" description="When you link a concept you learned to this business, its implementation progress shows here." />
      )}
    </div>
  );
}

async function ActivityTab({ businessId, tz }: { businessId: string; tz: string }) {
  const rows = await userTx((tx, user) => recentActivity(tx, user.id, { businessId, limit: 60 }));
  if (!rows.length) return <EmptyState title="No activity yet" />;
  return (
    <ol className="max-w-3xl space-y-2">
      {rows.map((a) => (
        <li key={a.id} className="flex gap-3 rounded-xl border border-border bg-card px-3 py-2 text-[13.5px]">
          <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", a.isMeaningful ? "bg-biz" : "bg-muted-foreground/40")} />
          <div className="min-w-0 flex-1">
            <div>{a.summary}</div>
            <div className="text-[11.5px] text-muted-foreground">
              {formatInstant(a.createdAt, tz)} · {a.actor}
              {a.isMeaningful ? " · counts as progress" : ""}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

