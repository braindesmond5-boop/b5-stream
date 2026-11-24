// OBS / PRISM-Style Rolling Replay Buffer for B5 Stream.
// Keeps the WebM (EBML) or MP4 (ftyp) initialization segment + rolling last N seconds of media chunks
// in memory and remuxes them cleanly into a standalone .mp4 highlight clip with backpressure streaming.

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { resolveFfmpegPath } from "./ffmpeg.js";

function isContainerInitChunk(buf) {
  if (!buf || buf.length < 4) return false;
  // WebM / Matroska EBML header: 0x1A 0x45 0xDF 0xA3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true;
  // ISO BMFF / MP4 ftyp box (Safari / WKWebView MediaRecorder)
  if (buf.length >= 8 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return true;
  return false;
}

export class ReplayBuffer {
  constructor() {
    this.armed = false;
    this.durationSec = 30;
    this.initChunk = null;
    this.chunks = []; // { buf: Buffer, ts: number }
    this.totalBytes = 0;
    this.maxBytes = 40 * 1024 * 1024; // 40 MB safety cap for 4GB/8GB Macs
    this.activeExports = new Set();
  }

  arm(durationSec = 30) {
    this.durationSec = Math.max(10, Math.min(120, Number(durationSec) || 30));
    this.armed = true;
    this.initChunk = null;
    this.chunks = [];
    this.totalBytes = 0;
  }

  disarm() {
    this.armed = false;
    this.initChunk = null;
    this.chunks = [];
    this.totalBytes = 0;
  }

  push(data) {
    if (!this.armed) return;
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (!buf.length) return;
    const now = Date.now();

    if (!this.initChunk || isContainerInitChunk(buf)) {
      this.initChunk = buf;
      this.chunks = [];
      this.totalBytes = 0;
      return;
    }

    this.chunks.push({ buf, ts: now });
    this.totalBytes += buf.length;

    const cutoff = now - this.durationSec * 1000;
    while (this.chunks.length > 2 && (this.chunks[0].ts < cutoff || this.totalBytes > this.maxBytes)) {
      const removed = this.chunks.shift();
      this.totalBytes -= removed.buf.length;
    }
  }

  getStatus() {
    const spanSec = this.chunks.length >= 2
      ? Math.round((this.chunks[this.chunks.length - 1].ts - this.chunks[0].ts) / 1000)
      : 0;
    return {
      armed: this.armed,
      durationSec: this.durationSec,
      bufferedSec: Math.min(this.durationSec, spanSec),
      sizeMB: +(this.totalBytes / (1024 * 1024)).toFixed(1)
    };
  }

  saveClip(recordingsDir, { encoder = "auto" } = {}) {
    if (!this.armed || !this.initChunk || this.chunks.length === 0) {
      return Promise.reject(new Error("Replay Buffer has no buffered video yet. Wait a few seconds after arming."));
    }

    fs.mkdirSync(recordingsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const uniq = Math.random().toString(36).slice(2, 6);
    const outFile = path.join(recordingsDir, `B5-Replay-${stamp}-${uniq}.mp4`);
    const snapshot = [this.initChunk, ...this.chunks.map((c) => c.buf)];

    const useVt = (encoder === "auto" || encoder === "videotoolbox") && process.platform === "darwin";
    const videoArgs = useVt
      ? ["-c:v", "h264_videotoolbox", "-allow_sw", "1", "-b:v", "3500k"]
      : ["-c:v", "libx264", "-preset", "veryfast", "-b:v", "3500k"];

    return new Promise((resolve, reject) => {
      const args = [
        "-hide_banner", "-loglevel", "error",
        "-fflags", "+genpts",
        "-i", "pipe:0",
        ...videoArgs,
        "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k",
        "-movflags", "+faststart",
        outFile
      ];
      const proc = spawn(resolveFfmpegPath(), args, { stdio: ["pipe", "ignore", "pipe"] });
      this.activeExports.add(proc);
      let errLog = "";
      let settled = false;
      const done = (err, val) => {
        if (settled) return;
        settled = true;
        this.activeExports.delete(proc);
        if (err) reject(err);
        else resolve(val);
      };

      proc.stderr.on("data", (d) => {
        if (errLog.length < 4096) errLog += d.toString("utf8");
      });
      proc.stdin.on("error", () => {});
      proc.on("error", (err) => done(new Error(`Replay FFmpeg error: ${err.message}`)));
      proc.on("close", (code) => {
        if (code === 0 && fs.existsSync(outFile)) done(null, { file: outFile, name: path.basename(outFile) });
        else done(new Error(errLog.trim() || `Replay export failed (code ${code})`));
      });

      // Stream buffered chunks with backpressure to avoid doubling RAM on 4GB Macs
      let idx = 0;
      const pump = () => {
        while (idx < snapshot.length && !settled) {
          if (proc.stdin.destroyed || !proc.stdin.writable) return;
          const ok = proc.stdin.write(snapshot[idx++]);
          if (!ok) {
            proc.stdin.once("drain", pump);
            return;
          }
        }
        if (!settled && proc.stdin.writable) proc.stdin.end();
      };
      pump();
    });
  }

  stopAll() {
    for (const proc of this.activeExports) {
      try { proc.kill("SIGTERM"); } catch { /* ignore */ }
    }
    this.activeExports.clear();
  }
}
