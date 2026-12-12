import { View, Text } from "react-native";
import { restore, sand, status } from "@/constants/Colors";
import { getLocalDateString } from "@/convex/streakMath";

interface ReadingCalendarProps {
  readDates: string[];
  perfectDates: string[];
  /** Missed days covered by a Streak Restore (`getReadingHistory.frozenDates`). */
  restoredDates: string[];
  timezone?: string | null;
}

function formatMonthLabel(date: Date) {
  return date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
}

const CELL_SIZE = 22;
const CELL_GAP = 4;
const WEEKS_SHOWN = 12;

// Reading-state encoding. These are intentionally NOT part of the app's warm
// palette and must not be retinted to match it. An earlier version used gold
// for "perfect" and green for "read at least one", which readers misread; the
// app moved to a universal traffic-light scale instead:
//   yellow = started (some of today's 7 read)
//   green  = complete (all 7 read)
// `StreakStatsCard`'s "Perfect" box mirrors PERFECT_GREEN — keep them in sync.
// Restored days use the Streak Restore ink: a day the streak kept, but that
// wasn't read, so it must not look like any reading state.
const PERFECT_GREEN = status.complete; // #16A34A
const READ_YELLOW = status.partial; // #FACC15
const MISSED_GREY = status.missed; // #CBD5E1
const RESTORED_INK = restore.solid;
const TODAY_RING = status.today; // #F97316

const dayStates = {
  perfect: { backgroundColor: PERFECT_GREEN, color: "#FFFFFF", label: "Perfect Day" },
  read: { backgroundColor: READ_YELLOW, color: "#3D3000", label: "Started" },
  restored: { backgroundColor: RESTORED_INK, color: "#FFFFFF", label: "Restored" },
  missed: { backgroundColor: MISSED_GREY, color: "#1F2937", label: "Missed" },
  today: { backgroundColor: sand[50], color: "#1F2937", label: "Today" },
  future: { backgroundColor: sand[50], color: "#1F2937", label: "Upcoming" },
};

// First day rendered by the 12-week grid (the Sunday WEEKS_SHOWN-1 weeks back).
function getCalendarStartDate(localToday: string): Date {
  // Treat the local date as a calendar label so offsets never cross a DST hour.
  const today = new Date(`${localToday}T00:00:00Z`);
  const startDate = new Date(today);
  const daysFromStart = (WEEKS_SHOWN - 1) * 7 + today.getUTCDay();
  startDate.setUTCDate(today.getUTCDate() - daysFromStart);
  return startDate;
}

// Earliest local date (YYYY-MM-DD) visible on the calendar.
export function getCalendarWindowStart(timezone?: string | null): string {
  const resolvedTimezone =
    timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const today = getLocalDateString(resolvedTimezone);
  return getCalendarStartDate(today).toISOString().slice(0, 10);
}

export function ReadingCalendar({
  readDates,
  perfectDates,
  restoredDates,
  timezone,
}: ReadingCalendarProps) {
  const resolvedTimezone =
    timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const readSet = new Set(readDates);
  const perfectSet = new Set(perfectDates);
  const restoredSet = new Set(restoredDates);
  const todayString = getLocalDateString(resolvedTimezone);
  const startDate = getCalendarStartDate(todayString);

  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, weekIndex) => {
    return Array.from({ length: 7 }, (_, dayIndex) => {
      const date = new Date(startDate);
      date.setUTCDate(startDate.getUTCDate() + weekIndex * 7 + dayIndex);
      const localDate = date.toISOString().slice(0, 10);
      return { localDate, date };
    });
  });

  const monthLabels = weeks.map(([firstDay]) => formatMonthLabel(firstDay.date));

  return (
    <View className="bg-surface rounded-2xl p-4 shadow-sm">
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-lg font-semibold text-secondary">
          Reading Calendar
        </Text>
        <Text className="text-xs text-textSecondary">Last 12 weeks</Text>
      </View>

      <View
        className="flex-row self-center w-full"
        style={{ maxWidth: WEEKS_SHOWN * CELL_SIZE + (WEEKS_SHOWN - 1) * CELL_GAP, gap: CELL_GAP }}
      >
        {weeks.map((week, weekIndex) => (
          <View key={week[0].localDate} className="flex-1" style={{ gap: CELL_GAP, minWidth: 0 }}>
            <Text className="mb-1 text-center text-[10px] text-textSecondary" numberOfLines={1}>
              {monthLabels[weekIndex] !== monthLabels[weekIndex - 1]
                ? monthLabels[weekIndex]
                : " "}
            </Text>
            {week.map((day) => {
              const isToday = day.localDate === todayString;
              const state =
                day.localDate > todayString ? dayStates.future :
                perfectSet.has(day.localDate) ? dayStates.perfect :
                readSet.has(day.localDate) ? dayStates.read :
                restoredSet.has(day.localDate) ? dayStates.restored :
                isToday ? dayStates.today : dayStates.missed;

              return (
                <View
                  key={day.localDate}
                  accessible
                  accessibilityLabel={`${day.localDate}, ${state.label}`}
                  className="items-center justify-center"
                  style={{
                    aspectRatio: 1,
                    borderRadius: 8,
                    borderWidth: isToday ? 2 : 0,
                    borderColor: TODAY_RING,
                    backgroundColor: state.backgroundColor,
                  }}
                >
                  <Text
                    className="text-[10px] font-semibold"
                    allowFontScaling={false}
                    style={{ color: state.color }}
                  >
                    {day.date.getUTCDate()}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <View className="mt-3 flex-row flex-wrap items-center gap-x-3 gap-y-2">
        <LegendSwatch color={PERFECT_GREEN} label="All 7 read" />
        <LegendSwatch color={READ_YELLOW} label="Started" />
        <LegendSwatch color={RESTORED_INK} label="Restored" />
        <LegendSwatch color={MISSED_GREY} label="Missed" />
        <LegendSwatch color={TODAY_RING} label="Today" outlined />
      </View>
    </View>
  );
}

function LegendSwatch({
  color,
  label,
  outlined = false,
}: {
  color: string;
  label: string;
  outlined?: boolean;
}) {
  return (
    <View className="flex-row items-center">
      <View
        style={{
          height: 14,
          width: 14,
          borderRadius: 6,
          backgroundColor: outlined ? "transparent" : color,
          borderColor: color,
          borderWidth: 1.5,
          marginRight: 6,
        }}
      />
      <Text className="text-[11px] text-textSecondary">{label}</Text>
    </View>
  );
}
