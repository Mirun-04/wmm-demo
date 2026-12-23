"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Download, Eye, FileText, Link2, Pencil, Save, Trash2 } from "lucide-react";
import {
  CONTRACT_NDA_STATUSES,
  EVENT_FORMATS,
  PAYMENT_STATUSES,
  VENDOR_PO_STATUSES,
} from "@/lib/constants";
import { downloadEvidenceFromDb } from "@/lib/evidence-db";
import { formatShortEventId } from "@/lib/event-code";
import { formatShortDate } from "@/lib/event-filters";
import { formatINR, sanitizeVendorForRole } from "@/mock/financials";
import { canViewFinancials } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type {
  ContractNdaStatus,
  EventFormat,
  PaymentStatus,
  VendorPoStatus,
} from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { InfoTip } from "@/components/shared/info-tip";
import { EmptyState } from "@/components/shared/states";
import { StatusPill, getHealthTone } from "@/components/shared/status-pill";
import { EvidenceViewerDialog } from "@/components/shared/evidence-viewer-dialog";
import { SoftSelect } from "@/components/shared/soft-select";
import { Button } from "@/components/ui/button";
import { toastError, toastSuccess } from "@/components/shared/toast-helpers";

function VendorDetailContent() {
  const searchParams = useSearchParams();
  const vendorId = searchParams.get("id") ?? "";
  const router = useRouter();

  const role = useWmmStore(selectEffectiveRole);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const users = useWmmStore((s) => s.users);
  const rawVendors = useWmmStore((s) => s.vendors);
  const vendorTypes = useWmmStore((s) => s.vendorTypes);
  const addVendorType = useWmmStore((s) => s.addVendorType);
  const events = useWmmStore((s) => s.events);
  const updateVendor = useWmmStore((s) => s.updateVendor);
  const linkVendorToEvent = useWmmStore((s) => s.linkVendorToEvent);
  const unlinkVendorFromEvent = useWmmStore((s) => s.unlinkVendorFromEvent);

  const showFinancials = canViewFinancials(role);
  const editable =
    role === "Super Admin" || role === "Event Owner / CS Lead" || role === "Ops / Producer";

  const rawVendor = rawVendors.find((v) => v.id === vendorId);
  const vendor = React.useMemo(
    () => (rawVendor ? sanitizeVendorForRole(rawVendor, role) : null),
    [rawVendor, role]
  );

  const [vendorType, setVendorType] = React.useState<string>(vendor?.vendor_type ?? "AV / Sound");
  const [addingType, setAddingType] = React.useState(false);
  const [newTypeName, setNewTypeName] = React.useState("");
  const [city, setCity] = React.useState(vendor?.city ?? "");
  const [formats, setFormats] = React.useState<EventFormat[]>(vendor?.formats_supported ?? []);
  const [contactName, setContactName] = React.useState(vendor?.contact_name ?? "");
  const [contactEmail, setContactEmail] = React.useState(vendor?.contact_email ?? "");
  const [contactPhone, setContactPhone] = React.useState(vendor?.contact_phone ?? "");
  const [quoteInr, setQuoteInr] = React.useState(String(vendor?.quote_inr ?? 0));
  const [finalInr, setFinalInr] = React.useState(String(vendor?.negotiated_final_inr ?? 0));
  const [poStatus, setPoStatus] = React.useState<VendorPoStatus>(vendor?.po_status ?? "Not Raised");
  const [ndaStatus, setNdaStatus] = React.useState<ContractNdaStatus>(
    vendor?.contract_nda_status ?? "Pending"
  );
  const [paymentStatus, setPaymentStatus] = React.useState<PaymentStatus>(
    vendor?.payment_status ?? "Not Started"
  );
  const [backup, setBackup] = React.useState(vendor?.backup_contingency ?? "");
  const [notes, setNotes] = React.useState(vendor?.performance_notes ?? "");
  const [eventToLink, setEventToLink] = React.useState("");
  const [editing, setEditing] = React.useState(false);
  const [ndaPreviewOpen, setNdaPreviewOpen] = React.useState(false);
  const isSuperAdmin = role === "Super Admin";
  const canDownloadNda =
    vendor?.po_status === "Issued" ||
    vendor?.po_status === "Closed" ||
    vendor?.contract_nda_status === "Signed" ||
    vendor?.contract_nda_status === "Under Review";

  React.useEffect(() => {
    if (!vendor) return;
    setVendorType(vendor.vendor_type);
    setCity(vendor.city);
    setFormats(vendor.formats_supported);
    setContactName(vendor.contact_name);
    setContactEmail(vendor.contact_email);
    setContactPhone(vendor.contact_phone);
    setQuoteInr(String(vendor.quote_inr ?? 0));
    setFinalInr(String(vendor.negotiated_final_inr ?? 0));
    setPoStatus(vendor.po_status);
    setNdaStatus(vendor.contract_nda_status);
    setPaymentStatus(vendor.payment_status);
    setBackup(vendor.backup_contingency);
    setNotes(vendor.performance_notes);
  }, [vendor]);

  if (!vendor) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: "Vendors", href: "/vendors" },
            { label: "Not found" },
          ]}
        />
        <EmptyState
          title="Vendor not found"
          description="This vendor record does not exist."
          actionLabel="Back to Vendors"
          onAction={() => router.push("/vendors")}
        />
      </div>
    );
  }

  const activeUserId = currentUserId ?? users[0]?.id ?? "";
  const visibleEvents =
    role === "Approver"
      ? events.filter((e) => e.assigned_approver_ids.includes(activeUserId))
      : events;
  const linkedEvents = visibleEvents.filter((e) => vendor.linked_event_ids.includes(e.id));
  const unlinkableEvents = visibleEvents.filter((e) => !vendor.linked_event_ids.includes(e.id));
  const isNdaAlert = ndaStatus === "Pending" || ndaStatus === "Expired";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateVendor(vendor.id, {
      vendor_type: vendorType,
      city: city.trim(),
      formats_supported: formats.length ? formats : ["In-person"],
      contact_name: contactName.trim(),
      contact_email: contactEmail.trim(),
      contact_phone: contactPhone.trim(),
      po_status: poStatus,
      contract_nda_status: ndaStatus,
      payment_status: paymentStatus,
      backup_contingency: backup.trim(),
      performance_notes: notes.trim(),
      ...(showFinancials
        ? {
            quote_inr: Math.max(0, Number(quoteInr) || 0),
            negotiated_final_inr: Math.max(0, Number(finalInr) || 0),
          }
        : {}),
    });
    toastSuccess("Vendor saved", vendor.name);
    setEditing(false);
  };

  const fieldCls =
    "surface-inset-sm h-10 w-full px-3 text-sm text-foreground disabled:opacity-65";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Breadcrumbs
            items={[
              { label: "Home", href: "/home" },
              { label: "Vendors", href: "/vendors" },
              { label: vendor.name },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              {vendor.name}
            </h1>
            <StatusPill
              label={ndaStatus}
              tone={isNdaAlert ? "overdue" : ndaStatus === "Signed" ? "ontrack" : "attention"}
              infoId="contract-nda-status"
            />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {vendor.vendor_type} · {vendor.city}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {showFinancials && (
            <div className="surface-raised px-5 py-3 text-right">
              <p className="text-[11px] text-muted-foreground">Negotiated Final Price</p>
              <p className="tabular-nums-inr text-2xl font-bold text-foreground">
                {formatINR(vendor.negotiated_final_inr)}
              </p>
            </div>
          )}
          {editable && !editing && (
            <Button type="button" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          )}
        </div>
      </div>

      {isNdaAlert && (
        <div className="rounded-control border border-status-overdue bg-background px-4 py-3 text-xs text-status-overdue-text">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>
              {ndaStatus === "Expired"
                ? "Contract / NDA has expired — renew before releasing further advances."
                : "Contract / NDA is missing / pending signature."}
            </span>
          </span>
        </div>
      )}

      {!editing ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="surface-raised space-y-3 p-5 md:p-6">
            <h2 className="font-heading text-base font-semibold text-foreground">
              Vendor profile
            </h2>
            <dl className="divide-y divide-border text-xs">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Type</dt>
                <dd className="font-medium text-foreground">{vendor.vendor_type}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">City</dt>
                <dd className="text-foreground">{vendor.city}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Formats supported</dt>
                <dd className="text-right text-foreground">
                  {vendor.formats_supported.join(", ")}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Contact</dt>
                <dd className="font-medium text-foreground">{vendor.contact_name || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="text-foreground">{vendor.contact_email || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Phone</dt>
                <dd className="text-foreground">{vendor.contact_phone || "—"}</dd>
              </div>
            </dl>
          </section>

          <section className="surface-raised space-y-3 p-5 md:p-6">
            <h2 className="font-heading text-base font-semibold text-foreground">
              Readiness &amp; notes
            </h2>
            <div className="flex flex-wrap gap-2">
              <StatusPill
                label={`PO: ${vendor.po_status}`}
                tone="neutral"
                showDot={false}
              />
              <StatusPill
                label={`NDA: ${vendor.contract_nda_status}`}
                tone={
                  isNdaAlert
                    ? "overdue"
                    : vendor.contract_nda_status === "Signed"
                    ? "ontrack"
                    : "attention"
                }
                showDot={false}
              />
              <StatusPill
                label={`Payment: ${vendor.payment_status}`}
                tone="neutral"
                showDot={false}
              />
            </div>

            {isSuperAdmin && (
              <div className="grid gap-3 rounded-control border border-border bg-background/40 p-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-foreground">
                    PO Status (Super Admin)
                  </label>
                  <SoftSelect
                    aria-label="Update PO Status"
                    value={vendor.po_status}
                    onChange={(e) => {
                      const next = e.target.value as VendorPoStatus;
                      setPoStatus(next);
                      updateVendor(vendor.id, { po_status: next });
                      toastSuccess("PO status updated", next);
                    }}
                    className="h-8 text-xs"
                  >
                    {VENDOR_PO_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </SoftSelect>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-foreground">
                    Contract / NDA Status (Super Admin)
                  </label>
                  <SoftSelect
                    aria-label="Update Contract / NDA Status"
                    value={vendor.contract_nda_status}
                    onChange={(e) => {
                      const next = e.target.value as ContractNdaStatus;
                      setNdaStatus(next);
                      updateVendor(vendor.id, { contract_nda_status: next });
                      toastSuccess("Contract / NDA status updated", next);
                    }}
                    className="h-8 text-xs"
                  >
                    {CONTRACT_NDA_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </SoftSelect>
                </div>
              </div>
            )}

            {/* Contract / NDA attachment block */}
            <div className="rounded-control border border-border bg-background/40 p-3 text-xs">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Contract / NDA Attachment
              </p>
              {vendor.contract_nda_file_name ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex min-w-0 items-center gap-1.5 text-foreground">
                      <FileText className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                      <span className="truncate font-medium">{vendor.contract_nda_file_name}</span>
                      {vendor.contract_nda_file_ext && (
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          ({vendor.contract_nda_file_ext})
                        </span>
                      )}
                    </div>
                    {isSuperAdmin && (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setNdaPreviewOpen(true)}
                        >
                          <Eye className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                          View
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={!canDownloadNda}
                          onClick={async () => {
                            if (!canDownloadNda) return;
                            try {
                              const ok = await downloadEvidenceFromDb(
                                `vendor-nda:${vendor.id}`,
                                vendor.contract_nda_file_name ?? "contract-nda"
                              );
                              if (!ok) {
                                toastError("Attachment not found in IndexedDB.");
                              }
                            } catch {
                              toastError("Failed to download attachment.");
                            }
                          }}
                        >
                          <Download className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                          Download
                        </Button>
                      </div>
                    )}
                  </div>
                  {isSuperAdmin && !canDownloadNda && (
                    <p className="text-[11px] text-status-attention-text">
                      Download disabled: PO must be Issued or Closed, or Contract / NDA must be Signed or Under Review.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">No Contract / NDA file attached.</p>
              )}
            </div>
            <dl className="divide-y divide-border text-xs">
              {showFinancials && (
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Initial Quote</dt>
                  <dd className="tabular-nums-inr font-medium text-foreground">
                    {formatINR(vendor.quote_inr)}
                  </dd>
                </div>
              )}
              <div className="py-2">
                <dt className="mb-1 text-muted-foreground">Backup / Contingency</dt>
                <dd className="text-foreground">{vendor.backup_contingency || "—"}</dd>
              </div>
              <div className="py-2">
                <dt className="mb-1 text-muted-foreground">Performance notes</dt>
                <dd className="whitespace-pre-wrap text-foreground">
                  {vendor.performance_notes || "—"}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      ) : (
      <form onSubmit={handleSave} className="surface-raised space-y-4 p-5 md:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground">Vendor type</label>
            <SoftSelect
              disabled={!editable}
              value={vendorType}
              onChange={(e) => {
                if (e.target.value === "__add__") {
                  setAddingType(true);
                  setNewTypeName("");
                  return;
                }
                setVendorType(e.target.value);
              }}
            >
              {!vendorTypes.includes(vendorType) && vendorType && (
                <option value={vendorType}>{vendorType}</option>
              )}
              {vendorTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              {editable && <option value="__add__">+ Add</option>}
            </SoftSelect>
            {addingType && (
              <div className="mt-1.5 flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder="New vendor type..."
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const res = addVendorType(newTypeName);
                      if (!res.ok) {
                        toastError(res.reason ?? "Could not add vendor type");
                        return;
                      }
                      if (res.value) setVendorType(res.value);
                      toastSuccess("Vendor type added", res.value);
                      setAddingType(false);
                      setNewTypeName("");
                    } else if (e.key === "Escape") {
                      setAddingType(false);
                      setNewTypeName("");
                    }
                  }}
                  className="surface-inset-sm h-8 min-w-0 flex-1 px-2 text-xs text-foreground"
                />
                <Button
                  type="button"
                  size="sm"
                  className="h-8 px-2.5 text-[11px]"
                  onClick={() => {
                    const res = addVendorType(newTypeName);
                    if (!res.ok) {
                      toastError(res.reason ?? "Could not add vendor type");
                      return;
                    }
                    if (res.value) setVendorType(res.value);
                    toastSuccess("Vendor type added", res.value);
                    setAddingType(false);
                    setNewTypeName("");
                  }}
                >
                  Add
                </Button>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground">City</label>
            <input
              type="text"
              disabled={!editable}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={fieldCls}
            />
          </div>

          <div className="md:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-foreground">
              Formats supported
            </span>
            <div className="flex flex-wrap gap-4">
              {EVENT_FORMATS.map((fmt) => (
                <label key={fmt} className="inline-flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    disabled={!editable}
                    checked={formats.includes(fmt)}
                    onChange={() =>
                      setFormats((prev) =>
                        prev.includes(fmt) ? prev.filter((x) => x !== fmt) : [...prev, fmt]
                      )
                    }
                    className="h-4 w-4 accent-[#C49672]"
                  />
                  <span>{fmt}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground">Contact name</label>
            <input
              type="text"
              disabled={!editable}
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className={fieldCls}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground">Contact email</label>
            <input
              type="email"
              disabled={!editable}
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className={fieldCls}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground">Contact phone</label>
            <input
              type="text"
              disabled={!editable}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className={fieldCls}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground">PO status</label>
            <SoftSelect
              disabled={!editable}
              value={poStatus}
              onChange={(e) => setPoStatus(e.target.value as VendorPoStatus)}
            >
              {VENDOR_PO_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </SoftSelect>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1 text-xs font-medium text-foreground">
              <span>Contract / NDA status</span>
              <InfoTip id="contract-nda-status" />
            </label>
            <SoftSelect
              disabled={!editable}
              value={ndaStatus}
              onChange={(e) => setNdaStatus(e.target.value as ContractNdaStatus)}
            >
              {CONTRACT_NDA_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </SoftSelect>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1 text-xs font-medium text-foreground">
              <span>Payment status</span>
              <InfoTip id="payment-status" />
            </label>
            <SoftSelect
              disabled={!editable}
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
            >
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </SoftSelect>
          </div>

          {showFinancials && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground">
                  Quote (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!editable}
                  value={quoteInr}
                  onChange={(e) => setQuoteInr(e.target.value)}
                  className={`${fieldCls} tabular-nums-inr text-right`}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground">
                  Negotiated Final Price (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!editable}
                  value={finalInr}
                  onChange={(e) => setFinalInr(e.target.value)}
                  className={`${fieldCls} tabular-nums-inr text-right`}
                />
              </div>
            </>
          )}

          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-foreground">
              Backup / Contingency
            </label>
            <input
              type="text"
              disabled={!editable}
              value={backup}
              onChange={(e) => setBackup(e.target.value)}
              placeholder="Backup vendor option"
              className={fieldCls}
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-foreground">
              Performance notes
            </label>
            <textarea
              rows={3}
              disabled={!editable}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="surface-inset-sm w-full p-3 text-sm text-foreground disabled:opacity-65"
            />
          </div>
        </div>

        {editable && (
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm">
              <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Save changes
            </Button>
          </div>
        )}
      </form>
      )}

      {/* Linked Events + Link to event */}
      <section className="surface-raised space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-base font-semibold text-foreground">
            Linked events ({linkedEvents.length})
          </h2>
          {editable && unlinkableEvents.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <SoftSelect
                aria-label="Select event to link"
                value={eventToLink}
                onChange={(e) => setEventToLink(e.target.value)}
                wrapperClassName="min-w-[200px]"
                className="h-9 text-xs"
              >
                <option value="">Choose event...</option>
                {unlinkableEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {formatShortEventId(ev.event_code)} · {ev.name}
                  </option>
                ))}
              </SoftSelect>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!eventToLink}
                onClick={() => {
                  linkVendorToEvent(vendor.id, eventToLink);
                  const ev = events.find((e) => e.id === eventToLink);
                  toastSuccess("Linked to event", `${vendor.name} → ${ev?.event_code ?? ""}`);
                  setEventToLink("");
                }}
              >
                <Link2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Link to event
              </Button>
            </div>
          )}
        </div>

        {linkedEvents.length === 0 ? (
          <p className="text-xs text-muted-foreground">No events linked yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-control border border-border">
            {linkedEvents.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <Link
                    href={`/events/detail?id=${ev.id}`}
                    className="font-heading text-xs font-semibold text-accent-text hover:underline"
                  >
                    {formatShortEventId(ev.event_code)}
                  </Link>
                  <p className="font-medium text-foreground">{ev.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {ev.client_name} · {formatShortDate(ev.start_date)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill label={ev.health} tone={getHealthTone(ev.health)} />
                  {editable && (
                    <button
                      type="button"
                      aria-label={`Unlink ${formatShortEventId(ev.event_code)}`}
                      onClick={() => {
                        unlinkVendorFromEvent(vendor.id, ev.id);
                        toastSuccess("Unlinked", `${vendor.name} removed from ${formatShortEventId(ev.event_code)}`);
                      }}
                      className="rounded p-1.5 text-muted-foreground hover:text-status-overdue-text"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <EvidenceViewerDialog
        requestId={ndaPreviewOpen ? `vendor-nda:${vendor.id}` : null}
        fileName={vendor.contract_nda_file_name ?? ""}
        fileExt={vendor.contract_nda_file_ext ?? ""}
        subtitle="Vendor Contract / NDA attachment stored in browser IndexedDB."
        allowDownload={canDownloadNda}
        open={ndaPreviewOpen}
        onOpenChange={setNdaPreviewOpen}
      />
    </div>
  );
}

export default function VendorDetailPage() {
  return (
    <React.Suspense fallback={<div className="surface-raised p-6 text-sm text-muted-foreground">Loading vendor...</div>}>
      <VendorDetailContent />
    </React.Suspense>
  );
}
