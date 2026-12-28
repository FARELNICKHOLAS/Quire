import YAML from "yaml";

export interface ParsedFrontmatter {
  hasFrontmatter: boolean;
  /** Raw YAML text between --- delimiters (without delimiters) */
  rawFrontmatter: string;
  /** Parsed key-value data; empty object when no frontmatter */
  data: Record<string, unknown>;
  /** Pure Markdown body after the frontmatter block */
  body: string;
  /** Line ending style detected in source */
  eol: "\n" | "\r\n";
}

const FRONTMATTER_REGEX = /^---(\r?\n)([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/**
 * Parse YAML frontmatter from pure Markdown (SKILL.md, Cursor .mdc, or prompt files).
 * Never mutates or adds Quire-specific metadata; preserves the exact raw YAML block
 * so round-tripping an untouched frontmatter section is byte-for-byte lossless.
 */
export function parseFrontmatter(content: string): ParsedFrontmatter {
  const eol: "\n" | "\r\n" = content.includes("\r\n") ? "\r\n" : "\n";

  // Handle empty frontmatter block: ---\n---\n
  const emptyMatch = /^---(\r?\n)---(?:\r?\n|$)/.exec(content);
  if (emptyMatch) {
    return {
      hasFrontmatter: true,
      rawFrontmatter: "",
      data: {},
      body: content.slice(emptyMatch[0].length),
      eol,
    };
  }

  const match = FRONTMATTER_REGEX.exec(content);
  if (!match) {
    return {
      hasFrontmatter: false,
      rawFrontmatter: "",
      data: {},
      body: content,
      eol,
    };
  }

  const rawFrontmatter = match[2];
  const body = content.slice(match[0].length);

  let data: Record<string, unknown> = {};
  try {
    const parsed = YAML.parse(rawFrontmatter);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>;
    }
  } catch {
    // Keep rawFrontmatter intact if YAML has syntax issues while user is typing
    data = {};
  }

  return {
    hasFrontmatter: true,
    rawFrontmatter,
    data,
    body,
    eol,
  };
}

/**
 * Serialize frontmatter + Markdown body back into pure Markdown.
 * If `rawFrontmatter` is provided and `data` was not edited, preserves original YAML formatting verbatim.
 */
export function serializeFrontmatter(
  input: {
    hasFrontmatter: boolean;
    data?: Record<string, unknown>;
    rawFrontmatter?: string;
    body: string;
    eol?: "\n" | "\r\n";
  }
): string {
  const eol = input.eol ?? "\n";
  if (!input.hasFrontmatter) {
    return input.body;
  }

  let yamlText: string;
  if (input.rawFrontmatter !== undefined) {
    yamlText = input.rawFrontmatter;
  } else {
    const serialized = YAML.stringify(input.data ?? {}, {
      lineWidth: 0,
      defaultStringType: "PLAIN",
    });
    yamlText = serialized.replace(/\r?\n$/, "");
  }

  if (yamlText.length === 0) {
    return `---${eol}---${eol}${input.body}`;
  }

  const normalizedYaml = yamlText.replace(/\r?\n/g, eol);
  return `---${eol}${normalizedYaml}${eol}---${eol}${input.body}`;
}

/**
 * Convenience extractor for common frontmatter string fields (name, description).
 */
export function getFrontmatterString(
  data: Record<string, unknown>,
  key: string
): string | undefined {
  const val = data[key];
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}
