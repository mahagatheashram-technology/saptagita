import { View, Text } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { restore } from "@/constants/Colors";
import { describeReturn } from "@/lib/streakRestore";

interface RestoreWelcomeBannerProps {
  /** Missed days that today's first verse restored. */
  restoredDates: string[];
  streak: number;
}

// Shown once, between the header and the verse, right after the first verse of
// a return. It only informs: restores apply automatically, so there is no action.
export function RestoreWelcomeBanner({ restoredDates, streak }: RestoreWelcomeBannerProps) {
  if (restoredDates.length === 0) return null;
  return (
    <View
      className="mx-5 mb-3 flex-row items-center rounded-2xl border border-restore-border bg-restore-tint px-3.5 py-3"
      style={{ gap: 12 }}
      accessible
      accessibilityLiveRegion="polite"
    >
      <View className="h-[38px] w-[38px] items-center justify-center rounded-full bg-restore-icon">
        <MaterialCommunityIcons name="restore" size={20} color={restore.solid} />
      </View>
      <View className="flex-1">
        <Text className="text-[15px] font-bold text-secondary">Welcome back</Text>
        <Text className="text-[12.5px] leading-5 text-restore">
          {describeReturn(restoredDates, streak)}
        </Text>
      </View>
    </View>
  );
}
