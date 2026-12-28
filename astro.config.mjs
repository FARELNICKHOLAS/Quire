import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { quireLocalApiIntegration } from "./src/server/integration";

const isLocal = process.env.QUIRE_MODE === "local";

export default defineConfig({
  output: isLocal ? "server" : "static",
  ...(isLocal
    ? {
        adapter: node({ mode: "standalone" }),
        server: {
          host: "127.0.0.1",
          port: Number(process.env.PORT ?? 4321),
        },
      }
    : {}),
  integrations: isLocal ? [react(), quireLocalApiIntegration()] : [react()],
  vite: {
    plugins: [tailwindcss()],
    define: {
      __QUIRE_MODE__: JSON.stringify(isLocal ? "local" : "demo"),
    },
  },
});
