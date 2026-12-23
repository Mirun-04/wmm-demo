"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { getDemoPasswordForRole } from "@/lib/demo-passwords";
import type { RoleName } from "@/types";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import { DEMO_JUMP_PAGES } from "@/components/layout/mega-nav-config";
import { InfoTip } from "@/components/shared/info-tip";
import { getRoleInfoId } from "@/components/shared/status-pill";
import { toastSuccess } from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

interface PendingSwitchTarget {
  role: RoleName;
  userId: string | null;
  label: string;
}

export function DemoBar() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [expandedRole, setExpandedRole] = React.useState<string | null>(null);
  const [pendingTarget, setPendingTarget] = React.useState<PendingSwitchTarget | null>(null);
  const [passwordInput, setPasswordInput] = React.useState("");
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  // Raw Zustand slice selectors (never return new arrays/objects)
  const isAuthenticated = useWmmStore((s) => s.isAuthenticated);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const originalAdminUserId = useWmmStore((s) => s.originalAdminUserId);
  const effectiveRole = useWmmStore(selectEffectiveRole);
  const users = useWmmStore((s) => s.users);
  const roles = useWmmStore((s) => s.roles);
  const switchDemoUser = useWmmStore((s) => s.switchDemoUser);
  const returnToSuperAdmin = useWmmStore((s) => s.returnToSuperAdmin);

  const signedInRealUser = React.useMemo(
    () => users.find((u) => u.id === currentUserId) ?? null,
    [users, currentUserId]
  );

  const canUseSwitcher =
    isAuthenticated &&
    (originalAdminUserId !== null || signedInRealUser?.role === "Super Admin");

  const isSwitched = originalAdminUserId !== null || effectiveRole !== "Super Admin";

  // Close when the page changes
  React.useEffect(() => {
    setOpen(false);
    setExpandedRole(null);
    setPendingTarget(null);
    setPasswordInput("");
    setPasswordError(null);
  }, [pathname]);

  // Close on outside click or Escape
  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pendingTarget) {
          setPendingTarget(null);
          setPasswordInput("");
          setPasswordError(null);
        } else {
          setOpen(false);
        }
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, pendingTarget]);

  const handleConfirmPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTarget) return;
    const expected = getDemoPasswordForRole(pendingTarget.role);
    if (passwordInput !== expected) {
      setPasswordError("Incorrect demo password for this role.");
      return;
    }
    const res = switchDemoUser(pendingTarget.userId, pendingTarget.role);
    if (!res.ok) {
      setPasswordError(res.reason ?? "Could not switch role.");
      return;
    }
    toastSuccess("Role switched", `Viewing as ${pendingTarget.label} (${pendingTarget.role}).`);
    setPendingTarget(null);
    setPasswordInput("");
    setPasswordError(null);
  };

  return (
    <>
      <div
        ref={containerRef}
        className="fixed bottom-20 left-3 z-40 md:bottom-4 md:left-4"
      >
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label="Open Demo controls"
            aria-expanded={open}
            className="surface-raised-sm soft-press inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-foreground"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
            <span>Demo</span>
          </button>
        ) : (
          <div className="surface-raised max-h-[80dvh] w-[320px] max-w-[calc(100vw-24px)] overflow-y-auto p-3.5">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <div>
                <p className="font-heading text-sm font-semibold text-foreground">
                  Demo Controls
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Prototype only · localStorage store
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Demo controls"
                onClick={() => setOpen(false)}
                className="surface-raised-sm soft-press flex h-7 w-7 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Role switcher (Super Admin only; includes custom roles) */}
            {canUseSwitcher ? (
              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <span>Role switcher</span>
                    <InfoTip id={getRoleInfoId(effectiveRole)} />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      returnToSuperAdmin();
                      setPendingTarget(null);
                      setPasswordInput("");
                      setPasswordError(null);
                      toastSuccess("Returned to Super Admin");
                    }}
                    className={cn(
                      "soft-press inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] font-semibold",
                      isSwitched
                        ? "border border-accent bg-accent text-accent-foreground"
                        : "text-accent-text hover:underline"
                    )}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Return to Super Admin</span>
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  {roles.map((roleRec) => {
                    const activeRole = effectiveRole === roleRec.name;
                    const isExpanded = expandedRole === roleRec.name;
                    const members = users.filter(
                      (u) => u.role === roleRec.name && u.status !== "Deactivated"
                    );
                    return (
                      <div
                        key={roleRec.id}
                        className="overflow-hidden rounded-control border border-border bg-background/40"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedRole((prev) =>
                              prev === roleRec.name ? null : roleRec.name
                            );
                            setPendingTarget(null);
                            setPasswordInput("");
                            setPasswordError(null);
                          }}
                          className={cn(
                            "soft-press flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs font-medium",
                            activeRole ? "text-accent-text" : "text-foreground hover:bg-background/60"
                          )}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            {isExpanded ? (
                              <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">{roleRec.name}</span>
                          </span>
                          <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
                            {members.length}
                          </span>
                        </button>

                        {isExpanded && (
                          <div className="space-y-1 border-t border-border bg-card/60 p-1.5">
                            {members.length === 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingTarget({
                                    role: roleRec.name,
                                    userId: null,
                                    label: `${roleRec.name} preview`,
                                  });
                                  setPasswordInput("");
                                  setPasswordError(null);
                                }}
                                className="flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-left text-[11px] font-medium text-muted-foreground hover:bg-background hover:text-foreground"
                              >
                                <span>Preview role (no members yet)</span>
                              </button>
                            ) : (
                              members.map((member) => {
                                const isCurrent =
                                  member.id === currentUserId &&
                                  effectiveRole === member.role;
                                return (
                                  <button
                                    key={member.id}
                                    type="button"
                                    onClick={() => {
                                      if (isCurrent) return;
                                      setPendingTarget({
                                        role: roleRec.name,
                                        userId: member.id,
                                        label: member.full_name,
                                      });
                                      setPasswordInput("");
                                      setPasswordError(null);
                                    }}
                                    className={cn(
                                      "flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-left text-[11px]",
                                      isCurrent
                                        ? "bg-background font-semibold text-accent-text"
                                        : "text-foreground hover:bg-background"
                                    )}
                                  >
                                    <span className="truncate">{member.full_name}</span>
                                    <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
                                      {isCurrent ? "Current" : member.status}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {pendingTarget && (
                  <form
                    onSubmit={handleConfirmPassword}
                    className="mt-2 space-y-2 rounded-control border border-border bg-background/70 p-2.5"
                  >
                    <label
                      htmlFor="demo-role-password"
                      className="flex items-center gap-1 text-[11px] font-medium text-foreground"
                    >
                      <Lock className="h-3 w-3 shrink-0 text-accent-text" aria-hidden="true" />
                      <span className="truncate">
                        Password for {pendingTarget.label} ({pendingTarget.role})
                      </span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="demo-role-password"
                        type="password"
                        autoFocus
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          setPasswordError(null);
                        }}
                        placeholder="Role demo password"
                        className="surface-inset-sm h-8 min-w-0 flex-1 px-2.5 text-xs text-foreground"
                      />
                      <button
                        type="submit"
                        className="soft-press h-8 shrink-0 rounded-control border border-accent bg-accent px-2.5 text-xs font-semibold text-accent-foreground"
                      >
                        Switch
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingTarget(null);
                          setPasswordInput("");
                          setPasswordError(null);
                        }}
                        className="surface-raised-sm soft-press h-8 shrink-0 px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        Cancel
                      </button>
                    </div>
                    {passwordError && (
                      <p role="alert" className="text-[11px] font-medium text-status-overdue-text">
                        {passwordError}
                      </p>
                    )}
                  </form>
                )}
              </div>
            ) : (
              <p className="mt-3 rounded-control border border-border bg-background/50 px-2.5 py-2 text-[11px] text-muted-foreground">
                Role switcher is available only to a signed-in Super Admin.
              </p>
            )}

            {/* Jump to page */}
            <div className="mt-3 border-t border-border pt-3">
              <label
                htmlFor="demo-jump-select"
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Jump to page
              </label>
              <div className="relative">
                <select
                  id="demo-jump-select"
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    router.push(e.target.value);
                    setOpen(false);
                    e.target.value = "";
                  }}
                  className="surface-inset-sm h-9 w-full appearance-none px-3 pr-8 text-xs text-foreground"
                >
                  <option value="" disabled>
                    Choose a screen...
                  </option>
                  {["Auth", "Core", "Admin"].map((group) => (
                    <optgroup key={group} label={group}>
                      {DEMO_JUMP_PAGES.filter((p) => p.group === group).map((p) => (
                        <option key={p.href} value={p.href}>
                          {p.label} ({p.href})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Profile link */}
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
              <Link
                href="/profile"
                onClick={() => setOpen(false)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Profile
              </Link>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
