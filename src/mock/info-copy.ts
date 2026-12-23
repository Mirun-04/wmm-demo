/**
 * Centralized InfoTip definitions matching SPEC.md Part 4 mandatory info icon rules.
 * Format: bold title, headline of 12 words or fewer, optional calculation & access notes.
 */

export interface InfoTipContent {
  title: string;
  headline: string;
  calculation?: string;
  access?: string;
}

export const INFO_COPY: Record<string, InfoTipContent> = {
  "gross-profit": {
    title: "Gross Profit",
    headline: "Revenue minus actual cost, calculated by the database.",
    calculation: "Sum of Revenue lines minus sum of Actual on Cost lines.",
    access: "Hidden (stripped from data) for Approver role.",
  },
  "margin-pct": {
    title: "Margin %",
    headline: "Share of revenue retained as gross profit.",
    calculation: "(Gross Profit ÷ Revenue) × 100 to 2 decimals; 0% if revenue is 0.",
    access: "Read-only calculated field. Stripped for Approver role.",
  },
  "budget-variance": {
    title: "Budget Variance",
    headline: "Approved budget minus committed vendor spend.",
    calculation: "Approved − Committed per line. Negative means over-committed.",
    access: "Visible to Finance, CS Lead, Ops, and Super Admin.",
  },
  "actual-vs-approved": {
    title: "Actual vs Approved",
    headline: "Approved budget minus invoiced actual spend.",
    calculation: "Approved − Actual per line. Flags lines over approved budget.",
    access: "Visible to Finance, CS Lead, Ops, and Super Admin.",
  },
  "budget-estimate": {
    title: "Estimate",
    headline: "Initial quoted cost before client or finance sign-off.",
    access: "Editable by Event Owner, Finance, and Super Admin.",
  },
  "budget-approved": {
    title: "Approved",
    headline: "Authorized budget ceiling for a line item.",
    calculation: "Event Budget sums Approved values on Cost lines only.",
    access: "Editable by Finance and Super Admin.",
  },
  "budget-committed": {
    title: "Committed",
    headline: "Contracted or PO-issued spend not yet fully invoiced.",
    access: "Editable by Ops, Finance, and Super Admin.",
  },
  "budget-actual": {
    title: "Actual",
    headline: "Invoiced or paid cost recorded against an event.",
    calculation: "Event Actual Cost sums Actual values on Cost lines only.",
    access: "Editable by Ops, Finance, and Super Admin.",
  },
  "budget-revenue": {
    title: "Revenue",
    headline: "Client-billed fee or sponsorship income on revenue lines.",
    access: "Ops / Producer cannot edit revenue. Stripped for Approver.",
  },
  stage: {
    title: "Event Stage",
    headline: "Current lifecycle step from brief through closure.",
    calculation: "Moving to Live / Executing requires PO/SOW Status = Received.",
    access: "Editable by Event Owner and Super Admin.",
  },
  health: {
    title: "Health",
    headline: "Delivery risk status based on deadlines and blockers.",
    access: "On track, Due soon, or Overdue — always shown with label.",
  },
  priority: {
    title: "Priority",
    headline: "Urgency tier used to order work queues.",
    access: "Critical, High, Medium, or Low.",
  },
  format: {
    title: "Format",
    headline: "Delivery mode that adapts required venue or platform fields.",
    access: "In-person, Virtual, or Hybrid.",
  },
  "executing-now": {
    title: "Executing Now",
    headline: "Active events currently in the Live / Executing stage.",
    calculation: "Count of events whose stage is Live / Executing.",
  },
  "overdue-blocked-tasks": {
    title: "Overdue / Blocked Tasks",
    headline: "Tasks past due date or held by a blocker.",
    calculation: "Tasks with status Blocked or past due and not Done.",
  },
  "next-30-days": {
    title: "Next 30 Days",
    headline: "Shows events or tasks scheduled within 30 days.",
    calculation: "Start or due date between today and today + 30 days.",
  },
  "pending-po": {
    title: "Pending PO",
    headline: "Items waiting on client PO or SOW receipt.",
    calculation: "Matches PO/SOW status Not Received or Requested.",
  },
  "save-filter-view": {
    title: "Save filter view",
    headline: "Stores the current filter set for quick reuse.",
    access: "Saved locally in your browser session.",
  },
  "keep-me-signed-in": {
    title: "Keep me signed in",
    headline: "Stay signed in 30 days instead of 7.",
    access: "Avoid enabling on shared devices.",
  },
  "schedule-conflict": {
    title: "Schedule Conflict",
    headline: "Same producer or vendor booked on overlapping active events.",
    calculation: "Checks active events whose start and end dates intersect.",
  },
  "po-sow-status": {
    title: "PO / SOW Status",
    headline: "Tracks receipt of signed client authorization documents.",
    calculation: "Required to be Received before moving to Live / Executing.",
  },
  "contract-nda-status": {
    title: "Contract / NDA Status",
    headline: "Legal agreement readiness for each vendor.",
    access: "Missing or expired items show alert pills.",
  },
  "payment-status": {
    title: "Payment Status",
    headline: "Tracks invoice and payout progress for budget lines.",
    access: "Updated by Finance and Super Admin.",
  },
  dependency: {
    title: "Dependency",
    headline: "Earlier task that must finish before this starts.",
  },
  "support-approver": {
    title: "Approver",
    headline: "Team member responsible for signing off this deliverable.",
  },
  workstream: {
    title: "Workstream",
    headline: "Functional track such as Venue, AV, or Finance.",
  },
  "closure-status": {
    title: "Closure Status",
    headline: "Reconciliation and post-event report completion state.",
    calculation: "Closing warns if reconciliation or report is still pending.",
  },
  "locked-fields": {
    title: "Locked Calculated Fields",
    headline: "Calculated automatically; cannot be edited manually.",
    calculation: "Computed solely in src/mock/financials.ts during prototype.",
  },
  "audit-time": {
    title: "Audit Timestamp",
    headline: "All times are in UTC.",
    access: "Immutable trail visible to Super Admin only.",
  },
  "role-super-admin": {
    title: "Super Admin",
    headline: "Full access including Admin menu, workflows, and delete.",
  },
  "role-event-owner": {
    title: "Event Owner / CS Lead",
    headline: "Creates and edits events, estimates, revenue, and tasks.",
  },
  "role-ops-producer": {
    title: "Ops / Producer",
    headline: "Manages tasks, execution, and vendors; no revenue edits.",
  },
  "role-finance": {
    title: "Finance",
    headline: "Approves or rejects PO/invoice lines; tasks are read-only.",
  },
  "role-approver": {
    title: "Approver",
    headline: "Assigned items only, no financials; approves/forwards closure requests.",
  },
  "workflow-when": {
    title: "Workflow Trigger (When)",
    headline: "Event or field change that starts this rule.",
  },
  "workflow-if": {
    title: "Workflow Condition (If)",
    headline: "Extra checks that must pass before acting.",
  },
  "workflow-then": {
    title: "Workflow Action (Then)",
    headline: "Automated gate, alert, checklist, or risk flag.",
  },
  "chart-stage-funnel": {
    title: "Events by Stage",
    headline: "Shows distribution of events across lifecycle stages.",
  },
  "chart-format-donut": {
    title: "Format Mix",
    headline: "Breaks portfolio down into In-person, Virtual, and Hybrid.",
  },
  "chart-events-grouped": {
    title: "Budget vs Actual vs Revenue",
    headline: "Compares approved cost, actual spend, and revenue per event.",
  },
  "chart-tasks-owner": {
    title: "Tasks by Owner",
    headline: "Shows workload across On Track, Due, Overdue, and Blocked.",
  },
  "chart-budget-waterfall": {
    title: "Budget Waterfall",
    headline: "Walks from revenue through costs to gross profit.",
  },
  "chart-spend-category": {
    title: "Spend by Category",
    headline: "Shares actual cost across budget categories.",
  },
  "chart-vendors-spend": {
    title: "Top Vendor Spend",
    headline: "Ranks vendors by actual spend on linked events.",
  },
  "delivery-controls": {
    title: "Delivery Controls",
    headline: "A blocked task past its due date counts in both rows.",
  },
  "audience-pax": {
    title: "Audience / Pax",
    headline: "Expected headcount attending this event.",
  },
};
