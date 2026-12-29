import { useState } from "react";
import { motion } from "framer-motion";
import { FolderPlus, Link2, Save, Unlink } from "lucide-react";
import {
  AGENT_META,
  type ProjectScanResult,
  type QuireConfig,
  type TargetLinkStatus,
  type VaultEntry,
} from "../../adapters/types";
import { LinkStateBadge } from "../shared/AgentBadge";
import { AgentLogo } from "../shared/AgentLogo";
import { SyncTopologyDiagram } from "../Visuals/SyncTopologyDiagram";
import { McpConnectPanel } from "./McpConnectPanel";
import { ProjectInstalledPanel } from "./ProjectInstalledPanel";

const TAB_SPRING = { type: "spring" as const, duration: 0.4, bounce: 0 };

interface SyncViewProps {
  mode: "demo-sandbox" | "astro-local";
  sessionToken: string;
  config: QuireConfig | null;
  entries: VaultEntry[];
  allTargets: TargetLinkStatus[];
  syncScope: "project" | "global";
  onChangeSyncScope: (scope: "project" | "global") => void;
  onSelectProjectDir: (dir: string) => Promise<void>;
  onAddProjectDir: (dir: string) => Promise<void>;
  onScanProject: (projectDir?: string) => Promise<ProjectScanResult>;
  onImportProjectFile: (projectDir: string, relPath: string) => Promise<void>;
  onSyncTarget: (status: TargetLinkStatus, strategy: "copy" | "symlink") => void;
  onUnlinkTarget: (status: TargetLinkStatus) => void;
  onOpenEntry: (entryId: string) => void;
  onNotify: (msg: string) => void;
}

export function SyncView({
  mode,
  sessionToken,
  config,
  entries,
  allTargets,
  syncScope,
  onChangeSyncScope,
  onSelectProjectDir,
  onAddProjectDir,
  onScanProject,
  onImportProjectFile,
  onSyncTarget,
  onUnlinkTarget,
  onOpenEntry,
  onNotify,
}: SyncViewProps) {
  const [syncMode, setSyncMode] = useState<"connect" | "installed" | "files">("connect");
  const [focusedEntryId, setFocusedEntryId] = useState<string>(
    entries[0]?.id ?? "skills/strict-json-review/SKILL.md"
  );
  const [addingFolder, setAddingFolder] = useState(false);
  const [folderInput, setFolderInput] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);

  const activeDir = config?.active_project_dir ?? "";
  const projectDirs = config?.project_dirs ?? [];
  const focusedEntry = entries.find((e) => e.id === focusedEntryId) ?? entries[0];
  const focusedTargets = focusedEntry
    ? allTargets.filter((t) => t.entryId === focusedEntry.id)
    : [];

  return (
    <div className="container-studio py-8 sm:py-10">
      {/* Minimal Header + Connect (MCP) vs Files Switch */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="type-title text-[var(--color-text-primary)]">Sync</h1>

          <div className="inline-flex items-center gap-1 rounded-full bg-[var(--color-bg-surface)] p-1">
            {(
              [
                { id: "connect", label: "Connect (MCP)" },
                { id: "installed", label: "In Folder" },
                { id: "files", label: "Sync Files" },
              ] as const
            ).map((tab) => {
              const active = syncMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSyncMode(tab.id)}
                  className={`pressable relative rounded-full px-3.5 py-1.5 type-caption font-medium transition-colors ${
                    active
                      ? "text-[var(--color-text-primary)]"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="sync-mode-pill"
                      transition={TAB_SPRING}
                      className="absolute inset-0 -z-10 rounded-full bg-[var(--color-bg-subtle)]"
                    />
                  )}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {syncMode === "files" && (
          <div className="inline-flex items-center gap-1 rounded-full bg-[var(--color-bg-surface)] p-1">
            {(
              [
                { id: "project", label: "Project folder" },
                { id: "global", label: "Global home" },
              ] as const
            ).map((s) => {
              const active = syncScope === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChangeSyncScope(s.id)}
                  className={`pressable relative rounded-full px-3.5 py-1.5 type-caption font-medium transition-colors ${
                    active
                      ? "text-[var(--color-accent-ink)]"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="sync-scope-pill"
                      transition={TAB_SPRING}
                      className="absolute inset-0 -z-10 rounded-full bg-[var(--color-accent-tint)]"
                    />
                  )}
                  {s.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {syncMode === "connect" ? (
        <McpConnectPanel
          mode={mode}
          sessionToken={sessionToken}
          config={config}
          onNotify={onNotify}
        />
      ) : syncMode === "installed" ? (
        <ProjectInstalledPanel
          config={config}
          onScanProject={onScanProject}
          onImportProjectFile={onImportProjectFile}
          onSelectProjectDir={onSelectProjectDir}
          onAddProjectDir={onAddProjectDir}
          onNotify={onNotify}
        />
      ) : (
        <>

      {/* Project Folder Picker */}
      {syncScope === "project" && (
        <div className="mb-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {projectDirs.map((dir) => {
              const active = dir === activeDir;
              const name = dir.split(/[\\/]/).filter(Boolean).pop() ?? dir;
              return (
                <button
                  key={dir}
                  type="button"
                  onClick={() => void onSelectProjectDir(dir)}
                  className={`pressable rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[var(--color-accent-tint)] text-[var(--color-accent-ink)]"
                      : "bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                  title={dir}
                >
                  {name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setAddingFolder((v) => !v);
                setFolderError(null);
              }}
              className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium"
            >
              <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Add folder
            </button>
          </div>

          {addingFolder && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setFolderError(null);
                if (!folderInput.trim()) return;
                try {
                  await onAddProjectDir(folderInput.trim());
                  setFolderInput("");
                  setAddingFolder(false);
                } catch (err) {
                  setFolderError(err instanceof Error ? err.message : "Invalid folder");
                }
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                value={folderInput}
                onChange={(e) => setFolderInput(e.target.value)}
                placeholder="D:\my-app"
                className="min-w-[240px] flex-1 max-w-md rounded-full bg-[var(--color-bg-surface)] px-4 py-2 font-mono text-sm text-[var(--color-text-primary)] outline-none"
              />
              <button
                type="submit"
                className="pressable btn-primary rounded-full px-4 py-2 text-sm font-medium"
              >
                Use
              </button>
              {folderError && (
                <p
                  className="w-full type-caption"
                  style={{ color: "var(--color-danger-ink)" }}
                >
                  {folderError}
                </p>
              )}
            </form>
          )}
        </div>
      )}

      {/* Live Hub-and-Spoke Topology Visualizer */}
      {focusedEntry && (
        <div className="mb-8">
          <SyncTopologyDiagram
            entryTitle={focusedEntry.title}
            destinationLabel={syncScope === "project" ? activeDir || "./" : "~/"}
            targets={focusedTargets}
          />
        </div>
      )}

      {/* Focused File Selector + Clean Target Rows */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <aside className="space-y-1 lg:col-span-4">
          {entries.map((entry) => {
            const active = entry.id === focusedEntry?.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setFocusedEntryId(entry.id)}
                className={`pressable flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)]"
                }`}
              >
                <span className="truncate text-sm font-medium">{entry.title}</span>
                <span className="type-caption capitalize text-[var(--color-text-tertiary)]">
                  {entry.kind}
                </span>
              </button>
            );
          })}
        </aside>

        {focusedEntry && (
          <section className="space-y-3 lg:col-span-8">
            <div className="flex items-baseline justify-between gap-3 pb-1">
              <button
                type="button"
                onClick={() => onOpenEntry(focusedEntry.id)}
                className="type-h3 text-[var(--color-text-primary)] hover:underline"
              >
                {focusedEntry.title}
              </button>
              <span className="font-mono type-caption text-[var(--color-text-tertiary)]">
                {focusedEntry.id}
              </span>
            </div>

            <div className="space-y-3">
              {focusedTargets.map((st) => (
                <div
                  key={`${st.entryId}:${st.target}`}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--color-bg-surface)] p-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2.5">
                      <AgentLogo agent={st.target} size={15} className="text-[var(--color-text-primary)]" />
                      <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {AGENT_META[st.target].label}
                      </span>
                      <LinkStateBadge state={st.state} />
                    </div>
                    <p
                      className="truncate font-mono type-caption text-[var(--color-text-tertiary)]"
                      title={st.destinationPath}
                    >
                      {st.destinationPath}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {st.state === "linked" ? (
                      <button
                        type="button"
                        onClick={() => onUnlinkTarget(st)}
                        className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 type-caption font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-danger-ink)]"
                      >
                        <Unlink className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Unlink
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onSyncTarget(st, "copy")}
                          className={`pressable inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium ${
                            st.state === "copied-drifted" ? "btn-primary" : "btn-secondary"
                          }`}
                        >
                          <Save className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {st.state === "copied-drifted" ? "Update" : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSyncTarget(st, "symlink")}
                          className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 type-caption font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]"
                        >
                          <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Link
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
        </>
      )}
    </div>
  );
}
