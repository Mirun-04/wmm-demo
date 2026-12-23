import type { BudgetLineRecord, EventWithFinancials, FilterState } from "@/types";

const TODAY_ISO = "2026-12-20";
const PLUS_7_ISO = "2026-12-27";
const PLUS_30_ISO = "2027-01-19";

/**
 * Shared filter logic for Events (List, Kanban, Gantt, and Filters drawer live count).
 * Does NOT compute money — only inspects already-attached record properties and payment statuses.
 */
export function filterEvents(
  events: EventWithFinancials[],
  filters: FilterState,
  currentUserId: string,
  budgetLines: BudgetLineRecord[]
): EventWithFinancials[] {
  const q = filters.search.trim().toLowerCase();

  return events.filter((event) => {
    if (q) {
      const hay = `${event.event_code} ${event.name} ${event.client_name} ${event.city ?? ""} ${event.stage}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (filters.quickPill === "My Items") {
      if (
        event.owner_id !== currentUserId &&
        event.ops_producer_id !== currentUserId &&
        !event.assigned_approver_ids.includes(currentUserId)
      ) {
        return false;
      }
    } else if (filters.quickPill === "Next 30 Days") {
      if (event.start_date < TODAY_ISO || event.start_date > PLUS_30_ISO) return false;
    } else if (filters.quickPill === "Overdue") {
      if (event.health !== "Overdue") return false;
    } else if (filters.quickPill === "Blocked") {
      if (event.stage !== "On Hold" && !event.risk_flag) return false;
    } else if (filters.quickPill === "Pending PO") {
      if (
        event.po_sow_status !== "Not Received" &&
        event.po_sow_status !== "Requested"
      ) {
        return false;
      }
    }

    if (filters.formats.length > 0 && !filters.formats.includes(event.format)) {
      return false;
    }

    if (
      filters.stagesOrStatuses.length > 0 &&
      !filters.stagesOrStatuses.includes(event.stage)
    ) {
      return false;
    }

    if (
      filters.priorities.length > 0 &&
      !filters.priorities.includes(event.priority)
    ) {
      return false;
    }

    if (
      filters.owners.length > 0 &&
      !filters.owners.includes(event.owner_id) &&
      !filters.owners.includes(event.ops_producer_id)
    ) {
      return false;
    }

    if (
      filters.clients.length > 0 &&
      !filters.clients.includes(event.client_name)
    ) {
      return false;
    }

    if (filters.paymentStatuses.length > 0) {
      const eventPaymentStatuses = budgetLines
        .filter((b) => b.event_id === event.id)
        .map((b) => b.payment_status);
      const matchesAny = filters.paymentStatuses.some((ps) =>
        eventPaymentStatuses.includes(ps)
      );
      if (!matchesAny) return false;
    }

    if (filters.datePreset === "next-7") {
      if (event.start_date < TODAY_ISO || event.start_date > PLUS_7_ISO) return false;
    } else if (filters.datePreset === "next-30") {
      if (event.start_date < TODAY_ISO || event.start_date > PLUS_30_ISO) return false;
    } else if (filters.datePreset === "this-quarter") {
      if (event.start_date < "2027-01-01" || event.start_date > "2027-03-31") {
        return false;
      }
    } else if (filters.datePreset === "overdue") {
      if (event.end_date >= TODAY_ISO && event.health !== "Overdue") return false;
    }

    if (filters.dateFrom && event.end_date < filters.dateFrom) return false;
    if (filters.dateTo && event.start_date > filters.dateTo) return false;

    return true;
  });
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}
