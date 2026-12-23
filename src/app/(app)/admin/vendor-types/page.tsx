"use client";

import * as React from "react";
import { Check, Pencil, Plus, X } from "lucide-react";
import { canAccessAdmin } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { NoAccessState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { toastError, toastSuccess } from "@/components/shared/toast-helpers";

export default function AdminVendorTypesPage() {
  const role = useWmmStore(selectEffectiveRole);
  const vendorTypes = useWmmStore((s) => s.vendorTypes);
  const vendors = useWmmStore((s) => s.vendors);
  const addVendorType = useWmmStore((s) => s.addVendorType);
  const updateVendorType = useWmmStore((s) => s.updateVendorType);

  const [newName, setNewName] = React.useState("");
  const [editingName, setEditingName] = React.useState<string | null>(null);
  const [editDraft, setEditDraft] = React.useState("");

  if (!canAccessAdmin(role)) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Vendor Types" }]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin can manage vendor types."
        />
      </div>
    );
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addVendorType(newName);
    if (!res.ok) {
      toastError(res.reason ?? "Could not add vendor type.");
      return;
    }
    toastSuccess("Vendor type added", res.value);
    setNewName("");
  };

  const commitEdit = (oldName: string) => {
    const res = updateVendorType(oldName, editDraft);
    if (!res.ok) {
      toastError(res.reason ?? "Could not rename vendor type.");
      return;
    }
    toastSuccess("Vendor type updated", `${oldName} → ${editDraft.trim()}`);
    setEditingName(null);
    setEditDraft("");
  };

  return (
    <div className="space-y-5">
      <div>
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Vendor Types" }]}
        />
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Vendor types
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Store-managed vendor categories powering vendor creation and edit forms.
        </p>
      </div>

      {/* Add new vendor type */}
      <form onSubmit={handleAdd} className="surface-raised flex flex-wrap items-center gap-2 p-4">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New vendor type name..."
          className="surface-inset-sm h-9 min-w-[220px] flex-1 px-3 text-xs text-foreground"
        />
        <Button type="submit" size="sm">
          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Add
        </Button>
      </form>

      {/* List + inline edit */}
      <div className="surface-raised divide-y divide-border overflow-hidden">
        {vendorTypes.map((typeName) => {
          const count = vendors.filter((v) => v.vendor_type === typeName).length;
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
                  <div>
                    <p className="font-heading text-sm font-semibold text-foreground">
                      {typeName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {count} {count === 1 ? "vendor" : "vendors"} using this type
                    </p>
                  </div>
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
    </div>
  );
}
