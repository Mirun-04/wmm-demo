"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { formatShortEventId } from "@/lib/event-code";
import { selectEffectiveUser, useWmmStore } from "@/mock/store";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { EmptyState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";

export default function GrievancePage() {
  const state = useWmmStore();
  const user = selectEffectiveUser(state);

  const rejections = React.useMemo(
    () =>
      state.closureRequests
        .filter(
          (r) =>
            r.status === "Rejected" &&
            (user.role === "Super Admin" || r.requested_by_id === user.id)
        )
        .sort((a, b) =>
          (b.reviewed_at_utc ?? b.created_at_utc).localeCompare(
            a.reviewed_at_utc ?? a.created_at_utc
          )
        ),
    [state.closureRequests, user.id, user.role]
  );

  return (
    <div className="space-y-5">
      <div>
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: "Events", href: "/events" },
            { label: "Grievance" },
          ]}
        />
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Grievance
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Closure rejection notes and reasons addressed to you, newest first.
        </p>
      </div>

      {rejections.length === 0 ? (
        <EmptyState
          title="No rejection notes"
          description="Any event-closure rejections with feedback addressed to you will appear here."
        />
      ) : (
        <div className="space-y-3">
          {rejections.map((item) => (
            <div key={item.id} className="surface-raised space-y-2 p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/events/detail?id=${item.event_id}`}
                    className="font-heading font-semibold text-accent-text hover:underline"
                  >
                    {formatShortEventId(item.event_code)}
                  </Link>
                  <span className="font-heading text-sm font-semibold text-foreground">
                    {item.event_name}
                  </span>
                </div>
                <StatusPill label="Rejected" tone="overdue" />
              </div>

              <div className="flex items-start gap-2 rounded-control border border-status-overdue bg-background px-3 py-2.5 text-status-overdue-text">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="leading-relaxed">{item.rejection_reason}</p>
              </div>

              <p className="text-[11px] text-muted-foreground">
                Reviewed by {item.reviewed_by_name ?? "Super Admin"} ·{" "}
                {(item.reviewed_at_utc ?? item.created_at_utc).slice(0, 16).replace("T", " ")} UTC ·
                Evidence submitted: {item.evidence_file_name}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
