"use client";

import * as React from "react";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Auth screen two-column shell per SPEC.md Part 1:
 * - Desktop: left 45% quiet raised brand panel (logo, "Events, budgets and vendors in one place."),
 *   right centered 400px form card.
 * - Mobile: single column.
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh w-full flex-col bg-background text-foreground md:flex-row">
      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle />
      </div>

      {/* Left brand panel (45% desktop) */}
      <aside className="hidden flex-col justify-between p-8 md:flex md:w-[45%] lg:p-12">
        <div className="surface-raised flex h-full flex-col justify-between p-8 lg:p-10">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-sm border border-accent bg-accent font-heading text-base font-bold text-accent-foreground shadow-[var(--shadow-accent)]">
              W
            </span>
            <div>
              <p className="font-heading text-lg font-bold tracking-tight text-foreground">
                WMM
              </p>
              <p className="text-xs text-muted-foreground">
                Event &amp; Activity Platform
              </p>
            </div>
          </div>

          <div className="my-auto max-w-sm space-y-3 py-12">
            <h1 className="font-heading text-3xl font-bold leading-tight tracking-tight text-foreground lg:text-4xl">
              Events, budgets and vendors in one place.
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Invite-only internal workspace for live-event planning, automated
              INR financial roll-ups, vendor readiness, and document tracking.
            </p>
          </div>

          <p className="text-xs text-muted-foreground">
            Invite-only workspace · Prototype uses fictional local data
          </p>
        </div>
      </aside>

      {/* Right form column */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-14 md:px-8">
        <div className="mb-6 flex items-center gap-2.5 md:hidden">
          <span className="flex h-9 w-9 items-center justify-center rounded-sm border border-accent bg-accent font-heading text-sm font-bold text-accent-foreground shadow-[var(--shadow-accent)]">
            W
          </span>
          <span className="font-heading text-lg font-bold tracking-tight text-foreground">
            WMM
          </span>
        </div>

        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  );
}
