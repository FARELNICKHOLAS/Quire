import type { APIRoute } from "astro";
import { RecipeSchema } from "../../adapters/types";
import { getVaultRoot, listVaultRecipes, saveVaultRecipe } from "../fs-ops";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

export const GET: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const vaultRoot = await getVaultRoot();
  const recipes = await listVaultRecipes(vaultRoot);
  return jsonOk({ recipes });
};

export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const body = RecipeSchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    const saved = await saveVaultRecipe(vaultRoot, body);
    return jsonOk(saved, 201);
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Failed to save recipe");
  }
};

export const PUT: APIRoute = POST;
