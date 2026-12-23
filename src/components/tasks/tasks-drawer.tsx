"use client";

import * as React from "react";
import { AlertTriangle, Paperclip, Send, X } from "lucide-react";
import { PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import { formatShortEventId } from "@/lib/event-code";
import { formatShortDate } from "@/lib/event-filters";
import { DEFAULT_TASK_WINDOW_DAYS, getTaskOverdueDays } from "@/lib/task-utils";
import { canEditTasks } from "@/lib/rbac";
import { formatTaskCode } from "@/mock/store";
import type {
  CommentAttachment,
  Priority,
  RoleName,
  TaskRecord,
  TaskStatus,
  UserProfile,
  VendorRecord,
} from "@/types";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SoftSelect } from "@/components/shared/soft-select";
import { CharCounter } from "@/components/shared/char-counter";
import { InfoTip } from "@/components/shared/info-tip";
import { StatusPill, getTaskStatusTone } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  toastError,
  toastSimulatedEmail,
  toastSuccess,
} from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

export function TaskDetailDrawer({
  task,
  allTasks,
  users,
  vendors,
  workstreams,
  role,
  open,
  onOpenChange,
  onUpdateTask,
  onAddWorkstream,
  onAddComment,
}: {
  task: TaskRecord | null;
  allTasks: TaskRecord[];
  users: UserProfile[];
  vendors: VendorRecord[];
  workstreams: string[];
  role: RoleName;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdateTask: (id: string, patch: Partial<TaskRecord>) => { ok: boolean; reason?: string };
  onAddWorkstream: (name: string) => { ok: boolean; reason?: string; value?: string };
  onAddComment: (
    taskId: string,
    body: string,
    attachments: CommentAttachment[]
  ) => { mentionedNames: string[] };
}) {
  const [tab, setTab] = React.useState<"details" | "comments">("details");
  const [commentBody, setCommentBody] = React.useState("");
  const [mentionQuery, setMentionQuery] = React.useState<string | null>(null);
  const [pendingAttachments, setPendingAttachments] = React.useState<CommentAttachment[]>([]);
  const [blockerDraft, setBlockerDraft] = React.useState("");
  const [addingWs, setAddingWs] = React.useState(false);
  const [newWsName, setNewWsName] = React.useState("");

  React.useEffect(() => {
    if (task) {
      setBlockerDraft(task.blocker_note);
      setCommentBody("");
      setMentionQuery(null);
      setPendingAttachments([]);
      setAddingWs(false);
      setNewWsName("");
    }
  }, [task]);

  if (!task) return null;

  const overdueDays = getTaskOverdueDays(task);
  const isOverdue = overdueDays > 0;
  const taskCode = formatTaskCode(task);

  const editable = canEditTasks(role);
  const userMap = new Map(users.map((u) => [u.id, u]));
  const activeUsers = users.filter((u) => u.status !== "Deactivated");
  const otherTasks = allTasks.filter(
    (t) => t.event_id === task.event_id && t.id !== task.id
  );

  const handleStatusChange = (nextStatus: TaskStatus) => {
    if (nextStatus === "Blocked" && !blockerDraft.trim()) {
      toastError("Blocker note required", {
        description: "Enter a blocker note below, then set status to Blocked.",
      });
      return;
    }
    const res = onUpdateTask(task.id, {
      status: nextStatus,
      blocker_note: blockerDraft,
    });
    if (!res.ok) {
      toastError(res.reason ?? "Could not update status");
      return;
    }
    toastSuccess("Task updated", `Status set to ${nextStatus}.`);
  };

  const handleCommentInput = (val: string) => {
    setCommentBody(val);
    const match = val.match(/@([a-zA-Z\s]{0,20})$/);
    setMentionQuery(match ? match[1].toLowerCase() : null);
  };

  const insertMention = (fullName: string) => {
    setCommentBody((prev) => prev.replace(/@([a-zA-Z\s]{0,20})$/, `@${fullName} `));
    setMentionQuery(null);
  };

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kb = Math.max(1, Math.round(file.size / 1024));
    const label = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    setPendingAttachments((prev) => [
      ...prev,
      { id: `att-${Date.now()}`, name: file.name, size_label: label },
    ]);
    e.target.value = "";
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    const { mentionedNames } = onAddComment(task.id, commentBody, pendingAttachments);
    setCommentBody("");
    setMentionQuery(null);
    setPendingAttachments([]);
    if (mentionedNames.length > 0) {
      toastSimulatedEmail(`Mention sent to ${mentionedNames.join(", ")}.`);
    } else {
      toastSuccess("Comment posted");
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex max-h-[88dvh] flex-col overflow-hidden md:inset-y-0 md:bottom-0 md:left-auto md:right-0 md:top-0 md:h-full md:max-h-none md:w-[500px] md:max-w-[95vw] md:rounded-l-panel md:rounded-r-none md:border-b-0 md:border-r-0">
        <SheetHeader className="shrink-0 border-b border-border pb-3 pr-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-sm border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
              #{taskCode}
            </span>
            <span className="font-heading text-xs font-semibold text-accent-text">
              {formatShortEventId(task.event_code)}
            </span>
            <StatusPill label={task.status} tone={getTaskStatusTone(task.status)} />
            {isOverdue && <StatusPill label="Overdue" tone="overdue" />}
          </div>
          <SheetTitle className="text-left text-base">{task.title}</SheetTitle>
          <SheetDescription className="text-left text-xs">
            {editable ? "Edit task details or post comments." : "Read-only view for your role."}
          </SheetDescription>
        </SheetHeader>

        {isOverdue && (
          <div
            role="alert"
            className="mt-3 flex shrink-0 items-center gap-2 rounded-control border border-status-overdue bg-background px-3 py-2 text-xs text-status-overdue-text"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              <strong>
                This task is {overdueDays} {overdueDays === 1 ? "day" : "days"} overdue
              </strong>{" "}
              <span className="text-muted-foreground">
                {task.due_date
                  ? `(due ${formatShortDate(task.due_date)})`
                  : `(${DEFAULT_TASK_WINDOW_DAYS}-day window from start ${formatShortDate(task.start_date)})`}
              </span>
            </span>
          </div>
        )}

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Task drawer tabs"
          className="surface-inset-sm mt-3 grid shrink-0 grid-cols-2 gap-1 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "details"}
            onClick={() => setTab("details")}
            className={cn(
              "h-8 rounded-sm text-xs font-semibold",
              tab === "details"
                ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Details
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "comments"}
            onClick={() => setTab("comments")}
            className={cn(
              "h-8 rounded-sm text-xs font-semibold",
              tab === "comments"
                ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Activity &amp; Comments ({task.comments.length})
          </button>
        </div>

        {/* Scrollable body */}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === "details" ? (
            <div className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-foreground">
                  Description
                </label>
                <textarea
                  rows={3}
                  disabled={!editable}
                  value={task.description}
                  onChange={(e) =>
                    onUpdateTask(task.id, { description: e.target.value })
                  }
                  className="surface-inset-sm w-full p-2.5 text-xs text-foreground disabled:opacity-65"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 flex items-center gap-1 font-medium text-foreground">
                    <span>Status</span>
                  </label>
                  <SoftSelect
                    disabled={!editable}
                    value={task.status}
                    onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                    className="h-9 text-xs"
                  >
                    {TASK_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </SoftSelect>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 font-medium text-foreground">
                    <span>Priority</span>
                    <InfoTip id="priority" />
                  </label>
                  <SoftSelect
                    disabled={!editable}
                    value={task.priority}
                    onChange={(e) =>
                      onUpdateTask(task.id, { priority: e.target.value as Priority })
                    }
                    className="h-9 text-xs"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </SoftSelect>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 font-medium text-foreground">
                    <span>Workstream</span>
                    <InfoTip id="workstream" />
                  </label>
                  <SoftSelect
                    disabled={!editable}
                    value={task.workstream}
                    onChange={(e) => {
                      if (e.target.value === "__add__") {
                        setAddingWs(true);
                        setNewWsName("");
                        return;
                      }
                      onUpdateTask(task.id, {
                        workstream: e.target.value,
                      });
                    }}
                    className="h-9 text-xs"
                  >
                    {!workstreams.includes(task.workstream) && task.workstream && (
                      <option value={task.workstream}>{task.workstream}</option>
                    )}
                    {workstreams.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                    {editable && <option value="__add__">+ Add workstream</option>}
                  </SoftSelect>
                  {addingWs && (
                    <div className="mt-1.5 flex items-center gap-1">
                      <input
                        type="text"
                        autoFocus
                        value={newWsName}
                        onChange={(e) => setNewWsName(e.target.value)}
                        placeholder="New workstream..."
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const res = onAddWorkstream(newWsName);
                            if (!res.ok) {
                              toastError(res.reason ?? "Could not add workstream");
                              return;
                            }
                            if (res.value) onUpdateTask(task.id, { workstream: res.value });
                            toastSuccess("Workstream added", res.value);
                            setNewWsName("");
                            setAddingWs(false);
                          } else if (e.key === "Escape") {
                            setNewWsName("");
                            setAddingWs(false);
                          }
                        }}
                        className="surface-inset-sm h-7 min-w-0 flex-1 px-2 text-xs text-foreground"
                      />
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 px-2 text-[10px]"
                        onClick={() => {
                          const res = onAddWorkstream(newWsName);
                          if (!res.ok) {
                            toastError(res.reason ?? "Could not add workstream");
                            return;
                          }
                          if (res.value) onUpdateTask(task.id, { workstream: res.value });
                          toastSuccess("Workstream added", res.value);
                          setNewWsName("");
                          setAddingWs(false);
                        }}
                      >
                        Add
                      </Button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1 block font-medium text-foreground">
                    Vendor
                  </label>
                  <SoftSelect
                    disabled={!editable}
                    value={task.vendor_id ?? ""}
                    onChange={(e) =>
                      onUpdateTask(task.id, {
                        vendor_id: e.target.value || null,
                      })
                    }
                    className="h-9 text-xs"
                  >
                    <option value="">None</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </SoftSelect>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 font-medium text-foreground">
                    <span>Dependency</span>
                    <InfoTip id="dependency" />
                  </label>
                  <SoftSelect
                    disabled={!editable}
                    value={task.dependency_task_id ?? ""}
                    onChange={(e) =>
                      onUpdateTask(task.id, {
                        dependency_task_id: e.target.value || null,
                      })
                    }
                    className="h-9 text-xs"
                  >
                    <option value="">None</option>
                    {otherTasks.map((ot) => (
                      <option key={ot.id} value={ot.id}>
                        {ot.title}
                      </option>
                    ))}
                  </SoftSelect>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-foreground">
                    Owner
                  </label>
                  <SoftSelect
                    disabled={!editable}
                    value={task.owner_id}
                    onChange={(e) =>
                      onUpdateTask(task.id, { owner_id: e.target.value })
                    }
                    className="h-9 text-xs"
                  >
                    {activeUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </option>
                    ))}
                  </SoftSelect>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 font-medium text-foreground">
                    <span>Approver</span>
                    <InfoTip id="support-approver" />
                  </label>
                  <SoftSelect
                    disabled={!editable}
                    value={task.approver_id}
                    onChange={(e) =>
                      onUpdateTask(task.id, { approver_id: e.target.value })
                    }
                    className="h-9 text-xs"
                  >
                    {activeUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </option>
                    ))}
                  </SoftSelect>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-foreground">
                    Start date
                  </label>
                  <input
                    type="date"
                    disabled={!editable}
                    value={task.start_date}
                    onChange={(e) =>
                      onUpdateTask(task.id, { start_date: e.target.value })
                    }
                    className="surface-inset-sm h-9 w-full px-2.5 text-xs text-foreground disabled:opacity-65"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-medium text-foreground">
                    Due date
                  </label>
                  <input
                    type="date"
                    disabled={!editable}
                    value={task.due_date}
                    onChange={(e) =>
                      onUpdateTask(task.id, { due_date: e.target.value })
                    }
                    className="surface-inset-sm h-9 w-full px-2.5 text-xs text-foreground disabled:opacity-65"
                  />
                </div>

                <div className="col-span-2">
                  <span className="mb-1 block font-medium text-foreground">
                    Completion date
                  </span>
                  <div className="surface-inset-sm flex h-9 items-center px-3 text-xs text-muted-foreground">
                    {task.completion_date
                      ? formatShortDate(task.completion_date)
                      : "Auto-set when marked Done"}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block font-medium text-foreground">
                    Blocker note {task.status === "Blocked" ? "(required)" : ""}
                  </label>
                  <CharCounter length={blockerDraft.length} max={50} />
                </div>
                <div className="space-y-2">
                  <textarea
                    rows={2}
                    maxLength={50}
                    disabled={!editable}
                    value={blockerDraft}
                    onChange={(e) => setBlockerDraft(e.target.value.slice(0, 50))}
                    placeholder="Explain what is blocking progress (max 50 chars)..."
                    className="surface-inset-sm w-full p-2.5 text-xs text-foreground disabled:opacity-65"
                  />
                  {editable && blockerDraft !== task.blocker_note && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const res = onUpdateTask(task.id, { blocker_note: blockerDraft });
                        if (res.ok) toastSuccess("Blocker note saved");
                        else toastError(res.reason ?? "Could not save blocker note");
                      }}
                    >
                      Save blocker note
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col gap-4">
              {task.comments.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No comments yet. Mention a teammate with @Full Name.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {task.comments.map((c) => {
                    const author = userMap.get(c.author_id);
                    return (
                      <li key={c.id} className="py-3 first:pt-0">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-heading font-semibold text-foreground">
                            {author?.full_name ?? "Team member"}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {formatShortDate(c.created_at_utc.slice(0, 10))}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-foreground">
                          {c.body}
                        </p>
                        {c.attachments.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {c.attachments.map((att) => (
                              <span
                                key={att.id}
                                className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 text-[10px] text-muted-foreground"
                              >
                                <Paperclip className="h-3 w-3" aria-hidden="true" />
                                <span>{att.name}</span>
                                <span>({att.size_label})</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              <form onSubmit={handleSubmitComment} className="mt-auto space-y-2 border-t border-border pt-3">
                <label htmlFor="tsk-comment-box" className="block text-xs font-medium text-foreground">
                  Add comment (type @ to mention)
                </label>
                <textarea
                  id="tsk-comment-box"
                  rows={2}
                  value={commentBody}
                  onChange={(e) => handleCommentInput(e.target.value)}
                  placeholder="Share an update or mention @Meera Iyer..."
                  className="surface-inset-sm w-full p-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                />

                {mentionQuery !== null && (
                  <div className="surface-raised max-h-40 overflow-y-auto p-1">
                    {activeUsers
                      .filter((u) => u.full_name.toLowerCase().includes(mentionQuery))
                      .slice(0, 6)
                      .map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => insertMention(u.full_name)}
                          className="flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-xs hover:bg-background/70"
                        >
                          <span className="font-medium text-foreground">{u.full_name}</span>
                          <span className="text-[11px] text-muted-foreground">{u.role}</span>
                        </button>
                      ))}
                  </div>
                )}

                {pendingAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {pendingAttachments.map((att) => (
                      <span
                        key={att.id}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[10px]"
                      >
                        <span>{att.name}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${att.name}`}
                          onClick={() =>
                            setPendingAttachments((prev) =>
                              prev.filter((a) => a.id !== att.id)
                            )
                          }
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <label className="surface-raised-sm soft-press inline-flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-medium text-foreground">
                    <Paperclip className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>Attach file</span>
                    <input type="file" onChange={handleAttachFile} className="hidden" />
                  </label>
                  <Button type="submit" size="sm">
                    <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Post
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
