"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Pencil, Plus, X } from "lucide-react";
import { formatShortEventId } from "@/lib/event-code";
import { formatShortDate } from "@/lib/event-filters";
import { canAccessAdmin } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { NoAccessState } from "@/components/shared/states";
import { StatusPill, getHealthTone } from "@/components/shared/status-pill";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toastError, toastSuccess } from "@/components/shared/toast-helpers";

export default function AdminEventTypesPage() {
  const role = useWmmStore(selectEffectiveRole);
  const eventTypes = useWmmStore((s) => s.eventTypes);
  const events = useWmmStore((s) => s.events);
  const addEventType = useWmmStore((s) => s.addEventType);
  const updateEventType = useWmmStore((s) => s.updateEventType);

  const [newName, setNewName] = React.useState("");
  const [editingName, setEditingName] = React.useState<string | null>(null);
  const [editDraft, setEditDraft] = React.useState("");
  const [viewingType, setViewingType] = React.useState<string | null>(null);

  if (!canAccessAdmin(role)) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Event Types" }]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin can manage event types."
        />
      </div>
    );
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addEventType(newName);
    if (!res.ok) {
      toastError(res.reason ?? "Could not add event type.");
      return;
    }
    toastSuccess("Event type added", res.value);
    setNewName("");
  };

  const commitEdit = (oldName: string) => {
    const res = updateEventType(oldName, editDraft);
    if (!res.ok) {
      toastError(res.reason ?? "Could not rename event type.");
      return;
    }
    toastSuccess("Event type updated", `${oldName} → ${editDraft.trim()}`);
    setEditingName(null);
    setEditDraft("");
  };

  const viewingEvents = viewingType
    ? events.filter((e) => e.event_type === viewingType)
    : [];

  return (
    <div className="space-y-5">
      <div>
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Event Types" }]}
        />
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Event types
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Store-managed list powering the Create Event form dropdown. Click any type to view its events.
        </p>
      </div>

      {/* Add new type */}
      <form onSubmit={handleAdd} className="surface-raised flex flex-wrap items-center gap-2 p-4">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New event type name..."
          className="surface-inset-sm h-9 min-w-[220px] flex-1 px-3 text-xs text-foreground"
        />
        <Button type="submit" size="sm">
          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Add type
        </Button>
      </form>

      {/* List + inline edit */}
      <div className="surface-raised divide-y divide-border overflow-hidden">
        {eventTypes.map((typeName) => {
          const count = events.filter((e) => e.event_type === typeName).length;
          const isEditing = editingName === typeName;
          return (
            <div
              key={typeName}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              {isEditing ? (
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitEdit(typeName);
                      } else if (e.key === "Escape") {
                        setEditingName(null);
                      }
                    }}
                    className="surface-inset-sm h-8 min-w-[180px] max-w-sm flex-1 px-2.5 text-xs text-foreground"
                  />
                  <Button type="button" size="sm" onClick={() => commitEdit(typeName)}>
                    <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Save
                  </Button>
                  <button
                    type="button"
                    aria-label="Cancel edit"
                    onClick={() => setEditingName(null)}
                    className="surface-raised-sm inline-flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setViewingType(typeName)}
                    className="text-left group"
                  >
                    <p className="font-heading text-sm font-semibold text-foreground group-hover:text-accent-text group-hover:underline">
                      {typeName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {count} {count === 1 ? "event" : "events"} using this type
                    </p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${typeName}`}
                    onClick={() => {
                      setEditingName(typeName);
                      setEditDraft(typeName);
                    }}
                    className="surface-raised-sm inline-flex h-8 items-center gap-1 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Events using this type popup */}
      <Dialog
        open={viewingType !== null}
        onOpenChange={(open) => {
          if (!open) setViewingType(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] max-w-[560px] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewingType}</DialogTitle>
            <DialogDescription>
              {viewingEvents.length} {viewingEvents.length === 1 ? "event" : "events"} using this event type.
            </DialogDescription>
          </DialogHeader>
          {viewingEvents.length === 0 ? (
            <p className="rounded-control border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              No events currently use this type.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-control border border-border bg-background/40 text-xs">
              {viewingEvents.map((ev) => (
                <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/events/detail?id=${ev.id}`}
                        onClick={() => setViewingType(null)}
                        className="font-heading font-semibold text-accent-text hover:underline"
                      >
                        {formatShortEventId(ev.event_code)}
                      </Link>
                      <span className="truncate font-medium text-foreground">{ev.name}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {ev.client_name} · {formatShortDate(ev.start_date)} – {formatShortDate(ev.end_date)}
                    </p>
                  </div>
                  <StatusPill label={ev.stage} tone={getHealthTone(ev.health)} showDot={false} />
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
