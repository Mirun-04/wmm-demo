"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Native <select> styled to match soft inset inputs (12px radius, matching chevron icon).
 * Zero behavior changes — preserves native keyboard, mobile wheel, and ref forwarding.
 */
export const SoftSelect = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { wrapperClassName?: string }
>(({ className, wrapperClassName, children, ...props }, ref) => (
  <div className={cn("relative", wrapperClassName)}>
    <select
      ref={ref}
      className={cn(
        "surface-inset-sm h-10 w-full appearance-none rounded-control px-3 pr-9 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-60",
        className
      )}
      {...props}
    >
      {children}
    </select>
    <ChevronDown
      className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      aria-hidden="true"
    />
  </div>
));
SoftSelect.displayName = "SoftSelect";
