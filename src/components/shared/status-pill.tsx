"use client";

import { cn } from "@/lib/utils";
import type { EventHealth, Priority, RoleName, TaskStatus } from "@/types";
import { InfoTip } from "./info-tip";

export type SemanticTone = "ontrack" | "attention" | "overdue" | "neutral" | "accent";

const TONE_CLASSES: Record<SemanticTone, string> = {
  ontrack: "border-status-ontrack text-status-ontrack-text",
  attention: "border-status-attention text-status-attention-text",
  overdue: "border-status-overdue text-status-overdue-text",
  accent: "border-accent text-accent-text",
  neutral: "border-border text-muted-foreground",
};

const DOT_CLASSES: Record<SemanticTone, string> = {
  ontrack: "bg-status-ontrack",
  attention: "bg-status-attention",
  overdue: "bg-status-overdue",
  accent: "bg-accent",
  neutral: "bg-muted-foreground",
};

export function StatusPill({
  label,
  tone = "neutral",
  showDot = true,
  infoId,
  className,
}: {
  label: string;
  tone?: SemanticTone;
  showDot?: boolean;
  infoId?: string;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      <span
        className={cn(
          "soft-chip inline-flex items-center gap-1.5 whitespace-nowrap border bg-card px-2.5 py-0.5 text-[11px] font-medium",
          TONE_CLASSES[tone]
        )}
      >
        {showDot && (
          <span
            className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_CLASSES[tone])}
            aria-hidden="true"
          />
        )}
        <span>{label}</span>
      </span>
      {infoId && <InfoTip id={infoId} />}
    </span>
  );
}

export function getHealthTone(health: EventHealth): SemanticTone {
  if (health === "On track") return "ontrack";
  if (health === "Due soon") return "attention";
  return "overdue";
}

export function getTaskStatusTone(status: TaskStatus): SemanticTone {
  if (status === "Done") return "ontrack";
  if (status === "Blocked") return "overdue";
  if (status === "Review") return "attention";
  if (status === "In Progress") return "accent";
  return "neutral";
}

export function getPriorityTone(priority: Priority): SemanticTone {
  if (priority === "Critical") return "overdue";
  if (priority === "High") return "attention";
  if (priority === "Medium") return "accent";
  return "neutral";
}

export function getRoleInfoId(role: RoleName): string {
  switch (role) {
    case "Super Admin":
      return "role-super-admin";
    case "Event Owner / CS Lead":
      return "role-event-owner";
    case "Ops / Producer":
      return "role-ops-producer";
    case "Finance":
      return "role-finance";
    case "Approver":
      return "role-approver";
    default:
      return "role-approver";
  }
}
