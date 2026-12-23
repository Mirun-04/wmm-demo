/**
 * Single source of truth for prototype Demo role passwords.
 * Replaces the old shared 4-digit DEMO_ROLE_PIN.
 * Prototype only — remove when Supabase Auth is connected.
 */

export const DEMO_ROLE_PASSWORDS: Record<string, string> = {
  "Super Admin": "admin@wmm",
  "Event Owner / CS Lead": "owner@wmm",
  "Ops / Producer": "ops@wmm",
  Finance: "finance@wmm",
  Approver: "approver@wmm",
};

/** Fallback demo password for any custom role created at runtime in Admin > Roles. */
export const DEFAULT_CUSTOM_ROLE_PASSWORD = "custom@wmm";

export function getDemoPasswordForRole(roleName: string): string {
  return DEMO_ROLE_PASSWORDS[roleName] ?? DEFAULT_CUSTOM_ROLE_PASSWORD;
}
