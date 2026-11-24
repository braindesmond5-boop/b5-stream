// Keeps the computer awake while B5 Stream is live or recording.
import { spawn } from "node:child_process";

let proc = null;

export function keepAwake(active) {
  if (active) {
    if (proc) return;
    try {
      if (process.platform === "darwin") {
        proc = spawn("caffeinate", ["-i", "-d"], { stdio: "ignore" });
      } else if (process.platform === "win32") {
        // Keep system & display awake on Windows until terminated
        proc = spawn("powershell", [
          "-NoProfile", "-WindowStyle", "Hidden", "-Command",
          "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class W { [DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f); }'; while ($true) { [W]::SetThreadExecutionState(0x80000003) | Out-Null; Start-Sleep -Seconds 30 }"
        ], { stdio: "ignore" });
      } else {
        return;
      }
      proc.on("error", () => { proc = null; });
      proc.on("exit", () => { proc = null; });
    } catch {
      proc = null;
    }
  } else if (proc) {
    const p = proc;
    proc = null;
    try { p.kill("SIGTERM"); } catch { /* ignore */ }
  }
}

process.on("exit", () => keepAwake(false));
