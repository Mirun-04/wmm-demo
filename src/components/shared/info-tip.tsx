"use client";

import * as React from "react";
import { Info } from "lucide-react";
import { INFO_COPY, type InfoTipContent } from "@/mock/info-copy";
import { cn } from "@/lib/utils";

export interface InfoTipProps {
  id?: keyof typeof INFO_COPY | string;
  content?: InfoTipContent;
  className?: string;
  align?: "left" | "center" | "right";
}

/**
 * Mandatory InfoTip component per SPEC.md Part 4:
 * - 16px muted round "i" with 24px hit area
 * - Opens after 100ms on hover/focus, closes on leave or Escape, toggles on tap
 * - ~280px popover with bold title, <=12-word headline, optional calculation/access notes
 */
export function InfoTip({ id, content, className, align = "center" }: InfoTipProps) {
  const data = content ?? (id ? INFO_COPY[id] : undefined);
  const [open, setOpen] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = React.useRef<HTMLSpanElement>(null);
  const panelId = React.useId();

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleOpenDelayed = () => {
    clearTimer();
    timerRef.current = setTimeout(() => setOpen(true), 100);
  };

  const handleClose = () => {
    clearTimer();
    setOpen(false);
  };

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  React.useEffect(() => () => clearTimer(), []);

  if (!data) return null;

  return (
    <span
      ref={containerRef}
      className={cn("relative inline-flex items-center align-middle", className)}
      onMouseEnter={handleOpenDelayed}
      onMouseLeave={handleClose}
    >
      <button
        type="button"
        aria-label={`Info: ${data.title}`}
        aria-expanded={open}
        aria-describedby={open ? panelId : undefined}
        onFocus={handleOpenDelayed}
        onBlur={handleClose}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearTimer();
          setOpen((prev) => !prev);
        }}
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
      >
        <Info className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open && (
        <span
          id={panelId}
          role="tooltip"
          className={cn(
            "surface-raised pointer-events-auto absolute bottom-full z-50 mb-2 w-[280px] max-w-[85vw] p-3 text-left text-xs leading-relaxed text-foreground",
            align === "left" && "left-0",
            align === "right" && "right-0",
            align === "center" && "left-1/2 -translate-x-1/2"
          )}
        >
          <span className="block font-heading text-[13px] font-semibold text-foreground">
            {data.title}
          </span>
          <span className="mt-1 block text-muted-foreground">{data.headline}</span>
          {data.calculation && (
            <span className="mt-2 block border-t border-border pt-1.5 text-[11px] text-muted-foreground">
              <strong className="font-semibold text-foreground">
                How it is calculated:{" "}
              </strong>
              {data.calculation}
            </span>
          )}
          {data.access && (
            <span className="mt-1.5 block text-[11px] text-muted-foreground">
              <strong className="font-semibold text-foreground">
                Who can see or edit it:{" "}
              </strong>
              {data.access}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
