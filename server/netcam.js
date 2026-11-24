// Low-latency Network / PTZ / IP Camera (RTSP, RTMP, HTTP) ingest via FFmpeg for B5 Stream.
// Decodes any network camera feed into a same-origin MJPEG stream (multipart/x-mixed-replace)
// so WKWebView/Chrome renders it natively at full frame rate with zero JS base64 overhead and zero CORS taint.

import { spawn } from "node:child_process";
import { resolveFfmpegPath } from "./ffmpeg.js";

const SOI = Buffer.from([0xff, 0xd8]);
const EOI = Buffer.from([0xff, 0xd9]);
const MAX_NETCAM_SESSIONS = 6;
const MAX_CLIENTS_PER_SESSION = 8;

function isBlockedHost(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "localhost" || h === "0.0.0.0" || h === "::1" || h === "::" || h.endsWith(".localhost")) return true;
  if (/^127\./.test(h) || /^169\.254\./.test(h) || /^0\./.test(h)) return true;
  if (h.startsWith("fe80:") || h.startsWith("::ffff:127.") || h.startsWith("::ffff:169.254.")) return true;
  return false;
}

export function validateNetcamUrl(url) {
  const clean = String(url || "").trim();
  if (!clean) return { ok: false, error: "Enter a camera stream URL (e.g. rtsp://...)" };
  if (/[\0\r\n]/.test(clean) || clean.startsWith("-")) {
    return { ok: false, error: "Invalid camera URL" };
  }
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    return { ok: false, error: "Malformed stream URL (e.g. rtsp://192.168.1.50:554/stream1)" };
  }
  const proto = parsed.protocol.toLowerCase();
  if (!["rtsp:", "rtsps:", "rtmp:", "rtmps:", "http:", "https:"].includes(proto)) {
    return { ok: false, error: "URL must start with rtsp://, rtmp://, http://, or https://" };
  }
  if (isBlockedHost(parsed.hostname)) {
    return { ok: false, error: "Loopback and link-local addresses are blocked for security." };
  }
  return { ok: true, url: clean };
}

class NetcamSession {
  constructor(id, url, fps = 25) {
    this.id = id;
    this.url = url;
    this.fps = Math.max(5, Math.min(30, Number(fps) || 25));
    this.proc = null;
    this.clients = new Set(); // http.ServerResponse subscribers
    this.latestFrame = null;
    this.frameCount = 0;
    this.lastFrameAt = 0;
    this.lastError = "";
    this.stopped = false;
    this.reconnectTimer = null;
    this._buf = Buffer.alloc(0);
  }

  start() {
    this.stopped = false;
    this._spawn();
  }

  _killProc(proc) {
    if (!proc) return;
    try { proc.kill("SIGTERM"); } catch { /* ignore */ }
    setTimeout(() => {
      if (proc.exitCode === null) {
        try { proc.kill("SIGKILL"); } catch { /* ignore */ }
      }
    }, 3000).unref();
  }

  _spawn() {
    if (this.stopped) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.proc) {
      const old = this.proc;
      this.proc = null;
      this._killProc(old);
    }

    const args = ["-hide_banner", "-loglevel", "warning"];
    if (/^rtsps?:\/\//i.test(this.url)) {
      args.push("-rtsp_transport", "tcp", "-rw_timeout", "5000000");
    } else if (/^https?:\/\//i.test(this.url)) {
      args.push("-rw_timeout", "5000000");
    }
    args.push(
      "-fflags", "nobuffer",
      "-flags", "low_delay",
      "-analyzeduration", "1000000",
      "-probesize", "1000000",
      "-i", this.url,
      "-an",
      "-vf", "scale='min(1280,iw)':-2",
      "-r", String(this.fps),
      "-f", "image2pipe",
      "-vcodec", "mjpeg",
      "-q:v", "5",
      "pipe:1"
    );

    const proc = spawn(resolveFfmpegPath(), args, { stdio: ["ignore", "pipe", "pipe"] });
    this.proc = proc;
    this._buf = Buffer.alloc(0);
    this.lastError = "";

    proc.on("error", (err) => {
      if (this.proc !== proc) return;
      this.lastError = err?.message || "FFmpeg spawn error";
      this.proc = null;
    });

    proc.stdout.on("data", (chunk) => {
      if (this.proc !== proc) return;
      this._buf = Buffer.concat([this._buf, chunk]);
      if (this._buf.length > 4 * 1024 * 1024) {
        this._buf = this._buf.subarray(this._buf.length - 512 * 1024);
      }
      this._extractFrames();
    });

    proc.stderr.on("data", (chunk) => {
      if (this.proc !== proc) return;
      const line = chunk.toString("utf8").trim().split(/\r|\n/).pop();
      if (line) this.lastError = line.slice(0, 240);
    });

    proc.on("close", () => {
      if (this.proc !== proc) return;
      this.proc = null;
      if (!this.stopped) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this._spawn(), 3000);
      }
    });
  }

  _extractFrames() {
    while (true) {
      const start = this._buf.indexOf(SOI);
      if (start === -1) {
        this._buf = Buffer.alloc(0);
        return;
      }
      const end = this._buf.indexOf(EOI, start + 2);
      if (end === -1) {
        if (start > 0) this._buf = this._buf.subarray(start);
        return;
      }
      const frame = Buffer.from(this._buf.subarray(start, end + 2));
      this._buf = this._buf.subarray(end + 2);
      this.latestFrame = frame;
      this.frameCount += 1;
      this.lastFrameAt = Date.now();
      this._broadcastFrame(frame);
    }
  }

  _broadcastFrame(frame) {
    const header = `--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`;
    for (const res of this.clients) {
      if (res.writableEnded || res.destroyed) {
        this.clients.delete(res);
        continue;
      }
      if (res.writableLength > 512 * 1024) continue;
      try {
        res.write(header);
        res.write(frame);
        res.write("\r\n");
      } catch {
        this.clients.delete(res);
      }
    }
  }

  attachClient(res) {
    if (this.clients.size >= MAX_CLIENTS_PER_SESSION) {
      res.writeHead(429);
      return res.end("Too many stream viewers");
    }
    res.writeHead(200, {
      "Content-Type": "multipart/x-mixed-replace; boundary=frame",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Connection": "close"
    });
    this.clients.add(res);
    if (this.latestFrame) {
      try {
        res.write(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${this.latestFrame.length}\r\n\r\n`);
        res.write(this.latestFrame);
        res.write("\r\n");
      } catch { /* ignore */ }
    }
    const cleanup = () => this.clients.delete(res);
    res.on("close", cleanup);
    res.on("error", cleanup);
  }

  getStatus() {
    return {
      id: this.id,
      url: this.url,
      running: Boolean(this.proc && !this.stopped),
      live: this.frameCount > 0 && (Date.now() - this.lastFrameAt) < 5000,
      frames: this.frameCount,
      lastError: this.lastError
    };
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.proc) {
      const old = this.proc;
      this.proc = null;
      this._killProc(old);
    }
    for (const res of this.clients) {
      try { res.end(); } catch { /* ignore */ }
    }
    this.clients.clear();
  }
}

export class NetcamManager {
  constructor() {
    this.sessions = new Map();
  }

  start(id, url, fps = 25) {
    const check = validateNetcamUrl(url);
    if (!check.ok) throw new Error(check.error);

    const existing = this.sessions.get(id);
    if (existing && existing.url === check.url && !existing.stopped) {
      return existing.getStatus();
    }
    if (!existing && this.sessions.size >= MAX_NETCAM_SESSIONS) {
      throw new Error(`Maximum of ${MAX_NETCAM_SESSIONS} simultaneous network cameras reached.`);
    }
    if (existing) existing.stop();

    const sess = new NetcamSession(id, check.url, fps);
    this.sessions.set(id, sess);
    sess.start();
    return sess.getStatus();
  }

  stop(id) {
    const sess = this.sessions.get(id);
    if (!sess) return;
    sess.stop();
    this.sessions.delete(id);
  }

  stopAll() {
    for (const sess of this.sessions.values()) sess.stop();
    this.sessions.clear();
  }

  get(id) {
    return this.sessions.get(id) || null;
  }

  status(id) {
    const sess = this.sessions.get(id);
    return sess ? sess.getStatus() : { id, running: false, live: false, frames: 0, lastError: "" };
  }
}
