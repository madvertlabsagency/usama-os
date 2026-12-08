"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import * as D from "@radix-ui/react-dialog";
import { Bell, Bot, Inbox, LayoutDashboard, ListChecks, LogOut, Menu, Plus, Search, Settings, Sun, X } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Kbd } from "@/components/ui/misc";
import type { NavBusiness, ShellCounts } from "@/lib/domain/nav";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./command-palette";
import { QuickAdd } from "./quick-add";
import { ShellContext, type QuickAddDefaults } from "./shell-context";
import { Sidebar } from "./sidebar";
import { ThemeToggle } from "./theme-toggle";
import { InstallAppButton } from "@/components/pwa/pwa";
import { TaskSheet } from "@/components/tasks/task-sheet";

function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

export function AppShell({
  user,
  businesses,
  counts,
  children,
}: {
  user: { name: string; email: string };
  businesses: NavBusiness[];
  counts: ShellCounts;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileNav, setMobileNav] = React.useState(false);
  const [palette, setPalette] = React.useState(false);
  const [quick, setQuick] = React.useState(false);
  const [quickDefaults, setQuickDefaults] = React.useState<QuickAddDefaults>({});
  const [taskId, setTaskId] = React.useState<string | null>(null);

  const openQuickAdd = React.useCallback((d: QuickAddDefaults = {}) => {
    setQuickDefaults(d);
    setQuick(true);
  }, []);
  const ctx = React.useMemo(() => ({ openQuickAdd, openPalette: () => setPalette(true), openTask: (id: string) => setTaskId(id) }), [openQuickAdd]);
  // Deep link from search: /tasks?task=<id> opens the task editor.
  const linkedTask = useSearchParams().get("task");
  React.useEffect(() => {
    if (linkedTask && /^[0-9a-f-]{36}$/i.test(linkedTask)) setTaskId(linkedTask);
  }, [linkedTask]);

  React.useEffect(() => setMobileNav(false), [pathname]);
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e) && e.key.toLowerCase() === "q") {
        e.preventDefault();
        openQuickAdd({});
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e) && e.key === "/") {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openQuickAdd]);

  const firstName = user.name.split(" ")[0] || "Founder";

  return (
    <ShellContext.Provider value={ctx}>
      <div className="min-h-dvh">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border bg-sidebar backdrop-blur-2xl lg:block">
          <Sidebar businesses={businesses} counts={counts} />
        </aside>

        <D.Root open={mobileNav} onOpenChange={setMobileNav}>
          <D.Portal>
            <D.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden" />
            <D.Content className="glass-solid fixed inset-y-0 left-0 z-50 w-[84vw] max-w-xs animate-in lg:hidden" aria-describedby={undefined}>
              <D.Title className="sr-only">Navigation</D.Title>
              <D.Close className="absolute top-4 right-3 rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Close menu">
                <X className="h-4 w-4" />
              </D.Close>
              <Sidebar businesses={businesses} counts={counts} onNavigate={() => setMobileNav(false)} />
            </D.Content>
          </D.Portal>
        </D.Root>

        <div className="lg:pl-64">
          <header className="sticky top-0 z-20 border-b border-border bg-background/70 backdrop-blur-xl">
            <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-2 px-3 sm:px-6 lg:px-8">
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={() => setMobileNav(true)}>
                <Menu />
              </Button>
              <button
                type="button"
                onClick={() => setPalette(true)}
                className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-card px-3 text-left text-[13px] text-muted-foreground transition-colors hover:text-foreground sm:max-w-md"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span className="truncate">Search or jump to…</span>
                <span className="ml-auto hidden sm:inline">
                  <Kbd>Ctrl K</Kbd>
                </span>
              </button>
              <div className="ml-auto flex items-center gap-1">
                <Button size="sm" className="hidden sm:inline-flex" onClick={() => openQuickAdd({})}>
                  <Plus /> Quick add
                </Button>
                <Link href="/ai" className="hidden sm:block">
                  <Button variant="ghost" size="icon" aria-label="AI Chief of Staff">
                    <Bot />
                  </Button>
                </Link>
                <Link href="/notifications" className="relative" aria-label={`Notifications${counts.notifications ? ` (${counts.notifications} unread)` : ""}`}>
                  <Button variant="ghost" size="icon" tabIndex={-1}>
                    <Bell />
                  </Button>
                  {counts.notifications ? <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-brand ring-2 ring-background" /> : null}
                </Link>
                <InstallAppButton compact />
                <ThemeToggle />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-brand text-[12px] font-semibold text-white" aria-label="Account menu">
                      {firstName[0]?.toUpperCase()}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                      <Link href="/settings">
                        <Settings /> Settings
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => void logoutAction()}>
                      <LogOut /> Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>
          <main className="mx-auto max-w-[1440px] px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-12">{children}</main>
        </div>

        {/* Mobile bottom navigation */}
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/80 backdrop-blur-xl lg:hidden" aria-label="Quick">
          <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center">
            {[
              { href: "/", label: "Home", icon: LayoutDashboard },
              { href: "/today", label: "Today", icon: Sun },
              null,
              { href: "/tasks", label: "Tasks", icon: ListChecks },
              { href: "/inbox", label: "Inbox", icon: Inbox },
            ].map((item, i) =>
              item ? (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn("flex flex-col items-center gap-0.5 text-[10.5px]", (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)) ? "text-primary" : "text-muted-foreground")}
                >
                  <item.icon className="h-5 w-5" />
                  {item.label}
                </Link>
              ) : (
                <div key={i} className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => openQuickAdd({})}
                    aria-label="Quick add"
                    className="-mt-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white shadow-[0_10px_30px_-8px_var(--primary)]"
                  >
                    <Plus className="h-6 w-6" />
                  </button>
                </div>
              ),
            )}
          </div>
        </nav>

        <CommandPalette open={palette} onOpenChange={setPalette} businesses={businesses} onQuickAdd={(mode) => openQuickAdd({ mode })} />
        <QuickAdd open={quick} onOpenChange={setQuick} defaults={quickDefaults} businesses={businesses} />
        <TaskSheet id={taskId} onClose={() => setTaskId(null)} businesses={businesses} />
      </div>
    </ShellContext.Provider>
  );
}
