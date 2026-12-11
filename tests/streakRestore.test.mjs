import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  describeReturn,
  formatRestoredDates,
  getLatestRestoreRun,
  getRestoredDatesBefore,
  getRestoreSlots,
  isRecentRestore,
} from "../lib/streakRestore.ts";

test("restored dates are the missed days right before the return", () => {
  assert.deepEqual(getRestoredDatesBefore("2026-12-11", 2), ["2026-12-09", "2026-12-10"]);
  assert.deepEqual(getRestoredDatesBefore("2026-03-01", 1), ["2026-02-28"]);
  assert.deepEqual(getRestoredDatesBefore("2026-12-11", 0), []);
});

test("restored dates read naturally and name the month only when it changes", () => {
  assert.equal(formatRestoredDates(["2026-12-09"]), "Dec 9");
  assert.equal(formatRestoredDates(["2026-12-10", "2026-12-09"]), "Dec 9 & 10");
  assert.equal(formatRestoredDates(["2026-12-08", "2026-12-09", "2026-12-10"]), "Dec 8, 9 & 10");
  assert.equal(formatRestoredDates(["2026-11-30", "2026-12-01"]), "Nov 30 & Dec 1");
  assert.equal(formatRestoredDates([]), "");
});

test("the recap uses only the latest run of restored days", () => {
  assert.deepEqual(
    getLatestRestoreRun(["2026-11-02", "2026-12-09", "2026-12-10"]),
    ["2026-12-09", "2026-12-10"],
  );
  assert.deepEqual(getLatestRestoreRun([]), []);
  assert.equal(isRecentRestore("2026-12-10", "2026-12-11"), true);
  assert.equal(isRecentRestore("2026-12-01", "2026-12-11"), false);
  assert.equal(isRecentRestore(undefined, "2026-12-11"), false);
});

test("slots fill reading rewards first, then bonuses, within the caps", () => {
  assert.deepEqual(getRestoreSlots(0, 2, 4), { regular: [false, false], bonus: [false, false] });
  assert.deepEqual(getRestoreSlots(1, 2, 4), { regular: [true, false], bonus: [false, false] });
  assert.deepEqual(getRestoreSlots(3, 2, 4), { regular: [true, true], bonus: [true, false] });
  assert.deepEqual(getRestoreSlots(9, 2, 4), { regular: [true, true], bonus: [true, true] });
});

test("the welcome-back message names the days and the continuing streak", () => {
  assert.equal(
    describeReturn(["2026-12-09", "2026-12-10"], 15),
    "Two restores covered Dec 9 & 10, so your streak continues at 15 days.",
  );
  assert.equal(
    describeReturn(["2026-12-10"], 1),
    "A restore covered Dec 10, so your streak continues at 1 day.",
  );
});

test("user-facing streak copy never says freeze or frozen", async () => {
  const files = [
    "../components/profile/StreakRestoreCard.tsx",
    "../components/profile/StreakStatsCard.tsx",
    "../components/profile/ReadingCalendar.tsx",
    "../components/today/TodayHeader.tsx",
    "../components/today/RestoreWelcomeBanner.tsx",
    "../components/today/CompletionScreen.tsx",
    "../lib/streakRestore.ts",
  ];
  for (const file of files) {
    const source = await readFile(new URL(file, import.meta.url), "utf8");
    // String literals, template text and JSX text. Code identifiers such as
    // `freezeState` (the backend's name) are allowed.
    const visible = source
      .split("\n")
      .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
      .join("\n")
      .match(/"[^"\n]*"|`[^`]*`|>[^<>{}]*</g) ?? [];
    for (const text of visible) {
      assert.doesNotMatch(text, /\bfreez|\bfrozen/i, `${file}: ${text}`);
    }
  }
});
