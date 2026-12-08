import Link from "next/link";
import { and, asc, count, desc, eq, gte, isNull, lte, or } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import { courses, implementations, learningConcepts, learningPrograms, learningSessions, portfolioItems } from "@/db/schema";
import { SessionForm } from "@/components/learning/session-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, Progress, Stat } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { addDays, diffDays, formatDate, minutesLabel, startOfWeek, todayISO } from "@/lib/dates";

export const metadata = { title: "Mission 90" };

export default async function LearningPage() {
  const d = await userTx(async (tx, user) => {
    const today = todayISO(user.timezone);
    const [programs, courseRows, sessions, [dueConcepts], [conceptCount], [implCount], [portfolioCount]] = await Promise.all([
      tx.select().from(learningPrograms).where(eq(learningPrograms.ownerId, user.id)).orderBy(desc(learningPrograms.createdAt)),
      tx.select().from(courses).where(and(eq(courses.ownerId, user.id), isNull(courses.deletedAt))).orderBy(asc(courses.sortOrder), asc(courses.title)),
      tx.select().from(learningSessions).where(eq(learningSessions.ownerId, user.id)).orderBy(desc(learningSessions.date), desc(learningSessions.createdAt)),
      tx.select({ n: count() }).from(learningConcepts).where(and(eq(learningConcepts.ownerId, user.id), isNull(learningConcepts.deletedAt), or(lte(learningConcepts.nextRevisionDate, today), isNull(learningConcepts.nextRevisionDate)))),
      tx.select({ n: count() }).from(learningConcepts).where(and(eq(learningConcepts.ownerId, user.id), isNull(learningConcepts.deletedAt))),
      tx.select({ n: count() }).from(implementations).where(and(eq(implementations.ownerId, user.id), isNull(implementations.deletedAt))),
      tx.select({ n: count() }).from(portfolioItems).where(and(eq(portfolioItems.ownerId, user.id), isNull(portfolioItems.deletedAt))),
    ]);
    return { today, program: programs.find((p) => p.status === "active") ?? programs[0] ?? null, courseRows, sessions, due: dueConcepts.n, concepts: conceptCount.n, impl: implCount.n, portfolio: portfolioCount.n };
  });
  const p = d.program;
  const totalDays = p?.startDate && p.endDate ? diffDays(p.endDate, p.startDate) + 1 : null;
  const dayN = p?.startDate ? diffDays(d.today, p.startDate) + 1 : null;
  const inProgram = d.sessions.filter((s) => (!p?.startDate || s.date >= p.startDate) && (!p?.endDate || s.date <= p.endDate));
  const totalMin = inProgram.reduce((a, s) => a + s.minutes, 0);
  const todayMin = d.sessions.filter((s) => s.date === d.today).reduce((a, s) => a + s.minutes, 0);
  const ws = startOfWeek(d.today);
  const weekMin = d.sessions.filter((s) => s.date >= ws && s.date <= addDays(ws, 6)).reduce((a, s) => a + s.minutes, 0);
  const expectedMin = p?.targetHours && totalDays && dayN ? Math.round((p.targetHours * 60 * Math.min(dayN, totalDays)) / totalDays) : null;
  const courseMin = new Map<string, number>();
  for (const s of inProgram) if (s.courseId) courseMin.set(s.courseId, (courseMin.get(s.courseId) ?? 0) + s.minutes);

  return (
    <div className="animate-in space-y-6">
      <PageHeader
        eyebrow={p ? `${p.name}${dayN && totalDays ? ` · Day ${Math.max(0, Math.min(dayN, totalDays))} of ${totalDays}` : ""}` : "Learning"}
        title={p?.name ?? "Learning"}
        description={p?.description ?? "Track study time, revise what you learn, and put it to work in your businesses."}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Today" value={minutesLabel(todayMin)} hint={p?.dailyTargetMinHours ? `Target ${p.dailyTargetMinHours}–${p.dailyTargetMaxHours ?? p.dailyTargetMinHours}h` : undefined} />
        <Stat label="This week" value={minutesLabel(weekMin)} />
        <Stat label="Programme total" value={minutesLabel(totalMin)} hint={p?.targetHours ? `of ${p.targetHours}h target` : undefined} />
        <Stat label="Due for revision" value={d.due} hint={<Link href="/learning/revision" className="underline">Revise now</Link>} />
      </div>
      {p?.targetHours ? (
        <Card>
          <CardContent className="pt-5">
            <div className="mb-1 flex justify-between text-[13px]">
              <span>Hours vs target</span>
              <span className="tabular-nums text-muted-foreground">
                {Math.round(totalMin / 6) / 10}h of {p.targetHours}h{expectedMin != null ? ` · on pace would be ${Math.round(expectedMin / 6) / 10}h by today` : ""}
              </span>
            </div>
            <Progress value={(totalMin / (p.targetHours * 60)) * 100} />
            {p.startDate && p.endDate ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {formatDate(p.startDate, { year: true })} – {formatDate(p.endDate, { year: true })}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>Log a study session</CardTitle>
        </CardHeader>
        <CardContent>
          <SessionForm courses={d.courseRows.map((c) => ({ id: c.id, title: c.title }))} today={d.today} />
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Courses</CardTitle>
            <Link href="/learning/courses" className="text-xs text-muted-foreground hover:text-foreground">
              Manage
            </Link>
          </CardHeader>
          <CardContent>
            {d.courseRows.length ? (
              <ul className="space-y-2 text-[13.5px]">
                {d.courseRows.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {c.title}
                      {c.instructor ? <span className="text-muted-foreground"> · {c.instructor}</span> : null}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{minutesLabel(courseMin.get(c.id) ?? 0)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No courses added yet. Add the courses you are actually taking.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>From learning to results</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {[
              ["/learning/concepts", `${d.concepts} concepts & terms`, "Write down what you learned in your own words"],
              ["/learning/implementation", `${d.impl} implementations`, "Apply concepts to specific businesses"],
              ["/learning/portfolio", `${d.portfolio} portfolio items`, "Proof of work and case studies"],
            ].map(([href, t, s]) => (
              <Link key={href} href={href} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 hover:bg-accent">
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium">{t}</div>
                  <div className="text-xs text-muted-foreground">{s}</div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
      {d.sessions.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Recent sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-[13.5px]">
              {d.sessions.slice(0, 15).map((s) => (
                <li key={s.id} className="flex gap-3 py-2">
                  <span className="w-20 shrink-0 text-xs text-muted-foreground">{formatDate(s.date)}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {d.courseRows.find((c) => c.id === s.courseId)?.title ?? "General study"}
                    {s.notes ? <span className="text-muted-foreground"> — {s.notes}</span> : null}
                  </span>
                  <span className="shrink-0 tabular-nums">{minutesLabel(s.minutes)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
