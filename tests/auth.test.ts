import { describe, expect, it } from "vitest";
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createSessionToken,
  QUIRE_SESSION_COOKIE,
  readCookieValue,
  verifyPasscode,
  verifySessionToken,
  verifyUsername,
} from "../src/core/auth-cookie";

describe("Quire private deployment auth cookie helper", () => {
  const secret = "test-signing-secret-32-chars-minimum";

  it("verifies usernames and passcodes in constant time and rejects mismatches", async () => {
    expect(await verifyUsername("Farel", "farel")).toBe(true);
    expect(await verifyUsername("  farel  ", "farel")).toBe(true);
    expect(await verifyUsername("other", "farel")).toBe(false);
    expect(await verifyUsername("", "farel")).toBe(false);

    expect(await verifyPasscode("my-studio-pass", "my-studio-pass")).toBe(true);
    expect(await verifyPasscode("my-studio-pass", "wrong-pass")).toBe(false);
    expect(await verifyPasscode("", "my-studio-pass")).toBe(false);
  });

  it("signs and verifies valid HMAC session tokens and rejects tampering or expiry", async () => {
    const now = Date.UTC(2026, 11, 29, 0, 0, 0);
    const token = await createSessionToken(secret, now, 3600);

    expect(await verifySessionToken(token, secret, now + 1000)).toBe(true);
    expect(await verifySessionToken(token, "wrong-secret", now + 1000)).toBe(false);
    expect(await verifySessionToken(`${token}a`, secret, now + 1000)).toBe(false);
    expect(await verifySessionToken(token, secret, now + 4000 * 1000)).toBe(false);
  });

  it("parses and builds HttpOnly session cookies cleanly", () => {
    const header = buildSessionCookieHeader("v1.12345.abc", true);
    expect(header).toContain(`${QUIRE_SESSION_COOKIE}=v1.12345.abc`);
    expect(header).toContain("HttpOnly");
    expect(header).toContain("Secure");
    expect(header).toContain("SameSite=Lax");

    const parsed = readCookieValue(`foo=1; ${QUIRE_SESSION_COOKIE}=v1.12345.abc; bar=2`, QUIRE_SESSION_COOKIE);
    expect(parsed).toBe("v1.12345.abc");

    const cleared = buildClearSessionCookieHeader(true);
    expect(cleared).toContain("Max-Age=0");
  });
});
