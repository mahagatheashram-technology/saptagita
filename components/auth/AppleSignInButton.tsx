import type { AppleSignInButtonProps } from "./AppleSignInButton.types";

/**
 * Sign in with Apple is offered natively on iOS only
 * (see AppleSignInButton.ios.tsx). Android and web keep Google and email.
 */
export function AppleSignInButton(_props: AppleSignInButtonProps) {
  return null;
}

export const isAppleSignInPlatform = false;
