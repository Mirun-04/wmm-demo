"use client";

import * as React from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { WORKFLOW_ACTIONS, WORKFLOW_TRIGGERS } from "@/lib/constants";
import { canAccessAdmin } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type { WorkflowAction, WorkflowRule, WorkflowTrigger } from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { InfoTip } from "@/components/shared/info-tip";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { NoAccessState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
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

export default function AdminWorkflowsPage() {
  const role = useWmmStore(selectEffectiveRole);
  const rules = useWmmStore((s) => s.workflowRules);
  const toggleWorkflowRule = useWmmStore((s) => s.toggleWorkflowRule);
  const saveWorkflowRule = useWmmStore((s) => s.saveWorkflowRule);
  const deleteWorkflowRule = useWmmStore((s) => s.deleteWorkflowRule);

  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | undefined>(undefined);
  const [name, setName] = React.useState("");
  const [trigger, setTrigger] = React.useState<WorkflowTrigger>(WORKFLOW_TRIGGERS[0]);
  const [conditionSummary, setConditionSummary] = React.useState("");
  const [action, setAction] = React.useState<WorkflowAction>(WORKFLOW_ACTIONS[0]);
  const [description, setDescription] = React.useState("");
  const [enabled, setEnabled] = React.useState(true);
  const [deleteTarget, setDeleteTarget] = React.useState<WorkflowRule | null>(null);

  if (!canAccessAdmin(role)) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Workflows" }]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin can configure workflow automation rules."
        />
      </div>
    );
  }

  const openNew = () => {
    setEditingId(undefined);
    setName("");
    setTrigger(WORKFLOW_TRIGGERS[0]);
    setConditionSummary("");
    setAction(WORKFLOW_ACTIONS[2]);
    setDescription("");
    setEnabled(true);
    setEditorOpen(true);
  };

  const openEdit = (rule: WorkflowRule) => {
    setEditingId(rule.id);
    setName(rule.name);
    setTrigger(rule.trigger);
    setConditionSummary(rule.condition_summary);
    setAction(rule.action);
    setDescription(rule.description);
    setEnabled(rule.enabled);
    setEditorOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toastError("Enter a rule name.");
      return;
    }
    saveWorkflowRule({
      id: editingId,
      name: name.trim(),
      trigger,
      condition_summary: conditionSummary.trim() || "Always when trigger matches",
      action,
      description: description.trim(),
      enabled,
    });
    toastSuccess("Workflow rule saved", name.trim());
    setEditorOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs
            items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Workflows" }]}
          />
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Workflow rules
            </h1>
            <InfoTip id="workflow-when" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Enabled rules fire live across Events stage gates, budget overruns, and blocked tasks.
          </p>
        </div>

        <Button type="button" size="sm" onClick={openNew}>
          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          New rule
        </Button>
      </div>

      <div className="space-y-3">
        {rules.map((rule) => (
          <div key={rule.id} className="surface-raised p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-base font-semibold text-foreground">
                    {rule.name}
                  </h2>
                  <StatusPill
                    label={rule.enabled ? "Active" : "Disabled"}
                    tone={rule.enabled ? "ontrack" : "neutral"}
                  />
                </div>
                {rule.description && (
                  <p className="text-xs text-muted-foreground">{rule.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-sm border border-border bg-background px-2.5 py-1">
                    <strong className="text-accent-text">When:</strong>
                    <span className="text-foreground">{rule.trigger}</span>
                    <InfoTip id="workflow-when" />
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-sm border border-border bg-background px-2.5 py-1">
                    <strong className="text-accent-text">If:</strong>
                    <span className="text-foreground">{rule.condition_summary}</span>
                    <InfoTip id="workflow-if" />
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-sm border border-border bg-background px-2.5 py-1">
                    <strong className="text-accent-text">Then:</strong>
                    <span className="text-foreground">{rule.action}</span>
                    <InfoTip id="workflow-then" />
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={rule.enabled}
                  aria-label={`Toggle ${rule.name}`}
                  onClick={() => {
                    toggleWorkflowRule(rule.id);
                    toastSuccess(
                      rule.enabled ? "Rule disabled" : "Rule enabled",
                      rule.name
                    );
                  }}
                  className={cn(
                    "relative inline-flex h-7 w-12 items-center rounded-full border transition-colors",
                    rule.enabled
                      ? "border-accent bg-accent"
                      : "border-border bg-background"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-5 w-5 rounded-full bg-card shadow transition-transform",
                      rule.enabled ? "translate-x-6" : "translate-x-0.5"
                    )}
                  />
                </button>
                <button
                  type="button"
                  aria-label={`Edit ${rule.name}`}
                  onClick={() => openEdit(rule)}
                  className="surface-raised-sm inline-flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${rule.name}`}
                  onClick={() => setDeleteTarget(rule)}
                  className="surface-raised-sm inline-flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-status-overdue-text"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* New / Edit Rule Editor Dialog */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit rule" : "New workflow rule"}</DialogTitle>
            <DialogDescription>
              Configure When / If / Then conditions and actions.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Rule name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-foreground">
                <span>When (Trigger)</span>
                <InfoTip id="workflow-when" />
              </label>
              <SoftSelect
                value={trigger}
                onChange={(e) => setTrigger(e.target.value as WorkflowTrigger)}
                className="h-9 text-xs"
              >
                {WORKFLOW_TRIGGERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </SoftSelect>
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-foreground">
                <span>If (Conditions)</span>
                <InfoTip id="workflow-if" />
              </label>
              <input
                type="text"
                value={conditionSummary}
                onChange={(e) => setConditionSummary(e.target.value)}
                placeholder="e.g. Priority = Critical OR High"
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-foreground">
                <span>Then (Action)</span>
                <InfoTip id="workflow-then" />
              </label>
              <SoftSelect
                value={action}
                onChange={(e) => setAction(e.target.value as WorkflowAction)}
                className="h-9 text-xs"
              >
                {WORKFLOW_ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </SoftSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="surface-inset-sm w-full p-2.5 text-xs text-foreground"
              />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#C49672]"
              />
              <span>Enabled immediately</span>
            </label>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save rule</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget ? `Delete "${deleteTarget.name}"?` : "Delete rule?"}
        description="This removes the automation rule from the prototype store."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteWorkflowRule(deleteTarget.id);
          toastSuccess("Rule deleted", deleteTarget.name);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
