import { buildClearSessionCookieHeader } from "../../src/core/auth-cookie.js";

export async function POST(request: Request): Promise<Response> {
  const isHttps = new URL(request.url).protocol === "https:";
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Set-Cookie": buildClearSessionCookieHeader(isHttps),
    },
  });
}
