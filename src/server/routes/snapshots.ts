import type { APIRoute } from "astro";
import { z } from "zod";
import { commitEntrySnapshot, getVaultRoot } from "../fs-ops";
import { jsonError, jsonOk, resolveContainedPath, verifyLocalRequest } from "../security";

const SnapshotBodySchema = z.object({
  id: z.string().min(1),
  message: z.string().default(""),
});

export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const body = SnapshotBodySchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    await resolveContainedPath(vaultRoot, body.id);
    const revision = await commitEntrySnapshot(vaultRoot, body.id, body.message);
    return jsonOk(revision, 201);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Snapshot commit failed";
    return jsonError(/traversal|escapes/i.test(msg) ? 403 : 400, msg);
  }
};
