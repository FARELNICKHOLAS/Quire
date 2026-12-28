import { describe, expect, it } from "vitest";
import { DemoSnapshotAdapter } from "../src/adapters/demo-adapter";
import { RecipeSchema, UsageReceiptSchema } from "../src/adapters/types";

describe("DemoSnapshotAdapter", () => {
  it("loads valid multi-agent fixtures with collision and rule parity signals", async () => {
    const adapter = new DemoSnapshotAdapter();
    const entries = await adapter.listEntries();
    expect(entries.length).toBeGreaterThanOrEqual(8);

    const recipes = await adapter.listRecipes();
    expect(recipes.length).toBeGreaterThanOrEqual(2);
    for (const r of recipes) {
      expect(() => RecipeSchema.parse(r)).not.toThrow();
    }

    const receipts = await adapter.listReceipts();
    expect(receipts.length).toBeGreaterThanOrEqual(3);
    for (const rec of receipts) {
      expect(() => UsageReceiptSchema.parse(rec)).not.toThrow();
    }

    const audit = await adapter.runAudit();
    // Deliberate trigger collision between strict-json-review and schema-diff-guard
    expect(audit.collisions.length).toBeGreaterThanOrEqual(1);
    expect(
      audit.collisions.some(
        (c) =>
          c.skillATitle === "strict-json-review" &&
          c.skillBTitle === "schema-diff-guard"
      )
    ).toBe(true);

    // Deliberate parity gap on Error Handling & Retry Policy (missing in agy + cursor)
    const parityGap = audit.ruleParity.find((p) => p.status === "partial");
    expect(parityGap).toBeDefined();
    expect(parityGap?.missingIn).toEqual(expect.arrayContaining(["agy", "cursor"]));
  });

  it("supports live edits, forward snapshots, dirty receipts, sync updates, and resetDemo", async () => {
    const adapter = new DemoSnapshotAdapter();
    const skillId = "skills/strict-json-review/SKILL.md";

    const beforeDoc = await adapter.readEntry(skillId);
    expect(beforeDoc.dirty).toBe(false);

    // Edit content -> becomes dirty
    const editedDoc = await adapter.writeEntry(
      skillId,
      `${beforeDoc.content}\n- Reject extra unknown keys.\n`,
      beforeDoc.mtimeMs
    );
    expect(editedDoc.dirty).toBe(true);

    // Create forward snapshot -> new revision at HEAD, dirty cleared
    const revsBefore = await adapter.getRevisions(skillId);
    const snap = await adapter.createSnapshot(skillId, "quire(strict-json-review): reject unknown keys");
    const revsAfter = await adapter.getRevisions(skillId);
    expect(revsAfter.length).toBe(revsBefore.length + 1);
    expect(revsAfter[0].sha).toBe(snap.sha);

    const cleanDoc = await adapter.readEntry(skillId);
    expect(cleanDoc.dirty).toBe(false);

    // Sync drifted cursor target -> becomes linked
    const synced = await adapter.syncTarget(skillId, "cursor", "global");
    expect(synced.state).toBe("linked");

    // Reset demo restores pristine fixture state
    await adapter.resetDemo();
    const resetRevs = await adapter.getRevisions(skillId);
    expect(resetRevs.length).toBe(revsBefore.length);
    const targetsAfterReset = await adapter.inspectTargets(skillId);
    expect(targetsAfterReset.find((t) => t.target === "cursor")?.state).toBe(
      "copied-drifted"
    );
  });
});
