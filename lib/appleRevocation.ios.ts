import * as AppleAuthentication from "expo-apple-authentication";
import { isAppleRequestCancelled } from "@/lib/appleSignIn";

export class AppleRevocationCancelledError extends Error {
  constructor() {
    super("Sign in with Apple confirmation was cancelled");
    this.name = "AppleRevocationCancelledError";
  }
}

export type AppleAuthorizationCodeResult =
  | { status: "ok"; authorizationCode: string }
  | { status: "skipped"; reason: string };

/**
 * Asks Apple for a fresh, single-use authorization code so the backend can
 * revoke this app's Sign in with Apple tokens before the account is deleted.
 *
 * Throws AppleRevocationCancelledError when the person closes the Apple
 * sheet, so deletion stops before anything is removed. Every other problem
 * is reported as "skipped" so account deletion can never be blocked by Apple.
 */
export async function requestAppleAuthorizationCode(
  expectedAppleUserId: string | null | undefined
): Promise<AppleAuthorizationCodeResult> {
  try {
    if (!(await AppleAuthentication.isAvailableAsync())) {
      return { status: "skipped", reason: "unavailable" };
    }
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [],
    });
    if (expectedAppleUserId && credential.user !== expectedAppleUserId) {
      // A different Apple Account is signed in on this device; never revoke it.
      return { status: "skipped", reason: "different_apple_account" };
    }
    if (!credential.authorizationCode) {
      return { status: "skipped", reason: "missing_authorization_code" };
    }
    return { status: "ok", authorizationCode: credential.authorizationCode };
  } catch (error) {
    if (isAppleRequestCancelled(error)) throw new AppleRevocationCancelledError();
    console.warn("Apple authorization for revocation failed", error);
    return { status: "skipped", reason: "apple_request_failed" };
  }
}
