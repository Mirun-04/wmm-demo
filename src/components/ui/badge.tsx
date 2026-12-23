import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Soft UI pill chip (radius 999px).
 * Status chips pair semantic border/icon colors with WCAG >= 4.5:1 text colors.
 */
const badgeVariants = cva(
  "soft-chip inline-flex items-center gap-1.5 rounded-chip border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap bg-card",
  {
    variants: {
      variant: {
        default: "border-border text-foreground",
        ontrack: "border-status-ontrack/60 text-status-ontrack-text",
        attention: "border-status-attention/70 text-status-attention-text",
        overdue: "border-status-overdue/70 text-status-overdue-text",
        accent: "border-accent text-accent-text",
        outline: "border-border bg-transparent text-muted-foreground shadow-none",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
