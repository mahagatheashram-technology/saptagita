import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { streakFreezeStateValidator } from "./validators";

export default defineSchema({
  verses: defineTable({
    chapterNumber: v.number(),
    verseNumber: v.number(),
    sanskritDevanagari: v.string(),
    sanskritTelugu: v.optional(v.string()),
    transliteration: v.string(),
    translationEnglish: v.string(),
    sourceKey: v.string(),
  }).index("byChapterVerse", ["chapterNumber", "verseNumber"]),
  users: defineTable({
    authId: v.string(),
    displayName: v.string(),
    avatarUrl: v.string(),
    timezone: v.string(),
    createdAt: v.number(),
    discoverable: v.optional(v.boolean()),
  })
    .index("byAuthId", ["authId"])
    .searchIndex("search_display_name", { searchField: "displayName" }),
  // A durable marker prevents the normal Clerk -> Convex sync from recreating
  // app data if Clerk identity deletion needs to be retried.
  accountDeletionRequests: defineTable({
    // Keep only a one-way digest, not the raw Clerk user ID.
    authIdHash: v.string(),
    requestedAt: v.number(),
    appDataDeletedAt: v.number(),
  }).index("by_auth_id_hash", ["authIdHash"]),
  systemMetadata: defineTable({
    key: v.string(),
    ready: v.boolean(),
    completedAt: v.optional(v.number()),
    cursor: v.optional(v.string()),
    maxNodeSize: v.optional(v.number()),
  }).index("by_key", ["key"]),
  userState: defineTable({
    userId: v.id("users"),
    mode: v.string(), // "sequential" | "random" | etc.
    sequentialPointer: v.number(),
    lastDailyDate: v.string(), // YYYY-MM-DD format
    currentDailySetId: v.union(v.id("dailySets"), v.null()),
    reminderTime: v.optional(v.string()), // "HH:mm" 24h
    scriptPreference: v.optional(
      v.union(v.literal("devanagari"), v.literal("telugu"))
    ),
    sequenceInitialized: v.optional(v.boolean()),
    todayGestureCoachSeenAt: v.optional(v.number()),
    lastReaderCountedLocalDate: v.optional(v.string()),
  })
    .index("byUser", ["userId"]),
  dailyReaderCounts: defineTable({
    localDate: v.string(),
    shard: v.number(),
    count: v.number(),
  })
    .index("by_date", ["localDate"])
    .index("by_date_shard", ["localDate", "shard"]),
  dailySets: defineTable({
    userId: v.id("users"),
    localDate: v.string(), // YYYY-MM-DD format
    verseIds: v.array(v.id("verses")),
    createdAt: v.number(),
    completedAt: v.union(v.number(), v.null()),
    // Up to four missed dates covered when the reader returned to this set.
    frozenDates: v.optional(v.array(v.string())),
  })
    .index("byUser", ["userId"])
    .index("byUserAndDate", ["userId", "localDate"])
    .index("byUserAndCompletedAt", ["userId", "completedAt"]),
  readEvents: defineTable({
    userId: v.id("users"),
    dailySetId: v.id("dailySets"),
    verseId: v.id("verses"),
    readAt: v.number(),
    kind: v.optional(v.union(v.literal("sequence"), v.literal("reread"))),
  })
    .index("by_user", ["userId"])
    .index("by_user_kind", ["userId", "kind"])
    .index("by_dailySet", ["dailySetId"])
    .index("by_dailySet_kind", ["dailySetId", "kind"])
    .index("by_dailySet_verse_kind", ["dailySetId", "verseId", "kind"]),
  streaks: defineTable({
    userId: v.id("users"),
    currentStreak: v.number(),
    longestStreak: v.number(),
    lastCompletedLocalDate: v.string(), // YYYY-MM-DD format
    lastReadLocalDate: v.optional(v.string()),
    freezeState: v.optional(streakFreezeStateValidator),
    updatedAt: v.number(),
  })
    .index("byUser", ["userId"])
    .index("byCurrentStreakAndLastCompletedDate", [
      "currentStreak",
      "lastCompletedLocalDate",
    ])
    .index("byCurrentStreakAndLastReadDate", [
      "currentStreak",
      "lastReadLocalDate",
    ]),
  bookmarkBuckets: defineTable({
    userId: v.id("users"),
    name: v.string(),
    isDefault: v.boolean(),
    createdAt: v.number(),
    icon: v.optional(v.string()),
  })
    .index("by_user", ["userId"])
    .index("by_user_name", ["userId", "name"]),
  bookmarks: defineTable({
    userId: v.id("users"),
    verseId: v.id("verses"),
    bucketId: v.id("bookmarkBuckets"),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_bucket", ["bucketId"])
    .index("by_user_verse", ["userId", "verseId"])
    .index("by_bucket_verse", ["bucketId", "verseId"]),
  communities: defineTable({
    name: v.string(),
    type: v.union(v.literal("public"), v.literal("private")),
    inviteCode: v.optional(v.string()),
    createdBy: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_inviteCode", ["inviteCode"])
    .index("by_type", ["type"]),
  communityMembers: defineTable({
    communityId: v.id("communities"),
    userId: v.id("users"),
    role: v.union(v.literal("owner"), v.literal("admin"), v.literal("member")),
    joinedAt: v.number(),
  })
    .index("by_community", ["communityId"])
    .index("by_user", ["userId"])
    .index("by_community_user", ["communityId", "userId"]),
  activeCommunity: defineTable({
    userId: v.id("users"),
    communityId: v.id("communities"),
  })
    .index("by_user", ["userId"])
    .index("by_community", ["communityId"]),
});
