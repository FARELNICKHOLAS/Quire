import {
  buildSessionCookieHeader,
  createSessionToken,
  verifyPasscode,
} from "../../src/core/auth-cookie.js";

export async function POST(request: Request): Promise<Response> {
  const expected = process.env.QUIRE_PASSCODE;
  const secret = process.env.QUIRE_AUTH_SECRET || expected || "";

  if (!expected || !secret) {
    return new Response(
      JSON.stringify({ error: "QUIRE_PASSCODE is not configured on this deployment." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let passcode = "";
  try {
    const body = (await request.json()) as { passcode?: unknown };
    passcode = typeof body?.passcode === "string" ? body.passcode.trim() : "";
  } catch {
    return new Response(JSON.stringify({ error: "Invalid request body." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const ok = await verifyPasscode(passcode, expected);
  if (!ok) {
    return new Response(JSON.stringify({ error: "Incorrect passcode." }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const token = await createSessionToken(secret);
  const isHttps = new URL(request.url).protocol === "https:";

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Set-Cookie": buildSessionCookieHeader(token, isHttps),
    },
  });
}
