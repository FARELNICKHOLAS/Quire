import { useState } from "react";
import { FolderOpen, FolderPlus, Link2, Save, Unlink } from "lucide-react";
import {
  AGENT_META,
  type QuireConfig,
  type TargetLinkStatus,
  type VaultEntry,
} from "../../adapters/types";
import { LinkStateBadge } from "../shared/AgentBadge";

interface SyncViewProps {
  config: QuireConfig | null;
  entries: VaultEntry[];
  allTargets: TargetLinkStatus[];
  syncScope: "project" | "global";
  onChangeSyncScope: (scope: "project" | "global") => void;
  onSelectProjectDir: (dir: string) => Promise<void>;
  onAddProjectDir: (dir: string) => Promise<void>;
  onSyncTarget: (status: TargetLinkStatus, strategy: "copy" | "symlink") => void;
  onUnlinkTarget: (status: TargetLinkStatus) => void;
  onOpenEntry: (entryId: string) => void;
}

export function SyncView({
  config,
  entries,
  allTargets,
  syncScope,
  onChangeSyncScope,
  onSelectProjectDir,
  onAddProjectDir,
  onSyncTarget,
  onUnlinkTarget,
  onOpenEntry,
}: SyncViewProps) {
  const [addingFolder, setAddingFolder] = useState(false);
  const [folderInput, setFolderInput] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);

  const activeDir = config?.active_project_dir ?? "";
  const projectDirs = config?.project_dirs ?? [];

  return (
    <div className="container-studio py-8 sm:py-10">
      <div className="mb-8">
        <h1 className="type-title text-[var(--color-text-primary)]">Sync</h1>
        <p className="type-note mt-1.5 max-w-[58ch] text-[var(--color-text-secondary)]">
          Save or link your skills, rules, and prompts directly inside the project folder where you use them, or into your global home folder.
        </p>
      </div>

      {/* Project Folder & Scope Bar */}
      <section className="mb-10 space-y-4 rounded-2xl bg-[var(--color-bg-surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="h-4 w-4 text-[var(--color-accent-ink)]" strokeWidth={1.75} />
            <h2 className="type-h3 text-[var(--color-text-primary)]">
              Destination folder
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeSyncScope("project")}
              className={`pressable rounded-full px-3.5 py-1.5 type-caption font-medium transition-colors ${
                syncScope === "project"
                  ? "btn-primary"
                  : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]"
              }`}
            >
              Project folder
            </button>
            <button
              type="button"
              onClick={() => onChangeSyncScope("global")}
              className={`pressable rounded-full px-3.5 py-1.5 type-caption font-medium transition-colors ${
                syncScope === "global"
                  ? "btn-primary"
                  : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]"
              }`}
            >
              Global home
            </button>
          </div>
        </div>

        {syncScope === "project" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {projectDirs.map((dir) => {
                const active = dir === activeDir;
                const folderName = dir.split(/[\\/]/).filter(Boolean).pop() ?? dir;
                return (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => void onSelectProjectDir(dir)}
                    className={`pressable rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-[var(--color-accent-tint)] text-[var(--color-accent-ink)]"
                        : "bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                    title={dir}
                  >
                    {folderName}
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

            {activeDir && (
              <p className="font-mono type-caption text-[var(--color-text-tertiary)]">
                Saving into {activeDir} (Claude skills go to .claude/skills, prompts go to .claude/commands)
              </p>
            )}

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
                    setFolderError(
                      err instanceof Error ? err.message : "Could not add folder"
                    );
                  }
                }}
                className="flex flex-wrap items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={folderInput}
                  onChange={(e) => setFolderInput(e.target.value)}
                  placeholder="Paste full project path, e.g. D:\my-nextjs-app"
                  className="min-w-[260px] flex-1 rounded-xl bg-[var(--color-bg-canvas)] px-3.5 py-2 font-mono text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] outline-none"
                />
                <button
                  type="submit"
                  className="pressable btn-primary rounded-full px-4 py-2 text-sm font-medium"
                >
                  Use folder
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
        ) : (
          <p className="type-caption text-[var(--color-text-secondary)]">
            Global mode saves skills into your user home folders (~/.claude/skills, ~/.agents/skills, ~/.cursor/skills) so every project sees them automatically.
          </p>
        )}
      </section>

      {/* All Vault Entries (Skills, Rules, AND Prompts) */}
      <div className="space-y-8">
        {entries.map((entry) => {
          const targets = allTargets.filter((t) => t.entryId === entry.id);
          return (
            <section
              key={entry.id}
              className="space-y-4 rounded-2xl bg-[var(--color-bg-surface)] p-6"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenEntry(entry.id)}
                    className="type-h3 text-[var(--color-text-primary)] hover:underline"
                  >
                    {entry.title}
                  </button>
                  <p className="mt-0.5 font-mono type-caption text-[var(--color-text-tertiary)]">
                    {entry.id}
                  </p>
                </div>
                <span className="type-caption capitalize text-[var(--color-text-tertiary)]">
                  {entry.kind}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {targets.map((st) => (
                  <div
                    key={`${st.entryId}:${st.target}`}
                    className="flex flex-col justify-between gap-3 rounded-xl bg-[var(--color-bg-canvas)] p-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[var(--color-text-primary)]">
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
                      {st.driftReason && (
                        <p
                          className="type-caption"
                          style={{ color: "var(--color-warn-ink)" }}
                        >
                          {st.driftReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      {st.state === "linked" ? (
                        <button
                          type="button"
                          onClick={() => onUnlinkTarget(st)}
                          className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 type-caption font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-danger-ink)]"
                        >
                          <Unlink className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Remove link
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onSyncTarget(st, "copy")}
                            className={`pressable inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium ${
                              st.state === "copied-drifted" ? "btn-primary" : "btn-secondary"
                            }`}
                            title="Write a pure Markdown copy directly into this folder so it can be committed in that repo"
                          >
                            <Save className="h-3.5 w-3.5" strokeWidth={1.75} />
                            {st.state === "copied-drifted"
                              ? "Back up and save"
                              : "Save to folder"}
                          </button>
                          <button
                            type="button"
                            onClick={() => onSyncTarget(st, "symlink")}
                            className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 type-caption font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]"
                            title="Create a symlink pointing back to your Quire vault"
                          >
                            <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Symlink
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
