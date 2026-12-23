import type { TaskRecord } from "@/types";

/** Prototype reference "today" date used consistently across the seed dataset. */
export const TASK_TODAY_ISO = "2026-12-20";

/**
 * Default implicit completion window (days after start_date) used to judge
 * whether a task without an explicit due_date is overdue.
 */
export const DEFAULT_TASK_WINDOW_DAYS = 7;

const MS_PER_DAY = 86_400_000;

function parseIsoUtcMs(iso: string | null | undefined): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

export function addDaysIso(iso: string, days: number): string {
  const ms = parseIsoUtcMs(iso);
  if (ms === null) return "";
  return new Date(ms + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/**
 * Returns the date a task is judged against for overdue checks:
 * - Explicit `due_date` when present
 * - Otherwise `start_date + DEFAULT_TASK_WINDOW_DAYS` (7 days)
 */
export function getEffectiveDueDate(
  task: Pick<TaskRecord, "start_date" | "due_date">
): string {
  if (task.due_date && task.due_date.trim()) return task.due_date.trim();
  if (task.start_date && task.start_date.trim()) {
    return addDaysIso(task.start_date.trim(), DEFAULT_TASK_WINDOW_DAYS);
  }
  return "";
}

/**
 * Returns how many whole days overdue a task is (> 0 means overdue, 0 means not overdue).
 * Done tasks are never overdue.
 */
export function getTaskOverdueDays(
  task: Pick<TaskRecord, "status" | "start_date" | "due_date">,
  todayIso: string = TASK_TODAY_ISO
): number {
  if (task.status === "Done") return 0;
  const effectiveDue = getEffectiveDueDate(task);
  const dueMs = parseIsoUtcMs(effectiveDue);
  const todayMs = parseIsoUtcMs(todayIso);
  if (dueMs === null || todayMs === null) return 0;
  const diff = Math.floor((todayMs - dueMs) / MS_PER_DAY);
  return diff > 0 ? diff : 0;
}

export function isTaskOverdue(
  task: Pick<TaskRecord, "status" | "start_date" | "due_date">,
  todayIso: string = TASK_TODAY_ISO
): boolean {
  return getTaskOverdueDays(task, todayIso) > 0;
}
