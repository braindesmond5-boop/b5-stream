// B5 Stream — OBS-Class Broadcast Studio Controller
// Interactive Canvas Gizmos + 12-Type Source Library + Multi-Cam + 4-Channel Pro Audio DSP + Undo/Redo.
import { Compositor, CLOCK_STYLES, getSceneSources, isVisualSource, normalizeTransform, DEFAULT_TRANSFORM } from "./compositor.js";
import { TEXT_TEMPLATES, renderTextTemplate, renderClockWidget } from "./motion-graphics.js";
import { AudioMixer, gainToDbString, DSP_PRESETS } from "./audio.js";
import { StageEditor } from "./stage-editor.js";
import { DrawEngine } from "./draw-mode.js";
import { createSourcePropsInspector, createAudioDspInspector, uploadAssetFile } from "./inspectors.js";
import { nativeBridge, CAMERA_PRESETS, createHardwareSourcePicker } from "./device-picker.js";
import { createHelpGuide } from "./help-guide.js";

const $ = (id) => document.getElementById(id);

const programCanvas = $("programCanvas");
const previewCanvas = $("previewCanvas");
const compositor = new Compositor(programCanvas);
const mixer = new AudioMixer();

const LED_COUNT = 32;
const MIXER_CHANNELS = ["mic", "screen", "media", "master"];

const PLATFORM_PRESETS = {
  youtube: { name: "YouTube Live", url: "rtmp://a.rtmp.youtube.com/live2" },
  facebook: { name: "Facebook Live", url: "rtmps://live-api-s.facebook.com:443/rtmp/" },
  twitch: { name: "Twitch", url: "rtmp://live.twitch.tv/app" },
  kick: { name: "Kick", url: "rtmps://fa723fc1b171.global-contribute.live-video.net/app" },
  custom: { name: "Custom RTMP", url: "" }
};

const SOURCE_ICONS = {
  camera: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="5" width="11" height="10" rx="1.5"/><path d="M13 8.5l5-2.5v8l-5-2.5"/></svg>`,
  screen: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="3" width="16" height="11" rx="1.5"/><path d="M7 17h6M10 14v3"/></svg>`,
  netcam: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="9" r="5"/><circle cx="10" cy="9" r="1.8"/><path d="M6 16.5h8M10 14v2.5"/></svg>`,
  mobilecam: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="5.5" y="2.5" width="9" height="15" rx="1.8"/><circle cx="10" cy="14.5" r="0.8" fill="currentColor"/><path d="M8.5 5h3"/></svg>`,
  audio: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="7" y="2.5" width="6" height="9.5" rx="3"/><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5M7.5 17.5h5"/></svg>`,
  image: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/><circle cx="7" cy="7.5" r="1.4"/><path d="M3 14.5l4-4 3 3 2.5-2.5 4.5 3.5"/></svg>`,
  slideshow: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="4" width="13" height="10" rx="1.5"/><path d="M5 16.5h11a1.5 1.5 0 0 0 1.5-1.5V7"/></svg>`,
  media: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/><polygon points="8.5,7 14,10 8.5,13" fill="currentColor" stroke="none"/></svg>`,
  playlist: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 14.5V4.5l8-1.5v9.5"/><circle cx="6.5" cy="14.5" r="2.3"/><circle cx="14.5" cy="12.5" r="2.3"/></svg>`,
  text: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 5h12M10 5v11M7 16h6"/></svg>`,
  template: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="4" width="15" height="12" rx="1.5"/><path d="M5.5 12h9M5.5 8.5h5"/></svg>`,
  clock: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="7"/><path d="M10 6v4l2.8 1.8"/></svg>`,
  color: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="14" height="14" rx="2.5"/><path d="M3 11l14-4"/></svg>`,
  browser: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="7"/><path d="M3.5 10h13M10 3a10 10 0 0 1 0 14M10 3a10 10 0 0 0 0 14"/></svg>`,
  scene: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="3.5" width="9" height="7" rx="1"/><rect x="8.5" y="9.5" width="9" height="7" rx="1"/></svg>`,
  countdown: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="11" r="6.5"/><path d="M10 7.5v3.5l2.5 1.5M7.5 2.5h5"/></svg>`,
  card: `<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="4" width="15" height="12" rx="1.5"/><path d="M6 8.5h8M7.5 12h5"/></svg>`
};

const EYE_ON = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.3"/></svg>`;
const EYE_OFF = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3l14 14M8.5 8.7a2.2 2.2 0 0 0 2.8 2.8M4.6 6.2C3 7.6 2 10 2 10s3 5.5 8 5.5c1.5 0 2.9-.4 4-.9M15.6 13.6C17.2 12.2 18 10 18 10s-3-5.5-8-5.5c-.8 0-1.6.1-2.3.4"/></svg>`;
const LOCK_ON = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="9" width="12" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg>`;
const LOCK_OFF = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="9" width="12" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 0 1 5.6-1.4"/></svg>`;
const GEAR_SM = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="2.8"/><path d="M10 2.8v2.2M10 15v2.2M2.8 10H5M15 10h2.2M4.9 4.9l1.6 1.6M13.5 13.5l1.6 1.6M15.1 4.9l-1.6 1.6M6.5 13.5l-1.6 1.6"/></svg>`;
const CLOSE_SM = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4l8 8M12 4l-8 8"/></svg>`;

let config = null;
let state = null;
let platform = "darwin";

let controlWs = null;
let mediaWs = null;
let recorder = null;
let mediaRecorderStream = null;
let mediaSessionSeq = 0;
let isDraggingStage = false;

// Multi-Camera, Multi-Mic & Native Display/Window capture registries
const cameraRegistry = new Map();       // deviceId -> { stream, videoEl, preset }
const micRegistry = new Map();          // deviceKey -> { stream }
const nativeCaptureRegistry = new Map(); // sourceId -> { kind, targetId, name }
let screenStream = null;                // Browser getDisplayMedia fallback stream
let activeCamId = "";
let activeMicId = "";
let availableCams = [];
let availableMics = [];
let nativeDeviceHints = { cameras: [], mics: [], permissions: null };
let remoteUrls = [];
let overlayUrl = "";
let projectorUrl = "";

let studioMode = false;
let showGuides = false;
let previewSceneId = null;
let programSnapshot = null; // Frozen Production scene snapshot in Studio Mode (isolates Preview edits from Program!)
let selectedSourceId = null;

// PRISM Wireless Mobile Cam, Replay Buffer & Clean 2nd-Monitor Projector state
let mobileCamBase = "";
const mobilePeers = new Map(); // room -> { pc, videoEl, connected }
let replayStatus = { armed: false, durationSec: 30, bufferedSec: 0 };
let projectorChannel = null;
let lastProjectorPingAt = 0;

// Undo / Redo stacks for scene mutations
const undoStack = [];
const redoStack = [];
const MAX_HISTORY = 40;
let saveDebounceTimer = null;

const chState = {
  mic: { volume: 1, muted: false },
  screen: { volume: 1, muted: false },
  media: { volume: 1, muted: false },
  master: { volume: 1, muted: false }
};

let drawerOpen = false;
let drawerDirty = false;
let draftDestinations = [];
let renamingSceneId = null;

const LS = {
  get(k, fallback = "") {
    try { return localStorage.getItem(`b5s.${k}`) ?? fallback; } catch { return fallback; }
  },
  set(k, v) {
    try { localStorage.setItem(`b5s.${k}`, String(v ?? "")); } catch {}
  }
};

// Route uploaded media element audio directly into our Pro Audio Mixer "media" bus (and detach on cleanup!)
compositor.onMediaElementCreated = (el) => {
  mixer.attachMediaElement(el, chState.media);
};
compositor.onMediaElementRemoved = (el) => {
  mixer.detachMediaElement(el);
};

// Native macOS Display/Window/Camera frames + Native AVFoundation Audio + Hardware Hot-Plug listeners (like OBS Studio)
window.__b5NativeFrame = (captureId, dataUrl, w, h) => {
  if (captureId === "picker-cam-preview") {
    if (window.__b5PickerPreviewFrame) window.__b5PickerPreviewFrame(dataUrl, w, h);
    return;
  }
  compositor.setNativeFrame(captureId, dataUrl, w, h);
};

window.__b5NativeAudio = (captureId, b64, sampleRate, rmsDb, peak) => {
  if (captureId === "picker-mic-preview") {
    if (window.__b5PickerAudioLevel) window.__b5PickerAudioLevel(rmsDb, peak);
    return;
  }
  const inputKey = captureId.startsWith("mic:") ? captureId.slice(4) : captureId;
  mixer.pushNativeMicAudio(inputKey, b64, sampleRate, rmsDb, peak);
};

// Unlock WebKit/Safari suspended AudioContext on the very first user gesture so DSP & meters always run live
function unlockAudioOnGesture() {
  if (mixer.ctx && mixer.ctx.state === "suspended") {
    mixer.ctx.resume().catch(() => {});
  }
}
window.addEventListener("pointerdown", unlockAudioOnGesture, { passive: true });
window.addEventListener("keydown", unlockAudioOnGesture, { passive: true });

window.__b5DevicesChanged = () => {
  refreshDevices({ quiet: true }).then(() => toast("Hardware device change detected", "info", 1800));
};
window.__b5ScreensChanged = () => {
  toast("Display / HDMI change detected — right-click Program or Preview to project", "info", 3800);
};

if (navigator.mediaDevices?.addEventListener) {
  navigator.mediaDevices.addEventListener("devicechange", () => {
    refreshDevices({ quiet: true });
  });
}

// ==================== UTILITIES ====================
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtCountdown(secs) {
  const s = Math.max(0, Math.floor(secs || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function toast(message, type = "info", duration = 3000) {
  const stack = $("toastStack");
  const el = document.createElement("div");
  el.className = `toast-item ${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(-4px)";
    el.style.transition = "opacity 0.16s, transform 0.16s";
    setTimeout(() => el.remove(), 180);
  }, duration);
}

async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...opts,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
  } catch {
    throw new Error("Cannot reach B5 Stream engine. Check that the server is running.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

window.addEventListener("unhandledrejection", (e) => {
  toast(e.reason?.message || String(e.reason || "Unexpected error"), "error");
});

function getCanvasResolution() {
  const isPortrait = config?.orientation === "portrait";
  const r = config?.resolution || "720p";
  const baseW = r === "480p" ? 854 : r === "1080p" ? 1920 : 1280;
  const baseH = r === "480p" ? 480 : r === "1080p" ? 1080 : 720;
  return isPortrait ? { w: baseH, h: baseW } : { w: baseW, h: baseH };
}

// ==================== CUSTOMIZABLE HOTKEYS ====================
const DEFAULT_HOTKEYS = {
  transition: "Space",
  studioMode: "s",
  ftb: "f",
  muteMic: "m",
  dsp: "d",
  guides: "g",
  addSource: "a",
  addScene: "n",
  rescan: "r",
  record: "k",
  draw: "w"
};
const HOTKEY_LABELS = {
  transition: "Transition PVW → PGM (Studio Mode)",
  studioMode: "Toggle Studio Mode",
  ftb: "Fade to Black (FTB)",
  muteMic: "Mute / Unmute Mic",
  dsp: "Open Audio DSP & Filters",
  guides: "Toggle Safe Area Guides",
  addSource: "Add Source Dialog",
  addScene: "Add New Scene",
  rescan: "Rescan Hardware Devices",
  record: "Start / Stop Local Recording",
  draw: "Toggle PRISM Live Draw Mode"
};
let hotkeys = { ...DEFAULT_HOTKEYS };
try {
  const savedHk = JSON.parse(LS.get("hotkeys", "") || "null");
  if (savedHk && typeof savedHk === "object") hotkeys = { ...DEFAULT_HOTKEYS, ...savedHk };
} catch {}
let recordingHotkeyAction = null;

function formatHotkeyLabel(k) {
  if (!k) return "Unbound";
  if (k === " " || k === "Space") return "Space";
  return k.length === 1 ? k.toUpperCase() : k;
}

function renderHotkeysEditor() {
  const list = $("hotkeysEditorList");
  if (!list) return;
  list.innerHTML = Object.entries(HOTKEY_LABELS).map(([act, label]) => {
    const isRec = recordingHotkeyAction === act;
    return `
      <div class="hk-row">
        <span class="hk-label">${esc(label)}</span>
        <button class="hk-key-btn ${isRec ? "recording" : ""}" type="button" data-hk-bind="${esc(act)}">
          ${isRec ? "Press key…" : esc(formatHotkeyLabel(hotkeys[act]))}
        </button>
      </div>
    `;
  }).join("");

  list.querySelectorAll("[data-hk-bind]").forEach((btn) => {
    btn.onclick = () => {
      recordingHotkeyAction = btn.dataset.hkBind;
      renderHotkeysEditor();
    };
  });
}

function cloneScenes(scenes) {
  return JSON.parse(JSON.stringify(scenes || []));
}

function pushUndoSnapshot() {
  if (!config?.scenes) return;
  undoStack.push(cloneScenes(config.scenes));
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0;
}

async function performUndo() {
  if (!undoStack.length) return toast("Nothing to undo", "info", 1400);
  redoStack.push(cloneScenes(config.scenes));
  const prev = undoStack.pop();
  await saveScenes(prev, { recordHistory: false });
  toast("Undid scene change", "info", 1400);
}

async function performRedo() {
  if (!redoStack.length) return toast("Nothing to redo", "info", 1400);
  undoStack.push(cloneScenes(config.scenes));
  const next = redoStack.pop();
  await saveScenes(next, { recordHistory: false });
  toast("Redid scene change", "info", 1400);
}

// ==================== PRISM MOBILE CAM, DRAW ENGINE, REPLAY & PROJECTOR ====================
const drawEngine = new DrawEngine({
  onStateChange: (active) => {
    const btn = $("drawModeBtn");
    if (btn) {
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
  }
});
compositor.drawEngine = drawEngine;

function getMobileCamUrl(room) {
  const base = mobileCamBase || location.origin;
  return `${base}/mobile-cam?room=${encodeURIComponent(room)}`;
}

function isMobileCamConnected(room) {
  return Boolean(mobilePeers.get(room)?.connected);
}

function requestMobileCamOffer(room) {
  sendControl({ type: "webrtc", room, from: "studio", kind: "request-offer" });
}

function closeMobileCamPeer(room) {
  const entry = mobilePeers.get(room);
  if (!entry) return;
  try { entry.pc?.close(); } catch {}
  try { entry.videoEl?.remove(); } catch {}
  mixer.detachMicInput(`mobile:${room}`);
  compositor.setMobileCamVideo(room, null);
  mobilePeers.delete(room);
}

async function handleMobileCamSignal(msg) {
  if (!msg || !msg.room || msg.from !== "phone") return;
  const room = msg.room;
  if (msg.kind === "bye") {
    closeMobileCamPeer(room);
    renderSourcesPanel();
    return;
  }
  if (msg.kind === "offer" && msg.sdp) {
    closeMobileCamPeer(room);
    const pc = new RTCPeerConnection({ iceServers: [] });
    const entry = { pc, videoEl: null, connected: false, pendingIce: [] };
    mobilePeers.set(room, entry);

    pc.onicecandidate = (ev) => {
      if (mobilePeers.get(room) === entry && ev.candidate) {
        sendControl({ type: "webrtc", room, from: "studio", kind: "ice", candidate: ev.candidate });
      }
    };
    pc.ontrack = (ev) => {
      if (mobilePeers.get(room) !== entry) return;
      if (ev.track.kind === "video") {
        if (entry.videoEl) { try { entry.videoEl.remove(); } catch {} }
        const stream = ev.streams?.[0] || new MediaStream([ev.track]);
        const vid = document.createElement("video");
        vid.autoplay = true;
        vid.playsInline = true;
        vid.muted = true;
        vid.srcObject = stream;
        ($("offscreenMediaSink") || document.body).appendChild(vid);
        vid.play().catch(() => {});
        entry.videoEl = vid;
        compositor.setMobileCamVideo(room, vid);
      } else if (ev.track.kind === "audio") {
        mixer.attachMicInput(`mobile:${room}`, new MediaStream([ev.track]), chState.mic);
      }
    };
    pc.onconnectionstatechange = () => {
      if (mobilePeers.get(room) !== entry) return;
      const st = pc.connectionState;
      const live = st === "connected";
      const prev = entry.connected;
      entry.connected = live;
      if (live && !prev) toast("Phone wireless camera connected", "success", 2200);
      if (st === "failed" || st === "closed") {
        closeMobileCamPeer(room);
      }
      renderSourcesPanel();
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      if (mobilePeers.get(room) !== entry) return;
      const queued = entry.pendingIce.splice(0);
      for (const cand of queued) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      const answer = await pc.createAnswer();
      if (mobilePeers.get(room) !== entry) return;
      await pc.setLocalDescription(answer);
      sendControl({ type: "webrtc", room, from: "studio", kind: "answer", sdp: answer });
    } catch (e) {
      toast(`Mobile Cam handshake failed: ${e.message}`, "error");
    }
  } else if (msg.kind === "ice" && msg.candidate) {
    const entry = mobilePeers.get(room);
    if (!entry?.pc) return;
    if (entry.pc.remoteDescription) {
      entry.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
    } else {
      entry.pendingIce.push(msg.candidate);
    }
  }
}

function renderReplayUi() {
  const armBtn = $("replayArmBtn");
  const armLbl = $("replayArmLabel");
  const saveBtn = $("replaySaveBtn");
  const armed = Boolean(replayStatus?.armed);
  if (armBtn) {
    armBtn.classList.toggle("is-armed", armed);
  }
  const dur = replayStatus?.armed ? (replayStatus.durationSec || 30) : (config?.replayDurationSec || replayStatus?.durationSec || 30);
  const text = armed ? `Replay ON` : `Replay ${dur}s`;
  if (armLbl) armLbl.textContent = text;
  else if (armBtn) armBtn.textContent = text;
  if (saveBtn) {
    saveBtn.disabled = !armed;
  }
}

function ensureMediaRecorderRunning() {
  // Check both CONNECTING (0) and OPEN (1) mediaWs so concurrent HTTP + WS callbacks never spawn 2 MediaRecorders!
  if (mediaWs && (mediaWs.readyState === 0 || mediaWs.readyState === 1)) return;
  startMediaRecorder();
}

function maybeStopMediaRecorder() {
  if (state?.streaming || state?.recording || replayStatus?.armed) return;
  stopMediaRecorder();
}

let lastProjectorPingByFeed = { program: 0, preview: 0 };
let lastProjectorPushAt = 0;

function pushProjectorFrame(feed = "program") {
  const srcCanvas = feed === "preview" && studioMode && previewCanvas && previewCanvas.width > 0
    ? previewCanvas
    : programCanvas;
  if (!projectorChannel || !srcCanvas || srcCanvas.width <= 0) return;
  try {
    projectorChannel.postMessage({
      type: "frame",
      feed,
      w: srcCanvas.width,
      h: srcCanvas.height,
      dataUrl: srcCanvas.toDataURL("image/jpeg", 0.82)
    });
  } catch { /* ignore */ }
}

function initProjectorBridge() {
  if (typeof BroadcastChannel === "undefined") return;
  projectorChannel = new BroadcastChannel("b5-stream-projector");
  projectorChannel.onmessage = (ev) => {
    const msg = ev.data;
    if (msg?.type === "projector-hello" || msg?.type === "projector-ping") {
      const feed = msg.feed === "preview" ? "preview" : "program";
      lastProjectorPingByFeed[feed] = Date.now();
      lastProjectorPingAt = Date.now();
      pushProjectorFrame(feed);
    }
  };
  // Push frames directly from the compositor's unthrottled render loop so fullscreen projectors
  // keep animating smoothly even when macOS occludes the main Studio window behind them.
  compositor.onAfterRender = (now) => {
    if (now - lastProjectorPushAt < 33) return;
    const wallNow = Date.now();
    const needPgm = wallNow - lastProjectorPingByFeed.program < 6000;
    const needPvw = wallNow - lastProjectorPingByFeed.preview < 6000;
    if (!needPgm && !needPvw) return;
    lastProjectorPushAt = now;
    if (needPgm) pushProjectorFrame("program");
    if (needPvw) pushProjectorFrame("preview");
  };
}

async function openProjectorWindow(opts = {}) {
  const feed = opts?.feed === "preview" ? "preview" : "program";
  const mode = opts?.mode === "fullscreen" ? "fullscreen" : "windowed";
  const displayId = Number(opts?.displayId || 0);
  const feedLabel = feed === "preview" ? "Preview" : "Program";

  if (nativeBridge.isAvailable()) {
    lastProjectorPingByFeed[feed] = Date.now();
    const res = await nativeBridge.call("openProjector", { feed, mode, displayId });
    if (res?.ok) {
      const where = mode === "fullscreen"
        ? `fullscreen on ${res.screenName || "Display"} (press Esc to close)`
        : "in a window (press F for Fullscreen)";
      toast(`Projecting ${feedLabel} ${where}`, "success", 3400);
      return;
    }
  }
  window.open(`/projector?feed=${feed}&mode=${mode}`, `b5-stream-projector-${feed}`, "width=1280,height=720");
  toast(`Opened ${feedLabel} Projector (press F for Fullscreen)`, "info", 2800);
}

async function closeProjectorWindow(feed = "program") {
  if (nativeBridge.isAvailable()) {
    await nativeBridge.call("closeProjector", { feed });
    toast(`Closed ${feed === "preview" ? "Preview" : "Program"} Projector`, "info", 2000);
  }
}

// OBS / PRISM Live-style right-click monitor context menu (Fullscreen Display Projector + Source Transform)
let monitorCtxMenuEl = null;
function closeMonitorContextMenu() {
  if (monitorCtxMenuEl) {
    monitorCtxMenuEl.classList.remove("open");
    monitorCtxMenuEl.innerHTML = "";
  }
}

async function openMonitorContextMenu(e, { feed = "program", targetSrc = null } = {}) {
  e.preventDefault();
  closeMenus();
  stageEditor.hideContextMenu();

  if (!monitorCtxMenuEl) {
    monitorCtxMenuEl = document.createElement("div");
    monitorCtxMenuEl.className = "monitor-ctx-menu";
    monitorCtxMenuEl.setAttribute("role", "menu");
    document.body.appendChild(monitorCtxMenuEl);
    document.addEventListener("pointerdown", (ev) => {
      if (monitorCtxMenuEl && !monitorCtxMenuEl.contains(ev.target)) closeMonitorContextMenu();
    });
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") closeMonitorContextMenu();
    });
  }

  const feedLabel = feed === "preview" ? "Preview" : "Program";
  let screens = [];
  let activeProjectors = [];
  if (nativeBridge.isAvailable()) {
    const info = await nativeBridge.call("listScreens", {}, 2500);
    if (info?.screens) screens = info.screens;
    if (Array.isArray(info?.activeProjectors)) activeProjectors = info.activeProjectors;
  }

  const hasActiveFeedProj = activeProjectors.includes(feed);
  const screenButtonsHtml = screens.length
    ? screens.map((s, idx) => {
        const badge = s.isExternal ? `<span class="ctx-screen-badge">EXT / HDMI</span>` : "";
        const dims = `${s.width}×${s.height}`;
        return `
          <button class="menu-item" data-mctx="fs-proj" data-display-id="${esc(String(s.id || 0))}" role="menuitem">
            <span class="ctx-screen-left">${badge}<span>Display ${idx + 1}: ${esc(s.name)}</span></span>
            <span class="ctx-screen-meta">${esc(dims)}</span>
          </button>
        `;
      }).join("")
    : `
        <button class="menu-item" data-mctx="fs-proj" data-display-id="0" role="menuitem">
          <span>Fullscreen Projector (${feedLabel})</span>
        </button>
      `;

  const singleScreenHint = screens.length === 1
    ? `<div class="ctx-empty-hint">Plug in an HDMI display or projector to see external outputs here</div>`
    : "";

  const sourceSectionHtml = targetSrc
    ? `
      <div class="menu-sep"></div>
      <div class="ctx-section-title">Source · ${esc(targetSrc.name)}</div>
      <button class="menu-item" data-mctx="src-props" role="menuitem"><span>Properties…</span></button>
      <button class="menu-item" data-mctx="src-front" role="menuitem"><span>Bring to Front</span></button>
      <button class="menu-item" data-mctx="src-up" role="menuitem"><span>Move Up</span></button>
      <button class="menu-item" data-mctx="src-down" role="menuitem"><span>Move Down</span></button>
      <button class="menu-item" data-mctx="src-back" role="menuitem"><span>Send to Back</span></button>
      <div class="menu-sep"></div>
      <button class="menu-item" data-mctx="src-fit" role="menuitem"><span>Fit to Screen</span></button>
      <button class="menu-item" data-mctx="src-stretch" role="menuitem"><span>Stretch to Screen</span></button>
      <button class="menu-item" data-mctx="src-center" role="menuitem"><span>Center on Canvas</span></button>
      <button class="menu-item" data-mctx="src-fliph" role="menuitem"><span>Flip Horizontal</span></button>
      <button class="menu-item" data-mctx="src-flipv" role="menuitem"><span>Flip Vertical</span></button>
      <button class="menu-item" data-mctx="src-reset" role="menuitem"><span>Reset Transform &amp; Crop</span></button>
      <div class="menu-sep"></div>
      <button class="menu-item" data-mctx="src-lock" role="menuitem"><span>${targetSrc.locked ? "Unlock Source" : "Lock Source"}</span></button>
      <button class="menu-item" data-mctx="src-delete" role="menuitem"><span style="color:#f87171">Remove Source</span></button>
    `
    : `
      <div class="menu-sep"></div>
      <button class="menu-item" data-mctx="toggle-guides" role="menuitem"><span>${showGuides ? "Hide Safe Area Guides" : "Show Safe Area Guides"}</span><kbd>G</kbd></button>
      <button class="menu-item" data-mctx="toggle-studio" role="menuitem"><span>${studioMode ? "Exit Studio Mode" : "Enter Studio Mode"}</span><kbd>S</kbd></button>
    `;

  monitorCtxMenuEl.innerHTML = `
    <div class="ctx-section-title">Fullscreen Projector (${feedLabel})</div>
    ${screenButtonsHtml}
    ${singleScreenHint}
    <div class="menu-sep"></div>
    <button class="menu-item" data-mctx="win-proj" role="menuitem"><span>Windowed Projector (${feedLabel})</span></button>
    ${hasActiveFeedProj ? `<button class="menu-item" data-mctx="close-proj" role="menuitem"><span style="color:#f87171">Close ${feedLabel} Projector</span></button>` : ""}
    ${sourceSectionHtml}
  `;

  monitorCtxMenuEl.querySelectorAll("[data-mctx]").forEach((btn) => {
    btn.onclick = (ev) => {
      ev.stopPropagation();
      const act = btn.dataset.mctx;
      const dispId = Number(btn.dataset.displayId || 0);
      closeMonitorContextMenu();
      if (act === "fs-proj") openProjectorWindow({ feed, mode: "fullscreen", displayId: dispId });
      else if (act === "win-proj") openProjectorWindow({ feed, mode: "windowed" });
      else if (act === "close-proj") closeProjectorWindow(feed);
      else if (act === "toggle-guides") setGuides(!showGuides);
      else if (act === "toggle-studio") setStudioMode(!studioMode);
      else if (targetSrc && act.startsWith("src-")) {
        const sub = act.slice(4);
        if (sub === "props") sourceProps.open(getFocusedSceneId(), targetSrc.id, "source");
        else handleSourceTransformAction(sub, targetSrc.id);
      }
    };
  });

  monitorCtxMenuEl.classList.add("open");
  const rect = monitorCtxMenuEl.getBoundingClientRect();
  const mw = Math.max(248, rect.width || 260);
  const mh = Math.min(window.innerHeight - 20, rect.height || 360);
  monitorCtxMenuEl.style.left = `${Math.max(8, Math.min(window.innerWidth - mw - 8, e.clientX))}px`;
  monitorCtxMenuEl.style.top = `${Math.max(8, Math.min(window.innerHeight - mh - 8, e.clientY))}px`;
}

// ==================== INSPECTORS & STAGE EDITOR ====================
const sourceProps = createSourcePropsInspector({
  getScene: (id) => getSceneById(id),
  getScenes: () => config?.scenes || [],
  getAvailableCams: () => availableCams,
  getCanvasResolution,
  compositor,
  isScreenActive: (src) => Boolean((src && nativeCaptureRegistry.has(src.id)) || screenStream),
  onPatchSource: (sceneId, sourceId, patch, opts = {}) => patchSource(sceneId, sourceId, patch, opts),
  onSelectCameraForSource: (deviceId, preset) => ensureCameraDevice(deviceId, { preset }),
  onToggleScreen: (src) => toggleScreenForSource(src),
  onConnectNetcam: (sourceId, url) => connectNetcamSource(sourceId, url),
  getMobileCamUrl,
  isMobileCamConnected,
  onRequestMobileOffer: requestMobileCamOffer,
  onToast: toast
});

const hardwarePicker = createHardwareSourcePicker({
  getScenes: () => config?.scenes || [],
  getFocusedSceneId: () => getFocusedSceneId(),
  getAvailableCams: () => availableCams,
  getAvailableMics: () => availableMics,
  unlockAndRefreshDevices: (opts) => refreshDevices(opts),
  onConfirmCamera: async ({ name, deviceId, deviceLabel, preset, flipH }) => {
    const src = await createSourceDirectly("camera", {
      name,
      deviceId,
      deviceLabel,
      preset,
      transform: buildSmartCameraTransform(flipH)
    });
    if (src && deviceId) await ensureCameraDevice(deviceId, { preset, quiet: true });
  },
  onConfirmScreen: async ({ name, nativeTarget }) => {
    if (nativeTarget && nativeBridge.isAvailable()) {
      const src = await createSourceDirectly("screen", {
        name,
        captureKind: nativeTarget.kind,
        targetId: nativeTarget.id,
        captureName: nativeTarget.name
      });
      if (src) await startNativeScreenForSource(src.id, nativeTarget);
    } else {
      const src = await createSourceDirectly("screen", { name });
      if (src && !screenStream) await toggleScreenShare();
    }
  },
  onConfirmAudio: async ({ name, deviceId, deviceLabel }) => {
    const src = await createSourceDirectly("audio", { name, deviceId, deviceLabel });
    if (src) await ensureMicInput(deviceId || "default", { quiet: false });
  },
  onReuseExisting: async (refSrc) => {
    const cloned = JSON.parse(JSON.stringify(refSrc));
    delete cloned.id;
    const src = await createSourceDirectly(refSrc.type, cloned);
    if (!src) return;
    if (src.type === "camera" && src.deviceId) await ensureCameraDevice(src.deviceId, { preset: src.preset, quiet: true });
    if (src.type === "audio") await ensureMicInput(src.deviceId || "default", { quiet: true });
    if (src.type === "screen" && src.captureKind && src.targetId && nativeBridge.isAvailable()) {
      await startNativeScreenForSource(src.id, { kind: src.captureKind, id: src.targetId, name: src.captureName || src.name });
    }
  },
  onToast: toast
});

const dspInspector = createAudioDspInspector({
  mixer,
  onDspChanged: () => {
    updateDspBadges();
    renderSettingsChurchAudio();
  }
});

const stageEditor = new StageEditor({
  getScene: () => getSceneById(getFocusedSceneId()),
  getCanvasResolution,
  getSelectedSourceId: () => selectedSourceId,
  onSelectSource: (id) => {
    selectedSourceId = id;
    renderSourcesPanel();
    stageEditor.syncOverlay();
  },
  onDragStart: () => {
    isDraggingStage = true;
    pushUndoSnapshot();
  },
  onLiveTransform: (srcId, tr) => {
    const sc = getSceneById(getFocusedSceneId());
    if (!sc) return;
    sc.sources = getSceneSources(sc).map((s) => (s.id === srcId ? { ...s, transform: tr } : s));
    compositor.update(config, state);
    syncBrowserOverlays();
    updateStudioDraftBadge();
  },
  onCommitTransform: (srcId, tr) => {
    isDraggingStage = false;
    const sc = getSceneById(getFocusedSceneId());
    if (!sc) return;
    // Pre-drag snapshot was pushed in onDragStart, so persist immediately without overwriting Undo stack
    patchSource(sc.id, srcId, { transform: tr }, { commitHistory: false, immediate: true });
    updateStudioDraftBadge();
  },
  onOpenProps: (srcId) => {
    const sc = getSceneById(getFocusedSceneId());
    if (sc && srcId) sourceProps.open(sc.id, srcId, "source");
  },
  onContextAction: (action, srcId) => handleSourceTransformAction(action, srcId),
  onMonitorContextMenu: (e, info) => openMonitorContextMenu(e, info),
  onDropFiles: (files) => handleDroppedFiles(files)
});

const helpGuide = createHelpGuide({
  getConfig: () => config,
  getState: () => state,
  getReadiness: () => {
    const armed = getArmedDestinations();
    return {
      hasCamera: cameraRegistry.size > 0,
      camCount: cameraRegistry.size,
      hasMic: micRegistry.size > 0,
      micCount: micRegistry.size,
      hasAudioDsp: mixer.hasActiveDsp("mic"),
      hasStreamKey: armed.length > 0,
      armedNames: armed.map((d) => d.name)
    };
  },
  mixer,
  onOpenSettings: (tab) => openSettingsDrawer(tab),
  onOpenDsp: (ch) => dspInspector.open(ch || "mic"),
  onApplyAudioPreset: (ch, presetKey) => {
    const preset = DSP_PRESETS[presetKey];
    if (!preset) return;
    const { label, ...vals } = preset;
    mixer.ensureContext();
    const next = mixer.setDsp(ch, vals);
    try { localStorage.setItem(`b5s.dsp.${ch}`, JSON.stringify(next)); } catch {}
    updateDspBadges();
    toast(`Audio preset applied: ${label}`, "success", 2400);
  },
  onApplyStreamProfile: async (profileKey, { enableSafety = false } = {}) => {
    const prof = STREAM_QUALITY_PROFILES[profileKey];
    if (!prof) return;
    const patch = {
      resolution: prof.res,
      fps: prof.fps,
      bitrateKbps: prof.bitrate,
      audioBitrateKbps: prof.audio,
      keyframeSec: prof.keyframe
    };
    if (enableSafety) {
      patch.recordLocal = true;
      patch.autoReconnect = true;
      patch.keepAwakeEnabled = true;
      patch.masterLimiter = true;
    }
    const res = await api("/api/config", { method: "POST", body: patch });
    config = res.config;
    compositor.update(config, state);
    renderConfig();
    renderState();
    if (!enableSafety) toast(`Applied ${prof.label} (${prof.bitrate}k video · ${prof.audio}k AAC)`, "success", 2800);
  },
  onRunConnectionTest: () => { $("testRtmpConnBtn")?.click(); },
  onOpenAddCamera: () => hardwarePicker.open("camera"),
  onRescanHardware: () => refreshDevices({ quiet: false }),
  onToggleStudioMode: () => setStudioMode(!studioMode),
  onOpenProjector: () => openProjectorWindow(),
  onOpenShortcuts: () => { $("shortcutsBackdrop").hidden = false; },
  onToast: (m, t, d) => toast(m, t, d)
});

function isAnyModalOpen() {
  return !$("sceneModalBackdrop").hidden ||
    !$("addSourceBackdrop").hidden ||
    sourceProps.isOpen() ||
    hardwarePicker.isOpen() ||
    dspInspector.isOpen() ||
    helpGuide.isOpen() ||
    !$("confirmBackdrop").hidden ||
    !$("shortcutsBackdrop").hidden ||
    drawerOpen;
}

function confirmDialog({ title, body = "", items = null, confirmText = "Confirm", cancelText = "Cancel", danger = false }) {
  return new Promise((resolve) => {
    const backdrop = $("confirmBackdrop");
    $("confirmTitle").textContent = title;
    const desc = $("confirmBody");
    if (body) { desc.textContent = body; desc.hidden = false; }
    else desc.hidden = true;

    const list = $("confirmChecklist");
    if (items && items.length) {
      list.innerHTML = items.map((it) => `<li><span class="pf-dot ${it.level}"></span><span>${esc(it.text)}</span></li>`).join("");
      list.hidden = false;
    } else {
      list.hidden = true;
    }

    const okBtn = $("confirmOkBtn");
    const cancelBtn = $("confirmCancelBtn");
    okBtn.textContent = confirmText;
    okBtn.className = `hw-btn sm ${danger ? "danger" : "primary"}`;
    cancelBtn.textContent = cancelText;

    const cleanup = (val) => {
      backdrop.hidden = true;
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      backdrop.onclick = null;
      window.removeEventListener("keydown", onKey);
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); cleanup(false); }
      else if (e.key === "Enter") { e.preventDefault(); cleanup(true); }
    };

    okBtn.onclick = () => cleanup(true);
    cancelBtn.onclick = () => cleanup(false);
    backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(false); };
    window.addEventListener("keydown", onKey);
    backdrop.hidden = false;
    okBtn.focus();
  });
}

// ==================== ACTIVE SCENE HELPERS ====================
function getFocusedSceneId() {
  return studioMode && previewSceneId ? previewSceneId : state?.activeScene;
}

function getSceneById(id) {
  return (config?.scenes || []).find((s) => s.id === id) || (config?.scenes || [])[0] || null;
}

function ensureValidScenes() {
  const list = config?.scenes || [];
  if (!list.length) return;
  if (!list.some((s) => s.id === state?.activeScene)) {
    state.activeScene = list[0].id;
  }
  if (!previewSceneId || !list.some((s) => s.id === previewSceneId)) {
    const alt = list.find((s) => s.id !== state?.activeScene) || list[0];
    previewSceneId = alt.id;
  }
  const focused = getSceneById(getFocusedSceneId());
  if (selectedSourceId && !getSceneSources(focused).some((s) => s.id === selectedSourceId)) {
    selectedSourceId = null;
  }
  syncPreviewTarget();
}

async function saveScenes(nextScenes, { recordHistory = true, immediate = true } = {}) {
  if (recordHistory) pushUndoSnapshot();
  config.scenes = nextScenes;
  compositor.update(config, state);
  renderConfig();
  renderState();
  syncBrowserOverlays();
  stageEditor.syncOverlay();

  if (immediate) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
    await api("/api/config", { method: "POST", body: { scenes: nextScenes } });
  } else {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(() => {
      saveDebounceTimer = null;
      api("/api/config", { method: "POST", body: { scenes: config.scenes } }).catch(() => {});
    }, 240);
  }
}

async function patchSource(sceneId, sourceId, patch, { commitHistory = false, immediate = commitHistory } = {}) {
  if (commitHistory) pushUndoSnapshot();
  const nextScenes = (config.scenes || []).map((s) => {
    if (s.id !== sceneId) return s;
    const sources = getSceneSources(s).map((src) =>
      src.id === sourceId ? { ...src, ...patch } : src
    );
    return { ...s, sources };
  });
  await saveScenes(nextScenes, { recordHistory: false, immediate });
}

// ==================== BROWSER SOURCE LIVE OVERLAY SYNC ====================
function parseSafeBrowserUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim(), location.origin);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u;
  } catch {
    return null;
  }
}

function syncBrowserLayerFor(layerEl, scene) {
  if (!layerEl) return;
  const sources = getSceneSources(scene);
  const browsers = sources.filter((s) => s.type === "browser" && s.visible !== false && s.url && !s.html?.trim());
  const validBrowsers = [];
  for (const b of browsers) {
    const parsed = parseSafeBrowserUrl(b.url);
    if (parsed) validBrowsers.push({ src: b, parsed });
  }
  const wanted = new Map(validBrowsers.map((b) => [b.src.id, b]));

  Array.from(layerEl.children).forEach((child) => {
    if (!wanted.has(child.dataset.srcId)) child.remove();
  });

  for (let i = validBrowsers.length - 1; i >= 0; i--) {
    const { src, parsed } = validBrowsers[i];
    const safeUrl = parsed.href;
    const isSameOrigin = parsed.origin === location.origin;
    const sandboxAttr = isSameOrigin ? "allow-scripts allow-same-origin" : "allow-scripts";
    const tr = normalizeTransform(src, sources);
    let iframe = layerEl.querySelector(`iframe[data-src-id="${CSS.escape(src.id)}"]`);
    if (!iframe) {
      iframe = document.createElement("iframe");
      iframe.className = "browser-overlay-frame";
      iframe.dataset.srcId = src.id;
      iframe.setAttribute("sandbox", sandboxAttr);
      iframe.src = safeUrl;
      layerEl.appendChild(iframe);
    } else {
      if (iframe.getAttribute("sandbox") !== sandboxAttr) iframe.setAttribute("sandbox", sandboxAttr);
      if (iframe.dataset.url !== safeUrl) iframe.src = safeUrl;
    }
    iframe.dataset.url = safeUrl;
    iframe.style.left = `${tr.x * 100}%`;
    iframe.style.top = `${tr.y * 100}%`;
    iframe.style.width = `${tr.w * 100}%`;
    iframe.style.height = `${tr.h * 100}%`;
    iframe.style.opacity = String(tr.opacity);
    iframe.style.transform = tr.rotation ? `rotate(${tr.rotation}deg)` : "";
    iframe.style.borderRadius = tr.radius ? `${tr.radius}px` : "";
  }
}

function syncBrowserOverlays() {
  if (!config || !state) return;
  const pgmScene = studioMode && programSnapshot ? programSnapshot : getSceneById(state.activeScene);
  syncBrowserLayerFor($("pgmBrowserLayer"), pgmScene);
  if (studioMode && previewSceneId) {
    syncBrowserLayerFor($("pvwBrowserLayer"), getSceneById(previewSceneId));
  } else {
    $("pvwBrowserLayer").innerHTML = "";
  }
}

// ==================== WEBSOCKET & STATE SYNC ====================
function sendControl(msg) {
  if (controlWs && controlWs.readyState === 1) controlWs.send(JSON.stringify(msg));
}

function patchState(patch) {
  state = { ...state, ...patch };
  compositor.update(config, state);
  renderState();
  syncBrowserOverlays();
  sendControl({ type: "patch-state", patch });
}

function setEngineConnected(ok) {
  $("engineDot").innerHTML = `<span class="signal-dot ${ok ? "on" : "err"}"></span>${ok ? "Ready" : "Offline"}`;
}

let loadedWebHash = null;
let lastNotifiedUpdateSig = "";
let pendingUpdateState = { available: false, serverChanged: false, nativeChanged: false, version: "" };

function syncUpdatePill() {
  const btn = $("updatePillBtn");
  const lbl = $("updatePillLabel");
  if (!btn) return;
  btn.classList.toggle("has-update", Boolean(pendingUpdateState.available));
  if (lbl) {
    lbl.textContent = pendingUpdateState.available
      ? (pendingUpdateState.nativeChanged
        ? "Relaunch App"
        : (pendingUpdateState.serverChanged ? "Restart & Update" : "Update Ready"))
      : "Updates";
  }
  btn.title = pendingUpdateState.available
    ? (pendingUpdateState.nativeChanged
      ? "New B5 Stream.app native build ready — click to relaunch automatically"
      : (pendingUpdateState.serverChanged
        ? "Server & UI update ready — click to restart engine and reload without closing the app"
        : "New UI update ready — click to reload without closing the app"))
    : "Check for Updates";
}

function isNativeAppNewer(snap) {
  const launchedAt = Number(window.__B5_APP_LAUNCH_AT__ || 0);
  const builtAt = Number(snap?.appBuiltAt || 0);
  return Boolean(launchedAt && builtAt && builtAt > launchedAt + 2000);
}

function handleUpdateSnapshot(snap, { silent = false } = {}) {
  if (!snap || !snap.webHash) return;
  const nativeChanged = isNativeAppNewer(snap);
  if (loadedWebHash === null) {
    loadedWebHash = snap.webHash;
    if (snap.serverChanged || nativeChanged) {
      pendingUpdateState = {
        available: true,
        serverChanged: Boolean(snap.serverChanged),
        nativeChanged,
        version: snap.version || ""
      };
      syncUpdatePill();
    }
    return;
  }
  const webChanged = snap.webHash !== loadedWebHash;
  const serverChanged = Boolean(snap.serverChanged);
  if (webChanged || serverChanged || nativeChanged) {
    pendingUpdateState = {
      available: true,
      serverChanged: pendingUpdateState.serverChanged || serverChanged,
      nativeChanged: pendingUpdateState.nativeChanged || nativeChanged,
      version: snap.version || ""
    };
    syncUpdatePill();
    const sig = `${snap.webHash}:${serverChanged}:${nativeChanged}`;
    if (!silent && sig !== lastNotifiedUpdateSig) {
      lastNotifiedUpdateSig = sig;
      toast(
        nativeChanged
          ? "New B5 Stream.app build ready — click Relaunch App in the top bar"
          : (serverChanged
            ? "Engine & UI update ready — click Restart & Update in the top bar"
            : "Studio update ready — click Update Ready in the top bar"),
        "info",
        6000
      );
    }
  }
}

async function checkForUpdates() {
  try {
    const [res, remoteRes] = await Promise.all([
      fetch("/api/updates", { cache: "no-store" }),
      fetch("/api/updates/remote", { cache: "no-store" }).catch(() => null)
    ]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const snap = await res.json();
    const remote = remoteRes && remoteRes.ok ? await remoteRes.json().catch(() => null) : null;
    const nativeChanged = isNativeAppNewer(snap);
    const hasLocalUpdate = (loadedWebHash !== null && snap.webHash !== loadedWebHash) || Boolean(snap.serverChanged) || nativeChanged;
    handleUpdateSnapshot(snap, { silent: true });
    if (hasLocalUpdate) {
      const msg = nativeChanged
        ? "A new B5 Stream.app native build is ready. Relaunch the app now?"
        : (snap.serverChanged
          ? "Server & UI updates are ready. Restart local engine and apply now?"
          : "New Studio UI updates are ready. Reload and apply now?");
      if (confirm(msg)) {
        applyStudioUpdate({ restartServer: Boolean(snap.serverChanged), relaunchApp: nativeChanged });
      }
      return;
    }
    if (remote?.ok && remote.updateAvailable) {
      const summary = remote.latestMessage ? `\n\nLatest change: "${remote.latestMessage}" (${remote.latestSha})` : "";
      const ok = confirm(`A new B5 Stream update is available on GitHub.${summary}\n\nDownload and install now? Your saved scenes, stream keys, and settings will be preserved.`);
      if (ok) {
        if (state?.streaming || state?.recording) {
          if (!confirm("You are currently live or recording. Updating will stop the session. Continue?")) return;
        }
        toast("Downloading & installing update from GitHub…", "info", 8000);
        const applyRes = await fetch("/api/updates/apply-remote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}"
        });
        const applyData = await applyRes.json().catch(() => ({}));
        if (!applyRes.ok || !applyData.ok) {
          throw new Error(applyData.error || `HTTP ${applyRes.status}`);
        }
        toast(applyData.message || "Update started…", "success", 6000);
        if (applyData.relaunchRecommended) {
          applyStudioUpdate({ restartServer: true, relaunchApp: true });
        }
      }
      return;
    }
    toast(`B5 Stream v${snap.version || "0.1.0"} is up to date`, "success", 3200);
  } catch (err) {
    toast(`Could not check for updates: ${err?.message || "engine offline"}`, "error", 4000);
  }
}

function applyStudioUpdate({ restartServer = false, relaunchApp = false } = {}) {
  if (state?.streaming || state?.recording) {
    const ok = confirm("You are currently live or recording. Applying the update will briefly interrupt the session. Continue?");
    if (!ok) return;
  }
  const nativeBridge = window.webkit?.messageHandlers?.b5Native;
  if (nativeBridge) {
    nativeBridge.postMessage({
      action: relaunchApp ? "relaunchApp" : (restartServer ? "restartEngineAndReload" : "reloadUI"),
      reqId: ""
    });
  } else {
    location.reload();
  }
}

function connectControl() {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  controlWs = new WebSocket(`${proto}//${location.host}/ws/control`);
  controlWs.onopen = () => setEngineConnected(true);
  controlWs.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === "init" || msg.type === "config") {
      if (msg.type === "init" && msg.update) handleUpdateSnapshot(msg.update);
      // Do not clobber active local gizmo drags or in-flight debounced slider edits with server echo
      if (msg.type === "config" && (isDraggingStage || saveDebounceTimer !== null)) return;
      if (msg.config) config = msg.config;
      if (msg.state) state = msg.state;
      if (msg.replay) {
        replayStatus = msg.replay;
        renderReplayUi();
        if (replayStatus.armed) ensureMediaRecorderRunning();
      }
      ensureValidScenes();
      compositor.update(config, state);
      renderConfig();
      renderState();
      syncBrowserOverlays();
      stageEditor.syncOverlay();
    } else if (msg.type === "state") {
      const prevScene = state?.activeScene;
      state = msg.state;
      if (studioMode && state?.activeScene && state.activeScene !== prevScene && programSnapshot?.id !== state.activeScene) {
        // Remote volunteer switched active scene — sync Production snapshot cleanly
        lockProgramToScene(getSceneById(state.activeScene));
      }
      compositor.update(config, state);
      renderState();
      syncBrowserOverlays();
    } else if (msg.type === "replay") {
      replayStatus = msg.replay || replayStatus;
      renderReplayUi();
      if (replayStatus.armed) ensureMediaRecorderRunning();
      else maybeStopMediaRecorder();
    } else if (msg.type === "webrtc") {
      handleMobileCamSignal(msg);
    } else if (msg.type === "stats") {
      const st = msg.stats;
      if (state) {
        state.stats = st;
        if (msg.health) state.health = msg.health;
      }
      renderStreamHealth(msg.health || state?.health);
      const parts = [
        st.bitrateKbps ? `${Number(st.bitrateKbps).toLocaleString()} kb/s` : (st.bitrate || ""),
        st.fps ? `${st.fps} fps` : ""
      ].filter(Boolean);
      const rtmpErrs = state?.rtmpErrors || [];
      if (parts.length) {
        if (rtmpErrs.length) {
          const last = rtmpErrs[rtmpErrs.length - 1];
          $("encoderLog").textContent = `⚠ ${last.destinationName} failed (${last.reason}) · ${parts.join(" · ")}`;
        } else {
          $("encoderLog").textContent = `Live · ${parts.join(" · ")}${st.speed ? ` · ${st.speed}` : ""}`;
        }
      }
    } else if (msg.type === "rtmp-error") {
      if (msg.state) state = msg.state;
      renderState();
      const err = msg.error || {};
      const destName = err.destinationName || "RTMP destination";
      const reason = err.reason || "connection failed";
      const detail = err.allFailed && state?.recording
        ? `${destName} disconnected (${reason}) — Local recording is still running.`
        : `RTMP stream failed (${destName}): ${reason}`;
      $("encoderLog").textContent = `⚠ ${detail}`;
      toast(detail, "error", 9000);
    } else if (msg.type === "log") {
      if (msg.line && !(state?.rtmpErrors?.length)) $("encoderLog").textContent = msg.line;
    } else if (msg.type === "stream-reconnecting") {
      if (msg.state) state = msg.state;
      renderState();
      const note = `Connection dropped — reconnecting (${msg.attempt}/${msg.maxAttempts}) in ${msg.retryInSec}s…`;
      $("encoderLog").textContent = `⚠ ${note}`;
      toast(note, "warn", 5000);
    } else if (msg.type === "stream-reconnected") {
      if (msg.state) state = msg.state;
      // Restart MediaRecorder fresh so FFmpeg receives a clean container header on reconnect
      stopMediaRecorder();
      startMediaRecorder();
      renderState();
      toast(`Broadcast reconnected (attempt ${msg.attempt})`, "success", 3500);
    } else if (msg.type === "stream-stopped") {
      state = msg.state;
      maybeStopMediaRecorder();
      renderState();
      if (msg.recordFile) toast(`Recording saved: ${msg.recordFile}`, "success", 5500);
      else if (msg.code && msg.code !== 0) toast(`Stream ended unexpectedly (code ${msg.code})`, "error");
    } else if (msg.type === "update-available") {
      handleUpdateSnapshot(msg);
    }
  };
  controlWs.onclose = () => {
    setEngineConnected(false);
    setTimeout(connectControl, 1500);
  };
}

setInterval(() => {
  if (state && (state.streaming || state.recording) && state.startedAt) {
    const sec = Math.floor((Date.now() - state.startedAt) / 1000);
    const h = String(Math.floor(sec / 3600)).padStart(2, "0");
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    $("timerText").textContent = `${h}:${m}:${s}`;
  } else {
    $("timerText").textContent = "00:00:00";
  }
}, 250);

// ==================== LED AUDIO METERS & DSP BADGES ====================
const meterEls = {};
const meterPrevState = {};
let cachedDspBadgeBtns = null;

function updateDspBadges() {
  if (!cachedDspBadgeBtns) {
    cachedDspBadgeBtns = Array.from(document.querySelectorAll("[data-dsp-ch]"));
  }
  for (const btn of cachedDspBadgeBtns) {
    const ch = btn.dataset.dspCh;
    const active = mixer.hasActiveDsp(ch);
    const tel = mixer.getChannelTelemetry(ch);
    const wantActive = active && !tel.ducking;
    const wantDuck = Boolean(tel.ducking);
    if (btn.classList.contains("active") !== wantActive) btn.classList.toggle("active", wantActive);
    if (btn.classList.contains("ducking") !== wantDuck) btn.classList.toggle("ducking", wantDuck);
  }
  const topBtn = $("topDspBtn");
  if (topBtn) {
    const micDsp = mixer.getDsp("mic");
    const presetObj = micDsp.activePreset ? DSP_PRESETS[micDsp.activePreset] : null;
    const SHORT_FX_LABELS = {
      ghPastorCrowd: "GH Pastor",
      ghPastorFire: "Shout & Whisper",
      ghEchoHall: "Echo Hall",
      ghOpenAir: "Open-Air",
      ghBudgetMic: "Budget Mic",
      ghSmallMixer: "PA Mixer",
      ghPraiseWorship: "Worship",
      ghPrayerSoft: "Prayer"
    };
    const lbl = topBtn.querySelector("span");
    topBtn.classList.toggle("dsp-on", mixer.hasActiveDsp("mic"));
    topBtn.classList.toggle("dsp-raw", Boolean(micDsp.bypassed));
    topBtn.title = presetObj ? `Audio FX: ${presetObj.label} (D)` : "Audio DSP & Filters (D)";
    if (lbl) {
      const shortName = micDsp.activePreset ? SHORT_FX_LABELS[micDsp.activePreset] : "";
      lbl.textContent = micDsp.bypassed
        ? "Audio FX · RAW"
        : (shortName ? `Audio FX · ${shortName}` : "Audio FX");
    }
  }
  document.querySelectorAll("[data-mon-ch]").forEach((btn) => {
    const ch = btn.dataset.monCh;
    if (ch === "master") {
      btn.classList.toggle("monitoring", Boolean(mixer.masterMonitor));
      btn.classList.remove("mon-only");
      btn.title = mixer.masterMonitor
        ? "Master Broadcast Monitor ON — hearing exact stream mix (click to turn off)"
        : "Listen to Exact Master Broadcast Mix (use headphones to tune audio)";
    } else {
      const dsp = mixer.getDsp(ch);
      const mode = dsp.monitorMode || (dsp.monitor ? "monitor-and-output" : "off");
      btn.classList.toggle("monitoring", mode === "monitor-and-output");
      btn.classList.toggle("mon-only", mode === "monitor-only");
      btn.title = mode === "monitor-only"
        ? `${ch.toUpperCase()}: Monitor Only (muted on stream — click to switch off)`
        : mode === "monitor-and-output"
          ? `${ch.toUpperCase()}: Monitoring in Headphones + Output (click to turn off)`
          : `Monitor ${ch.toUpperCase()} in Headphones (click to listen)`;
    }
  });
}

let lastLufsText = "";
let lastLufsZone = "";
function updateLufsMeterUi() {
  const el = $("lufsBadge");
  if (!el) return;
  const { shortTermLufs, integratedLufs, zone } = mixer.getLoudness();
  const display = shortTermLufs !== null ? `${shortTermLufs.toFixed(1)} LUFS` : "-- LUFS";
  if (display !== lastLufsText) {
    lastLufsText = display;
    el.textContent = display;
  }
  if (zone !== lastLufsZone) {
    lastLufsZone = zone;
    el.dataset.zone = zone;
  }
  const intStr = integratedLufs !== null ? `${integratedLufs.toFixed(1)} LUFS` : "--";
  const stStr = shortTermLufs !== null ? `${shortTermLufs.toFixed(1)} LUFS` : "--";
  const advice = zone === "optimal" ? "On target (-14 LUFS)"
    : zone === "hot" ? "Too loud — lower gain to avoid platform turn-down"
    : zone === "quiet" ? "Too quiet — boost gain or try Pastor / Sermon preset"
    : "Target: -14 LUFS (YouTube / Facebook / Twitch)";
  el.title = `Short-Term: ${stStr} · Integrated: ${intStr} · ${advice} (Click to reset)`;
}

const lufsBtn = $("lufsBadge");
if (lufsBtn) {
  lufsBtn.onclick = () => {
    mixer.resetLoudness();
    updateLufsMeterUi();
    toast("Integrated LUFS loudness reset", "info", 1400);
  };
}

function initLedMeters() {
  MIXER_CHANNELS.forEach((id) => {
    const container = $(`${id}Meter`);
    container.innerHTML = "";
    const rows = [];
    for (let c = 0; c < 2; c++) {
      const row = document.createElement("div");
      row.className = "hled-row";
      const segs = [];
      for (let i = 0; i < LED_COUNT; i++) {
        const seg = document.createElement("div");
        const zone = i >= 28 ? "r" : i >= 21 ? "y" : "g";
        seg.className = `hled-seg ${zone}`;
        row.appendChild(seg);
        segs.push(seg);
      }
      container.appendChild(row);
      rows.push(segs);
    }
    meterEls[id] = rows;
  });

  let meterTick = 0;
  setInterval(() => {
    if (document.hidden) return;
    meterTick += 1;
    MIXER_CHANNELS.forEach((id) => {
      const { level, peak } = mixer.getMeter(id);
      const rows = meterEls[id];
      const prev = meterPrevState[id] || (meterPrevState[id] = [
        { lit: -1, peak: -1 },
        { lit: -1, peak: -1 }
      ]);
      for (let c = 0; c < 2; c++) {
        const jitter = level > 0.02 ? (c === 1 ? 0.96 : 1) : 1;
        const litCount = Math.round(level * jitter * LED_COUNT);
        const peakIdx = peak > 0.02 ? Math.min(LED_COUNT - 1, Math.floor(peak * jitter * LED_COUNT)) : -1;
        if (prev[c].lit === litCount && prev[c].peak === peakIdx) continue;
        prev[c].lit = litCount;
        prev[c].peak = peakIdx;
        const segs = rows[c];
        for (let i = 0; i < LED_COUNT; i++) {
          const seg = segs[i];
          const isOn = i < litCount;
          const isPk = i === peakIdx && peakIdx >= litCount;
          if (seg.classList.contains("on") !== isOn) seg.classList.toggle("on", isOn);
          if (seg.classList.contains("peak") !== isPk) seg.classList.toggle("peak", isPk);
        }
      }
    });
    if (meterTick % 3 === 0) updateDspBadges();
    if (meterTick % 4 === 0) updateLufsMeterUi();
    dspInspector.refreshTelemetry();
    if (meterTick % 6 === 0) syncMonitorEmptyStates();
    if (drawerOpen) {
      const fill = $("settingsMicMeterFill");
      const dbEl = $("settingsMicMeterDb");
      if (fill && dbEl) {
        const m = mixer.getMeter("mic");
        const pct = Math.max(0, Math.min(100, Math.round((m.level || 0) * 100)));
        fill.style.width = `${pct}%`;
        fill.className = `dp-meter-fill ${pct > 85 ? "hot" : pct > 62 ? "warm" : ""}`;
        dbEl.textContent = (!Number.isFinite(m.db) || m.db <= -59.5) ? "-∞ dB" : `${m.db.toFixed(1)} dB`;
      }
    }
  }, 60);
}

function bindChannelControls(id) {
  const fader = $(`${id}Fader`);
  const readout = $(`${id}Db`);
  const muteBtn = $(`${id}MuteBtn`);

  const updateFaderUI = (val) => {
    mixer.ensureContext();
    chState[id].volume = Number(val);
    mixer.setVolume(id, chState[id].volume);
    readout.textContent = chState[id].muted ? "Muted" : gainToDbString(chState[id].volume);
  };

  fader.oninput = (e) => updateFaderUI(e.target.value);
  fader.ondblclick = () => {
    fader.value = "1";
    updateFaderUI(1);
    toast(`${id.toUpperCase()} reset to 0.0 dB`, "info", 1400);
  };

  muteBtn.onclick = () => {
    mixer.ensureContext();
    chState[id].muted = !chState[id].muted;
    mixer.setMuted(id, chState[id].muted);
    muteBtn.classList.toggle("muted", chState[id].muted);
    readout.textContent = chState[id].muted ? "Muted" : gainToDbString(chState[id].volume);
    if (id === "mic") updateMicStatusUi();
  };
}

function updateMicStatusUi() {
  const dot = $("micSignalDot");
  const lbl = $("micTrackLabel");
  if (!dot) return;
  const connected = micRegistry.size > 0;
  const firstEntry = micRegistry.values().next().value;
  if (connected && !chState.mic.muted) {
    dot.className = "signal-dot on";
    dot.title = `Live: ${firstEntry?.name || "Microphone connected"}`;
    if (lbl) lbl.title = `Connected: ${firstEntry?.name || "System Default Microphone"}`;
  } else if (connected && chState.mic.muted) {
    dot.className = "signal-dot warn";
    dot.title = "Microphone muted";
  } else {
    dot.className = "signal-dot";
    dot.title = "No microphone active — click Rescan or add an Audio Input";
  }
}

// ==================== MULTI-CAMERA, MULTI-MIC & NATIVE SCREEN CAPTURE ====================
function buildSmartCameraTransform(flipH = false) {
  const scene = getSceneById(getFocusedSceneId());
  const sources = getSceneSources(scene);
  const hasFullscreenVisual = sources.some((s) => isVisualSource(s) && s.visible !== false);
  return hasFullscreenVisual
    ? { ...DEFAULT_TRANSFORM, x: 0.71, y: 0.70, w: 0.2625, h: 0.2625, fit: "cover", radius: 8, flipH: Boolean(flipH) }
    : { ...DEFAULT_TRANSFORM, fit: "cover", flipH: Boolean(flipH) };
}

async function refreshDevices({ quiet = false, kind = null, skipPrompt = false } = {}) {
  try {
    if (nativeBridge.isAvailable()) {
      const info = await nativeBridge.listSources(false);
      if (info) {
        nativeDeviceHints = {
          cameras: info.cameras || [],
          mics: info.mics || [],
          permissions: info.permissions || null
        };
      }
      // In native macOS app, use AVFoundation cameras & microphones directly (exact uniqueID + hardware name!)
      if (nativeDeviceHints.cameras.length > 0) {
        availableCams = nativeDeviceHints.cameras.map((c) => ({
          deviceId: c.uniqueID,
          label: c.name,
          kind: "videoinput"
        }));
      }
      if (nativeDeviceHints.mics.length > 0) {
        availableMics = nativeDeviceHints.mics.map((m) => ({
          deviceId: m.uniqueID,
          label: m.name,
          kind: "audioinput",
          isDefault: Boolean(m.isDefault)
        }));
      }
    }

    if (navigator.mediaDevices?.enumerateDevices) {
      let devs = await navigator.mediaDevices.enumerateDevices();
      const needsCamLabel = !nativeBridge.isAvailable() && (!kind || kind === "camera") && devs.some((d) => d.kind === "videoinput" && !d.label);
      const needsMicLabel = !nativeBridge.isAvailable() && (!kind || kind === "audio") && devs.some((d) => d.kind === "audioinput" && !d.label);

      if (!skipPrompt && (!quiet || kind) && (needsCamLabel || needsMicLabel)) {
        try {
          const tmp = await navigator.mediaDevices.getUserMedia({
            video: needsCamLabel,
            audio: needsMicLabel
          });
          tmp.getTracks().forEach((t) => t.stop());
          devs = await navigator.mediaDevices.enumerateDevices();
        } catch { /* fallback cleanly */ }
      }

      if (!nativeBridge.isAvailable() || availableCams.length === 0) {
        availableCams = devs.filter((d) => d.kind === "videoinput");
      }
      if (!nativeBridge.isAvailable() || availableMics.length === 0) {
        availableMics = devs.filter((d) => d.kind === "audioinput");
      }
    }

    renderSourcesPanel();
    if (drawerOpen) refreshSettingsDeviceViews();
    if (!quiet) toast(`Found ${availableCams.length} camera(s), ${availableMics.length} audio input(s)`, "info", 2200);
    return { cams: availableCams, mics: availableMics };
  } catch {
    if (!quiet) toast("Allow camera & microphone permissions to list devices.", "warn");
    return { cams: [], mics: [] };
  }
}

async function waitForVideoFrames(vid, timeoutMs = 1800) {
  if (vid.readyState >= 2 && vid.videoWidth > 0) return true;
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      vid.removeEventListener("loadeddata", check);
      vid.removeEventListener("playing", check);
      resolve(ok);
    };
    const check = () => {
      if (vid.readyState >= 2 && vid.videoWidth > 0) done(true);
    };
    const timer = setTimeout(() => done(vid.readyState >= 2 && vid.videoWidth > 0), timeoutMs);
    vid.addEventListener("loadeddata", check);
    vid.addEventListener("playing", check);
  });
}

async function tryZeroCopyWebRtcCamera(key, p) {
  if (!navigator.mediaDevices?.getUserMedia) return null;

  // Map saved AVFoundation uniqueID -> WebKit deviceId using hardware label so FaceTime / USB cams match cleanly
  const targetLabel = (
    availableCams.find((c) => c.deviceId === key)?.label ||
    nativeDeviceHints.cameras.find((c) => c.uniqueID === key)?.name ||
    ""
  ).trim().toLowerCase();

  let matchedWebId = "";
  let webVideoDevs = [];
  if (navigator.mediaDevices.enumerateDevices) {
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      webVideoDevs = devs.filter((d) => d.kind === "videoinput");
      const exact = webVideoDevs.find((d) => d.deviceId && d.deviceId === key);
      const byLabel = !exact && targetLabel
        ? webVideoDevs.find((d) => d.label && d.label.trim().toLowerCase() === targetLabel)
        : null;
      matchedWebId = exact?.deviceId || byLabel?.deviceId || "";
    } catch { /* proceed */ }
  }

  const videoConstraint = {
    width: { ideal: p.width },
    height: { ideal: p.height },
    frameRate: { ideal: p.fps }
  };
  if (matchedWebId) {
    videoConstraint.deviceId = { exact: matchedWebId };
  } else if (key !== "__default__" && webVideoDevs.length > 1 && webVideoDevs.some((d) => d.label)) {
    // Labels are visible and requested camera isn't exposed to WebKit (e.g. AVFoundation-only virtual/muxed device)
    return null;
  }

  let stream = null;
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint, audio: false });
    } catch {
      if (matchedWebId) return null;
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }

    const track = stream.getVideoTracks()[0];
    const gotLabel = String(track?.label || "").trim().toLowerCase();
    if (targetLabel && gotLabel && gotLabel !== targetLabel && webVideoDevs.length > 1) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }

    const vid = document.createElement("video");
    vid.autoplay = true;
    vid.playsInline = true;
    vid.muted = true;
    vid.srcObject = stream;
    // Append to offscreen rendered sink (NEVER display:none so WebKit/Safari decodes live frames!)
    ($("offscreenMediaSink") || document.body).appendChild(vid);
    await vid.play();

    const hasFrames = await waitForVideoFrames(vid, 1800);
    if (!hasFrames) {
      stream.getTracks().forEach((t) => t.stop());
      vid.remove();
      return null;
    }

    const realId = track?.getSettings?.().deviceId || key;
    return { stream, vid, realId, label: track?.label || "" };
  } catch {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    return null;
  }
}

async function ensureCameraDevice(deviceId, { preset = "720p30", quiet = false } = {}) {
  const key = deviceId || "__default__";
  const p = CAMERA_PRESETS[preset] || CAMERA_PRESETS["720p30"];
  const uid = key === "__default__" ? (availableCams[0]?.deviceId || "") : key;
  const captureId = key === "__default__" ? "cam:default" : `cam:${key}`;

  const existing = cameraRegistry.get(key);
  if (existing && existing.preset === preset && (existing.videoEl || existing.native)) {
    activeCamId = uid || key;
    LS.set("cam", activeCamId);
    if (existing.videoEl) compositor.setCameraVideo(key, existing.videoEl);
    renderSourcesPanel();
    return;
  }

  // Tear down previous capture for this key when switching presets/paths
  if (existing?.stream) {
    existing.stream.getTracks().forEach((t) => t.stop());
    existing.videoEl?.remove();
    cameraRegistry.delete(key);
  }
  if (existing?.native && nativeBridge.isAvailable()) {
    await nativeBridge.stopCameraCapture(existing.captureId || captureId).catch(() => {});
    compositor.clearNativeFrame(existing.captureId || captureId);
    cameraRegistry.delete(key);
  }

  // 1. Prefer zero-copy GPU WebRTC getUserMedia FIRST (CVPixelBuffer -> IOSurface -> Canvas):
  //    eliminates 30fps JPEG encode -> Base64 -> XPC IPC -> JPEG decode overhead so head/neck motion
  //    stays locked at 30fps with minimal CPU & RAM on 4GB/dual-core Macs!
  const rtc = await tryZeroCopyWebRtcCamera(key, p);
  if (rtc) {
    if (nativeBridge.isAvailable()) {
      nativeBridge.stopCameraCapture(captureId).catch(() => {});
      compositor.clearNativeFrame(captureId);
    }
    const entry = { stream: rtc.stream, videoEl: rtc.vid, preset, native: false };
    cameraRegistry.set(key, entry);
    if (uid && uid !== key) cameraRegistry.set(uid, entry);
    if (rtc.realId && rtc.realId !== key) cameraRegistry.set(rtc.realId, entry);
    activeCamId = uid || rtc.realId || key;
    LS.set("cam", activeCamId);
    compositor.setCameraVideo(key, rtc.vid);
    if (uid && uid !== key) compositor.setCameraVideo(uid, rtc.vid);
    if (rtc.realId && rtc.realId !== key) compositor.setCameraVideo(rtc.realId, rtc.vid);
    renderSourcesPanel();
    if (!nativeBridge.isAvailable()) {
      await refreshDevices({ quiet: true, skipPrompt: true });
    }
    if (!quiet) toast(`Camera live (Zero-Copy GPU): ${rtc.label || `${p.width}×${p.height}`}`, "success", 1800);
    return;
  }

  // 2. Fallback on native macOS: AVFoundation capture for virtual/muxed devices WebKit doesn't expose
  if (nativeBridge.isAvailable()) {
    const res = await nativeBridge.startCameraCapture({
      captureId,
      deviceUID: uid,
      maxWidth: Math.min(960, p.width),
      fps: Math.min(30, p.fps)
    });
    if (res?.ok) {
      cameraRegistry.set(key, { native: true, captureId, preset });
      if (uid && uid !== key) cameraRegistry.set(uid, { native: true, captureId, preset });
      activeCamId = uid || key;
      LS.set("cam", activeCamId);
      renderSourcesPanel();
      if (!quiet) toast(`Camera live: ${res.info || "Connected"}`, "success", 1800);
      return;
    }
  }

  toast("Camera access denied or device busy. Check macOS Privacy → Camera.", "error", 5000);
}

async function ensureMicInput(deviceId, { quiet = false } = {}) {
  const key = deviceId || "default";
  if (micRegistry.has(key)) {
    activeMicId = key;
    LS.set("mic", key);
    updateMicStatusUi();
    renderSourcesPanel();
    return;
  }

  // Native macOS AVFoundation microphone capture (bypasses WKWebView getUserMedia silent-audio bug!)
  if (nativeBridge.isAvailable()) {
    const captureId = `mic:${key}`;
    const deviceUID = key === "default" ? "" : key;
    mixer.ensureContext();
    await mixer.attachNativeMicInput(key, chState.mic);
    const res = await nativeBridge.startAudioCapture({ captureId, deviceUID });
    if (res?.ok) {
      micRegistry.set(key, { native: true, captureId, name: res.info || "Microphone" });
      activeMicId = key;
      LS.set("mic", key);
      updateMicStatusUi();
      renderSourcesPanel();
      if (!quiet) toast(`Audio live: ${res.info || "Connected"}`, "success", 2000);
    } else {
      mixer.detachMicInput(key);
      updateMicStatusUi();
      if (!quiet) toast(res?.info || "Allow Microphone access for B5 Stream in macOS System Preferences.", "error", 5000);
    }
    return;
  }

  try {
    mixer.ensureContext();
    const audioConstraint = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false
    };
    if (key !== "default") audioConstraint.deviceId = { exact: key };
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint, video: false });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
    const trackLabel = stream.getAudioTracks()[0]?.label || "Microphone";
    micRegistry.set(key, { native: false, stream, name: trackLabel });
    mixer.attachMicInput(key, stream, chState.mic);
    activeMicId = key;
    LS.set("mic", key);
    updateMicStatusUi();
    await refreshDevices({ quiet: true, skipPrompt: true });
    if (!quiet) toast(`Audio connected: ${trackLabel}`, "success", 1800);
  } catch (e) {
    updateMicStatusUi();
    if (!quiet) toast(`Audio input error: ${e.message}`, "error");
  }
}

function detachMicInputKey(deviceKey) {
  const entry = micRegistry.get(deviceKey);
  if (!entry) return;
  if (entry.native && entry.captureId) {
    nativeBridge.stopAudioCapture(entry.captureId);
  } else if (entry.stream) {
    entry.stream.getTracks().forEach((t) => t.stop());
  }
  micRegistry.delete(deviceKey);
  mixer.detachMicInput(deviceKey);
  updateMicStatusUi();
}

// Reconcile active mics, native screens, netcams, and mobilecam peers against remaining scene sources
function reconcileActiveHardware() {
  const activeMicKeys = new Set();
  const activeScreenIds = new Set();
  const activeNetcamIds = new Set();
  const activeMobileIds = new Set();

  for (const sc of config?.scenes || []) {
    for (const src of getSceneSources(sc)) {
      if (src.type === "audio") activeMicKeys.add(src.deviceId || "default");
      else if (src.type === "screen") activeScreenIds.add(src.id);
      else if (src.type === "netcam") activeNetcamIds.add(src.id);
      else if (src.type === "mobilecam") activeMobileIds.add(src.id);
    }
  }

  // Keep OBS-style Global Audio Devices (Mic/Aux 1 & 2) alive across all scenes
  const g1 = config?.globalMic1 ?? "default";
  const g2 = config?.globalMic2 ?? "disabled";
  if (g1 && g1 !== "disabled") activeMicKeys.add(g1);
  if (g2 && g2 !== "disabled") activeMicKeys.add(g2);

  for (const key of Array.from(micRegistry.keys())) {
    if (!activeMicKeys.has(key)) detachMicInputKey(key);
  }
  for (const sid of Array.from(nativeCaptureRegistry.keys())) {
    if (!activeScreenIds.has(sid)) stopNativeScreenForSource(sid);
  }
  for (const nid of Array.from(compositor.netcamImages.keys())) {
    if (!activeNetcamIds.has(nid)) stopNetcamSource(nid);
  }
  for (const room of Array.from(mobilePeers.keys())) {
    if (!activeMobileIds.has(room)) closeMobileCamPeer(room);
  }
}

async function startNativeScreenForSource(sourceId, target) {
  if (!nativeBridge.isAvailable() || !sourceId || !target) return;
  const maxWidth = config?.resolution === "1080p" ? 1920 : 1280;
  await nativeBridge.startCapture({
    captureId: sourceId,
    kind: target.kind || "display",
    targetId: target.id,
    fps: 20,
    maxWidth
  });
  nativeCaptureRegistry.set(sourceId, target);
  renderSourcesPanel();
  toast(`Capturing: ${target.name}`, "success", 2000);
}

async function stopNativeScreenForSource(sourceId) {
  if (!sourceId) return;
  if (nativeCaptureRegistry.has(sourceId)) {
    await nativeBridge.stopCapture(sourceId);
    nativeCaptureRegistry.delete(sourceId);
    compositor.clearNativeFrame(sourceId);
    renderSourcesPanel();
  }
}

async function connectNetcamSource(sourceId, url, { quiet = false } = {}) {
  const clean = String(url || "").trim();
  if (!sourceId || !clean) return;
  try {
    await api("/api/netcam/start", { method: "POST", body: { id: sourceId, url: clean, fps: 25 } });
    compositor.attachNetcamStream(sourceId, `/api/netcam/stream?id=${encodeURIComponent(sourceId)}&t=${Date.now()}`);
    renderSourcesPanel();
    if (!quiet) toast("Connecting to network / PTZ camera…", "info", 2400);
  } catch (e) {
    toast(e.message || "Network camera error", "error");
  }
}

async function stopNetcamSource(sourceId) {
  if (!sourceId) return;
  compositor.detachNetcamStream(sourceId);
  await api("/api/netcam/stop", { method: "POST", body: { id: sourceId } }).catch(() => {});
}

async function toggleScreenForSource(src) {
  if (src && nativeCaptureRegistry.has(src.id)) {
    await stopNativeScreenForSource(src.id);
    return;
  }
  if (nativeBridge.isAvailable()) {
    if (src?.captureKind && src?.targetId) {
      await startNativeScreenForSource(src.id, { kind: src.captureKind, id: src.targetId, name: src.captureName || src.name });
      return;
    }
    hardwarePicker.open("screen");
    return;
  }
  await toggleScreenShare();
}

async function toggleScreenShare() {
  if (screenStream) {
    screenStream.getTracks().forEach((t) => t.stop());
    screenStream = null;
    compositor.screenVideo = null;
    mixer.detach("screen");
    renderSourcesPanel();
    return;
  }
  if (!navigator.mediaDevices?.getDisplayMedia) {
    toast("Use native Display / Window Capture in B5 Stream.app or Chrome/Safari.", "warn");
    return;
  }
  try {
    screenStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
    const v = $("screenVideo");
    v.srcObject = screenStream;
    await v.play();
    compositor.screenVideo = v;
    mixer.attachStream("screen", screenStream, chState.screen);
    renderSourcesPanel();
    screenStream.getVideoTracks()[0].onended = () => { if (screenStream) toggleScreenShare(); };
  } catch (e) {
    if (e.name !== "NotAllowedError" && e.name !== "AbortError") {
      toast(`Screen capture failed: ${e.message}`, "error");
    }
  }
}

// ==================== PER-SCENE SOURCE MANAGEMENT ====================
async function addSourceToFocusedScene(type, extraProps = {}) {
  // OBS-style Hardware Source Picker for Capture Devices (unless created programmatically via drop/reuse)
  const keys = Object.keys(extraProps);
  const onlyName = keys.length === 0 || (keys.length === 1 && keys[0] === "name");
  if (["camera", "screen", "audio"].includes(type) && onlyName) {
    hardwarePicker.open(type, extraProps.name || "");
    return;
  }
  return createSourceDirectly(type, extraProps);
}

async function createSourceDirectly(type, extraProps = {}) {
  const scene = getSceneById(getFocusedSceneId());
  if (!scene) return null;
  const sources = [...getSceneSources(scene)];
  const hasFullscreenVisual = sources.some((s) => isVisualSource(s) && s.visible !== false);

  const countOfType = sources.filter((s) => s.type === type).length;
  const suffix = countOfType > 0 ? ` ${countOfType + 1}` : "";

  const defaults = {
    camera: {
      name: `Camera${suffix}`,
      deviceId: activeCamId || "",
      preset: "720p30",
      transform: buildSmartCameraTransform(false)
    },
    screen: {
      name: `Screen Capture${suffix}`,
      transform: { ...DEFAULT_TRANSFORM, fit: "contain" }
    },
    netcam: {
      name: `PTZ / IP Camera${suffix}`,
      url: "",
      transform: { ...DEFAULT_TRANSFORM, fit: "cover" }
    },
    mobilecam: {
      name: `Phone Cam${suffix}`,
      transform: buildSmartCameraTransform(false)
    },
    audio: { name: `Audio Input${suffix}`, deviceId: "default" },
    image: {
      name: `Image${suffix}`,
      url: "",
      transform: { ...DEFAULT_TRANSFORM, x: 0.30, y: 0.25, w: 0.40, h: 0.40, fit: "contain" }
    },
    slideshow: {
      name: `Slideshow${suffix}`,
      slides: [],
      intervalSec: 5,
      slideTransition: "fade",
      paused: false,
      transform: { ...DEFAULT_TRANSFORM, fit: "contain" }
    },
    media: {
      name: `Media File${suffix}`,
      url: "",
      loop: true,
      restartOnShow: true,
      speed: 1,
      volume: 1,
      paused: false,
      transform: { ...DEFAULT_TRANSFORM, fit: "contain" }
    },
    playlist: {
      name: `Music Playlist${suffix}`,
      tracks: [],
      shuffle: false,
      showNowPlaying: true,
      volume: 0.85,
      paused: false,
      transform: { ...DEFAULT_TRANSFORM, x: 0.04, y: 0.04, w: 0.32, h: 0.09 }
    },
    text: {
      name: `Text${suffix}`,
      text: "B5 Stream Broadcast",
      fontSize: 42,
      fontWeight: "600",
      color: "#f4f4f5",
      align: "center",
      bgColor: "#060608",
      bgOpacity: 0.78,
      outlineWidth: 0,
      shadow: true,
      scrollSpeed: 0,
      transform: { ...DEFAULT_TRANSFORM, x: 0.10, y: 0.78, w: 0.80, h: 0.13 }
    },
    template: {
      name: `Animated Title${suffix}`,
      templateStyle: "pro-sanctuary",
      headline: "Pastor David Mensah",
      subline: "Sunday Worship Service",
      badge: "SPEAKER",
      accentColor: "#ef4444",
      animate: true,
      animIn: "choreographed",
      idleAnim: "sheen",
      animSpeed: 1,
      bgOpacity: 0.90,
      transform: { ...DEFAULT_TRANSFORM, x: 0.04, y: 0.74, w: 0.56, h: 0.19 }
    },
    clock: {
      name: `Studio Clock${suffix}`,
      clockStyle: "flip-clock",
      hour24: false,
      showSeconds: true,
      showDate: true,
      label: "",
      accentColor: "#3b82f6",
      color: "#fafafa",
      bgOpacity: 0.86,
      animIn: "pop",
      idleAnim: "sheen",
      transform: { ...DEFAULT_TRANSFORM, x: 0.70, y: 0.04, w: 0.26, h: 0.15 }
    },
    color: {
      name: `Backdrop${suffix}`,
      colorMode: "gradient",
      color1: "#18181b",
      color2: "#050507",
      gradientAngle: 135,
      transform: { ...DEFAULT_TRANSFORM }
    },
    browser: {
      name: `Browser Overlay${suffix}`,
      url: "",
      html: `<div style="display:flex;align-items:center;gap:10px;padding:12px 18px;background:rgba(6,6,8,0.88);border:1px solid #2d2d35;border-left:3px solid #ef4444;border-radius:6px;font-size:18px;font-weight:600;color:#f4f4f5;">LIVE OVERLAY WIDGET</div>`,
      transform: { ...DEFAULT_TRANSFORM, x: 0.04, y: 0.06, w: 0.34, h: 0.12 }
    },
    scene: {
      name: `Nested Scene${suffix}`,
      targetSceneId: (config.scenes || []).find((s) => s.id !== scene.id)?.id || "",
      transform: { ...DEFAULT_TRANSFORM, fit: "contain" }
    },
    countdown: {
      name: `Countdown${suffix}`,
      title: "Stream Starting Soon",
      subtitle: "Stand by — broadcast begins shortly",
      transform: hasFullscreenVisual
        ? { ...DEFAULT_TRANSFORM, x: 0.79, y: 0.04, w: 0.18, h: 0.10 }
        : { ...DEFAULT_TRANSFORM }
    },
    card: {
      name: `Title Card${suffix}`,
      title: "Be Right Back",
      subtitle: "Broadcast will resume momentarily",
      transform: { ...DEFAULT_TRANSFORM }
    }
  };

  const newSrc = {
    id: `src-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    type,
    visible: true,
    locked: false,
    ...(defaults[type] || { name: "Source", transform: { ...DEFAULT_TRANSFORM } }),
    ...extraProps
  };

  if (type === "color" && hasFullscreenVisual) {
    sources.push(newSrc);
  } else {
    sources.unshift(newSrc);
  }

  selectedSourceId = newSrc.id;
  const nextScenes = (config.scenes || []).map((s) =>
    s.id === scene.id ? { ...s, sources } : s
  );
  await saveScenes(nextScenes);

  if ((type === "image" || type === "media") && !extraProps.url) {
    const accept = type === "image" ? "image/*" : "video/*,audio/*";
    sourceProps.pickAndUpload(accept, false, async ([file]) => {
      const uploaded = await uploadAssetFile(file);
      await patchSource(scene.id, newSrc.id, { url: uploaded.url, fileName: uploaded.name, name: file.name.replace(/\.[^.]+$/, "") }, { commitHistory: true });
      toast(`Loaded ${uploaded.name}`, "success", 2000);
    });
  } else if (type === "slideshow" && !extraProps.slides?.length) {
    sourceProps.pickAndUpload("image/*", true, async (files) => {
      const urls = [];
      for (const f of files) urls.push((await uploadAssetFile(f)).url);
      await patchSource(scene.id, newSrc.id, { slides: urls }, { commitHistory: true });
      toast(`Added ${urls.length} slide(s)`, "success", 2000);
    });
  } else if (["text", "browser", "scene", "netcam", "mobilecam", "template", "clock", "playlist"].includes(type)) {
    sourceProps.open(scene.id, newSrc.id, "source");
  }
  return newSrc;
}

async function handleDroppedFiles(files) {
  for (const file of files) {
    try {
      const uploaded = await uploadAssetFile(file);
      const isImg = /^image\//i.test(file.type) || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
      const isMedia = /^(video|audio)\//i.test(file.type) || /\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a)$/i.test(file.name);
      const cleanName = file.name.replace(/\.[^.]+$/, "");
      if (isImg) {
        await addSourceToFocusedScene("image", { url: uploaded.url, fileName: uploaded.name, name: cleanName });
        toast(`Added image: ${cleanName}`, "success", 2200);
      } else if (isMedia) {
        await addSourceToFocusedScene("media", { url: uploaded.url, fileName: uploaded.name, name: cleanName });
        toast(`Added media: ${cleanName}`, "success", 2200);
      } else {
        toast(`Unsupported file type: ${file.name}`, "warn");
      }
    } catch (err) {
      toast(err.message || `Failed to import ${file.name}`, "error");
    }
  }
}

async function handleSourceTransformAction(action, sourceId) {
  const scene = getSceneById(getFocusedSceneId());
  if (!scene || !sourceId) return;
  const sources = [...getSceneSources(scene)];
  const idx = sources.findIndex((s) => s.id === sourceId);
  if (idx < 0) return;
  const src = sources[idx];
  const tr = normalizeTransform(src, sources);

  if (action === "delete") {
    if (src.type === "screen") stopNativeScreenForSource(src.id);
    if (src.type === "netcam") stopNetcamSource(src.id);
    if (src.type === "mobilecam") closeMobileCamPeer(src.id);
    sources.splice(idx, 1);
    if (selectedSourceId === sourceId) selectedSourceId = null;
    await saveScenes(config.scenes.map((s) => (s.id === scene.id ? { ...s, sources } : s)));
    reconcileActiveHardware();
    return;
  }

  if (action === "lock") {
    await patchSource(scene.id, sourceId, { locked: !src.locked }, { commitHistory: true });
    return;
  }

  if (["front", "up", "down", "back"].includes(action)) {
    const [item] = sources.splice(idx, 1);
    let nextIdx = idx;
    if (action === "front") nextIdx = 0;
    else if (action === "back") nextIdx = sources.length;
    else if (action === "up") nextIdx = Math.max(0, idx - 1);
    else if (action === "down") nextIdx = Math.min(sources.length, idx + 1);
    sources.splice(nextIdx, 0, item);
    await saveScenes(config.scenes.map((s) => (s.id === scene.id ? { ...s, sources } : s)));
    return;
  }

  let nextTr = { ...tr };
  if (action === "fit") nextTr = { ...tr, x: 0, y: 0, w: 1, h: 1, fit: "contain" };
  else if (action === "stretch") nextTr = { ...tr, x: 0, y: 0, w: 1, h: 1, fit: "stretch" };
  else if (action === "center") nextTr = { ...tr, x: (1 - tr.w) / 2, y: (1 - tr.h) / 2 };
  else if (action === "fliph") nextTr = { ...tr, flipH: !tr.flipH };
  else if (action === "flipv") nextTr = { ...tr, flipV: !tr.flipV };
  else if (action === "reset") nextTr = { ...DEFAULT_TRANSFORM, fit: src.type === "camera" ? "cover" : "contain" };

  await patchSource(scene.id, sourceId, { transform: nextTr }, { commitHistory: true });
}

async function toggleSourceVisibility(sceneId, sourceId) {
  const sc = getSceneById(sceneId);
  const src = getSceneSources(sc).find((x) => x.id === sourceId);
  if (!src) return;
  await patchSource(sceneId, sourceId, { visible: src.visible === false ? true : false }, { commitHistory: true });
}

// ==================== STUDIO MODE, EXACT MONITOR STAGE FIT, SPLITTER & TRANSITIONS ====================
function fitMonitorUnits() {
  const isPortrait = config?.orientation === "portrait" || document.body.classList.contains("vertical-mode");
  const ratio = isPortrait ? (9 / 16) : (16 / 9);
  const pairs = [
    { slot: $("pvwSlot"), unit: $("pvwUnit"), frame: $("pvwFrame") },
    { slot: $("pgmUnit")?.parentElement, unit: $("pgmUnit"), frame: $("pgmFrame") }
  ];

  for (const { slot, unit, frame } of pairs) {
    if (!slot || !unit || !frame || slot.hidden) continue;
    const slotW = slot.clientWidth;
    const slotH = slot.clientHeight;
    if (slotW < 40 || slotH < 40) continue;

    const barEl = unit.querySelector(".monitor-bar");
    const barH = barEl ? barEl.offsetHeight : 26;
    const availW = Math.max(40, slotW - 2);
    const availH = Math.max(40, slotH - barH - 2);

    let frameW = Math.floor(Math.min(availW, availH * ratio));
    let frameH = Math.floor(frameW / ratio);
    if (frameH > availH) {
      frameH = Math.floor(availH);
      frameW = Math.floor(frameH * ratio);
    }

    unit.style.width = `${frameW + 2}px`;
    unit.style.height = `${frameH + barH + 2}px`;
    frame.style.width = `${frameW}px`;
    frame.style.height = `${frameH}px`;
  }
}

let monitorFitObserver = null;
function initMonitorFitObserver() {
  const row = $("monitorsRow");
  if (!row) return;
  if (typeof ResizeObserver === "function") {
    monitorFitObserver = new ResizeObserver(() => {
      fitMonitorUnits();
      stageEditor.syncOverlay();
    });
    monitorFitObserver.observe(row);
  }
  requestAnimationFrame(fitMonitorUnits);
}

function calcAutoConsoleHeight() {
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  if (studioMode) {
    // Compute exact height of two edge-to-edge 16:9 monitors + 26px header bar + 36px switcher bar
    const slotW = Math.max(280, (vw - 22) / 2);
    const idealStageH = Math.round((slotW * 9) / 16) + 28 + 12 + 36;
    const remainder = vh - 48 - 5 - idealStageH;
    return Math.max(236, Math.min(vh - 280, remainder));
  }
  return 252;
}

function applyConsoleHeight(px) {
  const shell = $("studioShell");
  const target = px || calcAutoConsoleHeight();
  const maxH = Math.max(220, window.innerHeight - 240);
  const clamped = Math.max(196, Math.min(maxH, Math.round(target)));
  shell.style.setProperty("--console-h", `${clamped}px`);
  requestAnimationFrame(() => {
    fitMonitorUnits();
    stageEditor.syncOverlay();
  });
}

window.addEventListener("resize", () => {
  const saved = Number(LS.get(studioMode ? "consoleH.v3.studio" : "consoleH.v3.single", ""));
  if (!saved) applyConsoleHeight(null);
  else requestAnimationFrame(fitMonitorUnits);
});

function initConsoleSplitter() {
  const splitter = $("consoleSplitter");
  let dragging = false;

  splitter.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    dragging = true;
    splitter.setPointerCapture(e.pointerId);
    splitter.classList.add("dragging");
    document.body.style.cursor = "row-resize";
  });

  splitter.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    applyConsoleHeight(window.innerHeight - e.clientY);
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    splitter.classList.remove("dragging");
    document.body.style.cursor = "";
    const cur = $("studioShell").style.getPropertyValue("--console-h").trim();
    LS.set(studioMode ? "consoleH.v3.studio" : "consoleH.v3.single", parseInt(cur, 10) || "");
  };

  splitter.addEventListener("pointerup", endDrag);
  splitter.addEventListener("pointercancel", endDrag);
  splitter.addEventListener("dblclick", () => {
    LS.set(studioMode ? "consoleH.v3.studio" : "consoleH.v3.single", "");
    applyConsoleHeight(null);
  });
}

function cloneSceneObj(sc) {
  return sc ? JSON.parse(JSON.stringify(sc)) : null;
}

function lockProgramToScene(sc) {
  programSnapshot = cloneSceneObj(sc);
  compositor.setProgramSceneSnapshot(programSnapshot);
  updateStudioDraftBadge();
}

function hasPendingPreviewEdits() {
  if (!studioMode || !programSnapshot || !previewSceneId) return false;
  const pvwScene = getSceneById(previewSceneId);
  if (!pvwScene) return false;
  if (pvwScene.id !== programSnapshot.id) return true;
  return JSON.stringify(getSceneSources(pvwScene)) !== JSON.stringify(getSceneSources(programSnapshot));
}

function updateStudioDraftBadge() {
  const dirty = hasPendingPreviewEdits();
  const badge = $("pvwDraftBadge");
  if (badge) badge.hidden = !dirty;
  const autoBtn = $("autoBtn");
  if (autoBtn) autoBtn.classList.toggle("has-pending", dirty);
}

function syncPreviewTarget() {
  if (studioMode && previewSceneId) {
    compositor.setPreviewTarget(previewCanvas, previewSceneId);
  } else {
    compositor.setPreviewTarget(null, null);
  }
  updateStudioDraftBadge();
}

function setStudioMode(enabled) {
  studioMode = Boolean(enabled);
  LS.set("studioMode", studioMode ? "1" : "0");
  document.body.classList.toggle("studio-mode", studioMode);
  $("studioModeBtn").classList.toggle("active", studioMode);
  $("studioModeBtn").setAttribute("aria-pressed", String(studioMode));
  $("pvwSlot").hidden = !studioMode;
  $("transitionRack").hidden = !studioMode;
  $("singleTransGroup").hidden = studioMode;

  const savedH = Number(LS.get(studioMode ? "consoleH.v3.studio" : "consoleH.v3.single", ""));
  applyConsoleHeight(savedH || null);

  ensureValidScenes();
  if (studioMode) {
    // Freeze Program (Production) monitor to current live scene so ALL Preview edits stay private until Transition!
    if (config && state) {
      lockProgramToScene(getSceneById(state.activeScene));
    }
  } else {
    programSnapshot = null;
    compositor.setProgramSceneSnapshot(null);
  }
  syncPreviewTarget();
  const targetFrame = studioMode ? $("pvwFrame") : $("pgmFrame");
  stageEditor.attachTo(targetFrame);
  drawEngine.attachTo(targetFrame);
  syncBrowserOverlays();
  renderSceneListState();
  renderSourcesPanel();
  renderState();
}

function setGuides(enabled) {
  showGuides = Boolean(enabled);
  LS.set("guides", showGuides ? "1" : "0");
  $("monitorStage").classList.toggle("show-guides", showGuides);
  $("menuGuidesLabel").textContent = showGuides ? "Hide Safe Area Guides" : "Show Safe Area Guides";
  const qBtn = $("guidesQuickBtn");
  if (qBtn) qBtn.classList.toggle("active", showGuides);
  const sgCheck = $("settingsGuidesCheck");
  if (sgCheck) sgCheck.checked = showGuides;
}

function updateEmptyOverlay(prefix, scene) {
  const el = $(`${prefix}EmptyState`);
  if (!el || !scene) return;
  const info = compositor.hasActiveVisualFeed(scene);
  if (info.hasLiveSignal) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  $(`${prefix}EmptyTitle`).textContent = scene.name || "Scene";
  const subMap = {
    empty: "Add a camera, display, phone cam, or drop media here",
    camera: "Waiting for camera signal — select a device in Sources",
    screen: "Click Pick Display in Sources to start native screen capture",
    netcam: "Waiting for RTSP / PTZ stream — check URL in Properties",
    mobilecam: "Scan the QR code in Properties to stream your iPhone / Android wirelessly"
  };
  $(`${prefix}EmptySub`).textContent = subMap[info.reason] || "Configure this source in Properties to display video";
  const actions = el.querySelector(".mes-actions");
  if (actions) actions.hidden = info.hasAnySource;
}

function syncMonitorEmptyStates() {
  if (!config || !state) return;
  const pgmScene = studioMode && programSnapshot ? programSnapshot : getSceneById(state.activeScene);
  updateEmptyOverlay("pgm", pgmScene);
  if (studioMode && previewSceneId) {
    updateEmptyOverlay("pvw", getSceneById(previewSceneId));
  }
}

function onSceneSelect(sceneId) {
  if (!sceneId) return;
  selectedSourceId = null;
  if (studioMode) {
    previewSceneId = sceneId;
    syncPreviewTarget();
    syncBrowserOverlays();
    renderSceneListState();
    renderSourcesPanel();
    renderState();
    stageEditor.syncOverlay();
  } else {
    patchState({ activeScene: sceneId });
    renderSourcesPanel();
    stageEditor.syncOverlay();
  }
}

function executeTransition(forceStyle = null) {
  if (!studioMode || !previewSceneId) return;
  const incoming = previewSceneId;
  const outgoing = programSnapshot?.id || state.activeScene;
  const style = forceStyle || state.transition || "fade";
  const ms = Number($("transMsSelect").value || state.transitionMs || 350);

  const nextSnap = cloneSceneObj(getSceneById(incoming));
  if (!nextSnap) return;

  // Push Preview draft -> Production Program with chosen transition (even when editing the SAME scene like MAIN CAM!)
  programSnapshot = nextSnap;
  compositor.triggerProgramTransition({ nextSceneSnapshot: nextSnap, style, durationMs: ms });

  if (incoming !== outgoing) {
    previewSceneId = outgoing;
  }
  selectedSourceId = null;
  syncPreviewTarget();
  patchState({ activeScene: incoming, transition: style, transitionMs: ms });
  renderSourcesPanel();
  renderState();
  stageEditor.syncOverlay();
  updateStudioDraftBadge();
}

// ==================== STREAMING & RECORDING PIPELINE ====================
function pickRecorderMime() {
  return ["video/webm;codecs=h264,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
}

function startMediaRecorder() {
  stopMediaRecorder();
  const seq = ++mediaSessionSeq;
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${location.host}/ws/media`);
  ws.binaryType = "arraybuffer";
  mediaWs = ws;

  ws.onopen = () => {
    if (mediaWs !== ws || seq !== mediaSessionSeq) {
      try { ws.close(); } catch {}
      return;
    }
    const fps = (config && config.fps) || 30;
    mediaRecorderStream = programCanvas.captureStream(fps);
    const combined = new MediaStream([
      ...mediaRecorderStream.getVideoTracks(),
      ...mixer.outputStream.getAudioTracks()
    ]);
    const mimeType = pickRecorderMime();
    const opts = {
      videoBitsPerSecond: ((config && config.bitrateKbps) || 2500) * 1000,
      audioBitsPerSecond: ((config && config.audioBitrateKbps) || 128) * 1000
    };
    if (mimeType) opts.mimeType = mimeType;
    const rec = new MediaRecorder(combined, opts);
    recorder = rec;
    let sentInitChunk = false;
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0 && mediaWs === ws && ws.readyState === 1) {
        // Bound WebSocket send buffer so RAM never grows unbounded under temporary congestion
        if (sentInitChunk && ws.bufferedAmount > 2 * 1024 * 1024) return;
        sentInitChunk = true;
        ws.send(ev.data);
      }
    };
    rec.start(100);
  };

  ws.onclose = () => {
    if (mediaWs !== ws || seq !== mediaSessionSeq) return;
    mediaWs = null;
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); } catch {}
    }
    recorder = null;
    if (mediaRecorderStream) {
      mediaRecorderStream.getTracks().forEach((t) => t.stop());
      mediaRecorderStream = null;
    }
    if (state?.streaming || state?.recording || replayStatus?.armed) {
      setTimeout(() => {
        if ((state?.streaming || state?.recording || replayStatus?.armed) && !mediaWs) {
          startMediaRecorder();
        }
      }, 1500);
    }
  };
}

function stopMediaRecorder() {
  mediaSessionSeq += 1;
  if (recorder && recorder.state !== "inactive") {
    try { recorder.stop(); } catch {}
  }
  recorder = null;
  if (mediaRecorderStream) {
    mediaRecorderStream.getTracks().forEach((t) => t.stop());
    mediaRecorderStream = null;
  }
  if (mediaWs) {
    const oldWs = mediaWs;
    mediaWs = null;
    try { oldWs.close(); } catch {}
  }
}

function getArmedDestinations() {
  return (config?.destinations || []).filter((d) => d.enabled && d.url?.trim() && d.key?.trim());
}

function buildPreflight(mode) {
  const items = [];
  const enabled = (config?.destinations || []).filter((d) => d.enabled);
  if (mode !== "record") {
    if (!enabled.length) {
      items.push({ level: "error", text: "No stream channel is enabled. Add a YouTube, Facebook, Twitch, or RTMP stream key." });
    } else {
      enabled.forEach((d) => {
        if (!d.url?.trim() || !d.key?.trim()) {
          items.push({ level: "error", text: `${d.name}: missing RTMP Server URL or Stream Key.` });
        } else {
          items.push({ level: "ok", text: `Output armed → ${d.name}` });
        }
      });
    }
  }
  const hasCam = cameraRegistry.size > 0;
  const hasScreen = nativeCaptureRegistry.size > 0 || Boolean(screenStream);
  items.push(hasCam || hasScreen
    ? { level: "ok", text: `Video feed active (${[hasCam && `${cameraRegistry.size} Camera`, hasScreen && "Screen/Window"].filter(Boolean).join(" + ")})` }
    : { level: "warn", text: "No camera or screen capture active — broadcasting scene sources." });
  const hasMic = micRegistry.size > 0;
  items.push(hasMic
    ? { level: chState.mic.muted || chState.master.muted ? "warn" : "ok", text: chState.master.muted ? "Master audio bus is MUTED." : chState.mic.muted ? "Microphone is MUTED." : `${micRegistry.size} audio input(s) live (+ Master Limiter).` }
    : { level: "warn", text: "No microphone selected — stream audio will use Media/Screen only." });
  if (mode !== "record" && config?.recordLocal) {
    items.push({ level: "ok", text: "Simultaneous local .mp4 recording enabled." });
  }
  return items;
}

async function toggleLive(mode) {
  const isBusy = state && (state.streaming || state.recording || state.reconnecting);
  if (isBusy) {
    if (state.reconnecting && !state.streaming && !state.recording) {
      if (!replayStatus?.armed) stopMediaRecorder();
      await api("/api/stream/stop", { method: "POST" });
      toast("Auto-reconnect cancelled", "info");
      return;
    }
    const isStream = Boolean(state.streaming);
    const ok = config?.confirmLive === false
      ? true
      : await confirmDialog({
          title: isStream ? "End Live Broadcast?" : "Stop Local Recording?",
          body: isStream
            ? "All active RTMP outputs will disconnect immediately."
            : "Your .mp4 file will be finalized and saved to Recordings.",
          confirmText: isStream ? "End Broadcast" : "Stop Recording",
          danger: true
        });
    if (!ok) return;
    if (!replayStatus?.armed) stopMediaRecorder();
    await api("/api/stream/stop", { method: "POST" });
    toast(isStream ? "Broadcast ended" : "Recording stopped", "info");
    return;
  }

  const items = buildPreflight(mode);
  const hasBlocking = items.some((i) => i.level === "error");

  const ok = config?.confirmLive === false
    ? (!hasBlocking)
    : await confirmDialog({
        title: mode === "record"
          ? "Start Local Recording"
          : hasBlocking ? "Stream Key Required" : "Pre-Flight Check · Go Live",
        items,
        confirmText: hasBlocking ? "Open Channels & Keys" : mode === "record" ? "Start Recording" : "Go Live Now",
        danger: !hasBlocking && mode !== "record"
      });
  if (!ok) {
    if (hasBlocking && config?.confirmLive === false) openSettingsDrawer("channels");
    return;
  }

  if (hasBlocking) {
    openSettingsDrawer("channels");
    return;
  }

  try {
    mixer.ensureContext();
    await api("/api/stream/start", { method: "POST", body: { mode } });
    // Always restart MediaRecorder fresh so FFmpeg receives a clean WebM EBML header
    stopMediaRecorder();
    startMediaRecorder();
    toast(mode === "record" ? "Local recording started" : "Broadcast is LIVE", "success");
  } catch (e) {
    toast(e.message, "error");
  }
}

function fmtKbps(n) {
  if (!Number.isFinite(n) || n <= 0) return "—";
  return `${Math.round(n).toLocaleString()} kb/s`;
}

function renderStreamHealth(health) {
  const isLive = Boolean(state?.streaming);
  const isRec = Boolean(state?.recording);
  const active = isLive || isRec;
  const targetKbps = Number(health?.targetBitrateKbps || config?.bitrateKbps || 2500);
  const targetFps = Number(health?.targetFps || config?.fps || 30);
  const h = active && health
    ? health
    : {
        level: "idle",
        label: "Standby",
        bars: 0,
        bitrateKbps: null,
        targetBitrateKbps: targetKbps,
        fps: null,
        targetFps,
        speed: null,
        droppedFrames: 0,
        totalFrames: 0,
        dropPct: 0,
        droppedChunks: 0,
        congested: false,
        bitrateHistory: [],
        destinations: []
      };

  const barsEl = $("healthBars");
  if (barsEl) {
    barsEl.dataset.level = h.level;
    barsEl.dataset.bars = String(h.bars ?? 0);
  }

  // Topbar telemetry readout
  const sigEl = $("signalStats");
  if (sigEl) {
    if (!active) {
      sigEl.textContent = `${config?.resolution || "720p"} · ${targetFps}fps`;
    } else if (h.level === "poor" && h.label === "RTMP Failed") {
      sigEl.textContent = h.bitrateKbps ? `RTMP Failed · ${fmtKbps(h.bitrateKbps)}` : "RTMP Failed";
    } else {
      const parts = [
        h.bitrateKbps ? fmtKbps(h.bitrateKbps) : h.label,
        h.fps !== null ? `${Math.round(h.fps)} fps` : ""
      ].filter(Boolean);
      if (h.droppedFrames > 0 || h.dropPct >= 1) parts.push(`${h.dropPct.toFixed(1)}% drop`);
      sigEl.textContent = parts.join(" · ");
    }
  }

  // Output status card Health row
  const cardEl = $("healthCardValue");
  if (cardEl) {
    cardEl.dataset.level = h.level;
    if (!active) {
      cardEl.textContent = "Standby";
    } else {
      const summary = [
        h.label,
        h.bitrateKbps ? fmtKbps(h.bitrateKbps) : "",
        h.droppedFrames > 0 ? `${h.dropPct.toFixed(1)}% drop` : ""
      ].filter(Boolean).join(" · ");
      cardEl.textContent = summary;
    }
  }

  // Popover details
  const badgeEl = $("hpBadge");
  if (badgeEl) {
    badgeEl.dataset.level = h.level;
    badgeEl.textContent = h.label;
  }
  const brNow = $("hpBitrateNow");
  if (brNow) brNow.textContent = active ? fmtKbps(h.bitrateKbps) : "—";
  const brTarget = $("hpBitrateTarget");
  if (brTarget) brTarget.textContent = `Target ${fmtKbps(targetKbps)}`;

  const spark = $("hpSparkline");
  if (spark) {
    const hist = h.bitrateHistory || [];
    const padded = Array(Math.max(0, 24 - hist.length)).fill(0).concat(hist.slice(-24));
    const maxVal = Math.max(targetKbps * 1.25, ...padded, 1);
    spark.innerHTML = padded.map((v) => {
      if (!v) return `<span class="hp-spark-bar" style="height:2px"></span>`;
      const pct = Math.max(10, Math.min(100, Math.round((v / maxVal) * 100)));
      const ratio = v / targetKbps;
      const cls = ratio < 0.45 ? "poor" : ratio < 0.72 ? "fair" : "good";
      return `<span class="hp-spark-bar ${cls}" style="height:${pct}%"></span>`;
    }).join("");
  }

  const dropEl = $("hpDropped");
  if (dropEl) {
    const txt = `${h.droppedFrames} (${h.dropPct.toFixed(1)}%)${h.droppedChunks ? ` +${h.droppedChunks} net` : ""}`;
    dropEl.textContent = active ? txt : "0 (0.0%)";
    dropEl.className = "hp-v" + (active ? (h.dropPct >= 5 || h.droppedChunks >= 3 ? " bad" : h.dropPct >= 1 || h.droppedChunks > 0 ? " warn" : " ok") : "");
  }
  const fpsEl = $("hpFps");
  if (fpsEl) {
    fpsEl.textContent = active && h.fps !== null ? `${h.fps.toFixed(1)} / ${targetFps} fps` : "—";
    fpsEl.className = "hp-v" + (active && h.fps !== null ? (h.fps < targetFps * 0.78 ? " warn" : " ok") : "");
  }
  const speedEl = $("hpSpeed");
  if (speedEl) {
    speedEl.textContent = active && h.speed !== null ? `${h.speed.toFixed(2)}x` : "—";
    speedEl.className = "hp-v" + (active && h.speed !== null ? (h.speed < 0.75 ? " bad" : h.speed < 0.92 ? " warn" : " ok") : "");
  }
  const connEl = $("hpConn");
  if (connEl) {
    connEl.textContent = !active ? "Standby" : h.congested ? "Congested" : h.label;
    connEl.className = "hp-v" + (!active ? "" : h.level === "poor" ? " bad" : h.level === "fair" ? " warn" : h.level === "good" ? " ok" : "");
  }

  const destsEl = $("hpDestinations");
  if (destsEl) {
    if (!active || !h.destinations.length) {
      const armed = getArmedDestinations();
      const rows = armed.map((d) => `
        <div class="hp-dest-row">
          <span class="hp-dest-name"><span class="hp-dest-dot"></span>${esc(d.name)}</span>
          <span class="hp-dest-status">Ready</span>
        </div>
      `);
      if (config?.recordLocal) {
        rows.push(`
          <div class="hp-dest-row">
            <span class="hp-dest-name"><span class="hp-dest-dot"></span>Local Recording</span>
            <span class="hp-dest-status">Armed (${esc((config.recordFormat || "mp4").toUpperCase())})</span>
          </div>
        `);
      }
      destsEl.innerHTML = rows.length ? rows.join("") : `<div class="hp-dest-row"><span class="hp-dest-name">No outputs configured</span><span class="hp-dest-status">—</span></div>`;
    } else {
      destsEl.innerHTML = h.destinations.map((d) => {
        const label = d.status === "failed" ? (d.reason || "Failed") : d.status === "live" ? "Connected" : "Connecting…";
        return `
          <div class="hp-dest-row" title="${esc(d.name + ": " + label)}">
            <span class="hp-dest-name"><span class="hp-dest-dot ${esc(d.status)}"></span>${esc(d.name)}</span>
            <span class="hp-dest-status ${esc(d.status)}">${esc(label)}</span>
          </div>
        `;
      }).join("");
    }
  }
}

// ==================== RENDER UI ====================
function renderState() {
  if (!state || !config) return;
  const isLive = Boolean(state.streaming);
  const isRec = Boolean(state.recording);
  const isReconnecting = Boolean(state.reconnecting);
  const isFtb = Boolean(state.ftb);

  const rtmpErrs = state.rtmpErrors || [];
  const liveBadge = $("liveBadge");
  if (isReconnecting) {
    liveBadge.className = "tally-pill warn";
    liveBadge.innerHTML = `<span class="tally-dot"></span>Reconnecting ${state.reconnectAttempt || 1}/${state.reconnectMax || 5}`;
    liveBadge.title = "Network dropped — attempting automatic RTMP reconnect";
  } else if (!isLive && isRec && rtmpErrs.length) {
    liveBadge.className = "tally-pill warn";
    liveBadge.innerHTML = `<span class="tally-dot"></span>RTMP Failed`;
    liveBadge.title = rtmpErrs.map((e) => `${e.destinationName}: ${e.reason}`).join(" | ");
  } else if (isLive && rtmpErrs.length) {
    liveBadge.className = "tally-pill warn";
    liveBadge.innerHTML = `<span class="tally-dot"></span>Live · ${rtmpErrs.length} Failed`;
    liveBadge.title = rtmpErrs.map((e) => `${e.destinationName}: ${e.reason}`).join(" | ");
  } else {
    liveBadge.className = isLive ? "tally-pill live" : "tally-pill";
    liveBadge.innerHTML = `<span class="tally-dot"></span>${isLive ? "Live" : "Standby"}`;
    liveBadge.title = "";
  }
  $("recBadge").hidden = !isRec;

  if (!isLive && !isRec && !isReconnecting) {
    const spec = `${config.resolution || "720p"} · ${config.fps || 30}fps`;
    $("pgmSpecTag").textContent = spec;
    $("encoderLog").textContent = (config.encoder === "libx264" || platform !== "darwin") ? "x264 H.264" : "VideoToolbox H.264";
  }
  renderStreamHealth(state.health);

  $("pgmUnit").classList.toggle("is-live", isLive);
  const pgmScene = getSceneById(state.activeScene);
  $("hudPgmRole").textContent = isLive ? "Live" : "Program";
  $("hudPgm").textContent = pgmScene?.name || "";
  $("hudFtb").hidden = !isFtb;

  if (studioMode) {
    const pvwScene = getSceneById(previewSceneId);
    $("hudPvw").textContent = pvwScene?.name || "";
    if (!programSnapshot && pgmScene) lockProgramToScene(pgmScene);
    updateStudioDraftBadge();
  }
  syncMonitorEmptyStates();

  const hasCountdown = getSceneSources(pgmScene).some((s) => s.type === "countdown" && s.visible !== false);
  $("countdownHud").hidden = !hasCountdown;
  if (hasCountdown) {
    $("cdReadout").textContent = fmtCountdown(state.countdownRemaining);
    $("cdToggleBtn").textContent = state.countdownRunning ? "Pause" : "Start";
  }

  const trans = state.transition || "fade";
  $("singleTransSelect").value = trans;
  $("studioTransSelect").value = trans;
  if (state.transitionMs) $("transMsSelect").value = String(state.transitionMs);

  const liveBtn = $("goLiveBtn");
  liveBtn.classList.toggle("is-live", isLive || isReconnecting);
  $("goLiveLabel").textContent = isReconnecting ? "Cancel Reconnect" : isLive ? "End Stream" : "Go Live";
  liveBtn.disabled = !isLive && !isReconnecting && isRec;

  const recBtn = $("recordBtn");
  recBtn.classList.toggle("is-rec", isRec);
  $("recordLabel").textContent = isRec ? "Stop Rec" : "Record";
  recBtn.disabled = isLive || isReconnecting;

  $("ftbBtn").classList.toggle("is-active", isFtb);
  renderSceneListState();
}

function renderSceneListState() {
  if (!state) return;
  document.querySelectorAll(".scene-row").forEach((row) => {
    const id = row.dataset.id;
    const isPgm = id === state.activeScene;
    const isPvw = studioMode && id === previewSceneId && !isPgm;
    row.classList.toggle("is-pgm", isPgm);
    row.classList.toggle("is-pvw", isPvw);
    const tally = row.querySelector(".scene-row-tally");
    if (tally) tally.textContent = isPgm ? "PGM" : isPvw ? "PVW" : "";
  });
  const list = config?.scenes || [];
  $("sceneDelBtn").disabled = list.length <= 1;
}

function getTargetSourceId(sources) {
  if (selectedSourceId && sources.some((s) => s.id === selectedSourceId)) return selectedSourceId;
  return sources[0]?.id || null;
}

function renderSourcesFooter(sources) {
  const targetId = getTargetSourceId(sources);
  const idx = sources.findIndex((s) => s.id === targetId);
  const sel = idx >= 0 ? sources[idx] : null;
  $("srcUpBtn").disabled = !sel || idx <= 0;
  $("srcDownBtn").disabled = !sel || idx >= sources.length - 1;
  $("srcFitBtn").disabled = !sel || !isVisualSource(sel) || Boolean(sel.locked);
  $("srcPropsBtn").disabled = !sel;
  $("srcDelBtn").disabled = !sel;
  const lbl = $("srcFooterTarget");
  if (lbl) {
    lbl.textContent = sel
      ? (sources.length > 1 ? `${sel.name} · Layer ${idx + 1}/${sources.length}` : sel.name)
      : "";
  }
}

function renderSourcesPanel() {
  if (!config || !state) return;
  const scene = getSceneById(getFocusedSceneId());
  if (!scene) return;

  $("sourcesSceneTag").textContent = scene.name;
  const sources = getSceneSources(scene);
  const container = $("sourcesList");
  renderSourcesFooter(sources);

  if (!sources.length) {
    container.innerHTML = `
      <div class="sources-empty">
        <div class="sources-empty-title">No sources in ${esc(scene.name)} — add one or drop media onto the stage</div>
        <div class="sources-quick-row">
          <button class="hw-btn xs" data-quick-add="camera">+ Camera</button>
          <button class="hw-btn xs" data-quick-add="screen">+ Screen</button>
          <button class="hw-btn xs" data-quick-add="audio">+ Audio</button>
          <button class="hw-btn xs" data-quick-add="image">+ Image</button>
          <button class="hw-btn xs" data-quick-add="media">+ Video</button>
          <button class="hw-btn xs" data-quick-add="text">+ Text</button>
        </div>
      </div>
    `;
    container.querySelectorAll("[data-quick-add]").forEach((btn) => {
      btn.onclick = () => addSourceToFocusedScene(btn.dataset.quickAdd);
    });
    return;
  }

  container.innerHTML = sources.map((src) => {
    const visible = src.visible !== false;
    const locked = Boolean(src.locked);
    const selected = src.id === selectedSourceId;
    let signalCls = "on";
    let controlHtml = "";

    if (src.type === "camera") {
      const devId = src.deviceId || activeCamId || "";
      signalCls = (devId && cameraRegistry.has(devId)) || cameraRegistry.has("__default__") ? "on" : "";
      const camOpts = `<option value="">Select Camera…</option>` +
        availableCams.map((c, i) => {
          const val = c.deviceId || "__default__";
          const lbl = c.label || nativeDeviceHints.cameras[i]?.name || `Camera ${i + 1}`;
          const isSel = devId ? (val === devId) : (signalCls === "on" && i === 0);
          return `<option value="${esc(val)}" ${isSel ? "selected" : ""}>${esc(lbl)}</option>`;
        }).join("");
      controlHtml = `<select class="hw-select sm" data-cam-src="${esc(src.id)}">${camOpts}</select>`;
    } else if (src.type === "screen") {
      const isNativeActive = nativeCaptureRegistry.has(src.id);
      const isActive = isNativeActive || Boolean(screenStream);
      signalCls = isActive ? "on" : "";
      controlHtml = `
        <button class="hw-btn screen-inline-btn ${isActive ? "sharing" : ""}" data-screen-src="${esc(src.id)}">
          ${isActive ? "Stop" : (src.captureKind ? "Resume" : "Pick Display")}
        </button>
        ${src.captureName ? `<span class="src-pill-info">${esc(src.captureName)}</span>` : ""}
      `;
    } else if (src.type === "netcam") {
      const nc = compositor.netcamImages.get(src.id);
      signalCls = nc?.ready ? "on" : "";
      controlHtml = `
        <button class="hw-btn xs" data-netcam-conn="${esc(src.id)}">${nc?.ready ? "Reconnect" : "Connect"}</button>
        <span class="src-pill-info">${esc(src.url ? src.url.replace(/^(\w+:\/\/)[^@]+@/, "$1") : "Set RTSP URL")}</span>
      `;
    } else if (src.type === "mobilecam") {
      const live = isMobileCamConnected(src.id);
      signalCls = live ? "on" : "";
      controlHtml = `
        <button class="hw-btn xs" data-mobile-qr="${esc(src.id)}">${live ? "Connected" : "Pair QR"}</button>
        <span class="src-pill-info">${live ? "Wireless Phone Live" : "Scan QR in Properties"}</span>
      `;
    } else if (src.type === "playlist") {
      const n = (src.tracks || []).length;
      signalCls = n > 0 && !src.paused ? "on" : "";
      controlHtml = `
        <button class="hw-btn xs" data-pl-prev="${esc(src.id)}">◀</button>
        <button class="hw-btn xs" data-pl-play="${esc(src.id)}">${src.paused ? "▶" : "⏸"}</button>
        <button class="hw-btn xs" data-pl-next="${esc(src.id)}">▶</button>
        <span class="src-pill-info">${n} track${n === 1 ? "" : "s"}</span>
      `;
    } else if (src.type === "template") {
      controlHtml = `
        <button class="hw-btn xs" data-anim-replay="${esc(src.id)}" title="Replay entrance animation live">▶</button>
        <button class="hw-btn xs" data-props-src="${esc(src.id)}" title="Browse 26 Animated Templates &amp; Effects">Styles</button>
        <span class="src-pill-info">${esc((src.headline || src.templateStyle || "Template").slice(0, 18))}</span>
      `;
    } else if (src.type === "clock") {
      const isSw = src.clockStyle === "stopwatch";
      const clockLbl = CLOCK_STYLES[src.clockStyle]?.label || "Studio Clock";
      controlHtml = isSw
        ? `
          <button class="hw-btn xs" data-sw-toggle="${esc(src.id)}">${src.manualRunning ? "⏸" : "▶"}</button>
          <button class="hw-btn xs" data-sw-reset="${esc(src.id)}">↺</button>
          <button class="hw-btn xs" data-props-src="${esc(src.id)}" title="Browse 14 Animated Clocks &amp; Timers">Styles</button>
        `
        : `
          <button class="hw-btn xs" data-anim-replay="${esc(src.id)}" title="Replay entrance animation">▶</button>
          <button class="hw-btn xs" data-props-src="${esc(src.id)}" title="Browse 14 Animated Clocks &amp; Timers">Styles</button>
          <span class="src-pill-info">${esc(clockLbl)}</span>
        `;
    } else if (src.type === "audio") {
      const devKey = src.deviceId || "default";
      signalCls = micRegistry.has(devKey) ? "on" : "";
      const micOpts = `<option value="default" ${devKey === "default" ? "selected" : ""}>System Default</option>` +
        availableMics.filter((m) => m.deviceId !== "default").map((m, i) => {
          const lbl = m.label || nativeDeviceHints.mics[i]?.name || `Audio Input ${i + 1}`;
          return `<option value="${esc(m.deviceId)}" ${m.deviceId === devKey ? "selected" : ""}>${esc(lbl)}</option>`;
        }).join("");
      controlHtml = `<select class="hw-select sm" data-mic-src="${esc(src.id)}">${micOpts}</select>`;
    } else if (src.type === "media") {
      signalCls = src.url ? "on" : "";
      controlHtml = `
        <button class="hw-btn xs" data-media-play="${esc(src.id)}">${src.paused ? "▶" : "⏸"}</button>
        <span class="src-pill-info">${esc(src.fileName || (src.url ? "Loaded" : "No file"))}</span>
      `;
    } else if (src.type === "slideshow") {
      const n = (src.slides || []).length;
      signalCls = n > 0 ? "on" : "";
      controlHtml = `
        <button class="hw-btn xs" data-slide-prev="${esc(src.id)}">◀</button>
        <button class="hw-btn xs" data-slide-next="${esc(src.id)}">▶</button>
        <span class="src-pill-info">${n} slide${n === 1 ? "" : "s"}</span>
      `;
    } else if (src.type === "color") {
      const safeHex = (v, fb) => /^#[0-9a-fA-F]{3,8}$/.test(String(v || "").trim()) ? String(v).trim() : fb;
      const c1 = safeHex(src.color1, "#18181b");
      const c2 = safeHex(src.color2, "#09090b");
      const ang = Number.isFinite(Number(src.gradientAngle)) ? Number(src.gradientAngle) : 135;
      const bg = src.colorMode === "gradient" ? `linear-gradient(${ang}deg, ${c1}, ${c2})` : c1;
      controlHtml = `<span class="color-swatch-mini" style="background:${bg}"></span><span class="src-pill-info">${src.colorMode === "gradient" ? "Gradient" : "Solid"}</span>`;
    } else if (src.type === "image") {
      signalCls = src.url ? "on" : "";
      controlHtml = `<span class="src-pill-info">${esc(src.fileName || (src.url ? "Image loaded" : "Click gear to pick image"))}</span>`;
    } else if (src.type === "text") {
      controlHtml = `
        <button class="hw-btn xs" data-props-src="${esc(src.id)}" title="Edit Text &amp; Animations">Edit</button>
        <span class="src-pill-info">${esc((src.text || "").slice(0, 22))}${src.scrollSpeed > 0 ? " · Ticker" : ""}</span>
      `;
    } else if (src.type === "browser") {
      signalCls = (src.url || src.html) ? "on" : "";
      controlHtml = `<span class="src-pill-info">${esc(src.url || (src.html ? "Custom HTML Widget" : "No URL"))}</span>`;
    } else if (src.type === "scene") {
      const target = getSceneById(src.targetSceneId);
      signalCls = src.targetSceneId && target ? "on" : "";
      controlHtml = `<span class="src-pill-info">→ ${esc(target?.name || "Unlinked")}</span>`;
    } else {
      controlHtml = `<span class="src-pill-info">${esc(src.title || src.type)}</span>`;
    }

    const thumbHtml = isVisualSource(src)
      ? `<div class="src-card-thumb">
           <canvas class="src-mini-thumb" width="240" height="135" data-thumb-src="${esc(src.id)}"></canvas>
           <span class="src-card-type">${esc(src.type.toUpperCase())}</span>
           <div class="src-card-overlay-actions">
             <button class="icon-action" data-props-src="${esc(src.id)}" title="Properties &amp; Transform">${GEAR_SM}</button>
             <button class="icon-action ${locked ? "" : "off"}" data-lock-src="${esc(src.id)}" title="${locked ? "Unlock source" : "Lock source"}">${locked ? LOCK_ON : LOCK_OFF}</button>
             <button class="icon-action ${visible ? "" : "off"}" data-vis-src="${esc(src.id)}" title="${visible ? "Hide source" : "Show source"}">${visible ? EYE_ON : EYE_OFF}</button>
             <button class="icon-action del" data-del-src="${esc(src.id)}" title="Remove source">${CLOSE_SM}</button>
           </div>
         </div>`
      : `<div class="src-card-thumb is-audio">
           <div class="src-audio-glyph">${SOURCE_ICONS.audio}<span>AUDIO INPUT</span></div>
           <div class="src-card-overlay-actions">
             <button class="icon-action" data-props-src="${esc(src.id)}" title="Properties">${GEAR_SM}</button>
             <button class="icon-action ${visible ? "" : "off"}" data-vis-src="${esc(src.id)}" title="${visible ? "Hide source" : "Show source"}">${visible ? EYE_ON : EYE_OFF}</button>
             <button class="icon-action del" data-del-src="${esc(src.id)}" title="Remove source">${CLOSE_SM}</button>
           </div>
         </div>`;

    return `
      <div class="source-item src-card ${visible ? "" : "is-hidden"} ${selected ? "is-selected" : ""} ${locked ? "is-locked" : ""}" data-src-id="${esc(src.id)}">
        ${thumbHtml}
        <div class="src-card-body">
          <div class="src-meta">
            <span class="signal-dot ${signalCls}"></span>
            <span class="src-label" data-rename-label="${esc(src.id)}" title="Double-click to rename">${esc(src.name)}</span>
            <button class="icon-action" data-rename-src="${esc(src.id)}" title="Rename source" style="width:20px;height:20px;margin-left:auto;opacity:0.75">✎</button>
          </div>
          <div class="src-control">${controlHtml}</div>
        </div>
      </div>
    `;
  }).join("") + `
    <button class="src-card-add" id="srcGridAddBtn" title="Add another source to ${esc(scene.name)} (A)">
      <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 4v12M4 10h12"/></svg>
      <span>Add Source</span>
    </button>
  `;

  const gridAdd = $("srcGridAddBtn");
  if (gridAdd) gridAdd.onclick = () => openAddSourceModal();

  renderSourceThumbs();

  function startInlineRenameSource(srcId) {
    const src = sources.find((x) => x.id === srcId);
    const labelEl = container.querySelector(`[data-rename-label="${CSS.escape(srcId)}"]`);
    if (!src || !labelEl) return;
    const input = document.createElement("input");
    input.type = "text";
    input.className = "hw-input";
    input.value = src.name || "";
    input.style.cssText = "height:22px;padding:0 6px;font-size:12px;flex:1;min-width:0;";
    let done = false;
    const finish = async (save) => {
      if (done) return;
      done = true;
      const nextName = input.value.trim();
      if (save && nextName && nextName !== src.name) {
        await patchSource(scene.id, srcId, { name: nextName }, { commitHistory: true });
      } else {
        renderSourcesPanel();
      }
    };
    input.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
      else if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
    };
    input.onblur = () => finish(true);
    labelEl.replaceWith(input);
    input.focus();
    input.select();
  }

  container.querySelectorAll("[data-rename-src]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      startInlineRenameSource(btn.dataset.renameSrc);
    };
  });
  container.querySelectorAll("[data-rename-label]").forEach((lbl) => {
    lbl.ondblclick = (e) => {
      e.stopPropagation();
      startInlineRenameSource(lbl.dataset.renameLabel);
    };
  });

  container.querySelectorAll(".source-item").forEach((row) => {
    row.addEventListener("pointerdown", () => {
      if (selectedSourceId !== row.dataset.srcId) {
        selectedSourceId = row.dataset.srcId;
        container.querySelectorAll(".source-item").forEach((r) => {
          r.classList.toggle("is-selected", r.dataset.srcId === selectedSourceId);
        });
        renderSourcesFooter(sources);
        stageEditor.syncOverlay();
      }
    });
    row.ondblclick = (e) => {
      if (e.target.closest("button, select, input")) return;
      sourceProps.open(scene.id, row.dataset.srcId, "source");
    };
  });

  container.querySelectorAll("[data-cam-src]").forEach((sel) => {
    sel.onchange = async (e) => {
      const devId = e.target.value;
      const src = sources.find((x) => x.id === sel.dataset.camSrc);
      await patchSource(scene.id, sel.dataset.camSrc, { deviceId: devId }, { commitHistory: true });
      if (devId) ensureCameraDevice(devId, { preset: src?.preset || "720p30" });
    };
  });
  container.querySelectorAll("[data-mic-src]").forEach((sel) => {
    sel.onchange = async (e) => {
      const devKey = e.target.value || "default";
      await patchSource(scene.id, sel.dataset.micSrc, { deviceId: devKey }, { commitHistory: true });
      await ensureMicInput(devKey);
      reconcileActiveHardware();
    };
  });
  container.querySelectorAll("[data-screen-src]").forEach((btn) => {
    btn.onclick = () => {
      const src = sources.find((x) => x.id === btn.dataset.screenSrc);
      toggleScreenForSource(src);
    };
  });
  container.querySelectorAll("[data-netcam-conn]").forEach((btn) => {
    btn.onclick = () => {
      const src = sources.find((x) => x.id === btn.dataset.netcamConn);
      if (src?.url) connectNetcamSource(src.id, src.url);
      else if (src) sourceProps.open(scene.id, src.id, "source");
    };
  });
  container.querySelectorAll("[data-mobile-qr]").forEach((btn) => {
    btn.onclick = () => sourceProps.open(scene.id, btn.dataset.mobileQr, "source");
  });
  container.querySelectorAll("[data-pl-prev]").forEach((btn) => {
    btn.onclick = () => { const s = sources.find((x) => x.id === btn.dataset.plPrev); if (s) compositor.stepPlaylist(s, -1); };
  });
  container.querySelectorAll("[data-pl-next]").forEach((btn) => {
    btn.onclick = () => { const s = sources.find((x) => x.id === btn.dataset.plNext); if (s) compositor.stepPlaylist(s, 1); };
  });
  container.querySelectorAll("[data-pl-play]").forEach((btn) => {
    btn.onclick = () => {
      const src = sources.find((s) => s.id === btn.dataset.plPlay);
      if (src) patchSource(scene.id, src.id, { paused: !src.paused }, { commitHistory: false });
    };
  });
  container.querySelectorAll("[data-anim-replay]").forEach((btn) => {
    btn.onclick = () => {
      compositor.replayAnimation(btn.dataset.animReplay);
      toast("Replaying entrance animation", "info", 1200);
    };
  });
  container.querySelectorAll("[data-sw-toggle]").forEach((btn) => {
    btn.onclick = () => {
      const src = sources.find((s) => s.id === btn.dataset.swToggle);
      if (!src) return;
      if (src.manualRunning) {
        const accum = (src.manualAccumSec || 0) + (src.manualStartedAt ? (Date.now() - src.manualStartedAt) / 1000 : 0);
        patchSource(scene.id, src.id, { manualRunning: false, manualAccumSec: accum, manualStartedAt: null }, { commitHistory: false });
      } else {
        patchSource(scene.id, src.id, { manualRunning: true, manualStartedAt: Date.now(), manualAccumSec: src.manualAccumSec || 0 }, { commitHistory: false });
      }
    };
  });
  container.querySelectorAll("[data-sw-reset]").forEach((btn) => {
    btn.onclick = () => {
      patchSource(scene.id, btn.dataset.swReset, { manualRunning: false, manualAccumSec: 0, manualStartedAt: null }, { commitHistory: false });
    };
  });
  container.querySelectorAll("[data-media-play]").forEach((btn) => {
    btn.onclick = () => {
      const src = sources.find((s) => s.id === btn.dataset.mediaPlay);
      if (src) patchSource(scene.id, src.id, { paused: !src.paused }, { commitHistory: false });
    };
  });
  container.querySelectorAll("[data-slide-prev]").forEach((btn) => {
    btn.onclick = () => { const s = sources.find((x) => x.id === btn.dataset.slidePrev); if (s) compositor.stepSlideshow(s, -1); };
  });
  container.querySelectorAll("[data-slide-next]").forEach((btn) => {
    btn.onclick = () => { const s = sources.find((x) => x.id === btn.dataset.slideNext); if (s) compositor.stepSlideshow(s, 1); };
  });
  container.querySelectorAll("[data-props-src]").forEach((btn) => {
    btn.onclick = () => sourceProps.open(scene.id, btn.dataset.propsSrc, "source");
  });
  container.querySelectorAll("[data-lock-src]").forEach((btn) => {
    btn.onclick = () => handleSourceTransformAction("lock", btn.dataset.lockSrc);
  });
  container.querySelectorAll("[data-vis-src]").forEach((btn) => {
    btn.onclick = () => toggleSourceVisibility(scene.id, btn.dataset.visSrc);
  });
  container.querySelectorAll("[data-del-src]").forEach((btn) => {
    btn.onclick = () => handleSourceTransformAction("delete", btn.dataset.delSrc);
  });
}

function renderConfig() {
  if (!config) return;
  const scenes = config.scenes || [];
  $("sceneCountBadge").textContent = String(scenes.length);

  $("sceneList").innerHTML = scenes.map((sc) => {
    const count = getSceneSources(sc).length;
    return `
      <div class="scene-row" data-id="${esc(sc.id)}" role="button" tabindex="0">
        <div class="scene-mini-wrap">
          <canvas class="scene-mini-thumb" width="96" height="54"></canvas>
        </div>
        <div class="scene-row-info">
          <span class="scene-row-name">${esc(sc.name)}</span>
          <span class="scene-row-sub">${count === 0 ? "Empty" : count === 1 ? "1 source" : `${count} sources`}</span>
        </div>
        <span class="scene-row-tally"></span>
      </div>
    `;
  }).join("");

  document.querySelectorAll(".scene-row").forEach((row) => {
    row.onclick = () => onSceneSelect(row.dataset.id);
    row.ondblclick = () => openRenameModal(row.dataset.id);
    row.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSceneSelect(row.dataset.id);
      }
    };
  });

  renderSceneThumbs();
  renderSceneListState();
  renderSourcesPanel();

  const armed = getArmedDestinations();
  const pill = $("channelsPillBtn");
  const dot = $("channelsDot");
  const label = $("channelsPillLabel");
  if (armed.length > 0) {
    pill.classList.add("armed");
    dot.className = "signal-dot on";
    label.textContent = armed.length === 1 ? armed[0].name : `${armed.length} Channels`;
    $("transportTarget").textContent = `Armed: ${armed.map((d) => d.name).join(" + ")}`;
  } else {
    pill.classList.remove("armed");
    dot.className = "signal-dot warn";
    label.textContent = "Add Stream Key";
    $("transportTarget").textContent = config.recordLocal ? "Local REC ready" : "No RTMP key";
  }

  if (!drawerDirty) syncSettingsDrawerFromConfig();
  document.body.classList.toggle("vertical-mode", config.orientation === "portrait");
  requestAnimationFrame(fitMonitorUnits);
  const limiterOn = config.masterLimiter !== false;
  mixer.setMasterLimiter(limiterOn);
  const limTag = document.querySelector(".lim-tag");
  if (limTag) limTag.hidden = !limiterOn;
  const dspBar = $("dspTelemetryBar");
  if (dspBar) {
    dspBar.textContent = limiterOn
      ? "Master -1.5 dBFS brickwall limiter active"
      : "Master brickwall limiter bypassed (enable in Settings → Audio)";
  }
}

function renderSceneThumbs() {
  document.querySelectorAll(".scene-row").forEach((row) => {
    const c = row.querySelector(".scene-mini-thumb");
    if (c) compositor.renderSceneThumb(row.dataset.id, c);
  });
}

function renderSourceThumbs() {
  const scId = getFocusedSceneId();
  if (!scId) return;
  document.querySelectorAll(".src-mini-thumb").forEach((c) => {
    compositor.renderSourceThumb(scId, c.dataset.thumbSrc, c);
  });
}

setInterval(() => {
  if (!document.hidden && config) {
    renderSceneThumbs();
    renderSourceThumbs();
  }
}, 500);

// ==================== SCENE ACTIONS ====================
async function addNewScene() {
  const scenes = config?.scenes || [];
  let n = scenes.length + 1;
  while (scenes.some((s) => s.name === `Scene ${n}`)) n += 1;
  const newScene = { id: `scene-${Date.now().toString(36)}`, name: `Scene ${n}`, sources: [] };
  await saveScenes([...scenes, newScene]);
  onSceneSelect(newScene.id);
  toast(`Added ${newScene.name}`, "success", 1800);
}

async function duplicateFocusedScene() {
  const sc = getSceneById(getFocusedSceneId());
  if (!sc) return;
  const copy = {
    id: `scene-${Date.now().toString(36)}`,
    name: `${sc.name} Copy`,
    sources: cloneScenes(getSceneSources(sc)).map((src) => ({ ...src, id: `src-${Math.random().toString(36).slice(2, 9)}` }))
  };
  await saveScenes([...(config.scenes || []), copy]);
  onSceneSelect(copy.id);
  toast(`Duplicated ${sc.name}`, "success", 1800);
}

async function deleteFocusedScene() {
  const scenes = config?.scenes || [];
  if (scenes.length <= 1) return toast("At least one scene is required.", "warn");
  const target = getSceneById(getFocusedSceneId());
  if (!target) return;
  const nextScenes = scenes.filter((s) => s.id !== target.id);
  if (state.activeScene === target.id) patchState({ activeScene: nextScenes[0].id });
  if (previewSceneId === target.id) previewSceneId = nextScenes[0].id;
  selectedSourceId = null;
  await saveScenes(nextScenes);
  reconcileActiveHardware();
  toast(`Removed ${target.name}`, "info", 1800);
}

function openRenameModal(sceneId) {
  const sc = getSceneById(sceneId || getFocusedSceneId());
  if (!sc) return;
  renamingSceneId = sc.id;
  $("scNameInput").value = sc.name;
  $("sceneModalBackdrop").hidden = false;
  $("scNameInput").focus();
  $("scNameInput").select();
}

function closeRenameModal() {
  $("sceneModalBackdrop").hidden = true;
  renamingSceneId = null;
}

async function saveRenameModal() {
  if (!renamingSceneId) return;
  const name = $("scNameInput").value.trim();
  if (!name) return;
  const nextScenes = (config.scenes || []).map((s) => (s.id === renamingSceneId ? { ...s, name } : s));
  await saveScenes(nextScenes);
  closeRenameModal();
}

// ==================== SETTINGS & CHANNELS DRAWER ====================
function setDrawerDirty(dirty) {
  drawerDirty = Boolean(dirty);
  const hint = $("dirtyHint");
  hint.textContent = drawerDirty ? "Unsaved changes" : "All changes saved";
  hint.classList.toggle("dirty", drawerDirty);
}

async function syncGlobalAudioDevices({ quiet = true } = {}) {
  const g1 = config?.globalMic1 ?? "default";
  const g2 = config?.globalMic2 ?? "disabled";
  if (g1 && g1 !== "disabled") {
    await ensureMicInput(g1, { quiet });
  }
  if (g2 && g2 !== "disabled" && g2 !== g1) {
    await ensureMicInput(g2, { quiet });
  }
  reconcileActiveHardware();
  updateMicStatusUi();
  if (drawerOpen) refreshSettingsDeviceViews();
}

function buildGlobalMicOptions(selectedVal, allowDefault = true) {
  const nativeMics = nativeDeviceHints.mics || [];
  const defaultNative = nativeMics.find((m) => m.isDefault);
  const opts = [`<option value="disabled" ${selectedVal === "disabled" ? "selected" : ""}>Disabled</option>`];
  if (allowDefault) {
    const defLabel = defaultNative ? `System Default (${defaultNative.name})` : "System Default";
    opts.push(`<option value="default" ${selectedVal === "default" ? "selected" : ""}>${esc(defLabel)}</option>`);
  }
  availableMics.forEach((m, i) => {
    if (!m.deviceId || m.deviceId === "default") return;
    const lbl = m.label || nativeMics[i]?.name || `Audio Input ${i + 1}`;
    opts.push(`<option value="${esc(m.deviceId)}" ${selectedVal === m.deviceId ? "selected" : ""}>${esc(lbl)}</option>`);
  });
  return opts.join("");
}

function permStatusPill(rawCode, isBool = false) {
  if (isBool) {
    return rawCode
      ? `<span class="dest-status ready">Authorized</span>`
      : `<span class="dest-status missing">Not Granted</span>`;
  }
  if (rawCode === 3) return `<span class="dest-status ready">Authorized</span>`;
  if (rawCode === 2 || rawCode === 1) return `<span class="dest-status missing">Denied</span>`;
  return `<span class="dest-status">Not Asked</span>`;
}

function renderSettingsPermissions() {
  const card = $("settingsPermissionsCard");
  if (!card) return;
  const perms = nativeDeviceHints.permissions;
  if (nativeBridge.isAvailable() && perms) {
    card.innerHTML = `
      <div class="spec-row"><span>Camera Access (${availableCams.length} detected)</span>${permStatusPill(perms.camera)}</div>
      <div class="spec-row"><span>Microphone Access (${availableMics.length} detected)</span><span class="form-inline">${permStatusPill(perms.microphone)}${perms.microphone === 1 || perms.microphone === 2 ? `<button class="hw-btn xs" id="genOpenMicPrefsBtn" type="button">Open Privacy</button>` : ""}</span></div>
      <div class="spec-row"><span>Screen / Window Recording</span><span class="form-inline">${permStatusPill(perms.screen, true)}${!perms.screen ? `<button class="hw-btn xs" id="genOpenScreenPrefsBtn" type="button">Open Privacy</button>` : ""}</span></div>
    `;
    const mBtn = $("genOpenMicPrefsBtn");
    if (mBtn) mBtn.onclick = () => nativeBridge.openMicPrefs();
    const sBtn = $("genOpenScreenPrefsBtn");
    if (sBtn) sBtn.onclick = () => nativeBridge.openScreenPrefs();
  } else {
    card.innerHTML = `
      <div class="spec-row"><span>Detected Cameras</span><span class="mono-val">${availableCams.length} device(s)</span></div>
      <div class="spec-row"><span>Detected Microphones</span><span class="mono-val">${availableMics.length} device(s)</span></div>
      <div class="spec-row"><span>Capture Runtime</span><span class="mono-val">Browser WebRTC / WebAudio</span></div>
    `;
  }
}

function renderSettingsVideoTab() {
  const devList = $("settingsVideoDevicesList");
  const srcList = $("settingsVideoSourcesList");
  if (!devList || !srcList) return;

  if (!availableCams.length) {
    devList.innerHTML = `<div class="drawer-intro">No cameras or capture cards detected yet. Plug in a webcam, USB HDMI card, or virtual cam and click <strong>Rescan Cameras</strong>.</div>`;
  } else {
    devList.innerHTML = availableCams.map((cam, i) => {
      const id = cam.deviceId || "__default__";
      const isLive = cameraRegistry.has(id) || (i === 0 && cameraRegistry.has("__default__"));
      const mfg = nativeDeviceHints.cameras.find((c) => c.uniqueID === id)?.manufacturer || "Video Capture Device";
      return `
        <div class="sw-dev-row ${isLive ? "is-live" : ""}">
          <div class="sw-dev-left">
            <span class="signal-dot ${isLive ? "on" : ""}"></span>
            <div class="sw-dev-info">
              <span class="sw-dev-name">${esc(cam.label || `Camera ${i + 1}`)}</span>
              <span class="sw-dev-sub">${esc(mfg)}</span>
            </div>
          </div>
          <div class="sw-dev-right">
            <span class="dest-status ${isLive ? "ready" : ""}">${isLive ? "Connected" : "Ready"}</span>
            <button class="hw-btn xs" type="button" data-sw-add-cam="${esc(id)}" data-sw-cam-lbl="${esc(cam.label || `Camera ${i + 1}`)}">+ Add to Scene</button>
          </div>
        </div>
      `;
    }).join("");

    devList.querySelectorAll("[data-sw-add-cam]").forEach((btn) => {
      btn.onclick = async () => {
        const deviceId = btn.dataset.swAddCam;
        const label = btn.dataset.swCamLbl;
        closeSettingsDrawer();
        const src = await createSourceDirectly("camera", {
          name: label,
          deviceId,
          deviceLabel: label,
          preset: "720p30",
          transform: buildSmartCameraTransform(false)
        });
        if (src) await ensureCameraDevice(deviceId, { preset: "720p30" });
      };
    });
  }

  const videoTypes = new Set(["camera", "screen", "netcam", "mobilecam", "media", "browser"]);
  const sceneVideoSources = [];
  for (const sc of config?.scenes || []) {
    for (const src of getSceneSources(sc)) {
      if (!videoTypes.has(src.type)) continue;
      let live = false;
      let detail = src.type.toUpperCase();
      if (src.type === "camera") {
        const devId = src.deviceId || activeCamId || "";
        live = Boolean((devId && cameraRegistry.has(devId)) || cameraRegistry.has("__default__"));
        detail = `${src.deviceLabel || "Camera"} · ${src.preset || "720p30"}`;
      } else if (src.type === "screen") {
        live = nativeCaptureRegistry.has(src.id) || Boolean(screenStream);
        detail = src.captureName || "Display / Window Capture";
      } else if (src.type === "mobilecam") {
        live = isMobileCamConnected(src.id);
        detail = live ? "Wireless Phone Live" : "Waiting for QR pairing";
      } else if (src.type === "netcam") {
        live = Boolean(compositor.netcamImages.get(src.id)?.ready);
        detail = src.url ? src.url.replace(/^(\w+:\/\/)[^@]+@/, "$1") : "No RTSP URL";
      } else if (src.type === "media") {
        live = Boolean(src.url && !src.paused);
        detail = src.fileName || "Media Source";
      } else if (src.type === "browser") {
        live = Boolean(src.url || src.html);
        detail = src.url || "HTML Widget";
      }
      sceneVideoSources.push({ sceneId: sc.id, sceneName: sc.name, src, live, detail });
    }
  }

  if (!sceneVideoSources.length) {
    srcList.innerHTML = `<div class="drawer-intro">No video capture or media sources added to scenes yet. Click <strong>+ Add to Scene</strong> on a camera above or <strong>+ Add Source</strong> in the Sources panel.</div>`;
  } else {
    srcList.innerHTML = sceneVideoSources.map((item) => `
      <div class="sw-dev-row ${item.live ? "is-live" : ""}">
        <div class="sw-dev-left">
          <span class="signal-dot ${item.live ? "on" : ""}"></span>
          <div class="sw-dev-info">
            <span class="sw-dev-name">${esc(item.src.name)} <span class="mi-sub">· ${esc(item.sceneName)}</span></span>
            <span class="sw-dev-sub">${esc(item.detail)}</span>
          </div>
        </div>
        <div class="sw-dev-right">
          <span class="dest-status ${item.live ? "ready" : ""}">${item.live ? "Live" : "Standby"}</span>
          <button class="hw-btn xs" type="button" data-sw-jump-src="${esc(item.sceneId)}|${esc(item.src.id)}">Properties</button>
        </div>
      </div>
    `).join("");

    srcList.querySelectorAll("[data-sw-jump-src]").forEach((btn) => {
      btn.onclick = () => {
        const [scId, srcId] = btn.dataset.swJumpSrc.split("|");
        closeSettingsDrawer();
        sourceProps.open(scId, srcId, "source");
      };
    });
  }
}

function renderSettingsChurchAudio() {
  const wrap = $("settingsChurchAudioWrap");
  if (!wrap) return;
  const micDsp = mixer.getDsp("mic");
  const isBypassed = Boolean(micDsp.bypassed);
  const isMonitoring = (micDsp.monitorMode || (micDsp.monitor ? "monitor-and-output" : "off")) !== "off";
  const churchPresets = Object.entries(DSP_PRESETS).filter(([, p]) => p.group === "church");

  wrap.innerHTML = `
    <div class="ab-compare-bar ${isBypassed ? "is-bypassed" : ""}">
      <div class="ab-compare-left">
        <div class="ab-compare-title">One-Click Sound Compare (Before vs After)</div>
        <div class="ab-compare-sub">${!isMonitoring
          ? "Headphone monitor is OFF — click 🎧 Hear Myself (use headphones) to hear your live voice"
          : (isBypassed ? "🎧 Hearing RAW mic (no edits) — click Pro FX to compare" : "🎧 Hearing Pro FX live — click Original to compare raw sound")}</div>
      </div>
      <div class="ab-compare-actions">
        <div class="ab-seg-group" role="group" aria-label="Compare Original vs Pro FX">
          <button id="swAbProBtn" class="ab-seg-btn ${!isBypassed ? "active pro" : ""}" type="button">Pro FX</button>
          <button id="swAbRawBtn" class="ab-seg-btn ${isBypassed ? "active raw" : ""}" type="button">Original</button>
        </div>
        <button id="swHearSelfBtn" class="hear-self-btn ${isMonitoring ? "on" : ""}" type="button">
          ${isMonitoring ? "🎧 Hearing Myself: ON" : "🎧 Hear Myself (OFF)"}
        </button>
      </div>
    </div>
    <div class="church-preset-grid">
      ${churchPresets.map(([k, p]) => `
        <button class="church-preset-card ${micDsp.activePreset === k ? "active" : ""}" data-sw-church-preset="${k}" type="button">
          <div class="cp-head">
            <span class="cp-name">${esc(p.label)}</span>
            ${p.badge ? `<span class="cp-badge">${esc(p.badge)}</span>` : ""}
          </div>
          <div class="cp-desc">${esc(p.desc || "")}</div>
        </button>
      `).join("")}
    </div>
  `;

  const applyMicPatch = (patchObj) => {
    mixer.ensureContext();
    const next = mixer.setDsp("mic", patchObj);
    try { localStorage.setItem("b5s.dsp.mic", JSON.stringify(next)); } catch { /* ignore */ }
    updateDspBadges();
    renderSettingsChurchAudio();
  };

  const abPro = $("swAbProBtn");
  const abRaw = $("swAbRawBtn");
  const hearBtn = $("swHearSelfBtn");
  if (abPro) abPro.onclick = () => applyMicPatch({ bypassed: false });
  if (abRaw) abRaw.onclick = () => applyMicPatch({ bypassed: true });
  if (hearBtn) {
    hearBtn.onclick = () => {
      const curMode = mixer.getDsp("mic").monitorMode || "off";
      applyMicPatch({ monitorMode: curMode === "off" ? "monitor-and-output" : "off" });
    };
  }
  wrap.querySelectorAll("[data-sw-church-preset]").forEach((btn) => {
    btn.onclick = () => {
      const key = btn.dataset.swChurchPreset;
      const preset = DSP_PRESETS[key];
      if (!preset) return;
      const { label, group, badge, desc, ...vals } = preset;
      applyMicPatch({ ...vals, bypassed: false, activePreset: key });
      toast(`Applied Pro Audio Setup: ${label}`, "success", 2400);
    };
  });
}

function renderSettingsAudioTab() {
  renderSettingsChurchAudio();
  const openDsp = $("settingsOpenDspBtn");
  if (openDsp) openDsp.onclick = () => { closeSettingsDrawer(); dspInspector.open("mic"); };
  const g1Sel = $("globalMic1Select");
  const g2Sel = $("globalMic2Select");
  const list = $("settingsAudioDevicesList");
  const micPrefsBtn = $("settingsOpenMicPrefsBtn");
  if (!g1Sel || !g2Sel || !list) return;

  const curG1 = g1Sel.value || config?.globalMic1 || "default";
  const curG2 = g2Sel.value || config?.globalMic2 || "disabled";
  g1Sel.innerHTML = buildGlobalMicOptions(curG1, true);
  g2Sel.innerHTML = buildGlobalMicOptions(curG2, false);

  const monMaster = $("settingsMasterMonitorCheck");
  if (monMaster) monMaster.checked = Boolean(mixer.masterMonitor);
  const micMonSel = $("settingsMicMonitorMode");
  if (micMonSel) {
    const d = mixer.getDsp("mic");
    micMonSel.value = d.monitorMode || (d.monitor ? "monitor-and-output" : "off");
  }
  const medMonSel = $("settingsMediaMonitorMode");
  if (medMonSel) {
    const d = mixer.getDsp("media");
    medMonSel.value = d.monitorMode || (d.monitor ? "monitor-and-output" : "off");
  }
  if (micPrefsBtn) {
    const p = nativeDeviceHints.permissions?.microphone;
    micPrefsBtn.hidden = !(nativeBridge.isAvailable() && (p === 1 || p === 2));
  }

  const rows = [];
  const nativeMics = nativeDeviceHints.mics || [];
  availableMics.forEach((m, i) => {
    const uid = m.deviceId || "default";
    const nativeMeta = nativeMics.find((x) => x.uniqueID === uid);
    const isDef = Boolean(m.isDefault || nativeMeta?.isDefault);
    const isLive = micRegistry.has(uid) || (isDef && micRegistry.has("default"));
    rows.push(`
      <div class="sw-dev-row ${isLive ? "is-live" : ""}">
        <div class="sw-dev-left">
          <span class="signal-dot ${isLive ? "on" : ""}"></span>
          <div class="sw-dev-info">
            <span class="sw-dev-name">${esc(m.label || `Audio Input ${i + 1}`)}${isDef ? ` <span class="mi-sub">· System Default</span>` : ""}</span>
            <span class="sw-dev-sub">${esc(nativeMeta?.manufacturer || "CoreAudio Input Device")}</span>
          </div>
        </div>
        <div class="sw-dev-right">
          <span class="dest-status ${isLive ? "ready" : ""}">${isLive ? "Live" : "Idle"}</span>
          ${!isLive ? `<button class="hw-btn xs" type="button" data-sw-use-mic="${esc(uid)}">Use as Mic 1</button>` : ""}
        </div>
      </div>
    `);
  });

  // Also include scene-level Audio / Playlist / Media sources
  for (const sc of config?.scenes || []) {
    for (const src of getSceneSources(sc)) {
      if (!["audio", "playlist", "media"].includes(src.type)) continue;
      const live = src.type === "audio"
        ? micRegistry.has(src.deviceId || "default")
        : Boolean((src.tracks?.length || src.url) && !src.paused);
      rows.push(`
        <div class="sw-dev-row ${live ? "is-live" : ""}">
          <div class="sw-dev-left">
            <span class="signal-dot ${live ? "on" : ""}"></span>
            <div class="sw-dev-info">
              <span class="sw-dev-name">${esc(src.name)} <span class="mi-sub">· ${esc(sc.name)}</span></span>
              <span class="sw-dev-sub">Scene ${esc(src.type === "audio" ? "Audio Input" : src.type === "playlist" ? "Music Playlist" : "Media Audio")}</span>
            </div>
          </div>
          <div class="sw-dev-right">
            <span class="dest-status ${live ? "ready" : ""}">${live ? "Active" : "Standby"}</span>
          </div>
        </div>
      `);
    }
  }

  list.innerHTML = rows.length
    ? rows.join("")
    : `<div class="drawer-intro">No microphones detected. Connect a microphone or USB audio interface and click <strong>Rescan Audio</strong>.</div>`;

  list.querySelectorAll("[data-sw-use-mic]").forEach((btn) => {
    btn.onclick = () => {
      g1Sel.value = btn.dataset.swUseMic;
      setDrawerDirty(true);
      config.globalMic1 = btn.dataset.swUseMic;
      syncGlobalAudioDevices({ quiet: false });
    };
  });
}

function renderSettingsAdvancedTab() {
  const netCard = $("settingsNetworkCard");
  const diagCard = $("settingsEngineDiagCard");
  if (!netCard || !diagCard) return;

  const remoteUrl = remoteUrls[0] || `${location.origin}/remote`;
  const phoneUrl = `${mobileCamBase || location.origin}/mobile-cam`;
  const ovUrl = overlayUrl || `${location.origin}/overlay`;
  const projUrl = projectorUrl || `${location.origin}/projector`;

  const urlRows = [
    { name: "Volunteer LAN Remote", url: remoteUrl, action: "copy" },
    { name: "Wireless Phone Cam (HTTPS)", url: phoneUrl, action: "copy" },
    { name: "OBS / Browser Overlay Source", url: ovUrl, action: "copy" },
    { name: "Clean 2nd-Monitor Projector", url: projUrl, action: "open" }
  ];

  netCard.innerHTML = urlRows.map((u, i) => `
    <div class="sw-dev-row">
      <div class="sw-dev-left">
        <div class="sw-dev-info">
          <span class="sw-dev-name">${esc(u.name)}</span>
          <span class="sw-dev-sub mono-val">${esc(u.url)}</span>
        </div>
      </div>
      <div class="sw-dev-right">
        ${u.action === "open"
          ? `<button class="hw-btn xs" type="button" id="advOpenProjectorBtn">Open Window</button>`
          : `<button class="hw-btn xs" type="button" data-adv-copy="${i}">Copy URL</button>`}
      </div>
    </div>
  `).join("");

  netCard.querySelectorAll("[data-adv-copy]").forEach((btn) => {
    btn.onclick = async () => {
      const target = urlRows[Number(btn.dataset.advCopy)]?.url;
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target);
        toast("URL copied to clipboard", "success", 1800);
      } catch {
        toast(target, "info", 3200);
      }
    };
  });
  const openProj = $("advOpenProjectorBtn");
  if (openProj) openProj.onclick = () => { closeSettingsDrawer(); openProjectorWindow(); };

  const audioState = mixer.ctx ? mixer.ctx.state : "not initialized";
  const srText = mixer.ctx ? `${mixer.ctx.sampleRate} Hz` : `${config?.audioSampleRate || 44100} Hz`;
  diagCard.innerHTML = `
    <div class="spec-row"><span>Capture Bridge</span><span class="mono-val">${nativeBridge.isAvailable() ? "Native macOS AVFoundation + CoreGraphics" : "Browser WebRTC"}</span></div>
    <div class="spec-row"><span>Audio Engine State</span><span class="form-inline"><span class="mono-val">${esc(audioState)} · ${esc(srText)}</span>${audioState !== "running" ? `<button class="hw-btn xs" type="button" id="advResumeAudioBtn">Wake Audio</button>` : ""}</span></div>
    <div class="spec-row"><span>Active Hardware Inputs</span><span class="mono-val">${cameraRegistry.size} Cam(s) · ${micRegistry.size} Mic(s) · ${nativeCaptureRegistry.size} Display(s)</span></div>
    <div class="spec-row"><span>Video Color Pipeline</span><span class="mono-val">Rec.709 · YUV420p · ${esc((config?.encoder === "libx264" || platform !== "darwin") ? "x264 Ultrafast" : "Apple VideoToolbox H.264")}</span></div>
  `;
  const wakeBtn = $("advResumeAudioBtn");
  if (wakeBtn) {
    wakeBtn.onclick = () => {
      mixer.ensureContext();
      setTimeout(renderSettingsAdvancedTab, 120);
      toast("Audio engine awake", "success", 1500);
    };
  }
}

function refreshSettingsDeviceViews() {
  renderSettingsPermissions();
  renderSettingsVideoTab();
  renderSettingsAudioTab();
  renderSettingsAdvancedTab();
}

function syncSettingsDrawerFromConfig() {
  if (!config) return;
  draftDestinations = (config.destinations || []).map((d) => ({ ...d }));
  renderDestinationCards();

  // General
  $("studioNameInput").value = config.churchName || "B5 Stream";
  $("confirmLiveCheck").checked = config.confirmLive !== false;
  if ($("autoReconnectCheck")) $("autoReconnectCheck").checked = config.autoReconnect !== false;
  $("keepAwakeCheck").checked = config.keepAwakeEnabled !== false;
  if ($("studioModeDefaultCheck")) $("studioModeDefaultCheck").checked = Boolean(config.studioModeDefault);
  $("settingsGuidesCheck").checked = showGuides;

  // Output
  $("encoderSelect").value = config.encoder || "auto";
  $("keyframeSelect").value = String(config.keyframeSec || 2);
  const br = Number(config.bitrateKbps || 2500);
  $("bitrateRange").value = String(br);
  $("bitrateVal").textContent = `${br} kbps`;
  $("audioBitrateSelect").value = String(config.audioBitrateKbps || 128);
  $("recordLocalCheck").checked = Boolean(config.recordLocal);
  $("recFormatSelect").value = config.recordFormat || "mp4";
  if ($("replayDurationSelect")) $("replayDurationSelect").value = String(config.replayDurationSec || 30);
  if ($("recPrefixInput")) $("recPrefixInput").value = config.recordPrefix || "B5-Stream";
  $("recDirInput").value = config.recordingsDir || "";

  // Video
  $("orientationSelect").value = config.orientation || "landscape";
  $("resSelect").value = config.resolution || "720p";
  $("fpsSelect").value = String(config.fps || 30);
  $("qualitySelect").value = config.downscaleQuality || "high";
  $("encoderName").textContent = (config.encoder === "libx264" || platform !== "darwin")
    ? "Software x264 Ultrafast"
    : "Apple VideoToolbox H.264";

  // Audio (including OBS-style Global Mic/Aux 1 & 2)
  if ($("globalMic1Select")) $("globalMic1Select").innerHTML = buildGlobalMicOptions(config.globalMic1 ?? "default", true);
  if ($("globalMic2Select")) $("globalMic2Select").innerHTML = buildGlobalMicOptions(config.globalMic2 ?? "disabled", false);
  $("sampleRateSelect").value = String(config.audioSampleRate || 44100);
  $("audioChSelect").value = String(config.audioChannels || 2);
  $("masterLimiterCheck").checked = config.masterLimiter !== false;

  refreshSettingsDeviceViews();
  renderHotkeysEditor();
  setDrawerDirty(false);
}

function renderDestinationCards() {
  const list = $("destList");
  if (!draftDestinations.length) {
    list.innerHTML = `<div class="drawer-intro">No stream destinations yet. Choose a platform preset below to add one.</div>`;
    return;
  }

  list.innerHTML = draftDestinations.map((d, i) => {
    const hasBoth = Boolean(d.url?.trim() && d.key?.trim());
    const statusText = !d.enabled ? "Off" : hasBoth ? "Armed" : "Key Needed";
    const statusCls = !d.enabled ? "" : hasBoth ? "ready" : "missing";
    return `
      <div class="dest-card ${d.enabled && hasBoth ? "enabled" : ""}" data-dest-idx="${i}">
        <div class="dest-head">
          <div class="dest-title-wrap">
            <input type="checkbox" class="hw-switch" data-dest-en="${i}" ${d.enabled ? "checked" : ""} aria-label="Enable ${esc(d.name)}" />
            <span class="dest-name">${esc(d.name)}</span>
            <span class="dest-status ${statusCls}">${statusText}</span>
          </div>
          <button class="hw-btn xs danger-ghost" data-dest-del="${i}">Remove</button>
        </div>
        <div class="dest-field">
          <label>Channel Name</label>
          <input class="hw-input" data-dest-name="${i}" value="${esc(d.name)}" placeholder="e.g. YouTube Live" />
        </div>
        <div class="dest-field">
          <label>RTMP Server URL</label>
          <input class="hw-input" data-dest-url="${i}" value="${esc(d.url || "")}" placeholder="rtmp://..." />
        </div>
        <div class="dest-field">
          <label>Stream Key</label>
          <div class="key-input-row">
            <input class="hw-input" type="password" autocomplete="off" data-dest-key="${i}" value="${esc(d.key || "")}" placeholder="Paste stream key from platform dashboard" />
            <button class="hw-btn sm" type="button" data-toggle-key="${i}">Show</button>
          </div>
        </div>
      </div>
    `;
  }).join("");

  list.querySelectorAll("[data-dest-en]").forEach((el) => {
    el.onchange = () => {
      draftDestinations[Number(el.dataset.destEn)].enabled = el.checked;
      setDrawerDirty(true);
      renderDestinationCards();
    };
  });
  list.querySelectorAll("[data-dest-name]").forEach((el) => {
    el.oninput = () => { draftDestinations[Number(el.dataset.destName)].name = el.value; setDrawerDirty(true); };
  });
  list.querySelectorAll("[data-dest-url]").forEach((el) => {
    el.oninput = () => { draftDestinations[Number(el.dataset.destUrl)].url = el.value; setDrawerDirty(true); };
  });
  list.querySelectorAll("[data-dest-key]").forEach((el) => {
    el.oninput = () => { draftDestinations[Number(el.dataset.destKey)].key = el.value; setDrawerDirty(true); };
  });
  list.querySelectorAll("[data-toggle-key]").forEach((btn) => {
    btn.onclick = () => {
      const input = list.querySelector(`[data-dest-key="${btn.dataset.toggleKey}"]`);
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.textContent = show ? "Hide" : "Show";
    };
  });
  list.querySelectorAll("[data-dest-del]").forEach((btn) => {
    btn.onclick = () => {
      draftDestinations.splice(Number(btn.dataset.destDel), 1);
      setDrawerDirty(true);
      renderDestinationCards();
    };
  });
}

function addDestinationPreset(presetKey) {
  const preset = PLATFORM_PRESETS[presetKey] || PLATFORM_PRESETS.custom;
  draftDestinations.push({
    id: `${presetKey}-${Date.now().toString(36)}`,
    name: preset.name,
    url: preset.url,
    key: "",
    enabled: true
  });
  setDrawerDirty(true);
  renderDestinationCards();
  const lastKey = $("destList").querySelector(`[data-dest-key="${draftDestinations.length - 1}"]`);
  if (lastKey) lastKey.focus();
}

async function saveSettingsDrawer() {
  const cleaned = draftDestinations.map((d) => ({
    ...d,
    name: (d.name || "RTMP Channel").trim(),
    url: (d.url || "").trim(),
    key: (d.key || "").trim(),
    enabled: Boolean(d.enabled)
  }));

  const badUrl = cleaned.find((d) => d.enabled && d.url && !/^rtmps?:\/\//i.test(d.url));
  if (badUrl) {
    toast(`${badUrl.name}: Server URL must start with rtmp:// or rtmps://`, "error");
    return;
  }

  await api("/api/config", {
    method: "POST",
    body: {
      churchName: ($("studioNameInput").value || "B5 Stream").trim(),
      confirmLive: $("confirmLiveCheck").checked,
      autoReconnect: $("autoReconnectCheck") ? $("autoReconnectCheck").checked : true,
      keepAwakeEnabled: $("keepAwakeCheck").checked,
      studioModeDefault: $("studioModeDefaultCheck") ? $("studioModeDefaultCheck").checked : Boolean(config.studioModeDefault),
      destinations: cleaned,
      encoder: $("encoderSelect").value,
      keyframeSec: Number($("keyframeSelect").value) || 2,
      bitrateKbps: Number($("bitrateRange").value) || 2500,
      audioBitrateKbps: Number($("audioBitrateSelect").value) || 128,
      recordLocal: $("recordLocalCheck").checked,
      recordFormat: $("recFormatSelect").value || "mp4",
      recordPrefix: ($("recPrefixInput")?.value || "B5-Stream").trim() || "B5-Stream",
      replayDurationSec: Number($("replayDurationSelect")?.value) || 30,
      recordingsDir: ($("recDirInput").value || "").trim() || config.recordingsDir,
      orientation: $("orientationSelect").value || "landscape",
      resolution: $("resSelect").value || "720p",
      fps: Number($("fpsSelect").value) || 30,
      downscaleQuality: $("qualitySelect").value || "high",
      globalMic1: $("globalMic1Select")?.value || "default",
      globalMic2: $("globalMic2Select")?.value || "disabled",
      audioSampleRate: Number($("sampleRateSelect").value) || 44100,
      audioChannels: Number($("audioChSelect").value) || 2,
      masterLimiter: $("masterLimiterCheck").checked
    }
  });
  setGuides($("settingsGuidesCheck").checked);
  mixer.setMasterLimiter($("masterLimiterCheck").checked);
  if ($("settingsMasterMonitorCheck")) {
    mixer.setMasterMonitor($("settingsMasterMonitorCheck").checked);
  }
  if ($("settingsMicMonitorMode")) {
    mixer.setDsp("mic", { monitorMode: $("settingsMicMonitorMode").value });
  }
  if ($("settingsMediaMonitorMode")) {
    mixer.setDsp("media", { monitorMode: $("settingsMediaMonitorMode").value });
  }
  updateDspBadges();
  await syncGlobalAudioDevices({ quiet: true });
  renderReplayUi();
  setDrawerDirty(false);
  toast("All studio settings applied & saved", "success", 2400);
}

async function loadRecordings() {
  try {
    const { dir, files } = await api("/api/recordings");
    $("recsDirText").textContent = dir || "";
    $("recsList").innerHTML = files.length
      ? files.map((f) => `
          <div class="rec-item">
            <span class="rec-name">${esc(f.name)}</span>
            <span class="rec-size">${f.sizeMB} MB</span>
          </div>
        `).join("")
      : `<div class="drawer-intro">No local recordings yet. Click <strong>Record</strong> in Output to record an .mp4 file.</div>`;
  } catch (e) {
    toast(e.message, "error");
  }
}

function switchDrawerTab(tab) {
  recordingHotkeyAction = null;
  document.querySelectorAll(".d-tab[data-dtab]").forEach((b) => {
    const active = b.dataset.dtab === tab;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".d-pane").forEach((p) => {
    p.classList.toggle("active", p.id === `dtab-${tab}`);
  });
  if (tab === "recordings") loadRecordings();
  if (tab === "hotkeys") renderHotkeysEditor();
  if (["general", "video", "audio", "advanced"].includes(tab)) {
    refreshSettingsDeviceViews();
  }
}

function openSettingsDrawer(tab = "channels") {
  if (!drawerDirty) syncSettingsDrawerFromConfig();
  switchDrawerTab(tab);
  drawerOpen = true;
  $("drawerBackdrop").hidden = false;
  refreshDevices({ quiet: true, skipPrompt: true }).then(() => {
    if (drawerOpen) refreshSettingsDeviceViews();
  });
}

function closeSettingsDrawer() {
  drawerOpen = false;
  $("drawerBackdrop").hidden = true;
  if (drawerDirty) syncSettingsDrawerFromConfig();
}

// ==================== PRISM / OBS ADD SOURCE CATALOG MODAL ====================
const SOURCE_CATALOG = [
  {
    group: "Video & Audio Capture",
    items: [
      { type: "camera", name: "Video Capture", desc: "Webcam, USB HDMI, ATEM, Virtual Cam" },
      { type: "mobilecam", name: "Phone Cam (QR)", desc: "Wireless iPhone / Android camera over Wi-Fi" },
      { type: "screen", name: "Display / Window", desc: "Capture monitor or app window" },
      { type: "netcam", name: "Network / PTZ Cam", desc: "RTSP, RTMP, SRT & IP cameras" },
      { type: "audio", name: "Audio Input", desc: "Mic, USB mixer or soundboard" }
    ]
  },
  {
    group: "PRISM Graphics, Music & Widgets",
    items: [
      { type: "template", name: "Animated Title", desc: "Lower-thirds, scripture & worship cards" },
      { type: "clock", name: "Live Clock / Timer", desc: "12h/24h studio clock, date or stopwatch" },
      { type: "playlist", name: "Music Playlist", desc: "Multi-track audio queue with Auto-Ducking" },
      { type: "image", name: "Image / Logo", desc: "PNG, JPG, WebP, SVG graphics" },
      { type: "slideshow", name: "Image Slideshow", desc: "Auto-cycling deck of slides" },
      { type: "media", name: "Media Source", desc: "Local MP4, WebM, MOV, MP3 files" },
      { type: "text", name: "Text / Ticker", desc: "Custom titles & scrolling marquees" },
      { type: "color", name: "Color / Gradient", desc: "Solid color or gradient backdrop" },
      { type: "browser", name: "Browser / HTML", desc: "Live web overlay or custom HTML" }
    ]
  },
  {
    group: "Broadcast & Composition",
    items: [
      { type: "scene", name: "Nested Scene", desc: "Embed another scene as a layer" },
      { type: "countdown", name: "Countdown Timer", desc: "Starting Soon timer or corner pill" },
      { type: "card", name: "Title / Standby Card", desc: "Be Right Back & custom slates" }
    ]
  }
];

let catalogSelectedType = "template";
let catalogSelectedTpl = "pro-welcome-ivory";
let catalogSelectedClock = "flip-clock";
let catalogTplCat = "all";
let catalogPreviewBg = "stage";
let catalogPreviewAnimStart = 0;
let catalogPreviewRaf = 0;

function stopCatalogPreviewLoop() {
  if (catalogPreviewRaf) {
    cancelAnimationFrame(catalogPreviewRaf);
    catalogPreviewRaf = 0;
  }
}

function drawCatalogBackdrop(ctx, w, h, mode) {
  if (mode === "light") {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#e2e8f0");
    g.addColorStop(1, "#cbd5e1");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (mode === "checker") {
    const sz = 14;
    for (let y = 0; y < h; y += sz) {
      for (let x = 0; x < w; x += sz) {
        ctx.fillStyle = ((x / sz + y / sz) % 2 === 0) ? "#18181f" : "#24242f";
        ctx.fillRect(x, y, sz, sz);
      }
    }
  } else {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.3, 20, w * 0.5, h * 0.5, w * 0.72);
    g.addColorStop(0, "#1d263b");
    g.addColorStop(0.6, "#0d111a");
    g.addColorStop(1, "#05060a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}

function getCatalogItemMeta(type) {
  for (const sec of SOURCE_CATALOG) {
    const found = sec.items.find((it) => it.type === type);
    if (found) return { ...found, group: sec.group };
  }
  return { type, name: type, desc: "", group: "" };
}

async function addSelectedCatalogSource() {
  const type = catalogSelectedType;
  const customName = ($("addSourceNameInput")?.value || "").trim();
  closeAddSourceModal();
  if (type === "template") {
    const tpl = TEXT_TEMPLATES[catalogSelectedTpl] || TEXT_TEMPLATES["pro-welcome-ivory"];
    const extra = {
      name: customName || tpl?.label || "Animated Title",
      templateStyle: catalogSelectedTpl,
      headline: tpl?.sampleHeadline || "Welcome to Church",
      subline: tpl?.sampleSubline || "Sunday Worship Service",
      badge: tpl?.sampleBadge || "WELCOME",
      accentColor: tpl?.accent || "#d4a853"
    };
    if (tpl?.fullscreen) {
      extra.transform = { ...DEFAULT_TRANSFORM, x: 0, y: 0, w: 1, h: 1 };
    }
    await createSourceDirectly("template", extra);
    return;
  }
  if (type === "clock") {
    const clk = CLOCK_STYLES[catalogSelectedClock];
    await createSourceDirectly("clock", {
      name: customName || clk?.label || "Studio Clock",
      clockStyle: catalogSelectedClock
    });
    return;
  }
  addSourceToFocusedScene(type, customName ? { name: customName } : {});
}

function renderCatalogPreviewPane() {
  stopCatalogPreviewLoop();
  const pane = $("sourceCatalogPreview");
  const confirmBtn = $("confirmAddSourceBtn");
  if (!pane) return;

  const meta = getCatalogItemMeta(catalogSelectedType);
  if (confirmBtn) confirmBtn.textContent = `+ Add ${meta.name}`;

  if (catalogSelectedType === "template") {
    const tplEntries = Object.entries(TEXT_TEMPLATES);
    const curTpl = TEXT_TEMPLATES[catalogSelectedTpl] || tplEntries[0][1];
    const cats = [
      ["all", `All (${tplEntries.length})`],
      ["welcome", "Welcome to Church"],
      ["church", "Church & Sermon"],
      ["light", "Light & Clean"],
      ["broadcast", "Broadcast TV"],
      ["minimal", "Minimal"]
    ];
    const filtered = catalogTplCat === "all"
      ? tplEntries
      : tplEntries.filter(([, t]) => (t.cat || "church") === catalogTplCat);

    pane.innerHTML = `
      <div class="prism-stage-box">
        <div class="prism-stage-bar">
          <div class="prism-stage-meta">
            <span class="mg-stage-dot"></span>
            <strong id="catStageName">${esc(curTpl.label)}</strong>
          </div>
          <div class="mg-stage-actions">
            <div class="mg-bg-pills">
              <button type="button" class="mg-bg-pill ${catalogPreviewBg === "stage" ? "active" : ""}" data-cat-bg="stage">Stage</button>
              <button type="button" class="mg-bg-pill ${catalogPreviewBg === "light" ? "active" : ""}" data-cat-bg="light">Light</button>
              <button type="button" class="mg-bg-pill ${catalogPreviewBg === "checker" ? "active" : ""}" data-cat-bg="checker">Alpha</button>
            </div>
            <button type="button" id="catReplayBtn" class="hw-btn xs primary">▶ Replay</button>
          </div>
        </div>
        <canvas id="catPreviewCanvas" class="prism-stage-canvas" width="660" height="168"></canvas>
      </div>

      <div class="preset-chips mg-cat-bar" id="catTplCats">
        ${cats.map(([k, lbl]) => `<button type="button" class="chip-btn ${catalogTplCat === k ? "active" : ""}" data-cat-tpl-filter="${k}">${esc(lbl)}</button>`).join("")}
      </div>

      <div class="prism-tpl-grid" id="catTplGrid">
        ${filtered.map(([k, t]) => `
          <button type="button" class="mg-vcard ${k === catalogSelectedTpl ? "active" : ""}" data-cat-tpl="${esc(k)}">
            <canvas class="mg-vthumb" width="280" height="106" data-cat-thumb="${esc(k)}"></canvas>
            <div class="mg-vmeta">
              <span class="mg-tile-name">${esc(t.label)}</span>
              <span class="mg-tile-cat">${esc(t.cat || "church")}</span>
            </div>
          </button>
        `).join("")}
      </div>
    `;

    // Render crisp static thumbnails for all visible templates
    pane.querySelectorAll("[data-cat-thumb]").forEach((cv) => {
      const k = cv.dataset.catThumb;
      const t = TEXT_TEMPLATES[k];
      if (!t) return;
      const c = cv.getContext("2d");
      drawCatalogBackdrop(c, cv.width, cv.height, "stage");
      const isFull = Boolean(t.fullscreen);
      const isTall = k === "pro-ivory-scripture" || k === "pro-scripture-editorial" || k === "pro-cathedral-serif";
      const tw = isFull ? cv.width : cv.width * 0.90;
      const th = isFull ? cv.height : (isTall ? cv.height * 0.78 : cv.height * 0.64);
      renderTextTemplate(c, (cv.width - tw) / 2, (cv.height - th) / 2, tw, th, isFull ? 0.34 : 0.52, {
        id: `cat-th-${k}`,
        templateStyle: k,
        headline: t.sampleHeadline || "Welcome to Church",
        subline: t.sampleSubline || "Sunday Worship Service",
        badge: t.sampleBadge || "WELCOME",
        accentColor: t.accent,
        animIn: "none",
        idleAnim: "none",
        bgOpacity: 0.95
      }, 2400, 0);
    });

    pane.querySelectorAll("[data-cat-bg]").forEach((b) => {
      b.onclick = () => {
        catalogPreviewBg = b.dataset.catBg;
        renderCatalogPreviewPane();
      };
    });
    pane.querySelectorAll("[data-cat-tpl-filter]").forEach((b) => {
      b.onclick = () => {
        catalogTplCat = b.dataset.catTplFilter;
        renderCatalogPreviewPane();
      };
    });
    const replayBtn = $("catReplayBtn");
    if (replayBtn) replayBtn.onclick = () => { catalogPreviewAnimStart = performance.now(); };

    pane.querySelectorAll("[data-cat-tpl]").forEach((card) => {
      card.onclick = () => {
        catalogSelectedTpl = card.dataset.catTpl;
        catalogPreviewAnimStart = performance.now();
        pane.querySelectorAll("[data-cat-tpl]").forEach((el) => el.classList.toggle("active", el.dataset.catTpl === catalogSelectedTpl));
        const nm = $("catStageName");
        if (nm) nm.textContent = TEXT_TEMPLATES[catalogSelectedTpl]?.label || "Animated Title";
      };
      card.ondblclick = () => {
        catalogSelectedTpl = card.dataset.catTpl;
        addSelectedCatalogSource();
      };
    });

    // Live 60fps animation stage loop (auto-replays entrance every 5s so motion is immediately visible)
    catalogPreviewAnimStart = performance.now();
    const stageCv = $("catPreviewCanvas");
    const tick = (now) => {
      if ($("addSourceBackdrop").hidden || catalogSelectedType !== "template") return;
      catalogPreviewRaf = requestAnimationFrame(tick);
      if (!stageCv) return;
      if (now - catalogPreviewAnimStart > 5200) catalogPreviewAnimStart = now;
      const c = stageCv.getContext("2d");
      drawCatalogBackdrop(c, stageCv.width, stageCv.height, catalogPreviewBg);
      const t = TEXT_TEMPLATES[catalogSelectedTpl] || TEXT_TEMPLATES["pro-welcome-ivory"];
      const isFull = Boolean(t?.fullscreen);
      const isTall = catalogSelectedTpl === "pro-ivory-scripture" || catalogSelectedTpl === "pro-scripture-editorial" || catalogSelectedTpl === "pro-cathedral-serif";
      const tw = isFull ? stageCv.width : stageCv.width * 0.86;
      const th = isFull ? stageCv.height : (isTall ? stageCv.height * 0.78 : stageCv.height * 0.64);
      renderTextTemplate(c, (stageCv.width - tw) / 2, (stageCv.height - th) / 2, tw, th, isFull ? 0.56 : 0.92, {
        id: `cat-live-${catalogSelectedTpl}`,
        templateStyle: catalogSelectedTpl,
        headline: t?.sampleHeadline || "Welcome to Church",
        subline: t?.sampleSubline || "Sunday Worship Service",
        badge: t?.sampleBadge || "WELCOME",
        accentColor: t?.accent || "#d4a853",
        animIn: "choreographed",
        idleAnim: "sheen",
        bgOpacity: 0.94
      }, now, catalogPreviewAnimStart);
    };
    catalogPreviewRaf = requestAnimationFrame(tick);
    return;
  }

  if (catalogSelectedType === "clock") {
    const clockEntries = Object.entries(CLOCK_STYLES);
    const curClk = CLOCK_STYLES[catalogSelectedClock] || clockEntries[0][1];
    pane.innerHTML = `
      <div class="prism-stage-box">
        <div class="prism-stage-bar">
          <div class="prism-stage-meta">
            <span class="mg-stage-dot"></span>
            <strong id="catClockName">${esc(curClk.label)}</strong>
          </div>
          <span class="field-hint">Live ticking preview</span>
        </div>
        <canvas id="catClockCanvas" class="prism-stage-canvas" width="660" height="168"></canvas>
      </div>
      <div class="prism-tpl-grid">
        ${clockEntries.map(([k, ck]) => `
          <button type="button" class="mg-vcard ${k === catalogSelectedClock ? "active" : ""}" data-cat-clk="${esc(k)}">
            <canvas class="mg-vthumb" width="280" height="106" data-cat-clk-thumb="${esc(k)}"></canvas>
            <div class="mg-vmeta">
              <span class="mg-tile-name">${esc(ck.label)}</span>
              <span class="mg-tile-cat">${esc(ck.cat || "clock")}</span>
            </div>
          </button>
        `).join("")}
      </div>
    `;

    pane.querySelectorAll("[data-cat-clk-thumb]").forEach((cv) => {
      const k = cv.dataset.catClkThumb;
      const c = cv.getContext("2d");
      drawCatalogBackdrop(c, cv.width, cv.height, "stage");
      renderClockWidget(c, 16, 12, cv.width - 32, cv.height - 24, 0.52, {
        id: `cat-cth-${k}`,
        clockStyle: k,
        showSeconds: true,
        accentColor: "#f59e0b",
        bgOpacity: 0.9
      }, Date.now(), 0);
    });

    pane.querySelectorAll("[data-cat-clk]").forEach((card) => {
      card.onclick = () => {
        catalogSelectedClock = card.dataset.catClk;
        pane.querySelectorAll("[data-cat-clk]").forEach((el) => el.classList.toggle("active", el.dataset.catClk === catalogSelectedClock));
        const nm = $("catClockName");
        if (nm) nm.textContent = CLOCK_STYLES[catalogSelectedClock]?.label || "Studio Clock";
      };
      card.ondblclick = () => {
        catalogSelectedClock = card.dataset.catClk;
        addSelectedCatalogSource();
      };
    });

    const clkCv = $("catClockCanvas");
    const tick = (now) => {
      if ($("addSourceBackdrop").hidden || catalogSelectedType !== "clock") return;
      catalogPreviewRaf = requestAnimationFrame(tick);
      if (!clkCv) return;
      const c = clkCv.getContext("2d");
      drawCatalogBackdrop(c, clkCv.width, clkCv.height, "stage");
      renderClockWidget(c, 90, 18, clkCv.width - 180, clkCv.height - 36, 0.92, {
        id: `cat-clive-${catalogSelectedClock}`,
        clockStyle: catalogSelectedClock,
        showSeconds: true,
        accentColor: "#f59e0b",
        bgOpacity: 0.92
      }, now, 0);
    };
    catalogPreviewRaf = requestAnimationFrame(tick);
    return;
  }

  // Clean pro preview card for all other source types
  pane.innerHTML = `
    <div class="prism-info-hero">
      <div class="prism-info-icon">${SOURCE_ICONS[meta.type] || SOURCE_ICONS.card}</div>
      <div class="prism-info-group">${esc(meta.group)}</div>
      <h4 class="prism-info-title">${esc(meta.name)}</h4>
      <p class="prism-info-desc">${esc(meta.desc)}</p>
      <button type="button" id="catHeroAddBtn" class="hw-btn primary">+ Add ${esc(meta.name)} to Scene</button>
    </div>
  `;
  const heroBtn = $("catHeroAddBtn");
  if (heroBtn) heroBtn.onclick = () => addSelectedCatalogSource();
}

function renderSourceCatalog(query = "") {
  const q = String(query || "").trim().toLowerCase();
  const grid = $("sourceCatalogGrid");
  let firstMatch = null;
  let currentStillVisible = false;

  const sectionsHtml = SOURCE_CATALOG.map((sec) => {
    const matches = q
      ? sec.items.filter((it) => `${it.name} ${it.desc} ${it.type}`.toLowerCase().includes(q))
      : sec.items;
    if (!matches.length) return "";
    if (!firstMatch) firstMatch = matches[0].type;
    if (matches.some((m) => m.type === catalogSelectedType)) currentStillVisible = true;
    return `
      <div class="prism-list-group">
        <div class="prism-list-title">${esc(sec.group)}</div>
        ${matches.map((it) => `
          <button type="button" class="prism-list-item ${it.type === catalogSelectedType ? "active" : ""}" data-catalog-select="${esc(it.type)}">
            <span class="prism-list-icon">${SOURCE_ICONS[it.type] || SOURCE_ICONS.card}</span>
            <span class="prism-list-label">${esc(it.name)}</span>
          </button>
        `).join("")}
      </div>
    `;
  }).filter(Boolean).join("");

  if (firstMatch && !currentStillVisible) catalogSelectedType = firstMatch;
  grid.innerHTML = sectionsHtml || `<div class="drawer-intro">No sources matching "${esc(query)}".</div>`;
  grid.querySelectorAll("[data-catalog-select]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.catalogSelect === catalogSelectedType);
    btn.onclick = () => {
      catalogSelectedType = btn.dataset.catalogSelect;
      grid.querySelectorAll("[data-catalog-select]").forEach((b) => b.classList.toggle("active", b.dataset.catalogSelect === catalogSelectedType));
      renderCatalogPreviewPane();
    };
    btn.ondblclick = () => {
      catalogSelectedType = btn.dataset.catalogSelect;
      addSelectedCatalogSource();
    };
  });
  renderCatalogPreviewPane();
}

function openAddSourceModal() {
  const sc = getSceneById(getFocusedSceneId());
  $("addSourceScenePill").textContent = sc?.name || "Scene 1";
  const search = $("sourceCatalogSearch");
  search.value = "";
  const nameInp = $("addSourceNameInput");
  if (nameInp) {
    nameInp.value = "";
    nameInp.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addSelectedCatalogSource();
      }
    };
  }
  const confirmBtn = $("confirmAddSourceBtn");
  if (confirmBtn) confirmBtn.onclick = () => addSelectedCatalogSource();
  $("addSourceBackdrop").hidden = false;
  renderSourceCatalog("");
  setTimeout(() => search.focus(), 20);
}

function closeAddSourceModal() {
  stopCatalogPreviewLoop();
  $("addSourceBackdrop").hidden = true;
}

// ==================== EVENT WIRING ====================
function closeMenus() {
  $("studioMenu").classList.remove("open");
  $("studioMenuBtn").setAttribute("aria-expanded", "false");
  $("healthPopover")?.classList.remove("open");
  $("healthTriggerBtn")?.setAttribute("aria-expanded", "false");
  stageEditor.hideContextMenu();
}

$("healthTriggerBtn").onclick = (e) => {
  e.stopPropagation();
  const pop = $("healthPopover");
  const wasOpen = pop.classList.contains("open");
  closeMenus();
  if (!wasOpen) {
    renderStreamHealth(state?.health);
    pop.classList.add("open");
    $("healthTriggerBtn").setAttribute("aria-expanded", "true");
  }
};
$("healthPopover").onclick = (e) => e.stopPropagation();

$("studioMenuBtn").onclick = (e) => {
  e.stopPropagation();
  const wasOpen = $("studioMenu").classList.contains("open");
  closeMenus();
  if (!wasOpen) {
    $("studioMenu").classList.add("open");
    $("studioMenuBtn").setAttribute("aria-expanded", "true");
  }
};

$("addSourceBtn").onclick = (e) => {
  e.stopPropagation();
  closeMenus();
  openAddSourceModal();
};

$("closeAddSourceBtn").onclick = closeAddSourceModal;
$("cancelAddSourceBtn").onclick = closeAddSourceModal;
$("addSourceBackdrop").onclick = (e) => { if (e.target === $("addSourceBackdrop")) closeAddSourceModal(); };
$("sourceCatalogSearch").oninput = (e) => renderSourceCatalog(e.target.value);
$("sourceCatalogSearch").onkeydown = (e) => {
  if (e.key === "Enter") {
    const first = $("sourceCatalogGrid").querySelector("[data-catalog-add]");
    if (first) first.click();
  }
};

document.addEventListener("click", (e) => {
  if (!e.target.closest(".menu-wrap")) closeMenus();
});

document.querySelectorAll("[data-menu]").forEach((item) => {
  item.onclick = () => {
    const act = item.dataset.menu;
    closeMenus();
    if (act === "add-scene") addNewScene();
    else if (act === "undo") performUndo();
    else if (act === "redo") performRedo();
    else if (act === "rescan") refreshDevices();
    else if (act === "guides") setGuides(!showGuides);
    else if (act === "projector") openProjectorWindow();
    else if (act === "dsp") dspInspector.open("mic");
    else if (act === "channels") openSettingsDrawer("channels");
    else if (act === "recordings") openSettingsDrawer("recordings");
    else if (act === "check-updates") checkForUpdates();
    else if (act === "reload-ui") applyStudioUpdate({ restartServer: pendingUpdateState.serverChanged, relaunchApp: pendingUpdateState.nativeChanged });
    else if (act === "help") helpGuide.open("quickstart");
    else if (act === "shortcuts") $("shortcutsBackdrop").hidden = false;
  };
});

if ($("updatePillBtn")) {
  $("updatePillBtn").onclick = () => {
    if (pendingUpdateState.available) {
      applyStudioUpdate({ restartServer: pendingUpdateState.serverChanged, relaunchApp: pendingUpdateState.nativeChanged });
    } else {
      checkForUpdates();
    }
  };
}
if ($("pgmUnit")) {
  $("pgmUnit").addEventListener("contextmenu", (e) => {
    if (e.defaultPrevented) return;
    openMonitorContextMenu(e, { feed: "program", targetSrc: null });
  });
}
if ($("pvwUnit")) {
  $("pvwUnit").addEventListener("contextmenu", (e) => {
    if (e.defaultPrevented) return;
    openMonitorContextMenu(e, { feed: "preview", targetSrc: null });
  });
}
window.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "r") {
    e.preventDefault();
    applyStudioUpdate({ restartServer: pendingUpdateState.serverChanged });
  }
});
if ($("helpBtn")) $("helpBtn").onclick = () => { closeMenus(); helpGuide.open("quickstart"); };

// Sources footer bar (automatically acts on selected source, or first source if none explicitly selected)
const resolveFooterSrc = () => {
  const sc = getSceneById(getFocusedSceneId());
  const sources = getSceneSources(sc);
  const id = getTargetSourceId(sources);
  if (id && !selectedSourceId) selectedSourceId = id;
  return { sc, id, src: sources.find((s) => s.id === id) };
};
$("srcUpBtn").onclick = () => {
  const { id, src } = resolveFooterSrc();
  if (id) { handleSourceTransformAction("up", id); toast(`Moved ${src?.name || "source"} up`, "info", 1400); }
};
$("srcDownBtn").onclick = () => {
  const { id, src } = resolveFooterSrc();
  if (id) { handleSourceTransformAction("down", id); toast(`Moved ${src?.name || "source"} down`, "info", 1400); }
};
$("srcFitBtn").onclick = () => {
  const { id, src } = resolveFooterSrc();
  if (id) { handleSourceTransformAction("fit", id); toast(`Fitted ${src?.name || "source"} to screen`, "info", 1400); }
};
$("srcPropsBtn").onclick = () => {
  const { sc, id } = resolveFooterSrc();
  if (sc && id) sourceProps.open(sc.id, id, "source");
};
$("srcDelBtn").onclick = () => {
  const { id, src } = resolveFooterSrc();
  if (id) { handleSourceTransformAction("delete", id); toast(`Removed ${src?.name || "source"}`, "info", 1600); }
};

// Audio DSP & Headphone Monitor triggers
$("openDspBtn").onclick = () => dspInspector.open("mic");
if ($("topDspBtn")) $("topDspBtn").onclick = () => dspInspector.open("mic");
document.querySelectorAll("[data-dsp-ch]").forEach((btn) => {
  btn.onclick = () => dspInspector.open(btn.dataset.dspCh);
});
document.querySelectorAll("[data-mon-ch]").forEach((btn) => {
  btn.onclick = () => {
    mixer.ensureContext();
    const ch = btn.dataset.monCh;
    if (ch === "master") {
      const next = mixer.setMasterMonitor(!mixer.masterMonitor);
      updateDspBadges();
      toast(
        next ? "Master Monitor ON — hearing exact broadcast mix (use headphones)" : "Master Monitor OFF",
        next ? "success" : "info",
        2400
      );
      return;
    }
    const cur = mixer.getDsp(ch);
    const curMode = cur.monitorMode || (cur.monitor ? "monitor-and-output" : "off");
    const nextMode = curMode === "off" ? "monitor-and-output" : "off";
    mixer.setDsp(ch, { monitorMode: nextMode });
    updateDspBadges();
    toast(
      nextMode !== "off"
        ? `Monitoring ${ch.toUpperCase()} in headphones (use FX for Monitor-Only mode)`
        : `${ch.toUpperCase()} monitor OFF`,
      nextMode !== "off" ? "success" : "info",
      2200
    );
  };
});

$("channelsPillBtn").onclick = (e) => { e.currentTarget.blur(); openSettingsDrawer("channels"); };
if ($("drawModeBtn")) $("drawModeBtn").onclick = (e) => { e.currentTarget.blur(); drawEngine.setActive(!drawEngine.active); };
$("studioModeBtn").onclick = (e) => { e.currentTarget.blur(); setStudioMode(!studioMode); };
$("settingsBtn").onclick = (e) => { e.currentTarget.blur(); openSettingsDrawer("general"); };

$("cutBtn").onclick = () => executeTransition("cut");
$("autoBtn").onclick = () => executeTransition(null);
$("guidesQuickBtn").onclick = (e) => { e.currentTarget.blur(); setGuides(!showGuides); };
document.querySelectorAll("[data-stage-add]").forEach((btn) => {
  btn.onclick = () => addSourceToFocusedScene(btn.dataset.stageAdd);
});
$("singleTransSelect").onchange = (e) => patchState({ transition: e.target.value });
$("studioTransSelect").onchange = (e) => patchState({ transition: e.target.value });
$("transMsSelect").onchange = (e) => patchState({ transitionMs: Number(e.target.value) });

$("addSceneBtn").onclick = addNewScene;
$("sceneRenameBtn").onclick = () => openRenameModal();
$("sceneDupBtn").onclick = duplicateFocusedScene;
$("sceneDelBtn").onclick = deleteFocusedScene;
$("rescanBtn").onclick = () => refreshDevices();

$("goLiveBtn").onclick = () => toggleLive("both");
$("recordBtn").onclick = () => toggleLive("record");
$("ftbBtn").onclick = () => patchState({ ftb: !state.ftb });

if ($("replayArmBtn")) {
  $("replayArmBtn").onclick = async () => {
    try {
      const nextArmed = !replayStatus?.armed;
      const durSec = Number(config?.replayDurationSec) || 30;
      const res = await api("/api/replay/arm", { method: "POST", body: { armed: nextArmed, durationSec: durSec } });
      replayStatus = res.replay || { armed: nextArmed, durationSec: durSec };
      renderReplayUi();
      if (replayStatus.armed) {
        mixer.ensureContext();
        // If already streaming/recording, restart recorder if not yet running, or ensure single recorder is active
        if (!mediaWs || mediaWs.readyState > 1) startMediaRecorder();
        toast(`Replay Buffer armed — rolling last ${durSec}s in memory`, "success", 2600);
      } else {
        maybeStopMediaRecorder();
        toast("Replay Buffer stopped", "info", 1800);
      }
    } catch (e) {
      toast(e.message, "error");
    }
  };
}

if ($("replaySaveBtn")) {
  $("replaySaveBtn").onclick = async () => {
    const btn = $("replaySaveBtn");
    btn.disabled = true;
    const orig = btn.textContent;
    btn.textContent = "Saving…";
    try {
      const res = await api("/api/replay/save", { method: "POST" });
      toast(`Saved highlight clip: ${res.name || "replay.mp4"}`, "success", 4500);
    } catch (e) {
      toast(e.message || "Could not save replay clip", "error");
    } finally {
      btn.textContent = orig;
      renderReplayUi();
    }
  };
}

$("cdToggleBtn").onclick = () => sendControl({ type: "countdown", action: state.countdownRunning ? "pause" : "start" });
$("cd5Btn").onclick = () => sendControl({ type: "countdown", action: "reset", seconds: 300 });
$("cd10Btn").onclick = () => sendControl({ type: "countdown", action: "reset", seconds: 600 });
$("cd15Btn").onclick = () => sendControl({ type: "countdown", action: "reset", seconds: 900 });

// Settings Window
$("closeDrawerBtn").onclick = closeSettingsDrawer;
$("closeSettingsFooterBtn").onclick = closeSettingsDrawer;
$("drawerBackdrop").onclick = (e) => { if (e.target === $("drawerBackdrop")) closeSettingsDrawer(); };
document.querySelectorAll(".d-tab[data-dtab]").forEach((b) => { b.onclick = () => switchDrawerTab(b.dataset.dtab); });
document.querySelectorAll("[data-add-preset]").forEach((b) => { b.onclick = () => addDestinationPreset(b.dataset.addPreset); });

[
  "studioNameInput", "confirmLiveCheck", "autoReconnectCheck", "keepAwakeCheck", "studioModeDefaultCheck", "settingsGuidesCheck",
  "encoderSelect", "keyframeSelect", "audioBitrateSelect", "recordLocalCheck",
  "recFormatSelect", "replayDurationSelect", "recPrefixInput", "recDirInput",
  "orientationSelect", "resSelect", "fpsSelect", "qualitySelect",
  "globalMic1Select", "globalMic2Select", "sampleRateSelect", "audioChSelect",
  "masterLimiterCheck", "settingsMasterMonitorCheck", "settingsMicMonitorMode", "settingsMediaMonitorMode"
].forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener(el.tagName === "INPUT" && el.type === "text" ? "input" : "change", () => setDrawerDirty(true));
});

// Live preview when switching OBS-style Global Mic/Aux 1 or 2 or Headphone Monitoring inside Settings → Audio
if ($("globalMic1Select")) {
  $("globalMic1Select").addEventListener("change", (e) => {
    if (config) config.globalMic1 = e.target.value;
    syncGlobalAudioDevices({ quiet: false });
  });
}
if ($("globalMic2Select")) {
  $("globalMic2Select").addEventListener("change", (e) => {
    if (config) config.globalMic2 = e.target.value;
    syncGlobalAudioDevices({ quiet: false });
  });
}
if ($("settingsMasterMonitorCheck")) {
  $("settingsMasterMonitorCheck").addEventListener("change", (e) => {
    mixer.ensureContext();
    mixer.setMasterMonitor(e.target.checked);
    updateDspBadges();
  });
}
if ($("settingsMicMonitorMode")) {
  $("settingsMicMonitorMode").addEventListener("change", (e) => {
    mixer.ensureContext();
    mixer.setDsp("mic", { monitorMode: e.target.value });
    updateDspBadges();
  });
}
if ($("settingsMediaMonitorMode")) {
  $("settingsMediaMonitorMode").addEventListener("change", (e) => {
    mixer.ensureContext();
    mixer.setDsp("media", { monitorMode: e.target.value });
    updateDspBadges();
  });
}
if ($("settingsRescanAllBtn")) $("settingsRescanAllBtn").onclick = () => refreshDevices();
if ($("settingsRescanVideoBtn")) $("settingsRescanVideoBtn").onclick = () => refreshDevices({ kind: "camera" });
if ($("settingsRescanAudioBtn")) $("settingsRescanAudioBtn").onclick = () => refreshDevices({ kind: "audio" });
if ($("settingsOpenMicPrefsBtn")) $("settingsOpenMicPrefsBtn").onclick = () => nativeBridge.openMicPrefs();

const STREAM_QUALITY_PROFILES = {
  lownet:   { label: "Low Net 480p30", res: "480p",  fps: 30, bitrate: 1500, audio: 96,  keyframe: 2 },
  church720:{ label: "Church 720p30",  res: "720p",  fps: 30, bitrate: 3000, audio: 160, keyframe: 2 },
  yt1080:   { label: "YouTube / FB 1080p30", res: "1080p", fps: 30, bitrate: 4500, audio: 192, keyframe: 2 },
  twitch60: { label: "Twitch 1080p60", res: "1080p", fps: 60, bitrate: 6000, audio: 192, keyframe: 2 }
};

document.querySelectorAll("[data-stream-profile]").forEach((btn) => {
  btn.onclick = () => {
    const prof = STREAM_QUALITY_PROFILES[btn.dataset.streamProfile];
    if (!prof) return;
    $("resSelect").value = prof.res;
    $("fpsSelect").value = String(prof.fps);
    $("bitrateRange").value = String(prof.bitrate);
    $("bitrateVal").textContent = `${prof.bitrate} kbps`;
    const audioSel = $("audioBitrateSelect");
    if (audioSel) {
      if (![...audioSel.options].some((o) => o.value === String(prof.audio))) {
        const opt = document.createElement("option");
        opt.value = String(prof.audio);
        opt.textContent = `${prof.audio} kbps (Broadcast Stereo)`;
        audioSel.appendChild(opt);
      }
      audioSel.value = String(prof.audio);
    }
    $("keyframeSelect").value = String(prof.keyframe);
    setDrawerDirty(true);
    toast(`Applied ${prof.label} (${prof.bitrate}k video · ${prof.audio}k AAC · 2s GOP) — Save Changes to apply`, "info", 3200);
  };
});

const testRtmpBtn = $("testRtmpConnBtn");
if (testRtmpBtn) {
  testRtmpBtn.onclick = async () => {
    const outEl = $("destTestResults");
    const enabled = draftDestinations.filter((d) => d.enabled);
    if (!enabled.length) {
      toast("Enable at least one RTMP channel above first.", "warn");
      return;
    }
    testRtmpBtn.disabled = true;
    testRtmpBtn.textContent = "Testing…";
    if (outEl) outEl.innerHTML = `<div class="field-hint">Testing DNS, TCP &amp; TLS handshake to ${enabled.length} destination(s)…</div>`;
    try {
      const res = await api("/api/stream/test-connection", {
        method: "POST",
        body: { destinations: draftDestinations }
      });
      if (outEl) {
        outEl.innerHTML = (res.results || []).map((r) => `
          <div class="hp-dest-row">
            <span class="hp-dest-name"><span class="hp-dest-dot ${r.ok ? "live" : "failed"}"></span>${esc(r.name)}</span>
            <span class="hp-dest-status ${r.ok ? "live" : "failed"}" title="${esc(r.detail)}">${esc(r.detail)}</span>
          </div>
        `).join("");
      }
      toast(res.ok ? "All enabled RTMP servers are reachable!" : "One or more RTMP servers failed connection test", res.ok ? "success" : "error", 3200);
    } catch (err) {
      if (outEl) outEl.innerHTML = `<div class="field-hint" style="color:#f87171">${esc(err.message)}</div>`;
      toast(err.message, "error");
    } finally {
      testRtmpBtn.disabled = false;
      testRtmpBtn.textContent = "Test Connections";
    }
  };
}

$("bitrateRange").oninput = (e) => { $("bitrateVal").textContent = `${e.target.value} kbps`; setDrawerDirty(true); };
document.querySelectorAll("[data-br-preset]").forEach((btn) => {
  btn.onclick = () => {
    $("bitrateRange").value = btn.dataset.brPreset;
    $("bitrateVal").textContent = `${btn.dataset.brPreset} kbps`;
    setDrawerDirty(true);
  };
});

document.querySelectorAll("[data-jump-dsp]").forEach((btn) => {
  btn.onclick = () => {
    closeSettingsDrawer();
    dspInspector.open(btn.dataset.jumpDsp);
  };
});

$("saveSettingsBtn").onclick = saveSettingsDrawer;
$("refreshRecsBtn").onclick = loadRecordings;
$("openRecsFolderBtn").onclick = () => api("/api/recordings/open", { method: "POST" }).catch((e) => toast(e.message, "error"));

// Scene Collections Export / Import / Reset
$("exportScenesBtn").onclick = () => {
  const payload = {
    format: "b5-stream-scene-collection",
    version: 1,
    exportedAt: new Date().toISOString(),
    churchName: config?.churchName || "B5 Stream",
    scenes: config?.scenes || []
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(config?.churchName || "b5-stream").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.b5scene.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Exported scene collection (.b5scene.json)", "success");
};

$("importScenesBtn").onclick = () => {
  const inp = $("importScenesFileInput");
  inp.value = "";
  inp.onchange = async () => {
    const file = inp.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const scenes = Array.isArray(parsed) ? parsed : parsed.scenes;
      if (!Array.isArray(scenes) || !scenes.length) throw new Error("Invalid scene collection file");
      await saveScenes(scenes);
      reconcileActiveHardware();
      toast(`Imported ${scenes.length} scene(s)`, "success");
    } catch (err) {
      toast(err.message || "Failed to import scene collection", "error");
    }
  };
  inp.click();
};

$("resetScenesBtn").onclick = async () => {
  const ok = await confirmDialog({
    title: "Reset Studio Scenes?",
    body: "This replaces your current scenes with a single clean Scene 1.",
    confirmText: "Reset Scenes",
    danger: true
  });
  if (!ok) return;
  const fresh = [{ id: "scene-1", name: "Scene 1", sources: [] }];
  patchState({ activeScene: "scene-1" });
  previewSceneId = "scene-1";
  selectedSourceId = null;
  await saveScenes(fresh);
  reconcileActiveHardware();
  toast("Reset to 1 clean scene", "info");
};

$("resetHotkeysBtn").onclick = () => {
  hotkeys = { ...DEFAULT_HOTKEYS };
  LS.set("hotkeys", JSON.stringify(hotkeys));
  recordingHotkeyAction = null;
  renderHotkeysEditor();
  toast("Hotkeys reset to defaults", "info");
};

// Rename Scene modal
$("closeSceneModal").onclick = closeRenameModal;
$("scCancelBtn").onclick = closeRenameModal;
$("scSaveBtn").onclick = saveRenameModal;
$("scNameInput").onkeydown = (e) => { if (e.key === "Enter") saveRenameModal(); };
$("sceneModalBackdrop").onclick = (e) => { if (e.target === $("sceneModalBackdrop")) closeRenameModal(); };

// Shortcuts modal
$("closeShortcutsBtn").onclick = () => { $("shortcutsBackdrop").hidden = true; };
$("shortcutsBackdrop").onclick = (e) => { if (e.target === $("shortcutsBackdrop")) $("shortcutsBackdrop").hidden = true; };

// Keyboard shortcuts (including Customizable Hotkeys, Undo/Redo, Arrow nudge, Delete source)
window.addEventListener("keydown", (e) => {
  if (recordingHotkeyAction) {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      recordingHotkeyAction = null;
      renderHotkeysEditor();
      return;
    }
    if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
    const val = e.key === " " ? "Space" : e.key.toLowerCase();
    if (/^[1-9]$/.test(val) || val === "," || val === "?") {
      toast(`"${formatHotkeyLabel(val)}" is reserved — choose another key.`, "warn", 2200);
      return;
    }
    for (const [otherAct, otherVal] of Object.entries(hotkeys)) {
      if (otherAct !== recordingHotkeyAction && otherVal && otherVal.toLowerCase() === val.toLowerCase()) {
        hotkeys[otherAct] = "";
      }
    }
    hotkeys[recordingHotkeyAction] = val;
    LS.set("hotkeys", JSON.stringify(hotkeys));
    recordingHotkeyAction = null;
    renderHotkeysEditor();
    toast(`Hotkey updated → ${formatHotkeyLabel(val)}`, "success", 1800);
    return;
  }

  if (e.key === "Escape") {
    // Let confirmDialog handle its own Escape without closing modals behind it!
    if (!$("confirmBackdrop").hidden) return;
    closeMenus();
    if (drawEngine.active) { drawEngine.setActive(false); return; }
    if (!$("shortcutsBackdrop").hidden) { $("shortcutsBackdrop").hidden = true; return; }
    if (!$("addSourceBackdrop").hidden) { closeAddSourceModal(); return; }
    if (hardwarePicker.isOpen()) { hardwarePicker.close(); return; }
    if (sourceProps.isOpen()) { sourceProps.close(); return; }
    if (dspInspector.isOpen()) { dspInspector.close(); return; }
    if (helpGuide.isOpen()) { helpGuide.close(); return; }
    if (!$("sceneModalBackdrop").hidden) { closeRenameModal(); return; }
    if (drawerOpen) { closeSettingsDrawer(); return; }
    if (selectedSourceId) { selectedSourceId = null; renderSourcesPanel(); stageEditor.syncOverlay(); return; }
  }

  if (isAnyModalOpen()) return;
  const tag = document.activeElement?.tagName;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;

  // Cmd/Ctrl + Z / Shift+Z (in Draw Mode, undo strokes instead of scene edits!)
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    if (drawEngine.active) {
      drawEngine.undo();
      return;
    }
    if (e.shiftKey) performRedo();
    else performUndo();
    return;
  }

  if (e.metaKey || e.ctrlKey || e.altKey) return;

  // Arrow keys nudge selected source on canvas (disabled while actively drawing)
  if (!drawEngine.active && selectedSourceId && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
    const sc = getSceneById(getFocusedSceneId());
    const sources = getSceneSources(sc);
    const src = sources.find((s) => s.id === selectedSourceId);
    if (src && !src.locked && isVisualSource(src)) {
      e.preventDefault();
      const { w, h } = getCanvasResolution();
      const stepPx = e.shiftKey ? 16 : 2;
      const tr = normalizeTransform(src, sources);
      if (e.key === "ArrowLeft") tr.x -= stepPx / w;
      if (e.key === "ArrowRight") tr.x += stepPx / w;
      if (e.key === "ArrowUp") tr.y -= stepPx / h;
      if (e.key === "ArrowDown") tr.y += stepPx / h;
      patchSource(sc.id, src.id, { transform: tr }, { commitHistory: false });
      return;
    }
  }

  if (!drawEngine.active && (e.key === "Backspace" || e.key === "Delete") && selectedSourceId) {
    e.preventDefault();
    handleSourceTransformAction("delete", selectedSourceId);
    return;
  }

  const matchHk = (action) => {
    const bound = hotkeys[action];
    if (!bound) return false;
    if (bound === "Space") return e.key === " ";
    return e.key.toLowerCase() === bound.toLowerCase();
  };

  if (e.key >= "1" && e.key <= "9" && config?.scenes) {
    const sc = config.scenes[Number(e.key) - 1];
    if (sc) onSceneSelect(sc.id);
  } else if (matchHk("transition") && studioMode && tag !== "BUTTON") {
    e.preventDefault();
    executeTransition(null);
  } else if (matchHk("studioMode")) {
    setStudioMode(!studioMode);
  } else if (matchHk("ftb")) {
    patchState({ ftb: !state.ftb });
  } else if (matchHk("muteMic")) {
    $("micMuteBtn").click();
  } else if (matchHk("dsp")) {
    dspInspector.open("mic");
  } else if (matchHk("guides")) {
    setGuides(!showGuides);
  } else if (matchHk("addScene")) {
    e.preventDefault();
    addNewScene();
  } else if (matchHk("addSource")) {
    e.preventDefault();
    openAddSourceModal();
  } else if (matchHk("rescan")) {
    refreshDevices();
  } else if (matchHk("record")) {
    toggleLive("record");
  } else if (matchHk("draw")) {
    drawEngine.setActive(!drawEngine.active);
  } else if (e.key === ",") {
    e.preventDefault();
    openSettingsDrawer("channels");
  } else if (e.key === "F1") {
    e.preventDefault();
    helpGuide.open("quickstart");
  } else if (e.key === "?") {
    $("shortcutsBackdrop").hidden = false;
  }
});

window.addEventListener("beforeunload", (e) => {
  if (state?.streaming || state?.recording || drawerDirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});

// ==================== BOOTSTRAP ====================
// One-time UI initialization (runs ONCE — never duplicated on /api/state retry!)
initLedMeters();
initConsoleSplitter();
initMonitorFitObserver();
initProjectorBridge();
MIXER_CHANNELS.forEach((ch) => bindChannelControls(ch));
setStudioMode(LS.get("studioMode") === "1");
setGuides(LS.get("guides") === "1");

async function connectInitialState() {
  let initial;
  try {
    initial = await api("/api/state");
  } catch (e) {
    setEngineConnected(false);
    toast(e.message, "error", 8000);
    setTimeout(connectInitialState, 2000);
    return;
  }

  config = initial.config;
  state = initial.state;
  platform = initial.platform || "darwin";
  mobileCamBase = initial.mobileCamBase || "";
  remoteUrls = initial.remoteUrls || [];
  overlayUrl = initial.overlayUrl || "";
  projectorUrl = initial.projectorUrl || "";
  if (config.studioModeDefault && LS.get("studioMode") === "") {
    setStudioMode(true);
  }
  if (initial.replay) {
    replayStatus = initial.replay;
    renderReplayUi();
  }
  ensureValidScenes();
  if (studioMode) {
    lockProgramToScene(getSceneById(state.activeScene));
  }

  compositor.update(config, state);
  compositor.start();
  await refreshDevices({ quiet: true, skipPrompt: true });

  // Auto-reconnect saved cameras, mics & native display/window captures on launch!
  let patchedMissingCam = false;
  for (const sc of config.scenes || []) {
    for (const src of getSceneSources(sc)) {
      if (src.visible === false) continue;
      if (src.type === "camera" && availableCams.length > 0) {
        const pick = src.deviceId || availableCams[0].deviceId || "__default__";
        if (!src.deviceId && pick && pick !== "__default__") {
          src.deviceId = pick;
          patchedMissingCam = true;
        }
        ensureCameraDevice(pick, { preset: src.preset || "720p30", quiet: true });
      } else if (src.type === "audio") {
        ensureMicInput(src.deviceId || "default", { quiet: true });
      } else if (src.type === "screen" && src.captureKind && src.targetId && nativeBridge.isAvailable()) {
        startNativeScreenForSource(src.id, { kind: src.captureKind, id: src.targetId, name: src.captureName || src.name });
      } else if (src.type === "netcam" && src.url) {
        connectNetcamSource(src.id, src.url, { quiet: true });
      }
    }
  }
  // Connect OBS-style Global Audio Devices (Mic/Aux 1 & 2) automatically on launch
  await syncGlobalAudioDevices({ quiet: true });
  if (patchedMissingCam) {
    api("/api/config", { method: "POST", body: { scenes: config.scenes } }).catch(() => {});
  }

  renderConfig();
  renderState();
  syncBrowserOverlays();
  requestAnimationFrame(fitMonitorUnits);
  const initFrame = studioMode ? $("pvwFrame") : $("pgmFrame");
  stageEditor.attachTo(initFrame);
  drawEngine.attachTo(initFrame);
  connectControl();
}
connectInitialState();
