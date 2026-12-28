import { diffWordsWithSpace } from "diff";

export interface DiffSpan {
  type: "equal" | "added" | "removed";
  value: string;
}

export interface WordDiffResult {
  spans: DiffSpan[];
  addedWords: number;
  removedWords: number;
  hasChanges: boolean;
}

function countWords(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}

/**
 * Compute readable inline word-level diff between two revisions of a Markdown file.
 */
export function computeWordDiff(before: string, after: string): WordDiffResult {
  if (before === after) {
    return {
      spans: before.length > 0 ? [{ type: "equal", value: before }] : [],
      addedWords: 0,
      removedWords: 0,
      hasChanges: false,
    };
  }

  const rawChanges = diffWordsWithSpace(before, after);
  const spans: DiffSpan[] = [];
  let addedWords = 0;
  let removedWords = 0;

  for (const part of rawChanges) {
    const type: DiffSpan["type"] = part.added
      ? "added"
      : part.removed
      ? "removed"
      : "equal";

    if (type === "added") {
      addedWords += countWords(part.value);
    } else if (type === "removed") {
      removedWords += countWords(part.value);
    }

    const prev = spans[spans.length - 1];
    if (prev && prev.type === type) {
      prev.value += part.value;
    } else {
      spans.push({ type, value: part.value });
    }
  }

  return {
    spans,
    addedWords,
    removedWords,
    hasChanges: addedWords > 0 || removedWords > 0 || before !== after,
  };
}
