import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assertNoSecretsInValue,
  assertSafeGitArgs,
  assertValidGitSha,
  isLoopbackHost,
  resolveContainedPath,
  validateEvidenceUpload,
  verifyLocalRequest,
} from "../src/server/security";

describe("localhost security invariants", () => {
  let tmpRoot: string;

  beforeAll(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "quire-sec-"));
    await fs.mkdir(path.join(tmpRoot, "skills", "demo"), { recursive: true });
    await fs.writeFile(
      path.join(tmpRoot, "skills", "demo", "SKILL.md"),
      "# ok",
      "utf8"
    );
  });

  afterAll(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it("allows only loopback hosts", () => {
    expect(isLoopbackHost("127.0.0.1:4321")).toBe(true);
    expect(isLoopbackHost("localhost:4321")).toBe(true);
    expect(isLoopbackHost("[::1]:4321")).toBe(true);
    expect(isLoopbackHost("0.0.0.0:4321")).toBe(false);
    expect(isLoopbackHost("evil.com")).toBe(false);
    expect(isLoopbackHost("127.0.0.1.evil.com")).toBe(false);
  });

  it("rejects mutating requests without valid session token or with foreign Origin", () => {
    const token = "test-session-token-123";

    const missingTokenReq = new Request("http://127.0.0.1:4321/api/entries", {
      method: "PUT",
      headers: { host: "127.0.0.1:4321", origin: "http://127.0.0.1:4321" },
    });
    expect(verifyLocalRequest(missingTokenReq, token).ok).toBe(false);
    expect(verifyLocalRequest(missingTokenReq, token).status).toBe(401);

    const foreignOriginReq = new Request("http://127.0.0.1:4321/api/entries", {
      method: "PUT",
      headers: {
        host: "127.0.0.1:4321",
        origin: "https://attacker.example",
        "x-quire-token": token,
      },
    });
    expect(verifyLocalRequest(foreignOriginReq, token).ok).toBe(false);
    expect(verifyLocalRequest(foreignOriginReq, token).status).toBe(403);

    const validReq = new Request("http://127.0.0.1:4321/api/entries", {
      method: "PUT",
      headers: {
        host: "127.0.0.1:4321",
        origin: "http://127.0.0.1:4321",
        "x-quire-token": token,
      },
    });
    expect(verifyLocalRequest(validReq, token).ok).toBe(true);
  });

  it("strictly contains paths inside vault root and rejects traversal", async () => {
    const valid = await resolveContainedPath(tmpRoot, "skills/demo/SKILL.md");
    expect(valid.endsWith(path.join("skills", "demo", "SKILL.md"))).toBe(true);

    await expect(resolveContainedPath(tmpRoot, "../outside.md")).rejects.toThrow(/traversal/i);
    await expect(resolveContainedPath(tmpRoot, "skills/../../etc/passwd")).rejects.toThrow(/traversal/i);
    await expect(resolveContainedPath(tmpRoot, "/etc/passwd")).rejects.toThrow(/traversal/i);
    await expect(resolveContainedPath(tmpRoot, "C:\\Windows\\win.ini")).rejects.toThrow(/traversal/i);
  });

  it("enforces strict git subcommand and flag allowlists", () => {
    expect(() => assertSafeGitArgs("log", ["--follow", "--", "skills/a/SKILL.md"])).not.toThrow();
    expect(() => assertSafeGitArgs("push", ["origin", "main"])).toThrow(/Disallowed git subcommand/);
    expect(() => assertSafeGitArgs("reset", ["--hard"])).toThrow(/Disallowed git subcommand/);
    expect(() => assertSafeGitArgs("log", ["--exec=calc"])).toThrow(/Disallowed git flag/);
    expect(() => assertSafeGitArgs("commit", ["-c", "core.editor=evil"])).toThrow(/Disallowed git flag/);

    expect(() => assertValidGitSha("7e2b910")).not.toThrow();
    expect(() => assertValidGitSha("HEAD;rm -rf /")).toThrow(/Invalid Git SHA/);
  });

  it("rejects unsafe evidence uploads (HTML, SVG, oversized files)", () => {
    expect(
      validateEvidenceUpload({
        filename: "after.png",
        mimeType: "image/png",
        byteLength: 42_000,
      }).ok
    ).toBe(true);

    expect(
      validateEvidenceUpload({
        filename: "xss.svg",
        mimeType: "image/svg+xml",
        byteLength: 500,
      }).ok
    ).toBe(false);

    expect(
      validateEvidenceUpload({
        filename: "huge.png",
        mimeType: "image/png",
        byteLength: 5 * 1024 * 1024,
      }).ok
    ).toBe(false);
  });

  it("blocks persisting credentials or bearer tokens into .quire sidecars", () => {
    expect(() =>
      assertNoSecretsInValue({ note: "Caught null fallback cleanly." })
    ).not.toThrow();

    expect(() =>
      assertNoSecretsInValue({ api_key: "sk-live-1234567890abcdef123456" })
    ).toThrow(/credential|secret/i);

    expect(() =>
      assertNoSecretsInValue({ note: "Authorization: Bearer supersecrettoken" })
    ).toThrow(/secret/i);
  });
});
