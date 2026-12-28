import path from "node:path";
import type { APIRoute } from "astro";
import { getVaultRoot, isGitRepo, readConfig } from "../fs-ops";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

export const GET: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const vaultRoot = await getVaultRoot();
  const [gitInitialized, config] = await Promise.all([
    isGitRepo(vaultRoot),
    readConfig(vaultRoot),
  ]);

  return jsonOk({
    mode: "astro-local",
    vaultName: path.basename(vaultRoot),
    vaultRoot,
    gitInitialized,
    localRunnerEnabled: config.local_runner.enabled,
    config,
  });
};
