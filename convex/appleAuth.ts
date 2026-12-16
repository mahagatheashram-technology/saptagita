import { ConvexError, v } from "convex/values";
import { action } from "./_generated/server";
import {
  readAppleRevocationConfig,
  revokeAppleAuthorizationCode,
} from "./appleTokenRevocation";

/**
 * Revokes the caller's Sign in with Apple authorization during account
 * deletion. The authorization code is single-use, expires after five minutes
 * and is only obtainable by the signed-in Apple Account on the device, so it
 * cannot be used to revoke another person's authorization.
 *
 * Never throws for Apple-side problems: deletion must stay possible even if
 * the key is missing or Apple is unavailable. The client logs the status.
 */
export const revokeSignInWithApple = action({
  args: { authorizationCode: v.string() },
  returns: v.object({
    status: v.union(
      v.literal("revoked"),
      v.literal("not_configured"),
      v.literal("failed")
    ),
    reason: v.optional(v.string()),
  }),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError({
        code: "UNAUTHENTICATED",
        message: "Authentication is required.",
      });
    }
    if (args.authorizationCode.length > 4096) {
      return { status: "failed" as const, reason: "invalid_authorization_code" };
    }

    try {
      const result = await revokeAppleAuthorizationCode({
        config: readAppleRevocationConfig(process.env),
        authorizationCode: args.authorizationCode,
        fetchImpl: fetch,
      });
      if (result.status !== "revoked") {
        console.warn("Sign in with Apple revocation incomplete", result);
      }
      return result;
    } catch (error) {
      console.error("Sign in with Apple revocation failed", error);
      return { status: "failed" as const, reason: "network" };
    }
  },
});
