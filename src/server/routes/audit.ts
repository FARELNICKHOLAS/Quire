import type { APIRoute } from "astro";
import { getVaultRoot, runLocalAudit } from "../fs-ops";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

export const GET: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const vaultRoot = await getVaultRoot();
    const report = await runLocalAudit(vaultRoot);
    return jsonOk(report);
  } catch (err) {
    return jsonError(500, err instanceof Error ? err.message : "Audit failed");
  }
};
