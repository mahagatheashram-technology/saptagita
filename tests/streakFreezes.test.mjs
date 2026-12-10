import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { getFunctionName } from "convex/server";
import "tsx/cjs";

const require = createRequire(import.meta.url);
const { getReadingHistory, markVerseRead } = require("../convex/dailySets.ts");
const streaks = require("../convex/streaks.ts");

function readingJourney(t, streak = {}) {
  const user = { _id: "reader", authId: "reader-auth", timezone: "America/New_York" };
  const args = { userId: user._id };
  const tables = {
    users: [user],
    streaks: [{
      ...args,
      _id: "streak",
      currentStreak: 0,
      longestStreak: 0,
      lastCompletedLocalDate: "",
      ...streak,
    }],
    userState: [{ ...args, _id: "state", sequentialPointer: 0 }],
    dailySets: [],
    readEvents: [],
    dailyReaderCounts: [],
    systemMetadata: [],
  };
  const ctx = {
    auth: { getUserIdentity: async () => ({ subject: user.authId }) },
    db: {
      query: (table) => ({
        withIndex: (_name, select) => {
          let matches = tables[table];
          const range = {
            eq(field, value) { matches = matches.filter((row) => row[field] === value); return range; },
            gt(field, value) { matches = matches.filter((row) => row[field] > value); return range; },
            gte(field, value) { matches = matches.filter((row) => row[field] >= value); return range; },
            lte(field, value) { matches = matches.filter((row) => row[field] <= value); return range; },
          };
          select(range);
          return {
            first: async () => matches[0] ?? null,
            unique: async () => {
              assert.ok(matches.length <= 1);
              return matches[0] ?? null;
            },
            collect: async () => matches,
          };
        },
      }),
      get: async (id) => Object.values(tables).flat().find((row) => row._id === id) ?? null,
      patch: async (id, patch) => {
        const row = await ctx.db.get(id);
        assert.ok(row);
        Object.assign(row, patch);
      },
      insert: async (table, row) => {
        const id = `${table}-${tables[table].length}`;
        tables[table].push({ _id: id, ...row });
        return id;
      },
    },
    runMutation: (ref, input) => streaks[getFunctionName(ref).split(":")[1]]._handler(ctx, input),
  };

  t.mock.timers.enable({ apis: ["Date"] });
  function goToDay(day) {
    const localDate = `2026-12-${String(day).padStart(2, "0")}`;
    t.mock.timers.setTime(Date.parse(`${localDate}T17:00:00Z`));
    return localDate;
  }

  function read(day, verse = 1) {
    const localDate = goToDay(day);
    const dailySetId = `set-${day}`;
    if (!tables.dailySets.some((set) => set._id === dailySetId)) {
      tables.dailySets.push({
        _id: dailySetId,
        ...args,
        localDate,
        verseIds: Array.from({ length: 7 }, (_, index) => `verse-${index + 1}`),
        completedAt: null,
      });
    }
    return markVerseRead._handler(ctx, { ...args, dailySetId, verseId: `verse-${verse}` });
  }

  return {
    goToDay,
    read,
    readCachedSet: (day, verse) => markVerseRead._handler(ctx, {
      ...args, dailySetId: `set-${day}`, verseId: `verse-${verse}`,
    }),
    check: () => streaks.checkAndUpdateStreak._handler(ctx, args),
    stats: () => streaks.getStreakStats._handler(ctx, args),
    history: (days = 90) => getReadingHistory._handler(ctx, { ...args, days }),
  };
}

test("14 reading days can bridge two misses and the next uncovered miss resets the streak", async (t) => {
  const journey = readingJourney(t);
  journey.goToDay(1);
  assert.equal((await journey.stats()).freezeState.balance, 0);

  for (let day = 1; day <= 14; day++) {
    await journey.read(day);
    if (day === 1) assert.equal((await journey.stats()).freezeState.balance, 1);
    if (day === 7) assert.equal((await journey.stats()).freezeState.balance, 2);
  }
  journey.goToDay(17);
  assert.equal((await journey.check()).currentStreak, 14);
  assert.equal((await journey.stats()).freezeState.balance, 2);
  assert.deepEqual((await journey.history()).frozenDates, []);

  const result = await journey.read(17);
  assert.equal(result.streakUpdate.currentStreak, 15);
  assert.equal(result.streakUpdate.freezesUsed, 2);
  assert.equal((await journey.read(17)).alreadyRead, true);
  assert.deepEqual(await journey.stats(), {
    currentStreak: 15,
    longestStreak: 15,
    perfectDays: 0,
    readDays: 15,
    freezeState: { balance: 0, readingDaysTowardFreeze: 1, perfectDaysTowardFreeze: 0 },
  });
  const history = await journey.history(3);
  assert.deepEqual(history.readDates, ["2026-12-17"]);
  assert.deepEqual(history.frozenDates, ["2026-12-15", "2026-12-16"]);
  assert.deepEqual(history.perfectDates, []);

  journey.goToDay(19);
  assert.equal((await journey.check()).currentStreak, 0);
  assert.equal((await journey.read(19)).streakUpdate.currentStreak, 1);
  assert.equal((await journey.stats()).freezeState.readingDaysTowardFreeze, 2);
});

test("a three-day gap keeps both freezes and expired sets cannot add retroactive reads", async (t) => {
  const journey = readingJourney(t);
  for (let day = 1; day <= 14; day++) await journey.read(day);

  journey.goToDay(18);
  await assert.rejects(journey.readCachedSet(14, 2), { data: "DAILY_SET_EXPIRED" });
  assert.equal((await journey.check()).needsReset, true);
  const result = await journey.read(18);
  assert.equal(result.streakUpdate.currentStreak, 1);
  assert.equal(result.streakUpdate.freezesUsed, 0);
  assert.equal((await journey.stats()).freezeState.balance, 2);
  assert.deepEqual((await journey.history()).frozenDates, []);
});

test("legacy readers get a starter, and nonoverlapping Perfect Day trios fill the balance to four", async (t) => {
  const journey = readingJourney(t, {
    currentStreak: 14,
    longestStreak: 14,
    lastCompletedLocalDate: "2026-12-01",
  });
  journey.goToDay(2);
  assert.equal((await journey.stats()).freezeState.balance, 1);
  assert.equal((await journey.stats()).freezeState.perfectDaysTowardFreeze, 0);

  for (let day = 2; day <= 14; day++) {
    for (let verse = 1; verse <= 6; verse++) {
      const result = await journey.read(day, verse);
      assert.equal(result.isComplete, false);
    }
    const result = await journey.read(day, 7);
    const bonusDays = [4, 7, 10];
    assert.equal(result.streakUpdate.perfectBonusEarned, bonusDays.includes(day));
    assert.equal((await journey.read(day, 7)).alreadyRead, true);
    const expectedBalance = 1 + bonusDays.filter((bonusDay) => bonusDay <= day).length;
    assert.equal((await journey.stats()).freezeState.balance, expectedBalance);
  }
  assert.equal((await journey.stats()).perfectDays, 13);
  assert.equal((await journey.stats()).freezeState.perfectDaysTowardFreeze, 1);
});

test("a frozen date preserves the reading streak and breaks Perfect Day bonus progress", async (t) => {
  const journey = readingJourney(t);
  for (const day of [1, 2, 4]) {
    for (let verse = 1; verse <= 7; verse++) await journey.read(day, verse);
  }
  const stats = await journey.stats();
  assert.equal(stats.currentStreak, 3);
  assert.deepEqual(stats.freezeState, {
    balance: 0, readingDaysTowardFreeze: 3, perfectDaysTowardFreeze: 1,
  });
  assert.deepEqual(await journey.history(2), {
    readDates: ["2026-12-04"],
    perfectDates: ["2026-12-04"],
    frozenDates: ["2026-12-03"],
  });
});
