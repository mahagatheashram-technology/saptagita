/**
 * Platform-neutral Sign in with Apple helpers.
 *
 * This module must stay free of React Native imports so the node test runner
 * can exercise it directly.
 */

export const APPLE_PRIVATE_RELAY_DOMAIN = "privaterelay.appleid.com";

/** Clerk's provider id for Apple external accounts. */
export const CLERK_APPLE_PROVIDER = "apple";

export type AppleSignInFailure =
  | { kind: "cancelled" }
  | { kind: "error"; title: string; message: string };

export interface AppleFullNameLike {
  givenName?: string | null;
  familyName?: string | null;
}

export interface ExternalAccountLike {
  provider?: string | null;
  providerUserId?: string | null;
}

function firstClerkError(error: unknown): {
  code?: string;
  message?: string;
  paramName?: string;
} {
  if (!error || typeof error !== "object") return {};
  const shaped = error as {
    code?: unknown;
    message?: unknown;
    errors?: Array<{
      code?: unknown;
      longMessage?: unknown;
      message?: unknown;
      meta?: { paramName?: unknown };
    }>;
  };
  const first = shaped.errors?.[0];
  const code = first?.code ?? shaped.code;
  const message = first?.longMessage ?? first?.message ?? shaped.message;
  const paramName = first?.meta?.paramName;
  return {
    code: typeof code === "string" ? code : undefined,
    message: typeof message === "string" ? message : undefined,
    paramName: typeof paramName === "string" ? paramName : undefined,
  };
}

const APPLE_UNAVAILABLE: AppleSignInFailure = {
  kind: "error",
  title: "Apple sign-in unavailable",
  message:
    "Sign in with Apple isn't available right now. Please continue with Google or email, or try again later.",
};

export function isAppleRequestCancelled(error: unknown): boolean {
  return firstClerkError(error).code === "ERR_REQUEST_CANCELED";
}

/**
 * Clerk rejects unknown or disabled sign-up attributes (for example first and
 * last name when that attribute is turned off) with a `form_param_*` code.
 */
export function isClerkParamRejection(error: unknown): boolean {
  const { code } = firstClerkError(error);
  return typeof code === "string" && code.startsWith("form_param_");
}

/**
 * Maps native Apple and Clerk failures to calm, actionable copy. A user who
 * closes the Apple sheet has made a choice, so cancellation is silent.
 */
export function describeAppleSignInError(error: unknown): AppleSignInFailure {
  const { code, message, paramName } = firstClerkError(error);

  // Clerk rejects the oauth_token_apple strategy when the Apple connection is
  // not enabled on the instance. That is configuration, not user error.
  if (
    code?.startsWith("form_param") &&
    (paramName === "strategy" || /\bstrategy\b/.test(message ?? ""))
  ) {
    console.warn(
      "[Apple sign-in] Clerk rejected oauth_token_apple: enable the Apple connection and register the iOS app in this Clerk instance."
    );
    return APPLE_UNAVAILABLE;
  }

  switch (code) {
    case "ERR_REQUEST_CANCELED":
      return { kind: "cancelled" };
    case "ERR_REQUEST_NOT_INTERACTIVE":
    case "ERR_REQUEST_NOT_HANDLED":
    case "ERR_REQUEST_UNKNOWN":
    case "ERR_REQUEST_FAILED":
    case "ERR_INVALID_RESPONSE":
      return {
        kind: "error",
        title: "Apple sign-in unavailable",
        message:
          "Apple couldn't complete the request. Make sure you're signed in to your Apple Account in Settings, then try again, or continue with Google or email.",
      };
    case "authorization_invalid":
    case "oauth_token_invalid":
    case "oauth_token_verification_failed":
    case "strategy_for_user_invalid":
      return APPLE_UNAVAILABLE;
    case "not_allowed_access":
    case "sign_up_restricted":
    case "not_allowed_to_sign_up":
      return {
        kind: "error",
        title: "Sign-up not available",
        message:
          "We couldn't create an account with this Apple Account. If you already read with Sapta Gita, sign in with the method you used before.",
      };
    case "too_many_requests":
    case "rate_limit_exceeded":
      return {
        kind: "error",
        title: "Too many attempts",
        message: "Please wait a moment and try again.",
      };
    case "network_error":
      return {
        kind: "error",
        title: "No connection",
        message: "Check your internet connection and try again.",
      };
  }

  if (message && /network|offline|internet/i.test(message)) {
    return {
      kind: "error",
      title: "No connection",
      message: "Check your internet connection and try again.",
    };
  }

  return {
    kind: "error",
    title: "Apple sign-in failed",
    message: message || "Something went wrong. Please try again.",
  };
}

export function isPrivateRelayEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith(`@${APPLE_PRIVATE_RELAY_DOMAIN}`);
}

/**
 * Apple returns the name only on the very first authorization. Keep whatever
 * was shared so the user is never asked for it again.
 */
export function appleNameForSignUp(
  fullName: AppleFullNameLike | null | undefined
): { firstName?: string; lastName?: string } {
  const firstName = fullName?.givenName?.trim();
  const lastName = fullName?.familyName?.trim();
  return {
    ...(firstName ? { firstName } : {}),
    ...(lastName ? { lastName } : {}),
  };
}

export function findAppleExternalAccount<T extends ExternalAccountLike>(
  accounts: readonly T[] | null | undefined
): T | undefined {
  return accounts?.find(
    (account) =>
      account.provider === CLERK_APPLE_PROVIDER ||
      account.provider === `oauth_${CLERK_APPLE_PROVIDER}`
  );
}

/**
 * Picks the display name used when the Convex profile is first created.
 * Apple private relay addresses are random and must never become a public
 * display name on leaderboards or communities.
 */
export function initialDisplayName(user: {
  fullName?: string | null;
  primaryEmail?: string | null;
  username?: string | null;
}): string {
  const fullName = user.fullName?.trim();
  if (fullName) return fullName;
  const email = user.primaryEmail?.trim();
  if (email && !isPrivateRelayEmail(email)) return email;
  const username = user.username?.trim();
  if (username) return username;
  return "Reader";
}

let credentialWatchPauses = 0;

/**
 * Account deletion revokes the Apple credential before Convex and Clerk data
 * are removed. Pause the revoked-credential sign-out while that runs so it
 * cannot sign the person out mid-deletion. Returns the resume function.
 */
export function pauseAppleCredentialWatch(): () => void {
  credentialWatchPauses += 1;
  let resumed = false;
  return () => {
    if (resumed) return;
    resumed = true;
    credentialWatchPauses = Math.max(0, credentialWatchPauses - 1);
  };
}

export function isAppleCredentialWatchPaused(): boolean {
  return credentialWatchPauses > 0;
}
