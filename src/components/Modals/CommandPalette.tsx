import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { Recipe, VaultEntry } from "../../adapters/types";

interface CommandPaletteProps {
  open: boolean;
  entries: VaultEntry[];
  recipes: Recipe[];
  onClose: () => void;
  onSelectEntry: (id: string) => void;
  onSelectRecipe: (id: string) => void;
}

type PaletteItem =
  | { kind: "recipe"; id: string; title: string; subtitle: string }
  | { kind: "entry"; id: string; title: string; subtitle: string; entryKind: VaultEntry["kind"] };

export function CommandPalette({
  open,
  entries,
  recipes,
  onClose,
  onSelectEntry,
  onSelectRecipe,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [
      ...recipes.map((r) => ({
        kind: "recipe" as const,
        id: r.id,
        title: r.title,
        subtitle: `Stack (${r.skills.length} skill)`,
      })),
      ...entries.map((e) => ({
        kind: "entry" as const,
        id: e.id,
        title: e.title,
        subtitle: e.id,
        entryKind: e.kind,
      })),
    ];

    if (!q) return list;
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
    );
  }, [entries, recipes, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  function choose(item: PaletteItem) {
    if (item.kind === "recipe") {
      onSelectRecipe(item.id);
    } else {
      onSelectEntry(item.id);
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[14vh]"
      onMouseDown={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-[var(--color-bg-elevated)]"
        style={{ boxShadow: "var(--shadow-dialog)" }}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Quick search"
      >
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--color-text-tertiary)]" strokeWidth={1.75} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && items[activeIndex]) {
                e.preventDefault();
                choose(items[activeIndex]);
              }
            }}
            placeholder="Jump to a skill, rule, prompt, or stack..."
            className="flex-1 bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] outline-none"
          />
          <span className="font-mono type-caption text-[var(--color-text-tertiary)]">
            ESC
          </span>
        </div>

        <div className="scroll-contain max-h-80 overflow-y-auto px-2 pb-2">
          {items.length === 0 ? (
            <p className="py-8 text-center type-caption text-[var(--color-text-tertiary)]">
              Nothing matches that search.
            </p>
          ) : (
            items.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={`${item.kind}:${item.id}`}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => choose(item)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left ${
                    selected
                      ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[var(--color-text-primary)]">
                      {item.title}
                    </div>
                    <div className="truncate font-mono type-caption text-[var(--color-text-tertiary)]">
                      {item.subtitle}
                    </div>
                  </div>
                  <span className="shrink-0 type-caption capitalize text-[var(--color-text-tertiary)]">
                    {item.kind === "recipe" ? "Stack" : item.entryKind}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
