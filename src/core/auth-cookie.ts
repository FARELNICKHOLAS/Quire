export const QUIRE_SESSION_COOKIE = "quire_session";
export const QUIRE_SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256(text: string): Promise<Uint8Array> {
  const buf = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return new Uint8Array(buf);
}

async function hmacSign(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return toHex(new Uint8Array(sig));
}

/**
 * Constant-time comparison of a candidate username (case-insensitive, trimmed).
 */
export async function verifyUsername(
  candidate: string,
  expected: string
): Promise<boolean> {
  const c = candidate.trim().toLowerCase();
  const e = expected.trim().toLowerCase();
  if (!c || !e) return false;
  const [a, b] = await Promise.all([sha256(c), sha256(e)]);
  return timingSafeEqualBytes(a, b);
}

/**
 * Constant-time comparison of a candidate passcode against the configured secret passcode.
 * Compares SHA-256 digests so length differences never leak via timing.
 */
export async function verifyPasscode(
  candidate: string,
  expected: string
): Promise<boolean> {
  if (!candidate || !expected) return false;
  const [a, b] = await Promise.all([sha256(candidate), sha256(expected)]);
  return timingSafeEqualBytes(a, b);
}

export async function createSessionToken(
  secret: string,
  nowMs = Date.now(),
  maxAgeSec = QUIRE_SESSION_MAX_AGE_SEC
): Promise<string> {
  const exp = Math.floor(nowMs / 1000) + maxAgeSec;
  const payload = `v1.${exp}`;
  const sig = await hmacSign(payload, secret);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  secret: string,
  nowMs = Date.now()
): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp <= Math.floor(nowMs / 1000)) {
    return false;
  }
  const expectedSig = await hmacSign(`${parts[0]}.${parts[1]}`, secret);
  const a = encoder.encode(parts[2]);
  const b = encoder.encode(expectedSig);
  return timingSafeEqualBytes(a, b);
}

export function readCookieValue(
  cookieHeader: string | null | undefined,
  name: string
): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function buildSessionCookieHeader(token: string, secure = true): string {
  const parts = [
    `${QUIRE_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${QUIRE_SESSION_MAX_AGE_SEC}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(secure = true): string {
  const parts = [
    `${QUIRE_SESSION_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
