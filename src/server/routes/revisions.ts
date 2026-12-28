import type { APIRoute } from "astro";
import { getEnrichedRevisions, getVaultRoot } from "../fs-ops";
import { jsonError, jsonOk, resolveContainedPath, verifyLocalRequest } from "../security";

export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const id = url.searchParams.get("id");
  if (!id) return jsonError(400, "Missing ?id=<path>");

  try {
    const vaultRoot = await getVaultRoot();
    await resolveContainedPath(vaultRoot, id);
    const revisions = await getEnrichedRevisions(vaultRoot, id);
    return jsonOk({ revisions });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load revisions";
    return jsonError(/traversal|escapes/i.test(msg) ? 403 : 400, msg);
  }
};
