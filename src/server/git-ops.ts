import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Revision } from "../adapters/types";
import { assertSafeGitArgs, assertValidGitSha } from "./security";

const execFileAsync = promisify(execFile);

async function runGit(
  vaultRoot: string,
  subcommand: string,
  args: string[]
): Promise<{ stdout: string; stderr: string }> {
  assertSafeGitArgs(subcommand, args);
  const { stdout, stderr } = await execFileAsync("git", [subcommand, ...args], {
    cwd: vaultRoot,
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024,
  });
  return { stdout, stderr };
}

export async function isGitRepo(vaultRoot: string): Promise<boolean> {
  try {
    const { stdout } = await runGit(vaultRoot, "rev-parse", ["--is-inside-work-tree"]);
    return stdout.trim() === "true";
  } catch {
    return false;
  }
}

export async function initGitRepo(vaultRoot: string): Promise<void> {
  await runGit(vaultRoot, "init", []);
}

/**
 * Returns a Set of vault-relative POSIX paths that have uncommitted or untracked changes.
 */
export async function getDirtyPathSet(vaultRoot: string): Promise<Set<string>> {
  const dirty = new Set<string>();
  if (!(await isGitRepo(vaultRoot))) return dirty;
  try {
    const { stdout } = await runGit(vaultRoot, "status", ["--porcelain=v1", "-uall"]);
    for (const line of stdout.split(/\r?\n/)) {
      if (line.length < 4) continue;
      let rel = line.slice(3).trim();
      // Handle renamed format: "old -> new"
      if (rel.includes(" -> ")) {
        rel = rel.split(" -> ").pop()!.trim();
      }
      rel = rel.replace(/^"|"$/g, "").replace(/\\/g, "/");
      if (rel) dirty.add(rel);
    }
  } catch {
    // Graceful degradation on empty/unborn repo
  }
  return dirty;
}

const LOG_FIELD_SEP = "\x1f";
const LOG_REC_SEP = "\x1e";

export async function getFileRevisions(
  vaultRoot: string,
  entryRelPath: string
): Promise<Revision[]> {
  if (!(await isGitRepo(vaultRoot))) return [];
  const posixPath = entryRelPath.replace(/\\/g, "/");
  try {
    const { stdout } = await runGit(vaultRoot, "log", [
      "--follow",
      `--format=%H${LOG_FIELD_SEP}%aI${LOG_FIELD_SEP}%an${LOG_FIELD_SEP}%s${LOG_REC_SEP}`,
      "--",
      posixPath,
    ]);

    const revisions: Revision[] = [];
    for (const raw of stdout.split(LOG_REC_SEP)) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const [sha, date, author, message] = trimmed.split(LOG_FIELD_SEP);
      if (!sha) continue;
      revisions.push({
        sha,
        shortSha: sha.slice(0, 7),
        date: date || new Date().toISOString(),
        author: author || "local",
        message: message || "",
        noteAgents: [],
        evidenceIds: [],
      });
    }
    return revisions;
  } catch {
    return [];
  }
}

export async function getFileAtRevision(
  vaultRoot: string,
  entryRelPath: string,
  sha: string
): Promise<string> {
  assertValidGitSha(sha);
  const posixPath = entryRelPath.replace(/\\/g, "/");
  const { stdout } = await runGit(vaultRoot, "show", [`${sha}:${posixPath}`]);
  return stdout;
}

/**
 * Safe forward snapshot commit for a single vault entry. Never rewrites history.
 */
export async function commitEntrySnapshot(
  vaultRoot: string,
  entryRelPath: string,
  message: string
): Promise<Revision> {
  const posixPath = entryRelPath.replace(/\\/g, "/");
  if (!(await isGitRepo(vaultRoot))) {
    await initGitRepo(vaultRoot);
  }
  await runGit(vaultRoot, "add", ["--", posixPath]);
  const cleanMsg = message.trim() || `quire(${posixPath}): update content`;
  await runGit(vaultRoot, "commit", ["-m", cleanMsg, "--", posixPath]);

  const revs = await getFileRevisions(vaultRoot, posixPath);
  if (!revs[0]) {
    throw new Error("Snapshot committed but revision log could not be read");
  }
  return revs[0];
}
