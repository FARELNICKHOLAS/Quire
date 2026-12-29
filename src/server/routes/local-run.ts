import type { APIRoute } from "astro";
import { z } from "zod";
import { getVaultRoot } from "../fs-ops";
import {
  assertSafeLocalModelUrl,
  probeLocalModels,
  saveLocalRunTrace,
} from "../proxy";
import { jsonError, jsonOk, verifyLocalRequest } from "../security";

const LocalRunRequestSchema = z.object({
  baseUrl: z.string().min(1),
  model: z.string().min(1),
  prompt: z.string().min(1),
  systemPrompt: z.string().optional(),
  temperature: z.number().min(0).max(2).default(0.2),
  saveTrace: z.boolean().default(false),
  entryId: z.string().optional(),
});

/**
 * GET /api/local-run?baseUrl=http://localhost:1234/v1
 * Probes an OpenAI-compatible loopback model server (LM Studio / Ollama) for loaded models.
 */
export const GET: APIRoute = async ({ request, url }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  const baseUrl = url.searchParams.get("baseUrl") ?? "http://localhost:1234/v1";
  try {
    const result = await probeLocalModels(baseUrl);
    return jsonOk(result);
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Invalid local server URL");
  }
};

/**
 * POST /api/local-run
 * Streams SSE tokens from LM Studio / Ollama / localhost OpenAI-compatible servers,
 * bypassing browser CORS cleanly while enforcing loopback SSRF protection.
 */
export const POST: APIRoute = async ({ request }) => {
  const sec = verifyLocalRequest(request);
  if (!sec.ok) return jsonError(sec.status, sec.error!);

  let body: z.infer<typeof LocalRunRequestSchema>;
  let endpoint: string;
  try {
    body = LocalRunRequestSchema.parse(await request.json());
    const safeUrl = assertSafeLocalModelUrl(body.baseUrl);
    endpoint = `${safeUrl.toString().replace(/\/+$/, "")}/chat/completions`;
  } catch (err) {
    return jsonError(400, err instanceof Error ? err.message : "Invalid request");
  }

  const messages: Array<{ role: "system" | "user"; content: string }> = [];
  if (body.systemPrompt?.trim()) {
    messages.push({ role: "system", content: body.systemPrompt.trim() });
  }
  messages.push({ role: "user", content: body.prompt });

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: body.model,
        messages,
        temperature: body.temperature,
        stream: true,
      }),
      signal: request.signal,
    });
  } catch {
    return jsonError(
      502,
      `Could not reach local model server at ${body.baseUrl}. Make sure LM Studio or Ollama is running.`
    );
  }

  if (!upstream.ok || !upstream.body) {
    const errText = await upstream.text().catch(() => "");
    return jsonError(
      502,
      `Local model server returned HTTP ${upstream.status}${errText ? `: ${errText.slice(0, 160)}` : ""}`
    );
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();
  const startedAt = Date.now();
  let firstTokenAt: number | null = null;
  let fullOutput = "";

  const stream = new ReadableStream({
    async start(controller) {
      let buffer = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === "[DONE]") continue;

            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{
                  delta?: { content?: string; reasoning_content?: string };
                }>;
              };
              const delta = parsed.choices?.[0]?.delta;
              const chunk = delta?.content ?? "";
              if (chunk) {
                if (firstTokenAt === null) firstTokenAt = Date.now();
                fullOutput += chunk;
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({ type: "token", text: chunk })}\n\n`
                  )
                );
              }
            } catch {
              // Ignore non-JSON SSE keepalive lines
            }
          }
        }

        const totalMs = Date.now() - startedAt;
        const ttftMs = firstTokenAt !== null ? firstTokenAt - startedAt : null;

        let tracePath: string | undefined;
        if (body.saveTrace) {
          try {
            const vaultRoot = await getVaultRoot();
            tracePath = await saveLocalRunTrace(vaultRoot, {
              entry_id: body.entryId,
              base_url: body.baseUrl,
              model: body.model,
              ttft_ms: ttftMs,
              total_ms: totalMs,
              prompt: body.prompt,
              output: fullOutput,
            });
          } catch {
            // Do not fail stream if trace save encounters a secret/IO error
          }
        }

        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "done",
              ttftMs,
              totalMs,
              tracePath,
            })}\n\n`
          )
        );
      } catch (err) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "error",
              error: err instanceof Error ? err.message : "Stream interrupted",
            })}\n\n`
          )
        );
      } finally {
        controller.close();
      }
    },
    cancel() {
      void reader.cancel();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
};
