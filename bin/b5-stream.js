#!/usr/bin/env node
// B5 Stream CLI entry point for `npx b5-stream` (macOS & Windows).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const cmd = (args[0] || "").toLowerCase();

function persistentDataDir() {
  if (process.env.B5_STREAM_DATA_DIR) return process.env.B5_STREAM_DATA_DIR;
  if (process.platform === "win32") {
    return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "B5Stream", "data");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "B5Stream");
  }
  return path.join(os.homedir(), ".b5-stream");
}

function openBrowser(url) {
  const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const openerArgs = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  const child = spawn(opener, openerArgs, { detached: true, stdio: "ignore" });
  child.on("error", () => {});
  child.unref();
}

if (cmd === "--help" || cmd === "-h" || cmd === "help") {
  console.log(`
B5 Stream — Lightweight Church Live Streaming Studio

Usage:
  npx b5-stream             Start B5 Stream and open Studio in your browser
  npx b5-stream --desktop   Build & launch native desktop app (Windows .exe / macOS .app)
  npx b5-stream --no-open   Start server without auto-opening browser
`);
  process.exit(0);
}

if (cmd === "--desktop" || cmd === "desktop" || cmd === "install") {
  if (process.platform === "win32") {
    const child = spawn(process.execPath, [path.join(ROOT, "windows", "build.mjs")], {
      cwd: ROOT,
      stdio: "inherit"
    });
    child.on("exit", (code) => {
      if (code === 0) {
        const exe = path.join(ROOT, "windows", "bin", "B5Stream.exe");
        if (fs.existsSync(exe)) {
          const app = spawn(exe, [], { detached: true, stdio: "ignore" });
          app.unref();
        }
      }
      process.exit(code || 0);
    });
  } else if (process.platform === "darwin") {
    const child = spawn("bash", [path.join(ROOT, "mac", "build.sh")], {
      cwd: ROOT,
      stdio: "inherit"
    });
    child.on("exit", (code) => {
      if (code === 0) {
        const app = spawn("open", [path.join(os.homedir(), "Applications", "B5 Stream.app")], { detached: true, stdio: "ignore" });
        app.unref();
      }
      process.exit(code || 0);
    });
  } else {
    console.error("Native desktop build is supported on Windows and macOS. Run `npx b5-stream` to use in any browser.");
    process.exit(1);
  }
} else {
  const port = Number(process.env.B5_STREAM_PORT || 4355);
  const env = { ...process.env, B5_STREAM_DATA_DIR: persistentDataDir() };
  const server = spawn(process.execPath, [path.join(ROOT, "server", "index.js")], {
    cwd: ROOT,
    env,
    stdio: "inherit"
  });

  if (!args.includes("--no-open")) {
    const url = `http://localhost:${port}`;
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`${url}/api/state`);
        if (res.ok) {
          clearInterval(poll);
          openBrowser(url);
        }
      } catch { /* wait */ }
    }, 100);
    setTimeout(() => clearInterval(poll), 8000).unref();
  }

  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => {
      try { server.kill(sig); } catch { /* ignore */ }
    });
  }
  server.on("exit", (code) => process.exit(code || 0));
}
