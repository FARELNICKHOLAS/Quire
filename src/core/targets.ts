import type {
  AgentTarget,
  BudgetsConfig,
  EntryKind,
  LinkState,
  QuireConfig,
  TargetLinkStatus,
} from "../adapters/types";
import { ALL_AGENT_TARGETS } from "../adapters/types";

export const DEFAULT_BUDGETS: BudgetsConfig = {
  always_on_rules_warn: 2000,
  skill_description_warn: 80,
  skill_body_warn: 1500,
  collision_similarity_warn: 0.45,
};

export const DEFAULT_QUIRE_CONFIG: QuireConfig = {
  server: {
    host: "127.0.0.1",
    port: 4321,
  },
  active_project_dir: "D:/Quire",
  project_dirs: ["D:/Quire", "D:/fortsight", "C:/Personal Project/newest_portfolio"],
  targets: {
    claude: {
      label: "Claude Code",
      skills_dir: "~/.claude/skills",
      rules_file: "./CLAUDE.md",
    },
    codex: {
      label: "Codex",
      skills_dir: "~/.agents/skills",
      rules_file: "./AGENTS.md",
    },
    agy: {
      label: "Antigravity",
      skills_dir: "~/.agents/skills",
      rules_file: "./GEMINI.md",
    },
    cursor: {
      label: "Cursor",
      skills_dir: "~/.cursor/skills",
      rules_dir: "./.cursor/rules",
    },
  },
  budgets: DEFAULT_BUDGETS,
  local_runner: {
    enabled: false,
    presets: [
      { label: "LM Studio", base_url: "http://localhost:1234/v1" },
      { label: "Ollama", base_url: "http://localhost:11434/v1" },
    ],
  },
};

const PROJECT_SKILLS_SUBDIR: Record<AgentTarget, string> = {
  claude: ".claude/skills",
  codex: ".agents/skills",
  agy: ".agents/skills",
  cursor: ".cursor/skills",
};

const PROJECT_PROMPTS_SUBDIR: Record<AgentTarget, string> = {
  claude: ".claude/commands",
  codex: ".agents/prompts",
  agy: ".agents/prompts",
  cursor: ".cursor/prompts",
};

function joinPosix(base: string, rel: string): string {
  const cleanBase = base.replace(/\\/g, "/").replace(/\/+$/, "");
  const cleanRel = rel.replace(/\\/g, "/").replace(/^\/+/, "").replace(/^\.\//, "");
  return cleanBase ? `${cleanBase}/${cleanRel}` : `./${cleanRel}`;
}

/**
 * Compute destination path for syncing/saving a vault entry into an agent target,
 * supporting both global home folders (~/.claude/skills) and project-local folders
 * (<project>/.claude/skills, <project>/.claude/commands, <project>/CLAUDE.md, etc.).
 */
export function resolveTargetDestination(
  entryId: string,
  kind: EntryKind,
  target: AgentTarget,
  config: QuireConfig = DEFAULT_QUIRE_CONFIG,
  preferredScope?: "global" | "project"
): { scope: "global" | "project"; destinationPath: string } {
  const targetCfg = config.targets[target];
  const projectBase = config.active_project_dir?.trim() || "";
  const useProject = preferredScope === "project" || (preferredScope === undefined && kind !== "skill");

  if (kind === "skill") {
    const parts = entryId.split("/");
    const skillFolder = parts.length >= 2 ? parts[1] : entryId.replace(/\.md$/, "");

    if (useProject) {
      return {
        scope: "project",
        destinationPath: joinPosix(
          projectBase,
          `${PROJECT_SKILLS_SUBDIR[target]}/${skillFolder}/SKILL.md`
        ),
      };
    }

    const base = targetCfg.skills_dir || `~/.${target}/skills`;
    return {
      scope: base.startsWith("~") ? "global" : "project",
      destinationPath: `${base.replace(/\/$/, "")}/${skillFolder}/SKILL.md`,
    };
  }

  if (kind === "rule") {
    if (targetCfg.rules_dir) {
      const fileName = entryId.split("/").pop() ?? "rule.mdc";
      return {
        scope: "project",
        destinationPath: joinPosix(
          projectBase,
          `${targetCfg.rules_dir.replace(/^\.\//, "")}/${fileName}`
        ),
      };
    }
    const rulesFile = targetCfg.rules_file ?? `./${target.toUpperCase()}.md`;
    return {
      scope: "project",
      destinationPath: joinPosix(projectBase, rulesFile),
    };
  }

  // Prompt files save as project-scoped reusable commands / prompts (e.g. .claude/commands/<name>.md)
  const fileName = entryId.split("/").pop() ?? entryId;
  if (useProject) {
    return {
      scope: "project",
      destinationPath: joinPosix(
        projectBase,
        `${PROJECT_PROMPTS_SUBDIR[target]}/${fileName}`
      ),
    };
  }
  return {
    scope: "global",
    destinationPath: `~/${PROJECT_PROMPTS_SUBDIR[target]}/${fileName}`,
  };
}

/**
 * Classify target sync status from observed filesystem facts.
 */
export function classifyLinkStatus(facts: {
  exists: boolean;
  isSymlink: boolean;
  symlinkMatchesSource: boolean;
  contentMatchesSource: boolean;
}): { state: LinkState; driftReason?: string } {
  if (!facts.exists) {
    return { state: "unlinked" };
  }
  if (facts.isSymlink && facts.symlinkMatchesSource) {
    return { state: "linked" };
  }
  if (facts.isSymlink && !facts.symlinkMatchesSource) {
    return {
      state: "conflict",
      driftReason: "Existing symlink points to a different file",
    };
  }
  if (facts.contentMatchesSource) {
    return {
      state: "linked",
    };
  }
  return {
    state: "copied-drifted",
    driftReason: "File in this folder differs from your latest version; backup required before overwriting",
  };
}

export function buildTargetLinkStatuses(
  entryId: string,
  kind: EntryKind,
  states: Record<AgentTarget, LinkState>,
  config: QuireConfig = DEFAULT_QUIRE_CONFIG,
  driftReasons?: Partial<Record<AgentTarget, string>>,
  preferredScope?: "global" | "project"
): TargetLinkStatus[] {
  return ALL_AGENT_TARGETS.map((target) => {
    const resolved = resolveTargetDestination(entryId, kind, target, config, preferredScope);
    return {
      entryId,
      target,
      scope: resolved.scope,
      state: states[target] ?? "unlinked",
      sourcePath: `./${entryId}`,
      destinationPath: resolved.destinationPath,
      driftReason: driftReasons?.[target],
    };
  });
}
