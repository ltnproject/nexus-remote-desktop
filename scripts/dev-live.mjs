// Starts the NEXUS signaling relay, local live host agent, and Vite dev server.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Ensure host/.protocol.mjs is fresh before launching the host agent
const esbuild = spawn(
  path.join(root, "node_modules/.bin/esbuild"),
  [
    "shared-protocol/src/index.ts",
    "--bundle",
    "--format=esm",
    "--platform=node",
    "--outfile=host/.protocol.mjs",
  ],
  { cwd: root, stdio: "inherit" },
);

esbuild.on("exit", (code) => {
  if (code !== 0) {
    process.exit(code ?? 1);
  }

  const children = [
    spawn("node", ["signaling/server.mjs"], { cwd: root, stdio: "inherit" }),
    spawn("node", ["host/agent.mjs"], { cwd: root, stdio: "inherit" }),
    spawn("npm", ["run", "dev"], { cwd: root, stdio: "inherit" }),
  ];

  const shutdown = () => {
    for (const child of children) {
      child.kill("SIGTERM");
    }
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  for (const child of children) {
    child.on("exit", (childCode) => {
      if (childCode && childCode !== 0) {
        shutdown();
      }
    });
  }
});
