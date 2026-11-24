// Interactive Pro Broadcast Setup & Help Guide for B5 Stream.
// Combines live studio readiness checks, 1-click pro presets, broadcast audio engineering tips,
// platform RTMP setup walkthroughs, live production workflows, and troubleshooting.

import { DSP_PRESETS } from "./audio.js";

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function createHelpGuide({
  getConfig,
  getState,
  getReadiness,
  mixer,
  onOpenSettings,
  onOpenDsp,
  onApplyAudioPreset,
  onApplyStreamProfile,
  onRunConnectionTest,
  onOpenAddCamera,
  onRescanHardware,
  onToggleStudioMode,
  onOpenProjector,
  onOpenShortcuts,
  onToast
}) {
  let activeTab = "quickstart";
  const backdrop = $("helpModalBackdrop");
  const body = $("helpModalBody");
  const tabBar = $("helpTabBar");

  function switchTab(tab) {
    activeTab = tab;
    if (tabBar) {
      tabBar.querySelectorAll(".d-tab").forEach((b) => {
        b.classList.toggle("active", b.dataset.htab === tab);
      });
    }
    render();
  }

  function renderQuickStart() {
    const cfg = getConfig() || {};
    const r = getReadiness();
    const checks = [
      {
        ok: r.hasCamera,
        title: "Camera / Visual Source Connected",
        detail: r.hasCamera
          ? `${r.camCount} camera(s) active and feeding your canvas.`
          : "Add your webcam, HDMI capture card, or wireless phone camera.",
        btnLabel: r.hasCamera ? "Rescan" : "+ Add Camera",
        action: r.hasCamera ? "rescan" : "add-camera"
      },
      {
        ok: r.hasMic,
        title: "Microphone / Soundboard Audio Live",
        detail: r.hasMic
          ? `${r.micCount} audio input(s) active. Master -1.0 dBTP limiter armed.`
          : "Select your mic or sanctuary soundboard in Settings → Audio.",
        btnLabel: "Audio Settings",
        action: "settings-audio"
      },
      {
        ok: r.hasAudioDsp,
        title: "Pro Vocal DSP Configured (Target: -14 LUFS)",
        detail: r.hasAudioDsp
          ? "Broadcast audio filters are active. Aim for green -14 LUFS in the Mixer header."
          : "Apply a 1-click preset (HPF rumble cut, De-Esser, Compressor + Makeup) so you sound rich on phones & TVs.",
        btnLabel: r.hasAudioDsp ? "Open Audio FX" : "Apply Pastor / Sermon",
        action: r.hasAudioDsp ? "open-dsp" : "preset-sermon"
      },
      {
        ok: r.hasStreamKey,
        title: "RTMP Stream Key Armed (YouTube / Facebook / Twitch)",
        detail: r.hasStreamKey
          ? `${r.armedNames.join(", ")} armed. Run a pre-flight connection test before going live.`
          : "Paste your YouTube Live, Facebook Live, or Twitch Stream Key in Settings → Stream.",
        btnLabel: r.hasStreamKey ? "Test Connections" : "Add Stream Key",
        action: r.hasStreamKey ? "test-conn" : "settings-channels"
      },
      {
        ok: Boolean(cfg.recordLocal) && cfg.autoReconnect !== false,
        title: "Broadcast Safety (Local Backup + Auto-Reconnect)",
        detail: Boolean(cfg.recordLocal) && cfg.autoReconnect !== false
          ? "Simultaneous local .mp4 recording and automatic Wi-Fi reconnect are both ON."
          : "Enable Local Recording backup and Auto-Reconnect so a Wi-Fi blip never ruins your service.",
        btnLabel: "Output Settings",
        action: "settings-output"
      }
    ];

    const readyCount = checks.filter((c) => c.ok).length;
    const allReady = readyCount === checks.length;

    return `
      <div class="help-hero">
        <div class="help-hero-left">
          <div class="help-hero-title">Broadcast Readiness Checklist</div>
          <div class="help-hero-sub">Follow these 5 steps before every live service for rock-solid video, crisp -14 LUFS audio, and zero surprises.</div>
        </div>
        <span class="help-score ${allReady ? "ok" : ""}">${readyCount} / ${checks.length} Ready</span>
      </div>

      <div class="help-oneclick-bar">
        <div>
          <div class="help-oc-title">1-Click Pro Church Defaults</div>
          <div class="field-hint">Sets <strong>Church 720p30</strong> (3,000 kb/s · 160k AAC · 2s GOP), <strong>Pastor / Sermon</strong> voice DSP, <strong>Local Recording</strong> &amp; <strong>Auto-Reconnect</strong>.</div>
        </div>
        <button class="hw-btn sm primary" type="button" data-help-act="apply-pro-defaults">Apply Pro Setup</button>
      </div>

      <div class="help-checklist">
        ${checks.map((c, idx) => `
          <div class="help-check-row ${c.ok ? "is-ok" : ""}">
            <span class="help-check-icon">${c.ok ? "✓" : idx + 1}</span>
            <div class="help-check-body">
              <div class="help-check-title">${esc(c.title)}</div>
              <div class="help-check-sub">${esc(c.detail)}</div>
            </div>
            <button class="hw-btn xs ${c.ok ? "" : "primary"}" type="button" data-help-act="${esc(c.action)}">${esc(c.btnLabel)}</button>
          </div>
        `).join("")}
      </div>
    `;
  }

  function renderAudioGuide() {
    const lufs = mixer.getLoudness();
    const lufsStr = lufs.shortTermLufs !== null ? `${lufs.shortTermLufs.toFixed(1)} LUFS` : "Speak into mic to measure";
    const zoneLabel = lufs.zone === "optimal" ? "Optimal (-14 LUFS target)"
      : lufs.zone === "hot" ? "Too Loud — lower gain slightly"
      : lufs.zone === "quiet" ? "Too Quiet — boost gain or apply a preset"
      : "Standby";

    const presetCards = [
      { key: "sermon", title: "Pastor / Sermon Speech", desc: "Cuts room rumble (95 Hz HPF), tames harsh 'S' sounds, smooths quiet prayers & loud preaching with 3.5:1 compression + makeup gain." },
      { key: "worship", title: "Live Worship Band", desc: "Noise Gate OFF so soft keyboards and ambient pads never chop off. Gentle 2.5:1 glue compression keeps vocals & band balanced." },
      { key: "soundboard", title: "Sanctuary Soundboard (Line-In)", desc: "For mixes coming from a Behringer X32 / Allen & Heath / Yamaha mixer. Light broadcast leveling + rumble cut without over-processing." },
      { key: "noisyRoom", title: "Noisy Room / Laptop Mic", desc: "Strong 115 Hz low-cut + noise gate with 280 ms hold time to kill AC/fan hum while keeping natural speech endings intact." }
    ];

    return `
      <div class="help-section">
        <div class="help-card-head">
          <div>
            <div class="help-h4">1. Hit the Broadcast Loudness Target (-14 LUFS)</div>
            <div class="field-hint">YouTube, Facebook, and Twitch normalize streams to <strong>-14 LUFS</strong>. Too quiet makes phone viewers max out volume; too loud causes muffled distortion.</div>
          </div>
          <span class="lufs-pill" data-zone="${esc(lufs.zone)}">${esc(lufsStr)}</span>
        </div>
        <div class="help-pill-legend">
          <span><i class="dot blue"></i><strong>Blue (&lt; -18 LUFS):</strong> Too quiet — raise Preamp Gain or apply a preset</span>
          <span><i class="dot green"></i><strong>Green (-17 to -11 LUFS):</strong> Broadcast sweet spot (${esc(zoneLabel)})</span>
          <span><i class="dot red"></i><strong>Red (&gt; -11 LUFS):</strong> Too hot — pull back fader or Preamp Gain</span>
        </div>
      </div>

      <div class="help-section">
        <div class="help-h4">2. Pick a 1-Click Broadcast Preset for Your Mic</div>
        <div class="help-card-grid">
          ${presetCards.map((p) => `
            <div class="help-mini-card">
              <div class="help-mini-top">
                <span class="help-mini-title">${esc(p.title)}</span>
                <button class="hw-btn xs primary" type="button" data-help-act="preset-${esc(p.key)}">Apply</button>
              </div>
              <div class="help-mini-desc">${esc(p.desc)}</div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="help-section">
        <div class="help-h4">3. Inside Your Studio Vocal Chain (Audio FX)</div>
        <div class="help-steps-list">
          <div><strong>High-Pass Filter (80–110 Hz):</strong> Always ON for voices. Removes invisible AC/fan rumble and mic bumps that muddy the mix.</div>
          <div><strong>Dynamic De-Esser (6.5 kHz):</strong> Softens piercing "S / T / Sh" spikes so mobile phone listeners don't get ear fatigue.</div>
          <div><strong>Noise Gate + Hold Time (260 ms):</strong> Silences room hiss between sentences while holding open long enough so word endings never cut off. <em>Turn OFF for live music!</em></div>
          <div><strong>Compressor + Makeup Gain:</strong> Keeps whispering moments audible and loud peaks controlled. Add +2 to +4 dB Makeup to land cleanly on -14 LUFS.</div>
          <div><strong>Master Bus Glue + -1.0 dBTP Limiter:</strong> Always active on Master Out to prevent digital clipping during AAC streaming.</div>
        </div>
        <div class="form-inline" style="margin-top:8px">
          <button class="hw-btn sm" type="button" data-help-act="open-dsp">Open Audio FX &amp; Filters</button>
        </div>
      </div>
    `;
  }

  function renderPlatformsGuide() {
    return `
      <div class="help-section">
        <div class="help-h4">How to Get Your Stream Key</div>
        <div class="help-card-grid">
          <div class="help-mini-card">
            <div class="help-mini-title">YouTube Live</div>
            <div class="help-mini-desc">Open <strong>studio.youtube.com</strong> → Click <strong>Create (+) → Go Live</strong> → Choose <strong>Streaming Software</strong> → Copy the <strong>Stream Key</strong> and paste into B5 Stream (URL is pre-filled: <code>rtmp://a.rtmp.youtube.com/live2</code>).</div>
          </div>
          <div class="help-mini-card">
            <div class="help-mini-title">Facebook Live</div>
            <div class="help-mini-desc">Open <strong>facebook.com/live/producer</strong> → Select <strong>Streaming Software</strong> → Copy the <strong>Stream Key</strong> (enable "Persistent Stream Key" so you don't re-paste every Sunday). URL is pre-filled with secure <code>rtmps://</code>.</div>
          </div>
          <div class="help-mini-card">
            <div class="help-mini-title">Twitch / Kick / Custom RTMP</div>
            <div class="help-mini-desc">Click <strong>+ Twitch</strong>, <strong>+ Kick</strong>, or <strong>+ Custom RTMP</strong> in Settings → Stream. You can enable multiple channels at once to multistream simultaneously!</div>
          </div>
          <div class="help-mini-card">
            <div class="help-mini-title">Always Test Before Going Live</div>
            <div class="help-mini-desc">Click <strong>Test Connections</strong> in Settings → Stream to verify DNS, firewall, and TLS latency before service starts — without notifying subscribers.</div>
          </div>
        </div>
        <div class="form-inline" style="margin-top:8px">
          <button class="hw-btn sm primary" type="button" data-help-act="settings-channels">Open Stream Keys</button>
          <button class="hw-btn sm" type="button" data-help-act="test-conn">Run Connection Test</button>
          <button class="hw-btn sm" type="button" data-help-act="settings-output">Output Profiles</button>
        </div>
      </div>

      <div class="help-section">
        <div class="help-h4">Recommended Quality &amp; Upload Speed Guide</div>
        <table class="help-table">
          <thead>
            <tr><th>Profile</th><th>Upload Needed</th><th>Video</th><th>Audio</th><th>Best For</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Low Net 480p30</strong></td><td>≥ 3 Mbps</td><td>1,500 kb/s</td><td>96k AAC</td><td>Mobile hotspot / weak church Wi-Fi</td></tr>
            <tr><td><strong>Church 720p30 ★</strong></td><td>≥ 6 Mbps</td><td>3,000 kb/s</td><td>160k AAC</td><td>Most churches &amp; older Intel laptops (zero lag)</td></tr>
            <tr><td><strong>YouTube / FB 1080p30</strong></td><td>≥ 9 Mbps</td><td>4,500 kb/s</td><td>192k AAC</td><td>Fast fiber + Apple Silicon / modern PC</td></tr>
            <tr><td><strong>High Motion 1080p60</strong></td><td>≥ 12 Mbps</td><td>6,000 kb/s</td><td>192k AAC</td><td>Fast sports, gaming, or high-energy concerts</td></tr>
          </tbody>
        </table>
        <div class="field-hint" style="margin-top:6px">B5 Stream automatically encodes in <strong>H.264 High Profile · BT.709 color · 2-second Keyframes · AAC-LC</strong> as required by YouTube, Facebook, and Twitch.</div>
      </div>

      <div class="help-section">
        <div class="help-h4">Reading the Stream Health Signal While Live</div>
        <div class="help-steps-list">
          <div><strong>3 Green Bars (Excellent):</strong> Bitrate steady, 0% dropped frames, Encoder Speed ≥ 1.00×. Click the signal bars anytime to view the live bitrate graph and per-channel status.</div>
          <div><strong>2 Yellow Bars (Unstable):</strong> Network congestion or CPU dipping below 0.92×. Close other apps or lower bitrate next stream.</div>
          <div><strong>Red / Auto-Reconnect:</strong> If Wi-Fi drops, B5 Stream automatically retries up to 5 times while keeping your local backup recording safe.</div>
        </div>
      </div>
    `;
  }

  function renderWorkflowGuide() {
    return `
      <div class="help-section">
        <div class="help-h4">Pro Live Production Tools Built Into B5 Stream</div>
        <div class="help-card-grid">
          <div class="help-mini-card">
            <div class="help-mini-title">Studio Mode (Preview → Program)</div>
            <div class="help-mini-desc">Enable <strong>Studio Mode (S)</strong> to arrange cameras, slides, and text privately on the <strong>Preview</strong> monitor, then press <strong>Space</strong> to smoothly Dissolve or Cut live to <strong>Program</strong>.</div>
          </div>
          <div class="help-mini-card">
            <div class="help-mini-title">Wireless Phone Camera (QR)</div>
            <div class="help-mini-desc">Add a <strong>Wireless Mobile Cam</strong> source to get a roaming altar or congregation camera using any iPhone/Android on your church Wi-Fi — no app install needed.</div>
          </div>
          <div class="help-mini-card">
            <div class="help-mini-title">Mobile Volunteer Remote</div>
            <div class="help-mini-desc">Let a second volunteer switch scenes and project Bible verses from a phone or iPad by opening the <strong>Volunteer Remote</strong> URL in Settings → Advanced.</div>
          </div>
          <div class="help-mini-card">
            <div class="help-mini-title">Instant 30s Highlight Replay</div>
            <div class="help-mini-desc">Click <strong>Replay 30s</strong> before service starts. Whenever an unforgettable moment happens, click <strong>Save Clip</strong> to export the last 30 seconds instantly for Reels/TikTok.</div>
          </div>
          <div class="help-mini-card">
            <div class="help-mini-title">Fade-to-Black (F) &amp; Safe Guides (G)</div>
            <div class="help-mini-desc">Press <strong>F</strong> to gracefully fade the whole broadcast to black between segments. Press <strong>G</strong> to show 90% Action / 80% Title Safe guides so text never clips on TVs.</div>
          </div>
          <div class="help-mini-card">
            <div class="help-mini-title">2nd-Monitor Clean Projector</div>
            <div class="help-mini-desc">Open the clean fullscreen <strong>Projector</strong> window on your sanctuary HDMI display or lobby TV without any studio buttons visible.</div>
          </div>
        </div>
        <div class="form-inline" style="margin-top:8px; flex-wrap:wrap">
          <button class="hw-btn sm" type="button" data-help-act="toggle-studio">Toggle Studio Mode</button>
          <button class="hw-btn sm" type="button" data-help-act="open-projector">Open 2nd-Monitor Projector</button>
          <button class="hw-btn sm" type="button" data-help-act="open-shortcuts">Keyboard Shortcuts</button>
        </div>
      </div>
    `;
  }

  function renderTroubleshooting() {
    return `
      <div class="help-section">
        <div class="help-h4">Quick Fixes for Common Streaming Issues</div>
        <div class="help-faq">
          <div class="help-faq-item">
            <div class="help-faq-q">Camera preview lags when I move my head</div>
            <div class="help-faq-a">Keep output at <strong>720p · 30fps</strong> on older Intel laptops, close heavy browser tabs, and keep Video Encoder on <strong>Auto (Apple VideoToolbox)</strong>.</div>
            <button class="hw-btn xs" type="button" data-help-act="profile-church720">Apply 720p30 Safe Profile</button>
          </div>
          <div class="help-faq-item">
            <div class="help-faq-q">My voice cuts off at the ends of words</div>
            <div class="help-faq-a">Your Noise Gate threshold may be too high for a soft voice. Open <strong>Audio FX</strong>, lower Gate Threshold to <strong>-48 dB</strong>, raise <strong>Hold Time to 320 ms</strong>, or turn Noise Gate <strong>OFF</strong> for live music.</div>
            <button class="hw-btn xs" type="button" data-help-act="open-dsp">Adjust Audio FX</button>
          </div>
          <div class="help-faq-item">
            <div class="help-faq-q">I hear an echo / feedback squeal</div>
            <div class="help-faq-a">Never enable the headphone <strong>Monitor</strong> button while playing sound through room speakers. Always plug in headphones before monitoring, or switch Monitor to <strong>Off (Stream Only)</strong>.</div>
          </div>
          <div class="help-faq-item">
            <div class="help-faq-q">Audio is slightly ahead of my lips (out of sync)</div>
            <div class="help-faq-a">HDMI capture cards often add 60–120 ms of video delay. Open <strong>Audio FX → Mic</strong> and drag <strong>Lip-Sync Offset</strong> to <code>80 ms</code> (test with a clap!).</div>
          </div>
          <div class="help-faq-item">
            <div class="help-faq-q">Stream Health drops to Yellow or Red while live</div>
            <div class="help-faq-a">Plug in an Ethernet cable instead of Wi-Fi if possible, and ensure your internet upload speed is at least <strong>2× your Video Bitrate</strong>. Switch to <strong>Low Net 480p30</strong> on weak networks.</div>
          </div>
          <div class="help-faq-item">
            <div class="help-faq-q">Camera or Microphone not showing up on macOS</div>
            <div class="help-faq-a">Open <strong>System Settings → Privacy &amp; Security → Camera / Microphone / Screen Recording</strong>, make sure <strong>B5 Stream</strong> is checked, then click Rescan Hardware.</div>
            <button class="hw-btn xs" type="button" data-help-act="rescan">Rescan All Hardware</button>
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    if (!body) return;
    if (activeTab === "quickstart") body.innerHTML = renderQuickStart();
    else if (activeTab === "audio") body.innerHTML = renderAudioGuide();
    else if (activeTab === "platforms") body.innerHTML = renderPlatformsGuide();
    else if (activeTab === "workflow") body.innerHTML = renderWorkflowGuide();
    else body.innerHTML = renderTroubleshooting();

    body.querySelectorAll("[data-help-act]").forEach((btn) => {
      btn.onclick = async () => {
        const act = btn.dataset.helpAct;
        if (act === "add-camera") { close(); onOpenAddCamera(); }
        else if (act === "rescan") { await onRescanHardware(); render(); }
        else if (act === "open-dsp") { close(); onOpenDsp("mic"); }
        else if (act === "settings-channels") { close(); onOpenSettings("channels"); }
        else if (act === "settings-output") { close(); onOpenSettings("output"); }
        else if (act === "settings-audio") { close(); onOpenSettings("audio"); }
        else if (act === "test-conn") { close(); onOpenSettings("channels"); setTimeout(() => onRunConnectionTest(), 120); }
        else if (act === "toggle-studio") { onToggleStudioMode(); }
        else if (act === "open-projector") { close(); onOpenProjector(); }
        else if (act === "open-shortcuts") { close(); onOpenShortcuts(); }
        else if (act.startsWith("preset-")) {
          const key = act.slice("preset-".length);
          if (DSP_PRESETS[key]) {
            onApplyAudioPreset("mic", key);
            render();
          }
        } else if (act === "profile-church720") {
          await onApplyStreamProfile("church720");
          render();
        } else if (act === "apply-pro-defaults") {
          onApplyAudioPreset("mic", "sermon");
          await onApplyStreamProfile("church720", { enableSafety: true });
          onToast("Pro Church defaults applied (720p30 · Pastor/Sermon DSP · Backup Rec · Auto-Reconnect)", "success", 4200);
          render();
        }
      };
    });
  }

  if (tabBar) {
    tabBar.querySelectorAll(".d-tab").forEach((btn) => {
      btn.onclick = () => switchTab(btn.dataset.htab);
    });
  }

  const close = () => {
    if (backdrop) backdrop.hidden = true;
  };
  if ($("closeHelpModalBtn")) $("closeHelpModalBtn").onclick = close;
  if ($("helpDoneBtn")) $("helpDoneBtn").onclick = close;
  if (backdrop) backdrop.onclick = (e) => { if (e.target === backdrop) close(); };

  return {
    open(tab = "quickstart") {
      if (!backdrop) return;
      backdrop.hidden = false;
      switchTab(tab);
    },
    close,
    isOpen: () => Boolean(backdrop && !backdrop.hidden)
  };
}
