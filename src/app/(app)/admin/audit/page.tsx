"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { AUDIT_ACTIONS } from "@/lib/constants";
import {
  exportCsv,
  exportExcel,
  type ExportColumnDef,
} from "@/lib/export";
import { canAccessAdmin } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type { AuditLogEntry } from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ExportMenu } from "@/components/shared/export-menu";
import { InfoTip } from "@/components/shared/info-tip";
import {
  EmptyState,
  NoAccessState,
  SkeletonTable,
  useInitialSkeleton,
} from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { SoftSelect } from "@/components/shared/soft-select";
import { toastSuccess } from "@/components/shared/toast-helpers";

export default function AdminAuditPage() {
  const loading = useInitialSkeleton(400);

  const role = useWmmStore(selectEffectiveRole);
  const auditLog = useWmmStore((s) => s.auditLog);

  const [actionFilter, setActionFilter] = React.useState<string>("All");
  const [search, setSearch] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLog.filter((row) => {
      if (actionFilter !== "All" && row.action !== actionFilter) return false;
      if (q) {
        const hay = `${row.actor_name} ${row.actor_role} ${row.action} ${row.target} ${row.ip_address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditLog, actionFilter, search]);

  if (!canAccessAdmin(role)) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Audit log" }]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin can view the workspace audit log."
        />
      </div>
    );
  }

  const auditColumns: ExportColumnDef<AuditLogEntry>[] = [
    { key: "actor_name", label: "Actor", type: "text", get: (r) => r.actor_name },
    { key: "actor_role", label: "Role", type: "text", get: (r) => r.actor_role },
    { key: "action", label: "Action", type: "text", get: (r) => r.action },
    { key: "target", label: "Target", type: "text", get: (r) => r.target },
    { key: "timestamp_utc", label: "Time (UTC)", type: "text", get: (r) => r.timestamp_utc },
    { key: "ip_address", label: "IP Address", type: "text", get: (r) => r.ip_address },
  ];

  const handleExportCsv = () => {
    const res = exportCsv("audit-log", auditColumns, filtered, role);
    toastSuccess("CSV exported", `${res.rowCount} audit entries downloaded.`);
  };

  const handleExportExcel = async () => {
    const res = await exportExcel("audit-log", "Audit Log", auditColumns, filtered, role);
    toastSuccess("Excel exported", `${res.rowCount} audit entries downloaded.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs
            items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Audit log" }]}
          />
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Audit log
            </h1>
            <InfoTip id="audit-time" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {filtered.length} of {auditLog.length} events · all timestamps recorded in UTC
          </p>
        </div>

        <ExportMenu
          onExportExcel={handleExportExcel}
          onExportCsv={handleExportCsv}
        />
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="surface-inset-sm flex h-9 min-w-[220px] flex-1 items-center gap-2 px-3">
          <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, target, action, or IP..."
            className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </div>

        <SoftSelect
          aria-label="Filter by action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          wrapperClassName="min-w-[200px]"
          className="h-9 text-xs"
        >
          <option value="All">All actions</option>
          {AUDIT_ACTIONS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </SoftSelect>
      </div>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching audit entries"
          description="Try clearing search or picking All actions."
          actionLabel="Clear filters"
          onAction={() => {
            setSearch("");
            setActionFilter("All");
          }}
        />
      ) : (
        <>
          <div className="surface-raised hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2.5">Actor</th>
                    <th className="px-3.5 py-2.5">Action</th>
                    <th className="px-3.5 py-2.5">Target</th>
                    <th className="px-3.5 py-2.5">
                      <span className="inline-flex items-center gap-0.5">
                        <span>UTC Time</span>
                        <InfoTip id="audit-time" />
                      </span>
                    </th>
                    <th className="px-3.5 py-2.5">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((entry) => (
                    <tr key={entry.id} className="hover:bg-background/40">
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">{entry.actor_name}</p>
                        <p className="text-[11px] text-muted-foreground">{entry.actor_role}</p>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        <StatusPill
                          label={entry.action}
                          tone={
                            entry.action === "Failed OTP attempt" ||
                            entry.action === "OTP locked" ||
                            entry.action === "Event deleted" ||
                            entry.action === "User deactivated"
                              ? "overdue"
                              : entry.action === "Successful login"
                              ? "ontrack"
                              : "neutral"
                          }
                          showDot={false}
                        />
                      </td>
                      <td className="px-3.5 py-3 text-foreground">{entry.target}</td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-muted-foreground">
                        {entry.timestamp_utc.slice(0, 19).replace("T", " ")} UTC
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-muted-foreground">
                        {entry.ip_address}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {filtered.map((entry) => (
              <div key={entry.id} className="surface-raised space-y-2 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading font-semibold text-foreground">
                    {entry.actor_name}
                  </span>
                  <StatusPill
                    label={entry.action}
                    tone={
                      entry.action === "Failed OTP attempt" || entry.action === "OTP locked"
                        ? "overdue"
                        : "neutral"
                    }
                    showDot={false}
                  />
                </div>
                <p className="text-foreground">{entry.target}</p>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {entry.timestamp_utc.slice(0, 19).replace("T", " ")} UTC · {entry.ip_address}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
