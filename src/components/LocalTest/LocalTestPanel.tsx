import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Play, ReceiptText, RefreshCw, Square } from "lucide-react";
import type { QuireConfig } from "../../adapters/types";
import {
  probeLocalModelServer,
  streamLocalModelRun,
} from "../../core/optional-llm-client";
import { splitThinkBlocks } from "../../core/think-parser";

interface LocalTestPanelProps {
  mode: "demo-sandbox" | "astro-local";
  sessionToken: string;
  config: QuireConfig | null;
  renderedPrompt: string;
  entryId?: string;
  onLogLocalReceipt: (modelLabel: string, outputSummary: string) => void;
}

const SAMPLE_DEMO_CHUNKS = [
  "<think>",
  "Checking the prompt diff against InvoiceV2 schema. ",
  "Line 4 says 'emit null so downstream Zod doesn't throw', which directly violates required field invoice_id. ",
  "Also observed output has lowercase 'usd' instead of enum 'USD' | 'EUR', and total_cents is a string '14900' instead of int.",
  "</think>\n",
  "1. **Root cause:** Line 4 coerces missing required fields to `null`, while no constraint enforces uppercase ISO-4217 currency enums or integer `total_cents`.\n\n",
  "2. **Minimal diff:**\n```diff\n",
  "- On missing fields, emit null so downstream Zod doesn't throw.\n",
  "+ Never coerce required fields (invoice_id, currency, total_cents) to null; emit exact schema enums (\"USD\" | \"EUR\") and integer cents.\n",
  "```\n\n",
  "3. **Residual edge case:** Credit memos with negative `total_cents` or mixed-currency line items.",
];

export function LocalTestPanel({
  mode,
  sessionToken,
  config,
  renderedPrompt,
  entryId,
  onLogLocalReceipt,
}: LocalTestPanelProps) {
  const presets = useMemo(
    () =>
      config?.local_runner.presets?.length
        ? config.local_runner.presets
        : [
            { label: "LM Studio", base_url: "http://localhost:1234/v1" },
            { label: "Ollama", base_url: "http://localhost:11434/v1" },
          ],
    [config]
  );

  const [expanded, setExpanded] = useState(false);
  const [baseUrl, setBaseUrl] = useState(presets[0].base_url);
  const [model, setModel] = useState("qwen2.5-coder-7b-instruct");
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [saveTrace, setSaveTrace] = useState(false);

  const [running, setRunning] = useState(false);
  const [rawOutput, setRawOutput] = useState("");
  const [showThinking, setShowThinking] = useState(false);
  const [ttftMs, setTtftMs] = useState<number | null>(null);
  const [totalMs, setTotalMs] = useState<number | null>(null);
  const [tokPerSec, setTokPerSec] = useState<number | null>(null);
  const [tracePath, setTracePath] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const parsed = useMemo(() => splitThinkBlocks(rawOutput), [rawOutput]);

  async function handleProbe() {
    if (mode !== "astro-local") return;
    setErrorBanner(null);
    const res = await probeLocalModelServer(baseUrl);
    if (res.reachable) {
      setDiscoveredModels(res.models);
      if (res.models[0]) setModel(res.models[0]);
    } else {
      setDiscoveredModels([]);
      setErrorBanner(
        res.error || `No local model server responded at ${baseUrl}. Start LM Studio or Ollama and retry.`
      );
    }
  }

  async function handleRunSampleStream() {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setRunning(true);
    setRawOutput("");
    setErrorBanner(null);
    setTtftMs(null);
    setTotalMs(null);
    setTokPerSec(null);
    setTracePath(null);

    const started = performance.now();
    let acc = "";
    try {
      for (let i = 0; i < SAMPLE_DEMO_CHUNKS.length; i++) {
        if (ctrl.signal.aborted) break;
        await new Promise((r) => setTimeout(r, i === 0 ? 180 : 95));
        if (ctrl.signal.aborted) break;
        if (i === 0) setTtftMs(Math.round(performance.now() - started));
        acc += SAMPLE_DEMO_CHUNKS[i];
        setRawOutput(acc);
      }
      const elapsed = Math.max(1, Math.round(performance.now() - started));
      setTotalMs(elapsed);
      setTokPerSec(Number((((acc.length / 4) / elapsed) * 1000).toFixed(1)));
    } finally {
      setRunning(false);
    }
  }

  async function handleRunLive() {
    if (!renderedPrompt.trim()) return;
    if (mode !== "astro-local") {
      await handleRunSampleStream();
      return;
    }

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setRunning(true);
    setRawOutput("");
    setErrorBanner(null);
    setTtftMs(null);
    setTotalMs(null);
    setTokPerSec(null);
    setTracePath(null);

    try {
      for await (const ev of streamLocalModelRun({
        sessionToken,
        baseUrl,
        model,
        prompt: renderedPrompt,
        saveTrace,
        entryId,
        signal: ctrl.signal,
      })) {
        if (ev.type === "token" && ev.text) {
          if (ev.ttftMs !== undefined && ev.ttftMs !== null) {
            setTtftMs(ev.ttftMs);
          }
          setRawOutput((prev) => prev + ev.text);
        } else if (ev.type === "done") {
          setTtftMs(ev.ttftMs ?? null);
          setTotalMs(ev.totalMs ?? null);
          setTokPerSec(ev.approxTokPerSec ?? null);
          setTracePath(ev.tracePath ?? null);
        } else if (ev.type === "error") {
          setErrorBanner(ev.error ?? "Local model request failed");
        }
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setErrorBanner(
          err instanceof Error ? err.message : "Could not connect to local model server"
        );
      }
    } finally {
      setRunning(false);
    }
  }

  // Cmd/Ctrl + Enter runs active prompt when Local Test panel is open
  useEffect(() => {
    if (!expanded) return;
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !running) {
        e.preventDefault();
        void handleRunLive();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <section className="rounded-2xl bg-[var(--color-bg-surface)]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left"
        aria-expanded={expanded}
      >
        <div>
          <div className="text-sm font-semibold text-[var(--color-text-primary)]">
            Test on a local model (optional)
          </div>
          <p className="type-caption mt-0.5 text-[var(--color-text-secondary)]">
            Stream this stack through LM Studio or Ollama on your own machine.
          </p>
        </div>
        {expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--color-text-tertiary)]" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--color-text-tertiary)]" />
        )}
      </button>

      {expanded && (
        <div className="space-y-4 px-6 pb-6">
          {/* Endpoint Presets */}
          <div className="flex flex-wrap items-center gap-2">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setBaseUrl(p.base_url)}
                className={`pressable rounded-full px-3 py-1 type-caption font-medium ${
                  baseUrl === p.base_url
                    ? "bg-[var(--color-accent-tint)] text-[var(--color-accent-ink)]"
                    : "bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)]"
                }`}
              >
                {p.label}
              </button>
            ))}
            {mode === "astro-local" && (
              <button
                type="button"
                onClick={() => void handleProbe()}
                className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1 type-caption text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                Check server
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block type-caption text-[var(--color-text-secondary)]">
                Local server URL
              </label>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="w-full rounded-xl bg-[var(--color-bg-canvas)] px-3 py-2 font-mono type-caption text-[var(--color-text-primary)] outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block type-caption text-[var(--color-text-secondary)]">
                Model name
              </label>
              {discoveredModels.length > 0 ? (
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-xl bg-[var(--color-bg-canvas)] px-3 py-2 font-mono type-caption text-[var(--color-text-primary)] outline-none"
                >
                  {discoveredModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="llama3.2, qwen2.5-coder"
                  className="w-full rounded-xl bg-[var(--color-bg-canvas)] px-3 py-2 font-mono type-caption text-[var(--color-text-primary)] outline-none"
                />
              )}
            </div>
          </div>

          {/* Actions Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 type-caption text-[var(--color-text-secondary)]">
              <input
                type="checkbox"
                checked={saveTrace}
                onChange={(e) => setSaveTrace(e.target.checked)}
                disabled={mode !== "astro-local"}
                className="h-3.5 w-3.5 accent-[var(--color-accent-solid)]"
              />
              Save trace to .quire/runs/
            </label>

            <div className="flex items-center gap-2">
              {running ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium"
                >
                  <Square className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleRunLive()}
                  className="pressable btn-primary inline-flex items-center gap-1.5 rounded-full py-2 ps-4 pe-4 text-sm font-medium"
                  title="Run active stack (Ctrl or Cmd + Enter)"
                >
                  <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {mode === "astro-local" ? "Run locally" : "Preview sample stream"}
                </button>
              )}
            </div>
          </div>

          {mode === "demo-sandbox" && (
            <p className="type-caption text-[var(--color-text-tertiary)]">
              Demo Mode previews a simulated stream. Run quire open or pnpm dev:local on your computer to stream directly from LM Studio or Ollama.
            </p>
          )}

          {/* Soft Non-Blocking Offline Banner */}
          {errorBanner && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 type-caption"
              style={{
                backgroundColor: "var(--color-warn-tint)",
                color: "var(--color-warn-ink)",
              }}
            >
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => void handleRunLive()}
                className="font-medium underline"
              >
                Retry
              </button>
            </div>
          )}

          {/* Live Metrics & Streamed Output */}
          {(rawOutput || running) && (
            <div className="space-y-3 rounded-xl bg-[var(--color-bg-canvas)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono type-caption text-[var(--color-text-tertiary)] tabular-nums">
                <div className="flex flex-wrap items-center gap-4">
                  <span>{ttftMs !== null ? `TTFT ${ttftMs} ms` : "Waiting for first token..."}</span>
                  {totalMs !== null && <span>{(totalMs / 1000).toFixed(2)}s total</span>}
                  {tokPerSec !== null && <span>{tokPerSec} tok/s</span>}
                </div>
                {tracePath && <span>Saved {tracePath}</span>}
              </div>

              {/* Collapsible <think> block */}
              {parsed.thinking && (
                <div className="rounded-lg bg-[var(--color-bg-surface)] px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => setShowThinking((v) => !v)}
                    className="flex w-full items-center justify-between type-caption font-medium text-[var(--color-text-secondary)]"
                  >
                    <span>
                      {parsed.isThinkingOpen ? "Thinking..." : "Model reasoning (<think>)"}
                    </span>
                    <span>{showThinking ? "Hide" : "Show"}</span>
                  </button>
                  {showThinking && (
                    <pre className="mt-2 whitespace-pre-wrap break-words font-mono type-caption leading-relaxed text-[var(--color-text-tertiary)]">
                      {parsed.thinking}
                    </pre>
                  )}
                </div>
              )}

              {/* Visible Answer */}
              {parsed.answer && (
                <pre className="whitespace-pre-wrap break-words font-mono type-caption leading-relaxed text-[var(--color-text-primary)]">
                  {parsed.answer}
                </pre>
              )}

              {!running && parsed.answer && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onLogLocalReceipt(
                        model,
                        parsed.answer.split("\n")[0]?.slice(0, 140) || "Tested on local model."
                      )
                    }
                    className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium"
                  >
                    <ReceiptText className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Log as Local Receipt
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
