/**
 * Sign in with Apple token revocation (Apple REST API).
 *
 * Apple requires apps that offer Sign in with Apple and account deletion to
 * revoke the user's Apple tokens when the account is deleted. Clerk's native
 * `oauth_token_apple` flow only receives Apple's identity token, so Clerk never
 * holds a refresh token it could revoke. The client therefore asks Apple for a
 * fresh authorization code at deletion time and this module exchanges and
 * revokes it.
 *
 * Pure helpers only: no Convex function builders. The public action lives in
 * appleAuth.ts.
 */

export const APPLE_ID_ORIGIN = "https://appleid.apple.com";

export interface AppleRevocationConfig {
  teamId: string;
  keyId: string;
  clientId: string;
  privateKey: string;
}

export type AppleRevocationStatus = "revoked" | "not_configured" | "failed";

export type FetchLike = (
  input: string,
  init: { method: string; headers: Record<string, string>; body: string }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

type EnvLike = Record<string, string | undefined>;

/**
 * Reads the Sign in with Apple key from Convex environment variables.
 * Returns null when any value is missing so deletion can continue.
 */
export function readAppleRevocationConfig(
  env: EnvLike
): AppleRevocationConfig | null {
  const teamId = env.APPLE_TEAM_ID?.trim();
  const keyId = env.APPLE_SIGN_IN_KEY_ID?.trim();
  const privateKey = env.APPLE_SIGN_IN_PRIVATE_KEY?.trim();
  const clientId =
    env.APPLE_SIGN_IN_CLIENT_ID?.trim() || "com.mahagathe.saptagita";
  if (!teamId || !keyId || !privateKey) return null;
  return { teamId, keyId, clientId, privateKey };
}

function base64UrlFromBytes(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlFromJson(value: unknown): string {
  return base64UrlFromBytes(new TextEncoder().encode(JSON.stringify(value)));
}

export function pkcs8FromPem(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Builds the ES256 client secret JWT Apple requires for /auth/token and
 * /auth/revoke. WebCrypto returns IEEE P1363 (r||s) signatures, which is the
 * JWS encoding.
 */
export async function createAppleClientSecret(
  config: AppleRevocationConfig,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<string> {
  const header = { alg: "ES256", kid: config.keyId, typ: "JWT" };
  const payload = {
    iss: config.teamId,
    iat: nowSeconds,
    exp: nowSeconds + 300,
    aud: APPLE_ID_ORIGIN,
    sub: config.clientId,
  };
  const signingInput = `${base64UrlFromJson(header)}.${base64UrlFromJson(payload)}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pkcs8FromPem(config.privateKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${base64UrlFromBytes(new Uint8Array(signature))}`;
}

function formBody(values: Record<string, string>): string {
  return new URLSearchParams(values).toString();
}

const FORM_HEADERS = { "Content-Type": "application/x-www-form-urlencoded" };

/**
 * Exchanges a one-time authorization code for tokens, then revokes the
 * refresh token (or the access token if Apple did not issue one).
 */
export async function revokeAppleAuthorizationCode(options: {
  config: AppleRevocationConfig | null;
  authorizationCode: string;
  fetchImpl: FetchLike;
  nowSeconds?: number;
}): Promise<{ status: AppleRevocationStatus; reason?: string }> {
  const { config, authorizationCode, fetchImpl } = options;
  if (!config) return { status: "not_configured" };
  if (!authorizationCode.trim()) {
    return { status: "failed", reason: "missing_authorization_code" };
  }

  let clientSecret: string;
  try {
    clientSecret = await createAppleClientSecret(config, options.nowSeconds);
  } catch {
    return { status: "failed", reason: "invalid_private_key" };
  }

  const tokenResponse = await fetchImpl(`${APPLE_ID_ORIGIN}/auth/token`, {
    method: "POST",
    headers: FORM_HEADERS,
    body: formBody({
      client_id: config.clientId,
      client_secret: clientSecret,
      code: authorizationCode,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenResponse.ok) {
    let reason = `token_exchange_${tokenResponse.status}`;
    try {
      const body = (await tokenResponse.json()) as { error?: unknown };
      if (typeof body?.error === "string") reason = `token_exchange_${body.error}`;
    } catch {
      // Apple error bodies are informational only.
    }
    return { status: "failed", reason };
  }

  const tokens = (await tokenResponse.json()) as {
    refresh_token?: unknown;
    access_token?: unknown;
  };
  const refreshToken =
    typeof tokens.refresh_token === "string" ? tokens.refresh_token : null;
  const accessToken =
    typeof tokens.access_token === "string" ? tokens.access_token : null;
  const token = refreshToken ?? accessToken;
  if (!token) return { status: "failed", reason: "token_exchange_empty" };

  const revokeResponse = await fetchImpl(`${APPLE_ID_ORIGIN}/auth/revoke`, {
    method: "POST",
    headers: FORM_HEADERS,
    body: formBody({
      client_id: config.clientId,
      client_secret: clientSecret,
      token,
      token_type_hint: refreshToken ? "refresh_token" : "access_token",
    }),
  });
  if (!revokeResponse.ok) {
    return { status: "failed", reason: `revoke_${revokeResponse.status}` };
  }
  return { status: "revoked" };
}
