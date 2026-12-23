"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { EVENT_TYPES, VENDOR_TYPES, WORKSTREAMS } from "@/lib/constants";
import {
  SEED_AUDIT_LOG,
  SEED_BUDGET_LINES,
  SEED_CLIENTS,
  SEED_DOCUMENTS,
  SEED_EVENTS,
  SEED_NOTIFICATIONS,
  SEED_TASKS,
  SEED_TEMPLATES,
  SEED_USERS,
  SEED_VENDORS,
  SEED_WORKFLOW_RULES,
} from "@/mock/data";
import {
  calculateBudgetLine,
  calculateEventFinancials,
  checkEventCostLimit,
  decorateEventForRole,
  formatINR,
  sanitizeVendorForRole,
} from "@/mock/financials";
import {
  canAccessAdmin,
  canApproveFinanceLines,
  canApproveFinalClosure,
  canEditBudgetCeiling,
  canEditBudgetLineField,
  canEditRevenue,
  canFullEditBudgetLines,
  canReviewClosureRequests,
  canViewFinancials,
  syncRolesRegistry,
} from "@/lib/rbac";
import type {
  AuditAction,
  AuditLogEntry,
  BudgetLineRecord,
  ClientRecord,
  ClosureRequestRecord,
  ConflictItem,
  ConflictResolution,
  DocumentRecord,
  EventRecord,
  EventTemplate,
  EventWithFinancials,
  FilterState,
  NotificationItem,
  NotificationPreferences,
  OtpSessionState,
  RoleName,
  RolePermissions,
  RoleRecord,
  SavedFilterView,
  TaskRecord,
  UserProfile,
  VendorRecord,
  WorkflowRule,
} from "@/types";

export const EMPTY_FILTER_STATE: FilterState = {
  search: "",
  quickPill: "All",
  formats: [],
  stagesOrStatuses: [],
  priorities: [],
  owners: [],
  clients: [],
  paymentStatuses: [],
  datePreset: "all",
  dateFrom: "",
  dateTo: "",
};

const STORAGE_KEY = "wmm-prototype-store-v1";
const OTP_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_REQUESTS = 3;
let auditSequence = 0;

function nowUtcIso(): string {
  return new Date().toISOString();
}

function datesOverlapDays(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): number {
  const s1 = new Date(`${aStart}T00:00:00Z`).getTime();
  const e1 = new Date(`${aEnd}T00:00:00Z`).getTime();
  const s2 = new Date(`${bStart}T00:00:00Z`).getTime();
  const e2 = new Date(`${bEnd}T00:00:00Z`).getTime();
  const start = Math.max(s1, s2);
  const end = Math.min(e1, e2);
  if (end < start) return 0;
  return Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1;
}

function isActiveEvent(event: EventRecord): boolean {
  return event.stage !== "Completed" && event.stage !== "Cancelled";
}

export interface EventComment {
  id: string;
  event_id: string;
  author_id: string;
  body: string;
  mentions: string[];
  created_at_utc: string;
}

interface WmmStoreState {
  // Hydration marker
  hasHydrated: boolean;
  setHasHydrated: (value: boolean) => void;

  // Auth & demo session
  isAuthenticated: boolean;
  currentUserId: string | null;
  originalAdminUserId: string | null;
  demoRoleOverride: RoleName | null;
  otpSession: OtpSessionState;
  lastLockedReason: "attempts" | "expired" | null;

  // Domain records
  users: UserProfile[];
  events: EventRecord[];
  tasks: TaskRecord[];
  budgetLines: BudgetLineRecord[];
  vendors: VendorRecord[];
  documents: DocumentRecord[];
  notifications: NotificationItem[];
  workflowRules: WorkflowRule[];
  templates: EventTemplate[];
  auditLog: AuditLogEntry[];
  savedFilterViews: SavedFilterView[];
  conflictResolutions: ConflictResolution[];
  notificationPrefs: NotificationPreferences;
  wipCheckedIds: string[];
  eventComments: Record<string, EventComment[]>;
  customWorkstreams: string[];
  workstreams: string[];
  addWorkstream: (name: string) => { ok: boolean; reason?: string; value?: string };
  updateWorkstream: (oldName: string, nextName: string) => { ok: boolean; reason?: string };

  // PATCH 2 store-managed Event Types, Clients, and Add Person
  eventTypes: string[];
  addEventType: (name: string) => { ok: boolean; reason?: string; value?: string };
  updateEventType: (oldName: string, nextName: string) => { ok: boolean; reason?: string };
  vendorTypes: string[];
  addVendorType: (name: string) => { ok: boolean; reason?: string; value?: string };
  updateVendorType: (oldName: string, nextName: string) => { ok: boolean; reason?: string };
  clients: ClientRecord[];
  addClient: (input: Omit<ClientRecord, "id">) => { ok: boolean; reason?: string; client?: ClientRecord };
  updateClient: (id: string, patch: Partial<ClientRecord>) => void;
  updateClientContact: (
    clientId: string,
    patch: { primary_contact_email?: string; primary_contact_phone?: string }
  ) => void;
  addPerson: (
    fullName: string,
    role: "Event Owner / CS Lead" | "Ops / Producer"
  ) => { ok: boolean; reason?: string; user?: UserProfile };

  // PATCH 2 > Events items 12-14 & Roles item 4: pending closure requests & Approver forwarding
  closureRequests: ClosureRequestRecord[];
  submitClosureRequest: (
    eventId: string,
    evidenceFileName: string,
    evidenceFileExt: string,
    note: string
  ) => { ok: boolean; reason?: string; request?: ClosureRequestRecord };
  forwardClosureRequest: (
    requestId: string,
    note?: string
  ) => { ok: boolean; reason?: string };
  approveClosureRequest: (requestId: string) => void;
  rejectClosureRequest: (
    requestId: string,
    reason: string
  ) => { ok: boolean; reason?: string };

  // PATCH 2 > Roles items 2, 3, 5: store-managed roles & JSONB permissions
  roles: RoleRecord[];
  createRole: (
    name: string,
    description: string,
    permissions: RolePermissions
  ) => { ok: boolean; reason?: string; role?: RoleRecord };
  updateRolePermissions: (
    roleId: string,
    patch: { description?: string; permissions: RolePermissions }
  ) => { ok: boolean; reason?: string };
  deleteRole: (roleId: string) => { ok: boolean; reason?: string };
  assignUserToRole: (
    userId: string,
    roleName: RoleName
  ) => { ok: boolean; reason?: string };

  // Shared UI filter state (per scope)
  filtersByScope: Record<
    "events" | "tasks" | "budget" | "vendors" | "documents",
    FilterState
  >;

  // Auth actions
  requestOtpCode: (
    email: string,
    keepSignedIn: boolean,
    role?: RoleName
  ) => { ok: boolean; rateLimited?: boolean };
  verifyOtpCode: (
    code: string
  ) => {
    ok: boolean;
    outcome:
      | "authenticated"
      | "welcome"
      | "deactivated"
      | "invalid"
      | "locked";
    attemptsLeft: number;
  };
  resendOtpCode: () => { ok: boolean; rateLimited?: boolean };
  completeWelcome: (fullName: string) => void;
  signOut: () => void;
  setDemoRole: (role: RoleName) => void;
  switchDemoUser: (
    targetUserId: string | null,
    targetRole: RoleName
  ) => { ok: boolean; reason?: string };
  returnToSuperAdmin: () => void;

  // Filter actions
  setScopeFilter: (
    scope: keyof WmmStoreState["filtersByScope"],
    patch: Partial<FilterState>
  ) => void;
  clearScopeFilters: (scope: keyof WmmStoreState["filtersByScope"]) => void;
  saveFilterView: (
    scope: SavedFilterView["scope"],
    name: string,
    filters: FilterState
  ) => void;
  deleteSavedFilterView: (id: string) => void;

  // Audit & notifications
  appendAudit: (action: AuditAction, target: string, actorOverride?: { name: string; role: RoleName | "Anonymous" }) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  addNotification: (item: Omit<NotificationItem, "id" | "created_at_utc" | "read">) => void;
  toggleNotificationPref: (key: keyof NotificationPreferences) => void;

  // Quick WIP / task / doc actions for shell FAB & Part 1 sanity
  logQuickTaskUpdate: (taskId: string, note: string) => void;
  addQuickComment: (taskId: string, body: string) => void;
  addDocument: (doc: Omit<DocumentRecord, "id" | "uploaded_at_utc">) => DocumentRecord;
  toggleWipCheck: (id: string) => void;

  // Events CRUD & conflict actions (Part 2 — Events)
  createEvent: (
    eventInput: Omit<EventRecord, "id" | "event_code"> & { event_code?: string },
    options?: {
      initialBudgetINR?: number;
      initialRevenueINR?: number;
      seededTasks?: Array<{
        title: string;
        workstream: TaskRecord["workstream"];
        due_date: string;
        start_date: string;
        priority: TaskRecord["priority"];
      }>;
      seededBudgetLines?: Array<{
        line_type: BudgetLineRecord["line_type"];
        category: BudgetLineRecord["category"];
        description: string;
        estimate_inr: number;
      }>;
    }
  ) => EventRecord;
  updateEvent: (
    id: string,
    patch: Partial<EventRecord>,
    options?: { initialBudgetINR?: number; initialRevenueINR?: number }
  ) => { ok: boolean; blocked?: boolean; reason?: string };
  closeEvent: (id: string) => void;
  reopenEvent: (id: string) => void;
  deleteEvent: (id: string) => void;
  reassignConflictProducer: (eventId: string, newProducerId: string) => void;
  reassignConflictVendor: (
    eventId: string,
    oldVendorId: string,
    newVendorId: string
  ) => void;
  setConflictKeepBoth: (conflictKey: string, keepBoth: boolean) => void;
  addEventComment: (eventId: string, body: string) => { mentionedNames: string[] };

  // Batch A: Tasks, Budget, Vendors, Documents actions
  createTask: (input: Omit<TaskRecord, "id" | "comments">) => TaskRecord;
  updateTask: (
    id: string,
    patch: Partial<TaskRecord>
  ) => { ok: boolean; reason?: string };
  addTaskComment: (
    taskId: string,
    body: string,
    attachments?: TaskRecord["comments"][number]["attachments"]
  ) => { mentionedNames: string[] };
  createBudgetLine: (
    input: Omit<BudgetLineRecord, "id">
  ) => BudgetLineRecord | null;
  updateBudgetLine: (
    id: string,
    patch: Partial<BudgetLineRecord>
  ) => {
    overBudgetByINR: number;
    eventCode: string;
    updated: boolean;
    blocked?: boolean;
    reason?: string;
  };
  approveBudgetLine: (id: string) => void;
  rejectBudgetLine: (id: string) => void;
  deleteBudgetLine: (id: string) => BudgetLineRecord | null;
  restoreBudgetLine: (line: BudgetLineRecord) => void;
  createVendor: (input: Omit<VendorRecord, "id">) => VendorRecord;
  updateVendor: (id: string, patch: Partial<VendorRecord>) => void;
  linkVendorToEvent: (vendorId: string, eventId: string) => void;
  unlinkVendorFromEvent: (vendorId: string, eventId: string) => void;
  deleteDocument: (id: string) => DocumentRecord | null;
  restoreDocument: (doc: DocumentRecord) => void;

  // Admin actions (Super Admin only)
  inviteUser: (fullName: string, email: string, role: RoleName) => UserProfile | null;
  changeUserRole: (userId: string, nextRole: RoleName) => void;
  deactivateUser: (userId: string) => void;
  toggleWorkflowRule: (id: string) => void;
  saveWorkflowRule: (rule: Omit<WorkflowRule, "id"> & { id?: string }) => WorkflowRule;
  deleteWorkflowRule: (id: string) => void;
  saveTemplate: (tpl: Omit<EventTemplate, "id"> & { id?: string }) => EventTemplate;
  deleteTemplate: (id: string) => void;

  // Reset
  resetData: () => void;
}

const DEFAULT_PREFS: NotificationPreferences = {
  in_app: true,
  email: true,
  task_assignment: true,
  due_in_48h: true,
  mentions: true,
  budget_alerts: true,
  weekly_wip_digest: true,
};

const DEFAULT_ROLES: RoleRecord[] = [
  {
    id: "role-super-admin",
    name: "Super Admin",
    description: "Full access including Admin menu, workflows, roles, and delete.",
    is_system: true,
    permissions: {
      pages: {
        home: true,
        events: true,
        tasks: true,
        budget: true,
        vendors: true,
        documents: true,
        grievance: true,
        admin: true,
      },
      actions: {
        view_financials: true,
        edit_events: true,
        edit_tasks: true,
        edit_budget: true,
        approve_finance_lines: true,
        review_closure_requests: true,
        delete_records: true,
      },
    },
  },
  {
    id: "role-event-owner",
    name: "Event Owner / CS Lead",
    description: "Creates and edits events, estimates, revenue, and tasks.",
    is_system: true,
    permissions: {
      pages: {
        home: true,
        events: true,
        tasks: true,
        budget: true,
        vendors: true,
        documents: true,
        grievance: true,
        admin: false,
      },
      actions: {
        view_financials: true,
        edit_events: true,
        edit_tasks: true,
        edit_budget: true,
        approve_finance_lines: false,
        review_closure_requests: false,
        delete_records: false,
      },
    },
  },
  {
    id: "role-ops-producer",
    name: "Ops / Producer",
    description: "Manages tasks, execution, and vendors; no revenue edits.",
    is_system: true,
    permissions: {
      pages: {
        home: true,
        events: true,
        tasks: true,
        budget: true,
        vendors: true,
        documents: true,
        grievance: true,
        admin: false,
      },
      actions: {
        view_financials: true,
        edit_events: true,
        edit_tasks: true,
        edit_budget: false,
        approve_finance_lines: false,
        review_closure_requests: false,
        delete_records: false,
      },
    },
  },
  {
    id: "role-finance",
    name: "Finance",
    description: "Approves or rejects PO/invoice lines; full budget edit; tasks read-only.",
    is_system: true,
    permissions: {
      pages: {
        home: true,
        events: true,
        tasks: true,
        budget: true,
        vendors: true,
        documents: true,
        grievance: true,
        admin: false,
      },
      actions: {
        view_financials: true,
        edit_events: false,
        edit_tasks: false,
        edit_budget: true,
        approve_finance_lines: true,
        review_closure_requests: false,
        delete_records: false,
      },
    },
  },
  {
    id: "role-approver",
    name: "Approver",
    description: "Assigned items only, no financial values; approves/forwards closure requests to Super Admin.",
    is_system: true,
    permissions: {
      pages: {
        home: true,
        events: true,
        tasks: true,
        budget: false,
        vendors: true,
        documents: true,
        grievance: true,
        admin: false,
      },
      actions: {
        view_financials: false,
        edit_events: false,
        edit_tasks: false,
        edit_budget: false,
        approve_finance_lines: false,
        review_closure_requests: true,
        delete_records: false,
      },
    },
  },
];

syncRolesRegistry(DEFAULT_ROLES);

function createInitialData() {
  return {
    users: structuredClone(SEED_USERS),
    events: structuredClone(SEED_EVENTS),
    tasks: structuredClone(SEED_TASKS),
    budgetLines: structuredClone(SEED_BUDGET_LINES),
    vendors: structuredClone(SEED_VENDORS),
    documents: structuredClone(SEED_DOCUMENTS),
    notifications: structuredClone(SEED_NOTIFICATIONS),
    workflowRules: structuredClone(SEED_WORKFLOW_RULES),
    templates: structuredClone(SEED_TEMPLATES),
    auditLog: structuredClone(SEED_AUDIT_LOG),
    savedFilterViews: [] as SavedFilterView[],
    conflictResolutions: [] as ConflictResolution[],
    notificationPrefs: { ...DEFAULT_PREFS },
    wipCheckedIds: [] as string[],
    customWorkstreams: [] as string[],
    workstreams: WORKSTREAMS.filter((w) => w !== "Other") as string[],
    eventTypes: [...EVENT_TYPES] as string[],
    vendorTypes: VENDOR_TYPES.filter((t) => t !== "Other") as string[],
    clients: structuredClone(SEED_CLIENTS),
    closureRequests: [] as ClosureRequestRecord[],
    roles: structuredClone(DEFAULT_ROLES),
    eventComments: {
      "evt-001": [
        {
          id: "ecmt-001",
          event_id: "evt-001",
          author_id: "usr-rohan",
          body: "Client confirmed keynote blackout timings. @Divya Rao please double-check backstage lighting cues.",
          mentions: ["usr-divya"],
          created_at_utc: "2026-12-18T11:20:00Z",
        },
      ],
    } as Record<string, EventComment[]>,
    filtersByScope: {
      events: { ...EMPTY_FILTER_STATE },
      tasks: { ...EMPTY_FILTER_STATE },
      budget: { ...EMPTY_FILTER_STATE },
      vendors: { ...EMPTY_FILTER_STATE },
      documents: { ...EMPTY_FILTER_STATE },
    },
  };
}

function getEffectiveUser(state: WmmStoreState): UserProfile {
  const user =
    state.users.find((u) => u.id === state.currentUserId) ?? state.users[0];
  if (state.demoRoleOverride) {
    return { ...user, role: state.demoRoleOverride };
  }
  return user;
}

export const useWmmStore = create<WmmStoreState>()(
  persist(
    (set, get) => ({
      hasHydrated: false,
      setHasHydrated: (value) => set({ hasHydrated: value }),

      isAuthenticated: false,
      currentUserId: null,
      originalAdminUserId: null,
      demoRoleOverride: null,
      otpSession: {
        email: "",
        role: "Super Admin",
        keepSignedIn: false,
        requestTimestamps: [],
        failedAttempts: 0,
        lastSentAt: null,
      },
      lastLockedReason: null,

      ...createInitialData(),

      requestOtpCode: (rawEmail, keepSignedIn, roleName) => {
        const email = rawEmail.trim().toLowerCase();
        const now = Date.now();
        const prev = get().otpSession;
        const recent = prev.requestTimestamps.filter(
          (ts) => now - ts < OTP_RATE_LIMIT_WINDOW_MS
        );

        if (recent.length >= MAX_OTP_REQUESTS) {
          return { ok: false, rateLimited: true };
        }

        set({
          otpSession: {
            email,
            role: roleName,
            keepSignedIn,
            requestTimestamps: [...recent, now],
            failedAttempts: 0,
            lastSentAt: now,
          },
          lastLockedReason: null,
        });
        return { ok: true };
      },

      resendOtpCode: () => {
        const prev = get().otpSession;
        if (!prev.email) return { ok: false };
        const now = Date.now();
        const recent = prev.requestTimestamps.filter(
          (ts) => now - ts < OTP_RATE_LIMIT_WINDOW_MS
        );
        if (recent.length >= MAX_OTP_REQUESTS) {
          return { ok: false, rateLimited: true };
        }
        set({
          otpSession: {
            ...prev,
            requestTimestamps: [...recent, now],
            failedAttempts: 0,
            lastSentAt: now,
          },
          lastLockedReason: null,
        });
        return { ok: true };
      },

      verifyOtpCode: (code) => {
        const state = get();
        const email = state.otpSession.email.trim().toLowerCase();
        const trimmed = code.trim();

        if (!/^\d{6}$/.test(trimmed) || trimmed === "000000") {
          const nextAttempts = state.otpSession.failedAttempts + 1;
          const locked = nextAttempts >= 3;
          set({
            otpSession: {
              ...state.otpSession,
              failedAttempts: nextAttempts,
            },
            lastLockedReason: locked ? "attempts" : null,
          });
          get().appendAudit(
            locked ? "OTP locked" : "Failed OTP attempt",
            email || "unknown",
            { name: email || "Unknown", role: "Anonymous" }
          );
          return {
            ok: false,
            outcome: locked ? "locked" : "invalid",
            attemptsLeft: Math.max(0, 3 - nextAttempts),
          };
        }

        // Strictly check both email AND selected role (anti-enumeration: identical generic failure)
        const selectedRole = state.otpSession.role?.trim();
        const matchedUser = state.users.find(
          (u) => u.email.toLowerCase() === email
        );

        if (
          !matchedUser ||
          (selectedRole && matchedUser.role !== selectedRole)
        ) {
          const nextAttempts = state.otpSession.failedAttempts + 1;
          const locked = nextAttempts >= 3;
          set({
            otpSession: {
              ...state.otpSession,
              failedAttempts: nextAttempts,
            },
            lastLockedReason: locked ? "attempts" : null,
          });
          get().appendAudit(
            locked ? "OTP locked" : "Failed OTP attempt",
            email || "unknown",
            { name: email || "Unknown", role: "Anonymous" }
          );
          return {
            ok: false,
            outcome: locked ? "locked" : "invalid",
            attemptsLeft: Math.max(0, 3 - nextAttempts),
          };
        }

        if (matchedUser.status === "Deactivated") {
          set({
            isAuthenticated: false,
            currentUserId: matchedUser.id,
            originalAdminUserId: null,
            demoRoleOverride: null,
          });
          get().appendAudit("Failed OTP attempt", `${matchedUser.email} (deactivated)`, {
            name: matchedUser.full_name,
            role: matchedUser.role,
          });
          return { ok: false, outcome: "deactivated", attemptsLeft: 3 };
        }

        if (matchedUser.status === "Invited") {
          set({
            isAuthenticated: true,
            currentUserId: matchedUser.id,
            originalAdminUserId: null,
            demoRoleOverride: null,
            otpSession: { ...state.otpSession, failedAttempts: 0 },
          });
          return { ok: true, outcome: "welcome", attemptsLeft: 3 };
        }

        // Guard against duplicate verification of the same OTP send
        if (
          state.isAuthenticated &&
          state.currentUserId === matchedUser.id &&
          state.otpSession.lastSentAt === null
        ) {
          return { ok: true, outcome: "authenticated", attemptsLeft: 3 };
        }

        // Active user login
        set({
          isAuthenticated: true,
          currentUserId: matchedUser.id,
          originalAdminUserId: null,
          demoRoleOverride: null,
          otpSession: { ...state.otpSession, failedAttempts: 0, lastSentAt: null },
          users: state.users.map((u) =>
            u.id === matchedUser.id
              ? { ...u, last_login_utc: nowUtcIso() }
              : u
          ),
        });
        get().appendAudit("Successful login", matchedUser.email, {
          name: matchedUser.full_name,
          role: matchedUser.role,
        });
        return { ok: true, outcome: "authenticated", attemptsLeft: 3 };
      },

      completeWelcome: (fullName) => {
        const state = get();
        const userId = state.currentUserId;
        if (!userId) return;
        const existing = state.users.find((u) => u.id === userId);
        if (!existing || existing.status === "Active") return;
        const cleanName = fullName.trim();
        const initials = cleanName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() ?? "")
          .join("");
        const updated = state.users.map((u) =>
          u.id === userId
            ? {
                ...u,
                full_name: cleanName || u.full_name,
                initials: initials || u.initials,
                status: "Active" as const,
                last_login_utc: nowUtcIso(),
              }
            : u
        );
        const user = updated.find((u) => u.id === userId);
        set({ users: updated, isAuthenticated: true });
        if (user) {
          get().appendAudit("Successful login", `${user.email} (activated)`, {
            name: user.full_name,
            role: user.role,
          });
        }
      },

      signOut: () => {
        set({
          isAuthenticated: false,
          currentUserId: null,
          originalAdminUserId: null,
          demoRoleOverride: null,
          otpSession: {
            email: "",
            role: "Super Admin",
            keepSignedIn: false,
            requestTimestamps: get().otpSession.requestTimestamps,
            failedAttempts: 0,
            lastSentAt: null,
          },
        });
      },

      setDemoRole: (role) => {
        const state = get();
        const matchingUser = state.users.find(
          (u) => u.role === role && u.status === "Active"
        );
        const origAdmin =
          state.originalAdminUserId ??
          (state.users.find((u) => u.id === state.currentUserId)?.role === "Super Admin"
            ? state.currentUserId
            : null);
        set({
          demoRoleOverride: role,
          originalAdminUserId: origAdmin,
          currentUserId: matchingUser ? matchingUser.id : state.currentUserId ?? state.users[0].id,
          isAuthenticated: true,
        });
      },

      switchDemoUser: (targetUserId, targetRole) => {
        const state = get();
        const signedInUser = state.users.find((u) => u.id === state.currentUserId);
        const isRealSuperAdmin =
          state.originalAdminUserId !== null || signedInUser?.role === "Super Admin";
        if (!state.isAuthenticated || !isRealSuperAdmin) {
          return { ok: false, reason: "Only a signed-in Super Admin can switch roles." };
        }
        const savedAdminId =
          state.originalAdminUserId ??
          (signedInUser?.role === "Super Admin"
            ? signedInUser.id
            : state.users.find((u) => u.role === "Super Admin")?.id ?? null);

        if (targetRole === "Super Admin" && targetUserId === savedAdminId) {
          set({
            currentUserId: savedAdminId,
            originalAdminUserId: null,
            demoRoleOverride: null,
          });
          return { ok: true };
        }

        set({
          originalAdminUserId: savedAdminId,
          currentUserId: targetUserId ?? savedAdminId ?? state.currentUserId,
          demoRoleOverride: targetRole,
        });
        return { ok: true };
      },

      returnToSuperAdmin: () => {
        const state = get();
        const adminId =
          state.originalAdminUserId ??
          state.users.find((u) => u.role === "Super Admin" && u.status === "Active")?.id ??
          state.currentUserId;
        set({
          currentUserId: adminId,
          originalAdminUserId: null,
          demoRoleOverride: null,
        });
      },

      setScopeFilter: (scope, patch) => {
        const state = get();
        set({
          filtersByScope: {
            ...state.filtersByScope,
            [scope]: {
              ...state.filtersByScope[scope],
              ...patch,
            },
          },
        });
      },

      clearScopeFilters: (scope) => {
        const state = get();
        set({
          filtersByScope: {
            ...state.filtersByScope,
            [scope]: { ...EMPTY_FILTER_STATE },
          },
        });
      },

      saveFilterView: (scope, name, filters) => {
        const cleanName = name.trim();
        if (!cleanName) return;
        const entry: SavedFilterView = {
          id: `sfv-${Date.now()}`,
          scope,
          name: cleanName,
          filters: structuredClone(filters),
          created_at_utc: nowUtcIso(),
        };
        set({ savedFilterViews: [entry, ...get().savedFilterViews] });
      },

      deleteSavedFilterView: (id) => {
        set({
          savedFilterViews: get().savedFilterViews.filter((v) => v.id !== id),
        });
      },

      appendAudit: (action, target, actorOverride) => {
        const state = get();
        const actor = actorOverride ?? {
          name: getEffectiveUser(state).full_name,
          role: getEffectiveUser(state).role,
        };
        const entry: AuditLogEntry = {
          id: `aud-${Date.now()}-${++auditSequence}`,
          actor_name: actor.name,
          actor_role: actor.role,
          action,
          target,
          timestamp_utc: nowUtcIso(),
          ip_address: "103.42.19.8",
        };
        set({ auditLog: [entry, ...state.auditLog] });
      },

      markNotificationRead: (id) => {
        set({
          notifications: get().notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
        });
      },

      markAllNotificationsRead: () => {
        set({
          notifications: get().notifications.map((n) => ({ ...n, read: true })),
        });
      },

      addNotification: (item) => {
        const entry: NotificationItem = {
          ...item,
          id: `ntf-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          created_at_utc: nowUtcIso(),
          read: false,
        };
        set({ notifications: [entry, ...get().notifications] });
      },

      toggleNotificationPref: (key) => {
        const prefs = get().notificationPrefs;
        set({
          notificationPrefs: {
            ...prefs,
            [key]: !prefs[key],
          },
        });
      },

      logQuickTaskUpdate: (taskId, note) => {
        const state = get();
        const actor = getEffectiveUser(state);
        const target = state.tasks.find((t) => t.id === taskId);
        if (!target) return;
        set({
          tasks: state.tasks.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  comments: [
                    ...t.comments,
                    {
                      id: `cmt-${Date.now()}`,
                      task_id: taskId,
                      author_id: actor.id,
                      body: note.trim(),
                      mentions: [],
                      created_at_utc: nowUtcIso(),
                      attachments: [],
                    },
                  ],
                }
              : t
          ),
        });
        get().appendAudit("Task updated", `${target.event_code} · ${target.title}`);
      },

      addQuickComment: (taskId, body) => {
        const state = get();
        const actor = getEffectiveUser(state);
        const mentions = state.users
          .filter((u) => body.toLowerCase().includes(`@${u.full_name.toLowerCase()}`))
          .map((u) => u.id);

        set({
          tasks: state.tasks.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  comments: [
                    ...t.comments,
                    {
                      id: `cmt-${Date.now()}`,
                      task_id: taskId,
                      author_id: actor.id,
                      body: body.trim(),
                      mentions,
                      created_at_utc: nowUtcIso(),
                      attachments: [],
                    },
                  ],
                }
              : t
          ),
        });

        for (const uid of mentions) {
          get().addNotification({
            title: `Mentioned by ${actor.full_name}`,
            body: body.trim(),
            type: "mention",
            href: "/tasks",
            recipient_id: uid,
            is_mention: true,
          });
        }
      },

      addDocument: (doc) => {
        const entry: DocumentRecord = {
          ...doc,
          id: `doc-${Date.now()}`,
          uploaded_at_utc: nowUtcIso(),
        };
        set({ documents: [entry, ...get().documents] });
        get().appendAudit("Document uploaded", `${doc.event_code} · ${doc.file_name}`);
        return entry;
      },

      toggleWipCheck: (id) => {
        const current = get().wipCheckedIds;
        set({
          wipCheckedIds: current.includes(id)
            ? current.filter((x) => x !== id)
            : [...current, id],
        });
      },

      createEvent: (eventInput, options) => {
        const state = get();
        const nextCode =
          eventInput.event_code && eventInput.event_code.trim()
            ? eventInput.event_code.trim()
            : getNextEventCode(state.events);
        const newId = `evt-${Date.now()}`;
        const newEvent: EventRecord = {
          ...eventInput,
          id: newId,
          event_code: nextCode,
        };

        const extraBudgetLines: BudgetLineRecord[] = [];
        if (options?.seededBudgetLines && options.seededBudgetLines.length > 0) {
          options.seededBudgetLines.forEach((line, idx) => {
            const isRev = line.line_type === "Revenue";
            extraBudgetLines.push({
              id: `bdg-${Date.now()}-${idx}`,
              event_id: newId,
              event_code: nextCode,
              line_type: line.line_type,
              category: line.category,
              description: line.description,
              vendor_id: null,
              vendor_payee: isRev ? newEvent.client_name : "TBD Vendor",
              estimate_inr: line.estimate_inr,
              approved_inr: line.estimate_inr,
              committed_inr: 0,
              actual_inr: 0,
              revenue_inr: isRev ? line.estimate_inr : 0,
              po_invoice_ref: "",
              payment_status: "Not Started",
              finance_approval: "None",
              is_po_or_invoice_line: false,
            });
          });
        } else {
          if (options?.initialRevenueINR && options.initialRevenueINR > 0) {
            extraBudgetLines.push({
              id: `bdg-${Date.now()}-rev`,
              event_id: newId,
              event_code: nextCode,
              line_type: "Revenue",
              category: "Agency Fee",
              description: "Client retainer / event fee",
              vendor_id: null,
              vendor_payee: newEvent.client_name,
              estimate_inr: options.initialRevenueINR,
              approved_inr: options.initialRevenueINR,
              committed_inr: 0,
              actual_inr: 0,
              revenue_inr: options.initialRevenueINR,
              po_invoice_ref: newEvent.po_sow_reference || "",
              payment_status: "Not Started",
              finance_approval: "None",
              is_po_or_invoice_line: true,
            });
          }
          if (options?.initialBudgetINR && options.initialBudgetINR > 0) {
            extraBudgetLines.push({
              id: `bdg-${Date.now()}-cost`,
              event_id: newId,
              event_code: nextCode,
              line_type: "Cost",
              category: "Other",
              description: "Initial approved event budget",
              vendor_id: null,
              vendor_payee: "TBD Vendor",
              estimate_inr: options.initialBudgetINR,
              approved_inr: options.initialBudgetINR,
              committed_inr: 0,
              actual_inr: 0,
              revenue_inr: 0,
              po_invoice_ref: "",
              payment_status: "Not Started",
              finance_approval: "None",
              is_po_or_invoice_line: false,
            });
          }
        }

        const extraTasks: TaskRecord[] = (options?.seededTasks ?? []).map((t, idx) => ({
          id: `tsk-${Date.now()}-${idx}`,
          event_id: newId,
          event_code: nextCode,
          title: t.title,
          description: `Seeded from template for ${nextCode}.`,
          workstream: t.workstream,
          status: "Not Started",
          priority: t.priority,
          owner_id: newEvent.ops_producer_id,
          approver_id: newEvent.owner_id,
          start_date: t.start_date,
          due_date: t.due_date,
          dependency_task_id: null,
          blocker_note: "",
          comments: [],
        }));

        set({
          events: [newEvent, ...state.events],
          budgetLines: [...state.budgetLines, ...extraBudgetLines],
          tasks: [...state.tasks, ...extraTasks],
          vendors:
            newEvent.vendor_ids.length > 0
              ? state.vendors.map((v) =>
                  newEvent.vendor_ids.includes(v.id)
                    ? {
                        ...v,
                        linked_event_ids: Array.from(
                          new Set([...v.linked_event_ids, newId])
                        ),
                      }
                    : v
                )
              : state.vendors,
        });
        get().appendAudit("Event created", `${nextCode} · ${newEvent.name}`);
        const creator = getEffectiveUser(state);
        if (creator.role !== "Super Admin") {
          const admins = state.users.filter(
            (u) => u.status === "Active" && u.role === "Super Admin"
          );
          const recipient = admins[0]?.id ?? "usr-meera";
          get().addNotification({
            title: `${creator.full_name} created event ${nextCode}`,
            body: `${newEvent.name} (${newEvent.client_name}) was added and is ready for review.`,
            type: "workflow",
            href: `/events/detail?id=${newId}`,
            recipient_id: recipient,
          });
        }
        return newEvent;
      },

      updateEvent: (id, patch, options) => {
        const state = get();
        const existing = state.events.find((e) => e.id === id);
        if (!existing) return { ok: false, reason: "Event not found." };

        const nextStage = patch.stage ?? existing.stage;
        const nextPoStatus = patch.po_sow_status ?? existing.po_sow_status;

        // Enforce live stage gate workflow rule (wf-001)
        const poGateRule = state.workflowRules.find((r) => r.id === "wf-001");
        const gateEnabled = poGateRule ? poGateRule.enabled : true;
        if (
          gateEnabled &&
          nextStage === "Live / Executing" &&
          existing.stage !== "Live / Executing" &&
          nextPoStatus !== "Received"
        ) {
          return {
            ok: false,
            blocked: true,
            reason: "Blocked by rule: PO Status = Pending",
          };
        }

        const actorRole = getEffectiveUser(state).role;
        const allowRevEdit = canEditRevenue(actorRole);
        const allowBudgetEdit = canEditBudgetCeiling(actorRole);

        let updatedBudgetLines = state.budgetLines;
        if (
          (allowBudgetEdit && options?.initialBudgetINR !== undefined) ||
          (allowRevEdit && options?.initialRevenueINR !== undefined)
        ) {
          const eventLines = state.budgetLines.filter((l) => l.event_id === id);
          if (allowRevEdit && options.initialRevenueINR !== undefined) {
            const revLine = eventLines.find((l) => l.line_type === "Revenue");
            if (revLine) {
              updatedBudgetLines = updatedBudgetLines.map((l) =>
                l.id === revLine.id
                  ? {
                      ...l,
                      revenue_inr: options.initialRevenueINR!,
                      approved_inr: options.initialRevenueINR!,
                      estimate_inr: options.initialRevenueINR!,
                    }
                  : l
              );
            } else if (options.initialRevenueINR > 0) {
              updatedBudgetLines = [
                ...updatedBudgetLines,
                {
                  id: `bdg-${Date.now()}-rev`,
                  event_id: id,
                  event_code: existing.event_code,
                  line_type: "Revenue",
                  category: "Agency Fee",
                  description: "Client retainer / event fee",
                  vendor_id: null,
                  vendor_payee: patch.client_name ?? existing.client_name,
                  estimate_inr: options.initialRevenueINR,
                  approved_inr: options.initialRevenueINR,
                  committed_inr: 0,
                  actual_inr: 0,
                  revenue_inr: options.initialRevenueINR,
                  po_invoice_ref: patch.po_sow_reference ?? existing.po_sow_reference,
                  payment_status: "Not Started",
                  finance_approval: "None",
                  is_po_or_invoice_line: true,
                },
              ];
            }
          }
          if (allowBudgetEdit && options.initialBudgetINR !== undefined) {
            const existingCostTotal = calculateEventFinancials(
              id,
              state.budgetLines
            ).budget_inr;
            const diff = options.initialBudgetINR - existingCostTotal;
            if (diff !== 0) {
              const adjLine = eventLines.find(
                (l) => l.line_type === "Cost" && l.category === "Other"
              );
              if (adjLine) {
                updatedBudgetLines = updatedBudgetLines.map((l) =>
                  l.id === adjLine.id
                    ? {
                        ...l,
                        approved_inr: Math.max(0, l.approved_inr + diff),
                        estimate_inr: Math.max(0, l.estimate_inr + diff),
                      }
                    : l
                );
              } else if (eventLines.filter((l) => l.line_type === "Cost").length === 0) {
                updatedBudgetLines = [
                  ...updatedBudgetLines,
                  {
                    id: `bdg-${Date.now()}-cost`,
                    event_id: id,
                    event_code: existing.event_code,
                    line_type: "Cost",
                    category: "Other",
                    description: "Approved event budget",
                    vendor_id: null,
                    vendor_payee: "TBD Vendor",
                    estimate_inr: options.initialBudgetINR,
                    approved_inr: options.initialBudgetINR,
                    committed_inr: 0,
                    actual_inr: 0,
                    revenue_inr: 0,
                    po_invoice_ref: "",
                    payment_status: "Not Started",
                    finance_approval: "None",
                    is_po_or_invoice_line: false,
                  },
                ];
              }
            }
          }
        }

        set({
          events: state.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
          budgetLines: updatedBudgetLines,
        });

        if (patch.stage && patch.stage !== existing.stage) {
          get().appendAudit(
            "Event stage changed",
            `${existing.event_code}: ${existing.stage} → ${patch.stage}`
          );
        } else {
          get().appendAudit("Event updated", `${existing.event_code} · ${patch.name ?? existing.name}`);
        }
        return { ok: true };
      },

      submitClosureRequest: (eventId, evidenceFileName, evidenceFileExt, note) => {
        const state = get();
        const ev = state.events.find((e) => e.id === eventId);
        if (!ev) return { ok: false, reason: "Event not found." };
        if (!evidenceFileName.trim()) {
          return { ok: false, reason: "At least one evidence file is required." };
        }
        const actor = getEffectiveUser(state);
        const request: ClosureRequestRecord = {
          id: `clr-${Date.now()}`,
          event_id: ev.id,
          event_code: ev.event_code,
          event_name: ev.name,
          requested_by_id: actor.id,
          requested_by_name: actor.full_name,
          evidence_file_name: evidenceFileName.trim(),
          evidence_file_ext: evidenceFileExt.toUpperCase(),
          note: note.trim().slice(0, 120),
          status: "Pending",
          rejection_reason: "",
          reviewed_by_name: null,
          created_at_utc: nowUtcIso(),
          reviewed_at_utc: null,
        };
        set({ closureRequests: [request, ...state.closureRequests] });
        get().appendAudit(
          "Event updated",
          `Closure requested · ${ev.event_code} (${evidenceFileName.trim()})`
        );
        const admins = state.users.filter(
          (u) => u.status === "Active" && u.role === "Super Admin"
        );
        const approvers = state.users.filter(
          (u) =>
            u.status === "Active" &&
            u.role === "Approver" &&
            ev.assigned_approver_ids.includes(u.id)
        );
        const recipient = approvers[0]?.id ?? admins[0]?.id ?? "usr-meera";
        get().addNotification({
          title: `Closure approval requested: ${ev.event_code}`,
          body: `${actor.full_name} submitted ${evidenceFileName.trim()} for ${ev.name}.`,
          type: "workflow",
          href: "/admin/approvals",
          recipient_id: recipient,
        });
        return { ok: true, request };
      },

      forwardClosureRequest: (requestId, rawNote) => {
        const state = get();
        const actor = getEffectiveUser(state);
        if (!canReviewClosureRequests(actor.role)) {
          return { ok: false, reason: "Only Approver or Super Admin can review closure requests." };
        }
        const req = state.closureRequests.find((r) => r.id === requestId);
        if (!req || req.status !== "Pending") {
          return { ok: false, reason: "Request not found or already reviewed." };
        }
        const note = (rawNote ?? "").trim().slice(0, 120);
        set({
          closureRequests: state.closureRequests.map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  status: "Awaiting Admin Approval",
                  approver_reviewed_by_name: actor.full_name,
                  approver_reviewed_at_utc: nowUtcIso(),
                  approver_note: note,
                }
              : r
          ),
        });
        get().appendAudit(
          "Event updated",
          `Closure forwarded to Super Admin · ${req.event_code}`
        );
        const admins = state.users.filter(
          (u) => u.status === "Active" && u.role === "Super Admin"
        );
        get().addNotification({
          title: `Closure forwarded: ${req.event_code}`,
          body: `${actor.full_name} reviewed and forwarded ${req.event_name} for final Admin approval.`,
          type: "workflow",
          href: "/admin/approvals",
          recipient_id: admins[0]?.id ?? "usr-meera",
        });
        return { ok: true };
      },

      approveClosureRequest: (requestId) => {
        const state = get();
        const actor = getEffectiveUser(state);
        if (!canApproveFinalClosure(actor.role)) return;
        const req = state.closureRequests.find((r) => r.id === requestId);
        if (!req || (req.status !== "Pending" && req.status !== "Awaiting Admin Approval")) {
          return;
        }
        set({
          closureRequests: state.closureRequests.map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  status: "Approved",
                  reviewed_by_name: actor.full_name,
                  reviewed_at_utc: nowUtcIso(),
                }
              : r
          ),
          events: state.events.map((ev) =>
            ev.id === req.event_id
              ? { ...ev, stage: "Completed", closure_status: "Closed" }
              : ev
          ),
        });
        get().appendAudit("Event closed", `${req.event_code} closure approved`);
        get().addNotification({
          title: `Closure approved: ${req.event_code}`,
          body: `${actor.full_name} approved closure for ${req.event_name}.`,
          type: "workflow",
          href: `/events/detail?id=${req.event_id}`,
          recipient_id: req.requested_by_id,
        });
      },

      rejectClosureRequest: (requestId, rawReason) => {
        const state = get();
        const actor = getEffectiveUser(state);
        if (!canReviewClosureRequests(actor.role)) {
          return { ok: false, reason: "Only Approver or Super Admin can reject closure requests." };
        }
        const reason = rawReason.trim().slice(0, 120);
        if (!reason) {
          return { ok: false, reason: "Enter a rejection reason." };
        }
        const req = state.closureRequests.find((r) => r.id === requestId);
        if (!req || (req.status !== "Pending" && req.status !== "Awaiting Admin Approval")) {
          return { ok: false, reason: "Request not found or already resolved." };
        }
        set({
          closureRequests: state.closureRequests.map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  status: "Rejected",
                  rejection_reason: reason,
                  reviewed_by_name: actor.full_name,
                  reviewed_at_utc: nowUtcIso(),
                }
              : r
          ),
        });
        get().appendAudit(
          "Event updated",
          `Closure rejected · ${req.event_code} (${reason})`
        );
        get().addNotification({
          title: `Closure rejected: ${req.event_code}`,
          body: `${actor.full_name}: ${reason}`,
          type: "workflow",
          href: "/grievance",
          recipient_id: req.requested_by_id,
        });
        return { ok: true };
      },

      closeEvent: (id) => {
        const state = get();
        const ev = state.events.find((e) => e.id === id);
        if (!ev) return;
        set({
          events: state.events.map((e) =>
            e.id === id
              ? { ...e, stage: "Completed", closure_status: "Closed" }
              : e
          ),
        });
        get().appendAudit("Event closed", `${ev.event_code} · ${ev.name}`);
      },

      reopenEvent: (id) => {
        const state = get();
        const ev = state.events.find((e) => e.id === id);
        if (!ev) return;
        set({
          events: state.events.map((e) =>
            e.id === id
              ? { ...e, stage: "Planning", closure_status: "Open" }
              : e
          ),
        });
        get().appendAudit("Event reopened", `${ev.event_code} · ${ev.name}`);
      },

      deleteEvent: (id) => {
        const state = get();
        const ev = state.events.find((e) => e.id === id);
        if (!ev) return;
        const nextComments = { ...state.eventComments };
        delete nextComments[id];
        set({
          events: state.events.filter((e) => e.id !== id),
          tasks: state.tasks.filter((t) => t.event_id !== id),
          budgetLines: state.budgetLines.filter((b) => b.event_id !== id),
          documents: state.documents.filter((d) => d.event_id !== id),
          vendors: state.vendors.map((v) => ({
            ...v,
            linked_event_ids: v.linked_event_ids.filter((eid) => eid !== id),
          })),
          eventComments: nextComments,
        });
        get().appendAudit("Event deleted", `${ev.event_code} · ${ev.name}`);
      },

      reassignConflictProducer: (eventId, newProducerId) => {
        const state = get();
        const ev = state.events.find((e) => e.id === eventId);
        const user = state.users.find((u) => u.id === newProducerId);
        if (!ev || !user) return;
        set({
          events: state.events.map((e) =>
            e.id === eventId ? { ...e, ops_producer_id: newProducerId } : e
          ),
        });
        get().appendAudit(
          "Conflict resolved",
          `${ev.event_code} producer reassigned to ${user.full_name}`
        );
      },

      reassignConflictVendor: (eventId, oldVendorId, newVendorId) => {
        const state = get();
        const ev = state.events.find((e) => e.id === eventId);
        const nextVendor = state.vendors.find((v) => v.id === newVendorId);
        if (!ev || !nextVendor) return;
        set({
          events: state.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  vendor_ids: Array.from(
                    new Set(
                      e.vendor_ids.map((vid) => (vid === oldVendorId ? newVendorId : vid))
                    )
                  ),
                }
              : e
          ),
          vendors: state.vendors.map((v) => {
            if (v.id === oldVendorId) {
              return {
                ...v,
                linked_event_ids: v.linked_event_ids.filter((eid) => eid !== eventId),
              };
            }
            if (v.id === newVendorId) {
              return {
                ...v,
                linked_event_ids: Array.from(new Set([...v.linked_event_ids, eventId])),
              };
            }
            return v;
          }),
        });
        get().appendAudit(
          "Conflict resolved",
          `${ev.event_code} vendor reassigned to ${nextVendor.name}`
        );
      },

      setConflictKeepBoth: (conflictKey, keepBoth) => {
        const state = get();
        const exists = state.conflictResolutions.some(
          (r) => r.conflict_key === conflictKey
        );
        const next = exists
          ? state.conflictResolutions.map((r) =>
              r.conflict_key === conflictKey
                ? { ...r, keep_both: keepBoth, resolved_at_utc: nowUtcIso() }
                : r
            )
          : [
              ...state.conflictResolutions,
              { conflict_key: conflictKey, keep_both: keepBoth, resolved_at_utc: nowUtcIso() },
            ];
        set({ conflictResolutions: next });
        get().appendAudit(
          "Conflict resolved",
          `${conflictKey} marked ${keepBoth ? "Keep both" : "Needs review"}`
        );
      },

      addEventComment: (eventId, body) => {
        const state = get();
        const actor = getEffectiveUser(state);
        const ev = state.events.find((e) => e.id === eventId);
        const mentionedUsers = state.users.filter((u) =>
          body.toLowerCase().includes(`@${u.full_name.toLowerCase()}`)
        );
        const entry: EventComment = {
          id: `ecmt-${Date.now()}`,
          event_id: eventId,
          author_id: actor.id,
          body: body.trim(),
          mentions: mentionedUsers.map((u) => u.id),
          created_at_utc: nowUtcIso(),
        };
        const currentList = state.eventComments[eventId] ?? [];
        set({
          eventComments: {
            ...state.eventComments,
            [eventId]: [...currentList, entry],
          },
        });
        for (const u of mentionedUsers) {
          get().addNotification({
            title: `Mentioned by ${actor.full_name}`,
            body: `${ev ? `${ev.event_code}: ` : ""}${body.trim()}`,
            type: "mention",
            href: `/events/detail?id=${eventId}`,
            recipient_id: u.id,
            is_mention: true,
          });
        }
        return { mentionedNames: mentionedUsers.map((u) => u.full_name) };
      },

      createTask: (input) => {
        const state = get();
        const actor = getEffectiveUser(state);
        const created: TaskRecord = {
          ...input,
          id: `tsk-${Date.now()}`,
          task_code: input.task_code ?? getNextTaskCode(state.tasks),
          completion_date: input.status === "Done" ? "2026-12-20" : null,
          comments: [],
        };
        set({ tasks: [created, ...state.tasks] });
        get().appendAudit("Task updated", `${created.event_code} · Created ${created.title}`);
        if (created.owner_id !== actor.id) {
          get().addNotification({
            title: `Task assigned: ${created.title}`,
            body: `${created.event_code} · ${created.due_date ? `Due ${created.due_date}` : "No due date"}`,
            type: "assignment",
            href: "/tasks",
            recipient_id: created.owner_id,
          });
        }
        return created;
      },

      addWorkstream: (rawName) => {
        const clean = rawName.trim();
        if (!clean) {
          return { ok: false, reason: "Enter a workstream name." };
        }
        const state = get();
        const existing = state.workstreams;
        const dup = existing.find((w) => w.toLowerCase() === clean.toLowerCase());
        if (dup) {
          return { ok: false, reason: `"${dup}" already exists.` };
        }
        set({
          workstreams: [...state.workstreams, clean],
          customWorkstreams: [...state.customWorkstreams, clean],
        });
        get().appendAudit("Task updated", `Workstream added · ${clean}`);
        return { ok: true, value: clean };
      },

      updateWorkstream: (oldName, rawNext) => {
        const next = rawNext.trim();
        if (!next) return { ok: false, reason: "Enter a valid workstream name." };
        const state = get();
        if (!canAccessAdmin(getEffectiveUser(state).role)) {
          return { ok: false, reason: "Only Super Admin can edit workstreams." };
        }
        const dup = state.workstreams.find(
          (w) => w.toLowerCase() === next.toLowerCase() && w !== oldName
        );
        if (dup) return { ok: false, reason: `"${dup}" already exists.` };
        set({
          workstreams: state.workstreams.map((w) => (w === oldName ? next : w)),
          customWorkstreams: state.customWorkstreams.map((w) => (w === oldName ? next : w)),
          tasks: state.tasks.map((t) =>
            t.workstream === oldName ? { ...t, workstream: next } : t
          ),
          templates: state.templates.map((tpl) => ({
            ...tpl,
            tasks: tpl.tasks.map((tt) =>
              tt.workstream === oldName ? { ...tt, workstream: next } : tt
            ),
          })),
        });
        get().appendAudit("Task updated", `Workstream renamed · ${oldName} → ${next}`);
        return { ok: true };
      },

      addEventType: (rawName) => {
        const clean = rawName.trim();
        if (!clean) return { ok: false, reason: "Enter an event type name." };
        const state = get();
        const dup = state.eventTypes.find((t) => t.toLowerCase() === clean.toLowerCase());
        if (dup) return { ok: false, reason: `"${dup}" already exists.` };
        set({ eventTypes: [...state.eventTypes, clean] });
        get().appendAudit("Event updated", `Event type added · ${clean}`);
        return { ok: true, value: clean };
      },

      updateEventType: (oldName, rawNext) => {
        const next = rawNext.trim();
        if (!next) return { ok: false, reason: "Enter a valid name." };
        const state = get();
        if (!canAccessAdmin(getEffectiveUser(state).role)) {
          return { ok: false, reason: "Only Super Admin can edit event types." };
        }
        const dup = state.eventTypes.find(
          (t) => t.toLowerCase() === next.toLowerCase() && t !== oldName
        );
        if (dup) return { ok: false, reason: `"${dup}" already exists.` };
        set({
          eventTypes: state.eventTypes.map((t) => (t === oldName ? next : t)),
          events: state.events.map((ev) =>
            ev.event_type === oldName ? { ...ev, event_type: next } : ev
          ),
        });
        get().appendAudit("Event updated", `Event type renamed · ${oldName} → ${next}`);
        return { ok: true };
      },

      addVendorType: (rawName) => {
        const clean = rawName.trim();
        if (!clean) return { ok: false, reason: "Enter a vendor type name." };
        const state = get();
        const dup = state.vendorTypes.find((t) => t.toLowerCase() === clean.toLowerCase());
        if (dup) return { ok: false, reason: `"${dup}" already exists.` };
        set({ vendorTypes: [...state.vendorTypes, clean] });
        get().appendAudit("Event updated", `Vendor type added · ${clean}`);
        return { ok: true, value: clean };
      },

      updateVendorType: (oldName, rawNext) => {
        const next = rawNext.trim();
        if (!next) return { ok: false, reason: "Enter a valid name." };
        const state = get();
        if (!canAccessAdmin(getEffectiveUser(state).role)) {
          return { ok: false, reason: "Only Super Admin can edit vendor types." };
        }
        const dup = state.vendorTypes.find(
          (t) => t.toLowerCase() === next.toLowerCase() && t !== oldName
        );
        if (dup) return { ok: false, reason: `"${dup}" already exists.` };
        set({
          vendorTypes: state.vendorTypes.map((t) => (t === oldName ? next : t)),
          vendors: state.vendors.map((v) =>
            v.vendor_type === oldName ? { ...v, vendor_type: next } : v
          ),
        });
        get().appendAudit("Event updated", `Vendor type renamed · ${oldName} → ${next}`);
        return { ok: true };
      },

      createRole: (rawName, rawDescription, permissions) => {
        const state = get();
        if (!canAccessAdmin(getEffectiveUser(state).role)) {
          return { ok: false, reason: "Only Super Admin can create roles." };
        }
        const cleanName = rawName.trim();
        if (!cleanName) return { ok: false, reason: "Enter a role name." };
        if (state.roles.some((r) => r.name.toLowerCase() === cleanName.toLowerCase())) {
          return { ok: false, reason: `Role "${cleanName}" already exists.` };
        }
        const created: RoleRecord = {
          id: `role-${Date.now()}`,
          name: cleanName,
          description: rawDescription.trim(),
          is_system: false,
          permissions: structuredClone(permissions),
        };
        const nextRoles = [...state.roles, created];
        syncRolesRegistry(nextRoles);
        set({ roles: nextRoles });
        get().appendAudit("Role changed", `Role created · ${created.name}`);
        return { ok: true, role: created };
      },

      updateRolePermissions: (roleId, patch) => {
        const state = get();
        if (!canAccessAdmin(getEffectiveUser(state).role)) {
          return { ok: false, reason: "Only Super Admin can edit roles." };
        }
        const existing = state.roles.find((r) => r.id === roleId);
        if (!existing) return { ok: false, reason: "Role not found." };
        const nextRoles = state.roles.map((r) =>
          r.id === roleId
            ? {
                ...r,
                description:
                  patch.description !== undefined ? patch.description.trim() : r.description,
                permissions: structuredClone(patch.permissions),
              }
            : r
        );
        syncRolesRegistry(nextRoles);
        set({ roles: nextRoles });
        get().appendAudit("Role changed", `Permissions updated · ${existing.name}`);
        return { ok: true };
      },

      deleteRole: (roleId) => {
        const state = get();
        if (!canAccessAdmin(getEffectiveUser(state).role)) {
          return { ok: false, reason: "Only Super Admin can delete roles." };
        }
        const existing = state.roles.find((r) => r.id === roleId);
        if (!existing) return { ok: false, reason: "Role not found." };
        const assignedCount = state.users.filter((u) => u.role === existing.name).length;
        if (assignedCount > 0) {
          return {
            ok: false,
            reason: `Cannot delete "${existing.name}" because ${assignedCount} ${assignedCount === 1 ? "user still holds" : "users still hold"} it. Reassign those users first.`,
          };
        }
        const nextRoles = state.roles.filter((r) => r.id !== roleId);
        syncRolesRegistry(nextRoles);
        set({ roles: nextRoles });
        get().appendAudit("Role changed", `Role deleted · ${existing.name}`);
        return { ok: true };
      },

      assignUserToRole: (userId, roleName) => {
        const state = get();
        if (!canAccessAdmin(getEffectiveUser(state).role)) {
          return { ok: false, reason: "Only Super Admin can assign roles." };
        }
        const user = state.users.find((u) => u.id === userId);
        if (!user) return { ok: false, reason: "User not found." };
        if (user.role === "Super Admin" && roleName !== "Super Admin") {
          return { ok: false, reason: "Super Admin account role is protected." };
        }
        set({
          users: state.users.map((u) =>
            u.id === userId ? { ...u, role: roleName } : u
          ),
        });
        get().appendAudit("Role changed", `${user.full_name} → ${roleName}`);
        return { ok: true };
      },

      addClient: (input) => {
        const cleanName = input.name.trim();
        if (!cleanName) return { ok: false, reason: "Client name is required." };
        const state = get();
        if (state.clients.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
          return { ok: false, reason: `"${cleanName}" already exists.` };
        }
        const client: ClientRecord = {
          ...input,
          id: `cli-${Date.now()}`,
          name: cleanName,
        };
        set({ clients: [...state.clients, client] });
        get().appendAudit("Event updated", `Client added · ${client.name}`);
        return { ok: true, client };
      },

      updateClient: (id, patch) => {
        const state = get();
        set({
          clients: state.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        });
      },

      updateClientContact: (clientId, patch) => {
        const state = get();
        const target = state.clients.find((c) => c.id === clientId);
        if (!target) return;
        set({
          clients: state.clients.map((c) =>
            c.id === clientId ? { ...c, ...patch } : c
          ),
        });
        get().appendAudit("Event updated", `Client contact updated · ${target.name}`);
      },

      addPerson: (rawName, role) => {
        const cleanName = rawName.trim();
        if (!cleanName) return { ok: false, reason: "Enter a full name." };
        const state = get();
        const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "");
        const email = `${slug || `user.${Date.now()}`}@wmm.example`;
        const initials = cleanName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() ?? "")
          .join("");
        const user: UserProfile = {
          id: `usr-${Date.now()}`,
          full_name: cleanName,
          email,
          initials: initials || "WU",
          role,
          status: "Active",
          title: role,
          last_login_utc: null,
          invited_by: getEffectiveUser(state).full_name,
        };
        set({ users: [...state.users, user] });
        get().appendAudit("User invited", `${cleanName} added as ${role}`);
        return { ok: true, user };
      },

      updateTask: (id, patch) => {
        const state = get();
        const existing = state.tasks.find((t) => t.id === id);
        if (!existing) return { ok: false, reason: "Task not found." };
        const nextStatus = patch.status ?? existing.status;
        const nextBlocker = patch.blocker_note ?? existing.blocker_note;
        if (nextStatus === "Blocked" && !nextBlocker.trim()) {
          return {
            ok: false,
            reason: "A blocker note is required before setting status to Blocked.",
          };
        }
        const finalPatch: Partial<TaskRecord> = { ...patch };
        if (patch.status !== undefined) {
          if (patch.status === "Done" && existing.status !== "Done") {
            finalPatch.completion_date = "2026-12-20";
          } else if (patch.status !== "Done" && existing.status === "Done") {
            finalPatch.completion_date = null;
          }
        }
        set({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...finalPatch } : t)),
        });
        if (nextStatus === "Blocked") {
          const riskRule = state.workflowRules.find((r) => r.id === "wf-003");
          if (
            riskRule?.enabled &&
            (existing.priority === "Critical" || existing.priority === "High")
          ) {
            set({
              events: get().events.map((ev) =>
                ev.id === existing.event_id
                  ? {
                      ...ev,
                      risk_flag: true,
                      risk_note: `At risk: Task "${existing.title}" is Blocked.`,
                    }
                  : ev
              ),
            });
          }
        }
        get().appendAudit(
          "Task updated",
          `${existing.event_code} · ${patch.title ?? existing.title} (${nextStatus})`
        );
        return { ok: true };
      },

      addTaskComment: (taskId, body, attachments = []) => {
        const state = get();
        const actor = getEffectiveUser(state);
        const task = state.tasks.find((t) => t.id === taskId);
        if (!task) return { mentionedNames: [] };
        const mentionedUsers = state.users.filter((u) =>
          body.toLowerCase().includes(`@${u.full_name.toLowerCase()}`)
        );
        const comment = {
          id: `cmt-${Date.now()}`,
          task_id: taskId,
          author_id: actor.id,
          body: body.trim(),
          mentions: mentionedUsers.map((u) => u.id),
          created_at_utc: nowUtcIso(),
          attachments,
        };
        set({
          tasks: state.tasks.map((t) =>
            t.id === taskId ? { ...t, comments: [...t.comments, comment] } : t
          ),
        });
        for (const u of mentionedUsers) {
          get().addNotification({
            title: `Mentioned by ${actor.full_name}`,
            body: `${task.event_code}: ${body.trim()}`,
            type: "mention",
            href: "/tasks",
            recipient_id: u.id,
            is_mention: true,
          });
        }
        return { mentionedNames: mentionedUsers.map((u) => u.full_name) };
      },

      createBudgetLine: (input) => {
        const state = get();
        const role = getEffectiveUser(state).role;
        if (!canViewFinancials(role)) return null;
        if (input.line_type === "Revenue" && !canEditRevenue(role)) return null;
        if (!canFullEditBudgetLines(role) && role !== "Event Owner / CS Lead") return null;

        const created: BudgetLineRecord = {
          ...input,
          approved_inr: canEditBudgetCeiling(role) ? input.approved_inr : 0,
          id: `bdg-${Date.now()}`,
        };

        if (
          created.line_type === "Cost" &&
          (created.committed_inr > 0 || created.actual_inr > 0)
        ) {
          const limit = checkEventCostLimit(
            created.event_id,
            state.budgetLines,
            [...state.budgetLines, created]
          );
          if (limit.blocked) {
            const label = limit.metric === "committed" ? "Committed" : "Actual";
            const rule = state.workflowRules.find((r) => r.id === "wf-002");
            if (rule?.enabled ?? true) {
              get().addNotification({
                title: "Budget limit blocked edit",
                body: `${created.event_code} · ${created.category}: ${label} would exceed Approved Budget by ${formatINR(limit.excess_inr)}.`,
                type: "budget",
                href: "/budget",
                recipient_id: "usr-meera",
              });
            }
            return null;
          }
        }

        set({ budgetLines: [...state.budgetLines, created] });
        get().appendAudit(
          "Budget line updated",
          `${created.event_code} · Added ${created.category}`
        );
        return created;
      },

      updateBudgetLine: (id, patch) => {
        const state = get();
        const role = getEffectiveUser(state).role;
        if (!canViewFinancials(role)) {
          return { overBudgetByINR: 0, eventCode: "", updated: false };
        }
        const existing = state.budgetLines.find((l) => l.id === id);
        if (!existing) {
          return { overBudgetByINR: 0, eventCode: "", updated: false };
        }

        const safePatch: Partial<BudgetLineRecord> = {};
        const editableKeys = [
          "description",
          "vendor_payee",
          "po_invoice_ref",
          "estimate_inr",
          "approved_inr",
          "committed_inr",
          "actual_inr",
          "revenue_inr",
          "payment_status",
        ] as const;

        for (const key of editableKeys) {
          if (key in patch && canEditBudgetLineField(role, key)) {
            (safePatch as Record<string, unknown>)[key] = patch[key];
          }
        }
        if (Object.keys(safePatch).length === 0) {
          return { overBudgetByINR: 0, eventCode: existing.event_code, updated: false };
        }

        const updated = { ...existing, ...safePatch };
        const candidateLines = state.budgetLines.map((l) =>
          l.id === id ? updated : l
        );

        // PATCH 2 budget limit: block edits to Committed or Actual on Cost lines
        // that increase the event's excess over Approved Budget (Revenue never limited).
        if (
          existing.line_type === "Cost" &&
          ("committed_inr" in safePatch || "actual_inr" in safePatch)
        ) {
          const limit = checkEventCostLimit(
            existing.event_id,
            state.budgetLines,
            candidateLines
          );
          if (limit.blocked) {
            const label = limit.metric === "committed" ? "Committed" : "Actual";
            const reason = `Exceeds approved budget — increase the budget or reduce this value. (${existing.event_code} ${label} ${formatINR(limit.next_total_inr)} vs Approved ${formatINR(limit.approved_inr)}).`;
            const rule = state.workflowRules.find((r) => r.id === "wf-002");
            if (rule?.enabled ?? true) {
              get().addNotification({
                title: "Budget limit blocked edit",
                body: `${existing.event_code} · ${existing.category}: ${label} would exceed Approved Budget by ${formatINR(limit.excess_inr)}.`,
                type: "budget",
                href: "/budget",
                recipient_id: "usr-meera",
              });
            }
            return {
              overBudgetByINR: limit.excess_inr,
              eventCode: existing.event_code,
              updated: false,
              blocked: true,
              reason,
            };
          }
        }

        set({
          budgetLines: candidateLines,
        });
        const calc = calculateBudgetLine(updated);
        const prevCalc = calculateBudgetLine(existing);
        if (
          calc.over_budget_by_inr > 0 &&
          calc.over_budget_by_inr > prevCalc.over_budget_by_inr
        ) {
          const rule = state.workflowRules.find((r) => r.id === "wf-002");
          if (rule?.enabled ?? true) {
            get().addNotification({
              title: "Actual cost exceeds approved budget",
              body: `${updated.event_code} · ${updated.category} is over budget.`,
              type: "budget",
              href: "/budget",
              recipient_id: "usr-meera",
            });
          }
        }
        get().appendAudit(
          "Budget line updated",
          `${updated.event_code} · ${updated.category}`
        );
        return {
          overBudgetByINR: calc.over_budget_by_inr,
          eventCode: updated.event_code,
          updated: true,
        };
      },

      approveBudgetLine: (id) => {
        const state = get();
        if (!canApproveFinanceLines(getEffectiveUser(state).role)) return;
        const line = state.budgetLines.find((l) => l.id === id);
        if (!line) return;
        set({
          budgetLines: state.budgetLines.map((l) =>
            l.id === id
              ? {
                  ...l,
                  finance_approval: "Approved",
                  payment_status:
                    l.payment_status === "On Hold" ||
                    l.payment_status === "Not Started" ||
                    l.payment_status === "Invoice Pending"
                      ? "Submitted for Payment"
                      : l.payment_status,
                }
              : l
          ),
        });
        get().appendAudit(
          "PO approved",
          `${line.po_invoice_ref || line.category} (${line.event_code})`
        );
      },

      rejectBudgetLine: (id) => {
        const state = get();
        if (!canApproveFinanceLines(getEffectiveUser(state).role)) return;
        const line = state.budgetLines.find((l) => l.id === id);
        if (!line) return;
        set({
          budgetLines: state.budgetLines.map((l) =>
            l.id === id
              ? {
                  ...l,
                  finance_approval: "Rejected",
                  payment_status: "On Hold",
                }
              : l
          ),
        });
        get().appendAudit(
          "PO rejected",
          `${line.po_invoice_ref || line.category} (${line.event_code})`
        );
      },

      deleteBudgetLine: (id) => {
        const state = get();
        if (!canFullEditBudgetLines(getEffectiveUser(state).role)) return null;
        const existing = state.budgetLines.find((l) => l.id === id) ?? null;
        if (!existing) return null;
        set({ budgetLines: state.budgetLines.filter((l) => l.id !== id) });
        get().appendAudit(
          "Budget line updated",
          `${existing.event_code} · Removed ${existing.category}`
        );
        return existing;
      },

      restoreBudgetLine: (line) => {
        set({ budgetLines: [...get().budgetLines, line] });
      },

      createVendor: (input) => {
        const state = get();
        const created: VendorRecord = { ...input, id: `vnd-${Date.now()}` };
        set({
          vendors: [created, ...state.vendors],
          events:
            created.linked_event_ids.length > 0
              ? state.events.map((e) =>
                  created.linked_event_ids.includes(e.id)
                    ? {
                        ...e,
                        vendor_ids: Array.from(new Set([...e.vendor_ids, created.id])),
                      }
                    : e
                )
              : state.events,
        });
        get().appendAudit("Event updated", `Vendor added · ${created.name}`);
        return created;
      },

      updateVendor: (id, patch) => {
        const state = get();
        const existing = state.vendors.find((v) => v.id === id);
        if (!existing) return;
        set({
          vendors: state.vendors.map((v) => (v.id === id ? { ...v, ...patch } : v)),
        });
        get().appendAudit("Event updated", `Vendor updated · ${existing.name}`);
      },

      linkVendorToEvent: (vendorId, eventId) => {
        const state = get();
        const vendor = state.vendors.find((v) => v.id === vendorId);
        const event = state.events.find((e) => e.id === eventId);
        if (!vendor || !event) return;
        set({
          vendors: state.vendors.map((v) =>
            v.id === vendorId
              ? {
                  ...v,
                  linked_event_ids: Array.from(
                    new Set([...v.linked_event_ids, eventId])
                  ),
                }
              : v
          ),
          events: state.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  vendor_ids: Array.from(new Set([...e.vendor_ids, vendorId])),
                }
              : e
          ),
        });
        get().appendAudit(
          "Event updated",
          `Linked ${vendor.name} to ${event.event_code}`
        );
      },

      unlinkVendorFromEvent: (vendorId, eventId) => {
        const state = get();
        const vendor = state.vendors.find((v) => v.id === vendorId);
        const event = state.events.find((e) => e.id === eventId);
        if (!vendor || !event) return;
        set({
          vendors: state.vendors.map((v) =>
            v.id === vendorId
              ? {
                  ...v,
                  linked_event_ids: v.linked_event_ids.filter((id) => id !== eventId),
                }
              : v
          ),
          events: state.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  vendor_ids: e.vendor_ids.filter((id) => id !== vendorId),
                }
              : e
          ),
        });
        get().appendAudit(
          "Event updated",
          `Unlinked ${vendor.name} from ${event.event_code}`
        );
      },

      deleteDocument: (id) => {
        const state = get();
        const existing = state.documents.find((d) => d.id === id) ?? null;
        if (!existing) return null;
        set({ documents: state.documents.filter((d) => d.id !== id) });
        get().appendAudit(
          "Document deleted",
          `${existing.event_code} · ${existing.file_name}`
        );
        return existing;
      },

      restoreDocument: (doc) => {
        set({ documents: [doc, ...get().documents] });
      },

      inviteUser: (fullName, email, role) => {
        const state = get();
        const actor = getEffectiveUser(state);
        if (!canAccessAdmin(actor.role)) return null;
        const cleanName = fullName.trim();
        const cleanEmail = email.trim().toLowerCase();
        const initials = cleanName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() ?? "")
          .join("");
        const invited: UserProfile = {
          id: `usr-${Date.now()}`,
          full_name: cleanName,
          email: cleanEmail,
          initials: initials || "WU",
          role,
          status: "Invited",
          title: role,
          last_login_utc: null,
          invited_by: actor.full_name,
        };
        set({ users: [...state.users, invited] });
        get().appendAudit("User invited", `${cleanEmail} (${role})`);
        return invited;
      },

      changeUserRole: (userId, nextRole) => {
        const state = get();
        const target = state.users.find((u) => u.id === userId);
        if (!target || target.role === "Super Admin") return;
        set({
          users: state.users.map((u) =>
            u.id === userId ? { ...u, role: nextRole } : u
          ),
        });
        get().appendAudit(
          "Role changed",
          `${target.email}: ${target.role} → ${nextRole}`
        );
      },

      deactivateUser: (userId) => {
        const state = get();
        const target = state.users.find((u) => u.id === userId);
        if (!target || target.role === "Super Admin") return;
        set({
          users: state.users.map((u) =>
            u.id === userId ? { ...u, status: "Deactivated" } : u
          ),
        });
        get().appendAudit("User deactivated", target.email);
      },

      toggleWorkflowRule: (id) => {
        const state = get();
        const target = state.workflowRules.find((r) => r.id === id);
        if (!target) return;
        const nextEnabled = !target.enabled;
        set({
          workflowRules: state.workflowRules.map((r) =>
            r.id === id ? { ...r, enabled: nextEnabled } : r
          ),
        });
        get().appendAudit(
          "Workflow rule updated",
          `${target.name} → ${nextEnabled ? "Enabled" : "Disabled"}`
        );
      },

      saveWorkflowRule: (rule) => {
        const state = get();
        const exists = rule.id
          ? state.workflowRules.some((r) => r.id === rule.id)
          : false;
        const saved: WorkflowRule = {
          ...rule,
          id: rule.id ?? `wf-${Date.now()}`,
        };
        set({
          workflowRules: exists
            ? state.workflowRules.map((r) => (r.id === saved.id ? saved : r))
            : [saved, ...state.workflowRules],
        });
        get().appendAudit(
          "Workflow rule updated",
          `${exists ? "Updated" : "Created"} ${saved.name}`
        );
        return saved;
      },

      deleteWorkflowRule: (id) => {
        const state = get();
        const target = state.workflowRules.find((r) => r.id === id);
        if (!target) return;
        set({
          workflowRules: state.workflowRules.filter((r) => r.id !== id),
        });
        get().appendAudit("Workflow rule updated", `Deleted ${target.name}`);
      },

      saveTemplate: (tpl) => {
        const state = get();
        const exists = tpl.id
          ? state.templates.some((t) => t.id === tpl.id)
          : false;
        const saved: EventTemplate = {
          ...tpl,
          id: tpl.id ?? `tpl-${Date.now()}`,
        };
        set({
          templates: exists
            ? state.templates.map((t) => (t.id === saved.id ? saved : t))
            : [...state.templates, saved],
        });
        get().appendAudit(
          "Event updated",
          `Template ${exists ? "updated" : "created"} · ${saved.name}`
        );
        return saved;
      },

      deleteTemplate: (id) => {
        const state = get();
        const target = state.templates.find((t) => t.id === id);
        if (!target) return;
        set({ templates: state.templates.filter((t) => t.id !== id) });
        get().appendAudit("Event updated", `Template removed · ${target.name}`);
      },

      resetData: () => {
        const fresh = createInitialData();
        syncRolesRegistry(fresh.roles);
        set({
          ...fresh,
          originalAdminUserId: null,
          demoRoleOverride: null,
        });
        get().appendAudit("Data reset", "Prototype local store restored to seed data");
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      merge: (persistedState, currentState) => {
        try {
          if (!persistedState || typeof persistedState !== "object") {
            return currentState;
          }
          const raw = persistedState as Omit<
            Partial<WmmStoreState>,
            "users" | "events" | "roles" | "demoRoleOverride"
          > & {
            users?: Array<UserProfile & { role?: string }>;
            events?: Array<EventRecord & { assigned_viewer_ids?: string[] }>;
            roles?: Array<RoleRecord>;
            demoRoleOverride?: string | null;
          };

          const baseWorkstreams =
            Array.isArray(raw.workstreams) && raw.workstreams.length > 0
              ? raw.workstreams
              : WORKSTREAMS.filter((w) => w !== "Other");
          const mergedWorkstreams = [...baseWorkstreams];
          if (Array.isArray(raw.customWorkstreams)) {
            for (const cw of raw.customWorkstreams) {
              if (
                typeof cw === "string" &&
                cw.trim() &&
                !mergedWorkstreams.some((w) => w.toLowerCase() === cw.toLowerCase())
              ) {
                mergedWorkstreams.push(cw);
              }
            }
          }

          const mergedVendorTypes =
            Array.isArray(raw.vendorTypes) && raw.vendorTypes.length > 0
              ? raw.vendorTypes
              : (VENDOR_TYPES.filter((t) => t !== "Other") as string[]);

          const mergedEventTypes =
            Array.isArray(raw.eventTypes) && raw.eventTypes.length > 0
              ? raw.eventTypes
              : ([...EVENT_TYPES] as string[]);

          const migratedUsers: UserProfile[] = Array.isArray(raw.users) && raw.users.length > 0
            ? raw.users.map((u) =>
                u && u.role === "Viewer"
                  ? {
                      ...u,
                      role: "Approver",
                      title: u.title === "Brand Observer" ? "Approver" : u.title,
                    }
                  : u
              )
            : currentState.users;

          const migratedEvents: EventRecord[] = Array.isArray(raw.events)
            ? raw.events.map((ev) => {
                if (!ev || typeof ev !== "object") return ev;
                const { assigned_viewer_ids: oldViewerIds, ...rest } = ev;
                const approverIds = Array.isArray(ev.assigned_approver_ids)
                  ? ev.assigned_approver_ids
                  : Array.isArray(oldViewerIds)
                  ? oldViewerIds
                  : [];
                return {
                  ...rest,
                  assigned_approver_ids: approverIds,
                  vendor_ids: Array.isArray(ev.vendor_ids) ? ev.vendor_ids : [],
                };
              })
            : currentState.events;

          const migratedRoles: RoleRecord[] =
            Array.isArray(raw.roles) && raw.roles.length > 0
              ? raw.roles.map((r) =>
                  r && r.name === "Viewer"
                    ? { ...r, id: "role-approver", name: "Approver" }
                    : r
                )
              : currentState.roles;

          const migratedDemoRole =
            raw.demoRoleOverride === "Viewer"
              ? "Approver"
              : raw.demoRoleOverride ?? null;

          syncRolesRegistry(migratedRoles);

          return {
            ...currentState,
            ...raw,
            users: migratedUsers,
            events: migratedEvents,
            tasks: Array.isArray(raw.tasks) ? raw.tasks : currentState.tasks,
            budgetLines: Array.isArray(raw.budgetLines)
              ? raw.budgetLines
              : currentState.budgetLines,
            vendors: Array.isArray(raw.vendors) ? raw.vendors : currentState.vendors,
            documents: Array.isArray(raw.documents)
              ? raw.documents
              : currentState.documents,
            notifications: Array.isArray(raw.notifications)
              ? raw.notifications
              : currentState.notifications,
            workflowRules: Array.isArray(raw.workflowRules)
              ? raw.workflowRules
              : currentState.workflowRules,
            templates: Array.isArray(raw.templates)
              ? raw.templates
              : currentState.templates,
            auditLog: Array.isArray(raw.auditLog)
              ? raw.auditLog
              : currentState.auditLog,
            savedFilterViews: Array.isArray(raw.savedFilterViews)
              ? raw.savedFilterViews
              : currentState.savedFilterViews,
            conflictResolutions: Array.isArray(raw.conflictResolutions)
              ? raw.conflictResolutions
              : currentState.conflictResolutions,
            wipCheckedIds: Array.isArray(raw.wipCheckedIds)
              ? raw.wipCheckedIds
              : currentState.wipCheckedIds,
            customWorkstreams: Array.isArray(raw.customWorkstreams)
              ? raw.customWorkstreams
              : currentState.customWorkstreams,
            workstreams: mergedWorkstreams,
            eventTypes: mergedEventTypes,
            vendorTypes: mergedVendorTypes,
            clients:
              Array.isArray(raw.clients) && raw.clients.length > 0
                ? raw.clients
                : currentState.clients,
            closureRequests: Array.isArray(raw.closureRequests)
              ? raw.closureRequests
              : currentState.closureRequests,
            roles: migratedRoles,
            eventComments:
              raw.eventComments && typeof raw.eventComments === "object"
                ? raw.eventComments
                : currentState.eventComments,
            filtersByScope:
              raw.filtersByScope && typeof raw.filtersByScope === "object"
                ? { ...currentState.filtersByScope, ...raw.filtersByScope }
                : currentState.filtersByScope,
            demoRoleOverride: migratedDemoRole,
          };
        } catch {
          // If saved data is corrupted or cannot be upgraded, fall back to seed data
          try {
            localStorage.removeItem(STORAGE_KEY);
          } catch {
            // ignore storage removal errors
          }
          return currentState;
        }
      },
      onRehydrateStorage: () => (state, error) => {
        if (error || !state) {
          queueMicrotask(() => {
            try {
              localStorage.removeItem(STORAGE_KEY);
            } catch {
              // ignore storage removal errors
            }
            try {
              useWmmStore.setState({
                ...createInitialData(),
                isAuthenticated: false,
                currentUserId: null,
                demoRoleOverride: null,
                hasHydrated: true,
              });
            } catch {
              // ignore if unmounted
            }
          });
          return;
        }
        state.setHasHydrated(true);
      },
      partialize: (state) => ({
        isAuthenticated: state.isAuthenticated,
        currentUserId: state.currentUserId,
        originalAdminUserId: state.originalAdminUserId,
        demoRoleOverride: state.demoRoleOverride,
        otpSession: state.otpSession,
        lastLockedReason: state.lastLockedReason,
        users: state.users,
        events: state.events,
        tasks: state.tasks,
        budgetLines: state.budgetLines,
        vendors: state.vendors,
        documents: state.documents,
        notifications: state.notifications,
        workflowRules: state.workflowRules,
        templates: state.templates,
        auditLog: state.auditLog,
        savedFilterViews: state.savedFilterViews,
        conflictResolutions: state.conflictResolutions,
        notificationPrefs: state.notificationPrefs,
        wipCheckedIds: state.wipCheckedIds,
        customWorkstreams: state.customWorkstreams,
        workstreams: state.workstreams,
        eventTypes: state.eventTypes,
        vendorTypes: state.vendorTypes,
        clients: state.clients,
        closureRequests: state.closureRequests,
        roles: state.roles,
        eventComments: state.eventComments,
        filtersByScope: state.filtersByScope,
      }),
    }
  )
);

/* ── Selectors (enforce Approver scoping & financial stripping) ─────────────── */

export function selectEffectiveUser(state: WmmStoreState): UserProfile {
  return getEffectiveUser(state);
}

/** Reference-stable primitive selector for RBAC checks (safe for useSyncExternalStore). */
export function selectEffectiveRole(state: WmmStoreState): RoleName {
  if (state.demoRoleOverride) return state.demoRoleOverride;
  const user =
    state.users.find((u) => u.id === state.currentUserId) ?? state.users[0];
  return user.role;
}

export function selectVisibleEvents(state: WmmStoreState): EventWithFinancials[] {
  const user = getEffectiveUser(state);
  const filtered =
    user.role === "Approver"
      ? state.events.filter((e) => e.assigned_approver_ids.includes(user.id))
      : state.events;

  return filtered.map((e) =>
    decorateEventForRole(e, state.budgetLines, user.role)
  );
}

export function selectVisibleTasks(state: WmmStoreState): TaskRecord[] {
  const user = getEffectiveUser(state);
  if (user.role === "Approver") {
    const visibleEventIds = new Set(
      state.events
        .filter((e) => e.assigned_approver_ids.includes(user.id))
        .map((e) => e.id)
    );
    return state.tasks.filter(
      (t) => t.owner_id === user.id || visibleEventIds.has(t.event_id)
    );
  }
  return state.tasks;
}

export function selectVisibleVendors(state: WmmStoreState): VendorRecord[] {
  const user = getEffectiveUser(state);
  return state.vendors.map((v) => sanitizeVendorForRole(v, user.role));
}

const EMPTY_BUDGET_LINES: BudgetLineRecord[] = [];

/** Strip all budget lines before they ever reach a component for Approver role. */
export function selectVisibleBudgetLines(state: WmmStoreState): BudgetLineRecord[] {
  const role = selectEffectiveRole(state);
  if (!canViewFinancials(role)) return EMPTY_BUDGET_LINES;
  return state.budgetLines;
}

export function selectScheduleConflicts(state: WmmStoreState): ConflictItem[] {
  const active = state.events.filter(isActiveEvent);
  const keepSet = new Set(
    state.conflictResolutions.filter((r) => r.keep_both).map((r) => r.conflict_key)
  );
  const conflicts: ConflictItem[] = [];

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const overlap = datesOverlapDays(a.start_date, a.end_date, b.start_date, b.end_date);
      if (overlap <= 0) continue;

      // Ops / Producer overlap
      if (a.ops_producer_id && a.ops_producer_id === b.ops_producer_id) {
        const user = state.users.find((u) => u.id === a.ops_producer_id);
        const key = `ops:${a.ops_producer_id}:${a.id}:${b.id}`;
        conflicts.push({
          key,
          kind: "Ops / Producer",
          resource_id: a.ops_producer_id,
          resource_name: user?.full_name ?? "Unknown Producer",
          event_a_id: a.id,
          event_a_code: a.event_code,
          event_a_name: a.name,
          event_a_dates: `${a.start_date} – ${a.end_date}`,
          event_b_id: b.id,
          event_b_code: b.event_code,
          event_b_name: b.name,
          event_b_dates: `${b.start_date} – ${b.end_date}`,
          overlap_days: overlap,
          keep_both: keepSet.has(key),
        });
      }

      // Vendor overlap
      const bVendors = new Set(b.vendor_ids);
      for (const vid of a.vendor_ids) {
        if (!bVendors.has(vid)) continue;
        const vendor = state.vendors.find((v) => v.id === vid);
        const key = `vendor:${vid}:${a.id}:${b.id}`;
        conflicts.push({
          key,
          kind: "Vendor",
          resource_id: vid,
          resource_name: vendor?.name ?? "Unknown Vendor",
          event_a_id: a.id,
          event_a_code: a.event_code,
          event_a_name: a.name,
          event_a_dates: `${a.start_date} – ${a.end_date}`,
          event_b_id: b.id,
          event_b_code: b.event_code,
          event_b_name: b.name,
          event_b_dates: `${b.start_date} – ${b.end_date}`,
          overlap_days: overlap,
          keep_both: keepSet.has(key),
        });
      }
    }
  }
  return conflicts;
}

export function formatTaskCode(task: Pick<TaskRecord, "id" | "task_code">): string {
  if (task.task_code && /^\d{4}$/.test(task.task_code)) {
    return task.task_code;
  }
  const match = task.id.match(/(\d+)$/);
  if (match) {
    const n = parseInt(match[1], 10);
    if (Number.isFinite(n) && n > 0 && n < 10000) {
      return String(n).padStart(4, "0");
    }
  }
  return "0001";
}

export function getNextTaskCode(tasks: TaskRecord[]): string {
  let maxNum = 0;
  for (const t of tasks) {
    const code = formatTaskCode(t);
    const n = parseInt(code, 10);
    if (Number.isFinite(n) && n > maxNum) maxNum = n;
  }
  return String(maxNum + 1).padStart(4, "0");
}

export function getNextEventCode(events: EventRecord[]): string {
  let maxNum = 0;
  for (const e of events) {
    const match = e.event_code.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `WMM-2026-${String(maxNum + 1).padStart(3, "0")}`;
}

export function findProducerConflicts(
  events: EventRecord[],
  opsProducerId: string,
  startDate: string,
  endDate: string,
  excludeEventId?: string
): EventRecord[] {
  if (!opsProducerId || !startDate || !endDate) return [];
  return events.filter((ev) => {
    if (ev.id === excludeEventId) return false;
    if (!isActiveEvent(ev)) return false;
    if (ev.ops_producer_id !== opsProducerId) return false;
    return datesOverlapDays(startDate, endDate, ev.start_date, ev.end_date) > 0;
  });
}

export function countActiveFilters(filters: FilterState): number {
  let count = 0;
  count += filters.formats.length;
  count += filters.stagesOrStatuses.length;
  count += filters.priorities.length;
  count += filters.owners.length;
  count += filters.clients.length;
  count += filters.paymentStatuses.length;
  if (filters.datePreset !== "all") count += 1;
  if (filters.dateFrom) count += 1;
  if (filters.dateTo) count += 1;
  return count;
}
