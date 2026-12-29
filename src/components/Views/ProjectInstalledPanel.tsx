import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Download, FileText, FolderPlus, RefreshCw } from "lucide-react";
import type {
  ProjectFileKind,
  ProjectInstalledFile,
  ProjectScanResult,
  QuireConfig,
} from "../../adapters/types";
import { AgentLogo } from "../shared/AgentLogo";
import { AnimatedCopyIcon } from "../shared/AnimatedCopyIcon";
import { ApplePopup } from "../shared/ApplePopup";

const TAB_SPRING = { type: "spring" as const, duration: 0.4, bounce: 0 };

interface ProjectInstalledPanelProps {
  config: QuireConfig | null;
  onScanProject: (projectDir?: string) => Promise<ProjectScanResult>;
  onImportProjectFile: (projectDir: string, relPath: string) => Promise<void>;
  onSelectProjectDir: (dir: string) => Promise<void>;
  onAddProjectDir: (dir: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const KIND_FILTERS: Array<{ id: "all" | ProjectFileKind; label: string }> = [
  { id: "all", label: "All" },
  { id: "skill", label: "Skills" },
  { id: "rule", label: "Rules" },
  { id: "prompt", label: "Prompts" },
  { id: "doc", label: "Docs" },
];

export function ProjectInstalledPanel({
  config,
  onScanProject,
  onImportProjectFile,
  onSelectProjectDir,
  onAddProjectDir,
  onNotify,
}: ProjectInstalledPanelProps) {
  const [scan, setScan] = useState<ProjectScanResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<"all" | ProjectFileKind>("all");
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [addingFolder, setAddingFolder] = useState(false);
  const [folderInput, setFolderInput] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);

  const activeDir = config?.active_project_dir ?? "";
  const projectDirs = config?.project_dirs ?? [];

  const runScan = useCallback(
    async (dir?: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await onScanProject(dir);
        setScan(res);
        setSelectedPath((curr) =>
          curr && res.files.some((f) => f.relPath === curr)
            ? curr
            : res.files[0]?.relPath ?? null
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not scan project folder");
      } finally {
        setLoading(false);
      }
    },
    [onScanProject]
  );

  useEffect(() => {
    void runScan(activeDir || undefined);
  }, [activeDir, runScan]);

  const filteredFiles = useMemo(() => {
    if (!scan) return [];
    if (kindFilter === "all") return scan.files;
    return scan.files.filter((f) => f.kind === kindFilter);
  }, [scan, kindFilter]);

  const activeFile: ProjectInstalledFile | null = useMemo(() => {
    if (!filteredFiles.length) return null;
    return (
      filteredFiles.find((f) => f.relPath === selectedPath) ?? filteredFiles[0]
    );
  }, [filteredFiles, selectedPath]);

  async function handleImport(file: ProjectInstalledFile) {
    if (!scan) return;
    setImporting(file.relPath);
    try {
      await onImportProjectFile(scan.projectDir, file.relPath);
      await runScan(scan.projectDir);
    } finally {
      setImporting(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Project Folder Picker + Refresh */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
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

          <button
            type="button"
            onClick={() => void runScan(activeDir || undefined)}
            disabled={loading}
            className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              strokeWidth={1.75}
            />
            <span>{loading ? "Scanning..." : "Rescan"}</span>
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
              Scan folder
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

      {/* Summary Counts + Kind Filter */}
      {scan && (
        <ApplePopup delay={0.02}>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--color-bg-surface)] px-5 py-4">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[15px] font-semibold text-[var(--color-text-primary)]">
                  {scan.projectName}
                </span>
                <span className="font-mono type-caption text-[var(--color-text-tertiary)]">
                  {scan.counts.skills} skills  {scan.counts.rules} rules  {scan.counts.prompts} prompts  {scan.counts.docs} docs
                </span>
              </div>
              <p className="font-mono type-caption text-[var(--color-text-tertiary)]">
                {scan.projectDir}
              </p>
            </div>

            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-full bg-[var(--color-bg-canvas)] p-1">
              {KIND_FILTERS.map((f) => {
                const active = kindFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setKindFilter(f.id)}
                    className={`pressable relative rounded-full px-3 py-1 type-caption font-medium transition-colors ${
                      active
                        ? "text-[var(--color-text-primary)]"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="installed-kind-pill"
                        transition={TAB_SPRING}
                        className="absolute inset-0 -z-10 rounded-full bg-[var(--color-bg-subtle)]"
                      />
                    )}
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </ApplePopup>
      )}

      {error && (
        <p
          className="rounded-2xl px-4 py-3 type-caption"
          style={{
            backgroundColor: "var(--color-danger-tint)",
            color: "var(--color-danger-ink)",
          }}
        >
          {error}
        </p>
      )}

      {/* 2-Column Installed File Browser + Markdown Preview */}
      {scan && filteredFiles.length === 0 ? (
        <div className="rounded-2xl bg-[var(--color-bg-surface)] p-10 text-center type-note text-[var(--color-text-secondary)]">
          No matching skills or Markdown files found in this folder.
        </div>
      ) : (
        scan && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <aside className="max-h-[540px] space-y-1.5 overflow-y-auto scroll-contain pr-1 lg:col-span-5">
              {filteredFiles.map((file) => {
                const active = activeFile?.relPath === file.relPath;
                return (
                  <button
                    key={file.relPath}
                    type="button"
                    onClick={() => setSelectedPath(file.relPath)}
                    className={`pressable flex w-full flex-col gap-1 rounded-xl px-3.5 py-3 text-left transition-colors ${
                      active
                        ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                        : "bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        {file.tool === "shared" ? (
                          <FileText
                            className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-tertiary)]"
                            strokeWidth={1.75}
                          />
                        ) : (
                          <AgentLogo agent={file.tool} size={14} />
                        )}
                        <span className="truncate text-sm font-medium text-[var(--color-text-primary)]">
                          {file.title}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono type-caption text-[var(--color-text-tertiary)] tabular-nums">
                        {file.tokensTotal}t
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono type-caption text-[var(--color-text-tertiary)]">
                        {file.relPath}
                      </span>
                      {file.inVault && (
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: "var(--color-ok-tint)",
                            color: "var(--color-ok-ink)",
                          }}
                        >
                          In Library
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </aside>

            {activeFile && (
              <ApplePopup delay={0.04} className="min-w-0 lg:col-span-7">
                <section className="space-y-4 rounded-2xl bg-[var(--color-bg-surface)] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        {activeFile.tool !== "shared" && (
                          <AgentLogo agent={activeFile.tool} size={16} />
                        )}
                        <h3 className="type-h3 truncate text-[var(--color-text-primary)]">
                          {activeFile.title}
                        </h3>
                      </div>
                      <p className="font-mono type-caption text-[var(--color-text-tertiary)] break-all">
                        {activeFile.relPath}  {activeFile.tokensTotal} est. tok
                      </p>
                      {activeFile.description && (
                        <p className="type-caption text-[var(--color-text-secondary)]">
                          {activeFile.description}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(activeFile.content);
                          } catch {
                            // Ignore clipboard restriction
                          }
                          setCopied(true);
                          onNotify(`Copied ${activeFile.title}`);
                          setTimeout(() => setCopied(false), 1500);
                        }}
                        className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium"
                      >
                        <AnimatedCopyIcon copied={copied} />
                        <span>{copied ? "Copied" : "Copy"}</span>
                      </button>

                      <button
                        type="button"
                        disabled={importing === activeFile.relPath}
                        onClick={() => void handleImport(activeFile)}
                        className="pressable btn-primary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3.5 pe-4 type-caption font-medium disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>
                          {importing === activeFile.relPath
                            ? "Importing..."
                            : activeFile.inVault
                            ? "Update in Library"
                            : "Import to Library"}
                        </span>
                      </button>
                    </div>
                  </div>

                  <pre className="scroll-contain max-h-[420px] overflow-auto rounded-xl bg-[var(--color-bg-canvas)] p-4 font-mono text-[13px] leading-[1.7] text-[var(--color-text-primary)] whitespace-pre-wrap break-words">
                    {activeFile.content}
                  </pre>
                </section>
              </ApplePopup>
            )}
          </div>
        )
      )}
    </div>
  );
}
