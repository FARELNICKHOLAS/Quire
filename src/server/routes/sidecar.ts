import type { APIRoute } from "astro";
import { EntrySidecarSchema } from "../../adapters/types";
import { getVaultRoot, readEntrySidecar, writeEntrySidecar } from "../fs-ops";
import { jsonError, jsonOk, resolveContainedPath, verifyLocalRequest } from "../security";

export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const id = url.searchParams.get("id");
  if (!id) return jsonError(400, "Missing ?id=<path>");

  try {
    const vaultRoot = await getVaultRoot();
    await resolveContainedPath(vaultRoot, id);
    const sidecar = await readEntrySidecar(vaultRoot, id);
    return jsonOk(sidecar);
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Failed to read sidecar");
  }
};

export const PUT: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const id = url.searchParams.get("id");
  if (!id) return jsonError(400, "Missing ?id=<path>");

  try {
    const body = EntrySidecarSchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    await resolveContainedPath(vaultRoot, id);
    await writeEntrySidecar(vaultRoot, id, body);
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Failed to write sidecar");
  }
};
