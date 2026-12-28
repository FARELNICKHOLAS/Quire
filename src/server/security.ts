import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const SESSION_TOKEN_KEY = "__QUIRE_LOCAL_SESSION_TOKEN__";

/**
 * Per-launch cryptographically random session token shared between Astro SSR page and API guard.
 */
export function getSessionToken(): string {
  if (process.env.QUIRE_SESSION_TOKEN) {
    return process.env.QUIRE_SESSION_TOKEN;
  }
  const g = globalThis as Record<string, unknown>;
  if (typeof g[SESSION_TOKEN_KEY] !== "string") {
    g[SESSION_TOKEN_KEY] = crypto.randomBytes(24).toString("hex");
  }
  return g[SESSION_TOKEN_KEY] as string;
}

export function isLoopbackHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const trimmed = hostHeader.trim().toLowerCase();
  // Match 127.0.0.1[:port], localhost[:port], [::1][:port]
  return (
    /^127\.0\.0\.1(:\d+)?$/.test(trimmed) ||
    /^localhost(:\d+)?$/.test(trimmed) ||
    /^\[::1\](:\d+)?$/.test(trimmed)
  );
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SecurityCheckResult {
  ok: boolean;
  status: number;
  error?: string;
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Mandatory localhost CSRF / Host / Origin / Session-token guard for all Astro API routes.
 */
export function verifyLocalRequest(
  request: Request,
  expectedToken: string = getSessionToken()
): SecurityCheckResult {
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (!isLoopbackHost(host)) {
    return {
      ok: false,
      status: 403,
      error: `Rejected non-loopback host: ${host}`,
    };
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      if (!isLoopbackHost(originUrl.host) || originUrl.host.toLowerCase() !== host.toLowerCase()) {
        return {
          ok: false,
          status: 403,
          error: `Rejected mismatched Origin: ${origin}`,
        };
      }
    } catch {
      return {
        ok: false,
        status: 403,
        error: "Malformed Origin header",
      };
    }
  }

  if (MUTATING_METHODS.has(request.method.toUpperCase())) {
    const token = request.headers.get("x-quire-token");
    if (!token || !timingSafeMatch(token, expectedToken)) {
      return {
        ok: false,
        status: 401,
        error: "Missing or invalid X-Quire-Token session header",
      };
    }
  }

  return { ok: true, status: 200 };
}

function isInsideRoot(rootReal: string, candidate: string): boolean {
  const normRoot = process.platform === "win32" ? rootReal.toLowerCase() : rootReal;
  const normCand = process.platform === "win32" ? candidate.toLowerCase() : candidate;
  if (normCand === normRoot) return true;
  const prefix = normRoot.endsWith(path.sep) ? normRoot : normRoot + path.sep;
  return normCand.startsWith(prefix);
}

/**
 * Canonicalize and strictly contain a relative path within `baseDir`.
 * Rejects `..`, null bytes, drive/absolute paths, and symlink escapes outside `baseDir`.
 */
export async function resolveContainedPath(
  baseDir: string,
  relPath: string
): Promise<string> {
  if (!relPath || relPath.includes("\0")) {
    throw new Error("Invalid path: empty or contains null byte");
  }

  const normalizedSlashes = relPath.replace(/\\/g, "/");
  if (
    normalizedSlashes.startsWith("/") ||
    /^[a-zA-Z]:/.test(normalizedSlashes) ||
    normalizedSlashes.split("/").some((seg) => seg === "..")
  ) {
    throw new Error(`Path traversal rejected: ${relPath}`);
  }

  const rootReal = await fs.realpath(path.resolve(baseDir));
  const resolved = path.resolve(rootReal, normalizedSlashes);

  if (!isInsideRoot(rootReal, resolved)) {
    throw new Error(`Path escapes containment root: ${relPath}`);
  }

  // Walk up to the nearest existing ancestor and verify its realpath doesn't symlink outside root
  let probe = resolved;
  while (true) {
    try {
      const realProbe = await fs.realpath(probe);
      if (!isInsideRoot(rootReal, realProbe)) {
        throw new Error(`Symlink target escapes containment root: ${relPath}`);
      }
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== "ENOENT") throw err;
      const parent = path.dirname(probe);
      if (parent === probe) break;
      probe = parent;
    }
  }

  return resolved;
}

const ALLOWED_GIT_SUBCOMMANDS = new Set([
  "status",
  "log",
  "show",
  "add",
  "commit",
  "init",
  "rev-parse",
]);

const FORBIDDEN_GIT_FLAGS = [
  "--exec",
  "--upload-pack",
  "--receive-pack",
  "--git-dir",
  "--work-tree",
  "--config",
  "-c",
];

/**
 * Validate Git subcommand & arguments before execFile("git", ...).
 */
export function assertSafeGitArgs(subcommand: string, args: string[]): void {
  if (!ALLOWED_GIT_SUBCOMMANDS.has(subcommand)) {
    throw new Error(`Disallowed git subcommand: ${subcommand}`);
  }
  for (const arg of args) {
    if (arg.includes("\0")) {
      throw new Error("Invalid null byte in git argument");
    }
    for (const bad of FORBIDDEN_GIT_FLAGS) {
      if (arg === bad || arg.startsWith(`${bad}=`)) {
        throw new Error(`Disallowed git flag: ${arg}`);
      }
    }
  }
}

export function assertValidGitSha(sha: string): void {
  if (!/^[0-9a-f]{4,40}$/i.test(sha)) {
    throw new Error(`Invalid Git SHA: ${sha}`);
  }
}

export const MAX_EVIDENCE_BYTES = 2 * 1024 * 1024; // 2 MB cap

const ALLOWED_EVIDENCE_MIME = new Set([
  "text/plain",
  "text/markdown",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const ALLOWED_EVIDENCE_EXT = new Set([".txt", ".md", ".diff", ".png", ".jpg", ".jpeg", ".webp"]);

export function validateEvidenceUpload(params: {
  filename: string;
  mimeType: string;
  byteLength: number;
}): { ok: boolean; error?: string } {
  if (params.byteLength > MAX_EVIDENCE_BYTES) {
    return {
      ok: false,
      error: `Evidence exceeds ${MAX_EVIDENCE_BYTES / (1024 * 1024)} MB cap`,
    };
  }
  const ext = path.extname(params.filename).toLowerCase();
  if (!ALLOWED_EVIDENCE_EXT.has(ext)) {
    return {
      ok: false,
      error: `Disallowed evidence file extension: ${ext || "(none)"}`,
    };
  }
  if (!ALLOWED_EVIDENCE_MIME.has(params.mimeType.toLowerCase())) {
    return {
      ok: false,
      error: `Disallowed evidence MIME type: ${params.mimeType}`,
    };
  }
  return { ok: true };
}

const SECRET_KEY_PATTERN = /(api[_-]?key|secret|bearer|auth[_-]?header|password|private[_-]?key)/i;
const SECRET_VALUE_PATTERN = /(\bbearer\s+\S{8,}|\bsk-[a-zA-Z0-9_-]{16,}\b|\bghp_[a-zA-Z0-9]{20,}\b)/i;

/**
 * Prevents persisting API keys, bearer tokens, or auth headers into .quire/ YAML/JSON files.
 */
export function assertNoSecretsInValue(value: unknown, pathTrace = "root"): void {
  if (typeof value === "string") {
    if (SECRET_VALUE_PATTERN.test(value)) {
      throw new Error(`Refused to persist secret-like value at ${pathTrace}`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoSecretsInValue(item, `${pathTrace}[${idx}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY_PATTERN.test(k) && typeof v === "string" && v.trim().length > 0) {
        throw new Error(`Refused to persist credential field "${k}" at ${pathTrace}`);
      }
      assertNoSecretsInValue(v, `${pathTrace}.${k}`);
    }
  }
}

export function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export function jsonOk(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
