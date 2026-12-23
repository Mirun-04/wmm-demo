"use client";

import * as React from "react";
import { EVENT_FORMATS, MAX_UPLOAD_BYTES } from "@/lib/constants";
import { saveEvidenceFile } from "@/lib/evidence-db";
import { useWmmStore } from "@/mock/store";
import type { EventFormat, VendorRecord } from "@/types";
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

const ALLOWED_NDA_EXTS = [".jpg", ".jpeg", ".png", ".pdf", ".docx", ".xlsx", ".csv"];

export function AddVendorDialog({
  open,
  onOpenChange,
  prelinkedEventId,
  prelinkedEventCode,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prelinkedEventId?: string;
  prelinkedEventCode?: string;
  onCreated?: (vendor: VendorRecord) => void;
}) {
  const vendorTypes = useWmmStore((s) => s.vendorTypes);
  const addVendorType = useWmmStore((s) => s.addVendorType);
  const createVendor = useWmmStore((s) => s.createVendor);

  const [name, setName] = React.useState("");
  const [vendorType, setVendorType] = React.useState<string>("AV / Sound");
  const [addingType, setAddingType] = React.useState(false);
  const [newTypeName, setNewTypeName] = React.useState("");
  const [city, setCity] = React.useState("Mumbai");
  const [formats, setFormats] = React.useState<EventFormat[]>(["In-person"]);
  const [contactName, setContactName] = React.useState("");
  const [contactEmail, setContactEmail] = React.useState("");
  const [contactPhone, setContactPhone] = React.useState("");
  const [ndaFile, setNdaFile] = React.useState<File | null>(null);

  React.useEffect(() => {
    if (open && vendorTypes.length > 0 && !vendorTypes.includes(vendorType)) {
      setVendorType(vendorTypes[0]);
    }
  }, [open, vendorTypes, vendorType]);

  const handleAddType = () => {
    const res = addVendorType(newTypeName);
    if (!res.ok) {
      toastError(res.reason ?? "Could not add vendor type");
      return;
    }
    if (res.value) setVendorType(res.value);
    toastSuccess("Vendor type added", res.value);
    setNewTypeName("");
    setAddingType(false);
  };

  const handleNdaFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setNdaFile(null);
      return;
    }
    const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
    if (!ALLOWED_NDA_EXTS.includes(ext)) {
      e.target.value = "";
      setNdaFile(null);
      toastError("Unsupported Contract / NDA file type", {
        description: "Accepted: JPEG, PNG, PDF, DOCX, XLSX, CSV (max 25 MB).",
      });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      e.target.value = "";
      setNdaFile(null);
      toastError("File exceeds 25 MB limit", {
        description: `${file.name} is too large. Maximum allowed size is 25 MB.`,
      });
      return;
    }
    setNdaFile(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const extUpper = ndaFile
      ? (ndaFile.name.split(".").pop()?.toUpperCase() ?? "")
      : undefined;

    const created = createVendor({
      name: name.trim(),
      vendor_type: vendorType,
      formats_supported: formats.length > 0 ? formats : ["In-person"],
      city: city.trim() || "Mumbai",
      contact_name: contactName.trim(),
      contact_email: contactEmail.trim(),
      contact_phone: contactPhone.trim(),
      po_status: "Not Raised",
      contract_nda_status: "Pending",
      payment_status: "Not Started",
      ...(ndaFile
        ? {
            contract_nda_file_name: ndaFile.name,
            contract_nda_file_ext: extUpper,
            contract_nda_file_mime: ndaFile.type || undefined,
            contract_nda_file_size: ndaFile.size,
          }
        : {}),
      backup_contingency: "",
      performance_notes: "",
      linked_event_ids: prelinkedEventId ? [prelinkedEventId] : [],
    });

    if (ndaFile) {
      void saveEvidenceFile(
        `vendor-nda:${created.id}`,
        ndaFile,
        ndaFile.name,
        ndaFile.type
      ).catch(() => {
        toastError("Attachment save failed", {
          description: "Vendor was added, but the Contract / NDA file could not be stored in IndexedDB.",
        });
      });
    }

    setName("");
    setContactName("");
    setContactEmail("");
    setContactPhone("");
    setNdaFile(null);
    setAddingType(false);
    setNewTypeName("");
    onOpenChange(false);
    toastSuccess(
      "Vendor added",
      prelinkedEventCode
        ? `${created.name} linked to ${prelinkedEventCode}.`
        : created.name
    );
    onCreated?.(created);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Add vendor</DialogTitle>
          <DialogDescription>
            {prelinkedEventCode
              ? `Add a partner and link it directly to ${prelinkedEventCode}.`
              : "Add a partner to the WMM vendor roster. Statuses default to Not Raised / Pending / Not Started."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">Type</label>
              <SoftSelect
                value={vendorType}
                onChange={(e) => {
                  if (e.target.value === "__add__") {
                    setAddingType(true);
                    setNewTypeName("");
                    return;
                  }
                  setVendorType(e.target.value);
                }}
                className="h-9 text-xs"
              >
                {vendorTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                <option value="__add__">+ Add</option>
              </SoftSelect>
              {addingType && (
                <div className="mt-1.5 flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={newTypeName}
                    onChange={(e) => setNewTypeName(e.target.value)}
                    placeholder="New type..."
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddType();
                      } else if (e.key === "Escape") {
                        setAddingType(false);
                        setNewTypeName("");
                      }
                    }}
                    className="surface-inset-sm h-7 min-w-0 flex-1 px-2 text-xs text-foreground"
                  />
                  <Button type="button" size="sm" className="h-7 px-2 text-[10px]" onClick={handleAddType}>
                    Add
                  </Button>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            {EVENT_FORMATS.map((fmt) => (
              <label key={fmt} className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={formats.includes(fmt)}
                  onChange={() =>
                    setFormats((prev) =>
                      prev.includes(fmt) ? prev.filter((x) => x !== fmt) : [...prev, fmt]
                    )
                  }
                  className="h-3.5 w-3.5 accent-[#C49672]"
                />
                <span>{fmt}</span>
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">Contact</label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">Phone</label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">Email</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Contract / NDA (JPEG, PNG, PDF, DOCX, XLSX, CSV · max 25 MB)
            </label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,.docx,.xlsx,.csv"
              onChange={handleNdaFileChange}
              className="surface-inset-sm w-full px-3 py-2 text-xs text-foreground"
            />
            {ndaFile && (
              <p className="mt-1 text-[11px] text-status-ontrack-text">
                Attached: {ndaFile.name}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Add vendor</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
