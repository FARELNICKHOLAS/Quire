import {
  buildSessionCookieHeader,
  createSessionToken,
  verifyPasscode,
  verifyUsername,
} from "../../src/core/auth-cookie.js";

export async function POST(request: Request): Promise<Response> {
  const expectedUser = process.env.QUIRE_USERNAME || "farel";
  const expectedPass = process.env.QUIRE_PASSCODE;
  const secret = process.env.QUIRE_AUTH_SECRET || expectedPass || "";

  if (!expectedPass || !secret) {
    return new Response(
      JSON.stringify({ error: "QUIRE_PASSCODE is not configured on this deployment." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let username = "";
  let passcode = "";
  try {
    const body = (await request.json()) as { username?: unknown; passcode?: unknown };
    username = typeof body?.username === "string" ? body.username.trim() : "";
    passcode = typeof body?.passcode === "string" ? body.passcode.trim() : "";
  } catch {
    return new Response(JSON.stringify({ error: "Invalid request body." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const [userOk, passOk] = await Promise.all([
    verifyUsername(username, expectedUser),
    verifyPasscode(passcode, expectedPass),
  ]);

  if (!userOk || !passOk) {
    return new Response(
      JSON.stringify({ error: "Incorrect username or passcode." }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  const token = await createSessionToken(secret);
  const isHttps = new URL(request.url).protocol === "https:";

  return new Response(JSON.stringify({ ok: true, username: expectedUser }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Set-Cookie": buildSessionCookieHeader(token, isHttps),
    },
  });
}
