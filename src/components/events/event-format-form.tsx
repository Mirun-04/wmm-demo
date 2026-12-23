"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Lock,
  Search,
  X,
} from "lucide-react";
import { formatShortEventId } from "@/lib/event-code";
import {
  CLOSURE_STATUSES,
  ESTIMATE_STATUSES,
  EVENT_FORMATS,
  EVENT_STAGES,
  PO_SOW_STATUSES,
  PRIORITIES,
  REGISTRATION_STATUSES,
} from "@/lib/constants";
import {
  findProducerConflicts,
  getNextEventCode,
  selectEffectiveUser,
  useWmmStore,
} from "@/mock/store";
import {
  calculateEventFinancials,
  calculatePreviewFinancials,
  formatINR,
  formatPct,
} from "@/mock/financials";
import { canEditBudgetCeiling, canEditRevenue, canViewFinancials } from "@/lib/rbac";
import type {
  ClosureStatus,
  EstimateStatus,
  EventFormat,
  EventRecord,
  EventStage,
  PoSowStatus,
  Priority,
  RegistrationStatus,
} from "@/types";
import { AddPersonDialog, type AddablePersonRole } from "@/components/shared/add-person-dialog";
import { AddClientDialog } from "@/components/shared/client-form-dialog";
import { CharCounter } from "@/components/shared/char-counter";
import { InfoTip } from "@/components/shared/info-tip";
import { SoftSelect } from "@/components/shared/soft-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toastError, toastSuccess } from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

interface FormErrors {
  client_name?: string;
  name?: string;
  start_date?: string;
  end_date?: string;
  city?: string;
  venue_address?: string;
  virtual_platform?: string;
}

function CollapsibleCard({
  title,
  subtitle,
  infoId,
  defaultExpanded = true,
  collapsible = false,
  children,
}: {
  title: string;
  subtitle?: string;
  infoId?: string;
  defaultExpanded?: boolean;
  collapsible?: boolean;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = React.useState(defaultExpanded);

  return (
    <section className="surface-raised p-5 md:p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <h2 className="font-heading text-base font-semibold text-foreground">
            {title}
          </h2>
          {infoId && <InfoTip id={infoId} />}
          {subtitle && (
            <span className="text-xs text-muted-foreground">{subtitle}</span>
          )}
        </div>
        {collapsible && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-expanded={expanded}
            className="surface-raised-sm soft-press inline-flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {expanded && <div className="mt-4">{children}</div>}
    </section>
  );
}

export function EventFormatForm({
  mode,
  initialEvent,
  onCancel,
  onSaved,
}: {
  mode: "create" | "edit";
  initialEvent?: EventRecord;
  onCancel?: () => void;
  onSaved?: (event: EventRecord) => void;
}) {
  const router = useRouter();
  const state = useWmmStore();
  const currentUser = selectEffectiveUser(state);
  const showFinancials = canViewFinancials(currentUser.role);
  const allowRevenueEdit = canEditRevenue(currentUser.role);
  const allowBudgetEdit = canEditBudgetCeiling(currentUser.role);

  const activeUsers = React.useMemo(
    () => state.users.filter((u) => u.status === "Active"),
    [state.users]
  );

  const opsProducerUsers = React.useMemo(
    () =>
      state.users.filter(
        (u) => u.status === "Active" && u.role === "Ops / Producer"
      ),
    [state.users]
  );

  const existingFinancials = React.useMemo(
    () =>
      initialEvent
        ? calculateEventFinancials(initialEvent.id, state.budgetLines)
        : null,
    [initialEvent, state.budgetLines]
  );

  const autoCode = React.useMemo(
    () => initialEvent?.event_code ?? getNextEventCode(state.events),
    [initialEvent, state.events]
  );

  // Form state
  const [format, setFormat] = React.useState<EventFormat>(
    initialEvent?.format ?? "In-person"
  );
  const [clientName, setClientName] = React.useState(
    initialEvent?.client_name ?? ""
  );
  const [name, setName] = React.useState(initialEvent?.name ?? "");
  const [eventType, setEventType] = React.useState<string>(
    initialEvent?.event_type ?? state.eventTypes[0] ?? "Conference"
  );
  const [addingType, setAddingType] = React.useState(false);
  const [newTypeName, setNewTypeName] = React.useState("");
  const [addClientOpen, setAddClientOpen] = React.useState(false);
  const [addPersonOpen, setAddPersonOpen] = React.useState(false);
  const [addPersonRole, setAddPersonRole] =
    React.useState<AddablePersonRole>("Ops / Producer");
  const [confirmCreateOpen, setConfirmCreateOpen] = React.useState(false);
  const [objective, setObjective] = React.useState(
    initialEvent?.objective ?? ""
  );
  const [ownerId, setOwnerId] = React.useState(
    initialEvent?.owner_id ?? "usr-rohan"
  );
  const [opsProducerId, setOpsProducerId] = React.useState(
    initialEvent?.ops_producer_id ?? "usr-divya"
  );
  const [clientContact, setClientContact] = React.useState(
    initialEvent?.client_contact ?? ""
  );
  const [priority, setPriority] = React.useState<Priority>(
    initialEvent?.priority ?? "High"
  );
  const [stage, setStage] = React.useState<EventStage>(
    initialEvent?.stage ?? "Lead / Brief"
  );

  // Dates & audience
  const [briefDate, setBriefDate] = React.useState(
    initialEvent?.brief_date ?? "2026-12-20"
  );
  const [startDate, setStartDate] = React.useState(
    initialEvent?.start_date ?? "2027-01-14"
  );
  const [endDate, setEndDate] = React.useState(
    initialEvent?.end_date ?? "2027-01-16"
  );
  const [expectedAudience, setExpectedAudience] = React.useState(
    String(initialEvent?.expected_audience ?? 150)
  );

  // Venue (In-person / Hybrid)
  const [city, setCity] = React.useState(initialEvent?.city ?? "");
  const [venueAddress, setVenueAddress] = React.useState(
    initialEvent?.venue_address ?? ""
  );

  // Virtual (Virtual / Hybrid)
  const [virtualPlatform, setVirtualPlatform] = React.useState(
    initialEvent?.virtual_platform ?? "Zoom Events Enterprise"
  );
  const [linkOwner, setLinkOwner] = React.useState(
    initialEvent?.link_owner ?? "Divya Rao"
  );
  const [registrationStatus, setRegistrationStatus] =
    React.useState<RegistrationStatus>(
      initialEvent?.registration_status ?? "Not Started"
    );

  // Commercials
  const [estimateStatus, setEstimateStatus] = React.useState<EstimateStatus>(
    initialEvent?.estimate_status ?? "Draft"
  );
  const [clientApprovalDate, setClientApprovalDate] = React.useState(
    initialEvent?.client_approval_date ?? ""
  );
  const [poSowStatus, setPoSowStatus] = React.useState<PoSowStatus>(
    initialEvent?.po_sow_status ?? "Not Received"
  );
  const [poSowReference, setPoSowReference] = React.useState(
    initialEvent?.po_sow_reference ?? ""
  );
  const [budgetInput, setBudgetInput] = React.useState(
    String(existingFinancials?.budget_inr ?? 1800000)
  );
  const [revenueInput, setRevenueInput] = React.useState(
    String(existingFinancials?.revenue_inr ?? 2400000)
  );

  // Next action & closure
  const [nextAction, setNextAction] = React.useState(
    initialEvent?.next_action ?? ""
  );
  const [nextActionOwnerId, setNextActionOwnerId] = React.useState(
    initialEvent?.next_action_owner_id ?? "usr-rohan"
  );
  const [nextActionDueDate, setNextActionDueDate] = React.useState(
    initialEvent?.next_action_due_date ?? "2026-12-28"
  );
  const [riskFlag, setRiskFlag] = React.useState(
    initialEvent?.risk_flag ?? false
  );
  const [riskNote, setRiskNote] = React.useState(initialEvent?.risk_note ?? "");
  const [postEventReportDue, setPostEventReportDue] = React.useState(
    initialEvent?.post_event_report_due ?? "2027-01-26"
  );
  const [closureStatus, setClosureStatus] = React.useState<ClosureStatus>(
    initialEvent?.closure_status ?? "Open"
  );
  const [notes, setNotes] = React.useState(initialEvent?.notes ?? "");

  const [errors, setErrors] = React.useState<FormErrors>({});
  const [selectedVendorIds, setSelectedVendorIds] = React.useState<string[]>(
    initialEvent?.vendor_ids ?? []
  );
  const [vendorSearch, setVendorSearch] = React.useState("");
  const [conflictMatches, setConflictMatches] = React.useState<EventRecord[]>([]);
  const producerSelectRef = React.useRef<HTMLSelectElement>(null);

  const filteredVendorsForCreate = React.useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    if (!q) return state.vendors;
    return state.vendors.filter((v) =>
      `${v.name} ${v.vendor_type} ${v.city}`.toLowerCase().includes(q)
    );
  }, [state.vendors, vendorSearch]);

  // Locked read-only calculations live strictly in src/mock/financials.ts
  const parsedRevenue = Number(revenueInput) || 0;
  const parsedBudget = Number(budgetInput) || 0;
  const lockedActualCost = existingFinancials?.actual_cost_inr ?? 0;
  const lockedPreview = React.useMemo(
    () => calculatePreviewFinancials(parsedRevenue, lockedActualCost),
    [parsedRevenue, lockedActualCost]
  );

  const validate = (): boolean => {
    const next: FormErrors = {};
    if (!clientName.trim()) next.client_name = "Client is required.";
    if (!name.trim()) next.name = "Event name is required.";
    if (!startDate) next.start_date = "Start date is required.";
    if (!endDate) next.end_date = "End date is required.";
    if (startDate && endDate && endDate < startDate) {
      next.end_date = "End date cannot be earlier than start date.";
    }
    if (format === "In-person") {
      if (!city.trim()) next.city = "City is required for in-person events.";
      if (!venueAddress.trim()) {
        next.venue_address = "Venue address is required for in-person events.";
      }
    }
    if (format === "Virtual" && !virtualPlatform.trim()) {
      next.virtual_platform = "Virtual platform is required for virtual events.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const commitSave = () => {
    const payload = {
      client_name: clientName.trim(),
      name: name.trim(),
      event_type: eventType,
      objective: objective.trim(),
      format,
      stage,
      health: riskFlag ? ("Overdue" as const) : (initialEvent?.health ?? ("On track" as const)),
      priority,
      owner_id: ownerId,
      ops_producer_id: opsProducerId,
      assigned_approver_ids: initialEvent?.assigned_approver_ids ?? [],
      client_contact: clientContact.trim(),
      brief_date: briefDate,
      start_date: startDate,
      end_date: endDate,
      expected_audience: Math.max(0, Number(expectedAudience) || 0),
      city: format === "Virtual" ? undefined : city.trim() || undefined,
      venue_address:
        format === "Virtual" ? undefined : venueAddress.trim() || undefined,
      virtual_platform:
        format === "In-person" ? undefined : virtualPlatform.trim() || undefined,
      link_owner:
        format === "In-person" ? undefined : linkOwner.trim() || undefined,
      registration_status:
        format === "In-person" ? undefined : registrationStatus,
      estimate_status: estimateStatus,
      client_approval_date: clientApprovalDate || null,
      po_sow_status: poSowStatus,
      po_sow_reference: poSowReference.trim(),
      next_action: nextAction.trim(),
      next_action_owner_id: nextActionOwnerId,
      next_action_due_date: nextActionDueDate,
      risk_flag: riskFlag,
      risk_note: riskNote.trim(),
      post_event_report_due: postEventReportDue,
      closure_status: closureStatus,
      notes: notes.trim(),
      vendor_ids: selectedVendorIds,
    };

    if (mode === "edit" && initialEvent) {
      const res = state.updateEvent(initialEvent.id, payload, {
        initialBudgetINR: showFinancials && allowBudgetEdit ? parsedBudget : undefined,
        initialRevenueINR: showFinancials && allowRevenueEdit ? parsedRevenue : undefined,
      });
      if (!res.ok) {
        toastError(res.reason ?? "Could not update event");
        return;
      }
      toastSuccess("Event updated", `${initialEvent.event_code} saved.`);
      if (onSaved) {
        onSaved({ ...initialEvent, ...payload });
      } else {
        router.push(`/events/detail?id=${initialEvent.id}`);
      }
      return;
    }

    const created = state.createEvent(
      { ...payload, event_code: autoCode },
      {
        initialBudgetINR: showFinancials ? parsedBudget : 0,
        initialRevenueINR: showFinancials && allowRevenueEdit ? parsedRevenue : 0,
      }
    );
    toastSuccess("Event created", `${created.event_code} · ${created.name}`);
    if (onSaved) {
      onSaved(created);
    } else {
      router.push("/events");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      toastError("Check required fields", {
        description: "Fill in the highlighted fields before saving.",
      });
      return;
    }

    // Check PO stage gate if trying to create/edit directly into Live / Executing
    if (stage === "Live / Executing" && poSowStatus !== "Received") {
      const gateEnabled =
        state.workflowRules.find((r) => r.id === "wf-001")?.enabled ?? true;
      if (gateEnabled) {
        toastError("Blocked by rule: PO Status = Pending", {
          description:
            "Set PO / SOW Status to Received or pick another stage before saving.",
        });
        return;
      }
    }

    const overlaps = findProducerConflicts(
      state.events,
      opsProducerId,
      startDate,
      endDate,
      initialEvent?.id
    );
    if (overlaps.length > 0 && conflictMatches.length === 0) {
      setConflictMatches(overlaps);
      return;
    }

    if (mode === "create") {
      setConfirmCreateOpen(true);
      return;
    }

    commitSave();
  };

  const showVenue = format === "In-person" || format === "Hybrid";
  const showVirtual = format === "Virtual" || format === "Hybrid";

  const fieldCls =
    "surface-inset-sm h-10 w-full px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent";
  const labelCls = "mb-1.5 flex items-center gap-1 text-xs font-medium text-foreground";

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {/* Header action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-heading text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            {formatShortEventId(autoCode)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {mode === "create"
              ? "Create event · code assigned automatically"
              : "Edit event details"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => (onCancel ? onCancel() : router.push("/events"))}
          >
            Cancel
          </Button>
          <Button type="submit">
            {mode === "create" ? "Create event" : "Save changes"}
          </Button>
        </div>
      </div>

      {/* Basics */}
      <CollapsibleCard title="Basics" infoId="format">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={labelCls}>Event code (auto)</label>
            <input
              type="text"
              readOnly
              value={formatShortEventId(autoCode)}
              className="surface-inset-sm h-10 w-full px-3 text-sm text-muted-foreground"
            />
          </div>

          <div>
            <label htmlFor="ev-client" className={labelCls}>
              Client *
            </label>
            <SoftSelect
              id="ev-client"
              value={clientName}
              onChange={(e) => {
                if (e.target.value === "__add_client__") {
                  setAddClientOpen(true);
                  return;
                }
                setClientName(e.target.value);
                setErrors((prev) => ({ ...prev, client_name: undefined }));
              }}
            >
              <option value="">Select client...</option>
              {state.clients.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
              <option value="__add_client__">+ Add client</option>
            </SoftSelect>
            {errors.client_name && (
              <p className="mt-1 text-xs text-status-overdue-text">
                {errors.client_name}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="ev-name" className={labelCls}>
              Name *
            </label>
            <input
              id="ev-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g. Partner Innovation Summit"
              className={fieldCls}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-status-overdue-text">{errors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="ev-type" className={labelCls}>
              Event Type
            </label>
            <SoftSelect
              id="ev-type"
              value={eventType}
              onChange={(e) => {
                if (e.target.value === "__add_type__") {
                  setAddingType(true);
                  return;
                }
                setEventType(e.target.value);
              }}
            >
              {state.eventTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              <option value="__add_type__">+ Add type</option>
            </SoftSelect>
            {addingType && (
              <div className="mt-2 flex items-center gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder="New event type..."
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const res = state.addEventType(newTypeName);
                      if (!res.ok || !res.value) {
                        toastError(res.reason ?? "Could not add type.");
                        return;
                      }
                      setEventType(res.value);
                      toastSuccess("Event type added", res.value);
                      setNewTypeName("");
                      setAddingType(false);
                    } else if (e.key === "Escape") {
                      setNewTypeName("");
                      setAddingType(false);
                    }
                  }}
                  className="surface-inset-sm h-8 min-w-0 flex-1 px-2.5 text-xs text-foreground"
                />
                <Button
                  type="button"
                  size="sm"
                  className="h-8 px-2.5 text-xs"
                  onClick={() => {
                    const res = state.addEventType(newTypeName);
                    if (!res.ok || !res.value) {
                      toastError(res.reason ?? "Could not add type.");
                      return;
                    }
                    setEventType(res.value);
                    toastSuccess("Event type added", res.value);
                    setNewTypeName("");
                    setAddingType(false);
                  }}
                >
                  Add
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  onClick={() => {
                    setNewTypeName("");
                    setAddingType(false);
                  }}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>

          {/* Format segmented control */}
          <div className="md:col-span-2">
            <div className={labelCls}>
              <span>Format</span>
              <InfoTip id="format" />
            </div>
            <div
              role="group"
              aria-label="Event format"
              className="surface-inset-sm grid grid-cols-3 gap-1 p-1"
            >
              {EVENT_FORMATS.map((fmt) => {
                const active = format === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setFormat(fmt);
                      setErrors((prev) => ({
                        ...prev,
                        city: undefined,
                        venue_address: undefined,
                        virtual_platform: undefined,
                      }));
                    }}
                    className={cn(
                      "soft-press h-9 rounded-sm text-xs font-semibold",
                      active
                        ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {fmt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="ev-obj" className={labelCls}>
              Objective
            </label>
            <textarea
              id="ev-obj"
              rows={2}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="Primary business outcome for this event..."
              className="surface-inset-sm w-full p-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="ev-owner" className="text-xs font-medium text-foreground">
                Event Owner / CS Lead
              </label>
              <button
                type="button"
                onClick={() => {
                  setAddPersonRole("Event Owner / CS Lead");
                  setAddPersonOpen(true);
                }}
                className="text-[11px] font-medium text-accent-text hover:underline"
              >
                + Add person
              </button>
            </div>
            <SoftSelect
              id="ev-owner"
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
            >
              {activeUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.role})
                </option>
              ))}
            </SoftSelect>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="ev-ops" className="flex items-center gap-1 text-xs font-medium text-foreground">
                <span>Ops / Producer</span>
                <InfoTip id="schedule-conflict" />
              </label>
              <button
                type="button"
                onClick={() => {
                  setAddPersonRole("Ops / Producer");
                  setAddPersonOpen(true);
                }}
                className="text-[11px] font-medium text-accent-text hover:underline"
              >
                + Add person
              </button>
            </div>
            <SoftSelect
              ref={producerSelectRef}
              id="ev-ops"
              value={opsProducerId}
              onChange={(e) => {
                setOpsProducerId(e.target.value);
                setConflictMatches([]);
              }}
            >
              {opsProducerUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.role})
                </option>
              ))}
            </SoftSelect>
          </div>

          <div>
            <label htmlFor="ev-contact" className={labelCls}>
              Client Contact
            </label>
            <input
              id="ev-contact"
              type="text"
              value={clientContact}
              onChange={(e) => setClientContact(e.target.value)}
              placeholder="Name and role"
              className={fieldCls}
            />
          </div>

          <div>
            <label htmlFor="ev-priority" className={labelCls}>
              <span>Priority</span>
              <InfoTip id="priority" />
            </label>
            <SoftSelect
              id="ev-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </SoftSelect>
          </div>

          <div>
            <label htmlFor="ev-stage" className={labelCls}>
              <span>Stage</span>
              <InfoTip id="stage" />
            </label>
            <SoftSelect
              id="ev-stage"
              value={stage}
              onChange={(e) => setStage(e.target.value as EventStage)}
            >
              {EVENT_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </SoftSelect>
          </div>
        </div>
      </CollapsibleCard>

      {/* Dates */}
      <CollapsibleCard title="Dates">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="ev-brief-date" className={labelCls}>
              Brief Date
            </label>
            <input
              id="ev-brief-date"
              type="date"
              value={briefDate}
              onChange={(e) => setBriefDate(e.target.value)}
              className={fieldCls}
            />
          </div>
          <div>
            <label htmlFor="ev-start-date" className={labelCls}>
              Start Date *
            </label>
            <input
              id="ev-start-date"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setConflictMatches([]);
                setErrors((prev) => ({ ...prev, start_date: undefined }));
              }}
              className={fieldCls}
            />
            {errors.start_date && (
              <p className="mt-1 text-xs text-status-overdue-text">
                {errors.start_date}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="ev-end-date" className={labelCls}>
              End Date *
            </label>
            <input
              id="ev-end-date"
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setConflictMatches([]);
                setErrors((prev) => ({ ...prev, end_date: undefined }));
              }}
              className={fieldCls}
            />
            {errors.end_date && (
              <p className="mt-1 text-xs text-status-overdue-text">
                {errors.end_date}
              </p>
            )}
          </div>
        </div>
      </CollapsibleCard>

      {/* Audience */}
      <CollapsibleCard title="Audience / Pax" infoId="audience-pax">
        <div className="max-w-xs">
          <label htmlFor="ev-pax" className={labelCls}>
            <span>Target Pax</span>
            <InfoTip id="audience-pax" />
          </label>
          <input
            id="ev-pax"
            type="number"
            min={0}
            value={expectedAudience}
            onChange={(e) => setExpectedAudience(e.target.value)}
            className={fieldCls}
          />
        </div>
      </CollapsibleCard>

      {/* Format-adaptive Venue section (In-person required; Hybrid collapsible & EXPANDED) */}
      {showVenue && (
        <CollapsibleCard
          title="Venue"
          subtitle={format === "In-person" ? "Required" : "In-person details"}
          collapsible={format === "Hybrid"}
          defaultExpanded={true}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="ev-city" className={labelCls}>
                City {format === "In-person" ? "*" : ""}
              </label>
              <input
                id="ev-city"
                type="text"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setErrors((prev) => ({ ...prev, city: undefined }));
                }}
                placeholder="e.g. Bengaluru"
                className={fieldCls}
              />
              {errors.city && (
                <p className="mt-1 text-xs text-status-overdue-text">
                  {errors.city}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="ev-venue" className={labelCls}>
                Venue Address {format === "In-person" ? "*" : ""}
              </label>
              <input
                id="ev-venue"
                type="text"
                value={venueAddress}
                onChange={(e) => {
                  setVenueAddress(e.target.value);
                  setErrors((prev) => ({ ...prev, venue_address: undefined }));
                }}
                placeholder="Hall & street address"
                className={fieldCls}
              />
              {errors.venue_address && (
                <p className="mt-1 text-xs text-status-overdue-text">
                  {errors.venue_address}
                </p>
              )}
            </div>
          </div>
        </CollapsibleCard>
      )}

      {/* Format-adaptive Virtual section (Virtual; Hybrid collapsible & EXPANDED) */}
      {showVirtual && (
        <CollapsibleCard
          title="Virtual"
          subtitle={format === "Hybrid" ? "Online details" : undefined}
          collapsible={format === "Hybrid"}
          defaultExpanded={true}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="ev-platform" className={labelCls}>
                Virtual Platform {format === "Virtual" ? "*" : ""}
              </label>
              <input
                id="ev-platform"
                type="text"
                value={virtualPlatform}
                onChange={(e) => {
                  setVirtualPlatform(e.target.value);
                  setErrors((prev) => ({ ...prev, virtual_platform: undefined }));
                }}
                placeholder="e.g. Zoom Events Enterprise"
                className={fieldCls}
              />
              {errors.virtual_platform && (
                <p className="mt-1 text-xs text-status-overdue-text">
                  {errors.virtual_platform}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="ev-link-owner" className={labelCls}>
                Link Owner
              </label>
              <input
                id="ev-link-owner"
                type="text"
                value={linkOwner}
                onChange={(e) => setLinkOwner(e.target.value)}
                className={fieldCls}
              />
            </div>
            <div>
              <label htmlFor="ev-reg-status" className={labelCls}>
                Registration / Invite Status
              </label>
              <SoftSelect
                id="ev-reg-status"
                value={registrationStatus}
                onChange={(e) =>
                  setRegistrationStatus(e.target.value as RegistrationStatus)
                }
              >
                {REGISTRATION_STATUSES.map((rs) => (
                  <option key={rs} value={rs}>
                    {rs}
                  </option>
                ))}
              </SoftSelect>
            </div>
          </div>
        </CollapsibleCard>
      )}

      {/* Commercials (financial fields hidden/removed for Approver) */}
      <CollapsibleCard title="Commercials" infoId="po-sow-status">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="ev-est-status" className={labelCls}>
              Estimate Status
            </label>
            <SoftSelect
              id="ev-est-status"
              value={estimateStatus}
              onChange={(e) =>
                setEstimateStatus(e.target.value as EstimateStatus)
              }
            >
              {ESTIMATE_STATUSES.map((es) => (
                <option key={es} value={es}>
                  {es}
                </option>
              ))}
            </SoftSelect>
          </div>

          {(estimateStatus === "Approved" ||
            estimateStatus === "Rework Required") && (
            <div>
              <label htmlFor="ev-approval-date" className={labelCls}>
                Client Approval Date
              </label>
              <input
                id="ev-approval-date"
                type="date"
                value={clientApprovalDate}
                onChange={(e) => setClientApprovalDate(e.target.value)}
                className={fieldCls}
              />
            </div>
          )}

          <div>
            <label htmlFor="ev-po-status" className={labelCls}>
              <span>PO / SOW Status</span>
              <InfoTip id="po-sow-status" />
            </label>
            <SoftSelect
              id="ev-po-status"
              value={poSowStatus}
              onChange={(e) => setPoSowStatus(e.target.value as PoSowStatus)}
            >
              {PO_SOW_STATUSES.map((ps) => (
                <option key={ps} value={ps}>
                  {ps}
                </option>
              ))}
            </SoftSelect>
          </div>

          <div>
            <label htmlFor="ev-po-ref" className={labelCls}>
              PO / SOW Reference
            </label>
            <input
              id="ev-po-ref"
              type="text"
              value={poSowReference}
              onChange={(e) => setPoSowReference(e.target.value)}
              placeholder="e.g. PO-2026-0441"
              className={fieldCls}
            />
          </div>

          {showFinancials && (
            <>
              <div>
                <label htmlFor="ev-budget" className={labelCls}>
                  <span>Budget (INR)</span>
                  <InfoTip id="budget-approved" />
                </label>
                <input
                  id="ev-budget"
                  type="number"
                  min={0}
                  disabled={!allowBudgetEdit}
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className={cn(
                    fieldCls,
                    "tabular-nums-inr text-right",
                    !allowBudgetEdit && "opacity-60"
                  )}
                />
                {!allowBudgetEdit && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Only Super Admin and Finance can edit the approved budget ceiling.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="ev-revenue" className={labelCls}>
                  <span>Revenue (INR)</span>
                  <InfoTip id="budget-revenue" />
                </label>
                <input
                  id="ev-revenue"
                  type="number"
                  min={0}
                  disabled={!allowRevenueEdit}
                  value={revenueInput}
                  onChange={(e) => setRevenueInput(e.target.value)}
                  className={cn(
                    fieldCls,
                    "tabular-nums-inr text-right",
                    !allowRevenueEdit && "opacity-60"
                  )}
                />
                {!allowRevenueEdit && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Ops / Producer cannot edit revenue or margin.
                  </p>
                )}
              </div>

              {/* Locked read-only calculated fields */}
              <div className="md:col-span-2 grid gap-4 border-t border-border pt-4 md:grid-cols-3">
                {[
                  {
                    label: "Actual Cost",
                    value: formatINR(lockedActualCost),
                    infoId: "locked-fields",
                  },
                  {
                    label: "Gross Profit",
                    value: formatINR(lockedPreview.gross_profit_inr),
                    infoId: "gross-profit",
                  },
                  {
                    label: "Margin %",
                    value: formatPct(lockedPreview.margin_pct),
                    infoId: "margin-pct",
                  },
                ].map((item) => (
                  <div key={item.label}>
                    <div className={labelCls}>
                      <span>{item.label}</span>
                      <InfoTip id={item.infoId} />
                    </div>
                    <div className="surface-inset-sm flex h-10 items-center justify-between gap-2 px-3 text-muted-foreground">
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums-inr text-sm font-semibold text-foreground">
                        {item.value}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Calculated automatically; cannot be edited.
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </CollapsibleCard>

      {/* Next action and closure (EDIT mode only; removed from CREATE form per PATCH 2) */}
      {mode === "edit" && (
        <CollapsibleCard title="Next action and closure" infoId="closure-status">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="ev-next-action" className={labelCls}>
                Next Action
              </label>
              <input
                id="ev-next-action"
                type="text"
                value={nextAction}
                onChange={(e) => setNextAction(e.target.value)}
                placeholder="e.g. Share final estimate with client"
                className={fieldCls}
              />
            </div>

            <div>
              <label htmlFor="ev-next-owner" className={labelCls}>
                Action Owner
              </label>
              <SoftSelect
                id="ev-next-owner"
                value={nextActionOwnerId}
                onChange={(e) => setNextActionOwnerId(e.target.value)}
              >
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </SoftSelect>
            </div>

            <div>
              <label htmlFor="ev-next-due" className={labelCls}>
                Action Due Date
              </label>
              <input
                id="ev-next-due"
                type="date"
                value={nextActionDueDate}
                onChange={(e) => setNextActionDueDate(e.target.value)}
                className={fieldCls}
              />
            </div>

            <div>
              <label htmlFor="ev-report-due" className={labelCls}>
                Post-event Report Due
              </label>
              <input
                id="ev-report-due"
                type="date"
                value={postEventReportDue}
                onChange={(e) => setPostEventReportDue(e.target.value)}
                className={fieldCls}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="ev-risk-note" className="text-xs font-medium text-foreground">
                  Risk / Dependency
                </label>
                <CharCounter length={riskNote.length} max={50} />
              </div>
              <input
                id="ev-risk-note"
                type="text"
                maxLength={50}
                value={riskNote}
                onChange={(e) => setRiskNote(e.target.value.slice(0, 50))}
                placeholder="Optional risk note (max 50 chars)"
                className={fieldCls}
              />
            </div>

            <div>
              <label htmlFor="ev-closure" className={labelCls}>
                <span>Closure Status</span>
                <InfoTip id="closure-status" />
              </label>
              <SoftSelect
                id="ev-closure"
                value={closureStatus}
                onChange={(e) => setClosureStatus(e.target.value as ClosureStatus)}
              >
                {CLOSURE_STATUSES.map((cs) => (
                  <option key={cs} value={cs}>
                    {cs}
                  </option>
                ))}
              </SoftSelect>
            </div>

            <div className="md:col-span-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={riskFlag}
                  onChange={(e) => setRiskFlag(e.target.checked)}
                  className="h-4 w-4 accent-[#C49672]"
                />
                <span>Flag event as At Risk</span>
              </label>
            </div>

            <div className="md:col-span-2">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="ev-notes" className="text-xs font-medium text-foreground">
                  Notes
                </label>
                <CharCounter length={notes.length} max={120} />
              </div>
              <textarea
                id="ev-notes"
                rows={3}
                maxLength={120}
                value={notes}
                onChange={(e) => setNotes(e.target.value.slice(0, 120))}
                placeholder="Internal notes (max 120 chars)..."
                className="surface-inset-sm w-full p-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>
        </CollapsibleCard>
      )}

      {/* Optional Vendors section (searchable multi-select) */}
      <CollapsibleCard
        title="Vendors"
        subtitle="Optional"
        collapsible
        defaultExpanded={false}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="text"
              value={vendorSearch}
              onChange={(e) => setVendorSearch(e.target.value)}
              placeholder="Search vendors by name, type, or city..."
              className="surface-inset-sm h-9 w-full pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          {selectedVendorIds.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedVendorIds.map((vid) => {
                const v = state.vendors.find((x) => x.id === vid);
                if (!v) return null;
                return (
                  <span
                    key={vid}
                    className="soft-chip inline-flex items-center gap-1.5 border border-accent bg-card px-2.5 py-1 text-[11px] font-medium text-foreground"
                  >
                    <span>{v.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${v.name}`}
                      onClick={() =>
                        setSelectedVendorIds((prev) => prev.filter((id) => id !== vid))
                      }
                      className="text-muted-foreground hover:text-status-overdue-text"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-control border border-border bg-background/40">
            {filteredVendorsForCreate.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                No matching vendors.
              </p>
            ) : (
              filteredVendorsForCreate.map((v) => {
                const checked = selectedVendorIds.includes(v.id);
                return (
                  <label
                    key={v.id}
                    className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-background/80"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedVendorIds((prev) =>
                            prev.includes(v.id)
                              ? prev.filter((id) => id !== v.id)
                              : [...prev, v.id]
                          )
                        }
                        className="h-4 w-4 accent-[#C49672]"
                      />
                      <div>
                        <p className="font-medium text-foreground">{v.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {v.vendor_type} · {v.city}
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </CollapsibleCard>

      {/* Bottom Amber Schedule Conflict warning (moved below form, above buttons) */}
      {conflictMatches.length > 0 && (
        <div
          role="alert"
          className="surface-raised border-status-attention p-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-status-attention-text"
                aria-hidden="true"
              />
              <div>
                <p className="font-heading text-sm font-semibold text-status-attention-text">
                  Schedule Conflict: Assigned to{" "}
                  {conflictMatches.map((c) => formatShortEventId(c.event_code)).join(", ")} on overlapping dates.
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Reassign Ops / Producer or confirm to save anyway.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setConflictMatches([]);
                  producerSelectRef.current?.focus();
                  producerSelectRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                }}
              >
                Change assignee
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  mode === "create" ? setConfirmCreateOpen(true) : commitSave()
                }
              >
                Save anyway
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom save bar */}
      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={() => (onCancel ? onCancel() : router.push("/events"))}
        >
          Cancel
        </Button>
        <Button type="submit">
          {mode === "create" ? "Create event" : "Save changes"}
        </Button>
      </div>

      {/* Inline Add Client modal */}
      <AddClientDialog
        open={addClientOpen}
        onOpenChange={setAddClientOpen}
        onCreated={(client) => {
          setClientName(client.name);
          setErrors((prev) => ({ ...prev, client_name: undefined }));
        }}
      />

      {/* Inline Add Person modal */}
      <AddPersonDialog
        open={addPersonOpen}
        onOpenChange={setAddPersonOpen}
        defaultRole={addPersonRole}
        onAdded={(u) => {
          if (u.role === "Event Owner / CS Lead") setOwnerId(u.id);
          if (u.role === "Ops / Producer") {
            setOpsProducerId(u.id);
            setConflictMatches([]);
          }
        }}
      />

      {/* Confirmation summary modal before creating event */}
      <Dialog open={confirmCreateOpen} onOpenChange={setConfirmCreateOpen}>
        <DialogContent className="max-h-[85dvh] max-w-[560px] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Confirm new event</DialogTitle>
            <DialogDescription>
              Review the details below before creating {formatShortEventId(autoCode)}.
            </DialogDescription>
          </DialogHeader>
          <dl className="divide-y divide-border text-xs">
            {[
              ["Event ID", formatShortEventId(autoCode)],
              ["Client", clientName || "—"],
              ["Event Name", name || "—"],
              ["Event Type", eventType],
              ["Format", format],
              ["Stage / Priority", `${stage} · ${priority}`],
              ["Dates", `${startDate} → ${endDate}`],
              ["Target Pax", expectedAudience || "0"],
              [
                "Event Owner",
                activeUsers.find((u) => u.id === ownerId)?.full_name ?? "—",
              ],
              [
                "Ops / Producer",
                opsProducerUsers.find((u) => u.id === opsProducerId)?.full_name ?? "—",
              ],
              ["Estimate Status", estimateStatus],
              ["PO / SOW Status", `${poSowStatus}${poSowReference ? ` (${poSowReference})` : ""}`],
              [
                "Linked Vendors",
                selectedVendorIds.length > 0
                  ? `${selectedVendorIds.length} selected`
                  : "None",
              ],
              ...(showFinancials
                ? [
                    ["Approved Budget", formatINR(parsedBudget)],
                    ["Revenue", formatINR(parsedRevenue)],
                  ]
                : []),
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-medium text-foreground">{v}</dd>
              </div>
            ))}
          </dl>
          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirmCreateOpen(false)}
            >
              Back
            </Button>
            <Button
              type="button"
              onClick={() => {
                setConfirmCreateOpen(false);
                commitSave();
              }}
            >
              Confirm / Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
