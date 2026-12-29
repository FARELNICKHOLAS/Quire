import type { APIRoute } from "astro";
import { z } from "zod";
import {
  getVaultRoot,
  importProjectFileToVault,
  scanProjectDirectory,
} from "../fs-ops";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

const ImportBodySchema = z.object({
  projectDir: z.string().min(1),
  relPath: z.string().min(1),
});

export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const vaultRoot = await getVaultRoot();
    const dir = url.searchParams.get("dir") ?? undefined;
    const result = await scanProjectDirectory(vaultRoot, dir);
    return jsonOk(result);
  } catch (err) {
    return jsonError(
      400,
      err instanceof Error ? err.message : "Could not scan project folder"
    );
  }
};

export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const body = ImportBodySchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    const entry = await importProjectFileToVault(
      vaultRoot,
      body.projectDir,
      body.relPath
    );
    return jsonOk(entry, 201);
  } catch (err) {
    return jsonError(
      400,
      err instanceof Error ? err.message : "Could not import project file"
    );
  }
};
