import type { APIRoute } from "astro";
import { z } from "zod";
import { AgentTargetSchema, EntryKindSchema } from "../../adapters/types";
import {
  createVaultEntry,
  getVaultRoot,
  MtimeConflictError,
  readVaultEntry,
  writeVaultEntry,
} from "../fs-ops";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

const PutBodySchema = z.object({
  content: z.string(),
  expectedMtimeMs: z.number().optional(),
});

const PostBodySchema = z.object({
  kind: EntryKindSchema,
  slug: z.string().min(1),
  title: z.string().optional(),
  agentOwner: AgentTargetSchema.optional(),
  content: z.string().optional(),
});

export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const id = url.searchParams.get("id");
  if (!id) return jsonError(400, "Missing ?id=<path> query parameter");

  try {
    const vaultRoot = await getVaultRoot();
    const doc = await readVaultEntry(vaultRoot, id);
    return jsonOk(doc);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to read entry";
    const status = /traversal|escapes/i.test(msg) ? 403 : 404;
    return jsonError(status, msg);
  }
};

export const PUT: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const id = url.searchParams.get("id");
  if (!id) return jsonError(400, "Missing ?id=<path> query parameter");

  try {
    const body = PutBodySchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    const doc = await writeVaultEntry(vaultRoot, id, body.content, body.expectedMtimeMs);
    return jsonOk(doc);
  } catch (err) {
    if (err instanceof MtimeConflictError) {
      return jsonError(409, err.message);
    }
    const msg = err instanceof Error ? err.message : "Failed to write entry";
    const status = /traversal|escapes/i.test(msg) ? 403 : 400;
    return jsonError(status, msg);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const body = PostBodySchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    const entry = await createVaultEntry(vaultRoot, body);
    return jsonOk(entry, 201);
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Failed to create entry");
  }
};
