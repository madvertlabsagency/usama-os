"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Inbox, Moon, Plus, Search } from "lucide-react";
import { BusinessLogo } from "@/components/biz/logo";
import type { NavBusiness } from "@/lib/domain/nav";
import { ALL_NAV_ITEMS } from "./nav-config";

type SearchHit = { type: string; id: string; title: string; subtitle?: string | null; href: string };

const itemCls =
  "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-foreground outline-none data-[selected=true]:bg-accent aria-selected:bg-accent [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-muted-foreground";

export function CommandPalette({
  open,
  onOpenChange,
  businesses,
  onQuickAdd,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  businesses: NavBusiness[];
  onQuickAdd: (mode: "task" | "dump") => void;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [hits, setHits] = React.useState<SearchHit[]>([]);
  const [searching, setSearching] = React.useState(false);

  React.useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  React.useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (res.ok) setHits((await res.json()).results ?? []);
      } catch {
        /* aborted or offline: keep the local results */
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="Command palette"
      shouldFilter={true}
      overlayClassName="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
      contentClassName="glass-solid fixed top-[12vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl"
    >
      <div className="flex items-center gap-2 border-b border-border px-4">
        <Search className="h-4 w-4 text-muted-foreground" />
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Search everything or jump to…"
          className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      <Command.List className="max-h-[60vh] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">{searching ? "Searching…" : "No results."}</Command.Empty>
        {hits.length ? (
          <Command.Group heading="Results" className="text-[11px] text-muted-foreground [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5">
            {hits.map((h) => (
              <Command.Item key={h.type + h.id} value={`${h.title} ${h.subtitle ?? ""} ${h.type} ${h.id}`} onSelect={() => go(h.href)} className={itemCls}>
                <span className="rounded border border-border px-1 text-[10px] text-muted-foreground uppercase">{h.type}</span>
                <span className="min-w-0 flex-1 truncate">{h.title}</span>
                {h.subtitle ? <span className="truncate text-xs text-muted-foreground">{h.subtitle}</span> : null}
              </Command.Item>
            ))}
          </Command.Group>
        ) : null}
        <Command.Group heading="Actions" className="text-[11px] text-muted-foreground [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5">
          <Command.Item className={itemCls} onSelect={() => { onOpenChange(false); onQuickAdd("task"); }}>
            <Plus /> New task
          </Command.Item>
          <Command.Item className={itemCls} onSelect={() => { onOpenChange(false); onQuickAdd("dump"); }}>
            <Inbox /> Brain dump to Inbox
          </Command.Item>
          <Command.Item className={itemCls} onSelect={() => go("/businesses/new")}>
            <Plus /> Add a business
          </Command.Item>
          <Command.Item
            className={itemCls}
            onSelect={() => {
              const dark = !document.documentElement.classList.contains("dark");
              document.documentElement.classList.toggle("dark", dark);
              document.documentElement.style.colorScheme = dark ? "dark" : "light";
              try {
                localStorage.setItem("fos-theme", dark ? "dark" : "light");
              } catch {}
              onOpenChange(false);
            }}
          >
            <Moon /> Toggle dark / light
          </Command.Item>
        </Command.Group>
        <Command.Group heading="Businesses" className="text-[11px] text-muted-foreground [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5">
          {businesses.map((b) => (
            <Command.Item key={b.id} value={`business ${b.name} ${b.shortName ?? ""}`} onSelect={() => go(`/b/${b.slug}`)} className={itemCls}>
              <BusinessLogo business={b} size="xs" />
              {b.name}
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading="Go to" className="text-[11px] text-muted-foreground [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5">
          {ALL_NAV_ITEMS.map((i) => {
            const Icon = i.icon;
            return (
              <Command.Item key={i.href} value={`go ${i.label}`} onSelect={() => go(i.href)} className={itemCls}>
                <Icon /> {i.label}
              </Command.Item>
            );
          })}
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}
