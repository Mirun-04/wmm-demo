"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWmmStore } from "@/mock/store";

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

export default function VerifyOtpPage() {
  const router = useRouter();
  const hasHydrated = useWmmStore((s) => s.hasHydrated);
  const otpSession = useWmmStore((s) => s.otpSession);
  const verifyOtpCode = useWmmStore((s) => s.verifyOtpCode);
  const resendOtpCode = useWmmStore((s) => s.resendOtpCode);

  const [digits, setDigits] = React.useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [countdown, setCountdown] = React.useState(RESEND_SECONDS);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [infoMsg, setInfoMsg] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const submittingRef = React.useRef(false);
  const inputRefs = React.useRef<(HTMLInputElement | null)[]>([]);

  const attemptsLeft = Math.max(0, 3 - otpSession.failedAttempts);

  React.useEffect(() => {
    if (hasHydrated && !otpSession.email) {
      router.replace("/login");
    }
  }, [hasHydrated, otpSession.email, router]);

  React.useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const setDigitAt = (index: number, value: string) => {
    const clean = value.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, CODE_LENGTH).split("");
      const next = [...digits];
      pasted.forEach((ch, idx) => {
        if (idx < CODE_LENGTH) next[idx] = ch;
      });
      setDigits(next);
      const focusIdx = Math.min(pasted.length, CODE_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, CODE_LENGTH);
    if (!pasted) return;
    const next = Array(CODE_LENGTH).fill("");
    pasted.split("").forEach((ch, idx) => {
      next[idx] = ch;
    });
    setDigits(next);
    inputRefs.current[Math.min(pasted.length, CODE_LENGTH - 1)]?.focus();
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setErrorMsg(null);
    setInfoMsg(null);
    const code = digits.join("");
    if (code.length !== CODE_LENGTH) {
      setErrorMsg("Enter all 6 digits.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    const result = verifyOtpCode(code);
    if (result.outcome === "authenticated") {
      router.push("/home");
      return;
    }
    if (result.outcome === "welcome") {
      router.push("/welcome");
      return;
    }
    if (result.outcome === "deactivated") {
      router.push("/deactivated");
      return;
    }
    if (result.outcome === "locked") {
      router.push("/locked");
      return;
    }

    submittingRef.current = false;
    setSubmitting(false);
    setErrorMsg(`Invalid verification code or credentials. ${result.attemptsLeft} attempts left.`);
    setDigits(Array(CODE_LENGTH).fill(""));
    inputRefs.current[0]?.focus();
  };

  const handleResend = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const res = resendOtpCode();
    if (!res.ok && res.rateLimited) {
      setErrorMsg("Max 3 code requests per 15 minutes reached. Try again later.");
      return;
    }
    setDigits(Array(CODE_LENGTH).fill(""));
    setCountdown(RESEND_SECONDS);
    setInfoMsg("If your email is registered with that role, a new code has been sent.");
  };

  return (
    <div className="surface-raised p-6 sm:p-7">
      <Link
        href="/login"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back</span>
      </Link>

      <div className="space-y-1.5">
        <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
          Verify code
        </h2>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Enter the 6-digit code sent to{" "}
          <span className="font-medium text-foreground">
            {otpSession.email || "your work email"}
          </span>
          .
        </p>
      </div>

      <form onSubmit={handleVerify} className="mt-6 space-y-4">
        <div
          className="grid grid-cols-6 gap-2"
          role="group"
          aria-label="6-digit verification code"
        >
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              aria-label={`Digit ${index + 1}`}
              value={digit}
              onChange={(e) => setDigitAt(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={handlePaste}
              autoFocus={index === 0}
              className="surface-inset-sm tabular-nums-inr h-12 w-full text-center text-lg font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          ))}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          {attemptsLeft} {attemptsLeft === 1 ? "attempt" : "attempts"} left · Enter any 6 digits (000000 triggers error)
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-control border border-status-overdue bg-background px-3 py-2 text-xs text-status-overdue-text"
          >
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div
            role="status"
            className="rounded-control border border-status-ontrack bg-background px-3 py-2 text-xs text-status-ontrack-text"
          >
            {infoMsg}
          </div>
        )}

        <Button type="submit" disabled={submitting} className="h-11 w-full">
          {submitting ? "Verifying..." : "Verify"}
        </Button>
      </form>

      <div className="mt-5 border-t border-border pt-4 text-center text-xs text-muted-foreground">
        {countdown > 0 ? (
          <span>Resend code in 00:{String(countdown).padStart(2, "0")}</span>
        ) : (
          <button
            type="button"
            onClick={handleResend}
            className="font-semibold text-accent-text hover:underline"
          >
            Resend code
          </button>
        )}
      </div>
    </div>
  );
}
