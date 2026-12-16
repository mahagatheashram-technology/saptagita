import { useEffect } from "react";
import { AppState } from "react-native";
import { useAuth, useUser } from "@clerk/clerk-expo";
import * as AppleAuthentication from "expo-apple-authentication";
import {
  findAppleExternalAccount,
  isAppleCredentialWatchPaused,
} from "@/lib/appleSignIn";
import { clearUserSyncCache } from "@/lib/userSyncCoordinator";

/**
 * Apple asks apps to honour a revoked Sign in with Apple credential. When the
 * person stops using Apple ID with Sapta Gita (Settings > Apple Account >
 * Sign in with Apple), sign out locally on the next launch or foreground.
 *
 * Only REVOKED signs out: NOT_FOUND is normal when the account was created
 * with Apple on a device using a different Apple Account.
 */
export function AppleCredentialWatcher() {
  const { isSignedIn, signOut } = useAuth();
  const { user } = useUser();
  const appleUserId =
    findAppleExternalAccount(user?.externalAccounts)?.providerUserId ?? null;

  useEffect(() => {
    if (!isSignedIn || !appleUserId) return;
    let cancelled = false;

    const signOutRevoked = async () => {
      if (isAppleCredentialWatchPaused()) return;
      try {
        await signOut();
        clearUserSyncCache();
      } catch (error) {
        console.warn("Sign out after Apple revocation failed", error);
      }
    };

    const check = async () => {
      try {
        const state = await AppleAuthentication.getCredentialStateAsync(appleUserId);
        if (
          !cancelled &&
          state === AppleAuthentication.AppleAuthenticationCredentialState.REVOKED
        ) {
          await signOutRevoked();
        }
      } catch (error) {
        // Unavailable on simulators without an Apple Account; never sign out.
        console.warn("Apple credential state check failed", error);
      }
    };

    check();
    const appState = AppState.addEventListener("change", (next) => {
      if (next === "active") check();
    });
    const revoke = AppleAuthentication.addRevokeListener(() => {
      if (!cancelled) signOutRevoked();
    });

    return () => {
      cancelled = true;
      appState.remove();
      revoke.remove();
    };
  }, [appleUserId, isSignedIn, signOut]);

  return null;
}
