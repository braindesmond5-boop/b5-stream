// Source Properties, Transform & Video Filters Inspector + Pro Audio DSP Inspector for B5 Stream.
import {
  getSceneSources,
  isVisualSource,
  normalizeTransform,
  DEFAULT_TRANSFORM,
  DEFAULT_FILTERS,
  MOOD_PRESETS,
  TEXT_TEMPLATES,
  CLOCK_STYLES,
  ENTRANCE_ANIMS,
  IDLE_ANIMS
} from "./compositor.js";
import {
  renderTextTemplate,
  renderClockWidget,
  renderRichTextOverlay
} from "./motion-graphics.js";
import { DEFAULT_DSP, DSP_PRESETS } from "./audio.js";
import { CAMERA_PRESETS } from "./device-picker.js";
import { renderQrSvg } from "./qr.js";

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function uploadAssetFile(file) {
  const res = await fetch("/api/assets/upload", {
    method: "POST",
    headers: { "X-Filename": encodeURIComponent(file.name || "asset.bin") },
    body: file
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
  return data;
}

const FONT_OPTIONS = [
  { label: "SF Pro / System Sans", value: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', sans-serif" },
  { label: "Bold Impact / Display", value: "Impact, 'Arial Black', sans-serif" },
  { label: "Classic Serif (Georgia)", value: "Georgia, 'Times New Roman', serif" },
  { label: "Monospace (SF Mono)", value: "ui-monospace, 'SF Mono', Menlo, monospace" }
];

export function createSourcePropsInspector({
  getScene,
  getScenes,
  getAvailableCams,
  getCanvasResolution,
  compositor,
  isScreenActive,
  onPatchSource,
  onSelectCameraForSource,
  onToggleScreen,
  onConnectNetcam,
  getMobileCamUrl,
  isMobileCamConnected,
  onRequestMobileOffer,
  onToast
}) {
  let ctx = null; // { sceneId, sourceId, tab }
  let tplCatFilter = "all";
  let clockCatFilter = "all";
  let stageBackdrop = "dark"; // "dark" | "checker" | "stage"
  let mgPreviewRaf = null;
  let mgPreviewAnimStart = performance.now();

  const stopMgPreviewLoop = () => {
    if (mgPreviewRaf) {
      cancelAnimationFrame(mgPreviewRaf);
      mgPreviewRaf = null;
    }
  };

  function drawStageBackdrop(c, W, H, mode) {
    if (mode === "checker") {
      c.fillStyle = "#18181f";
      c.fillRect(0, 0, W, H);
      c.fillStyle = "#22222c";
      const cell = 18;
      for (let y = 0; y < H; y += cell) {
        for (let x = (Math.floor(y / cell) % 2) * cell; x < W; x += cell * 2) {
          c.fillRect(x, y, cell, cell);
        }
      }
    } else if (mode === "stage") {
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#1e293b");
      g.addColorStop(0.5, "#312e81");
      g.addColorStop(1, "#0f172a");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      const spot = c.createRadialGradient(W * 0.5, H * 0.3, 12, W * 0.5, H * 0.5, W * 0.55);
      spot.addColorStop(0, "rgba(251, 191, 36, 0.22)");
      spot.addColorStop(1, "rgba(0, 0, 0, 0)");
      c.fillStyle = spot;
      c.fillRect(0, 0, W, H);
    } else {
      const g = c.createRadialGradient(W * 0.5, H * 0.4, 20, W * 0.5, H * 0.5, W * 0.65);
      g.addColorStop(0, "#13131b");
      g.addColorStop(1, "#050508");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = "rgba(255,255,255,0.03)";
      c.lineWidth = 1;
      for (let gx = 40; gx < W; gx += 40) { c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, H); c.stroke(); }
      for (let gy = 40; gy < H; gy += 40) { c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke(); }
    }
  }

  function startMgPreviewLoop(getBoundSrc) {
    stopMgPreviewLoop();
    const canvas = $("mgStageCanvas");
    if (!canvas) return;
    const c = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    let lastDraw = 0;

    const tick = (now) => {
      if (!ctx || backdrop.hidden || ctx.tab !== "source" || !document.body.contains(canvas)) {
        mgPreviewRaf = null;
        return;
      }
      mgPreviewRaf = requestAnimationFrame(tick);
      if (now - lastDraw < 30) return; // ~33 fps smooth preview without hogging CPU
      lastDraw = now;

      const src = getBoundSrc();
      if (!src) return;
      c.clearRect(0, 0, W, H);
      drawStageBackdrop(c, W, H, stageBackdrop);

      const s = 1.0;
      if (src.type === "template") {
        const st = src.templateStyle || "pro-welcome-ivory";
        const isFull = Boolean(TEXT_TEMPLATES[st]?.fullscreen);
        const isTall = st === "pro-ivory-scripture" || st === "pro-scripture-editorial" || st === "pro-cathedral-serif";
        const bw = isFull ? Math.round(W * 0.94) : Math.round(W * (isTall ? 0.80 : 0.86));
        const bh = isFull ? Math.round(H * 0.90) : Math.round(H * (isTall ? 0.72 : 0.48));
        const bx = Math.round((W - bw) / 2);
        const by = Math.round((H - bh) / 2);
        renderTextTemplate(c, bx, by, bw, bh, isFull ? 0.56 : s, src, now, mgPreviewAnimStart);
      } else if (src.type === "clock") {
        const st = src.clockStyle || "flip-clock";
        const isRound = ["analog-studio", "neon-ring", "cyber-hud", "countdown-ring"].includes(st);
        const bw = isRound ? Math.round(H * 0.78) : Math.round(W * 0.66);
        const bh = isRound ? Math.round(H * 0.78) : Math.round(H * 0.56);
        const bx = Math.round((W - bw) / 2);
        const by = Math.round((H - bh) / 2);
        renderClockWidget(c, bx, by, bw, bh, s, src, now, compositor.state || {}, mgPreviewAnimStart);
      } else if (src.type === "text") {
        const bw = Math.round(W * 0.86);
        const bh = Math.round(H * 0.56);
        const bx = Math.round((W - bw) / 2);
        const by = Math.round((H - bh) / 2);
        renderRichTextOverlay(c, bx, by, bw, bh, 0.85, src, now, mgPreviewAnimStart);
      }
    };
    mgPreviewRaf = requestAnimationFrame(tick);
  }

  function renderGalleryThumbnails(src) {
    const now = performance.now();
    // Render crisp real visual previews onto every template or clock thumbnail canvas!
    sourcePane.querySelectorAll("canvas[data-tpl-thumb]").forEach((cv) => {
      const styleKey = cv.dataset.tplThumb;
      const meta = TEXT_TEMPLATES[styleKey];
      const c = cv.getContext("2d");
      const W = cv.width;
      const H = cv.height;
      c.clearRect(0, 0, W, H);
      drawStageBackdrop(c, W, H, "dark");
      const sampleSrc = {
        ...src,
        id: `thumb-${styleKey}`,
        templateStyle: styleKey,
        accentColor: meta?.accent || "#ef4444",
        headline: src.headline || "Sunday Worship Live",
        subline: src.subline || "Grace Sanctuary",
        badge: src.badge || (styleKey === "sermon-point" ? "01" : styleKey === "subscribe-cta" ? "SUB" : "LIVE"),
        animate: false,
        animIn: "none",
        idleAnim: "none"
      };
      const isFull = Boolean(TEXT_TEMPLATES[styleKey]?.fullscreen);
      const isTall = styleKey === "pro-ivory-scripture" || styleKey === "pro-scripture-editorial" || styleKey === "pro-cathedral-serif";
      const padX = isFull ? 0 : Math.round(W * 0.06);
      const bh = isFull ? H : Math.round(H * (isTall ? 0.78 : 0.60));
      const by = Math.round((H - bh) / 2);
      try {
        renderTextTemplate(c, padX, by, W - padX * 2, bh, isFull ? 0.34 : 0.44, sampleSrc, now, 0);
      } catch { /* ignore individual thumb error */ }
    });

    sourcePane.querySelectorAll("canvas[data-clock-thumb]").forEach((cv) => {
      const styleKey = cv.dataset.clockThumb;
      const c = cv.getContext("2d");
      const W = cv.width;
      const H = cv.height;
      c.clearRect(0, 0, W, H);
      drawStageBackdrop(c, W, H, "dark");
      const sampleSrc = {
        ...src,
        id: `cthumb-${styleKey}`,
        clockStyle: styleKey,
        accentColor: src.accentColor || "#3b82f6",
        animate: false,
        animIn: "none",
        idleAnim: "none"
      };
      const isRound = ["analog-studio", "neon-ring", "cyber-hud", "countdown-ring"].includes(styleKey);
      const bw = isRound ? Math.round(H * 0.84) : Math.round(W * 0.86);
      const bh = isRound ? Math.round(H * 0.84) : Math.round(H * 0.68);
      const bx = Math.round((W - bw) / 2);
      const by = Math.round((H - bh) / 2);
      try {
        renderClockWidget(c, bx, by, bw, bh, 0.46, sampleSrc, now, compositor.state || { countdownSeconds: 300, countdownRemaining: 185 }, 0);
      } catch { /* ignore */ }
    });
  }

  const backdrop = $("sourcePropsBackdrop");
  const titleEl = $("sourcePropsTitle");
  const sourcePane = $("ptab-source");
  const transformPane = $("ptab-transform");
  const filtersPane = $("ptab-filters");
  const transformTabBtn = $("propsTransformTabBtn");
  const filtersTabBtn = $("propsFiltersTabBtn");
  const resetBtn = $("propsResetTransformBtn");

  function currentSrc() {
    if (!ctx) return null;
    const sc = getScene(ctx.sceneId);
    if (!sc) return null;
    const sources = getSceneSources(sc);
    const src = sources.find((s) => s.id === ctx.sourceId);
    return src ? { sc, sources, src } : null;
  }

  function switchTab(tab) {
    if (!ctx) return;
    ctx.tab = tab;
    if (tab !== "source") stopMgPreviewLoop();
    $("propsTabBar").querySelectorAll(".d-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.ptab === tab);
    });
    sourcePane.classList.toggle("active", tab === "source");
    transformPane.classList.toggle("active", tab === "transform");
    if (filtersPane) filtersPane.classList.toggle("active", tab === "filters");
    resetBtn.hidden = tab === "source";
    resetBtn.textContent = tab === "filters" ? "Reset Filters" : "Reset Transform";
    if (tab === "source") {
      const info = currentSrc();
      if (info && ["template", "clock", "text"].includes(info.src.type)) {
        const boundSId = ctx.sceneId;
        const boundSrcId = ctx.sourceId;
        startMgPreviewLoop(() => getSceneSources(getScene(boundSId)).find((s) => s.id === boundSrcId) || null);
      }
    }
    if (tab === "transform") renderTransformTab();
    if (tab === "filters") renderFiltersTab();
  }

  function renderSourceTab() {
    const info = currentSrc();
    if (!info) return;
    const { src, sc } = info;

    let specificHtml = "";

    if (src.type === "camera") {
      const cams = getAvailableCams();
      const opts = `<option value="">Default / Active Camera</option>` +
        cams.map((c, i) => `<option value="${esc(c.deviceId)}" ${c.deviceId === (src.deviceId || "") ? "selected" : ""}>${esc(c.label || `Camera ${i + 1}`)}</option>`).join("");
      const presetKey = src.preset || "720p30";
      specificHtml = `
        <div class="form-grid-2">
          <div class="form-group">
            <label>Camera Device (Multi-Cam)</label>
            <select id="spCamDevice" class="hw-select">${opts}</select>
          </div>
          <div class="form-group">
            <label>Resolution &amp; Frame Rate</label>
            <select id="spCamPreset" class="hw-select">
              ${Object.entries(CAMERA_PRESETS).map(([k, p]) => `<option value="${k}" ${k === presetKey ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="field-hint">Tip: Add multiple Camera sources to the same scene and assign a different webcam or capture card to each one.</div>
      `;
    } else if (src.type === "screen") {
      const active = isScreenActive(src);
      specificHtml = `
        <div class="media-preview-box">
          <span>${esc(src.captureName || (active ? "Screen capture feed is live" : "No display or window selected"))}</span>
          <button id="spScreenBtn" class="hw-btn sm ${active ? "" : "primary"}">${active ? "Stop Capture" : "Pick Display / Window"}</button>
        </div>
      `;
    } else if (src.type === "mobilecam") {
      const pairUrl = getMobileCamUrl ? getMobileCamUrl(src.id) : "";
      const live = isMobileCamConnected ? isMobileCamConnected(src.id) : false;
      let qrSvg = "";
      try { if (pairUrl) qrSvg = renderQrSvg(pairUrl, 172); } catch {}
      specificHtml = `
        <div class="qr-pair-card">
          <div class="qr-box">${qrSvg}</div>
          <div class="qr-pair-info">
            <div class="form-inline">
              <span class="dest-status ${live ? "ready" : "missing"}">${live ? "Phone Connected" : "Waiting for Phone"}</span>
              <button id="spMobileRefreshBtn" class="hw-btn xs" type="button">Reconnect</button>
            </div>
            <div class="toggle-title">Scan with iPhone or Android Camera</div>
            <div class="field-hint">Connect your phone to the same Wi-Fi, scan the QR code, tap <strong>Continue</strong> on the local HTTPS prompt, and tap <strong>Start Wireless Camera</strong> — zero app install needed.</div>
            <div class="path-box" style="margin-top:4px">${esc(pairUrl)}</div>
          </div>
        </div>
      `;
    } else if (src.type === "template") {
      const requestedStyle = src.templateStyle || "pro-sanctuary";
      const style = TEXT_TEMPLATES[requestedStyle] ? requestedStyle : "pro-sanctuary";
      const animIn = src.animate === false ? "none" : (src.animIn || "choreographed");
      const idleAnim = src.idleAnim || "sheen";
      const animSpeed = Number(src.animSpeed || 1);
      const bgOp = Number.isFinite(Number(src.bgOpacity)) ? Number(src.bgOpacity) : 0.90;
      const accentVal = src.accentColor || TEXT_TEMPLATES[style]?.accent || "#d4a853";
      const tplEntries = Object.entries(TEXT_TEMPLATES);
      const tplCats = [
        ["all", `All (${tplEntries.length})`],
        ["welcome", "Welcome to Church"],
        ["church", "Church & Sermon"],
        ["light", "Light & Clean"],
        ["broadcast", "Broadcast TV"],
        ["minimal", "Minimal"]
      ];
      const filteredTpls = tplCatFilter === "all" ? tplEntries : tplEntries.filter(([, t]) => (t.cat || "broadcast") === tplCatFilter);
      specificHtml = `
        <div class="mg-stage-card">
          <div class="mg-stage-bar">
            <div class="mg-stage-info">
              <span class="mg-stage-dot"></span>
              <span id="mgStageTitle" class="mg-stage-title">${esc(TEXT_TEMPLATES[style]?.label || "Template")}</span>
              <span id="mgStageMeta" class="mg-stage-meta">${esc(ENTRANCE_ANIMS[animIn]?.label || animIn)} · ${esc(IDLE_ANIMS[idleAnim]?.label || idleAnim)}</span>
            </div>
            <div class="mg-stage-actions">
              <div class="mg-bg-pills">
                <button type="button" class="mg-bg-pill ${stageBackdrop === "dark" ? "active" : ""}" data-stage-bg="dark">Dark</button>
                <button type="button" class="mg-bg-pill ${stageBackdrop === "checker" ? "active" : ""}" data-stage-bg="checker">Alpha</button>
                <button type="button" class="mg-bg-pill ${stageBackdrop === "stage" ? "active" : ""}" data-stage-bg="stage">Stage</button>
              </div>
              <button id="spTplReplayBtn" class="hw-btn xs primary" type="button">▶ Replay</button>
            </div>
          </div>
          <canvas id="mgStageCanvas" class="mg-stage-canvas" width="760" height="230"></canvas>
        </div>

        <div class="mg-studio-split">
          <div class="mg-gallery-col">
            <div class="field-row">
              <label>Visual Template Gallery (${tplEntries.length})</label>
              <span class="field-hint">Click any preview to test live</span>
            </div>
            <div class="preset-chips mg-cat-bar" id="spTplCats">
              ${tplCats.map(([cKey, cLbl]) => `<button type="button" class="chip-btn ${tplCatFilter === cKey ? "active" : ""}" data-tpl-cat="${cKey}">${esc(cLbl)}</button>`).join("")}
            </div>
            <div class="mg-visual-grid" id="spTplGallery">
              ${filteredTpls.map(([k, t]) => `
                <button type="button" class="mg-vcard ${k === style ? "active" : ""}" data-tpl-pick="${esc(k)}">
                  <canvas class="mg-vthumb" width="260" height="104" data-tpl-thumb="${esc(k)}"></canvas>
                  <div class="mg-vmeta">
                    <span class="mg-tile-name">${esc(t.label)}</span>
                    <span class="mg-tile-cat">${esc(t.cat || "broadcast")}</span>
                  </div>
                </button>
              `).join("")}
            </div>
          </div>

          <div class="mg-controls-col">
            <div class="form-group">
              <label>Headline / Main Text</label>
              <input id="spTplHead" class="hw-input" value="${esc(src.headline ?? "Pastor David Mensah")}" />
            </div>
            <div class="form-group">
              <label>Subline / Attribution</label>
              <input id="spTplSub" class="hw-input" value="${esc(src.subline ?? "Sunday Worship Service")}" />
            </div>
            <div class="form-grid-2">
              <div class="form-group">
                <label>Badge Tag</label>
                <input id="spTplBadge" class="hw-input" value="${esc(src.badge ?? "SPEAKER")}" />
              </div>
              <div class="form-group">
                <label>Accent Color</label>
                <div class="color-input-wrap">
                  <input id="spTplAccent" type="color" class="hw-color" value="${esc(accentVal)}" />
                  <span class="mono-val">${esc(accentVal)}</span>
                </div>
              </div>
            </div>
            <div class="form-group">
              <label>Entrance Animation (${Object.keys(ENTRANCE_ANIMS).length})</label>
              <select id="spTplAnimIn" class="hw-select">
                ${Object.entries(ENTRANCE_ANIMS).map(([k, a]) => `<option value="${k}" ${k === animIn ? "selected" : ""}>${esc(a.label)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>Idle Motion (${Object.keys(IDLE_ANIMS).length})</label>
              <select id="spTplIdle" class="hw-select">
                ${Object.entries(IDLE_ANIMS).map(([k, a]) => `<option value="${k}" ${k === idleAnim ? "selected" : ""}>${esc(a.label)}</option>`).join("")}
              </select>
            </div>
            <div class="form-grid-2">
              <div class="form-group">
                <div class="field-row"><label>Speed</label><span id="spTplSpeedVal" class="mono-val">${animSpeed.toFixed(2)}×</span></div>
                <input id="spTplSpeed" type="range" min="0.5" max="2.0" step="0.1" value="${animSpeed}" class="h-slider" />
              </div>
              <div class="form-group">
                <div class="field-row"><label>Bg Opacity</label><span id="spTplBgVal" class="mono-val">${Math.round(bgOp * 100)}%</span></div>
                <input id="spTplBg" type="range" min="0" max="1" step="0.05" value="${bgOp}" class="h-slider" />
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (src.type === "clock") {
      const rawSt = src.clockStyle || "flip-clock";
      const st = rawSt === "digital-12" || rawSt === "digital-24" ? "studio-digital" : rawSt === "date-time" ? "date-bar" : rawSt;
      const use24 = src.hour24 !== undefined ? Boolean(src.hour24) : rawSt === "digital-24";
      const animIn = src.animate === false ? "none" : (src.animIn || "pop");
      const idleAnim = src.idleAnim || "sheen";
      const clockEntries = Object.entries(CLOCK_STYLES);
      const clockCats = [
        ["all", `All (${clockEntries.length})`],
        ["clock", "Clocks & Counters"],
        ["timer", "Timers & Countdowns"]
      ];
      const filteredClocks = clockCatFilter === "all" ? clockEntries : clockEntries.filter(([, c]) => (c.cat || "clock") === clockCatFilter);
      specificHtml = `
        <div class="mg-stage-card">
          <div class="mg-stage-bar">
            <div class="mg-stage-info">
              <span class="mg-stage-dot"></span>
              <span id="mgStageTitle" class="mg-stage-title">${esc(CLOCK_STYLES[st]?.label || "Clock")}</span>
              <span id="mgStageMeta" class="mg-stage-meta">Live 30fps Preview · ${esc(ENTRANCE_ANIMS[animIn]?.label || animIn)}</span>
            </div>
            <div class="mg-stage-actions">
              <div class="mg-bg-pills">
                <button type="button" class="mg-bg-pill ${stageBackdrop === "dark" ? "active" : ""}" data-stage-bg="dark">Dark</button>
                <button type="button" class="mg-bg-pill ${stageBackdrop === "checker" ? "active" : ""}" data-stage-bg="checker">Alpha</button>
                <button type="button" class="mg-bg-pill ${stageBackdrop === "stage" ? "active" : ""}" data-stage-bg="stage">Stage</button>
              </div>
              <button id="spClockReplayBtn" class="hw-btn xs primary" type="button">▶ Replay</button>
            </div>
          </div>
          <canvas id="mgStageCanvas" class="mg-stage-canvas" width="760" height="230"></canvas>
        </div>

        <div class="mg-studio-split">
          <div class="mg-gallery-col">
            <div class="field-row">
              <label>Visual Clock &amp; Counter Gallery (${clockEntries.length})</label>
              <span class="field-hint">Click any clock to preview live</span>
            </div>
            <div class="preset-chips mg-cat-bar" id="spClockCats">
              ${clockCats.map(([cKey, cLbl]) => `<button type="button" class="chip-btn ${clockCatFilter === cKey ? "active" : ""}" data-clock-cat="${cKey}">${esc(cLbl)}</button>`).join("")}
            </div>
            <div class="mg-visual-grid" id="spClockGallery">
              ${filteredClocks.map(([k, c]) => `
                <button type="button" class="mg-vcard ${k === st ? "active" : ""}" data-clock-pick="${esc(k)}">
                  <canvas class="mg-vthumb" width="260" height="104" data-clock-thumb="${esc(k)}"></canvas>
                  <div class="mg-vmeta">
                    <span class="mg-tile-name">${esc(c.label)}</span>
                    <span class="mg-tile-cat">${esc(c.cat === "timer" ? "timer / countdown" : "live clock")}</span>
                  </div>
                </button>
              `).join("")}
            </div>
          </div>

          <div class="mg-controls-col">
            <div class="form-group">
              <label>Header / Location Label</label>
              <input id="spClockLabel" class="hw-input" value="${esc(src.label || "")}" placeholder="e.g. LOCAL, ACCRA, STARTING IN" />
            </div>
            ${st === "stopwatch" ? `
              <div class="dsp-card">
                <div class="dsp-card-head">
                  <span class="dsp-card-title">Service Stopwatch</span>
                  <div class="form-inline">
                    <button id="spSwToggleBtn" class="hw-btn xs primary" type="button">${src.manualRunning ? "⏸ Pause" : "▶ Start"}</button>
                    <button id="spSwResetBtn" class="hw-btn xs" type="button">↺ Reset</button>
                  </div>
                </div>
              </div>
            ` : (st === "countdown-ring" || st === "countdown-flip") ? `
              <div class="field-hint">Synced live to B5 Stream's service Countdown timer.</div>
            ` : `
              <label class="toggle-row">
                <div><div class="toggle-title">24-Hour Format</div></div>
                <input id="spClock24" type="checkbox" class="hw-switch" ${use24 ? "checked" : ""} />
              </label>
              <label class="toggle-row">
                <div><div class="toggle-title">Show Seconds</div></div>
                <input id="spClockSec" type="checkbox" class="hw-switch" ${src.showSeconds !== false ? "checked" : ""} />
              </label>
              <label class="toggle-row">
                <div><div class="toggle-title">Show Date / Calendar</div></div>
                <input id="spClockDate" type="checkbox" class="hw-switch" ${src.showDate !== false ? "checked" : ""} />
              </label>
            `}
            <div class="form-grid-2">
              <div class="form-group">
                <label>Accent</label>
                <div class="color-input-wrap">
                  <input id="spClockAccent" type="color" class="hw-color" value="${esc(src.accentColor || "#3b82f6")}" />
                  <span class="mono-val">${esc(src.accentColor || "#3b82f6")}</span>
                </div>
              </div>
              <div class="form-group">
                <label>Digits</label>
                <div class="color-input-wrap">
                  <input id="spClockColor" type="color" class="hw-color" value="${esc(src.color || "#fafafa")}" />
                  <span class="mono-val">${esc(src.color || "#fafafa")}</span>
                </div>
              </div>
            </div>
            <div class="form-group">
              <label>Entrance Animation (${Object.keys(ENTRANCE_ANIMS).length - 1})</label>
              <select id="spClockAnimIn" class="hw-select">
                ${Object.entries(ENTRANCE_ANIMS).filter(([k]) => k !== "typewriter").map(([k, a]) => `<option value="${k}" ${k === animIn ? "selected" : ""}>${esc(a.label)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>Idle Motion (${Object.keys(IDLE_ANIMS).length})</label>
              <select id="spClockIdle" class="hw-select">
                ${Object.entries(IDLE_ANIMS).map(([k, a]) => `<option value="${k}" ${k === idleAnim ? "selected" : ""}>${esc(a.label)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <div class="field-row"><label>Bg Opacity</label><span id="spClockBgVal" class="mono-val">${Math.round((src.bgOpacity ?? 0.86) * 100)}%</span></div>
              <input id="spClockBg" type="range" min="0" max="1" step="0.05" value="${Number(src.bgOpacity ?? 0.86)}" class="h-slider" />
            </div>
          </div>
        </div>
      `;
    } else if (src.type === "playlist") {
      const tracks = Array.isArray(src.tracks) ? src.tracks : [];
      specificHtml = `
        <div class="form-inline" style="flex-wrap:wrap">
          <button id="spPlAddBtn" class="hw-btn sm primary" type="button">+ Add Audio Tracks (MP3/WAV)…</button>
          <button id="spPlPrev" class="hw-btn sm" type="button">◀ Prev</button>
          <button id="spPlPlay" class="hw-btn sm" type="button">${src.paused ? "▶ Play" : "⏸ Pause"}</button>
          <button id="spPlNext" class="hw-btn sm" type="button">Next ▶</button>
        </div>
        <div class="form-grid-2">
          <label class="toggle-row">
            <div><div class="toggle-title">Shuffle Queue</div></div>
            <input id="spPlShuffle" type="checkbox" class="hw-switch" ${src.shuffle ? "checked" : ""} />
          </label>
          <label class="toggle-row">
            <div><div class="toggle-title">Show Now-Playing HUD</div></div>
            <input id="spPlHud" type="checkbox" class="hw-switch" ${src.showNowPlaying !== false ? "checked" : ""} />
          </label>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <div class="field-row"><label>Playlist Volume (Auto-Duck ready)</label><span id="spPlVolVal" class="mono-val">${Math.round((src.volume ?? 0.85) * 100)}%</span></div>
            <input id="spPlVol" type="range" min="0" max="1" step="0.02" value="${Number(src.volume ?? 0.85)}" class="h-slider" />
          </div>
          <div class="form-group">
            <label>HUD Accent Color</label>
            <div class="color-input-wrap">
              <input id="spPlAccent" type="color" class="hw-color" value="${esc(src.accentColor || "#3b82f6")}" />
              <span class="mono-val">${esc(src.accentColor || "#3b82f6")}</span>
            </div>
          </div>
        </div>
        <div class="slide-list" id="spPlList">
          ${tracks.length ? tracks.map((t, i) => `
            <div class="slide-row">
              <span>${i + 1}. ${esc(t.name)}</span>
              <button class="hw-btn xs danger-ghost" data-del-track="${i}" type="button">Remove</button>
            </div>
          `).join("") : `<div class="field-hint">No tracks yet. Add worship pre-service music or background piano tracks.</div>`}
        </div>
      `;
    } else if (src.type === "netcam") {
      specificHtml = `
        <div class="form-group">
          <label>Network / PTZ Camera Stream URL (RTSP / RTMP / HTTP / SRT)</label>
          <input id="spNetcamUrl" class="hw-input" value="${esc(src.url || "")}" placeholder="rtsp://admin:password@192.168.1.50:554/stream1" />
        </div>
        <div class="form-inline">
          <button id="spNetcamConnectBtn" class="hw-btn sm primary">Connect Stream</button>
          <span class="field-hint">Works with PTZOptics, Hikvision, Dahua, Reolink, OBS/phone RTSP &amp; SRT feeds. Auto-reconnects on Wi-Fi/LAN blips.</span>
        </div>
      `;
    } else if (src.type === "image") {
      specificHtml = `
        <div class="media-preview-box">
          <span class="src-pill-info" style="max-width:260px">${esc(src.fileName || src.url || "No image selected")}</span>
          <button id="spUploadImgBtn" class="hw-btn sm primary">${src.url ? "Replace Image…" : "Choose Image…"}</button>
        </div>
        <div class="form-group">
          <label>External Image URL (optional)</label>
          <input id="spImageUrl" class="hw-input" value="${esc(src.url || "")}" placeholder="/assets/... or https://..." />
        </div>
      `;
    } else if (src.type === "slideshow") {
      const slides = Array.isArray(src.slides) ? src.slides : [];
      specificHtml = `
        <div class="form-grid-2">
          <div class="form-group">
            <label>Slide Interval (seconds)</label>
            <input id="spSlideInt" type="number" min="1" max="120" class="hw-input" value="${Number(src.intervalSec || 5)}" />
          </div>
          <div class="form-group">
            <label>Slide Transition</label>
            <select id="spSlideTrans" class="hw-select">
              <option value="fade" ${src.slideTransition !== "cut" ? "selected" : ""}>Smooth Fade</option>
              <option value="cut" ${src.slideTransition === "cut" ? "selected" : ""}>Hard Cut</option>
            </select>
          </div>
        </div>
        <div class="form-inline">
          <button id="spAddSlidesBtn" class="hw-btn sm primary">+ Add Images…</button>
          <button id="spSlidePrev" class="hw-btn sm">◀ Prev</button>
          <button id="spSlideToggle" class="hw-btn sm">${src.paused ? "▶ Play" : "⏸ Pause"}</button>
          <button id="spSlideNext" class="hw-btn sm">Next ▶</button>
        </div>
        <div class="slide-list" id="spSlideList">
          ${slides.length ? slides.map((u, idx) => `
            <div class="slide-row">
              <img src="${esc(u)}" alt="" />
              <span>Slide ${idx + 1}</span>
              <button class="hw-btn xs danger-ghost" data-del-slide="${idx}">Remove</button>
            </div>
          `).join("") : `<div class="field-hint">No slides yet. Click "+ Add Images…" to upload multiple slides.</div>`}
        </div>
      `;
    } else if (src.type === "media") {
      const el = compositor.mediaElements.get(src.id)?.el;
      const dur = el && Number.isFinite(el.duration) ? el.duration : 0;
      const cur = el ? el.currentTime : 0;
      specificHtml = `
        <div class="media-preview-box">
          <span class="src-pill-info" style="max-width:260px">${esc(src.fileName || src.url || "No media file selected")}</span>
          <button id="spUploadMediaBtn" class="hw-btn sm primary">${src.url ? "Replace File…" : "Choose MP4 / WebM / MP3…"}</button>
        </div>
        <div class="form-inline">
          <button id="spMediaPlayBtn" class="hw-btn sm">${src.paused ? "▶ Play" : "⏸ Pause"}</button>
          <button id="spMediaRestartBtn" class="hw-btn sm">↺ Restart</button>
          <input id="spMediaSeek" type="range" min="0" max="${Math.max(1, Math.round(dur))}" value="${Math.round(cur)}" class="h-slider" style="flex:1" />
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <div class="field-row"><label>Speed</label><span id="spSpeedVal" class="mono-val">${Number(src.speed || 1).toFixed(2)}x</span></div>
            <input id="spMediaSpeed" type="range" min="0.5" max="2" step="0.05" value="${Number(src.speed || 1)}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Clip Volume</label><span id="spMediaVolVal" class="mono-val">${Math.round((src.volume ?? 1) * 100)}%</span></div>
            <input id="spMediaVol" type="range" min="0" max="1" step="0.02" value="${Number(src.volume ?? 1)}" class="h-slider" />
          </div>
        </div>
        <div class="form-grid-2">
          <label class="toggle-row">
            <div><div class="toggle-title">Loop Playback</div></div>
            <input id="spMediaLoop" type="checkbox" class="hw-switch" ${src.loop !== false ? "checked" : ""} />
          </label>
          <label class="toggle-row">
            <div><div class="toggle-title">Restart on Scene Show</div></div>
            <input id="spMediaRestartShow" type="checkbox" class="hw-switch" ${src.restartOnShow !== false ? "checked" : ""} />
          </label>
        </div>
      `;
    } else if (src.type === "text") {
      specificHtml = `
        <div class="mg-stage-card">
          <div class="mg-stage-bar">
            <div class="mg-stage-info">
              <span class="mg-stage-dot"></span>
              <span class="mg-stage-title">Live Animated Text Preview</span>
              <span class="mg-stage-meta">${esc(ENTRANCE_ANIMS[src.animIn || "none"]?.label || "Instant")} · ${esc(IDLE_ANIMS[src.idleAnim || "none"]?.label || "Static")}</span>
            </div>
            <div class="mg-stage-actions">
              <div class="mg-bg-pills">
                <button type="button" class="mg-bg-pill ${stageBackdrop === "dark" ? "active" : ""}" data-stage-bg="dark">Dark</button>
                <button type="button" class="mg-bg-pill ${stageBackdrop === "checker" ? "active" : ""}" data-stage-bg="checker">Alpha</button>
                <button type="button" class="mg-bg-pill ${stageBackdrop === "stage" ? "active" : ""}" data-stage-bg="stage">Stage</button>
              </div>
              <button id="spTextReplayTopBtn" class="hw-btn xs primary" type="button">▶ Replay</button>
            </div>
          </div>
          <canvas id="mgStageCanvas" class="mg-stage-canvas" width="760" height="190"></canvas>
        </div>
        <div class="form-group">
          <label>Text Content (multiline supported)</label>
          <textarea id="spTextBody" class="hw-textarea" placeholder="Enter broadcast title or scrolling ticker text…">${esc(src.text ?? "Your Broadcast Title")}</textarea>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label>Font Family</label>
            <select id="spFontFamily" class="hw-select">
              ${FONT_OPTIONS.map((f) => `<option value="${esc(f.value)}" ${(src.fontFamily || FONT_OPTIONS[0].value) === f.value ? "selected" : ""}>${esc(f.label)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Alignment</label>
            <select id="spTextAlign" class="hw-select">
              <option value="left" ${src.align === "left" ? "selected" : ""}>Left</option>
              <option value="center" ${(src.align || "center") === "center" ? "selected" : ""}>Center</option>
              <option value="right" ${src.align === "right" ? "selected" : ""}>Right</option>
            </select>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <div class="field-row"><label>Font Size</label><span id="spFontSizeVal" class="mono-val">${Number(src.fontSize || 44)} px</span></div>
            <input id="spFontSize" type="range" min="16" max="140" step="1" value="${Number(src.fontSize || 44)}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Marquee Scroll Speed</label><span id="spScrollVal" class="mono-val">${Number(src.scrollSpeed || 0)} px/s</span></div>
            <input id="spScrollSpeed" type="range" min="0" max="220" step="5" value="${Number(src.scrollSpeed || 0)}" class="h-slider" />
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label>Text Color</label>
            <div class="color-input-wrap">
              <input id="spTextColor" type="color" class="hw-color" value="${esc(src.color || "#f4f4f5")}" />
              <span class="mono-val">${esc(src.color || "#f4f4f5")}</span>
            </div>
          </div>
          <div class="form-group">
            <label>Background Color &amp; Opacity</label>
            <div class="color-input-wrap">
              <input id="spBgColor" type="color" class="hw-color" value="${esc(src.bgColor || "#060608")}" />
              <input id="spBgOpacity" type="range" min="0" max="1" step="0.05" value="${Number(src.bgOpacity ?? 0.72)}" class="h-slider" />
            </div>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <div class="field-row"><label>Outline Width</label><span id="spOutlineVal" class="mono-val">${Number(src.outlineWidth || 0)} px</span></div>
            <input id="spOutlineWidth" type="range" min="0" max="8" step="0.5" value="${Number(src.outlineWidth || 0)}" class="h-slider" />
          </div>
          <label class="toggle-row">
            <div><div class="toggle-title">Drop Shadow</div></div>
            <input id="spTextShadow" type="checkbox" class="hw-switch" ${src.shadow !== false ? "checked" : ""} />
          </label>
        </div>
        <div class="dsp-card">
          <div class="dsp-card-head">
            <span class="dsp-card-title">Text Animation</span>
            <button id="spTextReplayBtn" class="hw-btn xs primary" type="button">▶ Replay</button>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Entrance Animation</label>
              <select id="spTextAnimIn" class="hw-select">
                ${Object.entries(ENTRANCE_ANIMS).map(([k, a]) => `<option value="${k}" ${k === (src.animIn || "none") ? "selected" : ""}>${esc(a.label)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>Idle Motion</label>
              <select id="spTextIdle" class="hw-select">
                ${Object.entries(IDLE_ANIMS).map(([k, a]) => `<option value="${k}" ${k === (src.idleAnim || "none") ? "selected" : ""}>${esc(a.label)}</option>`).join("")}
              </select>
            </div>
          </div>
        </div>
      `;
    } else if (src.type === "color") {
      specificHtml = `
        <div class="form-group">
          <label>Fill Style</label>
          <select id="spColorMode" class="hw-select">
            <option value="solid" ${src.colorMode !== "gradient" ? "selected" : ""}>Solid Color</option>
            <option value="gradient" ${src.colorMode === "gradient" ? "selected" : ""}>Linear Gradient</option>
          </select>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label>Primary Color</label>
            <div class="color-input-wrap">
              <input id="spColor1" type="color" class="hw-color" value="${esc(src.color1 || "#18181b")}" />
              <span class="mono-val">${esc(src.color1 || "#18181b")}</span>
            </div>
          </div>
          <div class="form-group">
            <label>Secondary Color (Gradient)</label>
            <div class="color-input-wrap">
              <input id="spColor2" type="color" class="hw-color" value="${esc(src.color2 || "#09090b")}" />
              <span class="mono-val">${esc(src.color2 || "#09090b")}</span>
            </div>
          </div>
        </div>
        <div class="form-group">
          <div class="field-row"><label>Gradient Angle</label><span id="spGradAngleVal" class="mono-val">${Number(src.gradientAngle || 135)}°</span></div>
          <input id="spGradAngle" type="range" min="0" max="360" step="5" value="${Number(src.gradientAngle || 135)}" class="h-slider" />
        </div>
      `;
    } else if (src.type === "browser") {
      specificHtml = `
        <div class="form-group">
          <label>Live Overlay URL (StreamElements / Alerts / Local Widget)</label>
          <input id="spBrowserUrl" class="hw-input" value="${esc(src.url || "")}" placeholder="https://... or http://localhost:4355/overlay" />
        </div>
        <div class="form-group">
          <label>Or Custom HTML / CSS Snippet (renders directly into recorded stream!)</label>
          <textarea id="spBrowserHtml" class="hw-textarea code" placeholder="<div style='padding:12px 18px;background:rgba(0,0,0,0.8);border-left:3px solid #ef4444;border-radius:6px'><b>LIVE NOW</b></div>">${esc(src.html || "")}</textarea>
        </div>
        <div class="field-hint">Tip: Custom HTML snippets bake directly into the canvas video output &amp; RTMP stream. External URLs display live in the monitor overlay.</div>
      `;
    } else if (src.type === "scene") {
      const others = getScenes().filter((s) => s.id !== sc.id);
      const opts = `<option value="">Select a scene to nest…</option>` +
        others.map((s) => `<option value="${esc(s.id)}" ${s.id === src.targetSceneId ? "selected" : ""}>${esc(s.name)}</option>`).join("");
      specificHtml = `
        <div class="form-group">
          <label>Target Scene to Embed</label>
          <select id="spTargetScene" class="hw-select">${opts}</select>
        </div>
        <div class="field-hint">Nested scenes let you reuse a full layout (e.g. Camera + Watermark + Frame) across multiple scenes.</div>
      `;
    } else if (src.type === "countdown" || src.type === "card") {
      specificHtml = `
        <div class="form-inline" style="justify-content:space-between">
          <span class="field-hint">Broadcast slate with animated entrance choreography</span>
          <button id="spCardReplayBtn" class="hw-btn xs primary" type="button">▶ Replay</button>
        </div>
        <div class="form-group">
          <label>Headline</label>
          <input id="spCardTitle" class="hw-input" value="${esc(src.title || "")}" placeholder="Headline text" />
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label>Subtitle</label>
            <input id="spCardSub" class="hw-input" value="${esc(src.subtitle || "")}" placeholder="Subtitle text" />
          </div>
          <div class="form-group">
            <label>Accent Color</label>
            <div class="color-input-wrap">
              <input id="spCardAccent" type="color" class="hw-color" value="${esc(src.accentColor || "#ef4444")}" />
              <span class="mono-val">${esc(src.accentColor || "#ef4444")}</span>
            </div>
          </div>
        </div>
      `;
    }

    sourcePane.innerHTML = `
      <div class="form-group">
        <label>Source Name</label>
        <input id="spName" class="hw-input" value="${esc(src.name || "")}" />
      </div>
      ${specificHtml}
    `;

    // Capture sceneId & sourceId at render time so async uploads never crash or patch a different source
    const boundSceneId = ctx.sceneId;
    const boundSourceId = ctx.sourceId;
    const isStillBound = () => Boolean(ctx && ctx.sceneId === boundSceneId && ctx.sourceId === boundSourceId);
    const getBoundSrc = () => getSceneSources(getScene(boundSceneId)).find((s) => s.id === boundSourceId) || null;
    const commit = (patch, commitHistory = false) => onPatchSource(boundSceneId, boundSourceId, patch, { commitHistory });
    const updateColorLabel = (e) => {
      if (e.target.nextElementSibling) e.target.nextElementSibling.textContent = e.target.value;
    };

    $("spName").oninput = (e) => commit({ name: e.target.value || "Source" });

    if (src.type === "camera") {
      $("spCamDevice").onchange = (e) => {
        const curPreset = $("spCamPreset")?.value || src.preset || "720p30";
        commit({ deviceId: e.target.value, preset: curPreset }, true);
        onSelectCameraForSource(e.target.value, curPreset);
      };
      $("spCamPreset").onchange = (e) => {
        const devId = $("spCamDevice")?.value ?? src.deviceId ?? "";
        commit({ preset: e.target.value }, true);
        onSelectCameraForSource(devId, e.target.value);
      };
    } else if (src.type === "screen") {
      $("spScreenBtn").onclick = async () => { await onToggleScreen(src); if (isStillBound()) renderSourceTab(); };
    } else if (src.type === "mobilecam") {
      $("spMobileRefreshBtn").onclick = () => {
        if (onRequestMobileOffer) onRequestMobileOffer(boundSourceId);
        onToast("Requested stream from paired phone…", "info", 1800);
      };
    } else if (src.type === "template") {
      const replayBoth = () => {
        mgPreviewAnimStart = performance.now();
        compositor.replayAnimation(boundSourceId);
      };
      $("spTplReplayBtn").onclick = replayBoth;
      sourcePane.querySelectorAll("[data-stage-bg]").forEach((b) => {
        b.onclick = () => {
          stageBackdrop = b.dataset.stageBg || "dark";
          sourcePane.querySelectorAll("[data-stage-bg]").forEach((x) => x.classList.toggle("active", x === b));
        };
      });
      $("spTplCats")?.querySelectorAll("[data-tpl-cat]").forEach((btn) => {
        btn.onclick = () => {
          tplCatFilter = btn.dataset.tplCat || "all";
          renderSourceTab();
        };
      });
      $("spTplGallery")?.querySelectorAll("[data-tpl-pick]").forEach((btn) => {
        btn.onclick = () => {
          const nextStyle = btn.dataset.tplPick;
          const accent = TEXT_TEMPLATES[nextStyle]?.accent || src.accentColor;
          const nextTpl = TEXT_TEMPLATES[nextStyle];
          const patchObj = { templateStyle: nextStyle, accentColor: accent };
          if (nextTpl?.fullscreen) {
            patchObj.transform = { ...(src.transform || {}), x: 0, y: 0, w: 1, h: 1 };
          }
          commit(patchObj, true);
          replayBoth();
          $("spTplGallery")?.querySelectorAll("[data-tpl-pick]").forEach((x) => x.classList.toggle("active", x === btn));
          if ($("spTplAccent")) {
            $("spTplAccent").value = accent;
            if ($("spTplAccent").nextElementSibling) $("spTplAccent").nextElementSibling.textContent = accent;
          }
          if ($("mgStageTitle")) $("mgStageTitle").textContent = TEXT_TEMPLATES[nextStyle]?.label || nextStyle;
        };
      });
      $("spTplAccent").oninput = (e) => { updateColorLabel(e); commit({ accentColor: e.target.value }); };
      $("spTplHead").oninput = (e) => commit({ headline: e.target.value });
      $("spTplSub").oninput = (e) => commit({ subline: e.target.value });
      $("spTplBadge").oninput = (e) => commit({ badge: e.target.value });
      $("spTplAnimIn").onchange = (e) => {
        commit({ animIn: e.target.value, animate: e.target.value !== "none" }, true);
        replayBoth();
        if ($("mgStageMeta")) $("mgStageMeta").textContent = `${ENTRANCE_ANIMS[e.target.value]?.label || e.target.value} · ${IDLE_ANIMS[$("spTplIdle")?.value || "sheen"]?.label || ""}`;
      };
      $("spTplIdle").onchange = (e) => {
        commit({ idleAnim: e.target.value }, true);
        if ($("mgStageMeta")) $("mgStageMeta").textContent = `${ENTRANCE_ANIMS[$("spTplAnimIn")?.value || "choreographed"]?.label || ""} · ${IDLE_ANIMS[e.target.value]?.label || e.target.value}`;
      };
      $("spTplSpeed").oninput = (e) => {
        const v = Number(e.target.value);
        $("spTplSpeedVal").textContent = `${v.toFixed(2)}×`;
        commit({ animSpeed: v });
        replayBoth();
      };
      $("spTplBg").oninput = (e) => {
        $("spTplBgVal").textContent = `${Math.round(Number(e.target.value) * 100)}%`;
        commit({ bgOpacity: Number(e.target.value) });
      };
      renderGalleryThumbnails(src);
      mgPreviewAnimStart = performance.now();
      startMgPreviewLoop(getBoundSrc);
    } else if (src.type === "clock") {
      const replayBoth = () => {
        mgPreviewAnimStart = performance.now();
        compositor.replayAnimation(boundSourceId);
      };
      $("spClockReplayBtn").onclick = replayBoth;
      sourcePane.querySelectorAll("[data-stage-bg]").forEach((b) => {
        b.onclick = () => {
          stageBackdrop = b.dataset.stageBg || "dark";
          sourcePane.querySelectorAll("[data-stage-bg]").forEach((x) => x.classList.toggle("active", x === b));
        };
      });
      $("spClockCats")?.querySelectorAll("[data-clock-cat]").forEach((btn) => {
        btn.onclick = () => {
          clockCatFilter = btn.dataset.clockCat || "all";
          renderSourceTab();
        };
      });
      $("spClockGallery")?.querySelectorAll("[data-clock-pick]").forEach((btn) => {
        btn.onclick = () => {
          const nextStyle = btn.dataset.clockPick;
          const patch = { clockStyle: nextStyle };
          const cur = currentSrc();
          if (cur) {
            const curTr = normalizeTransform(cur.src, cur.sources);
            const isRound = ["analog-studio", "neon-ring", "cyber-hud", "countdown-ring"].includes(nextStyle);
            const isWide = ["flip-clock", "date-bar", "studio-digital", "odometer-roll", "retro-led", "dual-timezone", "minimal-pill-clock", "countdown-flip"].includes(nextStyle);
            if (isRound && curTr.w > curTr.h * 1.45) {
              patch.transform = { ...curTr, w: 0.19, h: 0.34 };
            } else if (isWide && curTr.h > curTr.w * 1.2) {
              patch.transform = { ...curTr, w: 0.28, h: 0.15 };
            }
          }
          commit(patch, true);
          replayBoth();
          const prevWasTimer = ["stopwatch", "countdown-ring", "countdown-flip"].includes(src.clockStyle);
          const nextIsTimer = ["stopwatch", "countdown-ring", "countdown-flip"].includes(nextStyle);
          if (prevWasTimer !== nextIsTimer || nextStyle === "stopwatch" || src.clockStyle === "stopwatch") {
            renderSourceTab();
          } else {
            $("spClockGallery")?.querySelectorAll("[data-clock-pick]").forEach((x) => x.classList.toggle("active", x === btn));
            if ($("mgStageTitle")) $("mgStageTitle").textContent = CLOCK_STYLES[nextStyle]?.label || nextStyle;
          }
        };
      });
      renderGalleryThumbnails(src);
      mgPreviewAnimStart = performance.now();
      startMgPreviewLoop(getBoundSrc);
      $("spClockLabel").oninput = (e) => commit({ label: e.target.value });
      if ($("spClock24")) $("spClock24").onchange = (e) => commit({ hour24: e.target.checked }, true);
      if ($("spClockSec")) $("spClockSec").onchange = (e) => commit({ showSeconds: e.target.checked }, true);
      if ($("spClockDate")) $("spClockDate").onchange = (e) => commit({ showDate: e.target.checked }, true);
      if ($("spSwToggleBtn")) {
        $("spSwToggleBtn").onclick = () => {
          const cur = getBoundSrc();
          if (!cur) return;
          if (cur.manualRunning) {
            const accum = (cur.manualAccumSec || 0) + (cur.manualStartedAt ? (Date.now() - cur.manualStartedAt) / 1000 : 0);
            commit({ manualRunning: false, manualAccumSec: accum, manualStartedAt: null }, true);
          } else {
            commit({ manualRunning: true, manualStartedAt: Date.now(), manualAccumSec: cur.manualAccumSec || 0 }, true);
          }
          renderSourceTab();
        };
      }
      if ($("spSwResetBtn")) {
        $("spSwResetBtn").onclick = () => {
          commit({ manualRunning: false, manualAccumSec: 0, manualStartedAt: null }, true);
          renderSourceTab();
        };
      }
      $("spClockAccent").oninput = (e) => { updateColorLabel(e); commit({ accentColor: e.target.value }); };
      $("spClockColor").oninput = (e) => { updateColorLabel(e); commit({ color: e.target.value }); };
      $("spClockAnimIn").onchange = (e) => {
        commit({ animIn: e.target.value, animate: e.target.value !== "none" }, true);
        compositor.replayAnimation(boundSourceId);
      };
      $("spClockIdle").onchange = (e) => commit({ idleAnim: e.target.value }, true);
      $("spClockBg").oninput = (e) => { $("spClockBgVal").textContent = `${Math.round(Number(e.target.value) * 100)}%`; commit({ bgOpacity: Number(e.target.value) }); };
    } else if (src.type === "playlist") {
      $("spPlAddBtn").onclick = () => pickAndUpload("audio/*", true, async (files) => {
        const added = [];
        for (const f of files) {
          const u = await uploadAssetFile(f);
          added.push({ url: u.url, name: f.name.replace(/\.[^.]+$/, "") });
        }
        const cur = Array.isArray(getBoundSrc()?.tracks) ? getBoundSrc().tracks : [];
        commit({ tracks: [...cur, ...added], paused: false }, true);
        if (isStillBound()) renderSourceTab();
        onToast(`Added ${added.length} track(s) to playlist`, "success", 2000);
      });
      $("spPlPrev").onclick = () => { const cur = getBoundSrc(); if (cur) compositor.stepPlaylist(cur, -1); };
      $("spPlNext").onclick = () => { const cur = getBoundSrc(); if (cur) compositor.stepPlaylist(cur, 1); };
      $("spPlPlay").onclick = () => { const cur = getBoundSrc(); if (!cur) return; commit({ paused: !cur.paused }, true); renderSourceTab(); };
      $("spPlShuffle").onchange = (e) => commit({ shuffle: e.target.checked }, true);
      $("spPlHud").onchange = (e) => commit({ showNowPlaying: e.target.checked }, true);
      $("spPlVol").oninput = (e) => { $("spPlVolVal").textContent = `${Math.round(Number(e.target.value) * 100)}%`; commit({ volume: Number(e.target.value) }); };
      $("spPlAccent").oninput = (e) => { updateColorLabel(e); commit({ accentColor: e.target.value }); };
      $("spPlList").querySelectorAll("[data-del-track]").forEach((btn) => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.delTrack);
          const next = [...(getBoundSrc()?.tracks || [])];
          next.splice(idx, 1);
          commit({ tracks: next }, true);
          renderSourceTab();
        };
      });
    } else if (src.type === "netcam") {
      $("spNetcamConnectBtn").onclick = () => {
        const url = $("spNetcamUrl").value.trim();
        commit({ url }, true);
        if (onConnectNetcam) onConnectNetcam(boundSourceId, url);
      };
      $("spNetcamUrl").onkeydown = (e) => {
        if (e.key === "Enter") $("spNetcamConnectBtn").click();
      };
    } else if (src.type === "image") {
      $("spUploadImgBtn").onclick = () => pickAndUpload("image/*", false, async ([file]) => {
        const uploaded = await uploadAssetFile(file);
        commit({ url: uploaded.url, fileName: uploaded.name }, true);
        if (isStillBound()) renderSourceTab();
        onToast(`Uploaded ${uploaded.name}`, "success", 2000);
      });
      $("spImageUrl").onchange = (e) => commit({ url: e.target.value.trim() }, true);
    } else if (src.type === "slideshow") {
      $("spSlideInt").onchange = (e) => commit({ intervalSec: Math.max(1, Number(e.target.value) || 5) }, true);
      $("spSlideTrans").onchange = (e) => commit({ slideTransition: e.target.value }, true);
      $("spAddSlidesBtn").onclick = () => pickAndUpload("image/*", true, async (files) => {
        const uploadedUrls = [];
        for (const f of files) {
          const u = await uploadAssetFile(f);
          uploadedUrls.push(u.url);
        }
        const curSlides = Array.isArray(getBoundSrc()?.slides) ? getBoundSrc().slides : [];
        commit({ slides: [...curSlides, ...uploadedUrls] }, true);
        if (isStillBound()) renderSourceTab();
        onToast(`Added ${uploadedUrls.length} slide(s)`, "success", 2000);
      });
      $("spSlidePrev").onclick = () => { const cur = getBoundSrc(); if (cur) compositor.stepSlideshow(cur, -1); };
      $("spSlideNext").onclick = () => { const cur = getBoundSrc(); if (cur) compositor.stepSlideshow(cur, 1); };
      $("spSlideToggle").onclick = () => {
        const cur = getBoundSrc();
        if (!cur) return;
        commit({ paused: !cur.paused }, true);
        renderSourceTab();
      };
      $("spSlideList").querySelectorAll("[data-del-slide]").forEach((btn) => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.delSlide);
          const next = [...(getBoundSrc()?.slides || [])];
          next.splice(idx, 1);
          commit({ slides: next }, true);
          renderSourceTab();
        };
      });
    } else if (src.type === "media") {
      $("spUploadMediaBtn").onclick = () => pickAndUpload("video/*,audio/*", false, async ([file]) => {
        const uploaded = await uploadAssetFile(file);
        commit({ url: uploaded.url, fileName: uploaded.name, paused: false }, true);
        if (isStillBound()) renderSourceTab();
        onToast(`Loaded ${uploaded.name}`, "success", 2000);
      });
      $("spMediaPlayBtn").onclick = () => {
        const cur = getBoundSrc();
        if (!cur) return;
        commit({ paused: !cur.paused }, true);
        renderSourceTab();
      };
      $("spMediaRestartBtn").onclick = () => {
        const el = compositor.mediaElements.get(boundSourceId)?.el;
        if (el) { el.currentTime = 0; el.play().catch(() => {}); }
        commit({ paused: false }, false);
        renderSourceTab();
      };
      $("spMediaSeek").oninput = (e) => {
        const el = compositor.mediaElements.get(boundSourceId)?.el;
        if (el) el.currentTime = Number(e.target.value);
      };
      $("spMediaSpeed").oninput = (e) => {
        $("spSpeedVal").textContent = `${Number(e.target.value).toFixed(2)}x`;
        commit({ speed: Number(e.target.value) });
      };
      $("spMediaVol").oninput = (e) => {
        $("spMediaVolVal").textContent = `${Math.round(Number(e.target.value) * 100)}%`;
        commit({ volume: Number(e.target.value) });
      };
      $("spMediaLoop").onchange = (e) => commit({ loop: e.target.checked }, true);
      $("spMediaRestartShow").onchange = (e) => commit({ restartOnShow: e.target.checked }, true);
    } else if (src.type === "text") {
      if ($("spTextReplayTopBtn")) {
        $("spTextReplayTopBtn").onclick = () => {
          mgPreviewAnimStart = performance.now();
          compositor.replayAnimation(boundSourceId);
        };
      }
      sourcePane.querySelectorAll("[data-stage-bg]").forEach((b) => {
        b.onclick = () => {
          stageBackdrop = b.dataset.stageBg || "dark";
          sourcePane.querySelectorAll("[data-stage-bg]").forEach((x) => x.classList.toggle("active", x === b));
        };
      });
      $("spTextBody").oninput = (e) => commit({ text: e.target.value });
      $("spFontFamily").onchange = (e) => commit({ fontFamily: e.target.value }, true);
      $("spTextAlign").onchange = (e) => commit({ align: e.target.value }, true);
      $("spFontSize").oninput = (e) => { $("spFontSizeVal").textContent = `${e.target.value} px`; commit({ fontSize: Number(e.target.value) }); };
      $("spScrollSpeed").oninput = (e) => { $("spScrollVal").textContent = `${e.target.value} px/s`; commit({ scrollSpeed: Number(e.target.value) }); };
      $("spTextColor").oninput = (e) => { updateColorLabel(e); commit({ color: e.target.value }); };
      $("spBgColor").oninput = (e) => commit({ bgColor: e.target.value });
      $("spBgOpacity").oninput = (e) => commit({ bgOpacity: Number(e.target.value) });
      $("spOutlineWidth").oninput = (e) => { $("spOutlineVal").textContent = `${e.target.value} px`; commit({ outlineWidth: Number(e.target.value) }); };
      $("spTextShadow").onchange = (e) => commit({ shadow: e.target.checked }, true);
      $("spTextReplayBtn").onclick = () => {
        mgPreviewAnimStart = performance.now();
        compositor.replayAnimation(boundSourceId);
      };
      $("spTextAnimIn").onchange = (e) => {
        commit({ animIn: e.target.value }, true);
        mgPreviewAnimStart = performance.now();
        compositor.replayAnimation(boundSourceId);
      };
      $("spTextIdle").onchange = (e) => commit({ idleAnim: e.target.value }, true);
      mgPreviewAnimStart = performance.now();
      startMgPreviewLoop(getBoundSrc);
    } else if (src.type === "color") {
      $("spColorMode").onchange = (e) => commit({ colorMode: e.target.value }, true);
      $("spColor1").oninput = (e) => { updateColorLabel(e); commit({ color1: e.target.value }); };
      $("spColor2").oninput = (e) => { updateColorLabel(e); commit({ color2: e.target.value }); };
      $("spGradAngle").oninput = (e) => { $("spGradAngleVal").textContent = `${e.target.value}°`; commit({ gradientAngle: Number(e.target.value) }); };
    } else if (src.type === "browser") {
      $("spBrowserUrl").onchange = (e) => commit({ url: e.target.value.trim() }, true);
      $("spBrowserHtml").oninput = (e) => commit({ html: e.target.value });
    } else if (src.type === "scene") {
      $("spTargetScene").onchange = (e) => commit({ targetSceneId: e.target.value }, true);
    } else if (src.type === "countdown" || src.type === "card") {
      $("spCardReplayBtn").onclick = () => compositor.replayAnimation(boundSourceId);
      $("spCardTitle").oninput = (e) => commit({ title: e.target.value });
      $("spCardSub").oninput = (e) => commit({ subtitle: e.target.value });
      $("spCardAccent").oninput = (e) => { updateColorLabel(e); commit({ accentColor: e.target.value }); };
    }
  }

  function renderTransformTab() {
    const info = currentSrc();
    if (!info) return;
    const { src, sources } = info;
    const tr = normalizeTransform(src, sources);
    const { w: cw, h: ch } = getCanvasResolution();

    transformPane.innerHTML = `
      <div class="form-grid-4">
        <div class="form-group"><label>X (px)</label><input id="trX" type="number" class="hw-input" value="${Math.round(tr.x * cw)}" /></div>
        <div class="form-group"><label>Y (px)</label><input id="trY" type="number" class="hw-input" value="${Math.round(tr.y * ch)}" /></div>
        <div class="form-group"><label>Width</label><input id="trW" type="number" min="24" class="hw-input" value="${Math.round(tr.w * cw)}" /></div>
        <div class="form-group"><label>Height</label><input id="trH" type="number" min="24" class="hw-input" value="${Math.round(tr.h * ch)}" /></div>
      </div>

      <div class="form-grid-2">
        <div class="form-group">
          <div class="field-row"><label>Rotation</label><span id="trRotVal" class="mono-val">${Math.round(tr.rotation)}°</span></div>
          <input id="trRot" type="range" min="-180" max="180" step="1" value="${Math.round(tr.rotation)}" class="h-slider" />
        </div>
        <div class="form-group">
          <div class="field-row"><label>Opacity</label><span id="trOpVal" class="mono-val">${Math.round(tr.opacity * 100)}%</span></div>
          <input id="trOp" type="range" min="0" max="1" step="0.02" value="${tr.opacity}" class="h-slider" />
        </div>
      </div>

      <div class="form-grid-2">
        <div class="form-group">
          <label>Fit Mode</label>
          <select id="trFit" class="hw-select">
            <option value="contain" ${tr.fit === "contain" ? "selected" : ""}>Contain (No Crop)</option>
            <option value="cover" ${tr.fit === "cover" ? "selected" : ""}>Cover (Fill Box)</option>
            <option value="stretch" ${tr.fit === "stretch" ? "selected" : ""}>Stretch</option>
          </select>
        </div>
        <div class="form-group">
          <div class="field-row"><label>Corner Radius</label><span id="trRadVal" class="mono-val">${Math.round(tr.radius)} px</span></div>
          <input id="trRad" type="range" min="0" max="64" step="1" value="${Math.round(tr.radius)}" class="h-slider" />
        </div>
      </div>

      <div class="dsp-card">
        <div class="dsp-card-head">
          <span class="dsp-card-title">Crop Edges (or hold Alt + Drag edge on canvas)</span>
        </div>
        <div class="form-grid-4">
          <div class="form-group"><label>Left %</label><input id="trCL" type="number" min="0" max="45" class="hw-input" value="${Math.round(tr.cropL * 100)}" /></div>
          <div class="form-group"><label>Right %</label><input id="trCR" type="number" min="0" max="45" class="hw-input" value="${Math.round(tr.cropR * 100)}" /></div>
          <div class="form-group"><label>Top %</label><input id="trCT" type="number" min="0" max="45" class="hw-input" value="${Math.round(tr.cropT * 100)}" /></div>
          <div class="form-group"><label>Bottom %</label><input id="trCB" type="number" min="0" max="45" class="hw-input" value="${Math.round(tr.cropB * 100)}" /></div>
        </div>
      </div>

      <div class="form-grid-2">
        <label class="toggle-row">
          <div><div class="toggle-title">Flip Horizontal</div></div>
          <input id="trFlipH" type="checkbox" class="hw-switch" ${tr.flipH ? "checked" : ""} />
        </label>
        <label class="toggle-row">
          <div><div class="toggle-title">Flip Vertical</div></div>
          <input id="trFlipV" type="checkbox" class="hw-switch" ${tr.flipV ? "checked" : ""} />
        </label>
      </div>
    `;

    const patchTr = (p, save = false) => {
      const cur = currentSrc();
      if (!cur) return;
      const merged = { ...normalizeTransform(cur.src, cur.sources), ...p };
      onPatchSource(ctx.sceneId, ctx.sourceId, { transform: merged }, { commitHistory: save });
    };

    $("trX").oninput = (e) => patchTr({ x: Number(e.target.value) / cw });
    $("trY").oninput = (e) => patchTr({ y: Number(e.target.value) / ch });
    $("trW").oninput = (e) => patchTr({ w: Math.max(0.02, Number(e.target.value) / cw) });
    $("trH").oninput = (e) => patchTr({ h: Math.max(0.02, Number(e.target.value) / ch) });
    $("trRot").oninput = (e) => { $("trRotVal").textContent = `${e.target.value}°`; patchTr({ rotation: Number(e.target.value) }); };
    $("trOp").oninput = (e) => { $("trOpVal").textContent = `${Math.round(Number(e.target.value) * 100)}%`; patchTr({ opacity: Number(e.target.value) }); };
    $("trFit").onchange = (e) => patchTr({ fit: e.target.value }, true);
    $("trRad").oninput = (e) => { $("trRadVal").textContent = `${e.target.value} px`; patchTr({ radius: Number(e.target.value) }); };
    $("trCL").oninput = (e) => patchTr({ cropL: Math.max(0, Math.min(0.45, Number(e.target.value) / 100)) });
    $("trCR").oninput = (e) => patchTr({ cropR: Math.max(0, Math.min(0.45, Number(e.target.value) / 100)) });
    $("trCT").oninput = (e) => patchTr({ cropT: Math.max(0, Math.min(0.45, Number(e.target.value) / 100)) });
    $("trCB").oninput = (e) => patchTr({ cropB: Math.max(0, Math.min(0.45, Number(e.target.value) / 100)) });
    $("trFlipH").onchange = (e) => patchTr({ flipH: e.target.checked }, true);
    $("trFlipV").onchange = (e) => patchTr({ flipV: e.target.checked }, true);
  }

  function renderFiltersTab() {
    if (!filtersPane) return;
    const info = currentSrc();
    if (!info) return;
    const rawF = { ...DEFAULT_FILTERS, ...(info.src.filters || {}) };
    const f = {
      enabled: rawF.enabled !== false,
      preset: String(rawF.preset || "none"),
      brightness: Number.isFinite(Number(rawF.brightness)) ? Number(rawF.brightness) : 100,
      contrast: Number.isFinite(Number(rawF.contrast)) ? Number(rawF.contrast) : 100,
      saturation: Number.isFinite(Number(rawF.saturation)) ? Number(rawF.saturation) : 100,
      hue: Number.isFinite(Number(rawF.hue)) ? Number(rawF.hue) : 0,
      blur: Number.isFinite(Number(rawF.blur)) ? Number(rawF.blur) : 0,
      chromaEnabled: Boolean(rawF.chromaEnabled),
      chromaColor: /^#[0-9a-fA-F]{6}$/.test(String(rawF.chromaColor || "")) ? rawF.chromaColor : "#00b140",
      chromaSimilarity: Number.isFinite(Number(rawF.chromaSimilarity)) ? Number(rawF.chromaSimilarity) : 38,
      chromaSmoothness: Number.isFinite(Number(rawF.chromaSmoothness)) ? Number(rawF.chromaSmoothness) : 14,
      chromaSpill: Number.isFinite(Number(rawF.chromaSpill)) ? Number(rawF.chromaSpill) : 28
    };

    filtersPane.innerHTML = `
      <label class="toggle-row">
        <div>
          <div class="toggle-title">Enable Video Filters</div>
          <div class="toggle-sub">Quickly A/B bypass all color &amp; chroma key effects on this source</div>
        </div>
        <input id="flEnabled" type="checkbox" class="hw-switch" ${f.enabled !== false ? "checked" : ""} />
      </label>

      <div class="form-group">
        <label>PRISM Mood Presets</label>
        <div class="preset-chips">
          ${Object.entries(MOOD_PRESETS).map(([k, p]) => `<button type="button" class="chip-btn ${f.preset === k ? "active" : ""}" data-mood="${k}">${esc(p.label)}</button>`).join("")}
        </div>
      </div>

      <div class="dsp-card">
        <div class="dsp-card-head"><span class="dsp-card-title">Color Grading &amp; Retouch</span></div>
        <div class="form-grid-2">
          <div class="form-group">
            <div class="field-row"><label>Brightness</label><span id="flBrVal" class="mono-val">${f.brightness}%</span></div>
            <input id="flBr" type="range" min="50" max="160" step="1" value="${f.brightness}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Contrast</label><span id="flCoVal" class="mono-val">${f.contrast}%</span></div>
            <input id="flCo" type="range" min="50" max="180" step="1" value="${f.contrast}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Saturation</label><span id="flSaVal" class="mono-val">${f.saturation}%</span></div>
            <input id="flSa" type="range" min="0" max="200" step="1" value="${f.saturation}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Hue / Warmth</label><span id="flHuVal" class="mono-val">${f.hue}°</span></div>
            <input id="flHu" type="range" min="-90" max="90" step="1" value="${f.hue}" class="h-slider" />
          </div>
        </div>
        <div class="form-group">
          <div class="field-row"><label>Soft Blur / Glow</label><span id="flBlVal" class="mono-val">${f.blur} px</span></div>
          <input id="flBl" type="range" min="0" max="12" step="0.2" value="${f.blur}" class="h-slider" />
        </div>
      </div>

      <div class="dsp-card">
        <div class="dsp-card-head">
          <div>
            <div class="dsp-card-title">Chroma Key (Green / Blue Screen Removal)</div>
            <div class="field-hint">Remove background color cleanly so layers behind this source show through</div>
          </div>
          <input id="flChromaEn" type="checkbox" class="hw-switch" ${f.chromaEnabled ? "checked" : ""} />
        </div>
        <div class="form-inline" style="flex-wrap:wrap">
          <button type="button" class="chip-btn" data-ck-color="#00b140">Green Screen</button>
          <button type="button" class="chip-btn" data-ck-color="#0047bb">Blue Screen</button>
          <div class="color-input-wrap">
            <input id="flCkColor" type="color" class="hw-color" value="${esc(f.chromaColor || "#00b140")}" />
            <span class="mono-val">${esc(f.chromaColor || "#00b140")}</span>
          </div>
        </div>
        <div class="eq-grid">
          <div class="form-group">
            <div class="field-row"><label>Similarity</label><span id="flCkSimVal" class="mono-val">${f.chromaSimilarity}</span></div>
            <input id="flCkSim" type="range" min="5" max="85" step="1" value="${f.chromaSimilarity}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Smoothness</label><span id="flCkSmVal" class="mono-val">${f.chromaSmoothness}</span></div>
            <input id="flCkSm" type="range" min="1" max="45" step="1" value="${f.chromaSmoothness}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Spill Cut</label><span id="flCkSpVal" class="mono-val">${f.chromaSpill}%</span></div>
            <input id="flCkSp" type="range" min="0" max="100" step="2" value="${f.chromaSpill}" class="h-slider" />
          </div>
        </div>
      </div>
    `;

    const patchFl = (p, save = false) => {
      const cur = currentSrc();
      if (!cur) return;
      const merged = { ...DEFAULT_FILTERS, ...(cur.src.filters || {}), ...p };
      onPatchSource(ctx.sceneId, ctx.sourceId, { filters: merged }, { commitHistory: save });
    };

    $("flEnabled").onchange = (e) => patchFl({ enabled: e.target.checked }, true);
    filtersPane.querySelectorAll("[data-mood]").forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.mood;
        const m = MOOD_PRESETS[key];
        if (!m) return;
        const { label, ...vals } = m;
        patchFl({ preset: key, enabled: true, ...vals }, true);
        renderFiltersTab();
      };
    });
    $("flBr").oninput = (e) => { $("flBrVal").textContent = `${e.target.value}%`; patchFl({ brightness: Number(e.target.value), preset: "custom" }); };
    $("flCo").oninput = (e) => { $("flCoVal").textContent = `${e.target.value}%`; patchFl({ contrast: Number(e.target.value), preset: "custom" }); };
    $("flSa").oninput = (e) => { $("flSaVal").textContent = `${e.target.value}%`; patchFl({ saturation: Number(e.target.value), preset: "custom" }); };
    $("flHu").oninput = (e) => { $("flHuVal").textContent = `${e.target.value}°`; patchFl({ hue: Number(e.target.value), preset: "custom" }); };
    $("flBl").oninput = (e) => { $("flBlVal").textContent = `${e.target.value} px`; patchFl({ blur: Number(e.target.value), preset: "custom" }); };

    $("flChromaEn").onchange = (e) => patchFl({ chromaEnabled: e.target.checked }, true);
    $("flCkColor").oninput = (e) => {
      if (e.target.nextElementSibling) e.target.nextElementSibling.textContent = e.target.value;
      patchFl({ chromaColor: e.target.value });
    };
    filtersPane.querySelectorAll("[data-ck-color]").forEach((btn) => {
      btn.onclick = () => { patchFl({ chromaColor: btn.dataset.ckColor, chromaEnabled: true }, true); renderFiltersTab(); };
    });
    $("flCkSim").oninput = (e) => { $("flCkSimVal").textContent = e.target.value; patchFl({ chromaSimilarity: Number(e.target.value) }); };
    $("flCkSm").oninput = (e) => { $("flCkSmVal").textContent = e.target.value; patchFl({ chromaSmoothness: Number(e.target.value) }); };
    $("flCkSp").oninput = (e) => { $("flCkSpVal").textContent = `${e.target.value}%`; patchFl({ chromaSpill: Number(e.target.value) }); };
  }

  function pickAndUpload(accept, multiple, handler) {
    const inp = $("assetFileInput");
    inp.accept = accept;
    inp.multiple = multiple;
    inp.value = "";
    inp.onchange = async () => {
      const files = Array.from(inp.files || []);
      if (!files.length) return;
      try {
        await handler(files);
      } catch (err) {
        onToast(err.message || "File upload failed", "error");
      }
    };
    inp.click();
  }

  $("propsTabBar").querySelectorAll(".d-tab").forEach((b) => {
    b.onclick = () => switchTab(b.dataset.ptab);
  });
  resetBtn.onclick = () => {
    if (!ctx) return;
    if (ctx.tab === "filters") {
      onPatchSource(ctx.sceneId, ctx.sourceId, { filters: { ...DEFAULT_FILTERS } }, { commitHistory: true });
      renderFiltersTab();
    } else {
      onPatchSource(ctx.sceneId, ctx.sourceId, { transform: { ...DEFAULT_TRANSFORM } }, { commitHistory: true });
      renderTransformTab();
    }
  };
  const close = () => {
    stopMgPreviewLoop();
    backdrop.querySelector(".hw-modal")?.classList.remove("mg-wide");
    backdrop.hidden = true;
    ctx = null;
  };
  $("closeSourcePropsBtn").onclick = close;
  $("propsDoneBtn").onclick = close;
  backdrop.onclick = (e) => { if (e.target === backdrop) close(); };

  return {
    open(sceneId, sourceId, tab = "source") {
      ctx = { sceneId, sourceId, tab };
      const info = currentSrc();
      if (!info) return;
      titleEl.textContent = `${info.src.name} · Properties`;
      const visual = isVisualSource(info.src);
      transformTabBtn.hidden = !visual;
      if (filtersTabBtn) filtersTabBtn.hidden = !visual;
      backdrop.querySelector(".hw-modal")?.classList.toggle("mg-wide", ["template", "clock", "text"].includes(info.src.type));
      backdrop.hidden = false;
      renderSourceTab();
      switchTab(visual ? tab : "source");
    },
    close,
    isOpen: () => !backdrop.hidden,
    pickAndUpload
  };
}

// ==================== PRO AUDIO DSP INSPECTOR ====================
export function createAudioDspInspector({ mixer, onDspChanged }) {
  let activeCh = "mic";
  const backdrop = $("dspModalBackdrop");
  const body = $("dspModalBody");

  function persistDsp(ch, dsp) {
    try { localStorage.setItem(`b5s.dsp.${ch}`, JSON.stringify(dsp)); } catch {}
    onDspChanged(ch, dsp);
  }

  function loadPersistedDsp() {
    for (const ch of ["mic", "screen", "media"]) {
      try {
        const raw = localStorage.getItem(`b5s.dsp.${ch}`);
        if (raw) mixer.setDsp(ch, JSON.parse(raw));
      } catch {}
    }
  }

  function render() {
    const rawDsp = mixer.getDsp(activeCh);
    const dsp = {
      ...DEFAULT_DSP,
      ...rawDsp,
      gainDb: Number.isFinite(Number(rawDsp.gainDb)) ? Number(rawDsp.gainDb) : 0,
      syncOffsetMs: Number.isFinite(Number(rawDsp.syncOffsetMs)) ? Number(rawDsp.syncOffsetMs) : 0,
      pan: Number.isFinite(Number(rawDsp.pan)) ? Number(rawDsp.pan) : 0,
      hpfFreq: Number.isFinite(Number(rawDsp.hpfFreq)) ? Number(rawDsp.hpfFreq) : 85,
      eqLow: Number.isFinite(Number(rawDsp.eqLow)) ? Number(rawDsp.eqLow) : 0,
      eqMud: Number.isFinite(Number(rawDsp.eqMud)) ? Number(rawDsp.eqMud) : 0,
      eqMid: Number.isFinite(Number(rawDsp.eqMid)) ? Number(rawDsp.eqMid) : 0,
      eqHigh: Number.isFinite(Number(rawDsp.eqHigh)) ? Number(rawDsp.eqHigh) : 0,
      deEsserAmount: Number.isFinite(Number(rawDsp.deEsserAmount)) ? Number(rawDsp.deEsserAmount) : 5,
      deEsserFreq: Number.isFinite(Number(rawDsp.deEsserFreq)) ? Number(rawDsp.deEsserFreq) : 6500,
      gateThresholdDb: Number.isFinite(Number(rawDsp.gateThresholdDb)) ? Number(rawDsp.gateThresholdDb) : -42,
      gateHoldMs: Number.isFinite(Number(rawDsp.gateHoldMs)) ? Number(rawDsp.gateHoldMs) : 260,
      gateRangeDb: Number.isFinite(Number(rawDsp.gateRangeDb)) ? Number(rawDsp.gateRangeDb) : -18,
      compThresholdDb: Number.isFinite(Number(rawDsp.compThresholdDb)) ? Number(rawDsp.compThresholdDb) : -18,
      compRatio: Number.isFinite(Number(rawDsp.compRatio)) ? Number(rawDsp.compRatio) : 4,
      compMakeupDb: Number.isFinite(Number(rawDsp.compMakeupDb)) ? Number(rawDsp.compMakeupDb) : 0,
      duckAmountDb: Number.isFinite(Number(rawDsp.duckAmountDb)) ? Number(rawDsp.duckAmountDb) : -12
    };
    const isMic = activeCh === "mic";

    $("dspChTabs").querySelectorAll(".d-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.dspTab === activeCh);
    });

    const churchPresets = Object.entries(DSP_PRESETS).filter(([, p]) => p.group === "church");
    const generalPresets = Object.entries(DSP_PRESETS).filter(([, p]) => p.group !== "church");
    const isBypassed = Boolean(dsp.bypassed);
    const isMonitoring = (dsp.monitorMode || (dsp.monitor ? "monitor-and-output" : "off")) !== "off";

    body.innerHTML = `
      <div class="ab-compare-bar ${isBypassed ? "is-bypassed" : ""}">
        <div class="ab-compare-left">
          <div class="ab-compare-title">One-Click Sound Compare (Before vs After)</div>
          <div class="ab-compare-sub">${!isMonitoring
            ? "Headphone monitor is OFF — click 🎧 Hear Myself (use headphones) to hear your live voice"
            : (isBypassed ? "🎧 Hearing RAW unprocessed mic — click Pro FX to hear edits" : "🎧 Hearing Pro FX live — click Original to compare raw sound")}</div>
        </div>
        <div class="ab-compare-actions">
          <div class="ab-seg-group" role="group" aria-label="Compare Original vs Pro FX">
            <button id="dspAbProBtn" class="ab-seg-btn ${!isBypassed ? "active pro" : ""}" type="button">Pro FX (With Edits)</button>
            <button id="dspAbRawBtn" class="ab-seg-btn ${isBypassed ? "active raw" : ""}" type="button">Original (No Edits)</button>
          </div>
          <button id="dspHearSelfBtn" class="hear-self-btn ${isMonitoring ? "on" : ""}" type="button" title="Hear your live voice in headphones while comparing">
            ${isMonitoring ? "🎧 Hearing Myself: ON" : "🎧 Hear Myself (OFF)"}
          </button>
        </div>
      </div>

      ${isMic ? `
        <div class="form-group">
          <div class="field-row">
            <label>Ghanaian Church Pro Audio Setups (Ready-Made · No Plugins Needed)</label>
            <span class="mono-val">${churchPresets.length} Pro Setups</span>
          </div>
          <div class="church-preset-grid">
            ${churchPresets.map(([k, p]) => `
              <button class="church-preset-card ${dsp.activePreset === k ? "active" : ""}" data-dsp-preset="${k}" type="button">
                <div class="cp-head">
                  <span class="cp-name">${esc(p.label)}</span>
                  ${p.badge ? `<span class="cp-badge">${esc(p.badge)}</span>` : ""}
                </div>
                <div class="cp-desc">${esc(p.desc || "")}</div>
              </button>
            `).join("")}
          </div>
        </div>

        <div class="form-group">
          <label>General Broadcast Presets</label>
          <div class="preset-chips">
            ${generalPresets.map(([k, p]) => `<button class="chip-btn ${dsp.activePreset === k ? "active" : ""}" data-dsp-preset="${k}" type="button">${esc(p.label)}</button>`).join("")}
          </div>
        </div>
      ` : ""}

      <div class="dsp-card">
        <div class="dsp-card-head">
          <span class="dsp-card-title">Input, Sync Delay &amp; Routing</span>
          <span id="dspStatusBadge" class="dsp-badge">Ready</span>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <div class="field-row"><label>Preamp Gain</label><span id="dspGainVal" class="mono-val">${dsp.gainDb > 0 ? "+" : ""}${Number(dsp.gainDb).toFixed(1)} dB</span></div>
            <input id="dspGain" type="range" min="-12" max="18" step="0.5" value="${dsp.gainDb}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Lip-Sync Offset</label><span id="dspSyncVal" class="mono-val">${Math.round(dsp.syncOffsetMs)} ms</span></div>
            <input id="dspSync" type="range" min="0" max="500" step="10" value="${dsp.syncOffsetMs}" class="h-slider" />
          </div>
        </div>
        <div class="form-group">
          <div class="field-row"><label>Stereo Balance (Pan)</label><span id="dspPanVal" class="mono-val">${dsp.pan === 0 ? "Center" : dsp.pan < 0 ? `L ${Math.round(Math.abs(dsp.pan) * 100)}%` : `R ${Math.round(dsp.pan * 100)}%`}</span></div>
          <input id="dspPan" type="range" min="-1" max="1" step="0.05" value="${dsp.pan}" class="h-slider" />
        </div>
        <div class="form-grid-2">
          <label class="toggle-row">
            <div><div class="toggle-title">Mono Downmix</div><div class="toggle-sub">Center single-channel mics</div></div>
            <input id="dspMono" type="checkbox" class="hw-switch" ${dsp.mono ? "checked" : ""} />
          </label>
          <div class="form-group">
            <label for="dspMonitorMode">Audio Monitoring (Hear Locally)</label>
            <select id="dspMonitorMode" class="hw-select">
              <option value="off" ${(dsp.monitorMode || (dsp.monitor ? "monitor-and-output" : "off")) === "off" ? "selected" : ""}>Monitor Off (Stream Only)</option>
              <option value="monitor-only" ${dsp.monitorMode === "monitor-only" ? "selected" : ""}>Monitor Only (Mute Output)</option>
              <option value="monitor-and-output" ${(dsp.monitorMode || (dsp.monitor ? "monitor-and-output" : "off")) === "monitor-and-output" ? "selected" : ""}>Monitor and Output</option>
            </select>
          </div>
        </div>
      </div>

      <div class="form-grid-2">
        <div class="dsp-card">
          <div class="dsp-card-head">
            <div>
              <span class="dsp-card-title">High-Pass Filter (Rumble Cut)</span>
              <div class="field-hint">Strips HVAC hum, mic bumps &amp; low-end mud</div>
            </div>
            <input id="dspHpfEn" type="checkbox" class="hw-switch" ${dsp.hpfEnabled ? "checked" : ""} />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Cutoff Frequency</label><span id="dspHpfFreqVal" class="mono-val">${Math.round(dsp.hpfFreq)} Hz</span></div>
            <input id="dspHpfFreq" type="range" min="40" max="200" step="5" value="${dsp.hpfFreq}" class="h-slider" />
          </div>
        </div>

        <div class="dsp-card">
          <div class="dsp-card-head">
            <div>
              <span class="dsp-card-title">Dynamic De-Esser</span>
              <div class="field-hint">Tames harsh "S / T / Sh" sibilance</div>
            </div>
            <div class="form-inline">
              <span id="dspDeEssBadge" class="dsp-badge">${dsp.deEsserEnabled ? "0.0 dB" : "Off"}</span>
              <input id="dspDeEssEn" type="checkbox" class="hw-switch" ${dsp.deEsserEnabled ? "checked" : ""} />
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <div class="field-row"><label>Strength</label><span id="dspDeEssAmtVal" class="mono-val">${Number(dsp.deEsserAmount).toFixed(1)} dB</span></div>
              <input id="dspDeEssAmt" type="range" min="1" max="10" step="0.5" value="${dsp.deEsserAmount}" class="h-slider" />
            </div>
            <div class="form-group">
              <div class="field-row"><label>Focus</label><span id="dspDeEssFreqVal" class="mono-val">${(dsp.deEsserFreq / 1000).toFixed(1)} kHz</span></div>
              <input id="dspDeEssFreq" type="range" min="4500" max="9000" step="250" value="${dsp.deEsserFreq}" class="h-slider" />
            </div>
          </div>
        </div>
      </div>

      <div class="dsp-card">
        <div class="dsp-card-head">
          <span class="dsp-card-title">4-Band Broadcast Equalizer</span>
          <input id="dspEqEn" type="checkbox" class="hw-switch" ${dsp.eqEnabled ? "checked" : ""} />
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <div class="field-row"><label>Low 120Hz (Warmth)</label><span id="dspEqLVal" class="mono-val">${dsp.eqLow > 0 ? "+" : ""}${dsp.eqLow} dB</span></div>
            <input id="dspEqL" type="range" min="-12" max="12" step="0.5" value="${dsp.eqLow}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Mud 280Hz (Hall Cut)</label><span id="dspEqMudVal" class="mono-val">${dsp.eqMud > 0 ? "+" : ""}${dsp.eqMud} dB</span></div>
            <input id="dspEqMud" type="range" min="-12" max="6" step="0.5" value="${dsp.eqMud}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Presence 2.5kHz (Clarity)</label><span id="dspEqMVal" class="mono-val">${dsp.eqMid > 0 ? "+" : ""}${dsp.eqMid} dB</span></div>
            <input id="dspEqM" type="range" min="-12" max="12" step="0.5" value="${dsp.eqMid}" class="h-slider" />
          </div>
          <div class="form-group">
            <div class="field-row"><label>Air 8kHz (Brightness)</label><span id="dspEqHVal" class="mono-val">${dsp.eqHigh > 0 ? "+" : ""}${dsp.eqHigh} dB</span></div>
            <input id="dspEqH" type="range" min="-12" max="12" step="0.5" value="${dsp.eqHigh}" class="h-slider" />
          </div>
        </div>
      </div>

      <div class="form-grid-2">
        <div class="dsp-card">
          <div class="dsp-card-head">
            <span class="dsp-card-title">Noise Gate / Crowd Expander</span>
            <div class="form-inline">
              <span id="dspGateBadge" class="dsp-badge">${dsp.gateEnabled ? "Open" : "Off"}</span>
              <input id="dspGateEn" type="checkbox" class="hw-switch" ${dsp.gateEnabled ? "checked" : ""} />
            </div>
          </div>
          <div class="form-group">
            <div class="field-row"><label>Threshold</label><span id="dspGateThVal" class="mono-val">${dsp.gateThresholdDb} dB</span></div>
            <input id="dspGateTh" type="range" min="-60" max="-15" step="1" value="${dsp.gateThresholdDb}" class="h-slider" />
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <div class="field-row"><label>Reduction</label><span id="dspGateRangeVal" class="mono-val">${dsp.gateRangeDb} dB</span></div>
              <input id="dspGateRange" type="range" min="-40" max="-6" step="1" value="${dsp.gateRangeDb}" class="h-slider" />
            </div>
            <div class="form-group">
              <div class="field-row"><label>Hold Time</label><span id="dspGateHoldVal" class="mono-val">${Math.round(dsp.gateHoldMs)} ms</span></div>
              <input id="dspGateHold" type="range" min="80" max="600" step="20" value="${dsp.gateHoldMs}" class="h-slider" />
            </div>
          </div>
        </div>

        <div class="dsp-card">
          <div class="dsp-card-head">
            <span class="dsp-card-title">Broadcast Compressor</span>
            <div class="form-inline">
              <span id="dspCompBadge" class="dsp-badge">${dsp.compEnabled ? "0.0 dB" : "Off"}</span>
              <input id="dspCompEn" type="checkbox" class="hw-switch" ${dsp.compEnabled ? "checked" : ""} />
            </div>
          </div>
          <div class="form-group">
            <div class="field-row"><label>Threshold</label><span id="dspCompThVal" class="mono-val">${dsp.compThresholdDb} dB</span></div>
            <input id="dspCompTh" type="range" min="-40" max="0" step="1" value="${dsp.compThresholdDb}" class="h-slider" />
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <div class="field-row"><label>Ratio</label><span id="dspCompRatVal" class="mono-val">${dsp.compRatio}:1</span></div>
              <input id="dspCompRat" type="range" min="1" max="16" step="0.5" value="${dsp.compRatio}" class="h-slider" />
            </div>
            <div class="form-group">
              <div class="field-row"><label>Makeup</label><span id="dspCompMkVal" class="mono-val">+${Number(dsp.compMakeupDb).toFixed(1)} dB</span></div>
              <input id="dspCompMk" type="range" min="0" max="12" step="0.5" value="${dsp.compMakeupDb}" class="h-slider" />
            </div>
          </div>
        </div>
      </div>

      ${!isMic ? `
        <div class="dsp-card">
          <div class="dsp-card-head">
            <div>
              <div class="dsp-card-title">Auto-Ducking (Sidechain from Mic)</div>
              <div class="field-hint">Automatically lowers ${activeCh} volume whenever you speak into the microphone.</div>
            </div>
            <div class="form-inline">
              <span id="dspDuckBadge" class="dsp-badge">${dsp.duckEnabled ? "Armed" : "Off"}</span>
              <input id="dspDuckEn" type="checkbox" class="hw-switch" ${dsp.duckEnabled ? "checked" : ""} />
            </div>
          </div>
          <div class="form-group">
            <div class="field-row"><label>Duck Reduction</label><span id="dspDuckVal" class="mono-val">${dsp.duckAmountDb} dB</span></div>
            <input id="dspDuckAmt" type="range" min="-24" max="-3" step="1" value="${dsp.duckAmountDb}" class="h-slider" />
          </div>
        </div>
      ` : ""}
    `;

    const patch = (p) => {
      const next = mixer.setDsp(activeCh, p);
      persistDsp(activeCh, next);
    };

    const abPro = $("dspAbProBtn");
    const abRaw = $("dspAbRawBtn");
    const hearBtn = $("dspHearSelfBtn");
    if (abPro) abPro.onclick = () => { mixer.ensureContext(); patch({ bypassed: false }); render(); };
    if (abRaw) abRaw.onclick = () => { mixer.ensureContext(); patch({ bypassed: true }); render(); };
    if (hearBtn) {
      hearBtn.onclick = () => {
        const ctx = mixer.ensureContext();
        if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
        const curMode = mixer.getDsp(activeCh).monitorMode || "off";
        patch({ monitorMode: curMode === "off" ? "monitor-and-output" : "off" });
        render();
      };
    }

    body.querySelectorAll("[data-dsp-preset]").forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.dspPreset;
        const preset = DSP_PRESETS[key];
        if (!preset) return;
        const { label, group, badge, desc, ...vals } = preset;
        mixer.ensureContext();
        patch({ ...vals, bypassed: false, activePreset: key });
        render();
      };
    });

    $("dspGain").oninput = (e) => { const v = Number(e.target.value); $("dspGainVal").textContent = `${v > 0 ? "+" : ""}${v.toFixed(1)} dB`; patch({ gainDb: v }); };
    $("dspSync").oninput = (e) => { const v = Number(e.target.value); $("dspSyncVal").textContent = `${Math.round(v)} ms`; patch({ syncOffsetMs: v }); };
    $("dspPan").oninput = (e) => { const v = Number(e.target.value); $("dspPanVal").textContent = v === 0 ? "Center" : v < 0 ? `L ${Math.round(Math.abs(v) * 100)}%` : `R ${Math.round(v * 100)}%`; patch({ pan: v }); };
    $("dspMono").onchange = (e) => patch({ mono: e.target.checked });
    $("dspMonitorMode").onchange = (e) => {
      mixer.ensureContext();
      patch({ monitorMode: e.target.value });
    };

    $("dspHpfEn").onchange = (e) => patch({ hpfEnabled: e.target.checked });
    $("dspHpfFreq").oninput = (e) => { const v = Number(e.target.value); $("dspHpfFreqVal").textContent = `${Math.round(v)} Hz`; patch({ hpfFreq: v }); };

    $("dspDeEssEn").onchange = (e) => { patch({ deEsserEnabled: e.target.checked }); refreshTelemetry(); };
    $("dspDeEssAmt").oninput = (e) => { const v = Number(e.target.value); $("dspDeEssAmtVal").textContent = `${v.toFixed(1)} dB`; patch({ deEsserAmount: v }); };
    $("dspDeEssFreq").oninput = (e) => { const v = Number(e.target.value); $("dspDeEssFreqVal").textContent = `${(v / 1000).toFixed(1)} kHz`; patch({ deEsserFreq: v }); };

    $("dspEqEn").onchange = (e) => patch({ eqEnabled: e.target.checked });
    $("dspEqL").oninput = (e) => { const v = Number(e.target.value); $("dspEqLVal").textContent = `${v > 0 ? "+" : ""}${v} dB`; patch({ eqLow: v }); };
    $("dspEqMud").oninput = (e) => { const v = Number(e.target.value); $("dspEqMudVal").textContent = `${v > 0 ? "+" : ""}${v} dB`; patch({ eqMud: v }); };
    $("dspEqM").oninput = (e) => { const v = Number(e.target.value); $("dspEqMVal").textContent = `${v > 0 ? "+" : ""}${v} dB`; patch({ eqMid: v }); };
    $("dspEqH").oninput = (e) => { const v = Number(e.target.value); $("dspEqHVal").textContent = `${v > 0 ? "+" : ""}${v} dB`; patch({ eqHigh: v }); };

    $("dspGateEn").onchange = (e) => { patch({ gateEnabled: e.target.checked }); refreshTelemetry(); };
    $("dspGateTh").oninput = (e) => { const v = Number(e.target.value); $("dspGateThVal").textContent = `${v} dB`; patch({ gateThresholdDb: v }); };
    $("dspGateRange").oninput = (e) => { const v = Number(e.target.value); $("dspGateRangeVal").textContent = `${v} dB`; patch({ gateRangeDb: v }); };
    $("dspGateHold").oninput = (e) => { const v = Number(e.target.value); $("dspGateHoldVal").textContent = `${Math.round(v)} ms`; patch({ gateHoldMs: v }); };

    $("dspCompEn").onchange = (e) => { patch({ compEnabled: e.target.checked }); refreshTelemetry(); };
    $("dspCompTh").oninput = (e) => { const v = Number(e.target.value); $("dspCompThVal").textContent = `${v} dB`; patch({ compThresholdDb: v }); };
    $("dspCompRat").oninput = (e) => { const v = Number(e.target.value); $("dspCompRatVal").textContent = `${v}:1`; patch({ compRatio: v }); };
    $("dspCompMk").oninput = (e) => { const v = Number(e.target.value); $("dspCompMkVal").textContent = `+${v.toFixed(1)} dB`; patch({ compMakeupDb: v }); };

    if (!isMic) {
      $("dspDuckEn").onchange = (e) => { patch({ duckEnabled: e.target.checked }); refreshTelemetry(); };
      $("dspDuckAmt").oninput = (e) => { const v = Number(e.target.value); $("dspDuckVal").textContent = `${v} dB`; patch({ duckAmountDb: v }); };
    }
    refreshTelemetry();
  }

  function refreshTelemetry() {
    if (backdrop.hidden) return;
    const dsp = mixer.getDsp(activeCh);
    const tel = mixer.getChannelTelemetry(activeCh);
    const stBadge = $("dspStatusBadge");
    if (stBadge) {
      stBadge.textContent = tel.attached ? "Signal Active" : "No Audio Signal";
      stBadge.className = `dsp-badge ${tel.attached ? "open" : ""}`;
    }
    const deBadge = $("dspDeEssBadge");
    if (deBadge) {
      const cut = Math.min(0, tel.deEsserReductionDb || 0);
      deBadge.textContent = !dsp.deEsserEnabled ? "Off" : `${cut.toFixed(1)} dB`;
      deBadge.className = `dsp-badge ${dsp.deEsserEnabled && cut < -0.4 ? "active" : ""}`;
    }
    const gBadge = $("dspGateBadge");
    if (gBadge) {
      gBadge.textContent = !dsp.gateEnabled ? "Off" : tel.gateOpen ? "Open" : "Gated";
      gBadge.className = `dsp-badge ${!dsp.gateEnabled ? "" : tel.gateOpen ? "open" : "closed"}`;
    }
    const cBadge = $("dspCompBadge");
    if (cBadge) {
      const gr = Math.min(0, tel.reductionDb || 0);
      cBadge.textContent = !dsp.compEnabled ? "Off" : `GR ${gr.toFixed(1)} dB`;
      cBadge.className = `dsp-badge ${dsp.compEnabled && gr < -0.5 ? "active" : ""}`;
    }
    const dBadge = $("dspDuckBadge");
    if (dBadge) {
      dBadge.textContent = !dsp.duckEnabled ? "Off" : tel.ducking ? "Ducking!" : "Armed";
      dBadge.className = `dsp-badge ${!dsp.duckEnabled ? "" : tel.ducking ? "active" : "open"}`;
    }
  }

  $("dspChTabs").querySelectorAll(".d-tab").forEach((b) => {
    b.onclick = () => { activeCh = b.dataset.dspTab; render(); };
  });
  $("dspResetChBtn").onclick = () => {
    const next = mixer.setDsp(activeCh, { ...DEFAULT_DSP });
    persistDsp(activeCh, next);
    render();
  };
  const close = () => { backdrop.hidden = true; };
  $("closeDspModalBtn").onclick = close;
  $("dspCloseDoneBtn").onclick = close;
  backdrop.onclick = (e) => { if (e.target === backdrop) close(); };

  loadPersistedDsp();

  return {
    open(ch = "mic") {
      activeCh = ["mic", "screen", "media"].includes(ch) ? ch : "mic";
      backdrop.hidden = false;
      render();
    },
    close,
    isOpen: () => !backdrop.hidden,
    refreshTelemetry
  };
}
