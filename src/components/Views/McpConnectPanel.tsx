import { useEffect, useState } from "react";
import { Plug, Terminal } from "lucide-react";
import type { AgentTarget, QuireConfig } from "../../adapters/types";
import { buildAgentConnectors, type AgentMcpConnector } from "../../core/connectors";
import { AgentLogo, AgentLogoSvgNode } from "../shared/AgentLogo";
import { AnimatedCopyIcon } from "../shared/AnimatedCopyIcon";
import { ApplePopup } from "../shared/ApplePopup";

interface ConnectorWithStatus extends AgentMcpConnector {
  connected?: boolean;
}

interface McpConnectPanelProps {
  mode: "demo-sandbox" | "astro-local";
  sessionToken: string;
  config: QuireConfig | null;
  onNotify: (msg: string) => void;
}

export function McpConnectPanel({
  mode,
  sessionToken,
  config,
  onNotify,
}: McpConnectPanelProps) {
  const [connectors, setConnectors] = useState<ConnectorWithStatus[]>(() =>
    buildAgentConnectors({
      quireRoot: "D:/Quire",
      vaultPath: "D:/Quire/.quire-local-vault",
      projectDir: config?.active_project_dir || "D:/Quire",
    })
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [installing, setInstalling] = useState<AgentTarget | null>(null);

  useEffect(() => {
    if (mode === "astro-local") {
      fetch("/api/connectors", { credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { connectors?: ConnectorWithStatus[] } | null) => {
          if (data?.connectors) setConnectors(data.connectors);
        })
        .catch(() => {
          // Keep fallback preview connectors
        });
    } else {
      setConnectors(
        buildAgentConnectors({
          quireRoot: "D:/Quire",
          vaultPath: "D:/Quire/.quire-local-vault",
          projectDir: config?.active_project_dir || "D:/Quire",
        })
      );
    }
  }, [mode, config?.active_project_dir]);

  async function copyText(key: string, text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard restriction
    }
    setCopiedKey(key);
    onNotify(`Copied ${label}`);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1500);
  }

  async function installConnector(target: AgentTarget) {
    if (mode !== "astro-local") {
      onNotify("Run pnpm dev:local to auto-write MCP config files");
      return;
    }
    setInstalling(target);
    try {
      const res = await fetch("/api/connectors", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Quire-Token": sessionToken,
        },
        body: JSON.stringify({ target }),
        credentials: "same-origin",
      });
      const data = (await res.json()) as {
        installed?: boolean;
        configPath?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Install failed");
      if (data.installed) {
        setConnectors((prev) =>
          prev.map((c) => (c.target === target ? { ...c, connected: true } : c))
        );
        onNotify(`Connected Quire MCP in ${data.configPath}`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not write MCP config");
    } finally {
      setInstalling(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* Live MCP Bridge Visualizer */}
      <ApplePopup delay={0.02}>
      <div className="overflow-hidden rounded-2xl bg-[var(--color-bg-surface)] px-4 py-5 sm:px-6">
        <svg
          viewBox="0 0 880 184"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Quire MCP connects directly to Claude Code, Codex, Antigravity, and Cursor"
        >
          {[32, 72, 112, 152].map((y, idx) => {
            const c = connectors[idx];
            const path = `M 254 92 C 370 92, 410 ${y}, 564 ${y}`;
            return (
              <g key={y}>
                <path
                  d={path}
                  fill="none"
                  stroke={
                    c?.connected ? "var(--color-ok-ink)" : "var(--color-accent-solid)"
                  }
                  strokeWidth="1.5"
                  opacity={c?.connected ? "0.75" : "0.45"}
                />
                <path
                  d={path}
                  fill="none"
                  stroke={
                    c?.connected ? "var(--color-ok-ink)" : "var(--color-accent-solid)"
                  }
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  className={idx % 2 === 0 ? "diagram-pulse" : "diagram-pulse-slow"}
                />
              </g>
            );
          })}

          {/* Left: Quire MCP Server Hub */}
          <rect
            x="16"
            y="40"
            width="238"
            height="104"
            rx="18"
            fill="var(--color-bg-elevated)"
            stroke="var(--color-accent-solid)"
            strokeWidth="1.4"
          />
          <text
            x="36"
            y="72"
            fill="var(--color-text-primary)"
            fontSize="16"
            fontWeight="600"
            fontFamily="var(--font-sans)"
          >
            Quire MCP
          </text>
          <text
            x="36"
            y="95"
            fill="var(--color-text-secondary)"
            fontSize="12"
            fontFamily="var(--font-mono)"
          >
            read  create  edit  snapshot
          </text>
          <text
            x="36"
            y="114"
            fill="var(--color-text-secondary)"
            fontSize="12"
            fontFamily="var(--font-mono)"
          >
            proof  notes  stacks  sync
          </text>
          <text
            x="36"
            y="133"
            fill="var(--color-accent-ink)"
            fontSize="11.5"
            fontFamily="var(--font-sans)"
          >
            18 tools  full read + write
          </text>

          {/* Right: 4 Connected AI Tools */}
          {connectors.map((c, idx) => {
            const y = [32, 72, 112, 152][idx];
            return (
              <g key={c.target}>
                <rect
                  x="564"
                  y={y - 16}
                  width="300"
                  height="32"
                  rx="10"
                  fill={c.connected ? "var(--color-ok-tint)" : "var(--color-bg-canvas)"}
                  stroke={
                    c.connected ? "var(--color-ok-ink)" : "var(--color-border-subtle)"
                  }
                  strokeOpacity={c.connected ? "0.45" : "0.9"}
                />
                <AgentLogoSvgNode
                  agent={c.target}
                  x={578}
                  y={y - 7.5}
                  size={15}
                  color="var(--color-text-primary)"
                />
                <text
                  x="602"
                  y={y + 4}
                  fill="var(--color-text-primary)"
                  fontSize="13"
                  fontWeight="500"
                  fontFamily="var(--font-sans)"
                >
                  {c.label}
                </text>
                <text
                  x="848"
                  y={y + 4}
                  textAnchor="end"
                  fill={
                    c.connected
                      ? "var(--color-ok-ink)"
                      : "var(--color-text-tertiary)"
                  }
                  fontSize="11.5"
                  fontFamily="var(--font-mono)"
                >
                  {c.connected ? "Connected" : "MCP stdio"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      </ApplePopup>

      {/* Compact Agent Tool Surface (17 full read + write MCP tools) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: "Files & Git",
            tools: ["list_library", "get_entry", "create_entry", "update_entry", "save_snapshot", "list_revisions"],
          },
          {
            title: "Proof & Memory",
            tools: ["add_proof", "list_proof", "add_note", "save_test_case", "get_sidecar"],
          },
          {
            title: "Stacks & Runs",
            tools: ["get_stack", "save_stack", "log_receipt", "list_receipts"],
          },
          {
            title: "Sync & Health",
            tools: ["sync_target", "scan_project", "run_health_audit"],
          },
        ].map((group) => (
          <div
            key={group.title}
            className="rounded-2xl bg-[var(--color-bg-surface)] px-4 py-3.5"
          >
            <p className="mb-2 text-sm font-medium text-[var(--color-text-primary)]">
              {group.title}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {group.tools.map((t) => (
                <span
                  key={t}
                  className="rounded-md bg-[var(--color-bg-canvas)] px-2 py-0.5 font-mono text-xs text-[var(--color-text-secondary)]"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 4 Tool Connector Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {connectors.map((c, idx) => {
          const isJsonTarget = c.configPath.endsWith(".json");
          return (
            <ApplePopup key={c.target} delay={0.08 + idx * 0.04}>
            <section
              className="apple-hover-lift flex h-full flex-col justify-between gap-4 rounded-2xl bg-[var(--color-bg-surface)] p-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
                      <AgentLogo agent={c.target} size={17} />
                    </span>
                    <h3 className="type-h3 text-[var(--color-text-primary)]">{c.label}</h3>
                  </div>
                  <span
                    className="rounded-full px-2.5 py-0.5 type-caption font-medium"
                    style={
                      c.connected
                        ? {
                            backgroundColor: "var(--color-ok-tint)",
                            color: "var(--color-ok-ink)",
                          }
                        : {
                            backgroundColor: "var(--color-bg-subtle)",
                            color: "var(--color-text-secondary)",
                          }
                    }
                  >
                    {c.connected ? "Connected" : c.method === "cli" ? "CLI" : "Config"}
                  </span>
                </div>

                {c.cliCommand ? (
                  <div className="rounded-xl bg-[var(--color-bg-canvas)] p-3.5 font-mono type-caption text-[var(--color-text-primary)] break-all">
                    <span className="me-2 inline-flex align-middle text-[var(--color-text-tertiary)]">
                      <Terminal className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </span>
                    {c.cliCommand}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="font-mono type-caption text-[var(--color-text-tertiary)]">
                      {c.configPath}
                    </p>
                    <pre className="overflow-x-auto rounded-xl bg-[var(--color-bg-canvas)] p-3.5 font-mono type-caption text-[var(--color-text-secondary)]">
                      {c.jsonSnippet}
                    </pre>
                  </div>
                )}

                <p className="type-caption text-[var(--color-text-secondary)]">
                  Then just ask: <span className="text-[var(--color-text-primary)]">"{c.examplePrompt}"</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {c.cliCommand && (
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(`cli-${c.target}`, c.cliCommand!, `${c.label} command`)
                    }
                    className="pressable btn-primary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3.5 pe-4 type-caption font-medium"
                  >
                    <AnimatedCopyIcon copied={copiedKey === `cli-${c.target}`} />
                    <span>{copiedKey === `cli-${c.target}` ? "Copied" : "Copy command"}</span>
                  </button>
                )}

                {isJsonTarget && (
                  <button
                    type="button"
                    disabled={installing === c.target}
                    onClick={() => void installConnector(c.target)}
                    className={`pressable inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3.5 pe-4 type-caption font-medium ${
                      c.cliCommand ? "btn-secondary" : "btn-primary"
                    }`}
                  >
                    <Plug className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>
                      {installing === c.target
                        ? "Writing..."
                        : c.connected
                        ? "Reconnect"
                        : `Write ${c.configPath.split("/").pop()}`}
                    </span>
                  </button>
                )}

                {!c.cliCommand && (
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(`json-${c.target}`, c.jsonSnippet, `${c.label} JSON`)
                    }
                    className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium"
                  >
                    <AnimatedCopyIcon copied={copiedKey === `json-${c.target}`} />
                    <span>{copiedKey === `json-${c.target}` ? "Copied" : "Copy JSON"}</span>
                  </button>
                )}
              </div>
            </section>
            </ApplePopup>
          );
        })}
      </div>
    </div>
  );
}
