import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { APIRoute } from "astro";
import { z } from "zod";
import { AgentTargetSchema } from "../../adapters/types";
import { buildAgentConnectors } from "../../core/connectors";
import { getVaultRoot, readConfig } from "../fs-ops";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

const InstallBodySchema = z.object({
  target: AgentTargetSchema,
});

function expandTargetConfigPath(p: string, projectDir: string): string {
  if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
  if (path.isAbsolute(p)) return p;
  return path.resolve(projectDir, p);
}

async function isQuireConfiguredInJson(filePath: string): Promise<boolean> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as { mcpServers?: Record<string, unknown> };
    return Boolean(parsed?.mcpServers && "quire" in parsed.mcpServers);
  } catch {
    return false;
  }
}

export const GET: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const vaultRoot = await getVaultRoot();
  const config = await readConfig(vaultRoot);
  const quireRoot = process.cwd();
  const projectDir = config.active_project_dir || quireRoot;

  const connectors = buildAgentConnectors({
    quireRoot,
    vaultPath: vaultRoot,
    projectDir,
  });

  const enriched = await Promise.all(
    connectors.map(async (c) => {
      const absCfg = expandTargetConfigPath(c.configPath, projectDir);
      const connected =
        c.configPath.endsWith(".json") ? await isQuireConfiguredInJson(absCfg) : false;
      return { ...c, connected };
    })
  );

  return jsonOk({
    quireRoot,
    vaultRoot,
    projectDir,
    connectors: enriched,
  });
};

/**
 * Safely merges Quire's MCP entry into .mcp.json (Claude Code), .cursor/mcp.json (Cursor),
 * or ~/.gemini/antigravity/mcp_config.json (Antigravity) without overwriting existing MCP servers.
 */
export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  try {
    const body = InstallBodySchema.parse(await request.json());
    const vaultRoot = await getVaultRoot();
    const config = await readConfig(vaultRoot);
    const quireRoot = process.cwd();
    const projectDir = config.active_project_dir || quireRoot;

    const connectors = buildAgentConnectors({
      quireRoot,
      vaultPath: vaultRoot,
      projectDir,
    });
    const connector = connectors.find((c) => c.target === body.target);
    if (!connector) return jsonError(404, "Unknown target");

    if (!connector.configPath.endsWith(".json")) {
      return jsonOk({
        installed: false,
        message: `Run CLI command for ${connector.label}`,
        cliCommand: connector.cliCommand,
      });
    }

    const absCfg = expandTargetConfigPath(connector.configPath, projectDir);
    await fs.mkdir(path.dirname(absCfg), { recursive: true });

    let existing: Record<string, unknown> = {};
    try {
      const raw = await fs.readFile(absCfg, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") existing = parsed as Record<string, unknown>;
    } catch {
      existing = {};
    }

    const mcpBin = path.join(quireRoot, "bin", "quire-mcp.mjs").replace(/\\/g, "/");
    const mcpServers = {
      ...((existing.mcpServers as Record<string, unknown> | undefined) ?? {}),
      quire: {
        command: "node",
        args: [mcpBin, vaultRoot.replace(/\\/g, "/")],
      },
    };

    await fs.writeFile(
      absCfg,
      `${JSON.stringify({ ...existing, mcpServers }, null, 2)}\n`,
      "utf8"
    );

    return jsonOk({
      installed: true,
      configPath: absCfg,
      target: body.target,
    });
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Failed to install MCP connector");
  }
};
