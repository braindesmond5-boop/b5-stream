// Hardware-accelerated FFmpeg streaming & recording pipeline for B5 Stream.
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import tls from "node:tls";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";

export function resolveFfmpegPath() {
  return process.env.FFMPEG_PATH || ffmpegStatic || "ffmpeg";
}

function escapeTeePath(str) {
  return String(str || "")
    .replace(/\\/g, "/")
    .replace(/([|\[\]'])/g, "\\$1");
}

export function buildRtmpUrl(dest) {
  const base = String(dest?.url || "").trim().replace(/\/+$/, "");
  const key = String(dest?.key || "").trim().replace(/^\/+/, "");
  if (!base) return "";
  if (/[\0\r\n\s|\[\]\\]/.test(base) || /[\0\r\n\s|\[\]\\]/.test(key) || base.startsWith("-")) {
    throw new Error(`Invalid RTMP URL or stream key for ${dest?.name || "destination"}.`);
  }
  let parsed;
  try {
    parsed = new URL(base);
  } catch {
    throw new Error(`Malformed RTMP URL for ${dest?.name || "destination"}.`);
  }
  const proto = parsed.protocol.toLowerCase();
  if (proto !== "rtmp:" && proto !== "rtmps:") {
    throw new Error(`RTMP destination "${dest?.name || base}" must use rtmp:// or rtmps://.`);
  }
  return key ? `${base}/${key}` : base;
}

export function testRtmpDestination(dest, timeoutMs = 6500) {
  const id = dest?.id || "";
  const name = dest?.name || "RTMP Channel";
  const hasKey = Boolean(String(dest?.key || "").trim());
  const rawUrl = String(dest?.url || "").trim();
  if (!rawUrl) {
    return Promise.resolve({ id, name, ok: false, latencyMs: null, hasKey, detail: "Missing Server URL" });
  }
  let parsed;
  try {
    buildRtmpUrl({ ...dest, key: dest?.key || "probe" });
    parsed = new URL(rawUrl);
  } catch (err) {
    return Promise.resolve({ id, name, ok: false, latencyMs: null, hasKey, detail: err?.message || "Invalid RTMP URL" });
  }
  const isTls = parsed.protocol.toLowerCase() === "rtmps:";
  const port = Number(parsed.port) || (isTls ? 443 : 1935);
  const host = parsed.hostname;
  if (!host) {
    return Promise.resolve({ id, name, ok: false, latencyMs: null, hasKey, detail: "Missing hostname" });
  }

  return new Promise((resolve) => {
    const t0 = Date.now();
    let settled = false;
    const sock = isTls
      ? tls.connect({ host, port, servername: host, timeout: timeoutMs })
      : net.connect({ host, port, timeout: timeoutMs });
    const done = (ok, detail) => {
      if (settled) return;
      settled = true;
      const latencyMs = Date.now() - t0;
      try { sock.destroy(); } catch { /* ignore */ }
      resolve({ id, name, ok, latencyMs: ok ? latencyMs : null, hasKey, detail });
    };
    sock.on(isTls ? "secureConnect" : "connect", () => {
      const ms = Date.now() - t0;
      const protoLabel = isTls ? "RTMPS/TLS" : "RTMP";
      const keyNote = hasKey ? "" : " (stream key empty)";
      done(true, `Reachable · ${ms} ms · ${protoLabel}${keyNote}`);
    });
    sock.on("timeout", () => done(false, `Timed out connecting to ${host}:${port}`));
    sock.on("error", (err) => {
      const firstSub = Array.isArray(err?.errors) && err.errors.length ? err.errors[0] : null;
      const reason = err?.message || firstSub?.message || err?.code || `Failed to reach ${host}:${port}`;
      done(false, reason);
    });
  });
}

export function buildFfmpegArgs({
  destinations = [],
  recordFile = "",
  bitrateKbps = 2500,
  audioBitrateKbps = 128,
  audioSampleRate = 44100,
  audioChannels = 2,
  keyframeSec = 2,
  fps = 30,
  platform = process.platform,
  encoder = "auto"
}) {
  const activeRtmp = destinations
    .filter((d) => d && d.enabled)
    .map(buildRtmpUrl)
    .filter(Boolean);

  if (activeRtmp.length === 0 && !recordFile) {
    throw new Error("Enable at least one RTMP destination or Local Recording.");
  }

  const safeBitrate = Math.max(400, Math.min(20000, Math.round(Number(bitrateKbps) || 2500)));
  const safeFps = Math.max(15, Math.min(60, Math.round(Number(fps) || 30)));
  const safeAudioBitrate = Math.max(64, Math.min(320, Math.round(Number(audioBitrateKbps) || 128)));
  const safeSampleRate = [44100, 48000].includes(Number(audioSampleRate)) ? Number(audioSampleRate) : 44100;
  const gop = Math.max(15, Math.round(safeFps * Math.max(1, Math.min(10, Number(keyframeSec) || 2))));
  const useVideoToolbox = (encoder === "auto" || encoder === "videotoolbox") && platform === "darwin";
  const useNvenc = encoder === "nvenc" && platform === "win32";
  const useQsv = encoder === "qsv" && platform === "win32";
  const useAmf = encoder === "amf" && platform === "win32";

  const colorAndRate = [
    "-b:v", `${safeBitrate}k`,
    "-maxrate", `${safeBitrate}k`,
    "-bufsize", `${safeBitrate * 2}k`,
    "-pix_fmt", "yuv420p",
    "-color_primaries", "bt709",
    "-color_trc", "bt709",
    "-colorspace", "bt709",
    "-fps_mode", "cfr",
    "-r", String(safeFps),
    "-g", String(gop)
  ];

  const videoArgs = useVideoToolbox
    ? ["-c:v", "h264_videotoolbox", "-profile:v", "high", "-allow_sw", "1", "-realtime", "1", "-bf", "0", ...colorAndRate]
    : useNvenc
      ? ["-c:v", "h264_nvenc", "-preset", "p1", "-tune", "ll", "-profile:v", "high", "-bf", "0", ...colorAndRate]
      : useQsv
        ? ["-c:v", "h264_qsv", "-preset", "veryfast", "-profile:v", "high", "-bf", "0", ...colorAndRate]
        : useAmf
          ? ["-c:v", "h264_amf", "-usage", "ultralowlatency", "-quality", "speed", "-profile:v", "high", "-bf", "0", ...colorAndRate]
          : ["-c:v", "libx264", "-profile:v", "high", "-preset", "ultrafast", "-tune", "zerolatency", "-bf", "0", ...colorAndRate, "-keyint_min", String(gop), "-sc_threshold", "0"];

  const baseArgs = [
    "-hide_banner",
    "-loglevel", "warning",
    "-stats",
    "-fflags", "+nobuffer+genpts",
    "-flags", "low_delay",
    "-probesize", "262144",
    "-analyzeduration", "250000",
    "-i", "pipe:0",
    ...videoArgs,
    "-c:a", "aac",
    "-profile:a", "aac_low",
    "-b:a", `${safeAudioBitrate}k`,
    "-ar", String(safeSampleRate),
    "-ac", String(Number(audioChannels) === 1 ? 1 : 2)
  ];

  const isMkv = recordFile && recordFile.toLowerCase().endsWith(".mkv");

  // Single output (fast path)
  if (activeRtmp.length === 1 && !recordFile) {
    return [...baseArgs, "-f", "flv", activeRtmp[0]];
  }
  if (activeRtmp.length === 0 && recordFile) {
    return isMkv
      ? [...baseArgs, "-f", "matroska", recordFile]
      : [...baseArgs, "-f", "mp4", "-movflags", "+frag_keyframe+empty_moov", recordFile];
  }

  // Multiple outputs (multistream and/or simultaneous local recording) via FFmpeg tee muxer
  const teeTargets = [];
  for (const url of activeRtmp) {
    teeTargets.push(`[f=flv:onfail=ignore]${escapeTeePath(url)}`);
  }
  if (recordFile) {
    const safePath = escapeTeePath(recordFile);
    teeTargets.push(
      isMkv
        ? `[f=matroska:onfail=ignore]${safePath}`
        : `[f=mp4:movflags=+frag_keyframe+empty_moov:onfail=ignore]${safePath}`
    );
  }
  return [...baseArgs, "-map", "0:v", "-map", "0:a?", "-flags", "+global_header", "-f", "tee", teeTargets.join("|")];
}

export function parseFfmpegStats(line) {
  if (!line || !line.includes("time=")) return null;
  const pick = (re) => {
    const m = line.match(re);
    return m ? m[1].trim() : null;
  };
  const fps = pick(/fps=\s*([\d.]+)/);
  const bitrate = pick(/bitrate=\s*([\d.]+\s*\w+\/s)/);
  const time = pick(/time=\s*([\d:.]+)/);
  const speed = pick(/speed=\s*([\d.]+x)/);
  const frameStr = pick(/frame=\s*(\d+)/);
  const dropStr = pick(/drop=\s*(\d+)/);
  const dupStr = pick(/dup=\s*(\d+)/);

  let bitrateKbps = null;
  if (bitrate) {
    const bm = bitrate.match(/^([\d.]+)\s*([kKmMgG]?)bits\/s$/);
    if (bm) {
      const val = Number(bm[1]);
      const unit = bm[2].toLowerCase();
      if (Number.isFinite(val)) {
        bitrateKbps = unit === "m" ? val * 1000 : unit === "g" ? val * 1000000 : unit === "k" ? val : val / 1000;
      }
    }
  }

  const fpsNum = fps !== null && Number.isFinite(Number(fps)) ? Number(fps) : null;
  const speedNum = speed !== null && Number.isFinite(Number(speed.replace(/x$/i, ""))) ? Number(speed.replace(/x$/i, "")) : null;

  return {
    fps,
    bitrate,
    time,
    speed,
    frame: frameStr !== null ? Number(frameStr) : null,
    drop: dropStr !== null ? Number(dropStr) : 0,
    dup: dupStr !== null ? Number(dupStr) : 0,
    fpsNum,
    speedNum,
    bitrateKbps: bitrateKbps !== null ? Math.round(bitrateKbps) : null
  };
}

export function computeStreamHealth({
  streaming = false,
  recording = false,
  startedAt = null,
  stats = null,
  targetFps = 30,
  targetBitrateKbps = 2500,
  rtmpErrors = [],
  activeDestinations = [],
  backpressureBytes = 0,
  droppedChunks = 0,
  bitrateHistory = [],
  now = Date.now()
} = {}) {
  const safeTargetFps = Math.max(1, Number(targetFps) || 30);
  const safeTargetBitrate = Math.max(400, Number(targetBitrateKbps) || 2500);
  const errById = new Map((rtmpErrors || []).map((e) => [e.destinationId, e]));

  const destinations = [];
  let failedRtmpCount = 0;
  for (let i = 0; i < (activeDestinations || []).length; i++) {
    const d = activeDestinations[i];
    const id = d.id || `rtmp-${i}`;
    const err = errById.get(id);
    if (err) {
      failedRtmpCount += 1;
      destinations.push({
        id,
        name: d.name || err.destinationName || "RTMP stream",
        kind: "rtmp",
        status: "failed",
        reason: err.reason || "Connection failed"
      });
    } else {
      destinations.push({
        id,
        name: d.name || "RTMP stream",
        kind: "rtmp",
        status: stats ? "live" : "connecting",
        reason: ""
      });
    }
  }
  if (recording) {
    destinations.push({
      id: "local-recording",
      name: "Local Recording",
      kind: "record",
      status: stats ? "live" : "connecting",
      reason: ""
    });
  }

  const totalFrames = Number.isFinite(stats?.frame) ? stats.frame : 0;
  const droppedFrames = Number.isFinite(stats?.drop) ? stats.drop : 0;
  const denom = totalFrames + droppedFrames;
  const dropPct = denom > 0 ? Math.round((droppedFrames / denom) * 1000) / 10 : 0;
  const bitrateKbps = Number.isFinite(stats?.bitrateKbps) ? Math.round(stats.bitrateKbps) : null;
  const fps = Number.isFinite(stats?.fpsNum) ? stats.fpsNum : null;
  const speed = Number.isFinite(stats?.speedNum) ? stats.speedNum : null;
  const safeDroppedChunks = Math.max(0, Number(droppedChunks) || 0);
  const safeBackpressure = Math.max(0, Number(backpressureBytes) || 0);
  const congested = safeBackpressure >= 512 * 1024 || safeDroppedChunks > 0;
  const allRtmpFailed = activeDestinations.length > 0 && failedRtmpCount >= activeDestinations.length;

  const base = {
    bitrateKbps,
    targetBitrateKbps: safeTargetBitrate,
    fps,
    targetFps: safeTargetFps,
    speed,
    droppedFrames,
    totalFrames,
    dropPct,
    droppedChunks: safeDroppedChunks,
    congested,
    bitrateHistory: Array.isArray(bitrateHistory) ? bitrateHistory.slice(-24) : [],
    destinations
  };

  if (!streaming && !recording) {
    return { ...base, level: "idle", label: "Standby", bars: 0 };
  }

  if (allRtmpFailed) {
    return { ...base, level: "poor", label: "RTMP Failed", bars: 0 };
  }

  const elapsedSec = startedAt ? Math.max(0, (now - startedAt) / 1000) : 0;
  if (!stats) {
    if (elapsedSec > 8) {
      return { ...base, level: "poor", label: "No Signal", bars: 1 };
    }
    return { ...base, level: "connecting", label: "Connecting", bars: 2 };
  }

  const isPoor =
    (elapsedSec >= 4 && speed !== null && speed < 0.75) ||
    dropPct >= 5 ||
    safeDroppedChunks >= 3 ||
    safeBackpressure >= 1.5 * 1024 * 1024 ||
    (elapsedSec >= 5 && bitrateKbps !== null && bitrateKbps < safeTargetBitrate * 0.35);

  if (isPoor) {
    return { ...base, level: "poor", label: "Poor", bars: 1 };
  }

  const isFair =
    failedRtmpCount > 0 ||
    (elapsedSec >= 4 && speed !== null && speed < 0.92) ||
    dropPct >= 1 ||
    safeDroppedChunks >= 1 ||
    safeBackpressure >= 512 * 1024 ||
    (elapsedSec >= 4 && fps !== null && fps < safeTargetFps * 0.78) ||
    (elapsedSec >= 5 && bitrateKbps !== null && bitrateKbps < safeTargetBitrate * 0.65);

  if (isFair) {
    return { ...base, level: "fair", label: "Unstable", bars: 2 };
  }

  return { ...base, level: "good", label: "Excellent", bars: 3 };
}

export function redactStreamKeys(line, destinations = []) {
  let out = String(line || "");
  for (const d of destinations || []) {
    const key = String(d?.key || "").trim().replace(/^\/+/, "");
    if (key) {
      out = out.split(key).join("[REDACTED]");
    }
  }
  return out;
}

export function parseRtmpFailure(line, activeDestinations = []) {
  const text = String(line || "").trim();
  if (!text) return null;

  // 1. FFmpeg tee muxer indexed failure:
  //    [tee @ ...] Slave muxer #0 failed: Connection refused, continuing with 1/2 slaves.
  const teeIdx = text.match(/\[tee\b[^\]]*\]\s*Slave muxer #(\d+) failed:\s*([^,\n]+?)(?:,\s*continuing.*)?$/i);
  if (teeIdx) {
    const index = Number(teeIdx[1]);
    if (index < 0 || index >= activeDestinations.length) return null; // Ignore local recording slave
    const dest = activeDestinations[index];
    return {
      index,
      destinationId: dest.id || `rtmp-${index}`,
      destinationName: dest.name || "RTMP stream",
      reason: redactStreamKeys(teeIdx[2].trim(), activeDestinations)
    };
  }

  // 2. FFmpeg tee muxer slave error opening/writing:
  //    [tee @ ...] Slave '[f=flv:onfail=ignore]rtmp://...': error opening: Connection refused
  const teeSlave = text.match(/\[tee\b[^\]]*\]\s*Slave '([^']+)':\s*error (?:opening|writing[^:]*):\s*(.+)$/i);
  if (teeSlave && /rtmps?:\/\//i.test(teeSlave[1])) {
    const matchIdx = activeDestinations.findIndex((d) => d.fullUrl && teeSlave[1].includes(d.fullUrl));
    const idx = matchIdx >= 0 ? matchIdx : 0;
    const dest = activeDestinations[idx];
    return {
      index: idx,
      destinationId: dest?.id || `rtmp-${idx}`,
      destinationName: dest?.name || "RTMP stream",
      reason: redactStreamKeys(teeSlave[2].trim(), activeDestinations)
    };
  }

  // 3. Single-output RTMP failure (no tee muxer):
  //    [out#0/flv @ ...] Error opening output rtmp://...: Connection refused
  //    av_interleaved_write_frame(): Broken pipe / [rtmp @ ...] Cannot open connection ...
  const openErr = text.match(/Error opening output (?:file )?(rtmps?:\/\/\S+?):\s*(.+)$/i);
  if (openErr && activeDestinations.length > 0) {
    const matchIdx = activeDestinations.findIndex((d) => d.fullUrl && openErr[1].startsWith(d.fullUrl));
    const idx = matchIdx >= 0 ? matchIdx : 0;
    const dest = activeDestinations[idx];
    return {
      index: idx,
      destinationId: dest.id || `rtmp-${idx}`,
      destinationName: dest.name || "RTMP stream",
      reason: redactStreamKeys(openErr[2].trim(), activeDestinations)
    };
  }

  const rtmpProtoErr = text.match(/\[rtmps?\b[^\]]*\]\s*(Cannot open connection|Server error|Handshake failed|RTMP_ReadPacket|WriteN|Connection refused|Input\/output error|Broken pipe|Operation timed out)(.*)$/i);
  if (rtmpProtoErr && activeDestinations.length === 1) {
    const dest = activeDestinations[0];
    const reason = `${rtmpProtoErr[1]}${rtmpProtoErr[2] || ""}`.trim();
    return {
      index: 0,
      destinationId: dest.id || "rtmp-0",
      destinationName: dest.name || "RTMP stream",
      reason: redactStreamKeys(reason, activeDestinations)
    };
  }

  return null;
}

export class StreamRunner {
  constructor({ onStats, onLog, onRtmpError, onExit }) {
    this.proc = null;
    this.startedAt = null;
    this.recordFile = "";
    this._stopTimers = [];
    this._activeDestinations = [];
    this._failedDestinations = new Set();
    this._targetFps = 30;
    this._targetBitrateKbps = 2500;
    this._droppedChunks = 0;
    this._ingestSamples = [];
    this._fileSizeSamples = [];
    this._lastMeasuredBitrateKbps = null;
    this._bitrateHistory = [];
    this._lastStats = null;
    this.onStats = onStats || (() => {});
    this.onLog = onLog || (() => {});
    this.onRtmpError = onRtmpError || (() => {});
    this.onExit = onExit || (() => {});
  }

  get running() {
    return Boolean(this.proc && this.proc.exitCode === null);
  }

  getTelemetry() {
    return {
      startedAt: this.startedAt,
      targetFps: this._targetFps,
      targetBitrateKbps: this._targetBitrateKbps,
      activeDestinations: this._activeDestinations.map((d) => ({ id: d.id, name: d.name })),
      backpressureBytes: this.running && this.proc?.stdin ? this.proc.stdin.writableLength : 0,
      droppedChunks: this._droppedChunks,
      bitrateHistory: this._bitrateHistory.slice(-24),
      stats: this._lastStats
    };
  }

  _measureBitrateKbps(parsedStats) {
    if (parsedStats && Number.isFinite(parsedStats.bitrateKbps) && parsedStats.bitrateKbps > 0) {
      this._lastMeasuredBitrateKbps = parsedStats.bitrateKbps;
      return parsedStats.bitrateKbps;
    }
    const now = Date.now();
    // In FFmpeg tee mode, stderr prints bitrate=N/A; measure exact encoded output rate from local file growth
    // using a rolling 5s window so fragmented MP4 keyframe flushes (every 2s) stay smooth and accurate.
    if (this.recordFile) {
      try {
        const size = fs.statSync(this.recordFile).size;
        this._fileSizeSamples.push({ t: now, size });
        const fCut = now - 5000;
        while (this._fileSizeSamples.length > 2 && this._fileSizeSamples[0].t < fCut) {
          this._fileSizeSamples.shift();
        }
        if (this._fileSizeSamples.length >= 2) {
          const oldest = this._fileSizeSamples[0];
          const dt = (now - oldest.t) / 1000;
          const db = size - oldest.size;
          if (dt >= 1.2 && db > 8192) {
            const kbps = Math.round(((db * 8) / dt) / 1000);
            if (kbps > 0) {
              this._lastMeasuredBitrateKbps = kbps;
              return kbps;
            }
          }
        }
      } catch { /* file not created yet */ }
    }
    // Multistream tee fallback (no local file): rolling 3s ingest throughput
    const cutoff = now - 3000;
    while (this._ingestSamples.length && this._ingestSamples[0].t < cutoff) {
      this._ingestSamples.shift();
    }
    if (this._ingestSamples.length >= 2) {
      const spanSec = (now - this._ingestSamples[0].t) / 1000;
      if (spanSec >= 0.5) {
        let total = 0;
        for (const s of this._ingestSamples) total += s.bytes;
        const kbps = Math.round(((total * 8) / spanSec) / 1000);
        if (kbps > 0) {
          this._lastMeasuredBitrateKbps = kbps;
          return kbps;
        }
      }
    }
    return this._lastMeasuredBitrateKbps;
  }

  _clearStopTimers() {
    for (const t of this._stopTimers) clearTimeout(t);
    this._stopTimers = [];
  }

  start({
    destinations,
    recordLocal,
    recordFormat = "mp4",
    recordPrefix = "B5-Stream",
    recordingsDir,
    bitrateKbps,
    audioBitrateKbps = 128,
    audioSampleRate = 44100,
    audioChannels = 2,
    keyframeSec = 2,
    fps,
    encoder
  }) {
    if (this.running) throw new Error("Stream is already running.");

    let recordFile = "";
    if (recordLocal) {
      fs.mkdirSync(recordingsDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const uniq = Math.random().toString(36).slice(2, 6);
      const ext = recordFormat === "mkv" ? "mkv" : "mp4";
      const safePrefix = String(recordPrefix || "B5-Stream")
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "B5-Stream";
      recordFile = path.join(recordingsDir, `${safePrefix}-${stamp}-${uniq}.${ext}`);
    }

    const args = buildFfmpegArgs({
      destinations,
      recordFile,
      bitrateKbps,
      audioBitrateKbps,
      audioSampleRate,
      audioChannels,
      keyframeSec,
      fps,
      encoder
    });
    const activeDestinations = (destinations || [])
      .filter((d) => d && d.enabled)
      .map((d) => ({
        id: d.id || "",
        name: d.name || "RTMP stream",
        url: String(d.url || "").trim(),
        key: String(d.key || "").trim().replace(/^\/+/, ""),
        fullUrl: buildRtmpUrl(d)
      }))
      .filter((d) => Boolean(d.fullUrl));

    const bin = resolveFfmpegPath();
    this.recordFile = recordFile;
    this.startedAt = Date.now();
    this._activeDestinations = activeDestinations;
    this._failedDestinations = new Set();
    this._targetFps = Math.max(15, Math.min(60, Math.round(Number(fps) || 30)));
    this._targetBitrateKbps = Math.max(400, Math.min(20000, Math.round(Number(bitrateKbps) || 2500)));
    this._droppedChunks = 0;
    this._ingestSamples = [];
    this._fileSizeSamples = [];
    this._lastMeasuredBitrateKbps = null;
    this._bitrateHistory = [];
    this._lastStats = null;
    this._clearStopTimers();

    const proc = spawn(bin, args, { stdio: ["pipe", "ignore", "pipe"] });
    this.proc = proc;

    proc.stderr.on("data", (chunk) => {
      if (this.proc !== proc) return;
      const text = chunk.toString("utf8");
      for (const line of text.split(/\r|\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const stats = parseFfmpegStats(trimmed);
        if (stats) {
          const measuredKbps = this._measureBitrateKbps(stats);
          if (measuredKbps !== null) {
            stats.bitrateKbps = measuredKbps;
            if (!stats.bitrate) stats.bitrate = `${measuredKbps}kbits/s`;
            this._bitrateHistory.push(measuredKbps);
            if (this._bitrateHistory.length > 24) this._bitrateHistory.shift();
          }
          this._lastStats = stats;
          this.onStats(stats);
        } else {
          const failure = parseRtmpFailure(trimmed, this._activeDestinations);
          if (failure && !this._failedDestinations.has(failure.index)) {
            this._failedDestinations.add(failure.index);
            const totalCount = this._activeDestinations.length;
            const failedCount = this._failedDestinations.size;
            this.onRtmpError({
              ...failure,
              failedCount,
              totalCount,
              allFailed: totalCount > 0 && failedCount >= totalCount
            });
          }
          this.onLog(redactStreamKeys(trimmed, this._activeDestinations));
        }
      }
    });

    proc.stdin.on("error", () => { /* ignore broken pipe on stop */ });

    let exited = false;
    const finish = (code) => {
      if (exited || this.proc !== proc) return;
      exited = true;
      this._clearStopTimers();
      this.proc = null;
      this.startedAt = null;
      this.onExit({ code, recordFile: this.recordFile });
    };

    proc.on("error", (err) => {
      this.onLog(`FFmpeg error: ${err?.message || err}`);
      finish(-1);
    });

    proc.on("close", (code) => finish(code));

    return { recordFile };
  }

  write(chunk) {
    if (!this.running || !this.proc.stdin.writable) return false;
    if (this.proc.stdin.writableLength > 2 * 1024 * 1024) {
      this._droppedChunks += 1;
      return false;
    }
    const now = Date.now();
    this._ingestSamples.push({ t: now, bytes: chunk?.length || 0 });
    if (this._ingestSamples.length > 80) {
      const cutoff = now - 3000;
      while (this._ingestSamples.length && this._ingestSamples[0].t < cutoff) {
        this._ingestSamples.shift();
      }
    }
    return this.proc.stdin.write(chunk);
  }

  stop() {
    if (!this.proc) return;
    const p = this.proc;
    this._clearStopTimers();
    try { p.stdin.end(); } catch { /* ignore */ }
    const t1 = setTimeout(() => {
      if (p.exitCode === null) {
        try { p.kill("SIGTERM"); } catch { /* ignore */ }
      }
    }, 1500);
    const t2 = setTimeout(() => {
      if (p.exitCode === null) {
        try { p.kill("SIGKILL"); } catch { /* ignore */ }
      }
    }, 4500);
    t1.unref();
    t2.unref();
    this._stopTimers.push(t1, t2);
  }
}
