"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Plus } from "lucide-react";
import {
  CONTRACT_NDA_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/constants";
import { formatShortEventId } from "@/lib/event-code";
import { formatINR, sanitizeVendorForRole } from "@/mock/financials";
import { formatCsvMoney } from "@/lib/csv";
import {
  exportCsv,
  exportExcel,
  exportPdf,
  type ExportColumnDef,
} from "@/lib/export";
import { canViewFinancials } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type {
  ContractNdaStatus,
  FilterState,
  VendorPoStatus,
  VendorRecord,
} from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { FilterBar } from "@/components/shared/filter-bar";
import { ExportMenu } from "@/components/shared/export-menu";
import { InfoTip } from "@/components/shared/info-tip";
import {
  EmptyState,
  SkeletonTable,
  useInitialSkeleton,
} from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { SoftSelect } from "@/components/shared/soft-select";
import dynamic from "next/dynamic";
import { AddVendorDialog } from "@/components/vendors/add-vendor-dialog";
const VendorsTopSpendBar = dynamic(
  () => import("@/components/charts/module-charts").then((m) => m.VendorsTopSpendBar),
  { ssr: false }
);
import { Button } from "@/components/ui/button";
import { toastSuccess } from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

type VendorsView = "directory" | "links" | "contracts" | "notes";

function parseViewParam(param: string | null): VendorsView {
  if (param === "links" || param === "contracts" || param === "notes") {
    return param;
  }
  return "directory";
}

function isContractAlert(status: ContractNdaStatus): boolean {
  return status === "Pending" || status === "Expired";
}

function filterVendors(
  vendors: VendorRecord[],
  filters: FilterState
): VendorRecord[] {
  const q = filters.search.trim().toLowerCase();
  return vendors.filter((v) => {
    if (q) {
      const hay = `${v.name} ${v.vendor_type} ${v.city} ${v.contact_name} ${v.backup_contingency} ${v.performance_notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.quickPill === "Overdue" && v.contract_nda_status !== "Expired") {
      return false;
    }
    if (filters.quickPill === "Blocked" && !isContractAlert(v.contract_nda_status)) {
      return false;
    }
    if (
      filters.quickPill === "Pending PO" &&
      !["Not Raised", "Requested"].includes(v.po_status)
    ) {
      return false;
    }
    if (
      filters.formats.length &&
      !filters.formats.some((fmt) => v.formats_supported.includes(fmt))
    ) {
      return false;
    }
    if (
      filters.stagesOrStatuses.length &&
      !filters.stagesOrStatuses.includes(v.contract_nda_status)
    ) {
      return false;
    }
    if (
      filters.paymentStatuses.length &&
      !filters.paymentStatuses.includes(v.payment_status)
    ) {
      return false;
    }
    return true;
  });
}

interface VendorEventLinkRow {
  rowKey: string;
  event_id: string;
  event_code: string;
  event_name: string;
  vendor_id: string;
  vendor_name: string;
  vendor_type: string;
  negotiated_final_inr?: number;
  po_status: VendorPoStatus;
}

const VIEW_TABS: { id: VendorsView; label: string }[] = [
  { id: "directory", label: "Directory" },
  { id: "links", label: "Event links" },
  { id: "contracts", label: "Contract & NDA" },
  { id: "notes", label: "Backup & notes" },
];

const VENDOR_QUICK_PILLS = ["All", "My Items", "Pending PO"] as const;

function BackupNotesRow({
  vendor,
  canEdit,
  onSave,
}: {
  vendor: VendorRecord;
  canEdit: boolean;
  onSave: (backup: string, notes: string) => void;
}) {
  const [backupDraft, setBackupDraft] = React.useState(vendor.backup_contingency);
  const [notesDraft, setNotesDraft] = React.useState(vendor.performance_notes);

  React.useEffect(() => {
    setBackupDraft(vendor.backup_contingency);
  }, [vendor.backup_contingency]);

  React.useEffect(() => {
    setNotesDraft(vendor.performance_notes);
  }, [vendor.performance_notes]);

  const dirty =
    backupDraft !== vendor.backup_contingency ||
    notesDraft !== vendor.performance_notes;

  return (
    <tr className="align-top">
      <td className="px-4 py-3">
        <Link
          href={`/vendors/detail?id=${vendor.id}`}
          className="font-heading text-sm font-semibold text-foreground hover:text-accent-text"
        >
          {vendor.name}
        </Link>
        <p className="text-[11px] text-muted-foreground">
          {vendor.vendor_type} · {vendor.city}
        </p>
      </td>
      <td className="px-3.5 py-3">
        <input
          type="text"
          disabled={!canEdit}
          value={backupDraft}
          placeholder="Add backup vendor..."
          onChange={(e) => setBackupDraft(e.target.value)}
          className="surface-inset-sm h-8 w-full px-2.5 text-xs text-foreground disabled:opacity-65"
        />
      </td>
      <td className="px-3.5 py-3">
        <textarea
          rows={2}
          disabled={!canEdit}
          value={notesDraft}
          placeholder="Add delivery notes..."
          onChange={(e) => setNotesDraft(e.target.value)}
          className="surface-inset-sm w-full p-2 text-xs text-foreground disabled:opacity-65"
        />
      </td>
      <td className="whitespace-nowrap px-3.5 py-3 text-right">
        {canEdit && (
          <Button
            type="button"
            size="sm"
            variant={dirty ? "default" : "secondary"}
            disabled={!dirty}
            onClick={() => onSave(backupDraft.trim(), notesDraft.trim())}
          >
            Save
          </Button>
        )}
      </td>
    </tr>
  );
}

function VendorsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const loading = useInitialSkeleton(400);

  // Raw Zustand slices
  const role = useWmmStore(selectEffectiveRole);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const users = useWmmStore((s) => s.users);
  const rawVendors = useWmmStore((s) => s.vendors);
  const events = useWmmStore((s) => s.events);
  const filters = useWmmStore((s) => s.filtersByScope.vendors);
  const budgetLines = useWmmStore((s) => s.budgetLines);
  const setScopeFilter = useWmmStore((s) => s.setScopeFilter);
  const clearScopeFilters = useWmmStore((s) => s.clearScopeFilters);
  const updateVendor = useWmmStore((s) => s.updateVendor);

  const showFinancials = canViewFinancials(role);
  const canEdit =
    role === "Super Admin" || role === "Event Owner / CS Lead" || role === "Ops / Producer";

  const activeView = parseViewParam(searchParams.get("view"));
  const [showCharts, setShowCharts] = React.useState(false);
  const [contractPill, setContractPill] = React.useState<ContractNdaStatus | "Not Signed">("Not Signed");

  const [addOpen, setAddOpen] = React.useState(false);

  const switchView = (next: VendorsView) => {
    router.push(`/vendors?view=${next}`);
  };

  const vendors = React.useMemo(
    () => rawVendors.map((v) => sanitizeVendorForRole(v, role)),
    [rawVendors, role]
  );

  const filteredVendors = React.useMemo(
    () => filterVendors(vendors, filters),
    [vendors, filters]
  );

  const getDraftCount = React.useCallback(
    (draft: FilterState) => filterVendors(vendors, draft).length,
    [vendors]
  );

  const eventCodeMap = React.useMemo(
    () => new Map(events.map((e) => [e.id, e.event_code])),
    [events]
  );

  const activeUserId = currentUserId ?? users[0]?.id ?? "";
  const visibleEvents = React.useMemo(
    () =>
      role === "Approver"
        ? events.filter((e) => e.assigned_approver_ids.includes(activeUserId))
        : events,
    [role, events, activeUserId]
  );

  // Event links flattened rows (filtered by role scoping, search + active vendor filters)
  const eventLinkRows = React.useMemo<VendorEventLinkRow[]>(() => {
    const allowedVendorIds = new Set(filteredVendors.map((v) => v.id));
    const vendorById = new Map(filteredVendors.map((v) => [v.id, v]));
    const rows: VendorEventLinkRow[] = [];

    for (const ev of visibleEvents) {
      for (const vid of ev.vendor_ids) {
        if (!allowedVendorIds.has(vid)) continue;
        const v = vendorById.get(vid);
        if (!v) continue;
        rows.push({
          rowKey: `${ev.id}-${vid}`,
          event_id: ev.id,
          event_code: ev.event_code,
          event_name: ev.name,
          vendor_id: vid,
          vendor_name: v.name,
          vendor_type: v.vendor_type,
          ...(showFinancials ? { negotiated_final_inr: v.negotiated_final_inr } : {}),
          po_status: v.po_status,
        });
      }
    }
    return rows.sort((a, b) => a.event_code.localeCompare(b.event_code));
  }, [visibleEvents, filteredVendors, showFinancials]);

  // Contract & NDA counts + filtered table (default: all not Signed)
  const contractCounts = React.useMemo(() => {
    const counts: Record<ContractNdaStatus, number> = {
      "Not Required": 0,
      Pending: 0,
      "Under Review": 0,
      Signed: 0,
      Expired: 0,
    };
    for (const v of vendors) {
      counts[v.contract_nda_status] += 1;
    }
    return counts;
  }, [vendors]);

  const contractRows = React.useMemo(() => {
    if (contractPill === "Not Signed") {
      return filteredVendors.filter((v) => v.contract_nda_status !== "Signed");
    }
    return filteredVendors.filter((v) => v.contract_nda_status === contractPill);
  }, [filteredVendors, contractPill]);

  // Export payload matches whichever tab is currently shown
  const buildCurrentExport = () => {
    if (activeView === "links") {
      const cols: ExportColumnDef<VendorEventLinkRow>[] = [
        { key: "event_code", label: "Event ID", type: "text", get: (r) => formatShortEventId(r.event_code) },
        { key: "event_name", label: "Event", type: "text", get: (r) => r.event_name },
        { key: "vendor_name", label: "Vendor", type: "text", get: (r) => r.vendor_name },
        { key: "vendor_type", label: "Type", type: "text", get: (r) => r.vendor_type },
        {
          key: "negotiated_final_inr",
          label: "Negotiated Price (INR)",
          category: "financial",
          type: "inr",
          get: (r) => formatCsvMoney(r.negotiated_final_inr),
          getExcelValue: (r) => r.negotiated_final_inr ?? null,
        },
        { key: "po_status", label: "PO Status", type: "text", get: (r) => r.po_status },
      ];
      return {
        section: "vendors-links" as const,
        sheet: "Vendor Event Links",
        cols,
        rows: eventLinkRows,
      };
    }

    if (activeView === "contracts") {
      const cols: ExportColumnDef<VendorRecord>[] = [
        { key: "name", label: "Vendor", type: "text", get: (v) => v.name },
        { key: "vendor_type", label: "Type", type: "text", get: (v) => v.vendor_type },
        { key: "contract_nda_status", label: "Contract / NDA Status", type: "text", get: (v) => v.contract_nda_status },
        { key: "po_status", label: "PO Status", type: "text", get: (v) => v.po_status },
        { key: "contact_name", label: "Contact", type: "text", get: (v) => v.contact_name },
        { key: "contact_email", label: "Email", type: "text", get: (v) => v.contact_email },
      ];
      return {
        section: "vendors-contracts" as const,
        sheet: "Contract & NDA",
        cols,
        rows: contractRows,
      };
    }

    if (activeView === "notes") {
      const cols: ExportColumnDef<VendorRecord>[] = [
        { key: "name", label: "Vendor", type: "text", get: (v) => v.name },
        { key: "vendor_type", label: "Type", type: "text", get: (v) => v.vendor_type },
        { key: "backup_contingency", label: "Backup / Contingency", type: "text", get: (v) => v.backup_contingency },
        { key: "performance_notes", label: "Performance Notes", type: "text", get: (v) => v.performance_notes },
      ];
      return {
        section: "vendors-notes" as const,
        sheet: "Backup & Notes",
        cols,
        rows: filteredVendors,
      };
    }

    const cols: ExportColumnDef<VendorRecord>[] = [
      { key: "name", label: "Vendor", type: "text", get: (v) => v.name },
      { key: "vendor_type", label: "Type", type: "text", get: (v) => v.vendor_type },
      { key: "city", label: "City", type: "text", get: (v) => v.city },
      { key: "formats", label: "Formats Supported", type: "text", get: (v) => v.formats_supported.join(", ") },
      { key: "contact_name", label: "Contact", type: "text", get: (v) => v.contact_name },
      { key: "contact_email", label: "Email", type: "text", get: (v) => v.contact_email },
      { key: "po_status", label: "PO Status", type: "text", get: (v) => v.po_status },
      { key: "contract_nda_status", label: "Contract / NDA Status", type: "text", get: (v) => v.contract_nda_status },
      { key: "payment_status", label: "Payment Status", type: "text", get: (v) => v.payment_status },
      {
        key: "quote_inr",
        label: "Quote (INR)",
        category: "financial",
        type: "inr",
        get: (v) => formatCsvMoney(v.quote_inr),
        getExcelValue: (v) => v.quote_inr ?? null,
      },
      {
        key: "negotiated_final_inr",
        label: "Negotiated Final Price (INR)",
        category: "financial",
        type: "inr",
        get: (v) => formatCsvMoney(v.negotiated_final_inr),
        getExcelValue: (v) => v.negotiated_final_inr ?? null,
      },
      {
        key: "linked_events",
        label: "Linked Events",
        type: "text",
        get: (v) => v.linked_event_ids.map((id) => eventCodeMap.get(id) ?? id).join(", "),
      },
    ];
    return {
      section: "vendors" as const,
      sheet: "Vendors",
      cols,
      rows: filteredVendors,
    };
  };

  const handleExportCsv = () => {
    const p = buildCurrentExport();
    const res =
      p.section === "vendors-links"
        ? exportCsv(p.section, p.cols, p.rows, role)
        : exportCsv(p.section, p.cols, p.rows, role);
    toastSuccess("CSV exported", `${res.rowCount} rows downloaded (${res.columnCount} columns).`);
  };

  const handleExportExcel = async () => {
    const p = buildCurrentExport();
    const res =
      p.section === "vendors-links"
        ? await exportExcel(p.section, p.sheet, p.cols, p.rows, role)
        : await exportExcel(p.section, p.sheet, p.cols, p.rows, role);
    toastSuccess("Excel exported", `${res.rowCount} rows downloaded (${res.columnCount} columns).`);
  };

  const handleExportPdf = () => {
    const p = buildCurrentExport();
    const res =
      p.section === "vendors-links"
        ? exportPdf(p.section, `WMM ${p.sheet}`, p.cols, p.rows, role)
        : exportPdf(p.section, `WMM ${p.sheet}`, p.cols, p.rows, role);
    toastSuccess("PDF exported", `${res.rowCount} rows downloaded (${res.columnCount} columns).`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs items={[{ label: "Home", href: "/home" }, { label: "Vendors" }]} />
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Vendors
            </h1>
            <InfoTip id="contract-nda-status" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {filteredVendors.length} of {vendors.length} partners · tracks Contract / NDA readiness and event links
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showFinancials && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowCharts((v) => !v)}
            >
              {showCharts ? "Hide chart" : "Charts"}
            </Button>
          )}
          <ExportMenu
            onExportExcel={handleExportExcel}
            onExportCsv={handleExportCsv}
            onExportPdf={handleExportPdf}
          />
          {canEdit && (
            <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Add vendor
            </Button>
          )}
        </div>
      </div>

      {/* Segmented View Switcher synced to ?view= */}
      <div
        role="tablist"
        aria-label="Vendor views"
        className="surface-inset-sm inline-flex max-w-full gap-1 overflow-x-auto p-1"
      >
        {VIEW_TABS.map((tab) => {
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchView(tab.id)}
              className={cn(
                "soft-press h-8 shrink-0 whitespace-nowrap rounded-sm px-3 text-xs font-semibold",
                active
                  ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <FilterBar
        scope="vendors"
        quickPills={VENDOR_QUICK_PILLS}
        stageOrStatusOptions={CONTRACT_NDA_STATUSES}
        stageOrStatusLabel="Contract / NDA"
        resultCount={
          activeView === "links"
            ? eventLinkRows.length
            : activeView === "contracts"
            ? contractRows.length
            : filteredVendors.length
        }
        getDraftCount={getDraftCount}
        searchPlaceholder="Search vendor name, type, city, contact, or notes..."
      />

      {showCharts && showFinancials && (
        <VendorsTopSpendBar
          budgetLines={budgetLines}
          vendors={vendors}
          role={role}
          onSelectVendorName={(vendorName) =>
            setScopeFilter("vendors", { search: vendorName })
          }
        />
      )}

      {loading ? (
        <SkeletonTable rows={6} />
      ) : activeView === "directory" ? (
        filteredVendors.length === 0 ? (
          <EmptyState
            title="No matching vendors"
            description="Try clearing search or filter criteria."
            actionLabel="Clear filters"
            onAction={() => clearScopeFilters("vendors")}
          />
        ) : (
          <>
            <div className="surface-raised hidden overflow-hidden md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2.5">Vendor</th>
                      <th className="px-3.5 py-2.5">Type</th>
                      <th className="px-3.5 py-2.5">Formats</th>
                      <th className="px-3.5 py-2.5">City</th>
                      <th className="px-3.5 py-2.5">Contact</th>
                      <th className="px-3.5 py-2.5">PO Status</th>
                      <th className="px-3.5 py-2.5">
                        <span className="inline-flex items-center gap-0.5">
                          <span>Contract / NDA</span>
                          <InfoTip id="contract-nda-status" />
                        </span>
                      </th>
                      <th className="px-3.5 py-2.5">Payment</th>
                      {showFinancials && (
                        <th className="px-3.5 py-2.5 text-right">Negotiated Price</th>
                      )}
                      <th className="px-3.5 py-2.5 text-right">Linked Events</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredVendors.map((v) => {
                      const alert = isContractAlert(v.contract_nda_status);
                      return (
                        <tr
                          key={v.id}
                          onClick={() => router.push(`/vendors/detail?id=${v.id}`)}
                          className="cursor-pointer hover:bg-background/60"
                        >
                          <td className="px-4 py-3">
                            <Link
                              href={`/vendors/detail?id=${v.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-heading text-sm font-semibold text-foreground hover:text-accent-text"
                            >
                              {v.name}
                            </Link>
                            {alert && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-status-overdue bg-card px-2 py-0.5 text-[10px] font-semibold text-status-overdue-text">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                <span>
                                  {v.contract_nda_status === "Expired"
                                    ? "Expired NDA"
                                    : "Missing Contract / NDA"}
                                </span>
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-foreground">{v.vendor_type}</td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">{v.formats_supported.join(", ")}</td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">{v.city}</td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-foreground">{v.contact_name}</td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">{v.po_status}</td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            <StatusPill
                              label={v.contract_nda_status}
                              tone={alert ? "overdue" : v.contract_nda_status === "Signed" ? "ontrack" : "attention"}
                            />
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">{v.payment_status}</td>
                          {showFinancials && (
                            <td className="tabular-nums-inr whitespace-nowrap px-3.5 py-3 text-right font-semibold text-foreground">
                              {formatINR(v.negotiated_final_inr)}
                            </td>
                          )}
                          <td className="tabular-nums-inr whitespace-nowrap px-3.5 py-3 text-right font-medium text-foreground">
                            {v.linked_event_ids.length}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-3 md:hidden">
              {filteredVendors.map((v) => {
                const alert = isContractAlert(v.contract_nda_status);
                return (
                  <Link key={v.id} href={`/vendors/detail?id=${v.id}`} className="surface-raised block space-y-2.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {v.vendor_type} · {v.city}
                      </span>
                      <StatusPill
                        label={v.contract_nda_status}
                        tone={alert ? "overdue" : v.contract_nda_status === "Signed" ? "ontrack" : "attention"}
                      />
                    </div>
                    <div>
                      <h3 className="font-heading text-base font-semibold text-foreground">{v.name}</h3>
                      <p className="text-xs text-muted-foreground">{v.contact_name}</p>
                    </div>
                    <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
                      <span>{v.linked_event_ids.length} linked events</span>
                      <span>PO: {v.po_status}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )
      ) : activeView === "links" ? (
        eventLinkRows.length === 0 ? (
          <EmptyState
            title="No event-vendor links"
            description="No linked vendors match your current filters."
            actionLabel="Clear filters"
            onAction={() => clearScopeFilters("vendors")}
          />
        ) : (
          <div className="surface-raised overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="sticky left-0 z-20 border-r border-border bg-card px-4 py-2.5">
                      Event code
                    </th>
                    <th className="px-3.5 py-2.5">Event</th>
                    <th className="px-3.5 py-2.5">Vendor</th>
                    <th className="px-3.5 py-2.5">Type</th>
                    {showFinancials && (
                      <th className="px-3.5 py-2.5 text-right">Negotiated Price</th>
                    )}
                    <th className="px-3.5 py-2.5">PO Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {eventLinkRows.map((row) => (
                    <tr
                      key={row.rowKey}
                      onClick={() => router.push(`/vendors/detail?id=${row.vendor_id}`)}
                      className="cursor-pointer hover:bg-background/60"
                    >
                      <td className="sticky left-0 z-10 whitespace-nowrap border-r border-border bg-card px-4 py-3 font-heading font-semibold text-accent-text">
                        {formatShortEventId(row.event_code)}
                      </td>
                      <td className="px-3.5 py-3 text-foreground">{row.event_name}</td>
                      <td className="px-3.5 py-3 font-heading font-semibold text-foreground">
                        {row.vendor_name}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">
                        {row.vendor_type}
                      </td>
                      {showFinancials && (
                        <td className="tabular-nums-inr whitespace-nowrap px-3.5 py-3 text-right font-semibold text-foreground">
                          {formatINR(row.negotiated_final_inr)}
                        </td>
                      )}
                      <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">
                        {row.po_status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : activeView === "contracts" ? (
        <div className="space-y-4">
          {/* Status count pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setContractPill("Not Signed")}
              className={cn(
                "soft-chip soft-press h-8 border px-3 text-xs font-medium",
                contractPill === "Not Signed"
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              All not Signed ({vendors.filter((v) => v.contract_nda_status !== "Signed").length})
            </button>
            {CONTRACT_NDA_STATUSES.map((st) => {
              const active = contractPill === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setContractPill(active ? "Not Signed" : st)}
                  className={cn(
                    "soft-chip soft-press h-8 border px-3 text-xs font-medium",
                    active
                      ? "border-accent bg-accent text-accent-foreground"
                      : isContractAlert(st)
                      ? "border-status-overdue bg-card text-status-overdue-text"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {st} ({contractCounts[st]})
                </button>
              );
            })}
          </div>

          {contractRows.length === 0 ? (
            <EmptyState
              title="No matching vendors"
              description="Every vendor in this view is already signed or filtered out."
              actionLabel="Show all not Signed"
              onAction={() => setContractPill("Not Signed")}
            />
          ) : (
            <div className="surface-raised overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2.5">Vendor</th>
                      <th className="px-3.5 py-2.5">Type</th>
                      <th className="px-3.5 py-2.5">Contact</th>
                      <th className="px-3.5 py-2.5">PO Status</th>
                      <th className="min-w-[170px] px-3.5 py-2.5">Contract / NDA Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {contractRows.map((v) => (
                      <tr key={v.id} className="hover:bg-background/40">
                        <td className="px-4 py-3">
                          <Link
                            href={`/vendors/detail?id=${v.id}`}
                            className="font-heading text-sm font-semibold text-foreground hover:text-accent-text"
                          >
                            {v.name}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">
                          {v.vendor_type}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-foreground">
                          {v.contact_name} · {v.contact_email}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">
                          {v.po_status}
                        </td>
                        <td className="px-3.5 py-3">
                          {canEdit ? (
                            <SoftSelect
                              aria-label={`Contract / NDA status for ${v.name}`}
                              value={v.contract_nda_status}
                              onChange={(e) => {
                                const next = e.target.value as ContractNdaStatus;
                                updateVendor(v.id, { contract_nda_status: next });
                                toastSuccess("Contract / NDA updated", `${v.name} → ${next}`);
                              }}
                              className="h-8 text-xs"
                            >
                              {CONTRACT_NDA_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </SoftSelect>
                          ) : (
                            <StatusPill
                              label={v.contract_nda_status}
                              tone={isContractAlert(v.contract_nda_status) ? "overdue" : "ontrack"}
                            />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Backup & notes view (editable inline) */
        filteredVendors.length === 0 ? (
          <EmptyState
            title="No matching vendors"
            description="Try clearing search or filter criteria."
            actionLabel="Clear filters"
            onAction={() => clearScopeFilters("vendors")}
          />
        ) : (
          <div className="surface-raised overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="min-w-[180px] px-4 py-2.5">Vendor</th>
                    <th className="min-w-[220px] px-3.5 py-2.5">Backup / Contingency</th>
                    <th className="min-w-[280px] px-3.5 py-2.5">Performance Notes</th>
                    <th className="w-[88px] px-3.5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredVendors.map((v) => (
                    <BackupNotesRow
                      key={v.id}
                      vendor={v}
                      canEdit={canEdit}
                      onSave={(backup, notes) => {
                        updateVendor(v.id, {
                          backup_contingency: backup,
                          performance_notes: notes,
                        });
                        toastSuccess("Vendor notes saved", v.name);
                      }}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      <AddVendorDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={(created) => router.push(`/vendors/detail?id=${created.id}`)}
      />
    </div>
  );
}

export default function VendorsPage() {
  return (
    <React.Suspense fallback={<SkeletonTable rows={6} />}>
      <VendorsContent />
    </React.Suspense>
  );
}
