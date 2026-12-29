import {
  QUIRE_SESSION_COOKIE,
  readCookieValue,
  verifySessionToken,
} from "./src/core/auth-cookie.js";

export const config = {
  matcher: ["/", "/index.html", "/login", "/login/", "/_astro/:path*"],
};

function passThrough(): Response {
  return new Response(null, {
    headers: { "x-middleware-next": "1" },
  });
}

export default async function middleware(request: Request): Promise<Response> {
  const passcode = process.env.QUIRE_PASSCODE;
  const authSecret = process.env.QUIRE_AUTH_SECRET || passcode || "";

  // If no passcode is configured (e.g. open preview or local static), allow through
  if (!passcode || !authSecret) {
    return passThrough();
  }

  const url = new URL(request.url);
  const path = url.pathname;
  const token = readCookieValue(request.headers.get("cookie"), QUIRE_SESSION_COOKIE);
  const authed = await verifySessionToken(token, authSecret);

  if (path === "/login" || path === "/login/") {
    if (authed) {
      return Response.redirect(new URL("/", request.url), 307);
    }
    return passThrough();
  }

  // Allow non-Workspace static assets (CSS, fonts) so /login renders cleanly,
  // while blocking Workspace JS chunks until signed in.
  if (path.startsWith("/_astro/")) {
    if (path.includes("Workspace") && !authed) {
      return new Response("Unauthorized", { status: 401 });
    }
    return passThrough();
  }

  if (!authed) {
    return Response.redirect(new URL("/login", request.url), 307);
  }

  return passThrough();
}
