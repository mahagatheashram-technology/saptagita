import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  appleNameForSignUp,
  describeAppleSignInError,
  findAppleExternalAccount,
  initialDisplayName,
  isClerkParamRejection,
  isPrivateRelayEmail,
} from "../lib/appleSignIn.ts";
import {
  createAppleClientSecret,
  readAppleRevocationConfig,
  revokeAppleAuthorizationCode,
} from "../convex/appleTokenRevocation.ts";
import { runAccountDeletion } from "../lib/accountDeletion.ts";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("closing the Apple sheet is silent; failures get actionable copy", () => {
  assert.deepEqual(describeAppleSignInError({ code: "ERR_REQUEST_CANCELED" }), {
    kind: "cancelled",
  });
  const unknown = describeAppleSignInError({ code: "ERR_REQUEST_UNKNOWN" });
  assert.equal(unknown.kind, "error");
  assert.match(unknown.message, /Google or email/);
  const misconfigured = describeAppleSignInError({
    errors: [{ code: "authorization_invalid", message: "aud mismatch" }],
  });
  assert.equal(misconfigured.kind, "error");
  assert.doesNotMatch(misconfigured.message, /aud mismatch/);
  // Seen on device when the Clerk instance has no Apple connection.
  const disabled = describeAppleSignInError({
    errors: [{
      code: "form_param_value_invalid",
      message: "oauth_token_apple does not match one of the allowed values for parameter strategy",
      meta: { paramName: "strategy" },
    }],
  });
  assert.equal(disabled.kind, "error");
  assert.equal(disabled.title, "Apple sign-in unavailable");
  assert.doesNotMatch(disabled.message, /oauth_token_apple/);
  const fallback = describeAppleSignInError({
    errors: [{ code: "something_new", longMessage: "Clerk said no" }],
  });
  assert.equal(fallback.message, "Clerk said no");
});

test("Apple name is forwarded only when shared", () => {
  assert.deepEqual(appleNameForSignUp({ givenName: " Asha ", familyName: "Rao" }), {
    firstName: "Asha",
    lastName: "Rao",
  });
  assert.deepEqual(appleNameForSignUp({ givenName: null, familyName: "" }), {});
  assert.deepEqual(appleNameForSignUp(null), {});
  assert.equal(isClerkParamRejection({ errors: [{ code: "form_param_unknown" }] }), true);
  assert.equal(isClerkParamRejection({ errors: [{ code: "form_identifier_exists" }] }), false);
});

test("private relay addresses never become a public display name", () => {
  assert.equal(isPrivateRelayEmail("abc123@PrivateRelay.AppleID.com"), true);
  assert.equal(isPrivateRelayEmail("reader@example.com"), false);
  assert.equal(
    initialDisplayName({ primaryEmail: "x1y2@privaterelay.appleid.com" }),
    "Reader"
  );
  assert.equal(
    initialDisplayName({ fullName: "Asha Rao", primaryEmail: "x@privaterelay.appleid.com" }),
    "Asha Rao"
  );
  assert.equal(initialDisplayName({ primaryEmail: "reader@example.com" }), "reader@example.com");
});

test("finds the Apple external account by Clerk provider id", () => {
  const accounts = [
    { provider: "google", providerUserId: "g" },
    { provider: "apple", providerUserId: "001234.abcd.0001" },
  ];
  assert.equal(findAppleExternalAccount(accounts)?.providerUserId, "001234.abcd.0001");
  assert.equal(findAppleExternalAccount([{ provider: "google" }]), undefined);
  assert.equal(findAppleExternalAccount(undefined), undefined);
});

async function testKey() {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const pem = `-----BEGIN PRIVATE KEY-----\n${pkcs8.toString("base64")}\n-----END PRIVATE KEY-----`;
  return { pair, pem };
}

test("client secret is a verifiable ES256 JWT for the bundle id", async () => {
  const { pair, pem } = await testKey();
  const config = readAppleRevocationConfig({
    APPLE_TEAM_ID: "24HR249HB4",
    APPLE_SIGN_IN_KEY_ID: "KEY1234567",
    // Env values pasted with literal \n must still parse.
    APPLE_SIGN_IN_PRIVATE_KEY: pem.replace(/\n/g, "\\n"),
  });
  assert.equal(config.clientId, "com.mahagathe.saptagita");

  const jwt = await createAppleClientSecret(config, 1_800_000_000);
  const [h, p, s] = jwt.split(".");
  const decode = (part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  assert.deepEqual(decode(h), { alg: "ES256", kid: "KEY1234567", typ: "JWT" });
  assert.deepEqual(decode(p), {
    iss: "24HR249HB4",
    iat: 1_800_000_000,
    exp: 1_800_000_300,
    aud: "https://appleid.apple.com",
    sub: "com.mahagathe.saptagita",
  });
  const valid = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    pair.publicKey,
    Buffer.from(s, "base64url"),
    new TextEncoder().encode(`${h}.${p}`)
  );
  assert.equal(valid, true);
});

test("revocation is skipped without a key and never calls Apple", async () => {
  assert.equal(readAppleRevocationConfig({ APPLE_TEAM_ID: "24HR249HB4" }), null);
  const result = await revokeAppleAuthorizationCode({
    config: null,
    authorizationCode: "code",
    fetchImpl: async () => assert.fail("must not call Apple"),
  });
  assert.deepEqual(result, { status: "not_configured" });
});

test("exchanges the authorization code, then revokes the refresh token", async () => {
  const { pem } = await testKey();
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, body: new URLSearchParams(init.body) });
    if (url.endsWith("/auth/token")) {
      return { ok: true, status: 200, json: async () => ({ refresh_token: "r1", access_token: "a1" }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const result = await revokeAppleAuthorizationCode({
    config: { teamId: "24HR249HB4", keyId: "K", clientId: "com.mahagathe.saptagita", privateKey: pem },
    authorizationCode: "c1",
    fetchImpl,
  });
  assert.deepEqual(result, { status: "revoked" });
  assert.equal(calls[0].url, "https://appleid.apple.com/auth/token");
  assert.equal(calls[0].body.get("grant_type"), "authorization_code");
  assert.equal(calls[0].body.get("code"), "c1");
  assert.equal(calls[1].url, "https://appleid.apple.com/auth/revoke");
  assert.equal(calls[1].body.get("token"), "r1");
  assert.equal(calls[1].body.get("token_type_hint"), "refresh_token");
  assert.equal(calls[1].body.get("client_id"), "com.mahagathe.saptagita");
});

test("a rejected code is reported, not thrown", async () => {
  const { pem } = await testKey();
  const result = await revokeAppleAuthorizationCode({
    config: { teamId: "T", keyId: "K", clientId: "com.mahagathe.saptagita", privateKey: pem },
    authorizationCode: "expired",
    fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: "invalid_grant" }) }),
  });
  assert.deepEqual(result, { status: "failed", reason: "token_exchange_invalid_grant" });
});

function deletionOps(events, overrides = {}) {
  return {
    canDeleteClerkIdentity: true,
    revokeSignInWithApple: async () => events.push("apple"),
    deleteAppData: async () => events.push("app_data"),
    deleteClerkIdentity: async () => events.push("clerk_identity"),
    signOut: async () => events.push("sign_out"),
    ...overrides,
  };
}

test("Apple revocation runs before any data is deleted", async () => {
  const events = [];
  const result = await runAccountDeletion(deletionOps(events));
  assert.equal(result.ok, true);
  assert.deepEqual(events, ["apple", "app_data", "clerk_identity", "sign_out"]);
});

test("cancelling the Apple confirmation deletes nothing and can be retried", async () => {
  const events = [];
  const result = await runAccountDeletion(
    deletionOps(events, {
      revokeSignInWithApple: async () => {
        throw new Error("cancelled");
      },
    })
  );
  assert.equal(result.ok, false);
  assert.equal(result.phase, "apple_revocation");
  assert.equal(result.requiresSignInAgain, false);
  assert.deepEqual(events, []);
  assert.equal(result.checkpoint.appDataDeleted, false);
});

test("a Clerk retry after app-data deletion does not prompt Apple again", async () => {
  const events = [];
  const result = await runAccountDeletion(deletionOps(events), {
    appDataDeleted: true,
    clerkIdentityDeleted: false,
    signedOut: false,
  });
  assert.equal(result.ok, true);
  assert.deepEqual(events, ["clerk_identity", "sign_out"]);
});

test("native config enables the Apple entitlement without Android changes", async () => {
  const { expo } = JSON.parse(await read("app.json"));
  assert.equal(expo.ios.usesAppleSignIn, true);
  assert.ok(expo.plugins.includes("expo-apple-authentication"));
  assert.equal(expo.android.package, "com.mahagathe.saptagita");
});

test("Apple UI is iOS-only, native, and wired into sign-in and deletion", async () => {
  const [ios, fallback, signIn, profile, layout] = await Promise.all([
    read("components/auth/AppleSignInButton.ios.tsx"),
    read("components/auth/AppleSignInButton.tsx"),
    read("app/sign-in.tsx"),
    read("app/(tabs)/profile.tsx"),
    read("app/_layout.tsx"),
  ]);
  assert.match(ios, /AppleAuthenticationButton/);
  assert.match(ios, /strategy: "oauth_token_apple"/);
  assert.match(ios, /transfer: true/);
  assert.match(fallback, /return null/);
  assert.match(signIn, /<AppleSignInButton \/>/);
  assert.match(signIn, /<GoogleSignInButton \/>/);
  assert.match(signIn, /<EmailSignIn \/>/);
  assert.match(profile, /revokeSignInWithApple:/);
  assert.match(layout, /<AppleCredentialWatcher \/>/);
});

test("credential-watch pauses nest and resume idempotently", async () => {
  const { pauseAppleCredentialWatch, isAppleCredentialWatchPaused } = await import(
    "../lib/appleSignIn.ts"
  );
  assert.equal(isAppleCredentialWatchPaused(), false);
  const resumeA = pauseAppleCredentialWatch();
  const resumeB = pauseAppleCredentialWatch();
  resumeA();
  resumeA();
  assert.equal(isAppleCredentialWatchPaused(), true);
  resumeB();
  assert.equal(isAppleCredentialWatchPaused(), false);
});
