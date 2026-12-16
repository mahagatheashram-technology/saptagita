import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { ConvexError } from "convex/values";
import type { FunctionReturnType } from "convex/server";
import { Id } from "@/convex/_generated/dataModel";
import { reconcileDailyReminder } from "@/lib/notifications";
import { getLocalDateString } from "@/convex/streakMath";
import { getRestoredDatesBefore } from "@/lib/streakRestore";

type TodayReading = FunctionReturnType<typeof api.dailySets.getTodaySet> & {
  /** Missed days today's first verse restored (stored as `frozenDates`). */
  restoredDates: string[];
  perfectBonusEarned: boolean;
};

const NO_DATES: string[] = [];

export function useTodayReading(userId: Id<"users"> | null, timezone = "UTC") {
  const [isInitialized, setIsInitialized] = useState(false);
  const [streakInfo, setStreakInfo] = useState<{
    currentStreak: number;
    longestStreak: number;
    isNewRecord: boolean;
  }>({
    currentStreak: 0,
    longestStreak: 0,
    isNewRecord: false,
  });
  
  const getTodaySet = useMutation(api.dailySets.getTodaySet);
  const markVerseRead = useMutation(api.dailySets.markVerseRead);
  const checkStreak = useMutation(api.streaks.checkAndUpdateStreak);
  const userState = useQuery(
    api.users.getUserState,
    userId ? { userId } : "skip"
  );
  
  // Fetch streak data
  const streak = useQuery(
    api.streaks.getStreak,
    userId ? { userId } : "skip"
  );
  
  const [todayData, setTodayData] = useState<TodayReading | null>(null);

  const refreshToday = useCallback(() => {
    setIsInitialized(false);
    setTodayData(null);
    setStreakInfo((prev) => ({ ...prev, isNewRecord: false }));
  }, []);

  // Keep the record celebration for the rest of today's set.
  useEffect(() => {
    if (streak) {
      setStreakInfo((prev) => ({
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
        isNewRecord: prev.isNewRecord,
      }));
    }
  }, [streak]);

  // Initialize today's set
  useEffect(() => {
    if (!userId) {
      setIsInitialized(false);
      setTodayData(null);
      setStreakInfo({
        currentStreak: 0,
        longestStreak: 0,
        isNewRecord: false,
      });
      return;
    }

    if (!isInitialized) {
      let active = true;
      getTodaySet({ userId })
        .then((data) => {
          if (!active) return;
          setTodayData({
            ...data,
            restoredDates: data.dailySet?.frozenDates ?? [],
            perfectBonusEarned: false,
          });
          setIsInitialized(true);
          setStreakInfo((prev) => ({ ...prev, isNewRecord: false }));
        })
        .catch((error) => {
          console.error("Failed to get today set:", error);
        });
      checkStreak({ userId }).catch(console.error);
      return () => {
        active = false;
      };
    }
  }, [userId, isInitialized, getTodaySet, checkStreak]);

  useEffect(() => {
    if (!userId || !userState) return;
    if (isInitialized && !userState.currentDailySetId) {
      refreshToday();
    }
  }, [userId, userState?.currentDailySetId, isInitialized, refreshToday]);

  const localDate = todayData?.dailySet?.localDate;
  useEffect(() => {
    if (!localDate) return;
    const checkDate = () => {
      if (getLocalDateString(timezone) !== localDate) refreshToday();
    };
    checkDate();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") checkDate();
    });
    const timer = setInterval(checkDate, 60_000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [localDate, timezone, refreshToday]);

  // Calculate current index based on read verses
  const currentIndex = todayData?.readVerseIds.length ?? 0;

  // Mark verse as read
  const handleSwipeRight = useCallback(async () => {
    if (!userId || !todayData?.dailySet || !todayData.verses[currentIndex]) {
      return;
    }

    const verseToMark = todayData.verses[currentIndex];
    
    try {
      const result = await markVerseRead({
        userId,
        dailySetId: todayData.dailySet._id,
        verseId: verseToMark._id,
      });

      if (result?.alreadyRead) {
        return;
      }

      const streakUpdate = result.streakUpdate;
      setTodayData((prev) => {
        if (!prev || prev.dailySet?._id !== todayData.dailySet?._id) return prev;
        return {
          ...prev,
          readVerseIds: [...prev.readVerseIds, verseToMark._id],
          isComplete: result.isComplete,
          restoredDates: streakUpdate?.freezesUsed
            ? getRestoredDatesBefore(prev.dailySet?.localDate ?? "", streakUpdate.freezesUsed)
            : prev.restoredDates,
          perfectBonusEarned: streakUpdate?.perfectBonusEarned ?? prev.perfectBonusEarned,
        };
      });

      if (streakUpdate) {
        setStreakInfo((prev) => ({
          currentStreak: streakUpdate.currentStreak,
          longestStreak: streakUpdate.longestStreak,
          isNewRecord: prev.isNewRecord || streakUpdate.isNewRecord,
        }));
      }

      if (result?.isComplete) {
        reconcileDailyReminder({
          completedLocalDate: result.completedLocalDate,
        }).catch((error) => {
          console.log("Failed to reconcile reminder after completion", error);
        });
      }
    } catch (error) {
      if (error instanceof ConvexError && error.data === "DAILY_SET_EXPIRED") {
        refreshToday();
        return;
      }
      console.error("Failed to mark verse as read:", error);
    }
  }, [userId, todayData, currentIndex, markVerseRead, refreshToday]);

  return {
    verses: todayData?.verses ?? [],
    currentIndex,
    isComplete: todayData?.isComplete ?? false,
    isLoading: !isInitialized,
    handleSwipeRight,
    dailySetId: todayData?.dailySet?._id,
    currentStreak: streakInfo.currentStreak,
    longestStreak: streakInfo.longestStreak,
    isNewRecord: streakInfo.isNewRecord,
    restoredDates: todayData?.restoredDates ?? NO_DATES,
    perfectBonusEarned: todayData?.perfectBonusEarned ?? false,
  };
}
