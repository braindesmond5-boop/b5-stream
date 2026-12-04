// Real-time OBS-Class Scene Graph Broadcast Compositor for B5 Stream.
// Supports arbitrary multi-layer compositing with normalized transforms (x, y, w, h, rotation, opacity,
// cropL/R/T/B, flipH/V, radius, fit), Multi-Camera, Screen Capture, Image, Image Slideshow,
// Video/Audio Media, Rich Text + Scrolling Marquee, Color/Gradient, Browser/HTML Overlay,
// Nested Scenes, Countdown, Title Card, plus 7 broadcast transitions and Fade-to-Black (FTB).

import {
  SANS,
  MONO,
  TEXT_TEMPLATES,
  CLOCK_STYLES,
  ENTRANCE_ANIMS,
  IDLE_ANIMS,
  phase,
  easeOutExpo,
  easeOutQuint,
  renderTextTemplate,
  renderClockWidget,
  renderRichTextOverlay,
  renderPlaylistHud,
  pruneFlipTrackers
} from "./motion-graphics.js";

export { TEXT_TEMPLATES, CLOCK_STYLES, ENTRANCE_ANIMS, IDLE_ANIMS };
export const BIBLE_THEMES = ["gold", "glass", "white"];

export const SOURCE_TYPES = [
  "camera",
  "screen",
  "netcam",
  "mobilecam",
  "audio",
  "image",
  "slideshow",
  "media",
  "playlist",
  "template",
  "text",
  "clock",
  "color",
  "browser",
  "scene",
  "countdown",
  "card"
];

export const DEFAULT_FILTERS = Object.freeze({
  enabled: true,
  preset: "none",
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  blur: 0,
  chromaEnabled: false,
  chromaColor: "#00b140",
  chromaSimilarity: 38,
  chromaSmoothness: 14,
  chromaSpill: 28
});

export const MOOD_PRESETS = {
  none:   { label: "Natural",        brightness: 100, contrast: 100, saturation: 100, hue: 0,   blur: 0 },
  cinema: { label: "Cinema",         brightness: 96,  contrast: 118, saturation: 88,  hue: -4,  blur: 0 },
  warm:   { label: "Warm Church",    brightness: 105, contrast: 106, saturation: 114, hue: -8,  blur: 0 },
  vivid:  { label: "Vivid Pop",      brightness: 104, contrast: 114, saturation: 132, hue: 0,   blur: 0 },
  cool:   { label: "Cool Studio",    brightness: 100, contrast: 108, saturation: 94,  hue: 10,  blur: 0 },
  noir:   { label: "Noir B&W",       brightness: 102, contrast: 128, saturation: 0,   hue: 0,   blur: 0 },
  soft:   { label: "Soft Glow",      brightness: 106, contrast: 96,  saturation: 104, hue: -2,  blur: 0.6 }
};

export const DEFAULT_TRANSFORM = Object.freeze({
  x: 0,
  y: 0,
  w: 1,
  h: 1,
  rotation: 0,
  opacity: 1,
  fit: "contain", // "contain" | "cover" | "stretch"
  flipH: false,
  flipV: false,
  cropL: 0,
  cropR: 0,
  cropT: 0,
  cropB: 0,
  radius: 0
});

export function isVisualSource(src) {
  if (!src) return false;
  if (src.type === "audio") return false;
  if (src.type === "playlist" && src.showNowPlaying === false) return false;
  return true;
}

function pipCornerToRect(corner) {
  const w = 0.2625;
  const h = 0.2625;
  const mx = 0.022;
  const my = 0.036;
  const x = (corner || "bottom-right").includes("left") ? mx : 1 - w - mx;
  const y = (corner || "bottom-right").includes("top") ? my : 1 - h - my;
  return { x, y, w, h, fit: "cover", radius: 8 };
}

export function normalizeTransform(src, allSources = []) {
  const base = { ...DEFAULT_TRANSFORM };
  if (src?.type === "camera") base.fit = "cover";
  if (src?.type === "image" || src?.type === "slideshow") base.fit = "contain";

  if (src?.transform && typeof src.transform === "object") {
    return {
      ...base,
      ...src.transform,
      x: Number.isFinite(Number(src.transform.x)) ? Number(src.transform.x) : base.x,
      y: Number.isFinite(Number(src.transform.y)) ? Number(src.transform.y) : base.y,
      w: Math.max(0.02, Number.isFinite(Number(src.transform.w)) ? Number(src.transform.w) : base.w),
      h: Math.max(0.02, Number.isFinite(Number(src.transform.h)) ? Number(src.transform.h) : base.h),
      rotation: Number(src.transform.rotation) || 0,
      opacity: Math.max(0, Math.min(1, Number.isFinite(Number(src.transform.opacity)) ? Number(src.transform.opacity) : 1)),
      cropL: Math.max(0, Math.min(0.45, Number(src.transform.cropL) || 0)),
      cropR: Math.max(0, Math.min(0.45, Number(src.transform.cropR) || 0)),
      cropT: Math.max(0, Math.min(0.45, Number(src.transform.cropT) || 0)),
      cropB: Math.max(0, Math.min(0.45, Number(src.transform.cropB) || 0)),
      radius: Math.max(0, Number(src.transform.radius) || 0),
      flipH: Boolean(src.transform.flipH),
      flipV: Boolean(src.transform.flipV),
      fit: ["contain", "cover", "stretch"].includes(src.transform.fit) ? src.transform.fit : base.fit
    };
  }

  // Legacy PiP compatibility (if both screen and camera exist without explicit transforms)
  if (src?.type === "camera" && allSources.some((s) => s.type === "screen" && s.visible !== false)) {
    return { ...base, ...pipCornerToRect(src.pipCorner || "bottom-right") };
  }
  return base;
}

// Normalize legacy single-type scenes into top-to-bottom source arrays
export function getSceneSources(scene) {
  if (!scene) return [];
  if (Array.isArray(scene.sources)) return scene.sources;
  if (scene.type === "camera") return [{ id: "legacy-cam", type: "camera", name: "Camera", visible: true }];
  if (scene.type === "screen") return [{ id: "legacy-scr", type: "screen", name: "Screen Capture", visible: true }];
  if (scene.type === "pip") {
    return [
      { id: "legacy-cam", type: "camera", name: "Camera", visible: true, pipCorner: "bottom-right" },
      { id: "legacy-scr", type: "screen", name: "Screen Capture", visible: true }
    ];
  }
  if (scene.type === "countdown") {
    return [{ id: "legacy-cd", type: "countdown", name: "Countdown", visible: true, title: scene.title, subtitle: scene.subtitle }];
  }
  if (scene.type === "card") {
    return [{ id: "legacy-card", type: "card", name: "Title Card", visible: true, title: scene.title, subtitle: scene.subtitle }];
  }
  return [];
}

function formatCountdown(secs) {
  const s = Math.max(0, Math.floor(secs || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBitmapFitted(ctx, media, mw, mh, x, y, w, h, fit, cropL, cropR, cropT, cropB) {
  if (!media || !mw || !mh || w <= 0 || h <= 0) return false;
  const cl = Math.max(0, Math.min(0.45, cropL || 0));
  const cr = Math.max(0, Math.min(0.45, cropR || 0));
  const ct = Math.max(0, Math.min(0.45, cropT || 0));
  const cb = Math.max(0, Math.min(0.45, cropB || 0));

  let sx = mw * cl;
  let sy = mh * ct;
  let sw = Math.max(1, mw * (1 - cl - cr));
  let sh = Math.max(1, mh * (1 - ct - cb));

  if (fit === "stretch") {
    ctx.drawImage(media, sx, sy, sw, sh, x, y, w, h);
    return true;
  }

  const vr = sw / sh;
  const tr = w / h;

  if (fit === "cover") {
    if (vr > tr) {
      const nextW = sh * tr;
      sx += (sw - nextW) / 2;
      sw = nextW;
    } else {
      const nextH = sw / tr;
      sy += (sh - nextH) / 2;
      sh = nextH;
    }
    ctx.drawImage(media, sx, sy, sw, sh, x, y, w, h);
    return true;
  }

  // contain
  let dw = w, dh = h, dx = x, dy = y;
  if (vr > tr) {
    dh = w / vr;
    dy = y + (h - dh) / 2;
  } else {
    dw = h * vr;
    dx = x + (w - dw) / 2;
  }
  ctx.drawImage(media, sx, sy, sw, sh, dx, dy, dw, dh);
  return true;
}

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || "#00b140").trim());
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 177, 64];
}

function rgbToCbCr(r, g, b) {
  const cb = -0.168736 * r - 0.331264 * g + 0.5 * b + 128;
  const cr = 0.5 * r - 0.418688 * g - 0.081312 * b + 128;
  return [cb, cr];
}

function buildCssFilter(filters) {
  if (!filters || filters.enabled === false) return "none";
  const b = Number(filters.brightness ?? 100);
  const c = Number(filters.contrast ?? 100);
  const sat = Number(filters.saturation ?? 100);
  const h = Number(filters.hue ?? 0);
  const bl = Number(filters.blur ?? 0);
  const parts = [];
  if (b !== 100) parts.push(`brightness(${b}%)`);
  if (c !== 100) parts.push(`contrast(${c}%)`);
  if (sat !== 100) parts.push(`saturate(${sat}%)`);
  if (h !== 0) parts.push(`hue-rotate(${h}deg)`);
  if (bl > 0) parts.push(`blur(${bl}px)`);
  return parts.length ? parts.join(" ") : "none";
}

const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export class Compositor {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.transparent = Boolean(opts.transparent);
    this.fixedResolution = opts.resolution || null;
    this.fixedFps = opts.fps || null;
    this.ctx = canvas.getContext("2d", { alpha: this.transparent });

    this.prevCanvas = document.createElement("canvas");
    this.prevCtx = this.prevCanvas.getContext("2d", { alpha: false });

    this.incomingCanvas = document.createElement("canvas");
    this.incomingCtx = this.incomingCanvas.getContext("2d", { alpha: false });

    this.nestedCanvases = []; // Depth-indexed pool for nested scenes (up to depth 4)

    // Reusable scratch buffer for real-time Chroma Key (Green Screen) processing
    this.chromaCanvas = document.createElement("canvas");
    this.chromaCanvas.width = 640;
    this.chromaCanvas.height = 360;
    this.chromaCtx = this.chromaCanvas.getContext("2d", { willReadFrequently: true });

    this.drawEngine = null; // PRISM Live Drawing Mode overlay hook

    this.previewCanvas = null;
    this.previewSceneId = null;
    this.lockedProgramScene = null;    // Studio Mode frozen Production snapshot (isolated from Preview edits!)
    this.outgoingSceneSnapshot = null; // Outgoing snapshot during transitions (even same-scene edits!)

    // Media feeds
    this.cameraVideo = null;          // Default/fallback active camera video
    this.cameraVideos = new Map();    // deviceId -> HTMLVideoElement (Multi-Cam!)
    this.mobileCamVideos = new Map(); // roomId/sourceId -> HTMLVideoElement (PRISM Mobile QR Cam!)
    this.screenVideo = null;
    this.nativeFrames = new Map();    // captureId -> { front, back, img, width, height, decoding, cleared }
    this.netcamImages = new Map();    // sourceId -> { img, url, ready }
    this.playlistPlayers = new Map(); // sourceId -> { audio, index, currentUrl, nextPlayAt }
    this.imageCache = new Map();      // url -> { img, loaded, error }
    this.mediaElements = new Map();   // sourceId -> { el, url, nextPlayAt }
    this.slideshowState = new Map();  // sourceId -> { index, lastAt, prevIndex, fadeAt }
    this.htmlCache = new Map();       // `${sourceId}:${w}x${h}` -> { key, img, loaded }
    this.htmlLastLoaded = new Map();  // sourceId -> last loaded Image (prevents blanking during re-raster)
    this.animStartMap = new Map();    // sourceId -> performance.now() timestamp
    this.prevVisibility = new Map();  // sourceId -> last visible boolean (triggers replay on show!)
    this.sceneActivatedAt = performance.now();
    this.onMediaElementCreated = null; // callback(el) to attach audio to AudioMixer
    this.onMediaElementRemoved = null; // callback(el) to detach audio from AudioMixer

    this.config = {};
    this.state = { activeScene: "scene-1", transition: "fade", transitionMs: 350, ftb: false };

    this.lastScene = "scene-1";
    this.outgoingSceneId = null;
    this.transitionStyle = "fade";
    this.transitionStart = 0;
    this.transitionDuration = 350;

    this.ftbAlpha = 0;
    this._lastFtbAt = 0;
    this._lastMediaSyncAt = 0;
    this.running = false;
    this.rafId = null;
    this.lastFrameAt = 0;

    this.setResolution(this.fixedResolution || "720p");
  }

  _getNestedTarget(depth) {
    if (!this.nestedCanvases[depth]) {
      const canvas = document.createElement("canvas");
      canvas.width = this.canvas.width;
      canvas.height = this.canvas.height;
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = this.ctx.imageSmoothingQuality || "high";
      this.nestedCanvases[depth] = { canvas, ctx };
    }
    return this.nestedCanvases[depth];
  }

  setResolution(res, orientation = "landscape", quality = "high") {
    const isPortrait = orientation === "portrait";
    const baseW = res === "480p" ? 854 : res === "720p" ? 1280 : 1920;
    const baseH = res === "480p" ? 480 : res === "720p" ? 720 : 1080;
    const w = isPortrait ? baseH : baseW;
    const h = isPortrait ? baseW : baseH;
    this.canvas.width = w;
    this.canvas.height = h;
    this.prevCanvas.width = w;
    this.prevCanvas.height = h;
    this.incomingCanvas.width = w;
    this.incomingCanvas.height = h;
    const q = quality === "medium" ? "medium" : "high";
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = q;
    this.prevCtx.imageSmoothingEnabled = true;
    this.prevCtx.imageSmoothingQuality = q;
    this.incomingCtx.imageSmoothingEnabled = true;
    this.incomingCtx.imageSmoothingQuality = q;
    for (const nc of this.nestedCanvases) {
      if (!nc) continue;
      nc.canvas.width = w;
      nc.canvas.height = h;
      nc.ctx.imageSmoothingEnabled = true;
      nc.ctx.imageSmoothingQuality = q;
    }
    if (this.previewCanvas) {
      this.previewCanvas.width = w;
      this.previewCanvas.height = h;
      const pctx = this.previewCanvas.getContext("2d", { alpha: false });
      pctx.imageSmoothingEnabled = true;
      pctx.imageSmoothingQuality = q;
    }
  }

  setProgramSceneSnapshot(sceneObj) {
    this.lockedProgramScene = sceneObj ? JSON.parse(JSON.stringify(sceneObj)) : null;
    this._lastMediaSyncAt = 0;
  }

  triggerProgramTransition({ nextSceneSnapshot, style = "fade", durationMs = 350 } = {}) {
    const currentPgm = this.lockedProgramScene || this.findScene(this.state?.activeScene);
    const nextSnap = nextSceneSnapshot ? JSON.parse(JSON.stringify(nextSceneSnapshot)) : null;
    if (style !== "cut" && currentPgm) {
      this.outgoingSceneSnapshot = JSON.parse(JSON.stringify(currentPgm));
      this.outgoingSceneId = currentPgm.id || "__snapshot__";
      this.transitionStyle = style;
      this.transitionStart = performance.now();
      this.transitionDuration = Math.max(120, Math.min(2000, Number(durationMs || 350)));
    } else {
      this.outgoingSceneSnapshot = null;
      this.outgoingSceneId = null;
    }
    if (nextSnap) {
      this.lockedProgramScene = nextSnap;
      this.lastScene = nextSnap.id || this.lastScene;
      this._onSceneActivated(nextSnap.id, nextSnap);
    }
    this._lastMediaSyncAt = 0;
  }

  setPreviewTarget(previewCanvas, sceneId) {
    this.previewCanvas = previewCanvas;
    this.previewSceneId = sceneId;
    if (previewCanvas) {
      if (previewCanvas.width !== this.canvas.width || previewCanvas.height !== this.canvas.height) {
        previewCanvas.width = this.canvas.width;
        previewCanvas.height = this.canvas.height;
      }
      const pctx = previewCanvas.getContext("2d", { alpha: false });
      pctx.imageSmoothingEnabled = true;
      pctx.imageSmoothingQuality = this.ctx.imageSmoothingQuality || "high";
    }
  }

  setCameraVideo(deviceId, videoEl) {
    if (deviceId) {
      if (videoEl) this.cameraVideos.set(deviceId, videoEl);
      else this.cameraVideos.delete(deviceId);
    }
    this.cameraVideo = videoEl || [...this.cameraVideos.values()][0] || null;
  }

  getCameraVideo(deviceId) {
    if (deviceId && this.cameraVideos.has(deviceId)) return this.cameraVideos.get(deviceId);
    return this.cameraVideo;
  }

  // Double-buffered native macOS Display/Window/Camera frame ingestion (reuses 2 Image slots, zero per-frame allocation)
  setNativeFrame(captureId, dataUrl, width, height) {
    if (!captureId || !dataUrl) return;
    let rec = this.nativeFrames.get(captureId);
    if (!rec) {
      rec = { front: new Image(), back: new Image(), img: null, width: 0, height: 0, decoding: false, cleared: false };
      this.nativeFrames.set(captureId, rec);
    }
    if (rec.decoding && (performance.now() - (rec.decodeStartedAt || 0)) < 150) return;
    rec.cleared = false;
    rec.decoding = true;
    rec.decodeStartedAt = performance.now();
    const target = rec.back;
    const commit = () => {
      rec.decoding = false;
      if (rec.cleared) return;
      // Swap front and back buffers
      rec.back = rec.front;
      rec.front = target;
      rec.img = target;
      rec.width = width || target.naturalWidth;
      rec.height = height || target.naturalHeight;
      if (captureId.startsWith("cam:") && captureId !== "cam:default") {
        this.nativeFrames.set("cam:default", rec);
      }
    };
    target.onload = null;
    target.onerror = null;
    target.src = dataUrl;
    if (typeof target.decode === "function") {
      target.decode().then(commit, () => { rec.decoding = false; });
    } else {
      target.onload = commit;
      target.onerror = () => { rec.decoding = false; };
    }
  }

  getNativeCameraFrame(deviceId) {
    if (deviceId) {
      const exact = this.nativeFrames.get(`cam:${deviceId}`);
      if (exact?.img && exact.width > 0 && !exact.cleared) return exact;
    }
    const def = this.nativeFrames.get("cam:default");
    if (def?.img && def.width > 0 && !def.cleared) return def;
    for (const [k, v] of this.nativeFrames.entries()) {
      if (k.startsWith("cam:") && v?.img && v.width > 0 && !v.cleared) return v;
    }
    return null;
  }

  clearNativeFrame(captureId) {
    if (!captureId) return;
    const rec = this.nativeFrames.get(captureId);
    if (rec) {
      rec.cleared = true;
      rec.img = null;
      if (this.nativeFrames.get("cam:default") === rec) {
        this.nativeFrames.delete("cam:default");
      }
    }
    this.nativeFrames.delete(captureId);
  }

  // Same-origin FFmpeg MJPEG network/PTZ camera stream (multipart/x-mixed-replace)
  attachNetcamStream(sourceId, streamUrl) {
    this.detachNetcamStream(sourceId);
    if (!sourceId || !streamUrl) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    const rec = { img, url: streamUrl, ready: false };
    img.onload = () => { rec.ready = true; };
    img.src = streamUrl;
    this.netcamImages.set(sourceId, rec);
  }

  detachNetcamStream(sourceId) {
    const rec = this.netcamImages.get(sourceId);
    if (!rec) return;
    try { rec.img.src = ""; } catch {}
    this.netcamImages.delete(sourceId);
  }

  setMobileCamVideo(sourceId, videoEl) {
    if (!sourceId) return;
    if (videoEl) this.mobileCamVideos.set(sourceId, videoEl);
    else this.mobileCamVideos.delete(sourceId);
  }

  // PRISM Music Playlist player controller (routes audio directly into AudioMixer "media" bus)
  syncPlaylistPlayer(src, allowPlayback = true) {
    const tracks = Array.isArray(src.tracks) ? src.tracks.filter((t) => t?.url) : [];
    let rec = this.playlistPlayers.get(src.id);
    if (!tracks.length) {
      if (rec) { try { rec.audio.pause(); } catch {} }
      return null;
    }
    if (!allowPlayback) {
      if (!rec) return null;
      const idx = rec.index < tracks.length ? rec.index : 0;
      return { rec, track: tracks[idx], total: tracks.length };
    }
    if (!rec) {
      const audio = document.createElement("audio");
      audio.crossOrigin = "anonymous";
      audio.preload = "auto";
      (document.getElementById("offscreenMediaSink") || document.body).appendChild(audio);
      if (this.onMediaElementCreated) this.onMediaElementCreated(audio);
      rec = { audio, index: 0, currentUrl: "", nextPlayAt: 0 };
      audio.onended = () => {
        // Abort if playlist source was deleted from scenes!
        const sc = (this.config.scenes || []).find((s) => getSceneSources(s).some((x) => x.id === src.id));
        const liveSrc = sc ? getSceneSources(sc).find((x) => x.id === src.id) : null;
        if (!liveSrc || !this.playlistPlayers.has(src.id)) return;
        this.stepPlaylist(liveSrc, 1);
      };
      this.playlistPlayers.set(src.id, rec);
    }
    if (rec.index >= tracks.length) rec.index = 0;
    const track = tracks[rec.index];
    if (rec.currentUrl !== track.url) {
      rec.currentUrl = track.url;
      rec.audio.src = track.url;
      rec.nextPlayAt = 0;
    }
    rec.audio.volume = Math.max(0, Math.min(1, Number(src.volume ?? 0.85)));
    if (src.paused || src.visible === false) {
      if (!rec.audio.paused) rec.audio.pause();
    } else if (rec.audio.paused && performance.now() >= rec.nextPlayAt) {
      rec.nextPlayAt = performance.now() + 900;
      rec.audio.play().catch(() => {});
    }
    return { rec, track, total: tracks.length };
  }

  stepPlaylist(src, delta) {
    const tracks = Array.isArray(src.tracks) ? src.tracks.filter((t) => t?.url) : [];
    if (!tracks.length) return;
    const rec = this.playlistPlayers.get(src.id);
    if (!rec) { this.syncPlaylistPlayer(src); return; }
    if (src.shuffle && tracks.length > 1) {
      let next = rec.index;
      while (next === rec.index) next = Math.floor(Math.random() * tracks.length);
      rec.index = next;
    } else {
      rec.index = (rec.index + delta + tracks.length) % tracks.length;
    }
    rec.currentUrl = tracks[rec.index].url;
    rec.audio.src = rec.currentUrl;
    if (!src.paused) rec.audio.play().catch(() => {});
    this.replayAnimation(src.id);
  }

  replayAnimation(sourceId) {
    if (!sourceId) return;
    this.animStartMap.set(sourceId, performance.now());
  }

  getAnimStart(src, now) {
    if (!src?.id) return this.sceneActivatedAt;
    if (!this.animStartMap.has(src.id)) {
      this.animStartMap.set(src.id, now || performance.now());
    }
    return this.animStartMap.get(src.id);
  }

  hasActiveVisualFeed(scene) {
    const allSources = getSceneSources(scene);
    const visuals = allSources.filter((src) => src.visible !== false && isVisualSource(src));
    if (!visuals.length) return { hasAnySource: false, hasLiveSignal: false, reason: "empty" };
    for (const src of visuals) {
      if (["text", "template", "clock", "color", "card", "countdown", "browser", "scene", "playlist"].includes(src.type)) {
        return { hasAnySource: true, hasLiveSignal: true, reason: "ok" };
      }
      if (src.type === "camera") {
        const nf = this.getNativeCameraFrame(src.deviceId);
        const vid = this.getCameraVideo(src.deviceId);
        if ((nf?.img && nf.width > 0) || (vid && vid.readyState >= 2 && vid.videoWidth > 0)) {
          return { hasAnySource: true, hasLiveSignal: true, reason: "ok" };
        }
      } else if (src.type === "mobilecam") {
        const vid = this.mobileCamVideos.get(src.id);
        if (vid && vid.readyState >= 2 && vid.videoWidth > 0) return { hasAnySource: true, hasLiveSignal: true, reason: "ok" };
      } else if (src.type === "screen") {
        const nf = this.nativeFrames.get(src.id);
        const vid = this.screenVideo;
        if ((nf?.img && nf.width > 0) || (vid && vid.readyState >= 2 && vid.videoWidth > 0)) {
          return { hasAnySource: true, hasLiveSignal: true, reason: "ok" };
        }
      } else if (src.type === "netcam") {
        const nc = this.netcamImages.get(src.id);
        if (nc?.ready && nc.img.naturalWidth > 0) return { hasAnySource: true, hasLiveSignal: true, reason: "ok" };
      } else if (src.type === "image") {
        const entry = this.getImage(src.url);
        if (entry?.loaded && entry.img.naturalWidth > 0) return { hasAnySource: true, hasLiveSignal: true, reason: "ok" };
      } else if (src.type === "slideshow" && (src.slides || []).length > 0) {
        return { hasAnySource: true, hasLiveSignal: true, reason: "ok" };
      } else if (src.type === "media" && src.url) {
        return { hasAnySource: true, hasLiveSignal: true, reason: "ok" };
      }
    }
    return { hasAnySource: true, hasLiveSignal: false, reason: visuals[0].type };
  }

  getImage(url) {
    if (!url) return null;
    let entry = this.imageCache.get(url);
    if (!entry) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      entry = { img, loaded: false, error: false };
      img.onload = () => { entry.loaded = true; };
      img.onerror = () => { entry.error = true; };
      img.src = url;
      this.imageCache.set(url, entry);
    }
    return entry;
  }

  getMediaElement(src, allowPlayback = true) {
    if (!src || !src.url) return null;
    let rec = this.mediaElements.get(src.id);
    if (!allowPlayback) {
      return rec && rec.url === src.url ? rec.el : null;
    }
    if (!rec || rec.url !== src.url) {
      if (rec) {
        try {
          rec.el.pause();
          rec.el.src = "";
          rec.el.load();
          if (this.onMediaElementRemoved) this.onMediaElementRemoved(rec.el);
          rec.el.remove();
        } catch {}
      }
      const el = document.createElement("video");
      el.crossOrigin = "anonymous";
      el.playsInline = true;
      el.preload = "auto";
      el.loop = src.loop !== false;
      const safeRate = Math.max(0.25, Math.min(4, Number(src.speed) || 1));
      el.playbackRate = safeRate;
      el.volume = Math.max(0, Math.min(1, Number(src.volume ?? 1)));
      el.muted = Boolean(src.muted);
      el.src = src.url;
      // Mount in rendered offscreen sink (NEVER display:none so WebKit decodes frames cleanly)
      (document.getElementById("offscreenMediaSink") || document.body).appendChild(el);
      if (this.onMediaElementCreated) this.onMediaElementCreated(el);
      rec = { el, url: src.url, nextPlayAt: 0 };
      if (src.paused !== true) {
        rec.nextPlayAt = performance.now() + 900;
        el.play().catch(() => {});
      }
      this.mediaElements.set(src.id, rec);
    } else {
      const el = rec.el;
      el.loop = src.loop !== false;
      const rate = Math.max(0.25, Math.min(4, Number(src.speed) || 1));
      if (Math.abs(el.playbackRate - rate) > 0.01) el.playbackRate = rate;
      const vol = Math.max(0, Math.min(1, Number(src.volume ?? 1)));
      if (Math.abs(el.volume - vol) > 0.01) el.volume = vol;
      if (el.muted !== Boolean(src.muted)) el.muted = Boolean(src.muted);
      if (src.paused === true && !el.paused) {
        el.pause();
      } else if (src.paused !== true && el.paused && !el.ended && el.readyState >= 2 && performance.now() >= rec.nextPlayAt) {
        rec.nextPlayAt = performance.now() + 900;
        el.play().catch(() => {});
      }
    }
    return rec.el;
  }

  _collectLiveSceneIds(sceneId, out = new Set(), depth = 0) {
    if (!sceneId || out.has(sceneId) || depth > 4) return out;
    out.add(sceneId);
    const sc = this.findScene(sceneId);
    for (const src of getSceneSources(sc)) {
      if (src.type === "scene" && src.visible !== false && src.targetSceneId) {
        this._collectLiveSceneIds(src.targetSceneId, out, depth + 1);
      }
    }
    return out;
  }

  // Ensures ONLY active Program scenes play audio/media (even if playlist HUD is hidden!)
  // and automatically pauses inactive/hidden scenes' media & playlists.
  syncActiveSceneMedia() {
    const liveSceneIds = new Set();
    if (this.state?.activeScene) this._collectLiveSceneIds(this.state.activeScene, liveSceneIds);
    if (this.outgoingSceneId && this.outgoingSceneId !== "__snapshot__") this._collectLiveSceneIds(this.outgoingSceneId, liveSceneIds);

    const activeMediaIds = new Set();
    const activePlaylistIds = new Set();

    const scanScene = (sc) => {
      if (!sc) return;
      for (const src of getSceneSources(sc)) {
        if (src.visible === false) continue;
        if (src.type === "media" && src.url) activeMediaIds.add(src.id);
        if (src.type === "playlist") {
          activePlaylistIds.add(src.id);
          // Sync playlist audio even when showNowPlaying === false!
          this.syncPlaylistPlayer(src, true);
        }
      }
    };

    if (this.lockedProgramScene) {
      scanScene(this.lockedProgramScene);
      if (this.outgoingSceneSnapshot) scanScene(this.outgoingSceneSnapshot);
    } else {
      for (const sid of liveSceneIds) scanScene(this.findScene(sid));
    }

    for (const [id, rec] of this.mediaElements.entries()) {
      if (!activeMediaIds.has(id) && rec.el && !rec.el.paused) {
        try { rec.el.pause(); } catch {}
      }
    }
    for (const [id, rec] of this.playlistPlayers.entries()) {
      if (!activePlaylistIds.has(id) && rec.audio && !rec.audio.paused) {
        try { rec.audio.pause(); } catch {}
      }
    }
  }

  cleanupMediaElements() {
    const mediaIds = new Set();
    const playlistIds = new Set();
    const allSourceIds = new Set();
    const imageUrls = new Set();
    for (const sc of this.config.scenes || []) {
      for (const src of getSceneSources(sc)) {
        allSourceIds.add(src.id);
        if (src.type === "media") mediaIds.add(src.id);
        if (src.type === "playlist") playlistIds.add(src.id);
        if (src.type === "image" && src.url) imageUrls.add(src.url);
        if (src.type === "slideshow" && Array.isArray(src.slides)) {
          for (const u of src.slides) if (u) imageUrls.add(u);
        }
      }
    }
    for (const [id, rec] of this.mediaElements.entries()) {
      if (!mediaIds.has(id)) {
        try {
          rec.el.pause();
          rec.el.src = "";
          rec.el.load();
          if (this.onMediaElementRemoved) this.onMediaElementRemoved(rec.el);
          rec.el.remove();
        } catch {}
        this.mediaElements.delete(id);
      }
    }
    for (const [id, rec] of this.playlistPlayers.entries()) {
      if (!playlistIds.has(id)) {
        try {
          rec.audio.pause();
          rec.audio.src = "";
          rec.audio.load();
          if (this.onMediaElementRemoved) this.onMediaElementRemoved(rec.audio);
          rec.audio.remove();
        } catch {}
        this.playlistPlayers.delete(id);
      }
    }
    for (const key of Array.from(this.htmlCache.keys())) {
      const sid = key.split(":")[0];
      if (!allSourceIds.has(sid)) this.htmlCache.delete(key);
    }
    for (const sid of Array.from(this.htmlLastLoaded.keys())) {
      if (!allSourceIds.has(sid)) this.htmlLastLoaded.delete(sid);
    }
    for (const sid of Array.from(this.slideshowState.keys())) {
      if (!allSourceIds.has(sid)) this.slideshowState.delete(sid);
    }
    for (const sid of Array.from(this.animStartMap.keys())) {
      if (!allSourceIds.has(sid)) this.animStartMap.delete(sid);
    }
    for (const sid of Array.from(this.prevVisibility.keys())) {
      if (!allSourceIds.has(sid)) this.prevVisibility.delete(sid);
    }
    for (const url of Array.from(this.imageCache.keys())) {
      if (!imageUrls.has(url)) this.imageCache.delete(url);
    }
    pruneFlipTrackers(allSourceIds);
  }

  stepSlideshow(src, delta) {
    const slides = Array.isArray(src.slides) ? src.slides : [];
    if (!slides.length) return;
    const st = this.slideshowState.get(src.id) || { index: 0, lastAt: performance.now(), prevIndex: 0, fadeAt: 0 };
    st.prevIndex = st.index;
    st.index = (st.index + delta + slides.length) % slides.length;
    st.lastAt = performance.now();
    st.fadeAt = performance.now();
    this.slideshowState.set(src.id, st);
  }

  update(config, state) {
    if (config) {
      if (
        !this.fixedResolution &&
        (config.resolution !== this.config.resolution ||
         config.orientation !== this.config.orientation ||
         config.downscaleQuality !== this.config.downscaleQuality)
      ) {
        this.setResolution(config.resolution || "720p", config.orientation || "landscape", config.downscaleQuality || "high");
      }
      this.config = config;
      // Detect any source toggled from hidden -> visible and automatically replay its entrance animation!
      for (const sc of config.scenes || []) {
        for (const src of getSceneSources(sc)) {
          const vis = src.visible !== false;
          const prev = this.prevVisibility.get(src.id);
          if (prev === false && vis === true) {
            this.animStartMap.set(src.id, performance.now());
          }
          this.prevVisibility.set(src.id, vis);
        }
      }
      this.cleanupMediaElements();
      this._lastMediaSyncAt = 0;
    }
    if (state) {
      if (state.activeScene && state.activeScene !== this.lastScene) {
        this._lastMediaSyncAt = 0;
        const style = state.transition || "fade";
        if (style !== "cut") {
          this.outgoingSceneId = this.lastScene;
          this.transitionStyle = style;
          this.transitionStart = performance.now();
          this.transitionDuration = Math.max(120, Math.min(2000, Number(state.transitionMs || 350)));
        } else {
          this.outgoingSceneId = null;
        }
        this.lastScene = state.activeScene;
        this._onSceneActivated(state.activeScene);
      }
      this.state = state;
    }
  }

  _onSceneActivated(sceneId, overrideScene = null) {
    this.sceneActivatedAt = performance.now();
    const sc = overrideScene || this.findScene(sceneId);
    for (const src of getSceneSources(sc)) {
      this.animStartMap.set(src.id, this.sceneActivatedAt);
      if (src.type === "media" && src.restartOnShow !== false && src.url) {
        const el = this.getMediaElement(src);
        if (el) {
          try {
            el.currentTime = 0;
            if (src.paused !== true) el.play().catch(() => {});
          } catch {}
        }
      }
    }
  }

  findScene(sceneId) {
    const list = this.config.scenes || [];
    return list.find((x) => x.id === sceneId) || list[0] || { id: sceneId || "scene-1", name: "Scene 1", sources: [] };
  }

  start() {
    if (this.running) return;
    this.running = true;
    const step = (now) => {
      const liveFps = this.fixedFps || this.config.fps || 30;
      const transitioning = Boolean(this.outgoingSceneId) || (this.state.ftb ? this.ftbAlpha < 1 : this.ftbAlpha > 0);
      const fullRate = this.fixedFps || this.state.streaming || this.state.recording || transitioning;
      const activeFps = fullRate ? liveFps : Math.min(30, liveFps);
      const targetInterval = 1000 / activeFps;

      if (now - this.lastFrameAt >= targetInterval - 2) {
        this.lastFrameAt = now;
        try {
          this.render(now);
        } catch { /* isolate render errors so stream stays alive */ }
        if (this.onAfterRender) {
          try { this.onAfterRender(now); } catch { /* ignore */ }
        }
      }
    };

    const loop = (now) => {
      if (!this.running) return;
      // Schedule next frame BEFORE rendering so any transient error never kills the live loop
      this.rafId = requestAnimationFrame(loop);
      step(now);
    };
    this.rafId = requestAnimationFrame(loop);

    // Unthrottled Web Worker fallback keeps scrolling text, clocks, streams, and fullscreen projectors
    // animating smoothly even when macOS occludes the main Studio window behind a fullscreen projector.
    if (typeof Worker !== "undefined" && typeof Blob !== "undefined") {
      try {
        const blob = new Blob([
          "setInterval(() => postMessage(0), 33);"
        ], { type: "application/javascript" });
        const url = URL.createObjectURL(blob);
        this._bgWorkerUrl = url;
        this._bgWorker = new Worker(url);
        this._bgWorker.onmessage = () => {
          if (!this.running) return;
          const now = performance.now();
          if (now - this.lastFrameAt >= 48) step(now);
        };
      } catch { /* fallback to rAF only */ }
    }
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this._bgWorker) {
      try { this._bgWorker.terminate(); } catch { /* ignore */ }
      this._bgWorker = null;
    }
    if (this._bgWorkerUrl) {
      try { URL.revokeObjectURL(this._bgWorkerUrl); } catch { /* ignore */ }
      this._bgWorkerUrl = null;
    }
  }

  render(now) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const s = Math.min(W, H) / 720;

    if (this.transparent) {
      ctx.clearRect(0, 0, W, H);
      return;
    }

    // Sync active-scene audio/playlists & pause inactive scenes (throttled instead of allocating Sets 30x/sec)
    if (now - this._lastMediaSyncAt >= 500 || this._lastMediaSyncAt === 0) {
      this._lastMediaSyncAt = now;
      this.syncActiveSceneMedia();
    }

    const activeScene = this.lockedProgramScene || this.findScene(this.state.activeScene);

    if (this.outgoingSceneId || this.outgoingSceneSnapshot) {
      const elapsed = now - this.transitionStart;
      const p = Math.min(1, elapsed / this.transitionDuration);
      if (p >= 1) {
        this.outgoingSceneId = null;
        this.outgoingSceneSnapshot = null;
        this.drawScene(ctx, W, H, s, activeScene, now, true, null, true, 0);
      } else {
        const outScene = this.outgoingSceneSnapshot || this.findScene(this.outgoingSceneId);
        this.drawScene(this.prevCtx, W, H, s, outScene, now, true, null, true, 0);
        this.drawScene(ctx, W, H, s, activeScene, now, true, null, true, 0);
        this._compositeTransition(ctx, W, H, p, this.transitionStyle);
      }
    } else {
      this.drawScene(ctx, W, H, s, activeScene, now, true, null, true, 0);
    }

    // PRISM Live Drawing Mode Overlay (baked straight into live stream & recording!)
    if (this.drawEngine) {
      this.drawEngine.render(ctx, W, H, now);
    }

    // Smooth delta-time Fade-to-Black (FTB) — consistent 350ms regardless of 30/60fps
    const dt = this._lastFtbAt ? Math.min(100, Math.max(0, now - this._lastFtbAt)) : 33;
    this._lastFtbAt = now;
    const targetFtb = this.state.ftb ? 1 : 0;
    if (this.ftbAlpha !== targetFtb) {
      const step = dt / 350;
      this.ftbAlpha = targetFtb > this.ftbAlpha
        ? Math.min(1, this.ftbAlpha + step)
        : Math.max(0, this.ftbAlpha - step);
    }
    if (this.ftbAlpha > 0.001) {
      ctx.save();
      ctx.fillStyle = `rgba(0, 0, 0, ${this.ftbAlpha})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    if (this.previewCanvas && this.previewSceneId) {
      this.renderPreview(this.previewSceneId, this.previewCanvas, now);
    }
  }

  _compositeTransition(ctx, W, H, p, style) {
    const eased = easeInOutCubic(p);
    ctx.save();
    if (style === "fade-black") {
      if (p < 0.5) {
        const k = p * 2;
        ctx.drawImage(this.prevCanvas, 0, 0, W, H);
        ctx.fillStyle = `rgba(0,0,0,${k})`;
        ctx.fillRect(0, 0, W, H);
      } else {
        const k = (1 - p) * 2;
        ctx.fillStyle = `rgba(0,0,0,${k})`;
        ctx.fillRect(0, 0, W, H);
      }
    } else if (style === "slide-left") {
      const dx = Math.round(W * eased);
      this.incomingCtx.drawImage(ctx.canvas, 0, 0);
      ctx.drawImage(this.prevCanvas, -dx, 0, W, H);
      ctx.drawImage(this.incomingCanvas, W - dx, 0, W, H);
    } else if (style === "slide-right") {
      const dx = Math.round(W * eased);
      this.incomingCtx.drawImage(ctx.canvas, 0, 0);
      ctx.drawImage(this.prevCanvas, dx, 0, W, H);
      ctx.drawImage(this.incomingCanvas, -W + dx, 0, W, H);
    } else if (style === "swipe-left") {
      const splitX = Math.round(W * (1 - eased));
      ctx.beginPath();
      ctx.rect(0, 0, splitX, H);
      ctx.clip();
      ctx.drawImage(this.prevCanvas, 0, 0, W, H);
    } else if (style === "zoom") {
      const scale = 1 + 0.14 * eased;
      ctx.globalAlpha = 1 - eased;
      ctx.translate(W / 2, H / 2);
      ctx.scale(scale, scale);
      ctx.drawImage(this.prevCanvas, -W / 2, -H / 2, W, H);
    } else {
      ctx.globalAlpha = 1 - eased;
      ctx.drawImage(this.prevCanvas, 0, 0, W, H);
    }
    ctx.restore();
  }


  renderPreview(sceneId, targetCanvas, now = performance.now()) {
    const ctx = targetCanvas.getContext("2d", { alpha: false });
    const W = targetCanvas.width;
    const H = targetCanvas.height;
    const s = Math.min(W, H) / 720;
    const scene = this.findScene(sceneId);
    this.drawScene(ctx, W, H, s, scene, now, true, null, false, 0);
    if (this.drawEngine) {
      this.drawEngine.render(ctx, W, H, now);
    }
  }

  renderSceneThumb(sceneId, thumbCanvas) {
    const ctx = thumbCanvas.getContext("2d", { alpha: false });
    const W = thumbCanvas.width;
    const H = thumbCanvas.height;
    const s = Math.min(W, H) / 720;
    const scene = this.findScene(sceneId);
    this.drawScene(ctx, W, H, s, scene, performance.now(), false, null, false, 0);
  }

  renderSourceThumb(sceneId, sourceId, thumbCanvas) {
    const ctx = thumbCanvas.getContext("2d", { alpha: false });
    const W = thumbCanvas.width;
    const H = thumbCanvas.height;
    ctx.fillStyle = "#060608";
    ctx.fillRect(0, 0, W, H);
    const scene = this.findScene(sceneId);
    const allSources = getSceneSources(scene);
    const src = allSources.find((x) => x.id === sourceId);
    if (!src || !isVisualSource(src)) return;
    const fullTr = { ...normalizeTransform(src, allSources), x: 0, y: 0, w: 1, h: 1, rotation: 0, radius: 0 };
    this.drawSourceLayer(ctx, W, H, Math.min(W, H) / 720, src, fullTr, performance.now(), false, new Set([sceneId]), false, 0);
  }

  drawScene(ctx, W, H, s, scene, now, showHints, visited = null, isProgram = true, depth = 0) {
    ctx.fillStyle = "#040406";
    ctx.fillRect(0, 0, W, H);

    const seen = visited ? new Set(visited) : new Set();
    if (scene?.id) seen.add(scene.id);

    const allSources = getSceneSources(scene);
    const visualSources = allSources.filter((src) => src.visible !== false && isVisualSource(src));

    if (visualSources.length === 0) {
      this.drawCleanGridSlate(ctx, W, H, s);
      return;
    }

    // Draw bottom-to-top (array index 0 is TOP-MOST layer like OBS Studio)
    for (let i = visualSources.length - 1; i >= 0; i--) {
      const src = visualSources[i];
      const tr = normalizeTransform(src, allSources);
      this.drawSourceLayer(ctx, W, H, s, src, tr, now, showHints, seen, isProgram, depth);
    }
  }

  drawSourceLayer(ctx, W, H, s, src, tr, now, showHints, visited, isProgram = true, depth = 0) {
    const px = tr.x * W;
    const py = tr.y * H;
    const pw = tr.w * W;
    const ph = tr.h * H;
    const radius = (tr.radius || 0) * s;

    ctx.save();
    try {
      ctx.globalAlpha = tr.opacity;
      const cssFilter = buildCssFilter(src.filters);
      if (cssFilter !== "none") ctx.filter = cssFilter;

      const cx = px + pw / 2;
      const cy = py + ph / 2;
      ctx.translate(cx, cy);
      if (tr.rotation) ctx.rotate((tr.rotation * Math.PI) / 180);
      if (tr.flipH || tr.flipV) ctx.scale(tr.flipH ? -1 : 1, tr.flipV ? -1 : 1);

      const lx = -pw / 2;
      const ly = -ph / 2;

      const needsClip = radius > 0.5 || tr.rotation || tr.x !== 0 || tr.y !== 0 || tr.w !== 1 || tr.h !== 1;
      if (radius > 0.5) {
        roundRect(ctx, lx, ly, pw, ph, radius);
        ctx.clip();
      } else if (needsClip) {
        ctx.beginPath();
        ctx.rect(lx, ly, pw, ph);
        ctx.clip();
      }

      const useChroma = Boolean(src.filters && src.filters.enabled !== false && src.filters.chromaEnabled);
      const drawMediaWithEffects = (media, mw, mh) => {
        if (!media || !mw || !mh) return false;
        if (useChroma) {
          return this._drawChromaKeyed(ctx, media, mw, mh, lx, ly, pw, ph, tr, src.filters);
        }
        return drawBitmapFitted(ctx, media, mw, mh, lx, ly, pw, ph, tr.fit, tr.cropL, tr.cropR, tr.cropT, tr.cropB);
      };

      switch (src.type) {
        case "camera": {
          // Prefer zero-copy GPU <video> (getUserMedia) first; fall back to native JPEG bridge frame
          const vid = this.getCameraVideo(src.deviceId);
          let ok = false;
          if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
            ok = drawMediaWithEffects(vid, vid.videoWidth, vid.videoHeight);
          } else {
            const nf = this.getNativeCameraFrame(src.deviceId);
            if (nf?.img && nf.width > 0) {
              ok = drawMediaWithEffects(nf.img, nf.width, nf.height);
            }
          }
          if (!ok && (tr.w < 0.95 || tr.h < 0.95)) {
            this._drawLayerPlaceholder(ctx, lx, ly, pw, ph, s, src.name || "Camera", "");
          }
          break;
        }
        case "mobilecam": {
          const vid = this.mobileCamVideos.get(src.id);
          const ok = vid && vid.readyState >= 2 && vid.videoWidth > 0 && drawMediaWithEffects(vid, vid.videoWidth, vid.videoHeight);
          if (!ok && (tr.w < 0.95 || tr.h < 0.95)) {
            this._drawLayerPlaceholder(ctx, lx, ly, pw, ph, s, src.name || "Phone Cam", showHints ? "Scan QR in Properties" : "");
          }
          break;
        }
        case "screen": {
          const nf = this.nativeFrames.get(src.id);
          let ok = false;
          if (nf?.img && nf.width > 0) {
            ok = drawMediaWithEffects(nf.img, nf.width, nf.height);
          } else {
            const vid = this.screenVideo;
            ok = vid && vid.readyState >= 2 && vid.videoWidth > 0 && drawMediaWithEffects(vid, vid.videoWidth, vid.videoHeight);
          }
          if (!ok && (tr.w < 0.95 || tr.h < 0.95)) {
            this._drawLayerPlaceholder(ctx, lx, ly, pw, ph, s, src.name || "Screen", "");
          }
          break;
        }
        case "netcam": {
          const nc = this.netcamImages.get(src.id);
          const ok = nc?.ready && nc.img.naturalWidth > 0 && drawMediaWithEffects(nc.img, nc.img.naturalWidth, nc.img.naturalHeight);
          if (!ok && (tr.w < 0.95 || tr.h < 0.95)) {
            this._drawLayerPlaceholder(ctx, lx, ly, pw, ph, s, src.name || "Network Camera", "");
          }
          break;
        }
        case "image": {
          const entry = this.getImage(src.url);
          if (entry?.loaded && entry.img.naturalWidth > 0) {
            drawMediaWithEffects(entry.img, entry.img.naturalWidth, entry.img.naturalHeight);
          } else {
            this._drawLayerPlaceholder(ctx, lx, ly, pw, ph, s, src.name || "Image", showHints ? (entry?.error ? "Failed to load image" : "Choose an image in Properties") : "");
          }
          break;
        }
        case "slideshow": {
          this._drawSlideshowLayer(ctx, lx, ly, pw, ph, s, src, tr, now, showHints, isProgram);
          break;
        }
        case "media": {
          const el = this.getMediaElement(src, isProgram);
          if (el && el.readyState >= 2 && el.videoWidth > 0) {
            drawMediaWithEffects(el, el.videoWidth, el.videoHeight);
          } else if (el && src.url && /\.(mp3|wav|ogg|m4a)$/i.test(src.url)) {
            if (showHints && (tr.w < 0.9 || tr.h < 0.9)) {
              this._drawLayerPlaceholder(ctx, lx, ly, pw, ph, s, src.name || "Audio Track", el.paused ? "Paused" : "Playing");
            }
          } else {
            this._drawLayerPlaceholder(ctx, lx, ly, pw, ph, s, src.name || "Media File", showHints ? "Upload MP4 / WebM / MP3 in Properties" : "");
          }
          break;
        }
        case "playlist": {
          this._drawPlaylistLayer(ctx, lx, ly, pw, ph, s, src, now, isProgram);
          break;
        }
        case "template": {
          this._drawTextTemplateLayer(ctx, lx, ly, pw, ph, s, src, now);
          break;
        }
        case "clock": {
          this._drawClockLayer(ctx, lx, ly, pw, ph, s, src, now);
          break;
        }
        case "text": {
          this._drawTextLayer(ctx, lx, ly, pw, ph, s, src, now);
          break;
        }
        case "color": {
          this._drawColorLayer(ctx, lx, ly, pw, ph, src);
          break;
        }
        case "browser": {
          this._drawBrowserLayer(ctx, lx, ly, pw, ph, s, src, showHints);
          break;
        }
        case "scene": {
          this._drawNestedSceneLayer(ctx, lx, ly, pw, ph, s, src, tr, now, showHints, visited, isProgram, depth);
          break;
        }
        case "countdown": {
          this._drawCountdownLayer(ctx, lx, ly, pw, ph, s, src, tr, now);
          break;
        }
        case "card": {
          this._drawCardLayer(ctx, lx, ly, pw, ph, s, src, now);
          break;
        }
        default:
          break;
      }

      // Subtle crisp border for PiP-sized cameras/media
      if (radius > 0.5 && tr.w < 0.96 && (src.type === "camera" || src.type === "media" || src.type === "screen")) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
        ctx.lineWidth = 1.4 * s;
        roundRect(ctx, lx + 0.5, ly + 0.5, pw - 1, ph - 1, radius);
        ctx.stroke();
      }
    } finally {
      ctx.restore();
    }
  }

  // Real-time YCbCr Chroma Key (aspect-preserving, squared-distance fast path, neutral RGB spill cut)
  _drawChromaKeyed(ctx, media, mw, mh, lx, ly, pw, ph, tr, filters) {
    if (pw <= 0 || ph <= 0) return false;
    // Match scratch buffer aspect ratio to layer (preserves 9:16 portrait & custom boxes)
    const maxDim = 640;
    const aspect = pw / ph;
    const cw = aspect >= 1 ? Math.min(maxDim, Math.max(64, Math.round(pw))) : Math.max(64, Math.round(Math.min(maxDim, ph) * aspect));
    const ch = aspect >= 1 ? Math.max(64, Math.round(cw / aspect)) : Math.min(maxDim, Math.max(64, Math.round(ph)));
    if (this.chromaCanvas.width !== cw || this.chromaCanvas.height !== ch) {
      this.chromaCanvas.width = cw;
      this.chromaCanvas.height = ch;
    }

    const cctx = this.chromaCtx;
    cctx.clearRect(0, 0, cw, ch);
    drawBitmapFitted(cctx, media, mw, mh, 0, 0, cw, ch, tr.fit, tr.cropL, tr.cropR, tr.cropT, tr.cropB);

    let imgData;
    try {
      imgData = cctx.getImageData(0, 0, cw, ch);
    } catch {
      // Fallback cleanly if media is CORS-tainted
      return drawBitmapFitted(ctx, media, mw, mh, lx, ly, pw, ph, tr.fit, tr.cropL, tr.cropR, tr.cropT, tr.cropB);
    }

    const d = imgData.data;
    const [kr, kg, kb] = hexToRgb(filters.chromaColor || "#00b140");
    const [kCb, kCr] = rgbToCbCr(kr, kg, kb);
    const sim = Math.max(4, Number(filters.chromaSimilarity ?? 38));
    const smooth = Math.max(1, Number(filters.chromaSmoothness ?? 14));
    const spill = Math.max(0, Math.min(1, Number(filters.chromaSpill ?? 28) / 100));
    const sim2 = sim * sim;
    const softEdge = sim + smooth;
    const softEdge2 = softEdge * softEdge;
    const outerEdge = sim + smooth * 2.5;
    const outerEdge2 = outerEdge * outerEdge;

    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a === 0) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const dCb = (-0.168736 * r - 0.331264 * g + 0.5 * b + 128) - kCb;
      const dCr = (0.5 * r - 0.418688 * g - 0.081312 * b + 128) - kCr;
      const dist2 = dCb * dCb + dCr * dCr;

      if (dist2 < sim2) {
        d[i + 3] = 0;
      } else if (dist2 < softEdge2) {
        const dist = Math.sqrt(dist2);
        const alpha = (dist - sim) / smooth;
        d[i + 3] = Math.round(a * alpha);
        if (spill > 0) {
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const mix = (1 - alpha) * spill;
          d[i] = Math.round(r * (1 - mix) + luma * mix);
          d[i + 1] = Math.round(g * (1 - mix) + luma * mix);
          d[i + 2] = Math.round(b * (1 - mix) + luma * mix);
        }
      } else if (spill > 0 && dist2 < outerEdge2) {
        const dist = Math.sqrt(dist2);
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const factor = (1 - (dist - softEdge) / (smooth * 1.5)) * spill * 0.45;
        d[i] = Math.round(r * (1 - factor) + luma * factor);
        d[i + 1] = Math.round(g * (1 - factor) + luma * factor);
        d[i + 2] = Math.round(b * (1 - factor) + luma * factor);
      }
    }
    cctx.putImageData(imgData, 0, 0);
    ctx.drawImage(this.chromaCanvas, lx, ly, pw, ph);
    return true;
  }

  // PRISM Music Playlist sleek Now-Playing overlay
  _drawPlaylistLayer(ctx, x, y, w, h, s, src, now, isProgram = true) {
    const info = this.syncPlaylistPlayer(src, isProgram);
    if (src.showNowPlaying === false) return;
    renderPlaylistHud(ctx, x, y, w, h, s, src, info, now, this.getAnimStart(src, now));
  }

  // PRISM Broadcast Clock & Date Widgets (7 Styles)
  _drawClockLayer(ctx, x, y, w, h, s, src, now) {
    renderClockWidget(ctx, x, y, w, h, s, src, now, this.state, this.getAnimStart(src, now));
  }

  // PRISM 10 Broadcast Animated Text Templates
  _drawTextTemplateLayer(ctx, x, y, w, h, s, src, now) {
    renderTextTemplate(ctx, x, y, w, h, s, src, now, this.getAnimStart(src, now));
  }

  _drawSlideshowLayer(ctx, x, y, w, h, s, src, tr, now, showHints, isProgram = true) {
    const slides = Array.isArray(src.slides) ? src.slides.filter(Boolean) : [];
    if (!slides.length) {
      this._drawLayerPlaceholder(ctx, x, y, w, h, s, src.name || "Image Slideshow", showHints ? "Add images in Properties" : "");
      return;
    }
    let st = this.slideshowState.get(src.id);
    if (!st) {
      st = { index: 0, lastAt: now || performance.now(), prevIndex: 0, fadeAt: 0 };
      this.slideshowState.set(src.id, st);
    }
    if (st.index >= slides.length) st.index = 0;

    const intervalMs = Math.max(1000, (Number(src.intervalSec) || 5) * 1000);
    if (isProgram && !src.paused && slides.length > 1 && now > 0 && now - st.lastAt >= intervalMs) {
      st.prevIndex = st.index;
      st.index = (st.index + 1) % slides.length;
      st.lastAt = now;
      st.fadeAt = now;
    }

    const curEntry = this.getImage(slides[st.index]);
    const fadeDur = src.slideTransition === "cut" ? 0 : 480;
    const elapsedFade = st.fadeAt ? now - st.fadeAt : fadeDur + 1;

    if (fadeDur > 0 && elapsedFade < fadeDur && st.prevIndex !== st.index && slides[st.prevIndex]) {
      const prevEntry = this.getImage(slides[st.prevIndex]);
      if (prevEntry?.loaded) {
        drawBitmapFitted(ctx, prevEntry.img, prevEntry.img.naturalWidth, prevEntry.img.naturalHeight, x, y, w, h, tr.fit, tr.cropL, tr.cropR, tr.cropT, tr.cropB);
      }
      if (curEntry?.loaded) {
        ctx.save();
        ctx.globalAlpha *= easeInOutCubic(Math.max(0, Math.min(1, elapsedFade / fadeDur)));
        drawBitmapFitted(ctx, curEntry.img, curEntry.img.naturalWidth, curEntry.img.naturalHeight, x, y, w, h, tr.fit, tr.cropL, tr.cropR, tr.cropT, tr.cropB);
        ctx.restore();
      }
    } else if (curEntry?.loaded) {
      drawBitmapFitted(ctx, curEntry.img, curEntry.img.naturalWidth, curEntry.img.naturalHeight, x, y, w, h, tr.fit, tr.cropL, tr.cropR, tr.cropT, tr.cropB);
    }
  }

  _drawTextLayer(ctx, x, y, w, h, s, src, now) {
    renderRichTextOverlay(ctx, x, y, w, h, s, src, now, this.getAnimStart(src, now));
  }


  _drawColorLayer(ctx, x, y, w, h, src) {
    if (src.colorMode === "gradient") {
      const angle = ((Number(src.gradientAngle) || 135) * Math.PI) / 180;
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.hypot(w, h) / 2;
      const g = ctx.createLinearGradient(
        cx - Math.cos(angle) * r,
        cy - Math.sin(angle) * r,
        cx + Math.cos(angle) * r,
        cy + Math.sin(angle) * r
      );
      g.addColorStop(0, src.color1 || "#18181b");
      g.addColorStop(1, src.color2 || "#09090b");
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = src.color1 || "#18181b";
    }
    ctx.fillRect(x, y, w, h);
  }

  _drawBrowserLayer(ctx, x, y, w, h, s, src, showHints) {
    // Custom HTML snippet renders into live video via SVG foreignObject; keyed by size so thumbnails never blank Program!
    if (src.html && src.html.trim()) {
      const safeW = Math.max(64, Math.round(w));
      const safeH = Math.max(64, Math.round(h));
      const cacheKey = `${src.id}:${safeW}x${safeH}`;
      const contentKey = `${safeW}x${safeH}:${src.html}`;
      let rec = this.htmlCache.get(cacheKey);
      if (!rec || rec.key !== contentKey) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${safeW}" height="${safeH}">
          <foreignObject width="100%" height="100%">
            <div xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%;margin:0;padding:0;overflow:hidden;font-family:-apple-system,sans-serif;color:#f4f4f5;">
              ${src.html}
            </div>
          </foreignObject>
        </svg>`;
        const img = new Image();
        rec = { key: contentKey, img, loaded: false };
        img.onload = () => {
          rec.loaded = true;
          this.htmlLastLoaded.set(src.id, img);
        };
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        this.htmlCache.set(cacheKey, rec);
      }
      const imgToDraw = rec.loaded ? rec.img : this.htmlLastLoaded.get(src.id);
      if (imgToDraw) {
        ctx.drawImage(imgToDraw, x, y, w, h);
        return;
      }
    }

    // External URL browser sources render live as synced DOM iframes over the monitor
    // and show a clean subtle frame badge on canvas
    if (showHints) {
      ctx.fillStyle = "rgba(10, 10, 14, 0.52)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(59, 130, 246, 0.35)";
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.fillStyle = "#93c5fd";
      ctx.textAlign = "center";
      ctx.font = `600 ${Math.max(11, 15 * s)}px ${SANS}`;
      ctx.fillText(src.name || "Browser Source", x + w / 2, y + h / 2 - 4 * s);
      ctx.fillStyle = "#71717a";
      ctx.font = `400 ${Math.max(9, 11.5 * s)}px ${SANS}`;
      ctx.fillText(src.url || "Set URL or Custom HTML in Properties", x + w / 2, y + h / 2 + 16 * s);
    }
  }

  _drawNestedSceneLayer(ctx, x, y, w, h, s, src, tr, now, showHints, visited, isProgram = true, depth = 0) {
    const targetId = src.targetSceneId;
    if (!targetId || visited.has(targetId) || depth >= 4) {
      this._drawLayerPlaceholder(ctx, x, y, w, h, s, src.name || "Nested Scene", showHints ? "Pick target scene in Properties" : "");
      return;
    }
    const targetScene = (this.config.scenes || []).find((sc) => sc.id === targetId);
    if (!targetScene) {
      this._drawLayerPlaceholder(ctx, x, y, w, h, s, src.name || "Nested Scene", showHints ? "Target scene not found" : "");
      return;
    }
    const nextVisited = new Set(visited);
    nextVisited.add(targetId);

    const target = this._getNestedTarget(depth);
    const nw = target.canvas.width;
    const nh = target.canvas.height;
    this.drawScene(target.ctx, nw, nh, Math.min(nw, nh) / 720, targetScene, now, showHints, nextVisited, isProgram, depth + 1);
    drawBitmapFitted(ctx, target.canvas, nw, nh, x, y, w, h, tr.fit, tr.cropL, tr.cropR, tr.cropT, tr.cropB);
  }

  _drawCountdownLayer(ctx, x, y, w, h, s, src, tr, now) {
    const total = Math.max(1, Number(this.state.countdownSeconds || 300));
    const rem = Math.max(0, Number(this.state.countdownRemaining || 0));
    const progress = Math.max(0, Math.min(1, rem / total));
    const accent = src.accentColor || "#ef4444";

    if (tr.w < 0.55 || tr.h < 0.45) {
      ctx.save();
      roundRect(ctx, x, y, w, h, 8 * s);
      ctx.clip();
      ctx.fillStyle = "rgba(8, 8, 12, 0.90)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1.2 * s;
      roundRect(ctx, x, y, w, h, 8 * s);
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f4f4f5";
      ctx.font = `700 ${Math.min(h * 0.52, w * 0.22)}px ${MONO}`;
      ctx.fillText(formatCountdown(rem), x + w / 2, y + h * 0.48, Math.max(16, w - 12 * s));

      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(x, y + h - 3 * s, w, 3 * s);
      ctx.fillStyle = accent;
      ctx.fillRect(x, y + h - 3 * s, w * progress, 3 * s);
      ctx.restore();
      return;
    }

    const ls = Math.min(w, h) / 720;
    const maxTW = Math.max(40, w - 64 * ls);
    const elapsed = now > 0 ? Math.max(0, now - this.getAnimStart(src, now)) : 9999;
    const p1 = phase(elapsed, 0, 420, easeOutQuint);
    const p2 = phase(elapsed, 160, 480, easeOutExpo);
    const p3 = phase(elapsed, 280, 480, easeOutQuint);
    const baseAlpha = ctx.globalAlpha;

    this.drawBroadcastBackdrop(ctx, x, y, w, h, ls);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const pulse = 0.65 + 0.35 * Math.sin((now || 0) / 480);
    ctx.globalAlpha = baseAlpha * p1;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x + w / 2 - 72 * ls, y + h * 0.25, 4.5 * ls, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(212, 212, 224, ${0.7 + 0.3 * pulse})`;
    ctx.font = `700 ${15 * ls}px ${SANS}`;
    ctx.fillText("S T A R T I N G   S O O N", x + w / 2 + 8 * ls, y + h * 0.25, maxTW);

    ctx.globalAlpha = baseAlpha * p2;
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${Math.min(132 * ls, w * 0.22)}px ${MONO}`;
    ctx.fillText(formatCountdown(rem), x + w / 2, y + h * 0.47 + (1 - p2) * 16 * ls, maxTW);

    const barW = Math.min(360 * ls, w * 0.72);
    const barX = x + (w - barW) / 2;
    const barY = y + h * 0.60;
    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    roundRect(ctx, barX, barY, barW, 4 * ls, 2 * ls);
    ctx.fill();
    ctx.fillStyle = accent;
    roundRect(ctx, barX, barY, Math.max(4 * ls, barW * progress * p2), 4 * ls, 2 * ls);
    ctx.fill();

    ctx.globalAlpha = baseAlpha * p3;
    ctx.fillStyle = "#f4f4f5";
    ctx.font = `700 ${32 * ls}px ${SANS}`;
    ctx.fillText(src.title || "Stream Starting Soon", x + w / 2, y + h * 0.70 + (1 - p3) * 12 * ls, maxTW);

    if (src.subtitle) {
      ctx.fillStyle = "#a1a1aa";
      ctx.font = `400 ${20 * ls}px ${SANS}`;
      ctx.fillText(src.subtitle, x + w / 2, y + h * 0.77 + (1 - p3) * 12 * ls, maxTW);
    }
    ctx.restore();
  }

  _drawCardLayer(ctx, x, y, w, h, s, src, now) {
    const ls = Math.min(w, h) / 720;
    const maxTW = Math.max(40, w - 64 * ls);
    const accent = src.accentColor || "#ef4444";
    const elapsed = now > 0 ? Math.max(0, now - this.getAnimStart(src, now)) : 9999;
    const p1 = phase(elapsed, 0, 380, easeOutQuint);
    const p2 = phase(elapsed, 120, 440, easeOutExpo);
    const p3 = phase(elapsed, 240, 440, easeOutQuint);
    const baseAlpha = ctx.globalAlpha;

    this.drawBroadcastBackdrop(ctx, x, y, w, h, ls);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.globalAlpha = baseAlpha * p1;
    ctx.fillStyle = accent;
    ctx.font = `700 ${15 * ls}px ${SANS}`;
    ctx.fillText("S T A N D B Y", x + w / 2, y + h * 0.34, maxTW);

    ctx.globalAlpha = baseAlpha * p2;
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${Math.min(66 * ls, w * 0.12)}px ${SANS}`;
    ctx.fillText(src.title || "Be Right Back", x + w / 2, y + h * 0.48 + (1 - p2) * 18 * ls, maxTW);

    const ruleW = 76 * ls * p2;
    ctx.fillStyle = accent;
    ctx.fillRect(x + w / 2 - ruleW / 2, y + h * 0.56, ruleW, 3 * ls);

    if (src.subtitle) {
      ctx.globalAlpha = baseAlpha * p3;
      ctx.fillStyle = "#b4b4c2";
      ctx.font = `400 ${23 * ls}px ${SANS}`;
      ctx.fillText(src.subtitle, x + w / 2, y + h * 0.65 + (1 - p3) * 12 * ls, maxTW);
    }
    ctx.restore();
  }

  _drawLayerPlaceholder(ctx, x, y, w, h, s, title, subtitle) {
    ctx.fillStyle = "#08080b";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

    // Sharp, readable Retina broadcast slate typography
    const ls = Math.min(w / 1280, h / 720);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f4f4f5";
    ctx.font = `600 ${Math.max(14, Math.round(34 * ls))}px ${SANS}`;
    ctx.fillText(title, x + w / 2, y + h / 2 - (subtitle ? 12 * ls : -10 * ls));
    if (subtitle && w > 180 * s) {
      ctx.fillStyle = "#8e8e98";
      ctx.font = `400 ${Math.max(11, Math.round(20 * ls))}px ${SANS}`;
      ctx.fillText(subtitle, x + w / 2, y + h / 2 + 24 * ls);
    }
  }

  drawBroadcastBackdrop(ctx, x, y, W, H, s) {
    const g = ctx.createRadialGradient(x + W * 0.5, y + H * 0.42, 20 * s, x + W * 0.5, y + H * 0.5, W * 0.68);
    g.addColorStop(0, "#121216");
    g.addColorStop(1, "#040406");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, W, H);

    const step = 64 * s;
    if (step >= 16) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.02)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = x + step; gx < x + W; gx += step) {
        ctx.moveTo(gx, y); ctx.lineTo(gx, y + H);
      }
      for (let gy = y + step; gy < y + H; gy += step) {
        ctx.moveTo(x, gy); ctx.lineTo(x + W, gy);
      }
      ctx.stroke();
    }

    const m = 42 * s;
    const len = 18 * s;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(x + m, y + m + len); ctx.lineTo(x + m, y + m); ctx.lineTo(x + m + len, y + m);
    ctx.moveTo(x + W - m - len, y + m); ctx.lineTo(x + W - m, y + m); ctx.lineTo(x + W - m, y + m + len);
    ctx.moveTo(x + m, y + H - m - len); ctx.lineTo(x + m, y + H - m); ctx.lineTo(x + m + len, y + H - m);
    ctx.moveTo(x + W - m - len, y + H - m); ctx.lineTo(x + W - m, y + H - m); ctx.lineTo(x + W - m, y + H - m - len);
    ctx.stroke();
  }

  drawCleanGridSlate(ctx, W, H, s) {
    ctx.fillStyle = "#050507";
    ctx.fillRect(0, 0, W, H);
    const m = 32 * s;
    const len = 14 * s;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.beginPath();
    ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
    ctx.moveTo(W - m - len, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + len);
    ctx.moveTo(m, H - m - len); ctx.lineTo(m, H - m); ctx.lineTo(m + len, H - m);
    ctx.moveTo(W - m - len, H - m); ctx.lineTo(W - m, H - m); ctx.lineTo(W - m, H - m - len);
    ctx.stroke();
  }

  drawSignalSlate(ctx, W, H, s, title, subtitle) {
    ctx.fillStyle = "#08080a";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
    ctx.lineWidth = Math.max(1, 1 * s);
    ctx.beginPath();
    ctx.moveTo(W / 2 - 36 * s, H / 2);
    ctx.lineTo(W / 2 + 36 * s, H / 2);
    ctx.moveTo(W / 2, H / 2 - 36 * s);
    ctx.lineTo(W / 2, H / 2 + 36 * s);
    ctx.stroke();

    const m = 36 * s;
    const len = 14 * s;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
    ctx.beginPath();
    ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
    ctx.moveTo(W - m - len, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + len);
    ctx.moveTo(m, H - m - len); ctx.lineTo(m, H - m); ctx.lineTo(m + len, H - m);
    ctx.moveTo(W - m - len, H - m); ctx.lineTo(W - m, H - m); ctx.lineTo(W - m, H - m - len);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#e4e4e7";
    ctx.font = `600 ${26 * s}px ${SANS}`;
    ctx.fillText(title, W / 2, H / 2 - (subtitle ? 8 : -9) * s);

    if (subtitle) {
      ctx.fillStyle = "#71717a";
      ctx.font = `400 ${15 * s}px ${SANS}`;
      ctx.fillText(subtitle, W / 2, H / 2 + 24 * s);
    }
  }
}
