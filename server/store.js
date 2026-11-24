// Persistent JSON store for B5 Stream settings, scenes, presets, and Bible queue.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function defaultRecordingsDir(platform = process.platform, home = os.homedir()) {
  const base = platform === "darwin" ? path.join(home, "Movies") : path.join(home, "Videos");
  return path.join(base, "B5 Stream");
}

export function createDefaultConfig() {
  return {
    churchName: "Grace Sanctuary",
    resolution: "720p",
    orientation: "landscape", // "landscape" (16:9) | "portrait" (9:16)
    fps: 30,
    bitrateKbps: 2500,
    audioBitrateKbps: 128,
    audioSampleRate: 44100,
    audioChannels: 2,
    keyframeSec: 2,
    encoder: process.platform === "darwin" ? "auto" : "libx264",
    recordLocal: true,
    recordFormat: "mp4", // "mp4" | "mkv"
    recordPrefix: "B5-Stream",
    replayDurationSec: 30,
    recordingsDir: defaultRecordingsDir(),
    globalMic1: "default",  // OBS-style Global Mic/Aux 1 ("default" | "disabled" | deviceId)
    globalMic2: "disabled", // OBS-style Global Mic/Aux 2 ("disabled" | deviceId)
    studioModeDefault: false,
    confirmLive: true,
    autoReconnect: true,
    keepAwakeEnabled: true,
    masterLimiter: true,
    downscaleQuality: "high",
    logoDataUrl: "",
    logoPosition: "top-right",
    accentColor: "#d4a843",
    destinations: [
      { id: "youtube", name: "YouTube Live", url: "rtmp://a.rtmp.youtube.com/live2", key: "", enabled: true },
      { id: "facebook", name: "Facebook Live", url: "rtmps://live-api-s.facebook.com:443/rtmp/", key: "", enabled: false },
      { id: "custom", name: "Custom RTMP", url: "", key: "", enabled: false }
    ],
    scenes: [
      {
        id: "scene-1",
        name: "Scene 1",
        sources: []
      }
    ],
    lowerThirds: [
      { id: "lt1", title: "Pastor", subtitle: "Sunday Message" },
      { id: "lt2", title: "Worship Team", subtitle: "Praise & Worship" },
      { id: "lt3", title: "Tithes & Offering", subtitle: "Thank you for your generosity" },
      { id: "lt4", title: "Announcements", subtitle: "Stay connected this week" }
    ],
    bibleQueue: [
      {
        id: "bq1",
        reference: "John 3:16",
        translation: "KJV",
        text: "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life."
      },
      {
        id: "bq2",
        reference: "Psalm 23:1-3",
        translation: "KJV",
        text: "The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters. He restoreth my soul: he leadeth me in the paths of righteousness for his name's sake."
      },
      {
        id: "bq3",
        reference: "Romans 8:28",
        translation: "KJV",
        text: "And we know that all things work together for good to them that love God, to them who are the called according to his purpose."
      }
    ]
  };
}

export function validateRecordingsDir(raw, fallback = defaultRecordingsDir()) {
  const s = String(raw || "").trim();
  if (!s) return fallback;
  if (/[\0\r\n]/.test(s)) return fallback;
  const resolved = path.resolve(s);
  // Reject macOS .app bundles or executables masquerading as directories
  if (/\.app(?:\/|$)/i.test(resolved)) return fallback;
  const home = path.resolve(os.homedir());
  const tmp = path.resolve(os.tmpdir());
  const allowed = resolved === home || resolved.startsWith(home + path.sep) ||
    resolved === tmp || resolved.startsWith(tmp + path.sep);
  return allowed ? resolved : fallback;
}

export class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.file = path.join(dataDir, "config.json");
    fs.mkdirSync(dataDir, { recursive: true });
    this.config = this.load();
  }

  load() {
    const defaults = createDefaultConfig();
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, "utf8"));
      const merged = { ...defaults, ...raw };
      merged.recordingsDir = validateRecordingsDir(merged.recordingsDir, defaults.recordingsDir);
      return merged;
    } catch {
      return defaults;
    }
  }

  save(patch) {
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) return this.config;
    const safePatch = { ...patch };
    delete safePatch.__proto__;
    delete safePatch.constructor;
    delete safePatch.prototype;
    if ("recordingsDir" in safePatch) {
      safePatch.recordingsDir = validateRecordingsDir(safePatch.recordingsDir, this.config.recordingsDir || defaultRecordingsDir());
    }
    this.config = { ...this.config, ...safePatch };
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.config, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
    try { fs.chmodSync(this.file, 0o600); } catch { /* ignore on Windows */ }
    return this.config;
  }
}
