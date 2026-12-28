import { spawn } from "node:child_process";
import path from "node:path";

const [mode = "demo", command = "dev", ...extraArgs] = process.argv.slice(2);
const env = {
  ...process.env,
  QUIRE_MODE: mode,
  HOST: "127.0.0.1",
  PORT: process.env.PORT ?? "4321",
};

const isWin = process.platform === "win32";
const astroBin = path.resolve(
  process.cwd(),
  "node_modules",
  ".bin",
  isWin ? "astro.cmd" : "astro"
);

const args =
  command === "dev"
    ? ["dev", "--host", "127.0.0.1", "--port", env.PORT, ...extraArgs]
    : [command, ...extraArgs];

const child = spawn(astroBin, args, {
  stdio: "inherit",
  env,
  shell: isWin,
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
