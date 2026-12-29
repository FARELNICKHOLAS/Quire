import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { motion } from "framer-motion";
import { LogOut, Moon, Plus, RotateCcw, Search, Sun } from "lucide-react";
import { QuireLogo } from "./shared/QuireLogo";

export type StudioSpace = "library" | "stacks" | "sync" | "health" | "guide";

const TAB_SPRING = { type: "spring" as const, duration: 0.4, bounce: 0 };

interface TopNavProps {
  activeSpace: StudioSpace;
  healthAlertCount: number;
  mode: "demo-sandbox" | "astro-local";
  onChangeSpace: (space: StudioSpace) => void;
  onOpenSearch: () => void;
  onOpenNew: () => void;
  onResetDemo?: () => void;
}

const SPACES: Array<{ id: StudioSpace; label: string }> = [
  { id: "library", label: "Library" },
  { id: "stacks", label: "Stacks" },
  { id: "sync", label: "Sync" },
  { id: "health", label: "Health" },
  { id: "guide", label: "Guide" },
];

function applyTheme(nextDark: boolean) {
  const root = document.documentElement;
  root.classList.add("theme-switching");
  root.classList.toggle("dark", nextDark);
  try {
    localStorage.setItem("quire-theme", nextDark ? "dark" : "light");
  } catch {
    // Ignore storage errors
  }
  requestAnimationFrame(() => {
    root.classList.remove("theme-switching");
  });
}

export function TopNav({
  activeSpace,
  healthAlertCount,
  mode,
  onChangeSpace,
  onOpenSearch,
  onOpenNew,
  onResetDemo,
}: TopNavProps) {
  const [isDark, setIsDark] = useState(true);
  const [canSignOut, setCanSignOut] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    const host = window.location.hostname;
    if (mode === "demo-sandbox" && host !== "127.0.0.1" && host !== "localhost") {
      setCanSignOut(true);
    }
  }, [mode]);

  async function handleSignOut() {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {
      // Redirect to login regardless
    }
    window.location.href = "/login";
  }

  function toggleTheme() {
    const nextDark = !isDark;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (typeof doc.startViewTransition !== "function" || reduced) {
      setIsDark(nextDark);
      applyTheme(nextDark);
      return;
    }

    document.documentElement.dataset.themeDir = nextDark ? "to-dark" : "to-light";
    const vt = doc.startViewTransition(() => {
      flushSync(() => setIsDark(nextDark));
      applyTheme(nextDark);
    });
    vt.finished.finally(() => {
      delete document.documentElement.dataset.themeDir;
    });
  }

  return (
    <header className="navbar-frosted sticky top-0 z-40 w-full">
      <div className="container-studio flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => onChangeSpace("library")}
            className="pressable inline-flex items-center rounded-lg py-1 focus-visible:outline-none"
            aria-label="Quire Home"
          >
            <QuireLogo size={22} />
          </button>

          <nav aria-label="Main navigation" className="flex items-center gap-1">
          {SPACES.map((space) => {
            const active = activeSpace === space.id;
            return (
              <button
                key={space.id}
                type="button"
                onClick={() => onChangeSpace(space.id)}
                className={`pressable relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "text-[var(--color-text-primary)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
                aria-current={active ? "page" : undefined}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-pill"
                    transition={TAB_SPRING}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--color-bg-subtle)]"
                  />
                )}
                <span>{space.label}</span>
                {space.id === "health" && healthAlertCount > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 font-mono text-xs tabular-nums leading-none"
                    style={{
                      backgroundColor: "var(--color-warn-tint)",
                      color: "var(--color-warn-ink)",
                    }}
                  >
                    {healthAlertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSearch}
            className="pressable inline-flex items-center gap-2 rounded-full bg-[var(--color-bg-subtle)] px-3 py-1.5 type-caption text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
            aria-label="Search vault"
            title="Search (Ctrl or Cmd + K)"
          >
            <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span className="hidden font-mono text-[var(--color-text-tertiary)] sm:inline">
              ⌘K
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenNew}
            className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>New</span>
          </button>

          {mode === "demo-sandbox" && onResetDemo && (
            <button
              type="button"
              onClick={onResetDemo}
              className="pressable inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]"
              aria-label="Reset demo sandbox"
              title="Reset demo"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className="pressable inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]"
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Light mode" : "Dark mode"}
          >
            {isDark ? (
              <Sun className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>

          {canSignOut && (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="pressable inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]"
              aria-label="Sign out"
              title="Lock Quire (Sign out)"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
