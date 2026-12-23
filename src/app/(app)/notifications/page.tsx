"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  AtSign,
  Bell,
  CheckCheck,
  Clock,
  Wallet,
} from "lucide-react";
import { useWmmStore } from "@/mock/store";
import type { NotificationType } from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { toastSuccess } from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

type NotificationTab = "all" | "unread" | "mentions";

function getNotificationIcon(type: NotificationType) {
  switch (type) {
    case "mention":
      return <AtSign className="h-4 w-4 text-accent-text" aria-hidden="true" />;
    case "budget":
      return <Wallet className="h-4 w-4 text-status-overdue-text" aria-hidden="true" />;
    case "due-soon":
      return <Clock className="h-4 w-4 text-status-attention-text" aria-hidden="true" />;
    case "workflow":
      return <AlertTriangle className="h-4 w-4 text-status-attention-text" aria-hidden="true" />;
    default:
      return <Bell className="h-4 w-4 text-muted-foreground" aria-hidden="true" />;
  }
}

export default function NotificationsPage() {
  const router = useRouter();
  const notifications = useWmmStore((s) => s.notifications);
  const markNotificationRead = useWmmStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useWmmStore((s) => s.markAllNotificationsRead);

  const [tab, setTab] = React.useState<NotificationTab>("all");

  const unreadCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filtered = React.useMemo(() => {
    if (tab === "unread") return notifications.filter((n) => !n.read);
    if (tab === "mentions") {
      return notifications.filter((n) => n.is_mention || n.type === "mention");
    }
    return notifications;
  }, [notifications, tab]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs items={[{ label: "Home", href: "/home" }, { label: "Notifications" }]} />
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {unreadCount} unread · updated live from task assignments, @mentions, budget overruns, and deadlines
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={unreadCount === 0}
          onClick={() => {
            markAllNotificationsRead();
            toastSuccess("All caught up", "All notifications marked read.");
          }}
        >
          <CheckCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Mark all read
        </Button>
      </div>

      {/* Tabs: All, Unread, Mentions */}
      <div
        role="tablist"
        aria-label="Notification filters"
        className="surface-inset-sm inline-flex gap-1 p-1"
      >
        {(
          [
            { id: "all", label: `All (${notifications.length})` },
            { id: "unread", label: `Unread (${unreadCount})` },
            {
              id: "mentions",
              label: `Mentions (${notifications.filter((n) => n.is_mention || n.type === "mention").length})`,
            },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={cn(
                "soft-press h-8 rounded-sm px-3 text-xs font-semibold",
                active
                  ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No notifications"
          description={
            tab === "unread"
              ? "You have read every notification."
              : tab === "mentions"
              ? "No @mentions yet."
              : "Notifications from in-app actions will show up here."
          }
        />
      ) : (
        <div className="surface-raised divide-y divide-border overflow-hidden">
          {filtered.map((n) => (
            <div
              key={n.id}
              className={cn(
                "flex items-start justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-background/50",
                !n.read && "bg-background/30"
              )}
            >
              <button
                type="button"
                onClick={() => {
                  markNotificationRead(n.id);
                  router.push(n.href);
                }}
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                <span className="surface-inset-sm mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center">
                  {getNotificationIcon(n.type)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-heading text-sm font-semibold text-foreground">
                      {n.title}
                    </p>
                    {!n.read && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full bg-accent"
                        aria-label="Unread"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{n.body}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {n.created_at_utc.slice(0, 16).replace("T", " ")} UTC
                  </p>
                </div>
              </button>

              {!n.read && (
                <button
                  type="button"
                  onClick={() => markNotificationRead(n.id)}
                  className="shrink-0 text-xs font-medium text-accent-text hover:underline"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
