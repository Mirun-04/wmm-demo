"use client";

import * as React from "react";
import Link from "next/link";
import { formatShortEventId } from "@/lib/event-code";
import { formatShortDate } from "@/lib/event-filters";
import {
  calculatePortfolioFinancials,
  formatINR,
  formatPct,
} from "@/mock/financials";
import { canViewFinancials } from "@/lib/rbac";
import {
  selectEffectiveRole,
  selectVisibleBudgetLines,
  useWmmStore,
} from "@/mock/store";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InfoTip } from "@/components/shared/info-tip";
import { StatusPill, getHealthTone } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { toastSuccess } from "@/components/shared/toast-helpers";

export interface ClientDetailModalProps {
  clientName: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Shared client summary modal opened by clicking any Client name across
 * Events list, Event detail Overview, Budget tracker, Tasks list, and Admin > Clients.
 * Phone and Email are inline-editable; everything else is read-only.
 * Financial totals are removed entirely for Approver role.
 */
export function ClientDetailModal({
  clientName,
  open,
  onOpenChange,
}: ClientDetailModalProps) {
  const role = useWmmStore(selectEffectiveRole);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const users = useWmmStore((s) => s.users);
  const events = useWmmStore((s) => s.events);
  const clients = useWmmStore((s) => s.clients);
  const budgetLines = useWmmStore(selectVisibleBudgetLines);
  const updateClientContact = useWmmStore((s) => s.updateClientContact);

  const showFinancials = canViewFinancials(role);
  const activeUserId = currentUserId ?? users[0]?.id ?? "";

  const clientRecord = React.useMemo(
    () =>
      clientName
        ? clients.find((c) => c.name.toLowerCase() === clientName.toLowerCase()) ?? null
        : null,
    [clients, clientName]
  );

  const [phoneDraft, setPhoneDraft] = React.useState("");
  const [emailDraft, setEmailDraft] = React.useState("");

  React.useEffect(() => {
    setPhoneDraft(clientRecord?.primary_contact_phone ?? "");
    setEmailDraft(clientRecord?.primary_contact_email ?? "");
  }, [clientRecord]);

  const contactDirty =
    clientRecord !== null &&
    (phoneDraft !== clientRecord.primary_contact_phone ||
      emailDraft !== clientRecord.primary_contact_email);

  const clientEvents = React.useMemo(() => {
    if (!clientName) return [];
    const scoped =
      role === "Approver"
        ? events.filter((e) => e.assigned_approver_ids.includes(activeUserId))
        : events;
    return scoped
      .filter((e) => e.client_name === clientName)
      .sort((a, b) => a.start_date.localeCompare(b.start_date));
  }, [clientName, events, role, activeUserId]);

  const totals = React.useMemo(() => {
    if (!showFinancials) return null;
    return calculatePortfolioFinancials(
      clientEvents.map((e) => e.id),
      budgetLines
    );
  }, [showFinancials, clientEvents, budgetLines]);

  return (
    <Dialog open={open && Boolean(clientName)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-[660px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{clientName ?? "Client"}</DialogTitle>
          <DialogDescription>
            {clientEvents.length}{" "}
            {clientEvents.length === 1 ? "event" : "events"} linked to this client
          </DialogDescription>
        </DialogHeader>

        {clientRecord && (
          <div className="space-y-3 rounded-control border border-border bg-background/50 p-4 text-xs">
            <dl className="grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-[11px] text-muted-foreground">Primary Contact</dt>
                <dd className="font-medium text-foreground">
                  {clientRecord.primary_contact_name || "—"}
                  {clientRecord.primary_contact_role
                    ? ` (${clientRecord.primary_contact_role})`
                    : ""}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">GST Number</dt>
                <dd className="font-mono text-foreground">
                  {clientRecord.gst_number || "—"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px] text-muted-foreground">Billing Address</dt>
                <dd className="text-foreground">{clientRecord.billing_address || "—"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px] text-muted-foreground">Shipping Address</dt>
                <dd className="text-foreground">{clientRecord.shipping_address || "—"}</dd>
              </div>
            </dl>

            <div className="grid gap-2 border-t border-border pt-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-foreground">
                  Email (editable)
                </label>
                <input
                  type="email"
                  value={emailDraft}
                  onChange={(e) => setEmailDraft(e.target.value)}
                  className="surface-inset-sm h-8 w-full px-2.5 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-foreground">
                  Phone (editable)
                </label>
                <input
                  type="text"
                  value={phoneDraft}
                  onChange={(e) => setPhoneDraft(e.target.value)}
                  className="surface-inset-sm h-8 w-full px-2.5 text-xs text-foreground"
                />
              </div>
              {contactDirty && (
                <div className="flex justify-end sm:col-span-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      updateClientContact(clientRecord.id, {
                        primary_contact_email: emailDraft.trim(),
                        primary_contact_phone: phoneDraft.trim(),
                      });
                      toastSuccess("Contact updated", clientRecord.name);
                    }}
                  >
                    Save contact
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {showFinancials && totals && (
          <div className="grid grid-cols-2 gap-3 rounded-control border border-border bg-background/60 p-4 sm:grid-cols-4">
            <div>
              <p className="text-[11px] text-muted-foreground">Revenue</p>
              <p className="tabular-nums-inr mt-0.5 text-sm font-semibold text-foreground">
                {formatINR(totals.revenue_inr)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Approved Budget</p>
              <p className="tabular-nums-inr mt-0.5 text-sm font-semibold text-foreground">
                {formatINR(totals.budget_inr)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>Gross Profit</span>
                <InfoTip id="gross-profit" />
              </p>
              <p className="tabular-nums-inr mt-0.5 text-sm font-bold text-foreground">
                {formatINR(totals.gross_profit_inr)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>Margin %</span>
                <InfoTip id="margin-pct" />
              </p>
              <p className="tabular-nums-inr mt-0.5 text-sm font-semibold text-foreground">
                {formatPct(totals.margin_pct)}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Events
          </h3>
          {clientEvents.length === 0 ? (
            <p className="rounded-control border border-border px-4 py-6 text-center text-xs text-muted-foreground">
              No events found for this client.
            </p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-control border border-border">
              {clientEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-background/50"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/events/detail?id=${ev.id}`}
                      onClick={() => onOpenChange(false)}
                      className="font-heading font-semibold text-accent-text hover:underline"
                    >
                      {formatShortEventId(ev.event_code)}
                    </Link>
                    <p className="truncate font-medium text-foreground">{ev.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatShortDate(ev.start_date)} – {formatShortDate(ev.end_date)}
                    </p>
                  </div>
                  <StatusPill
                    label={ev.stage}
                    tone={getHealthTone(ev.health)}
                    showDot={false}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
