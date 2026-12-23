/**
 * Format a full event_code (e.g. "WMM-2026-001") as its 3-digit display ID ("001").
 * Keeps the full event_code intact in the underlying data and search.
 */
export function formatShortEventId(eventCode: string | null | undefined): string {
  if (!eventCode) return "—";
  const match = eventCode.match(/(\d+)$/);
  if (match) {
    return match[1].padStart(3, "0");
  }
  return eventCode;
}
