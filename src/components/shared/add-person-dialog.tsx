"use client";

import * as React from "react";
import { CheckCircle2 } from "lucide-react";
import { useWmmStore } from "@/mock/store";
import type { UserProfile } from "@/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SoftSelect } from "@/components/shared/soft-select";
import { Button } from "@/components/ui/button";

export type AddablePersonRole = "Event Owner / CS Lead" | "Ops / Producer";

/**
 * Reusable "+ Add person" modal for Event Owner / CS Lead and Ops / Producer.
 * Shows "Added successfully" and stays open so multiple people can be added in a row.
 */
export function AddPersonDialog({
  open,
  onOpenChange,
  defaultRole = "Ops / Producer",
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultRole?: AddablePersonRole;
  onAdded?: (user: UserProfile) => void;
}) {
  const addPerson = useWmmStore((s) => s.addPerson);
  const [fullName, setFullName] = React.useState("");
  const [role, setRole] = React.useState<AddablePersonRole>(defaultRole);
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setRole(defaultRole);
      setError(null);
      setSuccessMsg(null);
    }
  }, [open, defaultRole]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const res = addPerson(fullName, role);
    if (!res.ok || !res.user) {
      setError(res.reason ?? "Could not add person.");
      return;
    }
    setSuccessMsg(`Added successfully: ${res.user.full_name} (${res.user.role}). Add another or close.`);
    setFullName("");
    onAdded?.(res.user);
    inputRef.current?.focus();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Add person</DialogTitle>
          <DialogDescription>
            Add an Event Owner / CS Lead or Ops / Producer directly to the roster.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleAdd} className="space-y-3">
          <div>
            <label htmlFor="add-person-name" className="mb-1 block text-xs font-medium text-foreground">
              Full name *
            </label>
            <input
              ref={inputRef}
              id="add-person-name"
              type="text"
              required
              autoFocus
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setError(null);
              }}
              placeholder="e.g. Aarav Kulkarni"
              className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
            />
          </div>

          <div>
            <label htmlFor="add-person-role" className="mb-1 block text-xs font-medium text-foreground">
              Role
            </label>
            <SoftSelect
              id="add-person-role"
              value={role}
              onChange={(e) => setRole(e.target.value as AddablePersonRole)}
              className="h-9 text-xs"
            >
              <option value="Event Owner / CS Lead">Event Owner / CS Lead</option>
              <option value="Ops / Producer">Ops / Producer</option>
            </SoftSelect>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-status-overdue-text">
              {error}
            </p>
          )}

          {successMsg && (
            <p
              role="status"
              className="flex items-center gap-1.5 rounded-control border border-status-ontrack bg-background px-3 py-2 text-xs text-status-ontrack-text"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{successMsg}</span>
            </p>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button type="submit">Add</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
