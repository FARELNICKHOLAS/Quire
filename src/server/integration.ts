import type { AstroIntegration } from "astro";

const LOCAL_API_ROUTES: Array<{ pattern: string; entrypoint: string }> = [
  { pattern: "/api/health", entrypoint: "./src/server/routes/health.ts" },
  { pattern: "/api/vault", entrypoint: "./src/server/routes/vault.ts" },
  { pattern: "/api/entries", entrypoint: "./src/server/routes/entries.ts" },
  { pattern: "/api/revisions", entrypoint: "./src/server/routes/revisions.ts" },
  { pattern: "/api/revisions/content", entrypoint: "./src/server/routes/revision-content.ts" },
  { pattern: "/api/snapshots", entrypoint: "./src/server/routes/snapshots.ts" },
  { pattern: "/api/sidecar", entrypoint: "./src/server/routes/sidecar.ts" },
  { pattern: "/api/recipes", entrypoint: "./src/server/routes/recipes.ts" },
  { pattern: "/api/receipts", entrypoint: "./src/server/routes/receipts.ts" },
  { pattern: "/api/evidence", entrypoint: "./src/server/routes/evidence.ts" },
  { pattern: "/api/evidence/file", entrypoint: "./src/server/routes/evidence-file.ts" },
  { pattern: "/api/targets", entrypoint: "./src/server/routes/targets.ts" },
  { pattern: "/api/targets/sync", entrypoint: "./src/server/routes/targets-sync.ts" },
  { pattern: "/api/projects", entrypoint: "./src/server/routes/projects.ts" },
  { pattern: "/api/projects/scan", entrypoint: "./src/server/routes/project-scan.ts" },
  { pattern: "/api/connectors", entrypoint: "./src/server/routes/connectors.ts" },
  { pattern: "/api/audit", entrypoint: "./src/server/routes/audit.ts" },
  { pattern: "/api/events", entrypoint: "./src/server/routes/events.ts" },
  { pattern: "/api/local-run", entrypoint: "./src/server/routes/local-run.ts" },
];

/**
 * Injects Quire's local Node FS/Git/Symlink/SSE API routes ONLY in local server mode.
 * Static demo builds never bundle or touch src/server/*.
 */
export function quireLocalApiIntegration(): AstroIntegration {
  return {
    name: "quire-local-api",
    hooks: {
      "astro:config:setup": ({ injectRoute }) => {
        for (const route of LOCAL_API_ROUTES) {
          injectRoute({
            pattern: route.pattern,
            entrypoint: route.entrypoint,
            prerender: false,
          });
        }
      },
    },
  };
}
