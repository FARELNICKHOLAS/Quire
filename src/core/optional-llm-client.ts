export interface LocalModelStreamEvent {
  type: "token" | "done" | "error";
  text?: string;
  ttftMs?: number | null;
  totalMs?: number;
  approxTokPerSec?: number;
  tracePath?: string;
  error?: string;
}

export async function probeLocalModelServer(baseUrl: string): Promise<{
  reachable: boolean;
  models: string[];
  error?: string;
}> {
  try {
    const res = await fetch(
      `/api/local-run?baseUrl=${encodeURIComponent(baseUrl)}`,
      { credentials: "same-origin" }
    );
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        reachable: false,
        models: [],
        error: data.error ?? `HTTP ${res.status}`,
      };
    }
    return (await res.json()) as {
      reachable: boolean;
      models: string[];
      error?: string;
    };
  } catch {
    return {
      reachable: false,
      models: [],
      error: "Local Quire server unavailable",
    };
  }
}

/**
 * Lazy browser SSE client streaming from Astro's POST /api/local-run proxy.
 */
export async function* streamLocalModelRun(params: {
  sessionToken: string;
  baseUrl: string;
  model: string;
  prompt: string;
  systemPrompt?: string;
  saveTrace?: boolean;
  entryId?: string;
  signal?: AbortSignal;
}): AsyncGenerator<LocalModelStreamEvent> {
  const startedAt = performance.now();
  let firstTokenMs: number | null = null;
  let charCount = 0;

  const res = await fetch("/api/local-run", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-Quire-Token": params.sessionToken,
    },
    body: JSON.stringify({
      baseUrl: params.baseUrl,
      model: params.model,
      prompt: params.prompt,
      systemPrompt: params.systemPrompt,
      saveTrace: Boolean(params.saveTrace),
      entryId: params.entryId,
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    const errData = (await res.json().catch(() => ({}))) as { error?: string };
    yield {
      type: "error",
      error: errData.error ?? `Local model request failed (HTTP ${res.status})`,
    };
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      try {
        const ev = JSON.parse(trimmed.slice(5).trim()) as LocalModelStreamEvent;
        if (ev.type === "token" && ev.text) {
          if (firstTokenMs === null) {
            firstTokenMs = Math.round(performance.now() - startedAt);
          }
          charCount += ev.text.length;
          yield { type: "token", text: ev.text, ttftMs: firstTokenMs };
        } else if (ev.type === "done") {
          const totalMs = Math.max(1, Math.round(performance.now() - startedAt));
          const approxTokens = Math.max(1, Math.round(charCount / 4));
          const approxTokPerSec = Number(((approxTokens / totalMs) * 1000).toFixed(1));
          yield {
            type: "done",
            ttftMs: firstTokenMs ?? ev.ttftMs ?? null,
            totalMs,
            approxTokPerSec,
            tracePath: ev.tracePath,
          };
        } else if (ev.type === "error") {
          yield ev;
        }
      } catch {
        // Ignore malformed SSE line
      }
    }
  }
}
