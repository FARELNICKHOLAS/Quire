import { describe, expect, it } from "vitest";
import {
  classifyLinkStatus,
  DEFAULT_QUIRE_CONFIG,
  resolveTargetDestination,
} from "../src/core/targets";

describe("targets", () => {
  it("resolves practical global and project-folder paths for all four agents", () => {
    // Global skill paths
    expect(
      resolveTargetDestination("skills/strict-json-review/SKILL.md", "skill", "claude", DEFAULT_QUIRE_CONFIG, "global")
    ).toEqual({
      scope: "global",
      destinationPath: "~/.claude/skills/strict-json-review/SKILL.md",
    });

    expect(
      resolveTargetDestination("skills/strict-json-review/SKILL.md", "skill", "agy", DEFAULT_QUIRE_CONFIG, "global")
    ).toEqual({
      scope: "global",
      destinationPath: "~/.agents/skills/strict-json-review/SKILL.md",
    });

    // Project-folder paths (skills, rules, and Claude slash-command prompts)
    const projectCfg = {
      ...DEFAULT_QUIRE_CONFIG,
      active_project_dir: "D:/fortsight",
    };

    expect(
      resolveTargetDestination("skills/strict-json-review/SKILL.md", "skill", "claude", projectCfg, "project")
    ).toEqual({
      scope: "project",
      destinationPath: "D:/fortsight/.claude/skills/strict-json-review/SKILL.md",
    });

    expect(
      resolveTargetDestination("prompts/pr-review-strict.md", "prompt", "claude", projectCfg, "project")
    ).toEqual({
      scope: "project",
      destinationPath: "D:/fortsight/.claude/commands/pr-review-strict.md",
    });

    expect(
      resolveTargetDestination("rules/cursor/core-conventions.mdc", "rule", "cursor", projectCfg, "project")
    ).toEqual({
      scope: "project",
      destinationPath: "D:/fortsight/.cursor/rules/core-conventions.mdc",
    });

    expect(DEFAULT_QUIRE_CONFIG.targets.agy.rules_file).toBe("./GEMINI.md");
  });

  it("classifies symlink, identical copy, and drifted regular files safely", () => {
    expect(
      classifyLinkStatus({
        exists: false,
        isSymlink: false,
        symlinkMatchesSource: false,
        contentMatchesSource: false,
      }).state
    ).toBe("unlinked");

    expect(
      classifyLinkStatus({
        exists: true,
        isSymlink: true,
        symlinkMatchesSource: true,
        contentMatchesSource: true,
      }).state
    ).toBe("linked");

    expect(
      classifyLinkStatus({
        exists: true,
        isSymlink: false,
        symlinkMatchesSource: false,
        contentMatchesSource: true,
      }).state
    ).toBe("linked");

    const drifted = classifyLinkStatus({
      exists: true,
      isSymlink: false,
      symlinkMatchesSource: false,
      contentMatchesSource: false,
    });
    expect(drifted.state).toBe("copied-drifted");
    expect(drifted.driftReason).toContain("backup required");
  });
});
