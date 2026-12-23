"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { selectEffectiveUser, useWmmStore } from "@/mock/store";

export default function WelcomePage() {
  const router = useRouter();
  const state = useWmmStore();
  const hasHydrated = state.hasHydrated;
  const user = selectEffectiveUser(state);
  const completeWelcome = useWmmStore((s) => s.completeWelcome);

  const [fullName, setFullName] = React.useState(user.full_name);

  React.useEffect(() => {
    setFullName(user.full_name);
  }, [user.full_name]);

  React.useEffect(() => {
    if (hasHydrated && !state.isAuthenticated) {
      router.replace("/login");
    }
  }, [hasHydrated, state.isAuthenticated, router]);

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    completeWelcome(fullName);
    router.push("/home");
  };

  return (
    <div className="surface-raised p-6 sm:p-7">
      <span className="soft-chip mb-4 inline-flex items-center gap-1.5 border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
        <UserCheck className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
        <span>Invitation from {user.invited_by ?? "Meera Iyer"}</span>
      </span>

      <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
        Accept your invitation
      </h2>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        You have been invited as{" "}
        <span className="font-semibold text-foreground">{user.role}</span>.
        Confirm your name below to activate your account.
      </p>

      <form onSubmit={handleContinue} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="welcome-name"
            className="block text-xs font-medium text-foreground"
          >
            Full name
          </label>
          <input
            id="welcome-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="surface-inset-sm h-11 w-full px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="welcome-email"
            className="block text-xs font-medium text-foreground"
          >
            Email
          </label>
          <input
            id="welcome-email"
            type="email"
            readOnly
            value={user.email}
            className="surface-inset-sm h-11 w-full px-3 text-sm text-muted-foreground"
          />
        </div>

        <Button type="submit" className="h-11 w-full">
          Continue
        </Button>
      </form>
    </div>
  );
}
