"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Plus } from "lucide-react";
import { BusinessLogo } from "@/components/biz/logo";
import { HEALTH_TONE } from "@/lib/constants";
import type { NavBusiness, ShellCounts } from "@/lib/domain/nav";
import { cn } from "@/lib/utils";
import { NAV_GROUPS, isActive } from "./nav-config";

const HEALTH_DOT: Record<string, string> = {
  on_track: "bg-emerald-400",
  needs_attention: "bg-amber-400",
  at_risk: "bg-rose-400",
  blocked: "bg-rose-500",
  no_recent_update: "bg-slate-400/60",
};

function useCollapsed() {
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  React.useEffect(() => {
    try {
      setCollapsed(JSON.parse(localStorage.getItem("fos-nav") || "{}"));
    } catch {}
  }, []);
  const toggle = (k: string) =>
    setCollapsed((c) => {
      const next = { ...c, [k]: !c[k] };
      try {
        localStorage.setItem("fos-nav", JSON.stringify(next));
      } catch {}
      return next;
    });
  return [collapsed, toggle] as const;
}

export function Sidebar({ businesses, counts, onNavigate }: { businesses: NavBusiness[]; counts: ShellCounts; onNavigate?: () => void }) {
  const pathname = usePathname();
  const [collapsed, toggle] = useCollapsed();
  const active = businesses.filter((b) => !["parked", "archived"].includes(b.lifecycleStage) && b.priority !== "parked");
  const parked = businesses.filter((b) => !active.includes(b));

  const groupHeader = (key: string, label: string) => (
    <button
      type="button"
      onClick={() => toggle(key)}
      className="flex w-full items-center justify-between px-3 pt-4 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-muted-foreground/80 uppercase hover:text-foreground"
      aria-expanded={!collapsed[key]}
    >
      {label}
      <ChevronDown className={cn("h-3 w-3 transition-transform", collapsed[key] && "-rotate-90")} />
    </button>
  );

  const bizLink = (b: NavBusiness) => {
    const href = `/b/${b.slug}`;
    const on = pathname === href || pathname.startsWith(href + "/");
    return (
      <Link
        key={b.id}
        href={href}
        onClick={onNavigate}
        className={cn(
          "group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
          on ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <BusinessLogo business={b} size="xs" />
        <span className="min-w-0 flex-1 truncate">{b.name}</span>
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", HEALTH_DOT[b.health] ?? "bg-slate-400")} title={HEALTH_TONE[b.health] ? b.health.replace(/_/g, " ") : undefined} />
      </Link>
    );
  };

  return (
    <nav className="flex h-full flex-col" aria-label="Main">
      <Link href="/" onClick={onNavigate} className="flex items-center gap-2.5 px-4 pt-5 pb-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand sheen text-[13px] font-bold text-white shadow-[0_8px_24px_-10px_var(--primary)]">F</span>
        <span className="leading-tight">
          <span className="block text-[14px] font-semibold tracking-tight">Founder OS</span>
          <span className="block text-[10.5px] text-muted-foreground">One founder. One system.</span>
        </span>
      </Link>
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-6">
        {NAV_GROUPS.slice(0, 2).map((g) => (
          <NavGroupView key={g.key} group={g} collapsed={collapsed[g.key]} header={groupHeader(g.key, g.label)} pathname={pathname} counts={counts} onNavigate={onNavigate} />
        ))}
        {groupHeader("mybiz", "My Businesses")}
        {!collapsed.mybiz ? (
          <div className="space-y-0.5">
            {active.map(bizLink)}
            {parked.length ? <div className="px-2.5 pt-2 pb-1 text-[10.5px] text-muted-foreground/70">Parked & future</div> : null}
            {parked.map(bizLink)}
            <Link
              href="/businesses/new"
              onClick={onNavigate}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-md border border-dashed border-border">
                <Plus className="h-3 w-3" />
              </span>
              Add business
            </Link>
          </div>
        ) : null}
        {NAV_GROUPS.slice(2).map((g) => (
          <NavGroupView key={g.key} group={g} collapsed={collapsed[g.key]} header={groupHeader(g.key, g.label)} pathname={pathname} counts={counts} onNavigate={onNavigate} />
        ))}
      </div>
    </nav>
  );
}

function NavGroupView({
  group,
  collapsed,
  header,
  pathname,
  counts,
  onNavigate,
}: {
  group: (typeof NAV_GROUPS)[number];
  collapsed?: boolean;
  header: React.ReactNode;
  pathname: string;
  counts: ShellCounts;
  onNavigate?: () => void;
}) {
  return (
    <div>
      {header}
      {!collapsed ? (
        <div className="space-y-0.5">
          {group.items.map((item) => {
            const on = isActive(pathname, item.href);
            const n = item.badge ? counts[item.badge] : 0;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
                  on ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {on ? <span className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-full bg-brand" /> : null}
                <Icon className={cn("h-4 w-4 shrink-0", on ? "text-primary" : "")} />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {n > 0 ? (
                  <span className={cn("rounded-full px-1.5 text-[10.5px] leading-[18px] tabular-nums", item.badge === "alerts" ? "bg-amber-500/15 text-amber-500" : "bg-muted text-muted-foreground")}>
                    {n > 99 ? "99+" : n}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
