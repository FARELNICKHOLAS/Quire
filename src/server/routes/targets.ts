import type { APIRoute } from "astro";
import {
  getVaultRoot,
  inspectEntryTargets,
  listVaultEntries,
  readConfig,
} from "../fs-ops";
import { jsonError, jsonOk, resolveContainedPath, verifyLocalRequest } from "../security";

export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const vaultRoot = await getVaultRoot();
    const config = await readConfig(vaultRoot);
    const id = url.searchParams.get("id");
    const scope = url.searchParams.get("scope") === "global" ? "global" : "project";

    if (id) {
      await resolveContainedPath(vaultRoot, id);
      const kind = id.startsWith("skills/")
        ? "skill"
        : id.startsWith("rules/")
        ? "rule"
        : "prompt";
      const targets = await inspectEntryTargets(vaultRoot, id, kind, config, scope);
      return jsonOk({ targets });
    }

    const entries = await listVaultEntries(vaultRoot);
    const all = [];
    for (const e of entries) {
      all.push(...(await inspectEntryTargets(vaultRoot, e.id, e.kind, config, scope)));
    }
    return jsonOk({ targets: all });
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Failed to inspect targets");
  }
};
