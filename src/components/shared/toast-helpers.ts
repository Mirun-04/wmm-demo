"use client";

import { toast } from "sonner";

/**
 * Shared toast helpers matching SPEC.md Part 4:
 * - Green success auto-dismisses after 4s
 * - Red error persists until dismissed, with optional Retry action
 * - Undo support on removals
 */

export function toastSuccess(message: string, description?: string) {
  return toast.success(message, {
    description,
    duration: 4000,
    style: {
      background: "var(--surface-raised)",
      color: "var(--text)",
      border: "1px solid var(--status-ontrack)",
      boxShadow: "var(--shadow-raised-sm)",
      borderRadius: "12px",
    },
  });
}

export function toastError(
  message: string,
  options?: { description?: string; onRetry?: () => void }
) {
  return toast.error(message, {
    description: options?.description,
    duration: Infinity,
    action: options?.onRetry
      ? {
          label: "Retry",
          onClick: options.onRetry,
        }
      : undefined,
    style: {
      background: "var(--surface-raised)",
      color: "var(--status-overdue-text)",
      border: "1px solid var(--status-overdue)",
      boxShadow: "var(--shadow-raised-sm)",
      borderRadius: "12px",
    },
  });
}

export function toastInfo(message: string, description?: string) {
  return toast.message(message, {
    description,
    duration: 4000,
    style: {
      background: "var(--surface-raised)",
      color: "var(--text)",
      border: "1px solid var(--border-color)",
      boxShadow: "var(--shadow-raised-sm)",
      borderRadius: "12px",
    },
  });
}

export function toastUndo(
  message: string,
  onUndo: () => void,
  description?: string
) {
  return toast(message, {
    description,
    duration: 6000,
    action: {
      label: "Undo",
      onClick: onUndo,
    },
    style: {
      background: "var(--surface-raised)",
      color: "var(--text)",
      border: "1px solid var(--accent-color)",
      boxShadow: "var(--shadow-raised-sm)",
      borderRadius: "12px",
    },
  });
}

export function toastSimulatedEmail(recipientSummary: string) {
  return toastSuccess("Email sent (simulated)", recipientSummary);
}
