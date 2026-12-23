"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/shared/info-tip";
import { SoftSelect } from "@/components/shared/soft-select";
import { useWmmStore } from "@/mock/store";

const DEMO_ACCOUNTS = [
  { email: "meera.iyer@wmm.example", role: "Super Admin", label: "Super Admin" },
  { email: "rohan.shah@wmm.example", role: "Event Owner / CS Lead", label: "Event Owner / CS Lead" },
  { email: "divya.rao@wmm.example", role: "Ops / Producer", label: "Ops / Producer" },
  { email: "arjun.nair@wmm.example", role: "Finance", label: "Finance" },
  { email: "sanjay.menon@wmm.example", role: "Approver", label: "Approver" },
  { email: "priya.kulkarni@wmm.example", role: "Event Owner / CS Lead", label: "Invited (Event Owner)" },
  { email: "kabir.malhotra@wmm.example", role: "Ops / Producer", label: "Deactivated (Ops)" },
];

export default function LoginPage() {
  const router = useRouter();
  const roles = useWmmStore((s) => s.roles);
  const requestOtpCode = useWmmStore((s) => s.requestOtpCode);

  const [selectedRole, setSelectedRole] = React.useState(
    roles[0]?.name ?? "Super Admin"
  );
  const [email, setEmail] = React.useState("");
  const [keepSignedIn, setKeepSignedIn] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (roles.length > 0 && !roles.some((r) => r.name === selectedRole)) {
      setSelectedRole(roles[0].name);
    }
  }, [roles, selectedRole]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const trimmed = email.trim();
    if (!selectedRole) {
      setErrorMessage("Select a role to continue.");
      return;
    }
    if (!trimmed || !trimmed.includes("@")) {
      setErrorMessage("Enter a valid work email address.");
      return;
    }

    const res = requestOtpCode(trimmed, keepSignedIn, selectedRole);
    if (!res.ok && res.rateLimited) {
      setStatusMessage(null);
      setErrorMessage(
        "Code request limit reached (max 3 per 15 minutes). Please wait before requesting another code."
      );
      return;
    }

    // ALWAYS show the exact same generic message (anti-enumeration for both email and role)
    setStatusMessage("If your email is registered with that role, you will receive a code.");
    router.push("/verify");
  };

  return (
    <div className="space-y-5">
      <div className="surface-raised p-6 sm:p-7">
        <div className="space-y-1.5">
          <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Sign in
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Choose your role, enter your work email, and verify with a 6-digit one-time code.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="login-role"
              className="flex items-center gap-1.5 text-xs font-medium text-foreground"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Role</span>
            </label>
            <SoftSelect
              id="login-role"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="h-11 text-sm"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.name}>
                  {r.name}
                </option>
              ))}
            </SoftSelect>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="work-email"
              className="block text-xs font-medium text-foreground"
            >
              Work email
            </label>
            <div className="surface-inset-sm flex h-11 items-center gap-2.5 px-3">
              <Mail className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input
                id="work-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@wmm.example"
                className="w-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={keepSignedIn}
                onChange={(e) => setKeepSignedIn(e.target.checked)}
                className="h-4 w-4 accent-[#C49672]"
              />
              <span>Keep me signed in</span>
            </label>
            <InfoTip id="keep-me-signed-in" align="right" />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-control border border-status-overdue bg-background px-3 py-2 text-xs text-status-overdue-text"
            >
              {errorMessage}
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className="rounded-control border border-status-ontrack bg-background px-3 py-2 text-xs text-status-ontrack-text"
            >
              {statusMessage}
            </div>
          )}

          <Button type="submit" className="h-11 w-full">
            Send code
          </Button>
        </form>

        <p className="mt-5 border-t border-border pt-4 text-center text-xs text-muted-foreground">
          Invite-only. Ask your admin for access.
        </p>
      </div>

      {/* Small hint list of demo accounts under the login form */}
      <div className="px-1 text-[11px] leading-relaxed text-muted-foreground">
        <p className="mb-1.5 font-heading font-semibold text-foreground">
          Demo accounts (click to fill role + email · any 6-digit code except 000000):
        </p>
        <div className="flex flex-wrap gap-x-2.5 gap-y-1">
          {DEMO_ACCOUNTS.map((acct) => (
            <button
              key={acct.email}
              type="button"
              onClick={() => {
                setSelectedRole(acct.role);
                setEmail(acct.email);
              }}
              className="text-left hover:text-accent-text hover:underline"
            >
              <span className="font-medium text-foreground">{acct.email}</span>{" "}
              <span>{acct.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
