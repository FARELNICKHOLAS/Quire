import type { APIRoute } from "astro";
import { getFileAtRevision, getVaultRoot } from "../fs-ops";
import { jsonError, jsonOk, resolveContainedPath, verifyLocalRequest } from "../security";

export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const id = url.searchParams.get("id");
  const sha = url.searchParams.get("sha");
  if (!id || !sha) return jsonError(400, "Missing ?id=<path>&sha=<sha>");

  try {
    const vaultRoot = await getVaultRoot();
    await resolveContainedPath(vaultRoot, id);
    const content = await getFileAtRevision(vaultRoot, id, sha);
    return jsonOk({ id, sha, content });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load revision content";
    return jsonError(/traversal|escapes/i.test(msg) ? 403 : 400, msg);
  }
};
