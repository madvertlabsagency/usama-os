import {
  Activity,
  Bell,
  BookOpen,
  Bot,
  Brain,
  Briefcase,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarRange,
  ClipboardCheck,
  Clock,
  Compass,
  Database,
  Flag,
  FolderKanban,
  GraduationCap,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  Library,
  Lightbulb,
  ListChecks,
  Mountain,
  NotebookPen,
  Plug,
  Radar,
  RotateCcw,
  Scale,
  Settings,
  Sparkles,
  Sun,
  Target,
  Telescope,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; badge?: "inbox" | "alerts" | "notifications" | "today" };
export type NavGroup = { key: string; label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    key: "command",
    label: "Command Center",
    items: [
      { href: "/", label: "Executive Dashboard", icon: LayoutDashboard },
      { href: "/today", label: "Today's Execution", icon: Sun, badge: "today" },
      { href: "/week", label: "Weekly Planner", icon: CalendarRange },
      { href: "/inbox", label: "Inbox", icon: Inbox, badge: "inbox" },
      { href: "/calendar", label: "Calendar", icon: Calendar },
    ],
  },
  {
    key: "intelligence",
    label: "Intelligence",
    items: [
      { href: "/vision", label: "Vision Board", icon: Mountain },
      { href: "/pulse", label: "Business Pulse", icon: Activity },
      { href: "/alerts", label: "Neglect Alerts", icon: Radar, badge: "alerts" },
      { href: "/momentum", label: "Momentum", icon: TrendingUp },
      { href: "/opportunities", label: "Opportunity Inbox", icon: Telescope },
      { href: "/memory", label: "Strategic Memory", icon: Brain },
    ],
  },
  {
    key: "business",
    label: "Business Management",
    items: [
      { href: "/businesses", label: "All Businesses", icon: Building2 },
      { href: "/projects", label: "Master Projects", icon: FolderKanban },
      { href: "/tasks", label: "Master Tasks", icon: ListChecks },
      { href: "/goals", label: "Goals & Targets", icon: Target },
      { href: "/milestones", label: "Milestones", icon: Flag },
      { href: "/team", label: "Team & Delegation", icon: Users },
      { href: "/finance", label: "Financial Management", icon: Wallet },
      { href: "/sops", label: "SOPs & Systems", icon: Wrench },
    ],
  },
  {
    key: "mission90",
    label: "Mission 90",
    items: [
      { href: "/learning", label: "Learning Dashboard", icon: GraduationCap },
      { href: "/learning/courses", label: "Course Academy", icon: BookOpen },
      { href: "/learning/concepts", label: "Concept Vault", icon: Library },
      { href: "/learning/implementation", label: "Practical Implementation", icon: Sparkles },
      { href: "/learning/revision", label: "Revision & Testing", icon: RotateCcw },
      { href: "/learning/portfolio", label: "Portfolio", icon: Briefcase },
    ],
  },
  {
    key: "founder",
    label: "Founder Management",
    items: [
      { href: "/ai", label: "AI Chief of Staff", icon: Bot },
      { href: "/reviews/weekly", label: "Weekly Reviews", icon: ClipboardCheck },
      { href: "/reviews/monthly", label: "Monthly Reviews", icon: CalendarCheck },
      { href: "/time", label: "Time Analytics", icon: Clock },
      { href: "/decisions", label: "Decision Log", icon: Scale },
      { href: "/ideas", label: "Ideas & Future Ventures", icon: Lightbulb },
      { href: "/journal", label: "Founder Journal", icon: NotebookPen },
      { href: "/vision/areas", label: "Vision 2027", icon: Compass },
    ],
  },
  {
    key: "system",
    label: "System",
    items: [
      { href: "/notifications", label: "Notifications", icon: Bell, badge: "notifications" },
      { href: "/settings", label: "Settings", icon: Settings },
      { href: "/settings/logos", label: "Brand Logos", icon: ImageIcon },
      { href: "/settings/data", label: "Data Management", icon: Database },
      { href: "/settings/integrations", label: "Integrations", icon: Plug },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/settings" || href === "/learning") return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}
