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
 * Apple authorization codes can only be requested natively on iOS. On Android
 * and web, deletion continues; the account owner can also remove the app from
 * Settings > Apple Account > Sign in with Apple on any Apple device.
 */
export async function requestAppleAuthorizationCode(
  _expectedAppleUserId: string | null | undefined
): Promise<AppleAuthorizationCodeResult> {
  return { status: "skipped", reason: "unsupported_platform" };
}
