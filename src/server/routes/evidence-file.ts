import fs from "node:fs/promises";
import path from "node:path";
import type { APIRoute } from "astro";
import { getVaultRoot } from "../fs-ops";
import { jsonError, resolveContainedPath, verifyLocalRequest } from "../security";

const MIME_BY_EXT: Record<string, string> = {
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".diff": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const rel = url.searchParams.get("path");
  if (!rel) return jsonError(400, "Missing ?path=<rel>");

  try {
    const vaultRoot = await getVaultRoot();
    const evidenceBase = path.join(vaultRoot, ".quire", "evidence");
    const abs = await resolveContainedPath(evidenceBase, rel);
    const ext = path.extname(abs).toLowerCase();
    const contentType = MIME_BY_EXT[ext];
    if (!contentType) {
      return jsonError(415, `Disallowed evidence file type: ${ext}`);
    }

    const bytes = await fs.readFile(abs);
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Evidence file not found";
    return jsonError(/traversal|escapes/i.test(msg) ? 403 : 404, msg);
  }
};
