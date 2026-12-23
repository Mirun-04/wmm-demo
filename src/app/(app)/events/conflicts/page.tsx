"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatShortEventId } from "@/lib/event-code";
import { canEditEvents } from "@/lib/rbac";
import {
  selectEffectiveUser,
  selectScheduleConflicts,
  useWmmStore,
} from "@/mock/store";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { InfoTip } from "@/components/shared/info-tip";
import { EmptyState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { toastSuccess } from "@/components/shared/toast-helpers";

export default function ConflictsPage() {
  const state = useWmmStore();
  const user = selectEffectiveUser(state);
  const editable = canEditEvents(user.role);
  const conflicts = React.useMemo(() => selectScheduleConflicts(state), [state]);
  const opsProducerUsers = React.useMemo(
    () =>
      state.users.filter(
        (u) => u.status === "Active" && u.role === "Ops / Producer"
      ),
    [state.users]
  );

  return (
    <div className="space-y-5">
      <div>
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: "Events", href: "/events" },
            { label: "Schedule conflicts" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Schedule conflicts
          </h1>
          <InfoTip id="schedule-conflict" />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Checks overlapping active events for shared Ops / Producers and Vendors.
        </p>
      </div>

      {conflicts.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-5 w-5 text-status-ontrack-text" aria-hidden="true" />}
          title="No schedule conflicts"
          description="All active events have clear producer and vendor assignments."
        />
      ) : (
        <div className="surface-raised overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Overlapping Events</th>
                  <th className="px-4 py-3">Overlap</th>
                  <th className="px-4 py-3 text-right">Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {conflicts.map((conflict) => (
                  <tr key={conflict.key} className="align-top">
                    <td className="px-4 py-3.5">
                      <p className="font-heading text-sm font-semibold text-foreground">
                        {conflict.resource_name}
                      </p>
                      {conflict.keep_both && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-status-ontrack-text">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Kept both (acknowledged)</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusPill
                        label={conflict.kind}
                        tone={conflict.keep_both ? "ontrack" : "attention"}
                        showDot={false}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="space-y-1">
                        <div>
                          <Link
                            href={`/events/detail?id=${conflict.event_a_id}`}
                            className="font-heading font-semibold text-accent-text hover:underline"
                          >
                            {formatShortEventId(conflict.event_a_code)}
                          </Link>{" "}
                          <span className="text-foreground">{conflict.event_a_name}</span>
                          <span className="ml-1.5 text-muted-foreground">
                            ({conflict.event_a_dates})
                          </span>
                        </div>
                        <div>
                          <Link
                            href={`/events/detail?id=${conflict.event_b_id}`}
                            className="font-heading font-semibold text-accent-text hover:underline"
                          >
                            {formatShortEventId(conflict.event_b_code)}
                          </Link>{" "}
                          <span className="text-foreground">{conflict.event_b_name}</span>
                          <span className="ml-1.5 text-muted-foreground">
                            ({conflict.event_b_dates})
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-medium text-status-attention-text">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{conflict.overlap_days} days</span>
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {editable ? (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <select
                            aria-label={`Reassign ${conflict.resource_name} on ${conflict.event_b_code}`}
                            defaultValue=""
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              if (conflict.kind === "Ops / Producer") {
                                state.reassignConflictProducer(conflict.event_b_id, val);
                                const nextUser = opsProducerUsers.find((u) => u.id === val);
                                toastSuccess(
                                  "Producer reassigned",
                                  `${conflict.event_b_code} moved to ${nextUser?.full_name ?? "new producer"}.`
                                );
                              } else {
                                state.reassignConflictVendor(
                                  conflict.event_b_id,
                                  conflict.resource_id,
                                  val
                                );
                                const nextVendor = state.vendors.find((v) => v.id === val);
                                toastSuccess(
                                  "Vendor reassigned",
                                  `${conflict.event_b_code} switched to ${nextVendor?.name ?? "new vendor"}.`
                                );
                              }
                              e.target.value = "";
                            }}
                            className="surface-inset-sm h-8 px-2.5 text-xs text-foreground"
                          >
                            <option value="" disabled>
                              Reassign {conflict.event_b_code}...
                            </option>
                            {conflict.kind === "Ops / Producer"
                              ? opsProducerUsers
                                  .filter((u) => u.id !== conflict.resource_id)
                                  .map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {u.full_name}
                                    </option>
                                  ))
                              : state.vendors
                                  .filter((v) => v.id !== conflict.resource_id)
                                  .map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {v.name}
                                    </option>
                                  ))}
                          </select>

                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              state.setConflictKeepBoth(
                                conflict.key,
                                !conflict.keep_both
                              );
                              toastSuccess(
                                conflict.keep_both ? "Marked for review" : "Kept both",
                                `${conflict.event_a_code} & ${conflict.event_b_code}`
                              );
                            }}
                          >
                            {conflict.keep_both ? "Undo keep" : "Keep both"}
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Read-only</span>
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
  );
}
