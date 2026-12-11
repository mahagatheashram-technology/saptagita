import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { restore, sand } from "@/constants/Colors";
import {
  getLocalDateString,
  PERFECT_DAYS_PER_FREEZE,
  READING_DAYS_PER_FREEZE,
  REGULAR_FREEZE_LIMIT,
  TOTAL_FREEZE_LIMIT,
} from "@/convex/streakMath";
import {
  formatRestoredDates,
  getLatestRestoreRun,
  getRestoreSlots,
  isRecentRestore,
} from "@/lib/streakRestore";

interface StreakRestoreCardProps {
  /** The backend's freeze state, shown to readers as restores. */
  restoreState: {
    balance: number;
    readingDaysTowardFreeze: number;
    perfectDaysTowardFreeze: number;
  };
  readDays?: number;
  /** Restored dates in the calendar window (`getReadingHistory.frozenDates`). */
  restoredDates: string[];
  timezone?: string | null;
}

const SLOT_SIZE = 28;

function Slot({ filled, bonus }: { filled: boolean; bonus: boolean }) {
  return (
    <View
      style={{
        width: SLOT_SIZE,
        height: SLOT_SIZE,
        borderRadius: SLOT_SIZE / 2,
        borderWidth: 2,
        borderStyle: bonus && !filled ? "dashed" : "solid",
        borderColor: filled ? restore.solid : restore.border,
        backgroundColor: filled ? restore.solid : sand[50],
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <MaterialCommunityIcons
        name="restore"
        size={15}
        color={filled ? "#FFFFFF" : restore.border}
      />
    </View>
  );
}

function Ticks({ total, filled }: { total: number; filled: number }) {
  return (
    <View className="flex-row" style={{ gap: 3 }}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          className="flex-1 rounded-full"
          style={{ height: 6, backgroundColor: i < filled ? restore.solid : sand[200] }}
        />
      ))}
    </View>
  );
}

export function StreakRestoreCard({
  restoreState,
  readDays,
  restoredDates,
  timezone,
}: StreakRestoreCardProps) {
  const { balance, readingDaysTowardFreeze, perfectDaysTowardFreeze } = restoreState;
  const slots = getRestoreSlots(balance, REGULAR_FREEZE_LIMIT, TOTAL_FREEZE_LIMIT);
  const today = getLocalDateString(
    timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  );
  const latestRun = getLatestRestoreRun(restoredDates);
  const showRecap = isRecentRestore(latestRun[latestRun.length - 1], today);
  const isNewReader = readDays === 0 && balance === 0;
  const readingDaysLeft = READING_DAYS_PER_FREEZE - readingDaysTowardFreeze;

  const [expanded, setExpanded] = useState(false);

  return (
    <View className="bg-surface rounded-2xl p-4 shadow-sm">
      {/* Closed: the balance at a glance. Open: progress and how restores work. */}
      <Pressable
        onPress={() => setExpanded((open) => !open)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`Streak Restore, ${balance} of ${TOTAL_FREEZE_LIMIT} available`}
        accessibilityHint={expanded ? "Hides restore details" : "Shows how restores are earned"}
        hitSlop={8}
        className="flex-row items-center"
      >
        <View className="flex-1">
          <Text className="text-lg font-semibold text-secondary">Streak Restore</Text>
          <Text className="text-sm font-bold text-restore" accessibilityLiveRegion="polite">
            {balance} available
          </Text>
        </View>
        <View className="flex-row items-center" style={{ gap: 5 }}>
          {slots.regular.map((filled, i) => (
            <Slot key={`r${i}`} filled={filled} bonus={false} />
          ))}
          <View className="mx-1 h-5 w-px bg-sand-200" />
          {slots.bonus.map((filled, i) => (
            <Slot key={`b${i}`} filled={filled} bonus />
          ))}
        </View>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={18}
          color={sand[500]}
          style={{ marginLeft: 10 }}
        />
      </Pressable>

      {showRecap && (
        <View className="mt-3 flex-row items-center rounded-xl bg-restore-tint px-3 py-2.5" style={{ gap: 10 }}>
          <MaterialCommunityIcons name="restore" size={18} color={restore.solid} />
          <Text className="flex-1 text-[12.5px] leading-5 text-restore">
            <Text className="font-bold text-restore-strong">
              {formatRestoredDates(latestRun)} restored.
            </Text>
            {" Your streak kept going when you came back."}
          </Text>
        </View>
      )}

      {expanded && (
        <Animated.View entering={FadeIn.duration(180)}>
          <View className="mt-4">
            <View className="mb-1.5 flex-row justify-between">
              <Text className="text-xs font-semibold text-textPrimary">Next restore</Text>
              <Text className="text-xs text-textSecondary">
                {balance >= REGULAR_FREEZE_LIMIT
                  ? "Reading slots full"
                  : `${readingDaysLeft} more reading ${readingDaysLeft === 1 ? "day" : "days"}`}
              </Text>
            </View>
            <Ticks total={READING_DAYS_PER_FREEZE} filled={readingDaysTowardFreeze} />
          </View>

          <View className="mt-3">
            <View className="mb-1.5 flex-row justify-between">
              <Text className="text-xs font-semibold text-textPrimary">Bonus restore</Text>
              <Text className="text-xs text-textSecondary">
                {balance >= TOTAL_FREEZE_LIMIT
                  ? "All slots full"
                  : `${PERFECT_DAYS_PER_FREEZE} Perfect Days in a row`}
              </Text>
            </View>
            <View style={{ maxWidth: 96 }}>
              <Ticks total={PERFECT_DAYS_PER_FREEZE} filled={perfectDaysTowardFreeze} />
            </View>
          </View>

          <Text className="mt-3 border-t border-sand-100 pt-2.5 text-[11px] leading-4 text-sand-600">
            {isNewReader
              ? "Read your first daily verse to earn your first restore."
              : `Restores fill missed days automatically when you return, if you have one for each missed day. Reading rewards cap at ${REGULAR_FREEZE_LIMIT}; Perfect Day bonuses raise the cap to ${TOTAL_FREEZE_LIMIT}.`}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}
