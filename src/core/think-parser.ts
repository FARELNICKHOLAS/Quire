export interface ParsedModelOutput {
  /** Reasoning text extracted from <think>...</think> blocks */
  thinking: string;
  /** Visible final answer outside <think> tags */
  answer: string;
  /** True when stream is currently inside an unclosed <think> block */
  isThinkingOpen: boolean;
}

/**
 * Splits streamed or completed local model output into foldable <think> reasoning
 * and the visible answer cleanly, even while tokens are still arriving mid-tag.
 */
export function splitThinkBlocks(raw: string): ParsedModelOutput {
  const thinkParts: string[] = [];
  let answer = "";
  let cursor = 0;
  let isThinkingOpen = false;

  while (cursor < raw.length) {
    const openIdx = raw.indexOf("<think>", cursor);
    if (openIdx === -1) {
      answer += raw.slice(cursor);
      break;
    }

    answer += raw.slice(cursor, openIdx);
    const contentStart = openIdx + "<think>".length;
    const closeIdx = raw.indexOf("</think>", contentStart);

    if (closeIdx === -1) {
      thinkParts.push(raw.slice(contentStart));
      isThinkingOpen = true;
      break;
    }

    thinkParts.push(raw.slice(contentStart, closeIdx));
    cursor = closeIdx + "</think>".length;
  }

  return {
    thinking: thinkParts.join("\n\n").trim(),
    answer: answer.trimStart(),
    isThinkingOpen,
  };
}
