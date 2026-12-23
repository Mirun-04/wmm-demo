"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWmmStore } from "@/mock/store";

export default function LockedPage() {
  const router = useRouter();
  const resendOtpCode = useWmmStore((s) => s.resendOtpCode);
  const lastLockedReason = useWmmStore((s) => s.lastLockedReason);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleResend = () => {
    const res = resendOtpCode();
    if (!res.ok) {
      if (res.rateLimited) {
        setErrorMsg("Rate limit reached (max 3 requests per 15 minutes).");
      } else {
        router.push("/login");
      }
      return;
    }
    router.push("/verify");
  };

  return (
    <div className="surface-raised p-6 text-center sm:p-7">
      <div className="surface-inset-sm mx-auto mb-4 flex h-12 w-12 items-center justify-center text-status-overdue-text">
        <Clock className="h-5 w-5" aria-hidden="true" />
      </div>

      <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
        Too many attempts / Code expired
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {lastLockedReason === "expired"
          ? "Your verification code has expired. Request a new code to continue signing in."
          : "You reached the maximum number of failed OTP attempts. Request a new code or switch to a different work email."}
      </p>

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 rounded-control border border-status-overdue bg-background px-3 py-2 text-xs text-status-overdue-text"
        >
          {errorMsg}
        </div>
      )}

      <div className="mt-6 space-y-2.5">
        <Button type="button" className="h-11 w-full" onClick={handleResend}>
          Resend code
        </Button>
        <Button asChild variant="secondary" className="h-11 w-full">
          <Link href="/login">Use a different email</Link>
        </Button>
      </div>
    </div>
  );
}
