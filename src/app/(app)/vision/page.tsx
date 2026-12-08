import Link from "next/link";
import { ArrowRight, Compass, Quote, Sparkles, Star } from "lucide-react";
import { BusinessLogo, bizStyle } from "@/components/biz/logo";
import { LifecycleBadge, PriorityBadge } from "@/components/biz/badges";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/misc";
import { userTx } from "@/lib/db";
import { loadVisionBoard, toPoints } from "@/lib/domain/vision";
import { cn } from "@/lib/utils";

export const metadata = { title: "Vision Board" };

export default async function VisionBoardPage() {
  const { ventures, areas } = await userTx((tx, user) => loadVisionBoard(tx, user.id));
  const active = ventures.filter((v) => !["parked", "archived"].includes(v.business.lifecycleStage) && v.business.priority !== "parked");
  const future = ventures.filter((v) => !active.includes(v));

  return (
    <div className="animate-in">
      <PageHeader
        eyebrow="Remember why you started"
        title={<span>Vision Board</span>}
        description="Every venture you are building, and the reason it matters. Come back here whenever motivation dips or priorities blur."
        actions={
          <Link href="/vision/areas">
            <Button variant="outline" size="sm" tabIndex={-1}>
              <Compass /> Vision 2027
            </Button>
          </Link>
        }
      />

      {areas.length ? (
        <section className="no-scrollbar -mx-4 mb-8 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {areas.map((a) => (
            <div key={a.id} className="glass shrink-0 rounded-xl px-3 py-2 sm:shrink">
              <div className="text-[12.5px] font-medium">{a.title}</div>
              <div className="text-[11px] text-muted-foreground">{a.businessCount ? `${a.businessCount} venture${a.businessCount === 1 ? "" : "s"} serve this` : "No venture linked yet"}</div>
            </div>
          ))}
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {active.map((v) => (
          <VentureCard key={v.business.id} v={v} />
        ))}
      </div>

      {future.length ? (
        <section className="mt-10">
          <h2 className="mb-3 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">Parked & future ventures</h2>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {future.map((v) => (
              <VentureCard key={v.business.id} v={v} muted />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

type Venture = Awaited<ReturnType<typeof loadVisionBoard>>["ventures"][number];

function VentureCard({ v, muted = false }: { v: Venture; muted?: boolean }) {
  const b = v.business;
  const points = v.represents.flatMap((w) => toPoints(w.content)).slice(0, 7);
  return (
    <article className={cn("glass sheen relative flex flex-col overflow-hidden rounded-3xl", muted && "opacity-90")} style={bizStyle(b)}>
      <div className="relative overflow-hidden px-5 pt-5 pb-4 sm:px-6">
        <div className="bg-biz absolute inset-0 opacity-[0.22]" aria-hidden />
        <div className="bg-biz absolute -top-20 -right-16 h-56 w-56 rounded-full opacity-40 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-4">
          <BusinessLogo business={b} size="xl" glow />
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-tight">{b.name}</h2>
            <p className="line-clamp-2 text-[13px] text-muted-foreground">{b.tagline ?? b.description ?? b.role}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              <PriorityBadge priority={b.priority} confirmed={b.priorityConfirmed} />
              <LifecycleBadge stage={b.lifecycleStage} />
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-5 sm:px-6">
        {v.primary ? (
          <blockquote className="flex gap-2.5 text-[15px] leading-relaxed">
            <Quote className="mt-1 h-4 w-4 shrink-0 text-biz" />
            <span>{v.primary.content}</span>
          </blockquote>
        ) : (
          <p className="text-sm text-muted-foreground italic">No WHY recorded yet. Write down why you started — it is what you will need on the hard days.</p>
        )}

        {points.length ? (
          <div>
            <h3 className="mb-1.5 text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">What it represents</h3>
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {points.map((p, i) => (
                <li key={i} className="flex gap-2 text-[13px]">
                  <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 text-biz" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {v.reminder ? (
          <div className="rounded-xl border border-border bg-muted px-3.5 py-2.5 text-[13px]">
            <span className="font-medium">Remember: </span>
            {v.reminder.content}
          </div>
        ) : null}

        {v.success ? (
          <p className="text-[13px] text-muted-foreground">
            <span className="font-medium text-foreground">Success looks like: </span>
            {v.success.content}
          </p>
        ) : null}

        {v.areas.length ? (
          <div className="flex flex-wrap gap-1.5">
            {v.areas.map((a) => (
              <span key={a.id} className="rounded-full border border-border px-2.5 py-0.5 text-[11.5px] text-muted-foreground">
                {a.title}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
          {b.nextStep ? <p className="min-w-0 flex-1 text-[12.5px] text-muted-foreground"><span className="text-foreground">Next:</span> {b.nextStep}</p> : <span className="flex-1" />}
          <Link href={`/b/${b.slug}/why`}>
            <Button variant="ghost" size="sm" tabIndex={-1}>
              <Sparkles /> Edit WHY
            </Button>
          </Link>
          <Link href={`/b/${b.slug}`}>
            <Button variant="outline" size="sm" tabIndex={-1}>
              Open <ArrowRight />
            </Button>
          </Link>
        </div>
      </div>
    </article>
  );
}
