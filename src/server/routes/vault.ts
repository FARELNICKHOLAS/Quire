import type { APIRoute } from "astro";
import { getVaultRoot, listVaultEntries } from "../fs-ops";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

export const GET: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const vaultRoot = await getVaultRoot();
    const entries = await listVaultEntries(vaultRoot);
    return jsonOk({ entries });
  } catch (err) {
    return jsonError(500, err instanceof Error ? err.message : "Failed to list vault");
  }
};
