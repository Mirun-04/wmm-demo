import type {
  BudgetLineRecord,
  RoleName,
  RolePermissions,
  RoleRecord,
} from "@/types";

const DEFAULT_ROLE_NAMES = new Set([
  "Super Admin",
  "Event Owner / CS Lead",
  "Ops / Producer",
  "Finance",
  "Approver",
]);

/**
 * Live registry of store-managed RoleRecords synced by src/mock/store.ts.
 * Lets pure RBAC helpers honor custom roles' saved JSONB permissions without circular imports.
 */
let activeRolesRegistry: RoleRecord[] = [];

export function syncRolesRegistry(roles: RoleRecord[]): void {
  activeRolesRegistry = roles;
}

function getCustomRolePermissions(role: RoleName): RolePermissions | null {
  if (DEFAULT_ROLE_NAMES.has(role)) return null;
  const found = activeRolesRegistry.find((r) => r.name === role);
  return found ? found.permissions : null;
}

export function canAccessPage(
  role: RoleName,
  page: keyof RolePermissions["pages"]
): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.pages[page];
  if (page === "admin") return role === "Super Admin";
  if (page === "budget") return role !== "Approver";
  return true;
}

export function canViewFinancials(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.view_financials;
  return role !== "Approver";
}

export function canAccessAdmin(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.pages.admin;
  return role === "Super Admin";
}

export function canAccessBudgetPage(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.pages.budget && custom.actions.view_financials;
  return role !== "Approver";
}

export function canEditEvents(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.edit_events;
  return (
    role === "Super Admin" ||
    role === "Event Owner / CS Lead" ||
    role === "Ops / Producer"
  );
}

export function canEditRevenue(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.edit_budget && custom.actions.view_financials;
  return role === "Super Admin" || role === "Event Owner / CS Lead" || role === "Finance";
}

/** Super Admin and Finance have full edit rights on Budget Tracker lines, Payment Status, and PO approvals. */
export function canFullEditBudgetLines(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.edit_budget && custom.actions.view_financials;
  return role === "Super Admin" || role === "Finance";
}

/** Granular field-level edit rights on Budget Tracker lines. */
export function canEditBudgetLineField(
  role: RoleName,
  field: keyof Pick<
    BudgetLineRecord,
    | "description"
    | "vendor_payee"
    | "po_invoice_ref"
    | "estimate_inr"
    | "approved_inr"
    | "committed_inr"
    | "actual_inr"
    | "revenue_inr"
    | "payment_status"
  >
): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.edit_budget && custom.actions.view_financials;
  if (role === "Super Admin" || role === "Finance") return true;
  if (role === "Event Owner / CS Lead") {
    return field === "estimate_inr" || field === "revenue_inr";
  }
  if (role === "Ops / Producer") {
    return field === "actual_inr";
  }
  return false;
}

export function canEditBudgetCeiling(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.edit_budget && custom.actions.approve_finance_lines;
  return role === "Super Admin" || role === "Finance";
}

export function canEditTasks(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.edit_tasks;
  return role === "Super Admin" || role === "Event Owner / CS Lead" || role === "Ops / Producer";
}

export function canApproveFinanceLines(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.approve_finance_lines;
  return role === "Super Admin" || role === "Finance";
}

export function canReviewClosureRequests(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.review_closure_requests;
  return role === "Super Admin" || role === "Approver";
}

export function canApproveFinalClosure(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.pages.admin && custom.actions.review_closure_requests;
  return role === "Super Admin";
}

export function canDeleteRecords(role: RoleName): boolean {
  const custom = getCustomRolePermissions(role);
  if (custom) return custom.actions.delete_records;
  return role === "Super Admin";
}
