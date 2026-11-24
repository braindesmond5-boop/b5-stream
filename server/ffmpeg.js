// Hardware-accelerated FFmpeg streaming & recording pipeline for B5 Stream.
import { spawn } from "node:child_process";
import fs from "node:fs";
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

  const videoArgs = useVideoToolbox
    ? ["-c:v", "h264_videotoolbox", "-allow_sw", "1", "-realtime", "1", "-b:v", `${safeBitrate}k`, "-maxrate", `${safeBitrate}k`, "-bufsize", `${safeBitrate * 2}k`, "-pix_fmt", "yuv420p", "-r", String(safeFps), "-g", String(gop)]
    : ["-c:v", "libx264", "-preset", "ultrafast", "-tune", "zerolatency", "-b:v", `${safeBitrate}k`, "-maxrate", `${safeBitrate}k`, "-bufsize", `${safeBitrate * 2}k`, "-pix_fmt", "yuv420p", "-r", String(safeFps), "-g", String(gop)];

  const baseArgs = [
    "-hide_banner",
    "-loglevel", "warning",
    "-stats",
    "-fflags", "+genpts",
    "-i", "pipe:0",
    ...videoArgs,
    "-c:a", "aac",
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
  return {
    fps: pick(/fps=\s*([\d.]+)/),
    bitrate: pick(/bitrate=\s*([\d.]+\w+\/s)/),
    time: pick(/time=\s*([\d:.]+)/),
    speed: pick(/speed=\s*([\d.]+x)/)
  };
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
    this.onStats = onStats || (() => {});
    this.onLog = onLog || (() => {});
    this.onRtmpError = onRtmpError || (() => {});
    this.onExit = onExit || (() => {});
  }

  get running() {
    return Boolean(this.proc && this.proc.exitCode === null);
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
    if (this.proc.stdin.writableLength > 2 * 1024 * 1024) return false;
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
