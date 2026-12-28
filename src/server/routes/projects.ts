import type { APIRoute } from "astro";
import { z } from "zod";
import { getVaultRoot, readConfig, setActiveProjectDirectory } from "../fs-ops";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

const ProjectBodySchema = z.object({
  projectDir: z.string().min(1),
});

export const GET: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const vaultRoot = await getVaultRoot();
  const config = await readConfig(vaultRoot);
  return jsonOk({
    active_project_dir: config.active_project_dir,
    project_dirs: config.project_dirs,
    config,
  });
};

export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const body = ProjectBodySchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    const config = await setActiveProjectDirectory(vaultRoot, body.projectDir);
    return jsonOk(config);
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Invalid project folder");
  }
};
