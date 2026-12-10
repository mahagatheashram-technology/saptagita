import { View, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { status } from "@/constants/Colors";
import {
  PERFECT_DAYS_PER_FREEZE,
  READING_DAYS_PER_FREEZE,
  REGULAR_FREEZE_LIMIT,
  TOTAL_FREEZE_LIMIT,
} from "@/convex/streakMath";

interface StreakStatsCardProps {
  currentStreak: number;
  longestStreak: number;
  perfectDays: number;
  readDays?: number;
  freezeState?: {
    balance: number;
    readingDaysTowardFreeze: number;
    perfectDaysTowardFreeze: number;
  };
}

// "Perfect" means the same thing as a green day on the Reading Calendar — all
// 7 verses read. It used to render gold here, which put a gold swatch directly
// above a legend where yellow means "Started", i.e. the opposite. Gold-for-
// perfect is exactly the encoding that tested badly on the calendar, so this
// box now matches status.complete. Keep the two in sync.
function StatBox({
  label,
  value,
  tone,
  note,
}: {
  label: string;
  value: number;
  tone?: "primary" | "complete";
  /** Small qualifier under the value, e.g. the period a stat is counted over. */
  note?: string;
}) {
  const isPrimary = tone === "primary";
  const isComplete = tone === "complete";
  return (
    <View
      className={`flex-1 rounded-lg p-3 ${
        isComplete
          ? "bg-[#F0FDF4] border border-[#BBF7D0]"
          : isPrimary
          ? "bg-[#FFF7ED] border border-primary/20"
          : "bg-sand-50"
      }`}
    >
      <Text
        className={`text-xs font-semibold ${
          isComplete
            ? "text-status-complete"
            : isPrimary
            ? "text-primary"
            : "text-textSecondary"
        }`}
      >
        {label}
      </Text>
      <Text className="text-lg font-bold text-textPrimary">
        {value} days
      </Text>
      {note ? (
        <Text className="text-[10px] text-textSecondary/70 mt-0.5">{note}</Text>
      ) : null}
    </View>
  );
}

export function StreakStatsCard({
  currentStreak,
  longestStreak,
  perfectDays,
  readDays,
  freezeState,
}: StreakStatsCardProps) {
  return (
    <View className="bg-surface rounded-2xl p-4 shadow-sm">
      <Text className="text-lg font-semibold text-secondary mb-3">
        Streak Stats
      </Text>
      <View className="flex-row gap-2">
        <StatBox label="🔥 Current" value={currentStreak} tone="primary" />
        <StatBox label="🏆 Longest" value={longestStreak} />
        {/* Counted over all time, unlike the calendar below, which paints only
            the last 12 weeks. The note makes that difference explicit. */}
        <StatBox
          label="⭐ Perfect"
          value={perfectDays}
          tone="complete"
          note="All-time"
        />
      </View>
      {freezeState && (
        <View className="mt-3 rounded-xl border border-sky-200 bg-sky-50 p-3">
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <Ionicons name="snow-outline" size={18} color={status.frozenInk} />
              <Text className="text-sm font-semibold text-secondary">Streak freezes</Text>
            </View>
            <Text className="text-sm font-bold text-sky-800" accessibilityLiveRegion="polite">
              {freezeState.balance} available
            </Text>
          </View>
          <Text className="mt-2 text-xs leading-5 text-slate-700">
            {readDays === 0 && freezeState.balance === 0
              ? "Read your first daily verse to get a free freeze."
              : "Freezes apply automatically when you return and have enough to cover every missed day."}
          </Text>
          <View className="mt-2 gap-1 border-t border-sky-200 pt-2">
            <Text className="text-xs leading-5 text-slate-700">
              <Text className="font-semibold">{freezeState.readingDaysTowardFreeze}/{READING_DAYS_PER_FREEZE} reading days</Text>
              {` · Earn a freeze up to a balance of ${REGULAR_FREEZE_LIMIT}`}
            </Text>
            <Text className="text-xs leading-5 text-slate-700">
              <Text className="font-semibold">{freezeState.perfectDaysTowardFreeze}/{PERFECT_DAYS_PER_FREEZE} Perfect Days in a row</Text>
              {` · Earn a bonus up to a balance of ${TOTAL_FREEZE_LIMIT}`}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}
