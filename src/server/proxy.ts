import fs from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { assertNoSecretsInValue, isLoopbackHost } from "./security";

/**
 * Prevents SSRF: the optional local model proxy only talks to loopback endpoints
 * (LM Studio localhost:1234, Ollama localhost:11434, or custom 127.0.0.1/localhost URLs).
 */
export function assertSafeLocalModelUrl(baseUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error(`Invalid local model URL: ${baseUrl}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported protocol: ${parsed.protocol}`);
  }
  if (!isLoopbackHost(parsed.host)) {
    throw new Error(
      `Local model proxy only allows loopback hosts (localhost, 127.0.0.1, [::1]); rejected ${parsed.host}`
    );
  }
  return parsed;
}

export async function probeLocalModels(baseUrl: string): Promise<{
  reachable: boolean;
  models: string[];
  error?: string;
}> {
  const safe = assertSafeLocalModelUrl(baseUrl);
  const endpoint = `${safe.toString().replace(/\/+$/, "")}/models`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);

  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) {
      return { reachable: false, models: [], error: `Server returned HTTP ${res.status}` };
    }
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    const models = (json.data ?? [])
      .map((m) => m.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    return { reachable: true, models };
  } catch (err) {
    return {
      reachable: false,
      models: [],
      error: err instanceof Error ? err.message : "Local model server offline",
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface LocalTraceRecord {
  id: string;
  created_at: string;
  entry_id?: string;
  base_url: string;
  model: string;
  ttft_ms: number | null;
  total_ms: number;
  prompt: string;
  output: string;
}

/**
 * Optionally saves a local test trace under gitignored `.quire/runs/`.
 */
export async function saveLocalRunTrace(
  vaultRoot: string,
  trace: Omit<LocalTraceRecord, "id" | "created_at">
): Promise<string> {
  const created_at = new Date().toISOString();
  const id = `${created_at.slice(0, 19).replace(/:/g, "-")}-${trace.model
    .replace(/[^a-z0-9-]+/gi, "-")
    .toLowerCase()}`;
  const full: LocalTraceRecord = { id, created_at, ...trace };
  assertNoSecretsInValue(full);

  const runsDir = path.join(vaultRoot, ".quire", "runs");
  await fs.mkdir(runsDir, { recursive: true });
  const filePath = path.join(runsDir, `${id}.yaml`);
  await fs.writeFile(filePath, YAML.stringify(full), "utf8");
  return `.quire/runs/${id}.yaml`;
}
