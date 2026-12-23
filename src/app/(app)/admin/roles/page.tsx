"use client";

import * as React from "react";
import { Lock, MoreVertical, Pencil, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { canAccessAdmin } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type { RolePermissions, RoleRecord } from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState, NoAccessState } from "@/components/shared/states";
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

const PAGE_PERMISSION_LABELS: Array<{ key: keyof RolePermissions["pages"]; label: string }> = [
  { key: "home", label: "Home dashboard" },
  { key: "events", label: "Events" },
  { key: "tasks", label: "Tasks" },
  { key: "budget", label: "Budget tracker" },
  { key: "vendors", label: "Vendors" },
  { key: "documents", label: "Documents vault" },
  { key: "grievance", label: "Grievance" },
  { key: "admin", label: "Admin section" },
];

const ACTION_PERMISSION_LABELS: Array<{ key: keyof RolePermissions["actions"]; label: string }> = [
  { key: "view_financials", label: "View financial values" },
  { key: "edit_events", label: "Create / edit events" },
  { key: "edit_tasks", label: "Create / edit tasks" },
  { key: "edit_budget", label: "Edit budget lines" },
  { key: "approve_finance_lines", label: "Approve / reject PO & invoice lines" },
  { key: "review_closure_requests", label: "Review closure requests" },
  { key: "delete_records", label: "Delete records" },
];

function emptyPermissions(): RolePermissions {
  return {
    pages: {
      home: true,
      events: true,
      tasks: true,
      budget: false,
      vendors: false,
      documents: false,
      grievance: true,
      admin: false,
    },
    actions: {
      view_financials: false,
      edit_events: false,
      edit_tasks: false,
      edit_budget: false,
      approve_finance_lines: false,
      review_closure_requests: false,
      delete_records: false,
    },
  };
}

function summarizePermissions(perms: RolePermissions): string {
  const pageCount = Object.values(perms.pages).filter(Boolean).length;
  const actionCount = Object.values(perms.actions).filter(Boolean).length;
  const fin = perms.actions.view_financials ? "Financials visible" : "No financials";
  return `${pageCount} pages · ${actionCount} actions · ${fin}`;
}

export default function AdminRolesPage() {
  const role = useWmmStore(selectEffectiveRole);
  const roles = useWmmStore((s) => s.roles);
  const users = useWmmStore((s) => s.users);
  const createRole = useWmmStore((s) => s.createRole);
  const updateRolePermissions = useWmmStore((s) => s.updateRolePermissions);
  const deleteRole = useWmmStore((s) => s.deleteRole);
  const assignUserToRole = useWmmStore((s) => s.assignUserToRole);

  const [openMenuId, setOpenMenuId] = React.useState<string | null>(null);
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingRole, setEditingRole] = React.useState<RoleRecord | null>(null);
  const [draftName, setDraftName] = React.useState("");
  const [draftDesc, setDraftDesc] = React.useState("");
  const [draftPerms, setDraftPerms] = React.useState<RolePermissions>(emptyPermissions());

  const [deleteTarget, setDeleteTarget] = React.useState<RoleRecord | null>(null);
  const [membersRole, setMembersRole] = React.useState<RoleRecord | null>(null);
  const [selectedUserId, setSelectedUserId] = React.useState("");

  React.useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = () => setOpenMenuId(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuId]);

  if (!canAccessAdmin(role)) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Roles" }]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin can manage roles and permissions."
        />
      </div>
    );
  }

  const openCreate = () => {
    setEditingRole(null);
    setDraftName("");
    setDraftDesc("");
    setDraftPerms(emptyPermissions());
    setEditorOpen(true);
  };

  const openEdit = (r: RoleRecord) => {
    setOpenMenuId(null);
    setEditingRole(r);
    setDraftName(r.name);
    setDraftDesc(r.description);
    setDraftPerms(structuredClone(r.permissions));
    setEditorOpen(true);
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingRole) {
      const res = updateRolePermissions(editingRole.id, {
        description: draftDesc,
        permissions: draftPerms,
      });
      if (!res.ok) {
        toastError(res.reason ?? "Could not update role.");
        return;
      }
      toastSuccess("Permissions updated", editingRole.name);
      setEditorOpen(false);
      return;
    }

    const res = createRole(draftName, draftDesc, draftPerms);
    if (!res.ok) {
      toastError(res.reason ?? "Could not create role.");
      return;
    }
    toastSuccess("Role created", res.role?.name);
    setEditorOpen(false);
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    const res = deleteRole(deleteTarget.id);
    if (!res.ok) {
      toastError("Cannot delete role", { description: res.reason });
      setDeleteTarget(null);
      return;
    }
    toastSuccess("Role deleted", deleteTarget.name);
    setDeleteTarget(null);
  };

  const activeMembers = membersRole
    ? users.filter((u) => u.role === membersRole.name)
    : [];
  const addableUsers = membersRole
    ? users.filter((u) => u.role !== membersRole.name && u.role !== "Super Admin")
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs
            items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Roles" }]}
          />
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Roles &amp; permissions
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {roles.length} roles · Click a role name to view members and add existing users.
          </p>
        </div>

        <Button type="button" size="sm" onClick={openCreate}>
          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          New role
        </Button>
      </div>

      {roles.length === 0 ? (
        <EmptyState title="No roles configured" description="Create your first workspace role." />
      ) : (
        <div className="surface-raised overflow-visible">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="min-w-[200px] px-4 py-2.5">Role</th>
                  <th className="min-w-[220px] px-3.5 py-2.5">Permissions Summary</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5">Members</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5">Type</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {roles.map((r) => {
                  const memberCount = users.filter((u) => u.role === r.name).length;
                  const menuOpen = openMenuId === r.id;
                  return (
                    <tr key={r.id} className="hover:bg-background/40">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setMembersRole(r);
                            setSelectedUserId("");
                          }}
                          className="text-left font-heading text-sm font-semibold text-accent-text hover:underline"
                        >
                          {r.name}
                        </button>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {r.description || "No description"}
                        </p>
                      </td>
                      <td className="px-3.5 py-3 text-muted-foreground">
                        {summarizePermissions(r.permissions)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setMembersRole(r);
                            setSelectedUserId("");
                          }}
                          className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-accent-text hover:underline"
                        >
                          <Users className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                          <span>{memberCount}</span>
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        <StatusPill
                          label={r.is_system ? "Default" : "Custom"}
                          tone={r.is_system ? "neutral" : "accent"}
                          showDot={false}
                        />
                      </td>
                      <td className="relative whitespace-nowrap px-3.5 py-3 text-right">
                        <button
                          type="button"
                          aria-label={`Actions for ${r.name}`}
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId((prev) => (prev === r.id ? null : r.id));
                          }}
                          className="surface-raised-sm inline-flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground"
                        >
                          <MoreVertical className="h-4 w-4" aria-hidden="true" />
                        </button>

                        {menuOpen && (
                          <div
                            role="menu"
                            onPointerDown={(e) => e.stopPropagation()}
                            className="surface-raised absolute right-3.5 top-11 z-40 w-40 overflow-hidden p-1.5 text-left"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => openEdit(r)}
                              className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-xs font-medium text-foreground hover:bg-background/70"
                            >
                              <Pencil className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                if (memberCount > 0) {
                                  toastError("Cannot delete role", {
                                    description: `Reassign the ${memberCount} ${memberCount === 1 ? "user" : "users"} holding "${r.name}" first.`,
                                  });
                                  return;
                                }
                                setDeleteTarget(r);
                              }}
                              className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-xs font-medium text-status-overdue-text hover:bg-background/70"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Permissions Dialog */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-h-[88dvh] max-w-[540px] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingRole ? `Edit permissions — ${editingRole.name}` : "Create custom role"}
            </DialogTitle>
            <DialogDescription>
              Toggle page visibility and action rights (stored as JSONB-style permissions).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveRole} className="space-y-4">
            {!editingRole && (
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Role name *
                </label>
                <input
                  type="text"
                  required
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="e.g. Regional Coordinator"
                  className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Description
              </label>
              <input
                type="text"
                value={draftDesc}
                onChange={(e) => setDraftDesc(e.target.value)}
                placeholder="Short summary of what this role can do"
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-foreground">
                Pages
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {PAGE_PERMISSION_LABELS.map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 rounded-control border border-border bg-background/40 px-2.5 py-2 text-xs text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={draftPerms.pages[key]}
                      onChange={() =>
                        setDraftPerms((prev) => ({
                          ...prev,
                          pages: { ...prev.pages, [key]: !prev.pages[key] },
                        }))
                      }
                      className="h-4 w-4 accent-[#C49672]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-foreground">
                Actions
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ACTION_PERMISSION_LABELS.map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 rounded-control border border-border bg-background/40 px-2.5 py-2 text-xs text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={draftPerms.actions[key]}
                      onChange={() =>
                        setDraftPerms((prev) => ({
                          ...prev,
                          actions: { ...prev.actions, [key]: !prev.actions[key] },
                        }))
                      }
                      className="h-4 w-4 accent-[#C49672]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                {editingRole ? "Save permissions" : "Create role"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Role Members Modal (+ Add member) */}
      <Dialog
        open={membersRole !== null}
        onOpenChange={(open) => {
          if (!open) setMembersRole(null);
        }}
      >
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>{membersRole?.name} members</DialogTitle>
            <DialogDescription>
              Users currently holding this role. Assign existing users below.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {activeMembers.length === 0 ? (
              <p className="rounded-control border border-dashed border-border py-5 text-center text-xs text-muted-foreground">
                No users assigned to this role yet.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-control border border-border bg-background/40">
                {activeMembers.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-heading font-semibold text-foreground">
                        {u.full_name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">{u.email}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusPill
                        label={u.status}
                        tone={u.status === "Active" ? "ontrack" : u.status === "Invited" ? "attention" : "overdue"}
                        showDot={false}
                      />
                      {u.role === "Super Admin" && (
                        <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-label="Protected" />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {membersRole && addableUsers.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <label className="block text-xs font-medium text-foreground">
                  + Add member
                </label>
                <div className="flex items-center gap-2">
                  <SoftSelect
                    aria-label="Select user to assign"
                    value={selectedUserId}
                    onChange={(e) => setSelectedUserId(e.target.value)}
                    wrapperClassName="flex-1"
                    className="h-9 text-xs"
                  >
                    <option value="">Choose an existing user...</option>
                    {addableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </option>
                    ))}
                  </SoftSelect>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!selectedUserId}
                    onClick={() => {
                      if (!selectedUserId || !membersRole) return;
                      const res = assignUserToRole(selectedUserId, membersRole.name);
                      if (!res.ok) {
                        toastError(res.reason ?? "Could not assign user.");
                        return;
                      }
                      const target = users.find((u) => u.id === selectedUserId);
                      toastSuccess("Member added", `${target?.full_name ?? "User"} → ${membersRole.name}`);
                      setSelectedUserId("");
                    }}
                  >
                    <UserPlus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Add
                  </Button>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setMembersRole(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Role Confirm Dialog */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget ? `Delete role "${deleteTarget.name}"?` : "Delete role?"}
        description="This removes the role permanently from the prototype store."
        confirmLabel="Delete role"
        destructive
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
