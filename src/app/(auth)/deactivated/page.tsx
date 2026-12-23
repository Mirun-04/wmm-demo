"use client";

import Link from "next/link";
import { Ban } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DeactivatedPage() {
  return (
    <div className="surface-raised p-6 text-center sm:p-7">
      <div className="surface-inset-sm mx-auto mb-4 flex h-12 w-12 items-center justify-center text-status-overdue-text">
        <Ban className="h-5 w-5" aria-hidden="true" />
      </div>

      <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
        Account deactivated
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Your access to WMM Event &amp; Activity Platform has been turned off.
        Please contact your workspace Super Admin to restore access.
      </p>

      <div className="mt-6 space-y-3">
        <Button asChild className="h-11 w-full">
          <a href="mailto:admin@wmm.example">Contact admin</a>
        </Button>
        <p className="text-[11px] text-muted-foreground">admin@wmm.example</p>
        <Link
          href="/login"
          className="inline-block text-xs font-medium text-accent-text hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
