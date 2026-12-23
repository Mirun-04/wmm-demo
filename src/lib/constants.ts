/**
 * Single constants file for every list option set in the WMM Platform.
 * Designed so every option set can later become a database lookup table.
 */

export const ROLES = [
  "Super Admin",
  "Event Owner / CS Lead",
  "Ops / Producer",
  "Finance",
  "Approver",
] as const;

export const USER_STATUSES = ["Invited", "Active", "Deactivated"] as const;

export const EVENT_STAGES = [
  "Lead / Brief",
  "Estimating",
  "Awaiting Approval",
  "Confirmed",
  "Planning",
  "Ready to Execute",
  "Live / Executing",
  "Completed",
  "On Hold",
  "Cancelled",
] as const;

export const EVENT_HEALTH_VALUES = ["On track", "Due soon", "Overdue"] as const;

export const PRIORITIES = ["Critical", "High", "Medium", "Low"] as const;

export const EVENT_FORMATS = ["In-person", "Virtual", "Hybrid"] as const;

export const TASK_STATUSES = [
  "Not Started",
  "In Progress",
  "Blocked",
  "Review",
  "Done",
] as const;

export const PAYMENT_STATUSES = [
  "Not Applicable",
  "Not Started",
  "Invoice Pending",
  "Submitted for Payment",
  "Part Paid",
  "Paid",
  "On Hold",
] as const;

export const DOCUMENT_TYPES = [
  "Client PO",
  "SOW",
  "Vendor Quote",
  "Invoice",
  "Post-Event Report",
] as const;

export const EVENT_TYPES = [
  "Conference",
  "Seminar",
  "Corporate Event",
  "Activation",
  "Exhibition",
  "Webinar",
  "Workshop",
  "Roundtable",
  "Internal Activity",
  "Training",
  "Other",
] as const;

export const ESTIMATE_STATUSES = [
  "Draft",
  "Submitted",
  "Approved",
  "Rework Required",
  "Not Applicable",
] as const;

export const PO_SOW_STATUSES = [
  "Not Received",
  "Requested",
  "Received",
  "Not Applicable",
] as const;

export const CLOSURE_STATUSES = [
  "Open",
  "Pending Reconciliation",
  "Report Pending",
  "Closed",
] as const;

export const BUDGET_CATEGORIES = [
  "Venue",
  "Food & Beverage",
  "AV / Sound",
  "Fabrication / Branding",
  "Décor",
  "Travel",
  "Accommodation",
  "Speaker / Talent",
  "Platform / Streaming",
  "Registration",
  "Printing / Collateral",
  "Staffing",
  "Logistics",
  "Agency Fee",
  "Taxes",
  "Other",
] as const;

export const BUDGET_LINE_TYPES = ["Cost", "Revenue"] as const;

export const WORKSTREAMS = [
  "Client Servicing",
  "Creative / Design",
  "Production / Fabrication",
  "Venue",
  "AV / Technical",
  "Speaker / Content",
  "Registration",
  "Invites / Marketing",
  "Travel / Logistics",
  "Procurement",
  "Finance",
  "Virtual Platform",
  "Reporting",
  "Other",
] as const;

export const VENDOR_TYPES = [
  "Venue",
  "AV / Sound",
  "Fabrication / Printing",
  "Décor",
  "Catering",
  "Travel",
  "Accommodation",
  "Host / Emcee",
  "Speaker / Talent",
  "Virtual Platform",
  "Streaming / Production",
  "Registration Tool",
  "Engagement Tool",
  "Photography / Video",
  "Staffing",
  "Other",
] as const;

export const VENDOR_PO_STATUSES = [
  "Not Required",
  "Not Raised",
  "Requested",
  "Issued",
  "Closed",
] as const;

export const CONTRACT_NDA_STATUSES = [
  "Not Required",
  "Pending",
  "Under Review",
  "Signed",
  "Expired",
] as const;

export const REGISTRATION_STATUSES = [
  "Not Started",
  "Setup in Progress",
  "Live",
  "Closed",
] as const;

export const WORKFLOW_TRIGGERS = [
  "Event Stage Changed",
  "Task Status = Blocked",
  "Task Due in 48h",
  "Actual Cost > Approved Budget",
  "PO Status = Pending",
] as const;

export const WORKFLOW_ACTIONS = [
  "Block Stage Transition",
  "Auto-Assign Task Checklist",
  "Send In-App & Email Alert",
  "Mark Event At-Risk",
] as const;

export const AUDIT_ACTIONS = [
  "Successful login",
  "Failed OTP attempt",
  "OTP locked",
  "User invited",
  "Role changed",
  "User deactivated",
  "Event created",
  "Event updated",
  "Event stage changed",
  "Event closed",
  "Event reopened",
  "Event deleted",
  "Task updated",
  "Budget line updated",
  "PO approved",
  "PO rejected",
  "Document uploaded",
  "Document deleted",
  "Workflow rule updated",
  "Conflict resolved",
  "Data reset",
] as const;

export const CLIENTS = [
  "Aurora Motors",
  "Kestrel Consumer",
  "Vantage Infotech",
  "Meridian Bank",
  "Solace Agro",
  "Blueleaf Wellness",
] as const;

export const FILTER_QUICK_PILLS = [
  "All",
  "My Items",
  "Next 30 Days",
  "Overdue",
  "Blocked",
  "Pending PO",
] as const;

export const DATE_RANGE_PRESETS = [
  { id: "all", label: "All dates" },
  { id: "next-7", label: "Next 7 days" },
  { id: "next-30", label: "Next 30 days" },
  { id: "this-quarter", label: "Q1 2027" },
  { id: "overdue", label: "Past due" },
] as const;

export const ALLOWED_UPLOAD_EXTENSIONS = [".pdf", ".docx", ".xlsx", ".png"] as const;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export const NOTIFICATION_TYPES = ["assignment", "mention", "budget", "due-soon", "workflow"] as const;
