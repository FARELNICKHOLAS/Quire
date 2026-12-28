import { describe, expect, it } from "vitest";
import {
  extractVariables,
  findVariableSpans,
  renderVariables,
} from "../src/core/variables";

describe("variables", () => {
  it("extracts unique variables in first-appearance order", () => {
    const text = "Schema: {{schema}}\nPrompt: {{ prompt }}\nRetry: {{schema}} -> {{output}}";
    expect(extractVariables(text)).toEqual(["schema", "prompt", "output"]);
  });

  it("returns exact character spans for editor highlighting", () => {
    const text = "Run {{target}} on {{repo.path}} now";
    const spans = findVariableSpans(text);
    expect(spans).toHaveLength(2);
    expect(text.slice(spans[0].from, spans[0].to)).toBe("{{target}}");
    expect(text.slice(spans[1].from, spans[1].to)).toBe("{{repo.path}}");
  });

  it("renders filled variables and leaves missing variables intact", () => {
    const text = "Target: {{schema}}\nOutput: {{output}}";
    const result = renderVariables(text, { schema: "InvoiceV2" });
    expect(result.rendered).toBe("Target: InvoiceV2\nOutput: {{output}}");
    expect(result.filledVariables).toEqual(["schema"]);
    expect(result.missingVariables).toEqual(["output"]);
  });
});
