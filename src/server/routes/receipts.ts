import type { APIRoute } from "astro";
import { UsageReceiptSchema } from "../../adapters/types";
import { appendVaultReceipt, getVaultRoot, listVaultReceipts } from "../fs-ops";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

const CreateReceiptSchema = UsageReceiptSchema.omit({ id: true, created_at: true });

export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const entryId = url.searchParams.get("entryId") ?? undefined;
  const recipeId = url.searchParams.get("recipeId") ?? undefined;
  const vaultRoot = await getVaultRoot();
  const receipts = await listVaultReceipts(vaultRoot, { entryId, recipeId });
  return jsonOk({ receipts });
};

export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const body = CreateReceiptSchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    const created = await appendVaultReceipt(vaultRoot, body);
    return jsonOk(created, 201);
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Failed to save receipt");
  }
};
