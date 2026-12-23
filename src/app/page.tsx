"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useWmmStore } from "@/mock/store";

export default function RootRedirectPage() {
  const router = useRouter();
  const hasHydrated = useWmmStore((s) => s.hasHydrated);
  const isAuthenticated = useWmmStore((s) => s.isAuthenticated);

  React.useEffect(() => {
    if (!hasHydrated) return;
    router.replace(isAuthenticated ? "/home" : "/login");
  }, [hasHydrated, isAuthenticated, router]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-6">
      <div className="surface-raised px-6 py-4 text-sm text-muted-foreground">
        Opening WMM Platform...
      </div>
    </div>
  );
}
