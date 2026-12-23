"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, CalendarRange, CheckSquare, Plus } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { formatShortEventId } from "@/lib/event-code";
import { decorateEventForRole, sanitizeVendorForRole } from "@/mock/financials";
import {
  selectEffectiveRole,
  useWmmStore,
} from "@/mock/store";

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const role = useWmmStore(selectEffectiveRole);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const users = useWmmStore((s) => s.users);
  const rawEvents = useWmmStore((s) => s.events);
  const rawTasks = useWmmStore((s) => s.tasks);
  const rawVendors = useWmmStore((s) => s.vendors);
  const budgetLines = useWmmStore((s) => s.budgetLines);

  const activeUserId = currentUserId ?? users[0]?.id ?? "";

  const events = React.useMemo(() => {
    const scoped =
      role === "Approver"
        ? rawEvents.filter((e) => e.assigned_approver_ids.includes(activeUserId))
        : rawEvents;
    return scoped.map((e) => decorateEventForRole(e, budgetLines, role));
  }, [rawEvents, budgetLines, role, activeUserId]);

  const tasks = React.useMemo(() => {
    if (role !== "Approver") return rawTasks;
    const allowedIds = new Set(events.map((e) => e.id));
    return rawTasks.filter((t) => t.owner_id === activeUserId || allowedIds.has(t.event_id));
  }, [rawTasks, events, role, activeUserId]);

  const vendors = React.useMemo(
    () => rawVendors.map((v) => sanitizeVendorForRole(v, role)),
    [rawVendors, role]
  );

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const navigate = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search event code, client, event name, task, or vendor..." />
      <CommandList>
        <CommandEmpty>No matching events, tasks, or vendors found.</CommandEmpty>

        <CommandGroup heading="Events">
          {events.map((event) => (
            <CommandItem
              key={event.id}
              value={`${event.event_code} ${event.client_name} ${event.name}`}
              onSelect={() => navigate(`/events/detail?id=${event.id}`)}
            >
              <CalendarRange className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">
                  {event.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {formatShortEventId(event.event_code)} · {event.client_name} · {event.stage}
                </p>
              </div>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Tasks">
          {tasks.slice(0, 12).map((task) => (
            <CommandItem
              key={task.id}
              value={`${task.event_code} ${task.title} ${task.workstream}`}
              onSelect={() => navigate("/tasks")}
            >
              <CheckSquare className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">
                  {task.title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {formatShortEventId(task.event_code)} · {task.status} · Due {task.due_date}
                </p>
              </div>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Vendors">
          {vendors.map((vendor) => (
            <CommandItem
              key={vendor.id}
              value={`${vendor.name} ${vendor.vendor_type} ${vendor.city}`}
              onSelect={() => navigate(`/vendors/detail?id=${vendor.id}`)}
            >
              <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">
                  {vendor.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {vendor.vendor_type} · {vendor.city}
                </p>
              </div>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Quick actions">
          <CommandItem
            value="create new event"
            onSelect={() => navigate("/events/new")}
          >
            <Plus className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
            <span>New event</span>
          </CommandItem>
          <CommandItem
            value="schedule conflicts overlap"
            onSelect={() => navigate("/events/conflicts")}
          >
            <CalendarRange className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
            <span>View schedule conflicts</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
