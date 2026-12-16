// Pure helpers for the Streak Restore UI.
//
// "Restore" is the only name readers see. The backend still stores the
// mechanic as freezes (`streak.freezeState`, `dailySet.frozenDates`). Keep that
// vocabulary out of user-facing copy.
//
// This module has no imports so node:test can load it directly.

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const DAY_MS = 86_400_000;

function toUtc(localDate: string) {
  return Date.parse(`${localDate}T00:00:00Z`);
}

function shift(localDate: string, days: number) {
  return new Date(toUtc(localDate) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The days a return restored: the `count` days immediately before `localDate`.
 * Mirrors how `updateStreakOnReadInternal` writes `dailySet.frozenDates`.
 */
export function getRestoredDatesBefore(localDate: string, count: number): string[] {
  if (!localDate || count <= 0) return [];
  return Array.from({ length: count }, (_, index) => shift(localDate, index - count));
}

/** The most recent run of consecutive restored days, oldest first. */
export function getLatestRestoreRun(dates: string[]): string[] {
  const sorted = Array.from(new Set(dates)).sort();
  if (sorted.length === 0) return [];
  const run = [sorted[sorted.length - 1]];
  for (let i = sorted.length - 2; i >= 0; i--) {
    if (shift(sorted[i], 1) !== run[0]) break;
    run.unshift(sorted[i]);
  }
  return run;
}

/**
 * "Dec 9", "Dec 9 & 10", "Dec 8, 9 & 10", "Nov 30 & Dec 1".
 * The month is named only where it changes.
 */
export function formatRestoredDates(dates: string[]): string {
  const sorted = Array.from(new Set(dates)).sort();
  let previousMonth = "";
  const parts = sorted.map((date) => {
    const month = MONTHS[Number(date.slice(5, 7)) - 1];
    const day = String(Number(date.slice(8, 10)));
    const label = month === previousMonth ? day : `${month} ${day}`;
    previousMonth = month;
    return label;
  });
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} & ${parts[parts.length - 1]}`;
}

/** Whether a restore ending on `lastRestoredDate` is recent enough to recap. */
export function isRecentRestore(
  lastRestoredDate: string | undefined,
  today: string,
  withinDays = 7,
): boolean {
  if (!lastRestoredDate) return false;
  const age = (toUtc(today) - toUtc(lastRestoredDate)) / DAY_MS;
  return age >= 0 && age <= withinDays;
}

/**
 * Fill restore slots left to right: reading slots first, then bonus slots.
 * The backend tracks a single balance, so this only shows how full each cap is.
 */
export function getRestoreSlots(
  balance: number,
  regularLimit: number,
  totalLimit: number,
): { regular: boolean[]; bonus: boolean[] } {
  const filled = Math.max(0, Math.min(balance, totalLimit));
  return {
    regular: Array.from({ length: regularLimit }, (_, i) => i < filled),
    bonus: Array.from({ length: totalLimit - regularLimit }, (_, i) => regularLimit + i < filled),
  };
}

const COUNT_WORDS = ["No", "One", "Two", "Three", "Four"];

/** "Two restores covered Dec 9 & 10, so your streak continues at 15 days." */
export function describeReturn(restoredDates: string[], streak: number): string {
  const count = restoredDates.length;
  const subject = count === 1
    ? "A restore"
    : `${COUNT_WORDS[count] ?? count} restores`;
  const days = `${streak} ${streak === 1 ? "day" : "days"}`;
  return `${subject} covered ${formatRestoredDates(restoredDates)}, so your streak continues at ${days}.`;
}
