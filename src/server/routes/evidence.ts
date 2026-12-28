import type { APIRoute } from "astro";
import { EvidenceUploadSchema } from "../../adapters/types";
import { appendEntryEvidence, getVaultRoot, listEntryEvidence } from "../fs-ops";
import { jsonError, jsonOk, resolveContainedPath, verifyLocalRequest } from "../security";

export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const id = url.searchParams.get("id");
  if (!id) return jsonError(400, "Missing ?id=<entryId>");

  try {
    const vaultRoot = await getVaultRoot();
    await resolveContainedPath(vaultRoot, id);
    const items = await listEntryEvidence(vaultRoot, id);
    return jsonOk({ items });
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Failed to list evidence");
  }
};

export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const body = EvidenceUploadSchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    await resolveContainedPath(vaultRoot, body.entryId);
    const item = await appendEntryEvidence(vaultRoot, body);
    return jsonOk(item, 201);
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Failed to store evidence");
  }
};
