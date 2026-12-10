export function getLocalDateString(timezone: string, date = new Date()): string {
  const options = {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  } as const;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", options).formatToParts(date);
    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fall back to UTC for an unrecognized timezone.
  }
  return date.toISOString().slice(0, 10);
}

export function shiftLocalDate(localDate: string, days: number): string {
  const date = new Date(`${localDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().split("T")[0];
}

export function getPreviousLocalDate(localDate: string): string {
  return shiftLocalDate(localDate, -1);
}

export function getMissedReadingDays(lastReadDate: string, today: string) {
  const daysBetween =
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastReadDate}T00:00:00Z`)) /
    86_400_000;
  return Math.max(0, daysBetween - 1);
}

export const READING_DAYS_PER_FREEZE = 7;
export const PERFECT_DAYS_PER_FREEZE = 3;
export const REGULAR_FREEZE_LIMIT = 2;
export const TOTAL_FREEZE_LIMIT = 4;

type StreakFreezeState = {
  balance: number;
  readingDaysTowardFreeze: number;
  perfectDaysTowardFreeze: number;
};

type FreezeRecord = {
  freezeState?: StreakFreezeState;
  lastReadLocalDate?: string;
  lastCompletedLocalDate: string;
  longestStreak: number;
};

export function getLastReadDate(streak: FreezeRecord | null) {
  return streak?.lastReadLocalDate ?? streak?.lastCompletedLocalDate ?? "";
}

export function getFreezeState(streak: FreezeRecord | null): StreakFreezeState {
  // Existing readers receive their starter freeze without a history backfill.
  const hasRead = Boolean(getLastReadDate(streak) || streak?.longestStreak);
  return streak?.freezeState ?? {
    balance: hasRead ? 1 : 0,
    readingDaysTowardFreeze: 0,
    perfectDaysTowardFreeze: 0,
  };
}

export function recordFreezeReadingDay(
  state: StreakFreezeState,
  freezesUsed: number,
  isFirstReadingDay: boolean,
): StreakFreezeState {
  let balance = isFirstReadingDay ? 1 : state.balance - freezesUsed;
  const readingDaysTowardFreeze =
    (state.readingDaysTowardFreeze + 1) % READING_DAYS_PER_FREEZE;
  if (readingDaysTowardFreeze === 0 && balance < REGULAR_FREEZE_LIMIT) {
    balance += 1;
  }
  return { ...state, balance, readingDaysTowardFreeze };
}

export function recordFreezePerfectDay(
  state: StreakFreezeState,
  lastPerfectDate: string,
  localDate: string,
) {
  const previousProgress =
    lastPerfectDate === getPreviousLocalDate(localDate)
      ? state.perfectDaysTowardFreeze
      : 0;
  const perfectDaysTowardFreeze =
    (previousProgress + 1) % PERFECT_DAYS_PER_FREEZE;
  const bonusEarned =
    perfectDaysTowardFreeze === 0 && state.balance < TOTAL_FREEZE_LIMIT;
  return {
    freezeState: {
      ...state,
      balance: state.balance + Number(bonusEarned),
      perfectDaysTowardFreeze,
    },
    bonusEarned,
  };
}

export function calculateCompletionStreak(localDates: string[]): {
  currentStreak: number;
  longestStreak: number;
  lastCompletedLocalDate: string;
} {
  const dates = Array.from(new Set(localDates)).sort();
  if (dates.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      lastCompletedLocalDate: "",
    };
  }

  let run = 0;
  let longestStreak = 0;
  let previous = "";

  for (const date of dates) {
    run = previous && getPreviousLocalDate(date) === previous ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = date;
  }

  return {
    currentStreak: run,
    longestStreak,
    lastCompletedLocalDate: dates[dates.length - 1],
  };
}
