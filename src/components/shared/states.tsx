"use client";

import * as React from "react";
import { AlertCircle, Inbox, Lock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  className,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "surface-raised flex flex-col items-center justify-center px-6 py-12 text-center",
        className
      )}
    >
      <div className="surface-inset-sm mb-4 flex h-11 w-11 items-center justify-center text-muted-foreground">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="font-heading text-base font-semibold text-foreground">
        {title}
      </h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button type="button" variant="secondary" className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description = "We could not load this view. Please try again.",
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "surface-raised flex flex-col items-center justify-center border-status-overdue px-6 py-12 text-center",
        className
      )}
    >
      <div className="surface-inset-sm mb-4 flex h-11 w-11 items-center justify-center text-status-overdue-text">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-heading text-base font-semibold text-foreground">
        {title}
      </h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
        {description}
      </p>
      {onRetry && (
        <Button type="button" variant="secondary" className="mt-5" onClick={onRetry}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}

export function NoAccessState({
  title = "You do not have access",
  description = "Your current role does not include permission to view this page.",
  className,
}: {
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <div
      role="region"
      aria-label={title}
      className={cn(
        "surface-raised flex flex-col items-center justify-center px-6 py-14 text-center",
        className
      )}
    >
      <div className="surface-inset-sm mb-4 flex h-11 w-11 items-center justify-center text-accent-text">
        <Lock className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="font-heading text-lg font-semibold text-foreground">
        {title}
      </h2>
      <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

export function SkeletonTable({ rows = 6 }: { rows?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading records"
      className="surface-raised overflow-hidden p-4"
    >
      <div className="mb-4 flex items-center justify-between gap-4 border-b border-border pb-3">
        <div className="h-4 w-32 rounded bg-border/60" />
        <div className="h-4 w-24 rounded bg-border/60" />
        <div className="hidden h-4 w-28 rounded bg-border/60 sm:block" />
        <div className="hidden h-4 w-20 rounded bg-border/60 md:block" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 border-b border-border/60 pb-3 last:border-b-0 last:pb-0"
          >
            <div className="h-4 w-28 rounded bg-border/50" />
            <div className="h-4 flex-1 rounded bg-border/40" />
            <div className="hidden h-4 w-24 rounded bg-border/50 sm:block" />
            <div className="h-5 w-20 rounded-full bg-border/50" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading cards"
      className="grid gap-3 md:grid-cols-2"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="surface-raised space-y-3 p-4">
          <div className="flex items-center justify-between">
            <div className="h-4 w-24 rounded bg-border/60" />
            <div className="h-5 w-16 rounded-full bg-border/50" />
          </div>
          <div className="h-5 w-3/4 rounded bg-border/50" />
          <div className="h-4 w-1/2 rounded bg-border/40" />
        </div>
      ))}
    </div>
  );
}

/**
 * Kept as a no-op returning false so pages render immediately with zero artificial delay.
 */
export function useInitialSkeleton(_delayMs = 0): boolean {
  void _delayMs;
  return false;
}
