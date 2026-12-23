import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-control text-sm font-medium soft-press disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "border border-accent bg-accent text-accent-foreground shadow-[var(--shadow-accent)] hover:opacity-95",
        outline:
          "surface-raised-sm text-foreground hover:opacity-95",
        ghost:
          "border border-transparent bg-transparent text-foreground hover:surface-raised-sm active:surface-inset-sm",
        secondary:
          "surface-raised-sm text-foreground hover:opacity-95",
        destructive:
          "border border-status-overdue bg-status-overdue text-[#F6F5F1] shadow-[var(--shadow-accent)] hover:opacity-95",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-control px-3.5 text-xs",
        lg: "h-11 rounded-control px-6",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
