"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type { NotificationPreferences } from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { StatusPill, getRoleInfoId } from "@/components/shared/status-pill";
import { toastSuccess } from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

const PREF_TOGGLES: Array<{
  key: keyof NotificationPreferences;
  label: string;
  description: string;
}> = [
  {
    key: "in_app",
    label: "In-app notifications",
    description: "Show unread alerts in the header bell dropdown and /notifications.",
  },
  {
    key: "email",
    label: "Email notifications",
    description: "Receive simulated email alerts for important updates.",
  },
  {
    key: "task_assignment",
    label: "Task assignment",
    description: "Alert when a task is assigned or reassigned to you.",
  },
  {
    key: "due_in_48h",
    label: "Task due in 48h",
    description: "Remind ahead of deliverables approaching their deadline.",
  },
  {
    key: "mentions",
    label: "@mentions",
    description: "Notify when someone tags @you in task or event comments.",
  },
  {
    key: "budget_alerts",
    label: "Budget alerts",
    description: "Flag when actual cost exceeds the approved budget line.",
  },
  {
    key: "weekly_wip_digest",
    label: "Weekly WIP digest",
    description: "Monday summary of events in 30 days and tasks due in 7 days.",
  },
];

export default function ProfilePage() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  const role = useWmmStore(selectEffectiveRole);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const users = useWmmStore((s) => s.users);
  const prefs = useWmmStore((s) => s.notificationPrefs);
  const toggleNotificationPref = useWmmStore((s) => s.toggleNotificationPref);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const user = React.useMemo(
    () => users.find((u) => u.id === currentUserId) ?? users[0],
    [users, currentUserId]
  );

  return (
    <div className="space-y-5">
      <div>
        <Breadcrumbs items={[{ label: "Home", href: "/home" }, { label: "Profile" }]} />
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Profile &amp; preferences
          </h1>
          <StatusPill label={role} tone="accent" infoId={getRoleInfoId(role)} />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {user.full_name} · {user.email}
        </p>
      </div>

      {/* Theme preference: Light / Dark / System */}
      <section className="surface-raised p-5 md:p-6">
        <h2 className="font-heading text-base font-semibold text-foreground">
          Appearance
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Follows your device theme by default or pick Light / Dark.
        </p>

        <div
          role="group"
          aria-label="Theme preference"
          className="surface-inset-sm mt-4 grid max-w-md grid-cols-3 gap-1 p-1"
        >
          {(
            [
              { id: "light", label: "Light", icon: Sun },
              { id: "dark", label: "Dark", icon: Moon },
              { id: "system", label: "System", icon: Monitor },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = mounted && theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setTheme(opt.id);
                  toastSuccess("Theme updated", `Switched to ${opt.label}.`);
                }}
                className={cn(
                  "soft-press inline-flex h-10 items-center justify-center gap-1.5 rounded-sm text-xs font-semibold",
                  active
                    ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 7 Notification Toggles */}
      <section className="surface-raised p-5 md:p-6">
        <h2 className="font-heading text-base font-semibold text-foreground">
          Notification preferences
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Saved locally in the prototype store.
        </p>

        <ul className="mt-4 divide-y divide-border">
          {PREF_TOGGLES.map((item) => {
            const enabled = prefs[item.key];
            return (
              <li
                key={item.key}
                className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="font-heading text-sm font-semibold text-foreground">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={item.label}
                  onClick={() => {
                    toggleNotificationPref(item.key);
                    toastSuccess(
                      item.label,
                      enabled ? "Turned off." : "Turned on."
                    );
                  }}
                  className={cn(
                    "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors",
                    enabled
                      ? "border-accent bg-accent"
                      : "border-border bg-background"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-5 w-5 rounded-full bg-card shadow transition-transform",
                      enabled ? "translate-x-6" : "translate-x-0.5"
                    )}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
