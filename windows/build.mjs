// Builds B5 Stream's native Windows app (windows/bin/B5Stream.exe) on Windows using .NET Framework csc.exe + WebView2.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const WEBVIEW2_VERSION = "1.0.2903.40";
const PACKAGE_URL = `https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/${WEBVIEW2_VERSION}/microsoft.web.webview2.${WEBVIEW2_VERSION}.nupkg`;
const PACKAGE_FILES = [
  "lib/net462/Microsoft.Web.WebView2.Core.dll",
  "lib/net462/Microsoft.Web.WebView2.WinForms.dll",
  "runtimes/win-x64/native/WebView2Loader.dll",
  "runtimes/win-arm64/native/WebView2Loader.dll",
  "runtimes/win-x86/native/WebView2Loader.dll"
];

function findCsc() {
  const win = process.env.WINDIR || "C:\\Windows";
  return ["Framework64", "Framework"]
    .map((f) => path.win32.join(win, "Microsoft.NET", f, "v4.0.30319", "csc.exe"))
    .find((p) => fs.existsSync(p));
}

async function main() {
  if (process.platform !== "win32") {
    throw new Error("Run `npm run build:win` on a Windows PC.");
  }
  const csc = findCsc();
  if (!csc) throw new Error(".NET Framework 4 C# compiler (csc.exe) not found.");

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const winDir = path.join(root, "windows");
  const binDir = path.join(winDir, "bin");
  fs.mkdirSync(binDir, { recursive: true });

  const pkgDir = path.join(binDir, "wv2");
  if (!fs.existsSync(path.join(pkgDir, "lib/net462/Microsoft.Web.WebView2.Core.dll"))) {
    console.log(`Downloading Microsoft WebView2 ${WEBVIEW2_VERSION}...`);
    const res = await fetch(PACKAGE_URL);
    if (!res.ok) throw new Error(`Failed to fetch WebView2 (${res.status})`);
    fs.mkdirSync(pkgDir, { recursive: true });
    const zip = path.join(pkgDir, "pkg.zip");
    fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    execFileSync("tar", ["-xf", zip, "-C", pkgDir, ...PACKAGE_FILES], { stdio: "ignore" });
    fs.rmSync(zip, { force: true });
  }

  for (const f of PACKAGE_FILES) {
    const dest = f.startsWith("lib/") ? path.join(binDir, path.basename(f)) : path.join(binDir, ...f.split("/").slice(0, 3), "WebView2Loader.dll");
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(pkgDir, ...f.split("/")), dest);
  }

  const outExe = path.join(binDir, "B5Stream.exe");
  const icoPath = path.join(winDir, "b5stream.ico");
  execFileSync(csc, [
    "/nologo", "/target:winexe", "/platform:anycpu", "/optimize+",
    `/out:${outExe}`,
    ...(fs.existsSync(icoPath) ? [`/win32icon:${icoPath}`] : []),
    "/r:System.dll", "/r:System.Core.dll", "/r:System.Drawing.dll", "/r:System.Windows.Forms.dll",
    `/r:${path.join(binDir, "Microsoft.Web.WebView2.Core.dll")}`,
    `/r:${path.join(binDir, "Microsoft.Web.WebView2.WinForms.dll")}`,
    path.join(winDir, "B5Stream.cs")
  ], { stdio: "inherit" });

  // Create Start Menu & Desktop shortcuts so B5 Stream appears like a native installed Windows app
  try {
    const startMenu = path.win32.join(process.env.APPDATA || "", "Microsoft", "Windows", "Start Menu", "Programs", "B5 Stream.lnk");
    const desktop = path.win32.join(process.env.USERPROFILE || "", "Desktop", "B5 Stream.lnk");
    const targets = [startMenu, desktop].filter((p) => p && !p.startsWith("\\"));
    const ps = targets.map((lnk) => {
      const safeLnk = lnk.replace(/'/g, "''");
      const safeExe = outExe.replace(/'/g, "''");
      const safeDir = binDir.replace(/'/g, "''");
      const safeIco = icoPath.replace(/'/g, "''");
      return `$s=$ws.CreateShortcut('${safeLnk}');$s.TargetPath='${safeExe}';$s.WorkingDirectory='${safeDir}';$s.Description='B5 Stream — Broadcast Studio';if(Test-Path '${safeIco}'){$s.IconLocation='${safeIco}'};$s.Save();`;
    }).join(" ");
    if (ps) {
      execFileSync("powershell", ["-NoProfile", "-Command", `$ws=New-Object -ComObject WScript.Shell; ${ps}`], { stdio: "ignore" });
    }
  } catch { /* shortcuts are best-effort */ }

  console.log(`Built ${outExe}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
