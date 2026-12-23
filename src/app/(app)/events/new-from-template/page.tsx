"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { CLIENTS } from "@/lib/constants";
import { formatShortDate } from "@/lib/event-filters";
import { calculateTemplateBudgetTotals, formatINR } from "@/mock/financials";
import { canEditEvents, canViewFinancials } from "@/lib/rbac";
import {
  findProducerConflicts,
  getNextEventCode,
  selectEffectiveUser,
  useWmmStore,
} from "@/mock/store";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { InfoTip } from "@/components/shared/info-tip";
import { SoftSelect } from "@/components/shared/soft-select";
import { NoAccessState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { toastError, toastSuccess } from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

function addDaysIso(baseIso: string, offsetDays: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

const STEPS = [
  "Pick template",
  "Name & dates",
  "Review seeded items",
  "Conflict check",
];

export default function NewFromTemplatePage() {
  const router = useRouter();
  const state = useWmmStore();
  const user = selectEffectiveUser(state);
  const allowed = canEditEvents(user.role);
  const showFinancials = canViewFinancials(user.role);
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

  const [step, setStep] = React.useState(0);
  const [templateId, setTemplateId] = React.useState(
    state.templates[0]?.id ?? "tpl-webinar"
  );
  const [clientName, setClientName] = React.useState<string>(CLIENTS[0]);
  const [eventName, setEventName] = React.useState("");
  const [startDate, setStartDate] = React.useState("2027-01-14");
  const [endDate, setEndDate] = React.useState("2027-01-15");
  const [ownerId, setOwnerId] = React.useState("usr-rohan");
  const [opsProducerId, setOpsProducerId] = React.useState("usr-divya");
  const [city, setCity] = React.useState("Bengaluru");

  const template = state.templates.find((t) => t.id === templateId) ?? state.templates[0];
  const nextCode = React.useMemo(() => getNextEventCode(state.events), [state.events]);

  const seededTasks = React.useMemo(
    () =>
      (template?.tasks ?? []).map((t) => ({
        title: t.title,
        workstream: t.workstream,
        priority: t.priority,
        offset_days: t.offset_days,
        start_date: addDaysIso(startDate, Math.min(t.offset_days - 3, -1)),
        due_date: addDaysIso(startDate, t.offset_days),
      })),
    [template, startDate]
  );

  const [seededBudgetOverrides, setSeededBudgetOverrides] = React.useState<
    Record<number, number>
  >({});
  const [editingBudgetIdx, setEditingBudgetIdx] = React.useState<number | null>(
    null
  );
  const [editingBudgetDraft, setEditingBudgetDraft] = React.useState("");
  const [editingBudgetError, setEditingBudgetError] = React.useState<string | null>(
    null
  );

  // Reset inline overrides when switching templates
  React.useEffect(() => {
    setSeededBudgetOverrides({});
    setEditingBudgetIdx(null);
    setEditingBudgetDraft("");
    setEditingBudgetError(null);
  }, [templateId]);

  const seededBudgetLines = React.useMemo(
    () =>
      (template?.budget_lines ?? []).map((b, idx) => ({
        line_type: b.line_type,
        category: b.category,
        description: b.description,
        estimate_inr:
          seededBudgetOverrides[idx] !== undefined
            ? seededBudgetOverrides[idx]
            : b.default_estimate_inr,
      })),
    [template, seededBudgetOverrides]
  );

  const commitBudgetEdit = (idx: number) => {
    const trimmed = editingBudgetDraft.trim();
    if (!trimmed) {
      setEditingBudgetError("Enter a positive amount.");
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setEditingBudgetError("Amount must be greater than 0.");
      return;
    }
    setSeededBudgetOverrides((prev) => ({
      ...prev,
      [idx]: Math.round(parsed),
    }));
    setEditingBudgetIdx(null);
    setEditingBudgetDraft("");
    setEditingBudgetError(null);
  };

  const cancelBudgetEdit = () => {
    setEditingBudgetIdx(null);
    setEditingBudgetDraft("");
    setEditingBudgetError(null);
  };

  const budgetTotals = React.useMemo(
    () => calculateTemplateBudgetTotals(seededBudgetLines),
    [seededBudgetLines]
  );

  const conflicts = React.useMemo(
    () => findProducerConflicts(state.events, opsProducerId, startDate, endDate),
    [state.events, opsProducerId, startDate, endDate]
  );

  if (!allowed) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: "Events", href: "/events" },
            { label: "New from template" },
          ]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Event Owner / CS Lead and Super Admin can create events from templates."
        />
      </div>
    );
  }

  const handleNext = () => {
    if (step === 1) {
      if (!eventName.trim()) {
        toastError("Enter an event name to continue.");
        return;
      }
      if (!startDate || !endDate || endDate < startDate) {
        toastError("Choose valid start and end dates.");
        return;
      }
    }
    setStep((s) => Math.min(3, s + 1));
  };

  const handleCreate = () => {
    if (!template) return;
    const created = state.createEvent(
      {
        event_code: nextCode,
        client_name: clientName,
        name: eventName.trim() || `${clientName} ${template.name}`,
        event_type: template.event_type,
        objective: `Created from ${template.name} template.`,
        format: template.format,
        stage: "Planning",
        health: "On track",
        priority: "High",
        owner_id: ownerId,
        ops_producer_id: opsProducerId,
        assigned_approver_ids: [],
        client_contact: "",
        brief_date: "2026-12-20",
        start_date: startDate,
        end_date: endDate,
        expected_audience: template.format === "Virtual" ? 300 : 180,
        city: template.format === "Virtual" ? undefined : city,
        venue_address:
          template.format === "Virtual" ? undefined : "Venue TBD",
        virtual_platform:
          template.format === "In-person" ? undefined : "Zoom Events",
        link_owner:
          template.format === "In-person" ? undefined : "Divya Rao",
        registration_status:
          template.format === "In-person" ? undefined : "Not Started",
        estimate_status: "Draft",
        client_approval_date: null,
        po_sow_status: "Not Received",
        po_sow_reference: "",
        next_action: seededTasks[0]?.title ?? "Review kickoff plan",
        next_action_owner_id: opsProducerId,
        next_action_due_date: seededTasks[0]?.due_date ?? startDate,
        risk_flag: false,
        risk_note: "",
        post_event_report_due: addDaysIso(endDate, 10),
        closure_status: "Open",
        notes: `Seeded with ${seededTasks.length} tasks and ${seededBudgetLines.length} budget lines.`,
        vendor_ids: [],
      },
      {
        seededTasks,
        seededBudgetLines,
      }
    );
    toastSuccess(
      "Event created from template",
      `${created.event_code} added with ${seededTasks.length} tasks and ${seededBudgetLines.length} budget lines.`
    );
    router.push(`/events/detail?id=${created.id}`);
  };

  const fieldCls = "surface-inset-sm h-10 w-full px-3 text-sm text-foreground";

  return (
    <div className="space-y-5">
      <div>
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: "Events", href: "/events" },
            { label: "New from template" },
          ]}
        />
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          New event from template
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Creates <strong className="text-foreground">{nextCode}</strong> with pre-seeded T-30 / T-14 / T-1 tasks and budget lines.
        </p>
      </div>

      {/* 4-step progress strip */}
      <ol className="surface-raised grid grid-cols-2 gap-2 p-3 md:grid-cols-4">
        {STEPS.map((label, idx) => {
          const done = idx < step;
          const active = idx === step;
          return (
            <li
              key={label}
              className={cn(
                "flex items-center gap-2 rounded-control border px-3 py-2 text-xs font-medium",
                active
                  ? "surface-inset-sm border-accent text-accent-text"
                  : done
                  ? "border-status-ontrack text-status-ontrack-text"
                  : "border-transparent text-muted-foreground"
              )}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[10px] font-bold">
                {done ? <Check className="h-3 w-3" aria-hidden="true" /> : idx + 1}
              </span>
              <span className="truncate">{label}</span>
            </li>
          );
        })}
      </ol>

      {/* Step content */}
      <div className="surface-raised p-5 md:p-6">
        {step === 0 && (
          <div className="grid gap-4 md:grid-cols-3">
            {state.templates.map((tpl) => {
              const selected = tpl.id === templateId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplateId(tpl.id)}
                  className={cn(
                    "soft-press flex flex-col justify-between rounded-panel border p-5 text-left",
                    selected
                      ? "surface-inset border-accent"
                      : "surface-raised-sm border-border hover:border-accent"
                  )}
                >
                  <div>
                    <StatusPill label={tpl.format} tone="accent" showDot={false} />
                    <h2 className="mt-3 font-heading text-lg font-semibold text-foreground">
                      {tpl.name}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {tpl.description}
                    </p>
                  </div>
                  <p className="mt-4 border-t border-border pt-3 text-[11px] font-medium text-muted-foreground">
                    {tpl.tasks.length} tasks · {tpl.budget_lines.length} budget lines
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="tpl-client" className="mb-1.5 block text-xs font-medium text-foreground">
                Client
              </label>
              <SoftSelect
                id="tpl-client"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
              >
                {CLIENTS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SoftSelect>
            </div>
            <div>
              <label htmlFor="tpl-name" className="mb-1.5 block text-xs font-medium text-foreground">
                Event name *
              </label>
              <input
                id="tpl-name"
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder={`e.g. ${clientName} ${template?.name ?? ""}`}
                className={fieldCls}
              />
            </div>
            <div>
              <label htmlFor="tpl-start" className="mb-1.5 block text-xs font-medium text-foreground">
                Start date *
              </label>
              <input
                id="tpl-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={fieldCls}
              />
            </div>
            <div>
              <label htmlFor="tpl-end" className="mb-1.5 block text-xs font-medium text-foreground">
                End date *
              </label>
              <input
                id="tpl-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={fieldCls}
              />
            </div>
            <div>
              <label htmlFor="tpl-owner" className="mb-1.5 block text-xs font-medium text-foreground">
                Event Owner / CS Lead
              </label>
              <SoftSelect
                id="tpl-owner"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
              >
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </SoftSelect>
            </div>
            <div>
              <label htmlFor="tpl-ops" className="mb-1.5 flex items-center gap-1 text-xs font-medium text-foreground">
                <span>Ops / Producer</span>
                <InfoTip id="schedule-conflict" />
              </label>
              <SoftSelect
                id="tpl-ops"
                value={opsProducerId}
                onChange={(e) => setOpsProducerId(e.target.value)}
              >
                {opsProducerUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </SoftSelect>
            </div>
            {template?.format !== "Virtual" && (
              <div>
                <label htmlFor="tpl-city" className="mb-1.5 block text-xs font-medium text-foreground">
                  City
                </label>
                <input
                  id="tpl-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className={fieldCls}
                />
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h2 className="font-heading text-base font-semibold text-foreground">
                Seeded tasks ({seededTasks.length})
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Relative due dates anchored to {formatShortDate(startDate)}.
              </p>
              <ul className="mt-3 divide-y divide-border rounded-control border border-border">
                {seededTasks.map((t) => (
                  <li key={t.title} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{t.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.workstream} · T{t.offset_days}
                      </p>
                    </div>
                    <span className="shrink-0 text-muted-foreground">
                      {formatShortDate(t.due_date)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="font-heading text-base font-semibold text-foreground">
                Seeded budget lines ({seededBudgetLines.length})
              </h2>
              {showFinancials ? (
                <>
                  <ul className="mt-3 divide-y divide-border rounded-control border border-border">
                    {seededBudgetLines.map((b, idx) => {
                      const isEditing = editingBudgetIdx === idx;
                      return (
                        <li
                          key={`${b.category}-${b.description}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-foreground">
                              {b.category} · {b.line_type}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {b.description}
                            </p>
                          </div>
                          {isEditing ? (
                            <div className="flex flex-col items-end gap-1">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  autoFocus
                                  aria-label={`Edit amount for ${b.category}`}
                                  value={editingBudgetDraft}
                                  onChange={(e) => {
                                    setEditingBudgetDraft(e.target.value);
                                    setEditingBudgetError(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      commitBudgetEdit(idx);
                                    } else if (e.key === "Escape") {
                                      e.preventDefault();
                                      cancelBudgetEdit();
                                    }
                                  }}
                                  className="surface-inset-sm tabular-nums-inr h-7 w-28 px-2 text-right text-xs text-foreground"
                                />
                                <button
                                  type="button"
                                  aria-label="Save amount"
                                  onClick={() => commitBudgetEdit(idx)}
                                  className="surface-raised-sm inline-flex h-7 w-7 items-center justify-center text-status-ontrack-text hover:text-foreground"
                                >
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Cancel edit"
                                  onClick={cancelBudgetEdit}
                                  className="surface-raised-sm inline-flex h-7 w-7 items-center justify-center text-muted-foreground hover:text-foreground"
                                >
                                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                              {editingBudgetError && (
                                <p role="alert" className="text-[10px] font-medium text-status-overdue-text">
                                  {editingBudgetError}
                                </p>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              title="Click to edit amount"
                              onClick={() => {
                                setEditingBudgetIdx(idx);
                                setEditingBudgetDraft(String(b.estimate_inr));
                                setEditingBudgetError(null);
                              }}
                              className="tabular-nums-inr shrink-0 rounded-sm px-1.5 py-0.5 font-semibold text-foreground hover:bg-background/70 hover:text-accent-text"
                            >
                              {formatINR(b.estimate_inr)}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Click any amount to edit inline (positive numbers only).
                  </p>
                  <p className="mt-3 text-right text-xs text-muted-foreground">
                    Estimated Gross Profit:{" "}
                    <strong className="tabular-nums-inr text-foreground">
                      {formatINR(budgetTotals.gross_profit_inr)}
                    </strong>
                  </p>
                </>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">
                  Financial values are removed for Approver role.
                </p>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="font-heading text-lg font-semibold text-foreground">
              Schedule conflict check
            </h2>
            {conflicts.length > 0 ? (
              <div
                role="alert"
                className="rounded-control border border-status-attention bg-background p-4"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-status-attention-text" aria-hidden="true" />
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-status-attention-text">
                      Schedule Conflict: Assigned to{" "}
                      {conflicts.map((c) => c.event_code).join(", ")} on overlapping dates.
                    </p>
                    <p className="text-xs text-muted-foreground">
                      You can change the Ops / Producer below or create the event anyway.
                    </p>
                    <SoftSelect
                      aria-label="Change Ops / Producer"
                      value={opsProducerId}
                      onChange={(e) => setOpsProducerId(e.target.value)}
                      wrapperClassName="max-w-xs"
                      className="h-9 text-xs"
                    >
                      {opsProducerUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name} ({u.role})
                        </option>
                      ))}
                    </SoftSelect>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-control border border-status-ontrack bg-background p-4 text-xs text-status-ontrack-text">
                No producer schedule conflicts found for {formatShortDate(startDate)} – {formatShortDate(endDate)}.
              </div>
            )}

            <div className="rounded-control border border-border p-4 text-xs text-muted-foreground">
              Ready to create <strong className="text-foreground">{nextCode} · {eventName}</strong>{" "}
              ({template?.format}) with <strong className="text-foreground">{seededTasks.length} tasks</strong>{" "}
              and <strong className="text-foreground">{seededBudgetLines.length} budget lines</strong>.
            </div>
          </div>
        )}
      </div>

      {/* Footer nav buttons */}
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
          Back
        </Button>

        {step < 3 ? (
          <Button type="button" onClick={handleNext}>
            Next
            <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button type="button" onClick={handleCreate}>
            {conflicts.length > 0 ? "Save anyway" : "Create event"}
          </Button>
        )}
      </div>
    </div>
  );
}
