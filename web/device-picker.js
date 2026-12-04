// OBS-Style Hardware Audio & Video Source Picker + Native macOS Bridge for B5 Stream.
// Supports:
//   - Native macOS Display & Window Capture with live thumbnails via WKWebView b5Native bridge
//   - AVFoundation / CoreAudio hardware discovery & hot-plug notifications
//   - Camera live preview + Resolution/FPS presets + Mirror H
//   - Audio Input live signal test meter + System Default + Multi-Mic
//   - OBS-style "Create New" vs "Add Existing" source reuse across scenes

import { getSceneSources } from "./compositor.js";

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export const CAMERA_PRESETS = {
  "720p30":  { label: "HD 1280 × 720 · 30 fps (Recommended)", width: 1280, height: 720, fps: 30 },
  "1080p30": { label: "Full HD 1920 × 1080 · 30 fps", width: 1920, height: 1080, fps: 30 },
  "1080p60": { label: "Full HD 1920 × 1080 · 60 fps", width: 1920, height: 1080, fps: 60 },
  "720p60":  { label: "HD 1280 × 720 · 60 fps", width: 1280, height: 720, fps: 60 },
  "480p30":  { label: "Compact 640 × 480 · 30 fps (Low CPU)", width: 640, height: 480, fps: 30 }
};

// ==================== NATIVE MACOS BRIDGE ====================
const pendingReqs = new Map();
let reqSeq = 1;

window.__b5NativeResolve = (reqId, payload) => {
  const entry = pendingReqs.get(reqId);
  if (!entry) return;
  pendingReqs.delete(reqId);
  clearTimeout(entry.timer);
  entry.resolve(payload);
};

export const nativeBridge = {
  isAvailable() {
    return Boolean(window.webkit?.messageHandlers?.b5Native);
  },

  call(action, params = {}, timeoutMs = 6000) {
    if (!this.isAvailable()) return Promise.resolve(null);
    const reqId = `r${reqSeq++}_${Date.now().toString(36)}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pendingReqs.delete(reqId);
        resolve(null);
      }, timeoutMs);
      pendingReqs.set(reqId, { resolve, timer });
      try {
        window.webkit.messageHandlers.b5Native.postMessage({ action, reqId, ...params });
      } catch {
        clearTimeout(timer);
        pendingReqs.delete(reqId);
        resolve(null);
      }
    });
  },

  listSources(includeThumbs = true) {
    return this.call("listSources", { includeThumbs }, 8000);
  },
  requestScreenPermission() {
    return this.call("requestScreenPermission");
  },
  openScreenPrefs() {
    return this.call("openScreenPrefs");
  },
  openMicPrefs() {
    return this.call("openMicPrefs");
  },
  startCapture({ captureId, kind, targetId, fps = 20, maxWidth = 1280 }) {
    return this.call("startCapture", { captureId, kind, targetId: Number(targetId), fps, maxWidth });
  },
  stopCapture(captureId) {
    return this.call("stopCapture", { captureId });
  },
  startCameraCapture({ captureId, deviceUID = "", maxWidth = 1280, fps = 25 }) {
    return this.call("startCameraCapture", { captureId, deviceUID, maxWidth, fps }, 12000);
  },
  stopCameraCapture(captureId) {
    return this.call("stopCameraCapture", { captureId });
  },
  startAudioCapture({ captureId, deviceUID = "" }) {
    return this.call("startAudioCapture", { captureId, deviceUID }, 12000);
  },
  stopAudioCapture(captureId) {
    return this.call("stopAudioCapture", { captureId });
  }
};

// ==================== OBS-STYLE HARDWARE SOURCE PICKER MODAL ====================
export function createHardwareSourcePicker({
  getScenes,
  getFocusedSceneId,
  getAvailableCams,
  getAvailableMics,
  unlockAndRefreshDevices,
  onConfirmCamera,
  onConfirmScreen,
  onConfirmAudio,
  onReuseExisting,
  onToast
}) {
  const backdrop = $("devicePickerBackdrop");
  const titleEl = $("devicePickerTitle");
  const bodyEl = $("devicePickerBody");
  const confirmBtn = $("devicePickerConfirmBtn");
  const modeTabBar = $("devicePickerModeTabs");

  let kind = null; // "camera" | "screen" | "audio"
  let tab = "new"; // "new" | "existing"
  let screenSubTab = "displays"; // "displays" | "windows"
  let nativeData = null;

  // Draft selections while modal is open
  let draftName = "";
  let draftDeviceId = "";
  let draftPreset = "720p30";
  let draftMirror = false;
  let draftScreenTarget = null; // { kind: "display"|"window", id, name }
  let draftExistingRef = null;

  // Live preview handles (cleaned up immediately on close; previewToken cancels stale async starts!)
  let previewToken = 0;
  let previewCamStream = null;
  let previewNativeCamActive = false;
  let previewNativeAudioActive = false;
  let previewAudioStream = null;
  let previewAudioCtx = null;
  let previewAudioRaf = null;

  function stopPreviews() {
    previewToken += 1;
    if (previewNativeCamActive) {
      previewNativeCamActive = false;
      window.__b5PickerPreviewFrame = null;
      nativeBridge.stopCameraCapture("picker-cam-preview");
    }
    if (previewNativeAudioActive) {
      previewNativeAudioActive = false;
      window.__b5PickerAudioLevel = null;
      nativeBridge.stopAudioCapture("picker-mic-preview");
    }
    if (previewCamStream) {
      previewCamStream.getTracks().forEach((t) => t.stop());
      previewCamStream = null;
    }
    if (previewAudioRaf) {
      cancelAnimationFrame(previewAudioRaf);
      previewAudioRaf = null;
    }
    if (previewAudioStream) {
      previewAudioStream.getTracks().forEach((t) => t.stop());
      previewAudioStream = null;
    }
    if (previewAudioCtx) {
      previewAudioCtx.close().catch(() => {});
      previewAudioCtx = null;
    }
  }

  function close() {
    stopPreviews();
    backdrop.hidden = true;
    kind = null;
  }

  function getReusableSources(type) {
    const focusedId = getFocusedSceneId();
    const out = [];
    const seen = new Set();
    for (const sc of getScenes()) {
      if (sc.id === focusedId) continue;
      for (const src of getSceneSources(sc)) {
        if (src.type !== type) continue;
        const key = `${src.name}|${src.deviceId || ""}|${src.captureKind || ""}|${src.targetId || ""}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ sceneName: sc.name, src });
      }
    }
    return out;
  }

  async function startCameraPreview(deviceId, presetKey) {
    stopPreviews();
    const myToken = previewToken;
    const vid = $("dpCamPreviewVideo");
    const img = $("dpCamPreviewImg");
    const status = $("dpCamPreviewStatus");
    const p = CAMERA_PRESETS[presetKey] || CAMERA_PRESETS["720p30"];

    if (status) status.textContent = "Connecting camera…";

    // Native macOS AVFoundation camera preview (zero WKWebView getUserMedia bugs!)
    if (nativeBridge.isAvailable() && img) {
      if (vid) vid.hidden = true;
      img.hidden = false;
      img.style.transform = draftMirror ? "scaleX(-1)" : "";
      previewNativeCamActive = true;
      window.__b5PickerPreviewFrame = (dataUrl, w, h) => {
        if (!previewNativeCamActive || myToken !== previewToken) return;
        img.src = dataUrl;
        if (status) status.textContent = `${w}×${h} · Live`;
      };
      const res = await nativeBridge.startCameraCapture({
        captureId: "picker-cam-preview",
        deviceUID: deviceId === "__default__" ? "" : (deviceId || ""),
        maxWidth: p.width,
        fps: Math.min(25, p.fps)
      });
      if (myToken !== previewToken || backdrop.hidden) {
        nativeBridge.stopCameraCapture("picker-cam-preview");
        return;
      }
      if (!res?.ok && status) {
        status.textContent = res?.info || "Camera permission needed";
      }
      return;
    }

    if (!vid) return;
    if (img) img.hidden = true;
    vid.hidden = false;
    const videoConstraint = {
      width: { ideal: p.width },
      height: { ideal: p.height },
      frameRate: { ideal: p.fps }
    };
    if (deviceId && deviceId !== "__default__") videoConstraint.deviceId = { exact: deviceId };

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint, audio: false });
      if (myToken !== previewToken || backdrop.hidden) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      previewCamStream = stream;
      vid.srcObject = previewCamStream;
      await vid.play();
      if (myToken !== previewToken || backdrop.hidden) {
        stopPreviews();
        return;
      }
      vid.style.transform = draftMirror ? "scaleX(-1)" : "";
      const track = previewCamStream.getVideoTracks()[0];
      const settings = track?.getSettings?.() || {};
      if (status) {
        status.textContent = settings.width
          ? `${settings.width}×${settings.height}${settings.frameRate ? ` · ${Math.round(settings.frameRate)}fps` : ""}`
          : "Live Preview";
      }
      const cams = getAvailableCams();
      if (cams.some((c) => !c.label)) {
        await unlockAndRefreshDevices({ quiet: true, skipPrompt: true });
        if (myToken === previewToken && !backdrop.hidden) populateCameraDropdown();
      }
    } catch (err) {
      if (myToken === previewToken && status) {
        status.textContent = err.name === "NotReadableError" ? "Camera busy in another app" : "No preview signal";
      }
    }
  }

  async function startMicPreview(deviceId) {
    stopPreviews();
    const myToken = previewToken;
    const fill = $("dpMicMeterFill");
    const dbEl = $("dpMicMeterDb");
    if (!fill) return;

    // Native macOS AVFoundation microphone live level test (100% immune to WKWebView silence!)
    if (nativeBridge.isAvailable()) {
      previewNativeAudioActive = true;
      if (dbEl) dbEl.textContent = "Listening…";
      window.__b5PickerAudioLevel = (rmsDb) => {
        if (!previewNativeAudioActive || myToken !== previewToken) return;
        const db = Math.max(-60, Math.min(0, (Number(rmsDb) || -60) + 6));
        const pct = db <= -59.5 ? 0 : Math.round(((db + 60) / 60) * 100);
        fill.style.width = `${pct}%`;
        fill.className = `dp-meter-fill ${pct > 85 ? "hot" : pct > 62 ? "warm" : ""}`;
        if (dbEl) dbEl.textContent = db <= -59.5 ? "-∞ dB" : `${db.toFixed(1)} dB`;
      };
      const res = await nativeBridge.startAudioCapture({
        captureId: "picker-mic-preview",
        deviceUID: deviceId === "default" ? "" : (deviceId || "")
      });
      if (myToken !== previewToken || backdrop.hidden) {
        nativeBridge.stopAudioCapture("picker-mic-preview");
        return;
      }
      if (!res?.ok && dbEl) {
        dbEl.textContent = res?.info || "Mic permission needed";
      }
      return;
    }

    try {
      const audioConstraint = {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      };
      if (deviceId && deviceId !== "default") audioConstraint.deviceId = { exact: deviceId };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint, video: false });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
      if (myToken !== previewToken || backdrop.hidden) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      previewAudioStream = stream;
      const AC = window.AudioContext || window.webkitAudioContext;
      previewAudioCtx = new AC();
      if (previewAudioCtx.state === "suspended") {
        previewAudioCtx.resume().catch(() => {});
      }
      const src = previewAudioCtx.createMediaStreamSource(previewAudioStream);
      const analyser = previewAudioCtx.createAnalyser();
      analyser.fftSize = 256;
      const zeroSink = previewAudioCtx.createGain();
      zeroSink.gain.value = 0;
      src.connect(analyser);
      analyser.connect(zeroSink);
      zeroSink.connect(previewAudioCtx.destination);
      const useFloat = typeof analyser.getFloatTimeDomainData === "function";
      const buf = useFloat ? new Float32Array(analyser.fftSize) : new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!previewAudioCtx || myToken !== previewToken) return;
        let sum = 0;
        if (useFloat) {
          analyser.getFloatTimeDomainData(buf);
          for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        } else {
          analyser.getByteTimeDomainData(buf);
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
        }
        const rms = Math.sqrt(sum / buf.length);
        const db = rms > 0.0003 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms) + 6)) : -60;
        const pct = db <= -60 ? 0 : Math.round(((db + 60) / 60) * 100);
        fill.style.width = `${pct}%`;
        fill.className = `dp-meter-fill ${pct > 85 ? "hot" : pct > 62 ? "warm" : ""}`;
        if (dbEl) dbEl.textContent = db <= -59.5 ? "-∞ dB" : `${db.toFixed(1)} dB`;
        previewAudioRaf = requestAnimationFrame(tick);
      };
      previewAudioRaf = requestAnimationFrame(tick);
    } catch {
      if (myToken === previewToken && dbEl) dbEl.textContent = "Permission needed";
    }
  }

  function populateCameraDropdown() {
    const sel = $("dpCamSelect");
    if (!sel) return;
    const cams = getAvailableCams();
    sel.innerHTML = cams.length
      ? cams.map((c, i) => {
          const val = c.deviceId || "__default__";
          const label = c.label || `Camera ${i + 1}`;
          return `<option value="${esc(val)}" ${val === draftDeviceId ? "selected" : ""}>${esc(label)}</option>`;
        }).join("")
      : `<option value="">No cameras detected</option>`;
  }

  function renderExistingTab() {
    const reusable = getReusableSources(kind);
    if (!reusable.length) {
      bodyEl.innerHTML = `<div class="drawer-intro">No existing ${esc(kind)} sources found in other scenes yet. Switch to <strong>Create New</strong> to add one.</div>`;
      confirmBtn.disabled = true;
      return;
    }
    if (!draftExistingRef) draftExistingRef = reusable[0].src;
    confirmBtn.disabled = false;
    confirmBtn.textContent = "Add Existing Source";

    bodyEl.innerHTML = `
      <div class="field-hint">Reuse an already-configured source from another scene (just like OBS Studio):</div>
      <div class="dp-existing-list">
        ${reusable.map((item, idx) => {
          const active = draftExistingRef === item.src;
          const detail = item.src.captureName || item.src.deviceLabel || item.src.preset || item.src.type;
          return `
            <button class="dp-existing-row ${active ? "selected" : ""}" data-ex-idx="${idx}">
              <div>
                <div class="dp-ex-name">${esc(item.src.name)}</div>
                <div class="dp-ex-sub">From ${esc(item.sceneName)} · ${esc(detail)}</div>
              </div>
              <span class="dest-status ${active ? "ready" : ""}">${active ? "Selected" : "Reuse"}</span>
            </button>
          `;
        }).join("")}
      </div>
    `;

    bodyEl.querySelectorAll("[data-ex-idx]").forEach((btn) => {
      btn.onclick = () => {
        draftExistingRef = reusable[Number(btn.dataset.exIdx)].src;
        renderExistingTab();
      };
    });
  }

  function renderCameraBody() {
    const cams = getAvailableCams();
    if (!draftDeviceId && cams.length) draftDeviceId = cams[0].deviceId || "__default__";
    confirmBtn.disabled = cams.length === 0;
    confirmBtn.textContent = "Add Camera";

    bodyEl.innerHTML = `
      <div class="dp-preview-stage">
        <video id="dpCamPreviewVideo" autoplay playsinline muted></video>
        <img id="dpCamPreviewImg" alt="" hidden />
        <span id="dpCamPreviewStatus" class="dp-preview-badge">Preview</span>
      </div>
      <div class="form-group">
        <label>Source Name</label>
        <input id="dpNameInput" class="hw-input" value="${esc(draftName)}" placeholder="e.g. Main Camera, Guest Cam" />
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label>Camera / Capture Card</label>
          <select id="dpCamSelect" class="hw-select"></select>
        </div>
        <div class="form-group">
          <label>Resolution &amp; Frame Rate</label>
          <select id="dpPresetSelect" class="hw-select">
            ${Object.entries(CAMERA_PRESETS).map(([k, p]) => `<option value="${k}" ${k === draftPreset ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
          </select>
        </div>
      </div>
      <label class="toggle-row">
        <div>
          <div class="toggle-title">Mirror Horizontally</div>
          <div class="toggle-sub">Flip webcam left-to-right (ideal for front-facing cameras)</div>
        </div>
        <input id="dpMirrorCheck" type="checkbox" class="hw-switch" ${draftMirror ? "checked" : ""} />
      </label>
    `;

    populateCameraDropdown();
    $("dpNameInput").oninput = (e) => { draftName = e.target.value; };
    $("dpCamSelect").onchange = (e) => {
      draftDeviceId = e.target.value;
      startCameraPreview(draftDeviceId, draftPreset);
    };
    $("dpPresetSelect").onchange = (e) => {
      draftPreset = e.target.value;
      startCameraPreview(draftDeviceId, draftPreset);
    };
    $("dpMirrorCheck").onchange = (e) => {
      draftMirror = e.target.checked;
      const vid = $("dpCamPreviewVideo");
      const img = $("dpCamPreviewImg");
      if (vid) vid.style.transform = draftMirror ? "scaleX(-1)" : "";
      if (img) img.style.transform = draftMirror ? "scaleX(-1)" : "";
    };

    if (draftDeviceId || cams.length) {
      startCameraPreview(draftDeviceId, draftPreset);
    }
  }

  function renderScreenBody() {
    const isNative = nativeBridge.isAvailable();
    if (!isNative) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = "Choose Screen / Window…";
      bodyEl.innerHTML = `
        <div class="form-group">
          <label>Source Name</label>
          <input id="dpNameInput" class="hw-input" value="${esc(draftName)}" placeholder="e.g. Main Display, Slides Window" />
        </div>
        <div class="drawer-intro">
          Click <strong>Choose Screen / Window…</strong> to open your browser's Display &amp; Window capture picker (including tab/system audio where supported).
        </div>
      `;
      $("dpNameInput").oninput = (e) => { draftName = e.target.value; };
      return;
    }

    const hasPerm = Boolean(nativeData?.permissions?.screen);
    const displays = nativeData?.displays || [];
    const windows = nativeData?.windows || [];
    const items = screenSubTab === "displays" ? displays : windows;

    if (!draftScreenTarget && displays.length) {
      draftScreenTarget = { kind: "display", id: displays[0].id, name: displays[0].name };
    }
    confirmBtn.disabled = !draftScreenTarget;
    confirmBtn.textContent = draftScreenTarget?.kind === "window" ? "Add Window Capture" : "Add Display Capture";

    bodyEl.innerHTML = `
      ${!hasPerm ? `
        <div class="dp-perm-banner">
          <div>
            <div class="toggle-title">macOS Screen Recording Permission Needed</div>
            <div class="toggle-sub">Grant Screen Recording access to capture displays &amp; app windows natively inside B5 Stream.</div>
          </div>
          <div class="form-inline">
            <button id="dpGrantScreenBtn" class="hw-btn xs primary">Grant Access</button>
            <button id="dpOpenPrefsBtn" class="hw-btn xs">Open Settings</button>
          </div>
        </div>
      ` : ""}

      <div class="form-inline" style="justify-content:space-between">
        <div class="drawer-tabs sm">
          <button class="d-tab ${screenSubTab === "displays" ? "active" : ""}" data-sc-tab="displays">Displays (${displays.length})</button>
          <button class="d-tab ${screenSubTab === "windows" ? "active" : ""}" data-sc-tab="windows">App Windows (${windows.length})</button>
        </div>
        <button id="dpRefreshScreenBtn" class="hw-btn xs">Refresh List</button>
      </div>

      <div class="dp-capture-grid">
        ${items.length ? items.map((it) => {
          const itemKind = screenSubTab === "displays" ? "display" : "window";
          const selected = draftScreenTarget && draftScreenTarget.kind === itemKind && Number(draftScreenTarget.id) === Number(it.id);
          return `
            <button class="dp-cap-card ${selected ? "selected" : ""}" data-cap-kind="${itemKind}" data-cap-id="${Number(it.id) || 0}" data-cap-name="${esc(it.name)}">
              <div class="dp-cap-thumb">
                ${it.thumb && String(it.thumb).startsWith("data:image/") ? `<img src="${esc(it.thumb)}" alt="" />` : `<div class="dp-cap-placeholder">${Number(it.width) || 0}×${Number(it.height) || 0}</div>`}
              </div>
              <div class="dp-cap-meta">
                <span class="dp-cap-title">${esc(it.name)}</span>
                <span class="dp-cap-res">${Number(it.width) || 0}×${Number(it.height) || 0}</span>
              </div>
            </button>
          `;
        }).join("") : `<div class="drawer-intro" style="grid-column:1/-1">No ${screenSubTab} available. ${!hasPerm ? "Grant Screen Recording access above and click Refresh." : "Open an app window and click Refresh."}</div>`}
      </div>

      <div class="form-group">
        <label>Source Name</label>
        <input id="dpNameInput" class="hw-input" value="${esc(draftName)}" placeholder="e.g. Main Display, Keynote Slides" />
      </div>
    `;

    $("dpNameInput").oninput = (e) => { draftName = e.target.value; };
    bodyEl.querySelectorAll("[data-sc-tab]").forEach((btn) => {
      btn.onclick = () => { screenSubTab = btn.dataset.scTab; renderScreenBody(); };
    });
    $("dpRefreshScreenBtn").onclick = async () => {
      nativeData = await nativeBridge.listSources(true);
      renderScreenBody();
    };
    const grantBtn = $("dpGrantScreenBtn");
    if (grantBtn) {
      grantBtn.onclick = async () => {
        await nativeBridge.requestScreenPermission();
        nativeData = await nativeBridge.listSources(true);
        renderScreenBody();
      };
    }
    const prefsBtn = $("dpOpenPrefsBtn");
    if (prefsBtn) {
      prefsBtn.onclick = () => nativeBridge.openScreenPrefs();
    }
    bodyEl.querySelectorAll("[data-cap-id]").forEach((card) => {
      card.onclick = () => {
        const capKind = card.dataset.capKind;
        const capId = Number(card.dataset.capId);
        const capName = card.dataset.capName;
        draftScreenTarget = { kind: capKind, id: capId, name: capName };
        if (!draftName || draftName === "Screen Capture" || draftName.startsWith("Main Display") || draftName.startsWith("Display ")) {
          draftName = capName.length > 28 ? capName.slice(0, 28) + "…" : capName;
        }
        renderScreenBody();
      };
    });
  }

  function renderAudioBody() {
    const mics = getAvailableMics();
    const nativeMics = nativeData?.mics || [];
    const defaultNative = nativeMics.find((m) => m.isDefault);
    if (!draftDeviceId) draftDeviceId = "default";
    confirmBtn.disabled = false;
    confirmBtn.textContent = "Add Audio Input";

    const opts = `<option value="default" ${draftDeviceId === "default" ? "selected" : ""}>System Default${defaultNative ? ` (${esc(defaultNative.name)})` : ""}</option>` +
      mics.map((m, i) => {
        if (m.deviceId === "default") return "";
        const label = m.label || nativeMics[i]?.name || `Audio Input ${i + 1}`;
        return `<option value="${esc(m.deviceId)}" ${m.deviceId === draftDeviceId ? "selected" : ""}>${esc(label)}</option>`;
      }).join("");

    const micPerm = nativeData?.permissions?.microphone;
    const micDenied = nativeBridge.isAvailable() && (micPerm === 1 || micPerm === 2);

    bodyEl.innerHTML = `
      ${micDenied ? `
        <div class="dp-perm-banner">
          <div>
            <div class="toggle-title">macOS Microphone Permission Needed</div>
            <div class="toggle-sub">Allow B5 Stream in System Preferences → Security &amp; Privacy → Microphone.</div>
          </div>
          <div class="form-inline">
            <button id="dpOpenMicPrefsBtn" class="hw-btn xs primary">Open Mic Settings</button>
          </div>
        </div>
      ` : ""}
      <div class="form-group">
        <label>Source Name</label>
        <input id="dpNameInput" class="hw-input" value="${esc(draftName)}" placeholder="e.g. Host Mic, Soundboard, USB Interface" />
      </div>
      <div class="form-group">
        <label>Microphone / Audio Interface</label>
        <select id="dpMicSelect" class="hw-select">${opts}</select>
      </div>
      <div class="dsp-card">
        <div class="dsp-card-head">
          <span class="dsp-card-title">Live Input Level Test</span>
          <span id="dpMicMeterDb" class="mono-val">-∞ dB</span>
        </div>
        <div class="dp-meter-track">
          <div id="dpMicMeterFill" class="dp-meter-fill"></div>
        </div>
        <div class="field-hint">Speak or play audio to verify this input is live before adding. Multiple Audio Inputs mix together cleanly into the Mic bus.</div>
      </div>
    `;

    const micPrefsBtn = $("dpOpenMicPrefsBtn");
    if (micPrefsBtn) micPrefsBtn.onclick = () => nativeBridge.openMicPrefs();

    $("dpNameInput").oninput = (e) => { draftName = e.target.value; };
    $("dpMicSelect").onchange = (e) => {
      draftDeviceId = e.target.value;
      startMicPreview(draftDeviceId);
    };
    startMicPreview(draftDeviceId);
  }

  function render() {
    stopPreviews();
    modeTabBar.querySelectorAll(".d-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.dpTab === tab);
    });
    if (tab === "existing") {
      renderExistingTab();
      return;
    }
    if (kind === "camera") renderCameraBody();
    else if (kind === "screen") renderScreenBody();
    else if (kind === "audio") renderAudioBody();
  }

  modeTabBar.querySelectorAll(".d-tab").forEach((b) => {
    b.onclick = () => { tab = b.dataset.dpTab; render(); };
  });

  $("closeDevicePickerBtn").onclick = close;
  $("devicePickerCancelBtn").onclick = close;
  backdrop.onclick = (e) => { if (e.target === backdrop) close(); };

  confirmBtn.onclick = async () => {
    if (tab === "existing" && draftExistingRef) {
      const ref = draftExistingRef;
      close();
      await onReuseExisting(ref);
      return;
    }

    if (kind === "camera") {
      const sel = $("dpCamSelect");
      const label = sel?.selectedOptions?.[0]?.textContent || "Camera";
      const payload = {
        name: (draftName || label || "Camera").trim(),
        deviceId: draftDeviceId,
        deviceLabel: label,
        preset: draftPreset,
        flipH: draftMirror
      };
      close();
      await onConfirmCamera(payload);
    } else if (kind === "screen") {
      const payload = {
        name: (draftName || draftScreenTarget?.name || "Screen Capture").trim(),
        nativeTarget: draftScreenTarget
      };
      close();
      await onConfirmScreen(payload);
    } else if (kind === "audio") {
      const sel = $("dpMicSelect");
      const label = sel?.selectedOptions?.[0]?.textContent || "Audio Input";
      const payload = {
        name: (draftName || (draftDeviceId === "default" ? "System Default Mic" : label)).trim(),
        deviceId: draftDeviceId,
        deviceLabel: label
      };
      close();
      await onConfirmAudio(payload);
    }
  };

  return {
    async open(sourceKind, initialName = "") {
      kind = sourceKind;
      tab = "new";
      draftExistingRef = null;
      draftDeviceId = "";
      draftPreset = "720p30";
      draftMirror = false;
      draftScreenTarget = null;
      screenSubTab = "displays";

      const titles = {
        camera: "Add Camera / Capture Device",
        screen: "Add Display or Window Capture",
        audio: "Add Audio Input Capture"
      };
      const trimmedInit = String(initialName || "").trim();
      draftName = trimmedInit || (kind === "camera" ? "Camera" : kind === "screen" ? "Screen Capture" : "Audio Input");
      titleEl.textContent = titles[kind] || "Add Source";

      const existingCount = getReusableSources(kind).length;
      const exTab = modeTabBar.querySelector('[data-dp-tab="existing"]');
      if (exTab) exTab.textContent = `Add Existing (${existingCount})`;

      backdrop.hidden = false;
      const openToken = ++previewToken;
      bodyEl.innerHTML = `<div class="drawer-intro">Scanning hardware devices…</div>`;

      // Unlock real WebKit labels + query native macOS AVFoundation / CoreGraphics
      if (kind === "camera" || kind === "audio") {
        await unlockAndRefreshDevices({ quiet: true, kind });
      }
      if (openToken !== previewToken || backdrop.hidden) return;
      if (nativeBridge.isAvailable()) {
        nativeData = await nativeBridge.listSources(kind === "screen");
      }
      if (openToken !== previewToken || backdrop.hidden) return;
      render();
    },
    close,
    isOpen: () => !backdrop.hidden
  };
}
