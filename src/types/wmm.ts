import type {
  AUDIT_ACTIONS,
  BUDGET_CATEGORIES,
  BUDGET_LINE_TYPES,
  CLOSURE_STATUSES,
  CONTRACT_NDA_STATUSES,
  DOCUMENT_TYPES,
  ESTIMATE_STATUSES,
  EVENT_FORMATS,
  EVENT_HEALTH_VALUES,
  EVENT_STAGES,
  EVENT_TYPES,
  FILTER_QUICK_PILLS,
  NOTIFICATION_TYPES,
  PAYMENT_STATUSES,
  PO_SOW_STATUSES,
  PRIORITIES,
  REGISTRATION_STATUSES,
  ROLES,
  TASK_STATUSES,
  USER_STATUSES,
  VENDOR_PO_STATUSES,
  VENDOR_TYPES,
  WORKFLOW_ACTIONS,
  WORKFLOW_TRIGGERS,
  WORKSTREAMS,
} from "@/lib/constants";

export type RoleName = (typeof ROLES)[number] | (string & {});
export type UserStatus = (typeof USER_STATUSES)[number];
export type EventStage = (typeof EVENT_STAGES)[number];
export type EventHealth = (typeof EVENT_HEALTH_VALUES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type EventFormat = (typeof EVENT_FORMATS)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export type EventType = (typeof EVENT_TYPES)[number];
export type EstimateStatus = (typeof ESTIMATE_STATUSES)[number];
export type PoSowStatus = (typeof PO_SOW_STATUSES)[number];
export type ClosureStatus = (typeof CLOSURE_STATUSES)[number];
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];
export type BudgetLineType = (typeof BUDGET_LINE_TYPES)[number];
export type Workstream = (typeof WORKSTREAMS)[number];
export type VendorType = (typeof VENDOR_TYPES)[number];
export type VendorPoStatus = (typeof VENDOR_PO_STATUSES)[number];
export type ContractNdaStatus = (typeof CONTRACT_NDA_STATUSES)[number];
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];
export type WorkflowTrigger = (typeof WORKFLOW_TRIGGERS)[number];
export type WorkflowAction = (typeof WORKFLOW_ACTIONS)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type FilterQuickPill = (typeof FILTER_QUICK_PILLS)[number];
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  initials: string;
  role: RoleName;
  status: UserStatus;
  title: string;
  last_login_utc: string | null;
  invited_by?: string;
}

export interface ClientContact {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
}

export interface ClientRecord {
  id: string;
  name: string;
  billing_address: string;
  shipping_address: string;
  gst_number: string;
  primary_contact_name: string;
  primary_contact_role: string;
  primary_contact_email: string;
  primary_contact_phone: string;
  additional_contacts: ClientContact[];
}

export interface EventRecord {
  id: string;
  event_code: string;
  client_name: string;
  name: string;
  event_type: EventType | (string & {});
  objective: string;
  format: EventFormat;
  stage: EventStage;
  health: EventHealth;
  priority: Priority;
  owner_id: string; // Event Owner / CS Lead
  ops_producer_id: string; // Ops / Producer
  assigned_approver_ids: string[];
  client_contact: string;
  brief_date: string; // YYYY-MM-DD
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  expected_audience: number;
  // Format-adaptive fields
  city?: string;
  venue_address?: string;
  virtual_platform?: string;
  link_owner?: string;
  registration_status?: RegistrationStatus;
  // Commercial metadata (money figures come ONLY from financials.ts)
  estimate_status: EstimateStatus;
  client_approval_date: string | null;
  po_sow_status: PoSowStatus;
  po_sow_reference: string;
  // Next action and closure
  next_action: string;
  next_action_owner_id: string;
  next_action_due_date: string;
  risk_flag: boolean;
  risk_note: string;
  post_event_report_due: string;
  closure_status: ClosureStatus;
  notes: string;
  vendor_ids: string[];
}

export interface EventFinancials {
  budget_inr: number; // Sum of approved on Cost lines
  actual_cost_inr: number; // Sum of actual on Cost lines
  committed_cost_inr: number; // Sum of committed on Cost lines
  revenue_inr: number; // Sum of revenue on Revenue lines
  gross_profit_inr: number; // revenue - actual_cost
  margin_pct: number; // (gross_profit / revenue) * 100 to 2 decimals, 0 if revenue is 0
}

/** EventRecord enriched with calculated financials (stripped for Approver role). */
export interface EventWithFinancials extends EventRecord {
  financials?: EventFinancials;
}

export interface CommentAttachment {
  id: string;
  name: string;
  size_label: string;
  url?: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  author_id: string;
  body: string;
  mentions: string[]; // user ids
  created_at_utc: string;
  attachments: CommentAttachment[];
}

export interface TaskRecord {
  id: string;
  task_code?: string; // 4-digit Task ID (e.g. "0001")
  event_id: string;
  event_code: string;
  title: string;
  description: string;
  workstream: Workstream | (string & {});
  status: TaskStatus;
  priority: Priority;
  owner_id: string;
  approver_id: string;
  vendor_id?: string | null;
  start_date: string; // YYYY-MM-DD
  due_date: string; // YYYY-MM-DD or "" when unset
  completion_date?: string | null; // auto-set when status becomes Done
  dependency_task_id: string | null;
  blocker_note: string;
  comments: TaskComment[];
}

export interface BudgetLineRecord {
  id: string;
  event_id: string;
  event_code: string;
  line_type: BudgetLineType;
  category: BudgetCategory;
  description: string;
  vendor_id: string | null;
  vendor_payee: string;
  estimate_inr: number;
  approved_inr: number;
  committed_inr: number;
  actual_inr: number;
  revenue_inr: number;
  po_invoice_ref: string;
  payment_status: PaymentStatus;
  finance_approval: "None" | "Pending" | "Approved" | "Rejected";
  is_po_or_invoice_line: boolean;
}

export interface BudgetLineCalculated extends BudgetLineRecord {
  budget_variance_inr: number; // approved - committed
  actual_vs_approved_inr: number; // approved - actual
  over_budget_by_inr: number; // max(0, actual - approved)
}

export interface VendorRecord {
  id: string;
  name: string;
  vendor_type: VendorType | (string & {});
  formats_supported: EventFormat[];
  city: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  quote_inr?: number; // stripped for Approver role
  negotiated_final_inr?: number; // stripped for Approver role
  po_status: VendorPoStatus;
  contract_nda_status: ContractNdaStatus;
  payment_status: PaymentStatus;
  contract_nda_file_name?: string;
  contract_nda_file_ext?: string;
  contract_nda_file_mime?: string;
  contract_nda_file_size?: number;
  backup_contingency: string;
  performance_notes: string;
  linked_event_ids: string[];
}

export interface DocumentRecord {
  id: string;
  event_id: string;
  event_code: string;
  title: string;
  doc_type: DocumentType;
  file_name: string;
  file_ext: "PDF" | "DOCX" | "XLSX" | "PNG" | "JPG" | "JPEG" | "CSV";
  file_size_bytes: number;
  uploaded_by_id: string;
  uploaded_at_utc: string;
  notes: string;
  preview_summary: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  read: boolean;
  created_at_utc: string;
  href: string;
  recipient_id: string;
  is_mention?: boolean;
}

export interface WorkflowRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: WorkflowTrigger;
  condition_summary: string;
  action: WorkflowAction;
  description: string;
}

export interface TemplateTaskSpec {
  id: string;
  title: string;
  workstream: Workstream | (string & {});
  offset_days: number; // e.g., -30, -14, -1 relative to start_date
  priority: Priority;
}

export interface TemplateBudgetSpec {
  id: string;
  line_type: BudgetLineType;
  category: BudgetCategory;
  description: string;
  default_estimate_inr: number;
}

export interface EventTemplate {
  id: string;
  name: string;
  format: EventFormat;
  event_type: EventType;
  description: string;
  tasks: TemplateTaskSpec[];
  budget_lines: TemplateBudgetSpec[];
}

export interface AuditLogEntry {
  id: string;
  actor_name: string;
  actor_role: RoleName | "Anonymous";
  action: AuditAction;
  target: string;
  timestamp_utc: string;
  ip_address: string;
}

export interface FilterState {
  search: string;
  quickPill: FilterQuickPill;
  formats: EventFormat[];
  stagesOrStatuses: string[];
  priorities: Priority[];
  owners: string[];
  clients: string[];
  paymentStatuses: PaymentStatus[];
  datePreset: string;
  dateFrom: string;
  dateTo: string;
}

export interface SavedFilterView {
  id: string;
  scope: "events" | "tasks" | "budget" | "vendors" | "documents";
  name: string;
  filters: FilterState;
  created_at_utc: string;
}

export interface ConflictResolution {
  conflict_key: string;
  keep_both: boolean;
  resolved_at_utc: string;
}

export interface NotificationPreferences {
  in_app: boolean;
  email: boolean;
  task_assignment: boolean;
  due_in_48h: boolean;
  mentions: boolean;
  budget_alerts: boolean;
  weekly_wip_digest: boolean;
}

export interface OtpSessionState {
  email: string;
  role?: string;
  keepSignedIn: boolean;
  requestTimestamps: number[];
  failedAttempts: number;
  lastSentAt: number | null;
}

export interface RolePermissions {
  pages: {
    home: boolean;
    events: boolean;
    tasks: boolean;
    budget: boolean;
    vendors: boolean;
    documents: boolean;
    grievance: boolean;
    admin: boolean;
  };
  actions: {
    view_financials: boolean;
    edit_events: boolean;
    edit_tasks: boolean;
    edit_budget: boolean;
    approve_finance_lines: boolean;
    review_closure_requests: boolean;
    delete_records: boolean;
  };
}

export interface RoleRecord {
  id: string;
  name: string;
  description: string;
  is_system: boolean;
  permissions: RolePermissions;
}

export interface ClosureRequestRecord {
  id: string;
  event_id: string;
  event_code: string;
  event_name: string;
  requested_by_id: string;
  requested_by_name: string;
  evidence_file_name: string;
  evidence_file_ext: string;
  note: string;
  status: "Pending" | "Awaiting Admin Approval" | "Approved" | "Rejected";
  rejection_reason: string;
  approver_reviewed_by_name?: string | null;
  approver_reviewed_at_utc?: string | null;
  approver_note?: string;
  reviewed_by_name: string | null;
  created_at_utc: string;
  reviewed_at_utc: string | null;
}

export interface ConflictItem {
  key: string;
  kind: "Ops / Producer" | "Vendor";
  resource_id: string;
  resource_name: string;
  event_a_id: string;
  event_a_code: string;
  event_a_name: string;
  event_a_dates: string;
  event_b_id: string;
  event_b_code: string;
  event_b_name: string;
  event_b_dates: string;
  overlap_days: number;
  keep_both: boolean;
}
