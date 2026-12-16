import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, View } from "react-native";
import { useSignIn, useSignUp } from "@clerk/clerk-expo";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import {
  appleNameForSignUp,
  describeAppleSignInError,
  isClerkParamRejection,
} from "@/lib/appleSignIn";
import type { AppleSignInButtonProps } from "./AppleSignInButton.types";

// Matches the Google button (py-3.5 + 24pt line + 1pt borders).
const BUTTON_HEIGHT = 54;
const BUTTON_RADIUS = 12;

class AppleSignInIncompleteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppleSignInIncompleteError";
  }
}

/**
 * Native Sign in with Apple, exchanged with Clerk as `oauth_token_apple`.
 *
 * Mirrors Clerk's `useSignInWithApple` but also forwards the name Apple shares
 * on the first authorization (Apple never sends it again), and reports
 * incomplete sign-in/sign-up states instead of silently doing nothing.
 */
function useNativeAppleSignIn() {
  const { isLoaded: signInLoaded, signIn, setActive } = useSignIn();
  const { isLoaded: signUpLoaded, signUp } = useSignUp();
  const isLoaded = signInLoaded && signUpLoaded && !!signIn && !!signUp;

  const start = async (): Promise<void> => {
    if (!isLoaded || !signIn || !signUp || !setActive) {
      throw new Error("Sign-in is still loading. Please try again in a moment.");
    }

    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: Crypto.randomUUID(),
    });

    if (!credential.identityToken) {
      throw new Error("Apple didn't return an identity token. Please try again.");
    }

    const attempt = await signIn.create({
      strategy: "oauth_token_apple",
      token: credential.identityToken,
    });

    // Returning users (including those whose verified Apple email matches an
    // existing account) complete here. New users are "transferable".
    if (attempt.firstFactorVerification?.status === "transferable") {
      const name = appleNameForSignUp(credential.fullName);
      let created;
      try {
        created = await signUp.create({ transfer: true, ...name });
      } catch (error) {
        if (Object.keys(name).length === 0 || !isClerkParamRejection(error)) {
          throw error;
        }
        // Name attributes are disabled in Clerk; never block sign-up on them.
        created = await signUp.create({ transfer: true });
      }

      if (created.status === "complete" && created.createdSessionId) {
        await setActive({ session: created.createdSessionId });
        return;
      }

      throw new AppleSignInIncompleteError(
        "Your account needs more information before it can be created. Please continue with Google or email, or contact contact@mahagathe.org."
      );
    }

    if (attempt.status === "complete" && attempt.createdSessionId) {
      await setActive({ session: attempt.createdSessionId });
      return;
    }

    if (attempt.status === "needs_second_factor") {
      throw new AppleSignInIncompleteError(
        "This account requires an additional verification step that the app doesn't support yet. Please sign in with the method you set up originally."
      );
    }

    throw new AppleSignInIncompleteError(
      "Apple sign-in didn't finish. Please try again."
    );
  };

  return { isLoaded, start };
}

export function AppleSignInButton({ onSuccess, onError }: AppleSignInButtonProps) {
  const { start } = useNativeAppleSignIn();
  const [isAvailable, setIsAvailable] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    AppleAuthentication.isAvailableAsync()
      .then((available) => {
        if (mounted) setIsAvailable(available);
      })
      .catch(() => {
        if (mounted) setIsAvailable(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (!isAvailable) return null;

  const handlePress = async () => {
    if (isLoading) return;
    setIsLoading(true);
    try {
      await start();
      onSuccess?.();
    } catch (error) {
      const failure =
        error instanceof AppleSignInIncompleteError
          ? {
              kind: "error" as const,
              title: "Couldn't finish signing in",
              message: error.message,
            }
          : describeAppleSignInError(error);
      if (failure.kind === "cancelled") return;

      console.error("[AppleSignInButton] Sign in with Apple failed:", error);
      Alert.alert(failure.title, failure.message);
      onError?.(error as Error);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Signing in with Apple"
        className="items-center justify-center bg-black"
        style={{ height: BUTTON_HEIGHT, borderRadius: BUTTON_RADIUS }}
      >
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  }

  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={BUTTON_RADIUS}
      style={{ width: "100%", height: BUTTON_HEIGHT }}
      onPress={handlePress}
    />
  );
}

export const isAppleSignInPlatform = true;
