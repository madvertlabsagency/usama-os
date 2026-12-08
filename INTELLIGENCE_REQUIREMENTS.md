# INTELLIGENCE_REQUIREMENTS.md — Advanced Intelligence & Lifelong Operating System

Extends `PRODUCT_REQUIREMENTS.md`. **Never remove or replace previous functionality.**
Goal: turn Founder OS into a personalized, context-aware, lifelong business operating system
that understands *what* the founder is doing, *why*, *where* things stand, *what* needs attention
and *how* present actions serve long-term ambitions — ClickUp + executive assistant + BI platform
+ knowledge system + accountability coach + second brain.

## 1. Lifelong Founder Memory
Persistent, structured memory: identity, background, skills, businesses, relationships,
consultancy roles, ambitions, vision, learning programs, working preferences, recurring
challenges, principles, past decisions, achievements, commitments, future ventures.
- Not hardcoded: editable **Founder Profile** and **Strategic Memory Vault**.
- AI retrieves relevant memory for answers, priorities and execution help.
- Structured records + semantic retrieval where appropriate.
- Every record is classified: **confirmed fact, user preference, historical information,
  AI-generated suggestion, unverified assumption**.
- Founder can review, correct, export and delete memory.

## 2. Strategic WHY Engine
Every business, project and major goal has a WHY section with editable fields: why I started;
opportunity; strategic importance; long-term benefit; cost of neglect; skills developed;
relationships strengthened; financial opportunities; future doors; link to long-term vision;
what success looks like; what would justify pausing/discontinuing. Multiple reasons per entity.
A prominent **"Remember Why You Started"** section in every business workspace. WHY reasons
personalize reminders. Initial WHY context per business: see BUSINESS_CONTEXT.md.

## 3. Project Neglect Detection Engine
Track: last meaningful work activity, last completed task, last status update, last milestone,
last work session, last strategic decision, last weekly review, overdue count, time since last
measurable progress, postponement frequency. Meaningful execution ≠ administrative activity
(opening a workspace or editing a note is not progress). Per-business expected frequency.
Default thresholds (configurable): Critical 2 days, High 4, Medium 7, Maintenance 14, Parked none.
Respect schedules, planned breaks, dependency delays, approved pauses, external blockers.
Alert content: project; days without meaningful activity; why it matters; current strategic goal;
blocker; affected deadline/milestone; one realistic next action; estimated time.
Tone: encouraging, honest, accountability-oriented — no guilt, insults or excessive pressure.
Actions: schedule recommended work, update status, record blocker, delegate next action, snooze,
adjust frequency, pause intentionally. No repetitive/duplicate alerts.

## 4. Business Pulse Intelligence
Per business: status, WHY, lifecycle, execution health, priority, last meaningful activity, days
without progress, weekly target, current milestone, next action, upcoming deadline, outstanding
tasks, blockers, founder attention required, recommended action, momentum trend.
Sections: Needs immediate attention · On track · Losing momentum · Blocked · Waiting for others ·
Intentionally paused · Future ventures. Quick status updates from the dashboard. Every health
assessment is explained; no arbitrary scores without an explainable calculation.

## 5. AI Chief of Staff — conversational application control
Integrated assistant that reads business data **and** performs authorized actions; English, Urdu,
Roman Urdu (e.g. "Aaj Earthly Elementals ke email flows complete kar diye", "Madvert Labs ki
Upwork profile next week move kar do", "Kal Kyvera ki marketing strategy prepare karni hai,
deadline 3 PM", "SewLoomCraft ki launch date Friday rakh do", "DSQ ki video team se abhi tak nahi
aayi, task waiting mein daal do", "Mujhe batao is week maine kis business ko neglect kiya hai",
"Aaj mere paas sirf 4 hours hain, meri planning optimize karo", "Is week sirf SewLoomCraft aur
Earthly Elementals growth priority pe rakho", "Gracy Look mein Hassan Chattha ki email marketing
learning implement karni hai").
**Server-side structured tools:** create business/project; read business; update business status;
update strategic goals; create/update/complete tasks; reschedule; change priority; move tasks
between projects; create milestones; record work activity; weekly targets; update weekly plan;
delegate; record blockers; reminders; decisions; ideas; learning concepts; implementation plans;
financial summaries; business performance; progress reports. Real DB queries and validated
mutations; never claim success when the operation failed.
**Permission modes:** *Suggest Only* (no changes) · *Smart Assistant* (executes explicit low-risk
instructions — create task, complete a clearly identified task, reschedule — with undo) ·
*Review Required* (batch preview before significant changes). Always confirm: permanent deletion,
bulk destructive changes, significant financial modifications, archiving businesses, unrequested
major strategic priority changes, external communications, permission changes. Resolve ambiguity
from context or ask concisely. Soft deletion & reversible changes. **AI activity history:**
instruction, interpreted intent, tools executed, previous values, new values, timestamp, result,
undo availability.

## 6. Daily conversational check-in
Natural-language daily review → identify businesses worked on, tasks completed, time spent,
progress, new blockers, pending dependencies, new tasks, decisions, tomorrow's priorities; update
records per permission mode; keep the original text as a journal entry; concise summary; never
fabricate unmentioned work; allow corrections.

## 7. Intelligent weekly planning
Analyze priorities, strategic goals, milestones, deadlines, overdue, inactivity, revenue
opportunities, client commitments, available hours, learning, delegated work, dependencies,
recent performance. Recommend three primary outcomes, focus businesses, maintenance, critical
commitments, work sessions, delegate/defer lists, learning implementation, realistic workload —
with reasons; not deadline-only ranking. Full override; approved plan stored permanently.

## 8. Learning implementation intelligence
From the founder's own notes: understand the concept, identify relevant businesses, suggest
applications, implementation tasks, prerequisites, measurable success criteria; track status and
monitor results. Never fabricate course content or attribute teachings not in the records.
**Learning Application Matrix:** concept, source course, relevant businesses, status per business,
tasks, expected outcome, actual result, implementation date, follow-up review date; highlight
learned-but-not-implemented concepts. **Knowledge to Revenue** dashboard linking learning to
measurable outcomes where evidence exists.

## 9. Opportunity intelligence
Opportunity Inbox from existing context (content repurposing, case studies with permission,
reusable automations/SOPs, niche positioning, GCC skills). Each: what, why relevant, businesses,
benefits, effort, prerequisites, risks, next action. No task explosion; opportunities ≠
commitments; protect confidential consultancy/client information.

## 10. Strategic focus & distraction prevention
When adding a business/significant project, optionally ask: why start; vision fit; resources;
which projects lose attention; value; right time; can it be parked; duplicates. Founder can always
proceed. Dedicated **Not Now** and **Not This Week** areas.

## 11. Founder strategic vision
Editable long-term vision areas (see BUSINESS_CONTEXT.md). Connect businesses/goals to vision
areas. Visual **Strategic Alignment Map**.

## 12. Founder momentum analytics
Time per business, tasks completed, milestones, weekly targets achieved, learning hours,
implementations, growth vs maintenance time, revenue-generating time, delegated workload,
repeatedly postponed tasks, activity gaps, strategic goal progress. Weekly & monthly momentum
reports, activity heatmap, attention distribution chart. Long hours ≠ success: evaluate outcomes,
consistency, strategic progress, sustainability.

## 13. Personal operating rhythm
Morning briefing (what matters, deadlines, business needing attention, most important outcome,
what to avoid); evening check-in (accomplished, unfinished, blockers, tomorrow); weekly strategy
review (per-business achievement, lost momentum, learned, implemented, next priorities); monthly
founder review (outcomes, progressing businesses, ventures to reconsider, financial value, time
allocation, strategic improvements). Asia/Karachi timezone, configurable schedules.

## 14. Notification infrastructure
Real server-side processing (no client-only timers): scheduled jobs via DB scheduling, background
workers or hosting cron. Channels: in-app inbox; optional email, web push, daily and weekly
digests — disabled until configured and authorized. Deduplication, quiet hours, snoozing,
preferences. Every notification links to the relevant entity and is actionable.

## 15. Long-term extensibility
Not hardcoded around eight businesses. Templates: physical eCommerce brand, digital products
eCommerce, marketing agency, consultancy engagement, SEO client, educational marketing project,
personal development, technology product, custom. New-business guide: name, type, role, model,
WHY, situation, goals, priority, target market, initial milestones, next action, expected activity
frequency. AI-assisted workspace generation from a description. Archive without losing history.

## 16. AI architecture
Modular providers (Anthropic, OpenAI, others where practical); server-side SDKs; structured tool
calling; secure conversation storage; dynamic context retrieval (not the whole DB); schemas,
validation, authorization, memory management, action logging, undo, error handling, rate
limiting, usage tracking, cost monitoring, model configuration. Deterministic rules for deadlines,
inactivity and basic scheduling; AI for interpretation, explanations, planning, complex
recommendations. Useful when AI is unavailable. Never expose credentials or DB access to the client.

## 17. Additional database entities
Founder profiles, strategic memory, business WHY, vision areas, alignment relationships, activity
events, work sessions, inactivity rules, intelligence alerts, opportunities, AI conversations,
messages, tool executions, permission preferences, reversible actions, daily check-ins, founder
reviews, learning applicability, scheduled reminder jobs, notification delivery logs, workspace
templates — with relationships, indexes, migrations, access controls.

## 18. Design
Premium, calm, mobile-friendly experiences for Business Pulse, Founder AI, Strategic WHY, Remember
Why You Started, Neglected Projects, Intelligence Alerts, Opportunity Inbox, Founder Momentum,
Learning Implementation Matrix, Strategic Alignment Map, Daily Briefing, Weekly Strategy Review.
Assistant globally accessible (persistent button, shortcut, command palette) without leaving the
current workspace; contextual per-business chat and global chat. No unnecessary emojis.

## 19. Development priorities
1. Persistent core task & business management → 2. Deterministic intelligence (activity
tracking, inactivity detection, WHY records, Business Pulse, scheduled reminders, weekly targets,
momentum) → 3. Conversational AI (contextual chat, task tools, NL status updates, daily check-ins,
action previews, reversible changes) → 4. Advanced intelligence (strategic recommendations,
opportunities, learning suggestions, personalized weekly planning, cross-business insights,
alignment). Never sacrifice reliable core functionality for non-functional AI demos.

## 20. Final product vision
Every morning, for a lifetime, the founder understands what they are building, why, where it
stands, what matters most, what needs attention, what was neglected, what was achieved, what the
team is doing, what to learn and implement, and the next action — and can talk to the app
naturally while it remembers long-term ambitions through short-term distractions.
