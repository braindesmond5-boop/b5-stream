// B5 Stream local server: serves Studio UI + Volunteer Remote + Bible API + FFmpeg WebSocket pipeline.
import http from "node:http";
import https from "node:https";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { Store, validateRecordingsDir } from "./store.js";
import { BibleService } from "./bible.js";
import { StreamRunner, computeStreamHealth, testRtmpDestination } from "./ffmpeg.js";
import { NetcamManager } from "./netcam.js";
import { ReplayBuffer } from "./replay.js";
import { ensureLocalTlsCert } from "./https-helper.js";
import { keepAwake } from "./awake.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB_DIR = fs.realpathSync(path.join(ROOT, "web"));
const SERVER_DIR = fs.realpathSync(path.join(ROOT, "server"));
const DATA_DIR = process.env.B5_STREAM_DATA_DIR
  ? path.resolve(process.env.B5_STREAM_DATA_DIR)
  : path.join(ROOT, "data");
const ASSETS_DIR = path.join(DATA_DIR, "assets");
const PORT = Number(process.env.B5_STREAM_PORT || 4355);
const HTTPS_PORT = Number(process.env.B5_STREAM_HTTPS_PORT || (PORT + 1));

let APP_VERSION = "0.1.0";
try {
  APP_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version || APP_VERSION;
} catch { /* fallback */ }

const UPDATE_WATCH_EXTS = new Set([".html", ".css", ".js", ".mjs", ".svg", ".json"]);

function computeDirHash(dir) {
  const hash = crypto.createHash("sha1");
  try {
    const entries = fs.readdirSync(dir).sort();
    for (const name of entries) {
      if (name.startsWith(".")) continue;
      if (!UPDATE_WATCH_EXTS.has(path.extname(name).toLowerCase())) continue;
      try {
        const st = fs.statSync(path.join(dir, name));
        if (st.isFile()) hash.update(`${name}:${st.size}:${Math.floor(st.mtimeMs)}\n`);
      } catch { /* file may be mid-replace */ }
    }
  } catch { /* ignore */ }
  return hash.digest("hex").slice(0, 12);
}

let bootServerHash = null;
const NATIVE_APP_BIN = path.join(os.homedir(), "Applications", "B5 Stream.app", "Contents", "MacOS", "B5Stream");
function getNativeAppBuiltAt() {
  try {
    return Math.floor(fs.statSync(NATIVE_APP_BIN).mtimeMs);
  } catch {
    return 0;
  }
}

let cachedUpdateSnap = null;
let cachedUpdateSnapAt = 0;
const UPDATE_SNAP_TTL_MS = 2000;

function invalidateUpdateSnapshot() {
  cachedUpdateSnap = null;
  cachedUpdateSnapAt = 0;
}

function getUpdateSnapshot() {
  const now = Date.now();
  if (cachedUpdateSnap && (now - cachedUpdateSnapAt) < UPDATE_SNAP_TTL_MS) {
    return cachedUpdateSnap;
  }
  const webHash = computeDirHash(WEB_DIR);
  const serverHash = computeDirHash(SERVER_DIR);
  if (bootServerHash === null) bootServerHash = serverHash;
  cachedUpdateSnap = {
    version: APP_VERSION,
    webHash,
    serverHash,
    serverChanged: serverHash !== bootServerHash,
    appBuiltAt: getNativeAppBuiltAt(),
    checkedAt: now
  };
  cachedUpdateSnapAt = now;
  return cachedUpdateSnap;
}

fs.mkdirSync(ASSETS_DIR, { recursive: true });
const REAL_ASSETS_DIR = fs.realpathSync(ASSETS_DIR);

const store = new Store(DATA_DIR);
const bible = new BibleService(DATA_DIR);
const netcams = new NetcamManager();
const replayBuf = new ReplayBuffer();
let httpsEnabled = false;
let httpsServer = null;
let activeMediaSocket = null;

// Live shared overlay state (synced in real time between Studio and Mobile Volunteer Remotes)
const liveState = {
  activeScene: "scene-1",
  transition: "fade",
  transitionMs: 350,
  ftb: false,
  lowerThird: null,
  bible: null,
  bibleStyle: "lower-third", // "lower-third" | "fullscreen"
  bibleTheme: "gold", // "gold" | "glass" | "white"
  showLogo: false,
  countdownSeconds: 300,
  countdownRemaining: 300,
  countdownRunning: false,
  tickerText: "",
  showTicker: false,
  streaming: false,
  recording: false,
  reconnecting: false,
  reconnectAttempt: 0,
  reconnectMax: 5,
  reconnectNextAt: null,
  startedAt: null,
  stats: null,
  lastLog: "",
  rtmpErrors: [],
  health: null
};

const RECONNECT_BACKOFF_SEC = [3, 6, 10, 15, 20];
let manualStopRequested = false;
let lastStartContext = null;
let reconnectTimer = null;

function cancelPendingReconnect() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  liveState.reconnecting = false;
  liveState.reconnectAttempt = 0;
  liveState.reconnectNextAt = null;
}

const PATCHABLE_STATE_KEYS = new Set([
  "activeScene", "transition", "transitionMs", "ftb", "lowerThird",
  "bible", "bibleStyle", "bibleTheme", "showLogo", "tickerText", "showTicker"
]);

// Countdown ticker (1s)
const countdownTimer = setInterval(() => {
  if (!liveState.countdownRunning) return;
  if (liveState.countdownRemaining > 0) {
    liveState.countdownRemaining -= 1;
    broadcastControl({ type: "state", state: liveState });
  } else {
    liveState.countdownRunning = false;
    broadcastControl({ type: "state", state: liveState });
  }
}, 1000);

function refreshLiveHealth(overrideStats) {
  const tel = runner.getTelemetry();
  liveState.health = computeStreamHealth({
    streaming: liveState.streaming,
    recording: liveState.recording,
    startedAt: liveState.startedAt || tel.startedAt,
    stats: overrideStats !== undefined ? overrideStats : liveState.stats,
    targetFps: tel.targetFps,
    targetBitrateKbps: tel.targetBitrateKbps,
    rtmpErrors: liveState.rtmpErrors,
    activeDestinations: tel.activeDestinations,
    backpressureBytes: tel.backpressureBytes,
    droppedChunks: tel.droppedChunks,
    bitrateHistory: tel.bitrateHistory
  });
  return liveState.health;
}

const runner = new StreamRunner({
  onStats(stats) {
    liveState.stats = stats;
    const health = refreshLiveHealth(stats);
    broadcastControl({ type: "stats", stats, health });
  },
  onLog(line) {
    liveState.lastLog = line;
    broadcastControl({ type: "log", line });
  },
  onRtmpError(err) {
    liveState.rtmpErrors = [
      ...liveState.rtmpErrors.filter((e) => e.destinationId !== err.destinationId),
      {
        destinationId: err.destinationId,
        destinationName: err.destinationName,
        reason: err.reason,
        at: Date.now()
      }
    ];
    if (err.allFailed) {
      liveState.streaming = false;
    }
    refreshLiveHealth();
    broadcastControl({ type: "rtmp-error", error: err, state: liveState });
  },
  onExit({ code, recordFile }) {
    const canReconnect =
      !manualStopRequested &&
      !shuttingDown &&
      code !== 0 &&
      lastStartContext?.hasRtmp &&
      store.config.autoReconnect !== false &&
      liveState.reconnectAttempt < RECONNECT_BACKOFF_SEC.length;

    liveState.streaming = false;
    liveState.recording = false;
    liveState.stats = null;

    if (canReconnect) {
      const attempt = liveState.reconnectAttempt + 1;
      const delaySec = RECONNECT_BACKOFF_SEC[attempt - 1] || 15;
      liveState.reconnecting = true;
      liveState.reconnectAttempt = attempt;
      liveState.reconnectNextAt = Date.now() + delaySec * 1000;
      liveState.health = null;
      broadcastControl({
        type: "stream-reconnecting",
        attempt,
        maxAttempts: RECONNECT_BACKOFF_SEC.length,
        retryInSec: delaySec,
        code,
        recordFile,
        state: liveState
      });
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (manualStopRequested || shuttingDown || !lastStartContext) return;
        try {
          const ctx = lastStartContext;
          const started = runner.start(ctx.runnerOpts);
          liveState.streaming = ctx.hasRtmp;
          liveState.recording = ctx.recordLocal;
          liveState.reconnecting = false;
          liveState.reconnectNextAt = null;
          liveState.startedAt = liveState.startedAt || Date.now();
          liveState.rtmpErrors = [];
          liveState.lastLog = `Reconnected (attempt ${attempt})`;
          refreshLiveHealth(null);
          broadcastControl({
            type: "stream-reconnected",
            attempt,
            recordFile: started.recordFile,
            state: liveState
          });
        } catch (err) {
          liveState.reconnecting = false;
          liveState.reconnectNextAt = null;
          liveState.startedAt = null;
          liveState.lastLog = err?.message || "Reconnect failed";
          keepAwake(false);
          broadcastControl({ type: "stream-stopped", code: -1, recordFile: "", state: liveState });
        }
      }, delaySec * 1000);
      reconnectTimer.unref();
      return;
    }

    cancelPendingReconnect();
    liveState.startedAt = null;
    liveState.rtmpErrors = [];
    liveState.health = null;
    keepAwake(false);
    broadcastControl({ type: "stream-stopped", code, recordFile, state: liveState });
  }
});

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4"
};

function isLoopbackReq(req) {
  const addr = String(req?.socket?.remoteAddress || "");
  return addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
}

function isAllowedOrigin(req) {
  const origin = req?.headers?.origin;
  if (!origin) return true; // Non-browser / native WKWebView same-origin requests
  try {
    const u = new URL(origin);
    const reqHost = String(req.headers.host || "").split(":")[0].toLowerCase();
    const origHost = u.hostname.toLowerCase();
    if (origHost === "localhost" || origHost === "127.0.0.1") return true;
    if (reqHost && origHost === reqHost) return true;
    return false;
  } catch {
    return false;
  }
}

function sanitizeConfigForClient(cfg, isLocal) {
  if (isLocal) return cfg;
  return {
    ...cfg,
    destinations: (cfg.destinations || []).map((d) => ({ ...d, key: "" }))
  };
}

function sanitizeAssetFilename(raw) {
  const base = path.basename(String(raw || "asset.bin"));
  const ext = path.extname(base).toLowerCase().replace(/[^a-z0-9.]/g, "").slice(0, 12) || ".bin";
  const stem = path.basename(base, path.extname(base))
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "asset";
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${stem}${ext}`;
}

function safeResolveInside(realRoot, relPath) {
  const candidate = path.resolve(realRoot, relPath);
  if (candidate !== realRoot && !candidate.startsWith(realRoot + path.sep)) return null;
  if (!fs.existsSync(candidate)) return null;
  let realTarget;
  try {
    realTarget = fs.realpathSync(candidate);
  } catch {
    return null;
  }
  if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) return null;
  if (fs.statSync(realTarget).isDirectory()) return null;
  return realTarget;
}

const staticWebCache = new Map();
const MAX_STATIC_CACHE_BYTES = 4 * 1024 * 1024;

function getCachedStaticFile(relPath) {
  const hit = staticWebCache.get(relPath);
  if (hit !== undefined) return hit;
  const filePath = safeResolveInside(WEB_DIR, relPath);
  if (!filePath) return null;
  let st;
  try {
    st = fs.statSync(filePath);
  } catch {
    return null;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || "application/octet-stream";
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch {
    return null;
  }
  const entry = { buf, contentType, etag };
  if (buf.length <= MAX_STATIC_CACHE_BYTES) {
    if (staticWebCache.size >= 128) staticWebCache.clear();
    staticWebCache.set(relPath, entry);
  }
  return entry;
}

function pipeFileStream(req, res, filePath, opts = undefined) {
  if (req.method === "HEAD") {
    return res.end();
  }
  const stream = fs.createReadStream(filePath, opts);
  stream.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(404);
      res.end("Not found");
    } else if (!res.destroyed) {
      res.destroy();
    }
  });
  res.on("close", () => stream.destroy());
  return stream.pipe(res);
}

function serveFileWithRange(req, res, filePath, contentType) {
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m && (m[1] || m[2])) {
      let start, end;
      if (!m[1] && m[2]) {
        // RFC 9110 suffix-byte-range-spec: bytes=-500
        const suffix = parseInt(m[2], 10);
        start = Math.max(0, total - suffix);
        end = total - 1;
      } else {
        start = parseInt(m[1], 10);
        end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start >= total || start > end) {
        res.writeHead(416, { "Content-Range": `bytes */${total}` });
        return res.end();
      }
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${total}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600"
      });
      return pipeFileStream(req, res, filePath, { start, end });
    }
  }
  res.writeHead(200, {
    "Content-Length": total,
    "Accept-Ranges": "bytes",
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=3600"
  });
  return pipeFileStream(req, res, filePath);
}

let lanCache = null;
let lanCacheAt = 0;
const LAN_CACHE_TTL_MS = 5000;

function getLanInfo() {
  const now = Date.now();
  if (lanCache && (now - lanCacheAt) < LAN_CACHE_TTL_MS) return lanCache;
  let lanIp = "127.0.0.1";
  const remoteUrls = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === "IPv4" && !net.internal) {
        if (lanIp === "127.0.0.1") lanIp = net.address;
        remoteUrls.push(`http://${net.address}:${PORT}/remote`);
      }
    }
  }
  lanCache = { lanIp, remoteUrls };
  lanCacheAt = now;
  return lanCache;
}

function getLanIp() {
  return getLanInfo().lanIp;
}

function getLanAddresses() {
  return getLanInfo().remoteUrls;
}

function readJson(req) {
  const ct = String(req.headers["content-type"] || "").toLowerCase();
  if (req.method === "POST" && ct && !ct.includes("application/json")) {
    return Promise.reject(Object.assign(new Error("Content-Type must be application/json"), { statusCode: 415 }));
  }
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) {
        req.destroy();
        reject(Object.assign(new Error("Payload too large"), { statusCode: 413 }));
      }
    });
    req.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { reject(Object.assign(new Error("Invalid JSON body"), { statusCode: 400 })); }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  if (res.headersSent || res.writableEnded || res.destroyed) return;
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url || "/", `http://localhost:${PORT}`);
  } catch {
    return sendJson(res, 400, { error: "Malformed request URL" });
  }
  const pathname = url.pathname;
  const isLocal = isLoopbackReq(req);

  try {
    if (req.method === "POST" && !isAllowedOrigin(req)) {
      return sendJson(res, 403, { error: "Forbidden cross-origin request" });
    }

    const requireLocalAdmin = () => {
      if (!isLocal) {
        sendJson(res, 403, { error: "Studio admin endpoint is restricted to local loopback access." });
        return false;
      }
      return true;
    };

    // --- API Routes ---
    if (pathname === "/api/state" && req.method === "GET") {
      const { lanIp, remoteUrls } = getLanInfo();
      const lanBase = `http://${lanIp}:${PORT}`;
      const mobileCamBase = httpsEnabled ? `https://${lanIp}:${HTTPS_PORT}` : lanBase;
      return sendJson(res, 200, {
        config: sanitizeConfigForClient(store.config, isLocal),
        state: liveState,
        replay: replayBuf.getStatus(),
        remoteUrls,
        mobileCamBase,
        overlayUrl: `${lanBase}/overlay`,
        projectorUrl: `http://localhost:${PORT}/projector`,
        platform: process.platform
      });
    }

    if (pathname === "/api/config" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      const patch = await readJson(req);
      const updated = store.save(patch);
      broadcastControlConfig(updated);
      return sendJson(res, 200, { config: updated });
    }

    if (pathname === "/api/bible/popular" && req.method === "GET") {
      const q = url.searchParams.get("q") || "";
      return sendJson(res, 200, { verses: bible.listOffline(q) });
    }

    if (pathname === "/api/bible/search" && req.method === "GET") {
      const q = url.searchParams.get("q") || "";
      const translation = url.searchParams.get("translation") || "kjv";
      if (!q.trim()) return sendJson(res, 400, { error: "Enter a verse reference (e.g. John 3:16)" });
      const verse = await bible.lookup(q, translation);
      if (!verse) return sendJson(res, 404, { error: `Could not find "${q}". Check spelling or paste custom text.` });
      return sendJson(res, 200, { verse });
    }

    if (pathname === "/api/stream/test-connection" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      const body = await readJson(req);
      const list = Array.isArray(body.destinations) ? body.destinations : (store.config.destinations || []);
      const enabled = list.filter((d) => d && d.enabled);
      if (!enabled.length) {
        return sendJson(res, 400, { error: "Enable at least one RTMP destination first." });
      }
      const results = await Promise.all(enabled.map((d) => testRtmpDestination(d, 6500)));
      return sendJson(res, 200, { ok: results.every((r) => r.ok), results });
    }

    if (pathname === "/api/stream/start" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      const body = await readJson(req);
      const mode = body.mode || "both";
      const cfg = store.config;
      const destinations = (mode === "record") ? [] : cfg.destinations;
      const recordLocal = mode === "record" || (mode === "both" && cfg.recordLocal);
      const hasRtmp = destinations.some((d) => d.enabled && d.url && d.key);

      if (!hasRtmp && !recordLocal) {
        return sendJson(res, 400, { error: "Add a Stream Key in Settings or enable Local Recording first." });
      }

      cancelPendingReconnect();
      manualStopRequested = false;

      const runnerOpts = {
        destinations: hasRtmp ? destinations : [],
        recordLocal,
        recordFormat: cfg.recordFormat || "mp4",
        recordPrefix: cfg.recordPrefix || "B5-Stream",
        recordingsDir: validateRecordingsDir(cfg.recordingsDir),
        bitrateKbps: cfg.bitrateKbps || 2500,
        audioBitrateKbps: cfg.audioBitrateKbps || 128,
        audioSampleRate: cfg.audioSampleRate || 44100,
        audioChannels: cfg.audioChannels || 2,
        keyframeSec: cfg.keyframeSec || 2,
        fps: cfg.fps || 30,
        encoder: cfg.encoder || "auto"
      };
      lastStartContext = { hasRtmp, recordLocal, runnerOpts };

      const { recordFile } = runner.start(runnerOpts);

      liveState.streaming = hasRtmp;
      liveState.recording = recordLocal;
      liveState.startedAt = Date.now();
      liveState.lastLog = "";
      liveState.rtmpErrors = [];
      liveState.stats = null;
      refreshLiveHealth(null);
      if (cfg.keepAwakeEnabled !== false) keepAwake(true);
      broadcastControl({ type: "state", state: liveState });
      return sendJson(res, 200, { ok: true, recordFile, state: liveState });
    }

    if (pathname === "/api/stream/stop" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      manualStopRequested = true;
      const wasReconnecting = liveState.reconnecting;
      cancelPendingReconnect();
      if (runner.running) {
        runner.stop();
      } else if (wasReconnecting) {
        liveState.streaming = false;
        liveState.recording = false;
        liveState.startedAt = null;
        liveState.stats = null;
        liveState.rtmpErrors = [];
        liveState.health = null;
        keepAwake(false);
        broadcastControl({ type: "stream-stopped", code: 0, recordFile: "", state: liveState });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/assets/upload" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      fs.mkdirSync(ASSETS_DIR, { recursive: true });
      let rawName = "asset.bin";
      try {
        rawName = decodeURIComponent(String(req.headers["x-filename"] || "asset.bin"));
      } catch {
        return sendJson(res, 400, { error: "Malformed filename header" });
      }
      const fileName = sanitizeAssetFilename(rawName);
      const destPath = path.join(ASSETS_DIR, fileName);
      const MAX_BYTES = 500 * 1024 * 1024;
      let bytes = 0;

      await new Promise((resolve, reject) => {
        const out = fs.createWriteStream(destPath);
        let aborted = false;
        const fail = (err) => {
          if (aborted) return;
          aborted = true;
          out.once("close", () => {
            try { fs.unlinkSync(destPath); } catch { /* ignore */ }
          });
          out.destroy();
          reject(err);
        };
        req.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes > MAX_BYTES) {
            req.destroy();
            fail(Object.assign(new Error("File exceeds 500 MB limit"), { statusCode: 413 }));
          }
        });
        req.on("aborted", () => fail(new Error("Upload aborted")));
        req.on("error", fail);
        out.on("error", fail);
        out.on("finish", () => { if (!aborted) resolve(); });
        req.pipe(out);
      });

      const ext = path.extname(fileName).toLowerCase();
      return sendJson(res, 200, {
        ok: true,
        url: `/assets/${encodeURIComponent(fileName)}`,
        name: rawName,
        size: bytes,
        mime: MIME[ext] || "application/octet-stream"
      });
    }

    if (pathname.startsWith("/assets/") && (req.method === "GET" || req.method === "HEAD")) {
      let reqName;
      try {
        reqName = decodeURIComponent(pathname.slice("/assets/".length));
      } catch {
        res.writeHead(400);
        return res.end("Bad asset path");
      }
      const assetPath = safeResolveInside(REAL_ASSETS_DIR, reqName);
      if (!assetPath) {
        res.writeHead(404);
        return res.end("Asset not found");
      }
      const ext = path.extname(assetPath).toLowerCase();
      return serveFileWithRange(req, res, assetPath, MIME[ext] || "application/octet-stream");
    }

    if (pathname === "/api/netcam/start" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      const body = await readJson(req);
      const id = String(body.id || "").trim();
      if (!id) return sendJson(res, 400, { error: "Missing netcam source id" });
      const status = netcams.start(id, body.url, body.fps || 25);
      return sendJson(res, 200, { ok: true, status });
    }

    if (pathname === "/api/netcam/stop" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      const body = await readJson(req);
      if (body.id) netcams.stop(String(body.id));
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/netcam/status" && req.method === "GET") {
      if (!requireLocalAdmin()) return;
      const id = url.searchParams.get("id") || "";
      return sendJson(res, 200, { status: netcams.status(id) });
    }

    if (pathname === "/api/netcam/stream" && req.method === "GET") {
      if (!requireLocalAdmin()) return;
      const id = url.searchParams.get("id") || "";
      const sess = netcams.get(id);
      if (!sess) {
        res.writeHead(404);
        return res.end("Netcam not active");
      }
      return sess.attachClient(res);
    }

    if (pathname === "/api/replay/arm" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      const body = await readJson(req);
      if (body.armed) replayBuf.arm(Number(body.durationSec || store.config.replaySec || 30));
      else replayBuf.disarm();
      const status = replayBuf.getStatus();
      broadcastControl({ type: "replay", replay: status });
      return sendJson(res, 200, { ok: true, replay: status });
    }

    if (pathname === "/api/replay/save" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      const saved = await replayBuf.saveClip(validateRecordingsDir(store.config.recordingsDir), {
        encoder: store.config.encoder || "auto"
      });
      return sendJson(res, 200, { ok: true, ...saved });
    }

    if (pathname === "/api/recordings/open" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      const dir = validateRecordingsDir(store.config.recordingsDir);
      fs.mkdirSync(dir, { recursive: true });
      const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
      const child = spawn(cmd, [dir], { detached: true, stdio: "ignore" });
      child.on("error", () => {});
      child.unref();
      return sendJson(res, 200, { ok: true, dir });
    }

    if (pathname === "/api/updates" && req.method === "GET") {
      if (!requireLocalAdmin()) return;
      return sendJson(res, 200, getUpdateSnapshot());
    }

    if (pathname === "/api/updates/remote" && req.method === "GET") {
      if (!requireLocalAdmin()) return;
      const shaFile = path.join(DATA_DIR, "installed-sha.txt");
      let localSha = "";
      try {
        if (fs.existsSync(shaFile)) localSha = fs.readFileSync(shaFile, "utf8").trim();
      } catch { /* ignore */ }
      if (!localSha && fs.existsSync(path.join(ROOT, ".git"))) {
        try {
          const head = fs.readFileSync(path.join(ROOT, ".git", "HEAD"), "utf8").trim();
          if (head.startsWith("ref:")) {
            const refPath = path.join(ROOT, ".git", head.slice(4).trim());
            if (fs.existsSync(refPath)) localSha = fs.readFileSync(refPath, "utf8").trim();
          } else {
            localSha = head;
          }
        } catch { /* ignore */ }
      }
      try {
        const ghRes = await fetch("https://api.github.com/repos/braindesmond5-boop/b5-stream/commits/main", {
          headers: { "Accept": "application/vnd.github+json", "User-Agent": "B5-Stream" },
          signal: AbortSignal.timeout(5000)
        });
        if (!ghRes.ok) {
          return sendJson(res, 200, { ok: false, error: `GitHub returned HTTP ${ghRes.status}` });
        }
        const commit = await ghRes.json();
        const latestSha = String(commit?.sha || "").trim();
        const latestMessage = String(commit?.commit?.message || "").split("\n")[0].trim();
        const updateAvailable = Boolean(latestSha && (!localSha || localSha !== latestSha));
        return sendJson(res, 200, {
          ok: true,
          localSha: localSha.slice(0, 7),
          latestSha: latestSha.slice(0, 7),
          latestFullSha: latestSha,
          latestMessage,
          updateAvailable,
          platform: process.platform
        });
      } catch (err) {
        return sendJson(res, 200, { ok: false, error: err?.message || "Offline" });
      }
    }

    if (pathname === "/api/updates/apply-remote" && req.method === "POST") {
      if (!requireLocalAdmin()) return;
      if (process.platform === "win32") {
        // Launch detached PowerShell updater so it can stop B5Stream.exe, replace files, rebuild, and relaunch
        const psCmd = "Start-Sleep -Seconds 1; [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; irm 'https://raw.githubusercontent.com/braindesmond5-boop/b5-stream/main/windows/install.ps1' | iex";
        const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psCmd], {
          detached: true,
          stdio: "ignore"
        });
        child.on("error", () => {});
        child.unref();
        return sendJson(res, 200, {
          ok: true,
          mode: "windows-installer",
          message: "Updating B5 Stream from GitHub… the app will close and reopen automatically."
        });
      }
      if (process.platform === "darwin" && fs.existsSync(path.join(ROOT, ".git"))) {
        try {
          await new Promise((resolve, reject) => {
            const p = spawn("git", ["pull", "--ff-only", "origin", "main"], { cwd: ROOT, stdio: "ignore" });
            p.on("error", reject);
            p.on("close", (code) => code === 0 ? resolve() : reject(new Error(`git pull failed (${code})`)));
          });
          await new Promise((resolve, reject) => {
            const b = spawn("bash", ["mac/build.sh"], { cwd: ROOT, stdio: "ignore" });
            b.on("error", reject);
            b.on("close", (code) => code === 0 ? resolve() : reject(new Error(`mac/build.sh failed (${code})`)));
          });
          invalidateUpdateSnapshot();
          staticWebCache.clear();
          return sendJson(res, 200, {
            ok: true,
            mode: "mac-rebuilt",
            relaunchRecommended: true,
            message: "Updated & rebuilt B5 Stream.app. Relaunching…"
          });
        } catch (err) {
          return sendJson(res, 500, { error: err?.message || "macOS update failed" });
        }
      }
      return sendJson(res, 400, { error: "Auto-update is supported on Windows and git-cloned macOS installs." });
    }

    if (pathname === "/api/recordings" && req.method === "GET") {
      if (!requireLocalAdmin()) return;
      const dir = validateRecordingsDir(store.config.recordingsDir);
      let files = [];
      try {
        files = fs.readdirSync(dir)
          .filter((f) => f.endsWith(".mp4") || f.endsWith(".mkv"))
          .map((f) => {
            const st = fs.statSync(path.join(dir, f));
            return { name: f, sizeMB: +(st.size / (1024 * 1024)).toFixed(1), mtime: st.mtimeMs };
          })
          .sort((a, b) => b.mtime - a.mtime)
          .slice(0, 20);
      } catch { /* folder not created yet */ }
      return sendJson(res, 200, { dir, files });
    }

    if (pathname === "/win" && req.method === "GET") {
      const host = String(req.headers.host || `${getLanIp()}:${PORT}`);
      const scriptPath = path.join(ROOT, "windows", "install.ps1");
      if (!fs.existsSync(scriptPath)) {
        res.writeHead(404);
        return res.end("Windows installer not found");
      }
      const script = fs.readFileSync(scriptPath, "utf8").replace(
        /\$RepoZip\s*=\s*"[^"]*"/,
        `$RepoZip = "http://${host}/win.zip"`
      );
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(script);
    }

    if (pathname === "/win.zip" && req.method === "GET") {
      const zipPath = path.join(os.tmpdir(), "b5stream-win-bundle.zip");
      try { fs.unlinkSync(zipPath); } catch { /* ignore */ }
      await new Promise((resolve, reject) => {
        const z = spawn("zip", [
          "-rq", zipPath,
          "package.json", "package-lock.json", "README.md",
          "server", "web", "windows", "test",
          "-x", "windows/bin/*", "*.DS_Store"
        ], { cwd: ROOT, stdio: "ignore" });
        z.on("error", reject);
        z.on("close", (code) => code === 0 ? resolve() : reject(new Error(`zip exited ${code}`)));
      });
      const buf = fs.readFileSync(zipPath);
      try { fs.unlinkSync(zipPath); } catch { /* ignore */ }
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Length": buf.length,
        "Content-Disposition": "attachment; filename=\"b5-stream.zip\"",
        "Cache-Control": "no-store"
      });
      return res.end(buf);
    }

    // --- Static Web Routes (in-memory cached, auto-invalidated by fs.watch) ---
    let relPath = pathname === "/" ? "index.html"
      : pathname === "/remote" ? "remote.html"
      : pathname === "/mobile-cam" ? "mobile-cam.html"
      : pathname === "/projector" ? "projector.html"
      : (pathname === "/overlay" || pathname === "/overlay/bible") ? "overlay.html"
      : pathname.replace(/^\/+/, "");
    const cached = getCachedStaticFile(relPath);
    if (!cached) {
      res.writeHead(404);
      return res.end("Not found");
    }
    if (req.headers["if-none-match"] === cached.etag) {
      res.writeHead(304, {
        "ETag": cached.etag,
        "Cache-Control": "no-cache"
      });
      return res.end();
    }
    res.writeHead(200, {
      "Content-Type": cached.contentType,
      "Content-Length": cached.buf.length,
      "ETag": cached.etag,
      "Cache-Control": "no-cache"
    });
    if (req.method === "HEAD") return res.end();
    return res.end(cached.buf);
  } catch (err) {
    sendJson(res, err?.statusCode || 500, { error: err?.message || "Server error" });
  }
});

// --- WebSockets: Control sync + Binary Media Ingest ---
const wssControl = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });
const wssMedia = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 });

function broadcastControl(msg) {
  const payload = JSON.stringify(msg);
  for (const client of wssControl.clients) {
    if (client.readyState === 1) client.send(payload);
  }
}

function broadcastControlConfig(cfg) {
  const localPayload = JSON.stringify({ type: "config", config: cfg });
  const remotePayload = JSON.stringify({ type: "config", config: sanitizeConfigForClient(cfg, false) });
  for (const client of wssControl.clients) {
    if (client.readyState === 1) {
      client.send(client._isLocal ? localPayload : remotePayload);
    }
  }
}

wssControl.on("connection", (ws, req) => {
  ws._isLocal = isLoopbackReq(req);
  const updateSnap = ws._isLocal ? getUpdateSnapshot() : null;
  ws.send(JSON.stringify({
    type: "init",
    config: sanitizeConfigForClient(store.config, ws._isLocal),
    state: liveState,
    replay: replayBuf.getStatus(),
    ...(updateSnap ? { update: updateSnap } : {})
  }));
  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString("utf8"));
      if (msg.type === "patch-state" && msg.patch && typeof msg.patch === "object" && !Array.isArray(msg.patch)) {
        let changed = false;
        for (const [k, v] of Object.entries(msg.patch)) {
          if (PATCHABLE_STATE_KEYS.has(k)) {
            liveState[k] = v;
            changed = true;
          }
        }
        if (changed) broadcastControl({ type: "state", state: liveState });
      } else if (msg.type === "webrtc") {
        const payload = JSON.stringify(msg);
        for (const client of wssControl.clients) {
          if (client !== ws && client.readyState === 1) client.send(payload);
        }
      } else if (msg.type === "countdown") {
        if (msg.action === "start") liveState.countdownRunning = true;
        if (msg.action === "pause") liveState.countdownRunning = false;
        if (msg.action === "reset") {
          liveState.countdownRunning = false;
          liveState.countdownSeconds = Math.max(5, Math.min(7200, Number(msg.seconds || liveState.countdownSeconds || 300)));
          liveState.countdownRemaining = liveState.countdownSeconds;
        }
        broadcastControl({ type: "state", state: liveState });
      }
    } catch { /* ignore malformed control messages */ }
  });
});

wssMedia.on("connection", (ws) => {
  // Enforce single active media producer so concurrent tabs never interleave containers
  if (activeMediaSocket && activeMediaSocket !== ws && activeMediaSocket.readyState <= 1) {
    try { activeMediaSocket.close(1000, "Superseded by newer studio session"); } catch { /* ignore */ }
  }
  activeMediaSocket = ws;
  ws.on("close", () => {
    if (activeMediaSocket === ws) activeMediaSocket = null;
  });
  ws.on("message", (data, isBinary) => {
    if (!isBinary || activeMediaSocket !== ws) return;
    if (runner.running) runner.write(data);
    if (replayBuf.armed) replayBuf.push(data);
  });
});

function attachUpgrade(srv) {
  srv.on("upgrade", (req, socket, head) => {
    try {
      if (!isAllowedOrigin(req)) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }
      const { pathname } = new URL(req.url || "/", `http://localhost:${PORT}`);
      if (pathname === "/ws/control") {
        wssControl.handleUpgrade(req, socket, head, (ws) => wssControl.emit("connection", ws, req));
      } else if (pathname === "/ws/media") {
        if (!isLoopbackReq(req)) {
          socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
          socket.destroy();
          return;
        }
        wssMedia.handleUpgrade(req, socket, head, (ws) => wssMedia.emit("connection", ws, req));
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });
}

attachUpgrade(server);

server.listen(PORT, () => {
  console.log(`B5 Stream running at http://localhost:${PORT}`);
  setImmediate(() => {
    // Capture initial server hash + optional HTTPS server after HTTP studio is already listening
    if (bootServerHash === null) bootServerHash = computeDirHash(SERVER_DIR);
    const remotes = getLanAddresses();
    if (remotes.length) console.log(`Volunteer Remote: ${remotes[0]}`);
    const tlsCreds = ensureLocalTlsCert(DATA_DIR);
    if (tlsCreds && !shuttingDown) {
      try {
        httpsServer = https.createServer(tlsCreds, (req, res) => server.emit("request", req, res));
        attachUpgrade(httpsServer);
        httpsServer.on("error", () => { httpsEnabled = false; });
        httpsServer.listen(HTTPS_PORT, () => {
          httpsEnabled = true;
          console.log(`Mobile Cam HTTPS ready at https://${getLanIp()}:${HTTPS_PORT}/mobile-cam`);
        });
      } catch (err) {
        httpsEnabled = false;
        console.warn("HTTPS server failed to initialize:", err?.message || err);
      }
    }
  });
});

// Live update watcher — notifies local Studio clients immediately when web/ or server/ files change
const updateWatchers = [];
let updateDebounce = null;
let lastBroadcastSig = "";
function scheduleUpdateBroadcast(changedFile) {
  invalidateUpdateSnapshot();
  if (updateDebounce) clearTimeout(updateDebounce);
  updateDebounce = setTimeout(() => {
    updateDebounce = null;
    invalidateUpdateSnapshot();
    const snap = getUpdateSnapshot();
    const sig = `${snap.webHash}:${snap.serverHash}:${snap.appBuiltAt}`;
    if (sig === lastBroadcastSig) return;
    lastBroadcastSig = sig;
    const payload = JSON.stringify({ type: "update-available", ...snap, changedFile: changedFile || "" });
    for (const client of wssControl.clients) {
      if (client._isLocal && client.readyState === 1) client.send(payload);
    }
  }, 450);
}
for (const dir of [WEB_DIR, SERVER_DIR]) {
  try {
    const w = fs.watch(dir, (_event, filename) => {
      if (dir === WEB_DIR) staticWebCache.clear();
      if (!filename || filename.startsWith(".")) return;
      if (!UPDATE_WATCH_EXTS.has(path.extname(String(filename)).toLowerCase())) return;
      scheduleUpdateBroadcast(String(filename));
    });
    w.on("error", () => {});
    updateWatchers.push(w);
  } catch { /* fs.watch unsupported in some environments; manual Check for Updates still works */ }
}
// Watch ~/Applications for rebuilt B5 Stream.app native binary
try {
  const appsDir = path.join(os.homedir(), "Applications");
  if (fs.existsSync(appsDir)) {
    const aw = fs.watch(appsDir, (_event, filename) => {
      if (String(filename || "") === "B5 Stream.app") {
        scheduleUpdateBroadcast("B5 Stream.app");
      }
    });
    aw.on("error", () => {});
    updateWatchers.push(aw);
  }
} catch { /* ignore */ }

// Graceful shutdown — ensures FFmpeg, Netcams, Replay exports, and caffeinate are never orphaned
let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  manualStopRequested = true;
  cancelPendingReconnect();
  clearInterval(countdownTimer);
  if (updateDebounce) clearTimeout(updateDebounce);
  for (const w of updateWatchers) { try { w.close(); } catch { /* ignore */ } }
  runner.stop();
  netcams.stopAll();
  replayBuf.stopAll();
  keepAwake(false);
  try { wssControl.close(); } catch { /* ignore */ }
  try { wssMedia.close(); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
  try { httpsServer?.close(); } catch { /* ignore */ }
  setTimeout(() => process.exit(0), 600).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
