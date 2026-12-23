"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { useWmmStore } from "@/mock/store";
import type { ClientContact, ClientRecord } from "@/types";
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

/**
 * Reusable Add Client modal used by Admin > Clients AND inline from Create Event's
 * Client dropdown ("+ Add client").
 */
export function AddClientDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (client: ClientRecord) => void;
}) {
  const addClient = useWmmStore((s) => s.addClient);

  const [name, setName] = React.useState("");
  const [billingAddress, setBillingAddress] = React.useState("");
  const [shippingAddress, setShippingAddress] = React.useState("");
  const [copyShipping, setCopyShipping] = React.useState(false);
  const [gstNumber, setGstNumber] = React.useState("");
  const [primaryName, setPrimaryName] = React.useState("");
  const [primaryRole, setPrimaryRole] = React.useState("");
  const [primaryEmail, setPrimaryEmail] = React.useState("");
  const [primaryPhone, setPrimaryPhone] = React.useState("");
  const [additionalContacts, setAdditionalContacts] = React.useState<ClientContact[]>([]);

  React.useEffect(() => {
    if (copyShipping) {
      setShippingAddress(billingAddress);
    }
  }, [copyShipping, billingAddress]);

  const resetForm = () => {
    setName("");
    setBillingAddress("");
    setShippingAddress("");
    setCopyShipping(false);
    setGstNumber("");
    setPrimaryName("");
    setPrimaryRole("");
    setPrimaryEmail("");
    setPrimaryPhone("");
    setAdditionalContacts([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toastError("Client name is required.");
      return;
    }
    const res = addClient({
      name: name.trim(),
      billing_address: billingAddress.trim(),
      shipping_address: (copyShipping ? billingAddress : shippingAddress).trim(),
      gst_number: gstNumber.trim().toUpperCase(),
      primary_contact_name: primaryName.trim(),
      primary_contact_role: primaryRole.trim(),
      primary_contact_email: primaryEmail.trim(),
      primary_contact_phone: primaryPhone.trim(),
      additional_contacts: additionalContacts.filter((c) => c.name.trim()),
    });
    if (!res.ok || !res.client) {
      toastError(res.reason ?? "Could not add client.");
      return;
    }
    toastSuccess("Client added", res.client.name);
    onCreated?.(res.client);
    resetForm();
    onOpenChange(false);
  };

  const addContactRow = () => {
    setAdditionalContacts((prev) => [
      ...prev,
      { id: `cc-${Date.now()}`, name: "", role: "", email: "", phone: "" },
    ]);
  };

  const updateContactRow = (idx: number, patch: Partial<ClientContact>) => {
    setAdditionalContacts((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, ...patch } : c))
    );
  };

  const fieldCls = "surface-inset-sm h-9 w-full px-3 text-xs text-foreground";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] max-w-[640px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add client</DialogTitle>
          <DialogDescription>
            Store client billing, shipping, GST, and contact details for reuse across events.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-foreground">
                Client Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Crestline Mobility"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-foreground">
                GST Number
              </label>
              <input
                type="text"
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value)}
                placeholder="e.g. 27AABCC1234F1Z5"
                className={fieldCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium text-foreground">
                Billing Address
              </label>
              <textarea
                rows={2}
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                className="surface-inset-sm w-full p-2.5 text-xs text-foreground"
              />
            </div>
            <div className="sm:col-span-2">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="font-medium text-foreground">
                  Shipping Address
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={copyShipping}
                    onChange={(e) => setCopyShipping(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#C49672]"
                  />
                  <span>Copy shipping from billing</span>
                </label>
              </div>
              <textarea
                rows={2}
                disabled={copyShipping}
                value={copyShipping ? billingAddress : shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="surface-inset-sm w-full p-2.5 text-xs text-foreground disabled:opacity-65"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-foreground">
              Primary Contact
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-foreground">Name</label>
                <input
                  type="text"
                  value={primaryName}
                  onChange={(e) => setPrimaryName(e.target.value)}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">Role</label>
                <input
                  type="text"
                  value={primaryRole}
                  onChange={(e) => setPrimaryRole(e.target.value)}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">Email</label>
                <input
                  type="email"
                  value={primaryEmail}
                  onChange={(e) => setPrimaryEmail(e.target.value)}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-foreground">Phone</label>
                <input
                  type="text"
                  value={primaryPhone}
                  onChange={(e) => setPrimaryPhone(e.target.value)}
                  className={fieldCls}
                />
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-foreground">
                Additional Contacts ({additionalContacts.length})
              </h3>
              <Button type="button" size="sm" variant="secondary" onClick={addContactRow}>
                <Plus className="mr-1 h-3 w-3" aria-hidden="true" />
                Add contact
              </Button>
            </div>
            {additionalContacts.map((c, idx) => (
              <div
                key={c.id}
                className="grid gap-2 rounded-control border border-border bg-background/50 p-3 sm:grid-cols-2"
              >
                <input
                  type="text"
                  placeholder="Name"
                  value={c.name}
                  onChange={(e) => updateContactRow(idx, { name: e.target.value })}
                  className={fieldCls}
                />
                <input
                  type="text"
                  placeholder="Role"
                  value={c.role}
                  onChange={(e) => updateContactRow(idx, { role: e.target.value })}
                  className={fieldCls}
                />
                <input
                  type="email"
                  placeholder="Email"
                  value={c.email}
                  onChange={(e) => updateContactRow(idx, { email: e.target.value })}
                  className={fieldCls}
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Phone"
                    value={c.phone}
                    onChange={(e) => updateContactRow(idx, { phone: e.target.value })}
                    className={fieldCls}
                  />
                  <button
                    type="button"
                    aria-label="Remove contact"
                    onClick={() =>
                      setAdditionalContacts((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center text-muted-foreground hover:text-status-overdue-text"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Save client</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
