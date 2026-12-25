"use strict";

const { spawn } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const isWindows = process.platform === "win32";
const pnpmCommand = isWindows ? "pnpm.cmd" : "pnpm";
const rendererUrl = process.env.HYDRA_ELECTRON_DEV_URL || "http://127.0.0.1:5180";

let webProcess;
let electronProcess;
let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (electronProcess && !electronProcess.killed) electronProcess.kill();
  if (webProcess && !webProcess.killed) webProcess.kill();
  process.exitCode = code;
}

function checkRenderer() {
  return new Promise((resolve, reject) => {
    const request = http.get(rendererUrl, (response) => {
      response.resume();
      resolve();
    });
    request.setTimeout(1500, () => request.destroy(new Error("Renderer probe timed out")));
    request.on("error", reject);
  });
}

async function waitForRenderer(timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (stopping) throw new Error("Startup cancelled");
    if (webProcess.exitCode !== null) {
      throw new Error("Vite exited before becoming ready (code " + webProcess.exitCode + ")");
    }
    try {
      await checkRenderer();
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error("Vite did not become ready at " + rendererUrl + " within " + (timeoutMs / 1000) + "s");
}

async function main() {
  console.log("[Hydra] Starting the existing web UI with Vite...");
  webProcess = spawn(
    pnpmCommand,
    ["--dir", "web", "dev", "--host", "127.0.0.1"],
    { cwd: root, stdio: "inherit", shell: isWindows, windowsHide: true }
  );

  webProcess.on("error", (error) => {
    console.error("[Hydra] Could not start pnpm. Run pnpm install first.", error);
    stop(1);
  });

  webProcess.on("exit", (code) => {
    if (!stopping) {
      console.error("[Hydra] Vite stopped (code " + code + ").");
      stop(code ?? 1);
    }
  });

  await waitForRenderer();
  if (stopping) return;

  console.log("[Hydra] Starting Electron...");
  const electronBinary = require("electron");
  electronProcess = spawn(
    electronBinary,
    [path.join(__dirname, "main.cjs")],
    { cwd: root, stdio: "inherit", env: process.env, windowsHide: false }
  );

  electronProcess.on("error", (error) => {
    console.error("[Hydra] Could not start Electron. Check that pnpm install completed.", error);
    stop(1);
  });

  electronProcess.on("exit", (code) => stop(code ?? 0));
}

process.on("SIGINT", () => stop(130));
process.on("SIGTERM", () => stop(143));

main().catch((error) => {
  console.error("[Hydra] " + error.message);
  stop(1);
});
