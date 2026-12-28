export interface VariableSpan {
  name: string;
  from: number;
  to: number;
  raw: string;
}

export interface RenderVariablesResult {
  rendered: string;
  variables: string[];
  filledVariables: string[];
  missingVariables: string[];
}

const VARIABLE_REGEX = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

/**
 * Locate all {{variable}} spans in text (used both for rendering and CodeMirror highlights).
 */
export function findVariableSpans(content: string): VariableSpan[] {
  const spans: VariableSpan[] = [];
  const regex = new RegExp(VARIABLE_REGEX.source, "g");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    spans.push({
      name: match[1],
      from: match.index,
      to: match.index + match[0].length,
      raw: match[0],
    });
  }
  return spans;
}

/**
 * Extract unique {{variable}} names in first-appearance order.
 */
export function extractVariables(content: string): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const span of findVariableSpans(content)) {
    if (!seen.has(span.name)) {
      seen.add(span.name);
      ordered.push(span.name);
    }
  }
  return ordered;
}

/**
 * Deterministically render {{variable}} placeholders with supplied values.
 * Unfilled variables stay verbatim as {{name}} so nothing disappears silently.
 */
export function renderVariables(
  content: string,
  values: Record<string, string | undefined>
): RenderVariablesResult {
  const variables = extractVariables(content);
  const filledSet = new Set<string>();
  const missingSet = new Set<string>();

  for (const name of variables) {
    const val = values[name];
    if (val !== undefined && val.length > 0) {
      filledSet.add(name);
    } else {
      missingSet.add(name);
    }
  }

  const rendered = content.replace(VARIABLE_REGEX, (fullMatch, name: string) => {
    const val = values[name];
    if (val !== undefined && val.length > 0) {
      return val;
    }
    return fullMatch;
  });

  return {
    rendered,
    variables,
    filledVariables: variables.filter((v) => filledSet.has(v)),
    missingVariables: variables.filter((v) => missingSet.has(v)),
  };
}
