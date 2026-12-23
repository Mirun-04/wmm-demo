import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarClock,
  CalendarRange,
  CheckSquare,
  ClipboardCheck,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GitBranch,
  Home,
  LayoutTemplate,
  ListChecks,
  Lock,
  Plus,
  Receipt,
  ScrollText,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export interface MegaMenuLink {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  category: string;
}

export interface MegaMenuSection {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  categories: string[];
  links: MegaMenuLink[];
  featured: {
    eyebrow: string;
    metricKey: "events-risk" | "tasks-overdue" | "gross-profit" | "vendors-alert" | "docs-count" | "users-count";
    href: string;
    cta: string;
    statusTone?: "ontrack" | "attention" | "overdue" | "default";
    financial?: boolean;
  };
  quickLinks: { label: string; href: string }[];
}

export const MEGA_MENU_SECTIONS: MegaMenuSection[] = [
  {
    id: "events",
    label: "Events",
    href: "/events",
    icon: CalendarRange,
    categories: ["Planning", "Governance"],
    links: [
      {
        title: "All events",
        description: "List, Kanban, and Gantt views linked by event_code.",
        href: "/events",
        icon: CalendarRange,
        category: "Planning",
      },
      {
        title: "Create event",
        description: "Format-adaptive form for In-person, Virtual, or Hybrid.",
        href: "/events/new",
        icon: Plus,
        category: "Planning",
      },
      {
        title: "New from template",
        description: "4-step setup with pre-seeded tasks and budget lines.",
        href: "/events/new-from-template",
        icon: LayoutTemplate,
        category: "Governance",
      },
      {
        title: "Schedule conflicts",
        description: "Detect overlapping producers and shared vendors.",
        href: "/events/conflicts",
        icon: AlertTriangle,
        category: "Governance",
      },
    ],
    featured: {
      eyebrow: "Attention needed",
      metricKey: "events-risk",
      href: "/events/conflicts",
      cta: "Open conflicts",
      statusTone: "overdue",
    },
    quickLinks: [
      { label: "New event", href: "/events/new" },
      { label: "From template", href: "/events/new-from-template" },
      { label: "Conflicts", href: "/events/conflicts" },
    ],
  },
  {
    id: "tasks",
    label: "Tasks",
    href: "/tasks",
    icon: CheckSquare,
    categories: ["Views", "Queue"],
    links: [
      {
        title: "Task list",
        description: "Sortable table with workstream, priority, and blockers.",
        href: "/tasks",
        icon: ListChecks,
        category: "Views",
      },
      {
        title: "Kanban board",
        description: "Five status columns with drag-and-drop updates.",
        href: "/tasks?view=kanban",
        icon: FolderKanban,
        category: "Views",
      },
      {
        title: "Timeline Gantt",
        description: "Dependencies, milestones, and Today marker.",
        href: "/tasks?view=gantt",
        icon: CalendarClock,
        category: "Queue",
      },
      {
        title: "My items",
        description: "Deliverables assigned directly to your account.",
        href: "/tasks?scope=mine",
        icon: UserCheck,
        category: "Queue",
      },
    ],
    featured: {
      eyebrow: "Execution health",
      metricKey: "tasks-overdue",
      href: "/tasks?filter=overdue-blocked",
      cta: "Review tasks",
      statusTone: "attention",
    },
    quickLinks: [
      { label: "All tasks", href: "/tasks" },
      { label: "Kanban", href: "/tasks?view=kanban" },
      { label: "Gantt", href: "/tasks?view=gantt" },
    ],
  },
  {
    id: "budget",
    label: "Budget",
    href: "/budget",
    icon: Wallet,
    categories: ["Tracking", "Approvals"],
    links: [
      {
        title: "Budget tracker",
        description: "Editable INR lines rolled up by single source math.",
        href: "/budget",
        icon: FileSpreadsheet,
        category: "Tracking",
      },
      {
        title: "PO approvals",
        description: "Finance Approve / Reject workflow on PO lines.",
        href: "/budget?tab=pos",
        icon: ClipboardCheck,
        category: "Approvals",
      },
      {
        title: "Invoices",
        description: "Track payment statuses across active events.",
        href: "/budget?tab=invoices",
        icon: Receipt,
        category: "Approvals",
      },
      {
        title: "Variance check",
        description: "Compare approved ceilings against committed and actual.",
        href: "/budget?tab=variances",
        icon: TrendingUp,
        category: "Tracking",
      },
    ],
    featured: {
      eyebrow: "Portfolio Gross Profit",
      metricKey: "gross-profit",
      href: "/budget",
      cta: "Open tracker",
      statusTone: "ontrack",
      financial: true,
    },
    quickLinks: [
      { label: "Tracker", href: "/budget" },
      { label: "Pending POs", href: "/budget?tab=pos" },
      { label: "Variances", href: "/budget?tab=variances" },
    ],
  },
  {
    id: "vendors",
    label: "Vendors",
    href: "/vendors",
    icon: Building2,
    categories: ["Directory", "Readiness"],
    links: [
      {
        title: "Vendor directory",
        description: "Contacts, quotes, negotiated prices, and formats.",
        href: "/vendors?view=directory",
        icon: Building2,
        category: "Directory",
      },
      {
        title: "Event links",
        description: "Inspect vendors assigned to each event_code.",
        href: "/vendors?view=links",
        icon: GitBranch,
        category: "Directory",
      },
      {
        title: "Contract & NDA status",
        description: "Flag missing, pending, or expired agreements.",
        href: "/vendors?view=contracts",
        icon: FileCheck2,
        category: "Readiness",
      },
      {
        title: "Backup & notes",
        description: "Contingency partners and delivery notes.",
        href: "/vendors?view=notes",
        icon: Activity,
        category: "Readiness",
      },
    ],
    featured: {
      eyebrow: "Agreement alerts",
      metricKey: "vendors-alert",
      href: "/vendors?view=contracts",
      cta: "Review vendors",
      statusTone: "attention",
    },
    quickLinks: [
      { label: "All vendors", href: "/vendors?view=directory" },
      { label: "Missing NDA", href: "/vendors?view=contracts" },
      { label: "Event links", href: "/vendors?view=links" },
    ],
  },
  {
    id: "documents",
    label: "Documents",
    href: "/documents",
    icon: FileText,
    categories: ["Vault", "Agreements"],
    links: [
      {
        title: "PO vault",
        description: "Client POs, SOWs, quotes, invoices, and reports.",
        href: "/documents",
        icon: ClipboardCheck,
        category: "Vault",
      },
      {
        title: "Client POs",
        description: "Signed authorizations unlocking Live / Executing.",
        href: "/documents?type=Client%20PO",
        icon: FileCheck2,
        category: "Agreements",
      },
      {
        title: "Invoices",
        description: "Vendor bills paired with budget line items.",
        href: "/documents?type=Invoice",
        icon: Receipt,
        category: "Vault",
      },
      {
        title: "Upload document",
        description: "PDF, DOCX, XLSX, or PNG up to 25 MB.",
        href: "/documents?upload=1",
        icon: FilePlus2,
        category: "Agreements",
      },
    ],
    featured: {
      eyebrow: "Vault library",
      metricKey: "docs-count",
      href: "/documents",
      cta: "Open vault",
      statusTone: "default",
    },
    quickLinks: [
      { label: "Client PO", href: "/documents?type=Client%20PO" },
      { label: "SOW", href: "/documents?type=SOW" },
      { label: "Reports", href: "/documents?type=Post-Event%20Report" },
    ],
  },
  {
    id: "admin",
    label: "Admin",
    href: "/admin/users",
    icon: ShieldCheck,
    adminOnly: true,
    categories: ["Access", "Automation", "Governance"],
    links: [
      {
        title: "Users & roles",
        description: "Invite users, change roles, inspect last login.",
        href: "/admin/users",
        icon: Users,
        category: "Access",
      },
      {
        title: "Roles & permissions",
        description: "Create custom roles, toggle permissions, view members.",
        href: "/admin/roles",
        icon: ShieldCheck,
        category: "Access",
      },
      {
        title: "Workflow rules",
        description: "Configure live When / If / Then automation rules.",
        href: "/admin/workflows",
        icon: Workflow,
        category: "Automation",
      },
      {
        title: "Event templates",
        description: "Maintain relative T-day tasks and budget presets.",
        href: "/admin/templates",
        icon: LayoutTemplate,
        category: "Automation",
      },
      {
        title: "Clients",
        description: "Client billing, shipping, GST, and contact directory.",
        href: "/admin/clients",
        icon: Building2,
        category: "Access",
      },
      {
        title: "Event types",
        description: "Store-managed event types for Create Event.",
        href: "/admin/event-types",
        icon: ListChecks,
        category: "Automation",
      },
      {
        title: "Workstreams",
        description: "Store-managed task and template workstreams.",
        href: "/admin/workstreams",
        icon: CheckSquare,
        category: "Automation",
      },
      {
        title: "Vendor types",
        description: "Store-managed vendor categories with inline + Add.",
        href: "/admin/vendor-types",
        icon: Building2,
        category: "Automation",
      },
      {
        title: "Approvals",
        description: "Review pending budget PO/invoices and event closure requests.",
        href: "/admin/approvals",
        icon: ClipboardCheck,
        category: "Governance",
      },
      {
        title: "Grievance",
        description: "Table of all rejected event-closure requests and reasons.",
        href: "/admin/grievance",
        icon: AlertTriangle,
        category: "Governance",
      },
      {
        title: "Audit log",
        description: "UTC trail of logins, OTP failures, and changes.",
        href: "/admin/audit",
        icon: ScrollText,
        category: "Access",
      },
    ],
    featured: {
      eyebrow: "Workspace access",
      metricKey: "users-count",
      href: "/admin/users",
      cta: "Manage users",
      statusTone: "default",
    },
    quickLinks: [
      { label: "Users", href: "/admin/users" },
      { label: "Workflows", href: "/admin/workflows" },
      { label: "Audit log", href: "/admin/audit" },
    ],
  },
];

export const MOBILE_PRIMARY_TABS: NavItem[] = [
  { label: "Home", href: "/home", icon: Home },
  { label: "Events", href: "/events", icon: CalendarRange },
  { label: "Tasks", href: "/tasks", icon: CheckSquare },
  { label: "Budget", href: "/budget", icon: Wallet },
];

export const DEMO_JUMP_PAGES: { group: string; label: string; href: string }[] = [
  { group: "Auth", label: "Login", href: "/login" },
  { group: "Auth", label: "Verify OTP", href: "/verify" },
  { group: "Auth", label: "Locked", href: "/locked" },
  { group: "Auth", label: "Deactivated", href: "/deactivated" },
  { group: "Auth", label: "Welcome (Invited)", href: "/welcome" },
  { group: "Core", label: "Home", href: "/home" },
  { group: "Core", label: "Events", href: "/events" },
  { group: "Core", label: "New Event", href: "/events/new" },
  { group: "Core", label: "New From Template", href: "/events/new-from-template" },
  { group: "Core", label: "Schedule Conflicts", href: "/events/conflicts" },
  { group: "Core", label: "Grievance", href: "/grievance" },
  { group: "Core", label: "Tasks", href: "/tasks" },
  { group: "Core", label: "Budget", href: "/budget" },
  { group: "Core", label: "Vendors", href: "/vendors" },
  { group: "Core", label: "Documents", href: "/documents" },
  { group: "Core", label: "Notifications", href: "/notifications" },
  { group: "Core", label: "Profile", href: "/profile" },
  { group: "Admin", label: "Users", href: "/admin/users" },
  { group: "Admin", label: "Roles", href: "/admin/roles" },
  { group: "Admin", label: "Clients", href: "/admin/clients" },
  { group: "Admin", label: "Event Types", href: "/admin/event-types" },
  { group: "Admin", label: "Workstreams", href: "/admin/workstreams" },
  { group: "Admin", label: "Vendor Types", href: "/admin/vendor-types" },
  { group: "Admin", label: "Approvals", href: "/admin/approvals" },
  { group: "Admin", label: "Grievance", href: "/admin/grievance" },
  { group: "Admin", label: "Workflows", href: "/admin/workflows" },
  { group: "Admin", label: "Templates", href: "/admin/templates" },
  { group: "Admin", label: "Audit Log", href: "/admin/audit" },
];

export { Lock };
