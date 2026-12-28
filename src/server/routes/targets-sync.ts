import type { APIRoute } from "astro";
import { z } from "zod";
import { AgentTargetSchema } from "../../adapters/types";
import { getVaultRoot, syncEntryTarget, unlinkEntryTarget } from "../fs-ops";
import { jsonError, jsonOk, resolveContainedPath, verifyLocalRequest } from "../security";

const SyncBodySchema = z.object({
  id: z.string().min(1),
  target: AgentTargetSchema,
  scope: z.enum(["global", "project"]).default("project"),
  strategy: z.enum(["symlink", "copy"]).default("copy"),
  action: z.enum(["link", "unlink"]).default("link"),
  confirmBackup: z.boolean().default(false),
});

export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const body = SyncBodySchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    await resolveContainedPath(vaultRoot, body.id);

    const status =
      body.action === "unlink"
        ? await unlinkEntryTarget(vaultRoot, body.id, body.target, body.scope)
        : await syncEntryTarget(
            vaultRoot,
            body.id,
            body.target,
            body.confirmBackup,
            body.scope,
            body.strategy
          );
    return jsonOk(status);
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Target sync failed");
  }
};
