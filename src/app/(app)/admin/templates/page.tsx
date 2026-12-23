"use client";

import * as React from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  BUDGET_CATEGORIES,
  BUDGET_LINE_TYPES,
  EVENT_FORMATS,
  EVENT_TYPES,
  PRIORITIES,
} from "@/lib/constants";
import { formatINR } from "@/mock/financials";
import { canAccessAdmin } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type {
  BudgetCategory,
  BudgetLineType,
  EventFormat,
  EventTemplate,
  EventType,
  Priority,
  TemplateBudgetSpec,
  TemplateTaskSpec,
} from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { InfoTip } from "@/components/shared/info-tip";
import { NoAccessState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { SoftSelect } from "@/components/shared/soft-select";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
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

export default function AdminTemplatesPage() {
  const role = useWmmStore(selectEffectiveRole);
  const templates = useWmmStore((s) => s.templates);
  const workstreams = useWmmStore((s) => s.workstreams);
  const addWorkstream = useWmmStore((s) => s.addWorkstream);
  const saveTemplate = useWmmStore((s) => s.saveTemplate);
  const deleteTemplate = useWmmStore((s) => s.deleteTemplate);

  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | undefined>(undefined);
  const [name, setName] = React.useState("");
  const [format, setFormat] = React.useState<EventFormat>("In-person");
  const [eventType, setEventType] = React.useState<EventType>("Conference");
  const [description, setDescription] = React.useState("");
  const [tasks, setTasks] = React.useState<TemplateTaskSpec[]>([]);
  const [addingWsIdx, setAddingWsIdx] = React.useState<number | null>(null);
  const [newWsName, setNewWsName] = React.useState("");
  const [budgetLines, setBudgetLines] = React.useState<TemplateBudgetSpec[]>([]);
  const [deleteTarget, setDeleteTarget] = React.useState<EventTemplate | null>(null);

  if (!canAccessAdmin(role)) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Templates" }]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin can manage reusable event templates."
        />
      </div>
    );
  }

  const openNew = () => {
    setEditingId(undefined);
    setName("");
    setFormat("In-person");
    setEventType("Conference");
    setDescription("");
    setTasks([
      { id: `tt-${Date.now()}-1`, title: "Lock venue brief", workstream: "Venue", offset_days: -30, priority: "High" },
      { id: `tt-${Date.now()}-2`, title: "Approve production BOQ", workstream: "Procurement", offset_days: -14, priority: "Medium" },
      { id: `tt-${Date.now()}-3`, title: "Run final dress rehearsal", workstream: "AV / Technical", offset_days: -1, priority: "Critical" },
    ]);
    setBudgetLines([
      { id: `tb-${Date.now()}-1`, line_type: "Revenue", category: "Agency Fee", description: "Management retainer", default_estimate_inr: 1500000 },
      { id: `tb-${Date.now()}-2`, line_type: "Cost", category: "Venue", description: "Main hall rental", default_estimate_inr: 600000 },
    ]);
    setEditorOpen(true);
  };

  const openEdit = (tpl: EventTemplate) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setFormat(tpl.format);
    setEventType(tpl.event_type);
    setDescription(tpl.description);
    setTasks(structuredClone(tpl.tasks));
    setBudgetLines(structuredClone(tpl.budget_lines));
    setEditorOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toastError("Enter a template name.");
      return;
    }
    saveTemplate({
      id: editingId,
      name: name.trim(),
      format,
      event_type: eventType,
      description: description.trim(),
      tasks,
      budget_lines: budgetLines,
    });
    toastSuccess("Template saved", name.trim());
    setEditorOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs
            items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Templates" }]}
          />
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Event templates
            </h1>
            <InfoTip id="workstream" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Reusable task checklists (T-30 / T-14 / T-1) and budget category presets for New From Template.
          </p>
        </div>

        <Button type="button" size="sm" onClick={openNew}>
          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          New template
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {templates.map((tpl) => (
          <div key={tpl.id} className="surface-raised flex flex-col justify-between p-5">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <StatusPill label={tpl.format} tone="accent" showDot={false} />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Edit ${tpl.name}`}
                    onClick={() => openEdit(tpl)}
                    className="surface-raised-sm inline-flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${tpl.name}`}
                    onClick={() => setDeleteTarget(tpl)}
                    className="surface-raised-sm inline-flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-status-overdue-text"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div>
                <h2 className="font-heading text-lg font-semibold text-foreground">
                  {tpl.name}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">{tpl.description}</p>
              </div>

              <div className="border-t border-border pt-3 text-xs">
                <p className="mb-1.5 font-semibold text-foreground">
                  Tasks ({tpl.tasks.length})
                </p>
                <ul className="space-y-1 text-muted-foreground">
                  {tpl.tasks.map((t) => (
                    <li key={t.id} className="flex justify-between gap-2">
                      <span className="truncate">{t.title}</span>
                      <span className="shrink-0 font-medium text-foreground">
                        T{t.offset_days}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-border pt-3 text-xs">
                <p className="mb-1.5 font-semibold text-foreground">
                  Budget presets ({tpl.budget_lines.length})
                </p>
                <ul className="space-y-1 text-muted-foreground">
                  {tpl.budget_lines.map((b) => (
                    <li key={b.id} className="flex justify-between gap-2">
                      <span className="truncate">
                        {b.category} ({b.line_type})
                      </span>
                      <span className="tabular-nums-inr shrink-0 font-medium text-foreground">
                        {formatINR(b.default_estimate_inr)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Template Editor Dialog */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-h-[88dvh] max-w-[680px] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit template" : "New event template"}</DialogTitle>
            <DialogDescription>
              Configure relative task offsets (negative days before start) and budget presets.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Format</label>
                <SoftSelect
                  value={format}
                  onChange={(e) => setFormat(e.target.value as EventFormat)}
                  className="h-9 text-xs"
                >
                  {EVENT_FORMATS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </SoftSelect>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Event Type</label>
                <SoftSelect
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as EventType)}
                  className="h-9 text-xs"
                >
                  {EVENT_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </SoftSelect>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
                />
              </div>
            </div>

            {/* Relative Tasks */}
            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-foreground">
                  Relative Tasks
                </h3>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setTasks((prev) => [
                      ...prev,
                      {
                        id: `tt-${Date.now()}`,
                        title: "New checklist task",
                        workstream: "Client Servicing",
                        offset_days: -7,
                        priority: "Medium",
                      },
                    ])
                  }
                >
                  <Plus className="mr-1 h-3 w-3" aria-hidden="true" />
                  Add task
                </Button>
              </div>
              {tasks.map((task, idx) => (
                <div key={task.id} className="grid grid-cols-12 items-center gap-2">
                  <input
                    value={task.title}
                    onChange={(e) =>
                      setTasks((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                      )
                    }
                    className="surface-inset-sm col-span-4 h-8 px-2 text-xs text-foreground"
                  />
                  <div className="col-span-3 space-y-1">
                    <SoftSelect
                      value={task.workstream}
                      onChange={(e) => {
                        if (e.target.value === "__add__") {
                          setAddingWsIdx(idx);
                          setNewWsName("");
                          return;
                        }
                        setTasks((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, workstream: e.target.value } : x
                          )
                        );
                      }}
                      className="h-8 text-[11px]"
                    >
                      {!workstreams.includes(task.workstream) && task.workstream && (
                        <option value={task.workstream}>{task.workstream}</option>
                      )}
                      {workstreams.map((w) => (
                        <option key={w} value={w}>{w}</option>
                      ))}
                      <option value="__add__">+ Add workstream</option>
                    </SoftSelect>
                    {addingWsIdx === idx && (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          autoFocus
                          value={newWsName}
                          onChange={(e) => setNewWsName(e.target.value)}
                          placeholder="Name..."
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const res = addWorkstream(newWsName);
                              if (!res.ok) {
                                toastError(res.reason ?? "Could not add workstream");
                                return;
                              }
                              if (res.value) {
                                setTasks((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, workstream: res.value! } : x
                                  )
                                );
                              }
                              toastSuccess("Workstream added", res.value);
                              setAddingWsIdx(null);
                              setNewWsName("");
                            } else if (e.key === "Escape") {
                              setAddingWsIdx(null);
                              setNewWsName("");
                            }
                          }}
                          className="surface-inset-sm h-7 min-w-0 flex-1 px-2 text-[11px] text-foreground"
                        />
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2 text-[10px]"
                          onClick={() => {
                            const res = addWorkstream(newWsName);
                            if (!res.ok) {
                              toastError(res.reason ?? "Could not add workstream");
                              return;
                            }
                            if (res.value) {
                              setTasks((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, workstream: res.value! } : x
                                )
                              );
                            }
                            toastSuccess("Workstream added", res.value);
                            setAddingWsIdx(null);
                            setNewWsName("");
                          }}
                        >
                          Add
                        </Button>
                      </div>
                    )}
                  </div>
                  <input
                    type="number"
                    value={task.offset_days}
                    title="Relative days before start (e.g. -30)"
                    onChange={(e) =>
                      setTasks((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, offset_days: Number(e.target.value) || 0 } : x
                        )
                      )
                    }
                    className="surface-inset-sm col-span-2 h-8 px-2 text-xs text-foreground"
                  />
                  <SoftSelect
                    value={task.priority}
                    aria-label="Task priority"
                    onChange={(e) =>
                      setTasks((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, priority: e.target.value as Priority } : x
                        )
                      )
                    }
                    wrapperClassName="col-span-2"
                    className="h-8 text-[11px]"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </SoftSelect>
                  <button
                    type="button"
                    aria-label="Remove task"
                    onClick={() => setTasks((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 flex justify-end text-muted-foreground hover:text-status-overdue-text"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            {/* Budget Lines */}
            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-foreground">
                  Budget Categories
                </h3>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setBudgetLines((prev) => [
                      ...prev,
                      {
                        id: `tb-${Date.now()}`,
                        line_type: "Cost",
                        category: "Other",
                        description: "Estimated item",
                        default_estimate_inr: 100000,
                      },
                    ])
                  }
                >
                  <Plus className="mr-1 h-3 w-3" aria-hidden="true" />
                  Add line
                </Button>
              </div>
              {budgetLines.map((line, idx) => (
                <div key={line.id} className="grid grid-cols-12 items-center gap-2">
                  <SoftSelect
                    value={line.line_type}
                    onChange={(e) =>
                      setBudgetLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, line_type: e.target.value as BudgetLineType } : x
                        )
                      )
                    }
                    wrapperClassName="col-span-2"
                    className="h-8 text-[11px]"
                  >
                    {BUDGET_LINE_TYPES.map((lt) => (
                      <option key={lt} value={lt}>{lt}</option>
                    ))}
                  </SoftSelect>
                  <SoftSelect
                    value={line.category}
                    onChange={(e) =>
                      setBudgetLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, category: e.target.value as BudgetCategory } : x
                        )
                      )
                    }
                    wrapperClassName="col-span-4"
                    className="h-8 text-[11px]"
                  >
                    {BUDGET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </SoftSelect>
                  <input
                    type="number"
                    min={0}
                    value={line.default_estimate_inr}
                    onChange={(e) =>
                      setBudgetLines((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? { ...x, default_estimate_inr: Math.max(0, Number(e.target.value) || 0) }
                            : x
                        )
                      )
                    }
                    className="surface-inset-sm tabular-nums-inr col-span-4 h-8 px-2 text-right text-xs text-foreground"
                  />
                  <button
                    type="button"
                    aria-label="Remove budget line"
                    onClick={() => setBudgetLines((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-2 flex justify-end text-muted-foreground hover:text-status-overdue-text"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save template</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget ? `Delete "${deleteTarget.name}"?` : "Delete template?"}
        description="Existing events created from this template are unaffected."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteTemplate(deleteTarget.id);
          toastSuccess("Template deleted", deleteTarget.name);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
