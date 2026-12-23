"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { formatShortEventId } from "@/lib/event-code";
import { formatShortDate } from "@/lib/event-filters";
import { canAccessAdmin } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { AddClientDialog } from "@/components/shared/client-form-dialog";
import { ClientDetailModal } from "@/components/shared/client-detail-modal";
import { EmptyState, NoAccessState } from "@/components/shared/states";
import { StatusPill, getHealthTone } from "@/components/shared/status-pill";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export default function AdminClientsPage() {
  const role = useWmmStore(selectEffectiveRole);
  const clients = useWmmStore((s) => s.clients);
  const events = useWmmStore((s) => s.events);
  const users = useWmmStore((s) => s.users);

  const [addOpen, setAddOpen] = React.useState(false);
  const [selectedClientName, setSelectedClientName] = React.useState<string | null>(null);
  const [eventsModalClient, setEventsModalClient] = React.useState<string | null>(null);

  if (!canAccessAdmin(role)) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Clients" }]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin can manage the client directory."
        />
      </div>
    );
  }

  const userMap = new Map(users.map((u) => [u.id, u.full_name]));
  const modalEvents = eventsModalClient
    ? events.filter((e) => e.client_name === eventsModalClient)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs
            items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Clients" }]}
          />
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Clients
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {clients.length} client records · click a client name for contact details, or the Events count for event details
          </p>
        </div>

        <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Add client
        </Button>
      </div>

      {clients.length === 0 ? (
        <EmptyState
          title="No clients yet"
          description="Add your first client record to link events and billing details."
          actionLabel="Add client"
          onAction={() => setAddOpen(true)}
        />
      ) : (
        <div className="surface-raised overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5">Client Name</th>
                  <th className="px-3.5 py-2.5">GST Number</th>
                  <th className="px-3.5 py-2.5">Primary Contact</th>
                  <th className="px-3.5 py-2.5">Email</th>
                  <th className="px-3.5 py-2.5">Phone</th>
                  <th className="px-3.5 py-2.5 text-right">Events</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {clients.map((c) => {
                  const eventCount = events.filter((e) => e.client_name === c.name).length;
                  return (
                    <tr key={c.id} className="hover:bg-background/40">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedClientName(c.name)}
                          className="font-heading text-sm font-semibold text-foreground hover:text-accent-text hover:underline"
                        >
                          {c.name}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-muted-foreground">
                        {c.gst_number || "—"}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-foreground">
                        {c.primary_contact_name || "—"}
                        {c.primary_contact_role ? ` (${c.primary_contact_role})` : ""}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">
                        {c.primary_contact_email || "—"}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">
                        {c.primary_contact_phone || "—"}
                      </td>
                      <td className="tabular-nums-inr whitespace-nowrap px-3.5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEventsModalClient(c.name)}
                          className="font-semibold text-accent-text hover:underline"
                        >
                          {eventCount}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AddClientDialog open={addOpen} onOpenChange={setAddOpen} />

      <ClientDetailModal
        clientName={selectedClientName}
        open={selectedClientName !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedClientName(null);
        }}
      />

      {/* Events for client popup */}
      <Dialog
        open={eventsModalClient !== null}
        onOpenChange={(open) => {
          if (!open) setEventsModalClient(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] max-w-[600px] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{eventsModalClient} — Events</DialogTitle>
            <DialogDescription>
              {modalEvents.length} {modalEvents.length === 1 ? "event" : "events"} linked to this client.
            </DialogDescription>
          </DialogHeader>
          {modalEvents.length === 0 ? (
            <p className="rounded-control border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              No events linked to this client yet.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-control border border-border bg-background/40 text-xs">
              {modalEvents.map((ev) => (
                <li key={ev.id} className="space-y-1 px-3.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Link
                        href={`/events/detail?id=${ev.id}`}
                        onClick={() => setEventsModalClient(null)}
                        className="font-heading font-semibold text-accent-text hover:underline"
                      >
                        {formatShortEventId(ev.event_code)}
                      </Link>
                      <span className="truncate font-heading text-sm font-semibold text-foreground">
                        {ev.name}
                      </span>
                    </div>
                    <StatusPill label={ev.stage} tone={getHealthTone(ev.health)} showDot={false} />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {ev.event_type} · {ev.format} · {formatShortDate(ev.start_date)} – {formatShortDate(ev.end_date)} · Owner: {userMap.get(ev.owner_id) ?? "—"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
