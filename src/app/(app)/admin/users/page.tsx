"use client";

import * as React from "react";
import Link from "next/link";
import { Lock, Plus, ShieldCheck, UserMinus, UserPlus } from "lucide-react";
import { canAccessAdmin } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type { RoleName, UserProfile } from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { AddPersonDialog } from "@/components/shared/add-person-dialog";
import { InfoTip } from "@/components/shared/info-tip";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  NoAccessState,
  SkeletonTable,
  useInitialSkeleton,
} from "@/components/shared/states";
import { StatusPill, getRoleInfoId } from "@/components/shared/status-pill";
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

function formatLastLogin(iso: string | null): string {
  if (!iso) return "Never";
  return `${iso.slice(0, 16).replace("T", " ")} UTC`;
}

export default function AdminUsersPage() {
  const loading = useInitialSkeleton(400);

  const role = useWmmStore(selectEffectiveRole);
  const roles = useWmmStore((s) => s.roles);
  const users = useWmmStore((s) => s.users);
  const inviteUser = useWmmStore((s) => s.inviteUser);
  const changeUserRole = useWmmStore((s) => s.changeUserRole);
  const deactivateUser = useWmmStore((s) => s.deactivateUser);

  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [addPersonOpen, setAddPersonOpen] = React.useState(false);
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<RoleName>("Event Owner / CS Lead");
  const [deactivateTarget, setDeactivateTarget] = React.useState<UserProfile | null>(null);

  if (!canAccessAdmin(role)) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Users" }]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin can manage workspace users and roles."
        />
      </div>
    );
  }

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!fullName.trim() || !cleanEmail.includes("@")) {
      toastError("Enter a valid name and work email.");
      return;
    }
    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      toastError("User already exists", { description: cleanEmail });
      return;
    }
    const created = inviteUser(fullName, cleanEmail, inviteRole);
    if (!created) {
      toastError("You do not have permission to invite users.");
      return;
    }
    toastSuccess("User invited", `${cleanEmail} added as Invited (${inviteRole}).`);
    setFullName("");
    setEmail("");
    setInviteRole("Event Owner / CS Lead");
    setInviteOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs
            items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Users" }]}
          />
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Users &amp; roles
            </h1>
            <InfoTip id="role-super-admin" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {users.length} accounts across {roles.length} workspace roles. Invite-only — no public sign-up.
          </p>
        </div>

        {canAccessAdmin(role) && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/roles"
              className="surface-raised-sm inline-flex h-9 items-center gap-1.5 px-3 text-xs font-medium text-foreground hover:bg-background/60"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
              <span>Manage roles</span>
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAddPersonOpen(true)}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Add person
            </Button>
            <Button type="button" size="sm" onClick={() => setInviteOpen(true)}>
              <UserPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Invite user
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : (
        <>
          <div className="surface-raised hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2.5">User</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Role</th>
                    <th className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-0.5">
                        <span>Last Login</span>
                        <InfoTip id="audit-time" />
                      </span>
                    </th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.map((u) => {
                    const isProtected = u.role === "Super Admin";
                    return (
                      <tr key={u.id} className="hover:bg-background/40">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent bg-accent font-heading text-xs font-bold text-accent-foreground">
                              {u.initials}
                            </span>
                            <div className="min-w-0">
                              <p className="font-heading text-sm font-semibold text-foreground">
                                {u.full_name}
                              </p>
                              <p className="text-[11px] text-muted-foreground">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusPill
                            label={u.status}
                            tone={
                              u.status === "Active"
                                ? "ontrack"
                                : u.status === "Invited"
                                ? "attention"
                                : "overdue"
                            }
                          />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {isProtected ? (
                            <div className="inline-flex items-center gap-1.5">
                              <StatusPill
                                label={u.role}
                                tone="accent"
                                infoId={getRoleInfoId(u.role)}
                              />
                              <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-label="Protected" />
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <SoftSelect
                                aria-label={`Role for ${u.full_name}`}
                                value={u.role}
                                onChange={(e) => {
                                  const nextRole = e.target.value as RoleName;
                                  changeUserRole(u.id, nextRole);
                                  toastSuccess("Role updated", `${u.full_name} → ${nextRole}`);
                                }}
                                wrapperClassName="min-w-[190px]"
                                className="h-8 text-xs"
                              >
                                {roles.map((r) => (
                                  <option key={r.id} value={r.name}>
                                    {r.name}
                                  </option>
                                ))}
                              </SoftSelect>
                              <InfoTip id={getRoleInfoId(u.role)} />
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {formatLastLogin(u.last_login_utc)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {isProtected ? (
                            <span className="text-[11px] text-muted-foreground">Protected</span>
                          ) : u.status !== "Deactivated" ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setDeactivateTarget(u)}
                            >
                              <UserMinus className="mr-1.5 h-3.5 w-3.5 text-status-overdue-text" aria-hidden="true" />
                              Deactivate
                            </Button>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">Deactivated</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards (<768px) */}
          <div className="space-y-3 md:hidden">
            {users.map((u) => {
              const isProtected = u.role === "Super Admin";
              return (
                <div key={u.id} className="surface-raised space-y-2.5 p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-sm font-semibold text-foreground">
                      {u.full_name}
                    </span>
                    <StatusPill
                      label={u.status}
                      tone={
                        u.status === "Active"
                          ? "ontrack"
                          : u.status === "Invited"
                          ? "attention"
                          : "overdue"
                      }
                    />
                  </div>
                  <p className="text-muted-foreground">{u.email}</p>
                  <div className="flex items-center justify-between border-t border-border pt-2">
                    <StatusPill label={u.role} tone="accent" showDot={false} />
                    {!isProtected && u.status !== "Deactivated" && (
                      <button
                        type="button"
                        onClick={() => setDeactivateTarget(u)}
                        className="font-medium text-status-overdue-text"
                      >
                        Deactivate
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Last login: {formatLastLogin(u.last_login_utc)}
                  </p>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Invite User Modal */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Invite user</DialogTitle>
            <DialogDescription>
              Adds an Invited row and records an audit log entry.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleInvite} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Full name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Nisha Kapoor"
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Work email *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@wmm.example"
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Role
              </label>
              <SoftSelect
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as RoleName)}
                className="h-9 text-xs"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </SoftSelect>
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Send invite</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate Confirm Dialog */}
      <ConfirmDialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
        title={deactivateTarget ? `Deactivate ${deactivateTarget.full_name}?` : "Deactivate user?"}
        description="They will no longer be able to sign in until restored by a Super Admin."
        confirmLabel="Deactivate"
        destructive
        onConfirm={() => {
          if (!deactivateTarget) return;
          deactivateUser(deactivateTarget.id);
          toastSuccess("User deactivated", deactivateTarget.email);
          setDeactivateTarget(null);
        }}
      />

      <AddPersonDialog open={addPersonOpen} onOpenChange={setAddPersonOpen} />
    </div>
  );
}
