/**
 * TEMPORARY STAND-IN FOR THE DATABASE TRIGGER.
 *
 * All money math for the frontend prototype lives exclusively in this file.
 * Never compute budget, cost, revenue, variance, gross profit, or margin anywhere else.
 * DELETE THIS FILE when Supabase Postgres triggers are connected.
 */

import { canViewFinancials } from "@/lib/rbac";
import type {
  BudgetLineCalculated,
  BudgetLineRecord,
  EventFinancials,
  EventRecord,
  EventWithFinancials,
  RoleName,
  VendorRecord,
} from "@/types";

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Format an INR amount using Indian grouping (e.g., ₹ 18,42,000 or -₹ 1,20,000).
 */
export function formatINR(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) {
    return "—";
  }
  const isNeg = amount < 0;
  const absRounded = Math.round(Math.abs(amount));
  const formatted = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(absRounded);
  return isNeg ? `-₹ ${formatted}` : `₹ ${formatted}`;
}

export function formatPct(value: number | undefined | null): string {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return "—";
  }
  return `${round2(value).toFixed(2)}%`;
}

/**
 * Per-line calculated variances:
 * - Budget Variance = approved - committed
 * - Actual vs Approved = approved - actual
 * - Over budget by = max(0, actual - approved) for Cost lines
 */
export function calculateBudgetLine(line: BudgetLineRecord): BudgetLineCalculated {
  const budget_variance_inr = round2(line.approved_inr - line.committed_inr);
  const actual_vs_approved_inr = round2(line.approved_inr - line.actual_inr);
  const over_budget_by_inr =
    line.line_type === "Cost" && line.actual_inr > line.approved_inr
      ? round2(line.actual_inr - line.approved_inr)
      : 0;

  return {
    ...line,
    budget_variance_inr,
    actual_vs_approved_inr,
    over_budget_by_inr,
  };
}

/**
 * Event roll-up matching SPEC.md & PATCH:
 * - budget_inr = sum of APPROVED on Cost lines (events.budget_inr)
 * - actual_cost_inr = sum of actual on Cost lines
 * - committed_cost_inr = sum of committed on Cost lines
 * - revenue_inr = sum of revenue on Revenue lines
 * - gross_profit_inr = revenue_inr - actual_cost_inr
 * - margin_pct = (gross_profit_inr / revenue_inr) * 100 to 2 decimals (0 if revenue is 0)
 */
export function calculateEventFinancials(
  eventId: string,
  budgetLines: BudgetLineRecord[]
): EventFinancials {
  const lines = budgetLines.filter((line) => line.event_id === eventId);

  let budget_inr = 0;
  let actual_cost_inr = 0;
  let committed_cost_inr = 0;
  let revenue_inr = 0;

  for (const line of lines) {
    if (line.line_type === "Cost") {
      budget_inr += line.approved_inr;
      actual_cost_inr += line.actual_inr;
      committed_cost_inr += line.committed_inr;
    } else if (line.line_type === "Revenue") {
      revenue_inr += line.revenue_inr;
    }
  }

  budget_inr = round2(budget_inr);
  actual_cost_inr = round2(actual_cost_inr);
  committed_cost_inr = round2(committed_cost_inr);
  revenue_inr = round2(revenue_inr);

  const gross_profit_inr = round2(revenue_inr - actual_cost_inr);
  const margin_pct =
    revenue_inr === 0 ? 0 : round2((gross_profit_inr / revenue_inr) * 100);

  return {
    budget_inr,
    actual_cost_inr,
    committed_cost_inr,
    revenue_inr,
    gross_profit_inr,
    margin_pct,
  };
}

/**
 * Portfolio roll-up across a list of events.
 */
export function calculatePortfolioFinancials(
  eventIds: string[],
  budgetLines: BudgetLineRecord[]
): EventFinancials {
  const idSet = new Set(eventIds);
  let budget_inr = 0;
  let actual_cost_inr = 0;
  let committed_cost_inr = 0;
  let revenue_inr = 0;

  for (const line of budgetLines) {
    if (!idSet.has(line.event_id)) continue;
    if (line.line_type === "Cost") {
      budget_inr += line.approved_inr;
      actual_cost_inr += line.actual_inr;
      committed_cost_inr += line.committed_inr;
    } else {
      revenue_inr += line.revenue_inr;
    }
  }

  budget_inr = round2(budget_inr);
  actual_cost_inr = round2(actual_cost_inr);
  committed_cost_inr = round2(committed_cost_inr);
  revenue_inr = round2(revenue_inr);

  const gross_profit_inr = round2(revenue_inr - actual_cost_inr);
  const margin_pct =
    revenue_inr === 0 ? 0 : round2((gross_profit_inr / revenue_inr) * 100);

  return {
    budget_inr,
    actual_cost_inr,
    committed_cost_inr,
    revenue_inr,
    gross_profit_inr,
    margin_pct,
  };
}

/**
 * Attach calculated financials to an event, or strip them entirely for Approver role.
 * Mirrors server-side RBAC stripping — never hide financial values with CSS.
 */
export function decorateEventForRole(
  event: EventRecord,
  budgetLines: BudgetLineRecord[],
  role: RoleName
): EventWithFinancials {
  if (!canViewFinancials(role)) {
    return { ...event };
  }
  return {
    ...event,
    financials: calculateEventFinancials(event.id, budgetLines),
  };
}

/**
 * Preview calculation for create/edit forms (locked read-only fields).
 * Still lives exclusively inside src/mock/financials.ts — never in components.
 */
export function calculatePreviewFinancials(
  revenue_inr: number,
  actual_cost_inr: number
): { gross_profit_inr: number; margin_pct: number } {
  const gross_profit_inr = round2(revenue_inr - actual_cost_inr);
  const margin_pct =
    revenue_inr === 0 ? 0 : round2((gross_profit_inr / revenue_inr) * 100);
  return { gross_profit_inr, margin_pct };
}

/**
 * Template preview roll-up (before lines are saved as BudgetLineRecords).
 */
export function calculateTemplateBudgetTotals(
  lines: Array<{ line_type: "Cost" | "Revenue"; estimate_inr: number }>
): {
  revenue_inr: number;
  cost_inr: number;
  gross_profit_inr: number;
  margin_pct: number;
} {
  let revenue_inr = 0;
  let cost_inr = 0;
  for (const l of lines) {
    if (l.line_type === "Revenue") revenue_inr += l.estimate_inr;
    else cost_inr += l.estimate_inr;
  }
  revenue_inr = round2(revenue_inr);
  cost_inr = round2(cost_inr);
  const { gross_profit_inr, margin_pct } = calculatePreviewFinancials(
    revenue_inr,
    cost_inr
  );
  return { revenue_inr, cost_inr, gross_profit_inr, margin_pct };
}

/**
 * Spend-by-category aggregation for Budget donut chart (Cost lines only).
 */
export function calculateSpendByCategory(
  budgetLines: BudgetLineRecord[]
): Array<{ category: string; actual_inr: number }> {
  const map = new Map<string, number>();
  for (const line of budgetLines) {
    if (line.line_type !== "Cost" || line.actual_inr <= 0) continue;
    map.set(line.category, round2((map.get(line.category) ?? 0) + line.actual_inr));
  }
  return Array.from(map.entries())
    .map(([category, actual_inr]) => ({ category, actual_inr }))
    .sort((a, b) => b.actual_inr - a.actual_inr);
}

/**
 * Top vendor spend aggregation for Vendors bar chart (Cost lines linked by vendor_id or payee).
 */
export function calculateTopVendorSpend(
  budgetLines: BudgetLineRecord[],
  vendors: VendorRecord[]
): Array<{ vendor_id: string | null; vendor_name: string; actual_inr: number }> {
  const vendorNameById = new Map(vendors.map((v) => [v.id, v.name]));
  const map = new Map<string, { vendor_id: string | null; vendor_name: string; actual_inr: number }>();

  for (const line of budgetLines) {
    if (line.line_type !== "Cost" || line.actual_inr <= 0) continue;
    if (!line.vendor_id) continue;
    const name = vendorNameById.get(line.vendor_id) ?? line.vendor_payee;
    const prev = map.get(line.vendor_id);
    map.set(line.vendor_id, {
      vendor_id: line.vendor_id,
      vendor_name: name,
      actual_inr: round2((prev?.actual_inr ?? 0) + line.actual_inr),
    });
  }

  return Array.from(map.values())
    .sort((a, b) => b.actual_inr - a.actual_inr)
    .slice(0, 8);
}

/**
 * Strip financial fields from vendor records when viewed by Approver role.
 */
export function sanitizeVendorForRole(
  vendor: VendorRecord,
  role: RoleName
): VendorRecord {
  if (!canViewFinancials(role)) {
    const { quote_inr: _q, negotiated_final_inr: _n, ...rest } = vendor;
    void _q;
    void _n;
    return rest;
  }
  return { ...vendor };
}

/**
 * PATCH 2 budget limit check (lives strictly in src/mock/financials.ts):
 * - Applies ONLY to Committed and Actual on Cost lines (never Revenue).
 * - Compares event totals against the event's Approved Budget.
 * - Lines already over budget stay allowed as long as the edit does not increase the excess.
 */
export function checkEventCostLimit(
  eventId: string,
  prevLines: BudgetLineRecord[],
  nextLines: BudgetLineRecord[]
): {
  blocked: boolean;
  metric: "committed" | "actual" | null;
  approved_inr: number;
  next_total_inr: number;
  prev_excess_inr: number;
  excess_inr: number;
} {
  const prevFin = calculateEventFinancials(eventId, prevLines);
  const nextFin = calculateEventFinancials(eventId, nextLines);

  const prevCommittedExcess = Math.max(0, round2(prevFin.committed_cost_inr - prevFin.budget_inr));
  const nextCommittedExcess = Math.max(0, round2(nextFin.committed_cost_inr - nextFin.budget_inr));

  const prevActualExcess = Math.max(0, round2(prevFin.actual_cost_inr - prevFin.budget_inr));
  const nextActualExcess = Math.max(0, round2(nextFin.actual_cost_inr - nextFin.budget_inr));

  if (nextCommittedExcess > prevCommittedExcess) {
    return {
      blocked: true,
      metric: "committed",
      approved_inr: nextFin.budget_inr,
      next_total_inr: nextFin.committed_cost_inr,
      prev_excess_inr: prevCommittedExcess,
      excess_inr: nextCommittedExcess,
    };
  }

  if (nextActualExcess > prevActualExcess) {
    return {
      blocked: true,
      metric: "actual",
      approved_inr: nextFin.budget_inr,
      next_total_inr: nextFin.actual_cost_inr,
      prev_excess_inr: prevActualExcess,
      excess_inr: nextActualExcess,
    };
  }

  return {
    blocked: false,
    metric: null,
    approved_inr: nextFin.budget_inr,
    next_total_inr: nextFin.actual_cost_inr,
    prev_excess_inr: prevActualExcess,
    excess_inr: nextActualExcess,
  };
}
