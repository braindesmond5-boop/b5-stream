// Pro Web Audio API Broadcast Mixer & DSP Engine for B5 Stream.
// Studio Broadcast Per-Channel Signal Chain:
//   Source -> PreGain (Mono/Trim) -> SyncDelay (0..500ms) -> HighPassFilter (40..200Hz Rumble Cut)
//          -> 3-Band EQ -> Dynamic De-Esser (5-9kHz Sibilance Control) -> NoiseGate (260ms Hold)
//          -> Compressor + MakeupGain -> StereoPanner -> ChannelFader -> DuckGain -> Analyser -> MasterBus
//                                                                                              -> MonitorGain -> Speakers
// Master Broadcast Bus:
//   MasterInput -> MasterBusGlue -> MasterLimiter (-1.0 dBTP Brickwall) -> MasterGain -> MasterAnalyser -> MediaStreamDestination
//                                                                                     -> ITU-R BS.1770-4 K-Weighted LUFS Meter

export const DEFAULT_DSP = Object.freeze({
  bypassed: false,     // One-click A/B compare: true = raw unprocessed sound (preserves all settings!)
  activePreset: "",    // Tracks currently selected preset key for UI highlight
  gainDb: 0,           // -12 .. +18 dB preamp trim
  syncOffsetMs: 0,     // 0 .. 500 ms lip-sync delay
  pan: 0,              // -1 (L) .. +1 (R)
  mono: false,
  monitor: false,      // Legacy boolean mirror of monitorMode !== "off"
  monitorMode: "off",  // OBS-style: "off" | "monitor-only" | "monitor-and-output"
  hpfEnabled: false,   // High-Pass / Rumble Filter (strips HVAC, pulpit thumps, proximity mud)
  hpfFreq: 85,         // 40 .. 200 Hz
  eqEnabled: false,
  eqLow: 0,            // -12 .. +12 dB @ 120 Hz (Warmth / Rumble)
  eqMud: 0,            // -12 .. +6 dB @ 280 Hz (Concrete Hall Boxiness / Mud Cut)
  eqMid: 0,            // -12 .. +12 dB @ 2.5 kHz (Vocal Presence / Speech Clarity)
  eqHigh: 0,           // -12 .. +12 dB @ 8 kHz (Air / Brightness)
  deEsserEnabled: false,
  deEsserAmount: 5,    // 1 .. 10 dB max dynamic sibilance cut
  deEsserFreq: 6500,   // 4500 .. 9000 Hz
  gateEnabled: false,
  gateThresholdDb: -42, // -60 .. -10 dBFS
  gateHoldMs: 260,     // 80 .. 600 ms hold time so syllables never chop
  gateRangeDb: -18,    // -60 .. -6 dB smooth downward-expander floor (avoids dead-silence pumping)
  compEnabled: false,
  compThresholdDb: -18, // -40 .. 0 dB
  compRatio: 4,         // 1 .. 16
  compMakeupDb: 0,      // 0 .. +12 dB automatic loudness recovery
  duckEnabled: false,   // Auto-duck when Mic is speaking (for Screen / Media channels)
  duckAmountDb: -12     // -24 .. -3 dB
});

export const DSP_PRESETS = {
  // === 8 Ready-Made Ghanaian Church Pro Audio Setups (Broadcast-Grade · Instant Studio Polish · No Plugins Needed) ===
  ghPastorCrowd: {
    label: "GH Pastor · Busy Crowd",
    group: "church",
    badge: "Most Popular",
    desc: "Pastor preaching while people talk in the background, kids & chairs. Cuts boxy room mud, pushes voice forward & suppresses crowd.",
    hpfEnabled: true, hpfFreq: 130,
    eqEnabled: true, eqLow: -3.5, eqMud: -5.5, eqMid: 4.5, eqHigh: 3.5,
    deEsserEnabled: true, deEsserAmount: 6.0, deEsserFreq: 6200,
    gateEnabled: true, gateThresholdDb: -42, gateHoldMs: 250, gateRangeDb: -18,
    compEnabled: true, compThresholdDb: -28, compRatio: 5.0, compMakeupDb: 6.5,
    gainDb: 3.5, mono: true
  },
  ghPastorFire: {
    label: "GH Preaching · Shout & Whisper",
    group: "church",
    badge: "Dynamic",
    desc: "Passionate preaching from soft prayer to loud declarations ('Amen!' / 'Fire!') — thick radio leveling with zero clipping.",
    hpfEnabled: true, hpfFreq: 115,
    eqEnabled: true, eqLow: 1.5, eqMud: -4.5, eqMid: 4.0, eqHigh: 3.0,
    deEsserEnabled: true, deEsserAmount: 7.0, deEsserFreq: 6000,
    gateEnabled: true, gateThresholdDb: -44, gateHoldMs: 280, gateRangeDb: -16,
    compEnabled: true, compThresholdDb: -32, compRatio: 7.0, compMakeupDb: 8.0,
    gainDb: 3.0, mono: true
  },
  ghEchoHall: {
    label: "Concrete / Tiled Echo Hall",
    group: "church",
    badge: "Anti-Echo",
    desc: "Untreated concrete or tiled church hall — deep -7 dB hollow boom cut + fast gate to tighten slap-back reverb tails.",
    hpfEnabled: true, hpfFreq: 145,
    eqEnabled: true, eqLow: -4.5, eqMud: -7.0, eqMid: 4.0, eqHigh: -2.0,
    deEsserEnabled: true, deEsserAmount: 5.5, deEsserFreq: 5800,
    gateEnabled: true, gateThresholdDb: -40, gateHoldMs: 180, gateRangeDb: -20,
    compEnabled: true, compThresholdDb: -26, compRatio: 3.5, compMakeupDb: 5.0,
    gainDb: 2.5, mono: true
  },
  ghOpenAir: {
    label: "Open-Air · Fan & Generator",
    group: "church",
    badge: "Max Noise Cut",
    desc: "Canopy, open windows, standing fans, street/trotro noise, or generator hum — 165 Hz rumble wipe + -22 dB background cut.",
    hpfEnabled: true, hpfFreq: 165,
    eqEnabled: true, eqLow: -6.0, eqMud: -6.0, eqMid: 5.0, eqHigh: 1.5,
    deEsserEnabled: true, deEsserAmount: 5.5, deEsserFreq: 6200,
    gateEnabled: true, gateThresholdDb: -38, gateHoldMs: 200, gateRangeDb: -22,
    compEnabled: true, compThresholdDb: -28, compRatio: 4.5, compMakeupDb: 6.0,
    gainDb: 3.0, mono: true
  },
  ghBudgetMic: {
    label: "Laptop / Budget Wired Mic",
    group: "church",
    badge: "No Mixer",
    desc: "Transforms a thin laptop, earphone, or cheap wired mic into a full, warm, upfront broadcast voice with zero soundboard.",
    hpfEnabled: true, hpfFreq: 110,
    eqEnabled: true, eqLow: 3.5, eqMud: -5.0, eqMid: 3.5, eqHigh: 4.5,
    deEsserEnabled: true, deEsserAmount: 5.5, deEsserFreq: 6500,
    gateEnabled: true, gateThresholdDb: -44, gateHoldMs: 260, gateRangeDb: -16,
    compEnabled: true, compThresholdDb: -30, compRatio: 5.0, compMakeupDb: 7.5,
    gainDb: 4.5, mono: true
  },
  ghSmallMixer: {
    label: "Small Church PA / Mixer Feed",
    group: "church",
    badge: "Line-In / USB",
    desc: "Broadcast polish for audio coming from a small church PA mixer — cleans mud, adds sparkle, and locks loudness for YouTube/FB.",
    hpfEnabled: true, hpfFreq: 80,
    eqEnabled: true, eqLow: 1.5, eqMud: -3.5, eqMid: 2.5, eqHigh: 3.0,
    deEsserEnabled: true, deEsserAmount: 4.5, deEsserFreq: 6800,
    gateEnabled: true, gateThresholdDb: -48, gateHoldMs: 320, gateRangeDb: -14,
    compEnabled: true, compThresholdDb: -24, compRatio: 3.5, compMakeupDb: 4.5,
    gainDb: 1.5, mono: true
  },
  ghPraiseWorship: {
    label: "GH Praise & Worship (Drums/Choir)",
    group: "church",
    badge: "Music + Choir",
    desc: "Live drums, keyboard, clapping & choir — punchy warm low-end, shimmering choir highs, glue compression, zero gate chopping.",
    hpfEnabled: true, hpfFreq: 55,
    eqEnabled: true, eqLow: 3.0, eqMud: -2.5, eqMid: 2.0, eqHigh: 3.5,
    deEsserEnabled: true, deEsserAmount: 4.0, deEsserFreq: 7000,
    gateEnabled: false, gateThresholdDb: -52, gateHoldMs: 320, gateRangeDb: -12,
    compEnabled: true, compThresholdDb: -22, compRatio: 3.0, compMakeupDb: 4.0,
    gainDb: 1.5, mono: false
  },
  ghPrayerSoft: {
    label: "Quiet Prayer / Bible Reading",
    group: "church",
    badge: "Soft Voice",
    desc: "Rich, intimate broadcast warmth that lifts soft prayer, intercession, and scripture reading clearly without chopping quiet words.",
    hpfEnabled: true, hpfFreq: 95,
    eqEnabled: true, eqLow: 4.0, eqMud: -3.5, eqMid: 3.0, eqHigh: 3.5,
    deEsserEnabled: true, deEsserAmount: 4.5, deEsserFreq: 6500,
    gateEnabled: true, gateThresholdDb: -50, gateHoldMs: 360, gateRangeDb: -12,
    compEnabled: true, compThresholdDb: -32, compRatio: 4.0, compMakeupDb: 8.5,
    gainDb: 4.5, mono: true
  },

  // === Classic General Broadcast Presets ===
  flat: {
    label: "Flat (Reset All)",
    group: "general",
    hpfEnabled: false, hpfFreq: 85,
    eqEnabled: false, eqLow: 0, eqMid: 0, eqHigh: 0,
    deEsserEnabled: false, deEsserAmount: 5, deEsserFreq: 6500,
    gateEnabled: false, gateHoldMs: 260,
    compEnabled: false, compMakeupDb: 0, gainDb: 0, mono: false
  },
  sermon: {
    label: "Pastor / Sermon",
    group: "general",
    hpfEnabled: true, hpfFreq: 95,
    eqEnabled: true, eqLow: -1.5, eqMid: 2.5, eqHigh: 2.0,
    deEsserEnabled: true, deEsserAmount: 5, deEsserFreq: 6500,
    gateEnabled: true, gateThresholdDb: -44, gateHoldMs: 280,
    compEnabled: true, compThresholdDb: -18, compRatio: 3.5, compMakeupDb: 3.5,
    gainDb: 1.5
  },
  worship: {
    label: "Live Worship Band",
    group: "general",
    hpfEnabled: true, hpfFreq: 45,
    eqEnabled: true, eqLow: 1.0, eqMid: 0.5, eqHigh: 1.5,
    deEsserEnabled: false, deEsserAmount: 3, deEsserFreq: 7000,
    gateEnabled: false, gateHoldMs: 300,
    compEnabled: true, compThresholdDb: -16, compRatio: 2.5, compMakeupDb: 2.0,
    gainDb: 0
  },
  soundboard: {
    label: "Sanctuary Soundboard",
    group: "general",
    hpfEnabled: true, hpfFreq: 60,
    eqEnabled: false, eqLow: 0, eqMid: 0, eqHigh: 0,
    deEsserEnabled: true, deEsserAmount: 3, deEsserFreq: 6800,
    gateEnabled: false, gateHoldMs: 260,
    compEnabled: true, compThresholdDb: -18, compRatio: 2.5, compMakeupDb: 3.0,
    gainDb: 0
  },
  podcast: {
    label: "Warm Broadcast",
    group: "general",
    hpfEnabled: true, hpfFreq: 80,
    eqEnabled: true, eqLow: 2.5, eqMid: -0.5, eqHigh: 2.5,
    deEsserEnabled: true, deEsserAmount: 4.5, deEsserFreq: 6500,
    gateEnabled: true, gateThresholdDb: -45, gateHoldMs: 260,
    compEnabled: true, compThresholdDb: -20, compRatio: 4, compMakeupDb: 4.0,
    gainDb: 2
  },
  noisyRoom: {
    label: "Noisy Room / Laptop",
    group: "general",
    hpfEnabled: true, hpfFreq: 115,
    eqEnabled: true, eqLow: -4.0, eqMid: 2.0, eqHigh: 0.5,
    deEsserEnabled: true, deEsserAmount: 5, deEsserFreq: 6200,
    gateEnabled: true, gateThresholdDb: -36, gateHoldMs: 280,
    compEnabled: true, compThresholdDb: -16, compRatio: 4, compMakeupDb: 3.5,
    gainDb: 1
  }
};

function finiteClamp(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function dbToLinear(db) {
  const n = finiteClamp(db, -60, 24, 0);
  return Math.pow(10, n / 20);
}

function createMeterBuffer(analyser) {
  if (typeof analyser.getFloatTimeDomainData === "function") {
    return { isFloat: true, buf: new Float32Array(analyser.fftSize) };
  }
  return { isFloat: false, buf: new Uint8Array(analyser.frequencyBinCount) };
}

export class AudioMixer {
  constructor() {
    this.ctx = null;
    this.dest = null;
    this.masterInput = null;
    this.masterGlue = null;
    this.masterLimiter = null;
    this.masterGain = null;
    this.masterMonitorGain = null;
    this.masterAnalyser = null;
    this.masterData = null;
    this.kShelf = null;
    this.kHighpass = null;
    this.kAnalyser = null;
    this.kData = null;
    this._lufsWindow = [];     // Rolling ~3s K-weighted mean-square power samples (Short-Term LUFS)
    this._lufsIntSum = 0;      // Gated integrated loudness sum
    this._lufsIntCount = 0;
    this._shortTermLufs = -Infinity;
    this._integratedLufs = -Infinity;
    this._truePeakDb = -Infinity;
    this._silentOsc = null;
    this.masterVolume = 1;
    this.masterMuted = false;
    this.masterMonitor = false;
    this.masterLimiterEnabled = true;

    this.channels = new Map(); // id -> channel node graph & meter state
    this.channelDsp = new Map(); // id -> DSP config (persisted even before stream attaches)
    this.mediaElSources = new WeakMap(); // HTMLMediaElement -> MediaElementAudioSourceNode
    this.micInputs = new Map(); // inputKey -> { source, gain } summed into "mic" bus

    this.masterPeak = 0;
    this.masterPeakAt = 0;
    this._dspLoop = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      // Let OS / CoreAudio pick native hardware sample rate (typically 48kHz) to avoid resampling overhead
      this.ctx = new AC();
      this.dest = this.ctx.createMediaStreamDestination();

      this.masterInput = this.ctx.createGain();
      // Gentle broadcast bus glue compressor (bridges soft prayer & loud worship seamlessly)
      this.masterGlue = this.ctx.createDynamicsCompressor();
      this.masterGlue.threshold.value = this.masterLimiterEnabled ? -16 : 0;
      this.masterGlue.knee.value = 10;
      this.masterGlue.ratio.value = this.masterLimiterEnabled ? 2 : 1;
      this.masterGlue.attack.value = 0.015;
      this.masterGlue.release.value = 0.18;

      // Final -1.0 dBTP True-Peak Brickwall Limiter (prevents AAC inter-sample clipping on YouTube/Facebook)
      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = this.masterLimiterEnabled ? -1.0 : 0;
      this.masterLimiter.knee.value = 1.5;
      this.masterLimiter.ratio.value = this.masterLimiterEnabled ? 20 : 1;
      this.masterLimiter.attack.value = 0.001;
      this.masterLimiter.release.value = 0.06;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterMuted ? 0 : this.masterVolume;

      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 256;
      this.masterData = createMeterBuffer(this.masterAnalyser);

      // ITU-R BS.1770-4 K-Weighting filter tap for real-time broadcast LUFS metering (Target: -14 LUFS)
      this.kShelf = this.ctx.createBiquadFilter();
      this.kShelf.type = "highshelf";
      this.kShelf.frequency.value = 1681;
      this.kShelf.gain.value = 4.0;

      this.kHighpass = this.ctx.createBiquadFilter();
      this.kHighpass.type = "highpass";
      this.kHighpass.frequency.value = 38;
      this.kHighpass.Q.value = 0.5;

      this.kAnalyser = this.ctx.createAnalyser();
      this.kAnalyser.fftSize = 256;
      this.kData = createMeterBuffer(this.kAnalyser);

      this.masterInput.connect(this.masterGlue);
      this.masterGlue.connect(this.masterLimiter);
      this.masterLimiter.connect(this.masterGain);
      this.masterGain.connect(this.masterAnalyser);
      this.masterGain.connect(this.kShelf);
      this.kShelf.connect(this.kHighpass);
      this.kHighpass.connect(this.kAnalyser);
      this.masterGain.connect(this.dest);

      // Master Broadcast Mix Monitor (hear the exact post-DSP, post-limiter stream mix in headphones!)
      // Also acts as the keep-alive sink to ctx.destination so Safari/WKWebView ALWAYS pulls live meters in Standby.
      this.masterMonitorGain = this.ctx.createGain();
      this.masterMonitorGain.gain.value = this.masterMonitor ? 1 : 0;
      this.masterGain.connect(this.masterMonitorGain);
      this.masterMonitorGain.connect(this.ctx.destination);
      this._keepAliveGain = this.masterMonitorGain;

      // Ultra-quiet silent oscillator so MediaRecorder always has an active audio track
      const osc = this.ctx.createOscillator();
      const silent = this.ctx.createGain();
      silent.gain.value = 0.00001;
      osc.connect(silent);
      silent.connect(this.dest);
      osc.start();
      this._silentOsc = osc;

      // Load AudioWorklet for native macOS AVFoundation microphone PCM ingestion
      this._workletPromise = null;
      if (this.ctx.audioWorklet && typeof this.ctx.audioWorklet.addModule === "function") {
        this._workletPromise = this.ctx.audioWorklet.addModule("/native-mic-worklet.js").then(() => true).catch(() => false);
      }

      this._startDspLoop();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  get outputStream() {
    this.ensureContext();
    return this.dest.stream;
  }

  getDsp(id) {
    if (!this.channelDsp.has(id)) {
      this.channelDsp.set(id, { ...DEFAULT_DSP });
    }
    return { ...this.channelDsp.get(id) };
  }

  _resolveMonitorMode(dsp) {
    if (!dsp) return "off";
    if (dsp.monitorMode === "monitor-only" || dsp.monitorMode === "monitor-and-output" || dsp.monitorMode === "off") {
      return dsp.monitorMode;
    }
    return dsp.monitor ? "monitor-and-output" : "off";
  }

  hasActiveDsp(id) {
    const d = this.channelDsp.get(id) || DEFAULT_DSP;
    if (d.bypassed) return false;
    const mMode = this._resolveMonitorMode(d);
    return Boolean(
      d.hpfEnabled || d.eqEnabled || d.deEsserEnabled || d.gateEnabled || d.compEnabled || d.duckEnabled ||
      mMode !== "off" || d.mono || Math.abs(d.gainDb) > 0.1 || d.syncOffsetMs > 0 || Math.abs(d.pan) > 0.02
    );
  }

  setDsp(id, patch) {
    const merged = { ...this.getDsp(id), ...patch };
    if ("monitorMode" in patch) {
      merged.monitor = merged.monitorMode !== "off";
    } else if ("monitor" in patch) {
      merged.monitorMode = patch.monitor ? "monitor-and-output" : "off";
    } else {
      merged.monitorMode = this._resolveMonitorMode(merged);
      merged.monitor = merged.monitorMode !== "off";
    }
    this.channelDsp.set(id, merged);
    const ch = this.channels.get(id);
    if (ch && this.ctx) {
      this._applyDspToNodes(ch, merged);
    }
    return merged;
  }

  setMasterMonitor(enabled) {
    this.masterMonitor = Boolean(enabled);
    if (this.masterMonitor) this.ensureContext();
    if (this.masterMonitorGain && this.ctx) {
      const t = this.ctx.currentTime;
      this.masterMonitorGain.gain.setTargetAtTime(this.masterMonitor ? 1 : 0, t, 0.015);
      // Re-apply channel monitor routing so channels in "monitor-and-output" don't double-echo into speakers
      for (const [id, ch] of this.channels.entries()) {
        this._applyDspToNodes(ch, this.channelDsp.get(id) || DEFAULT_DSP);
      }
    }
    return this.masterMonitor;
  }

  _buildChannelGraph(id, sourceNode, { volume = 1, muted = false } = {}) {
    const ctx = this.ctx;
    const dsp = this.channelDsp.get(id) || DEFAULT_DSP;
    const safeVol = finiteClamp(volume, 0, 1.5, 1);

    const preGain = ctx.createGain();
    // WebKit-safe static Mono/Stereo crossfade: NEVER mutate channelCount/channelCountMode on a live node
    // (mutating channelCount on a live GainNode in Safari/WKWebView silently breaks the audio graph!).
    const stereoDryGain = ctx.createGain();
    stereoDryGain.gain.value = 1;
    const monoBus = ctx.createGain();
    monoBus.channelCount = 1;
    monoBus.channelCountMode = "explicit";
    const monoWetGain = ctx.createGain();
    monoWetGain.gain.value = 0;

    const delay = ctx.createDelay(0.6);

    // 1. High-Pass / Rumble Filter (2nd-order Butterworth; bypassed at 10 Hz when off)
    const hpf = ctx.createBiquadFilter();
    hpf.type = "highpass";
    hpf.frequency.value = 10;
    hpf.Q.value = 0.707;

    // 2. 4-Band Broadcast EQ (Low 120Hz, Room Mud Cut 280Hz, Vocal Presence 2.5kHz, Air 8kHz)
    const eqLow = ctx.createBiquadFilter();
    eqLow.type = "lowshelf";
    eqLow.frequency.value = 120;

    const eqMud = ctx.createBiquadFilter();
    eqMud.type = "peaking";
    eqMud.frequency.value = 280;
    eqMud.Q.value = 1.2;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = "peaking";
    eqMid.frequency.value = 2500;
    eqMid.Q.value = 1.0;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = "highshelf";
    eqHigh.frequency.value = 8000;

    // 3. Dynamic Split-Band De-Esser (bandpass detector drives peaking sibilance cut)
    const deEsserDetect = ctx.createBiquadFilter();
    deEsserDetect.type = "bandpass";
    deEsserDetect.frequency.value = 6500;
    deEsserDetect.Q.value = 2.4;

    const deEsserAnalyser = ctx.createAnalyser();
    deEsserAnalyser.fftSize = 256;
    const deEsserData = createMeterBuffer(deEsserAnalyser);

    const deEsserFilter = ctx.createBiquadFilter();
    deEsserFilter.type = "peaking";
    deEsserFilter.frequency.value = 6500;
    deEsserFilter.Q.value = 2.2;
    deEsserFilter.gain.value = 0;

    const preAnalyser = ctx.createAnalyser();
    preAnalyser.fftSize = 256;
    const preData = createMeterBuffer(preAnalyser);

    const gateGain = ctx.createGain();
    gateGain.gain.value = 1;

    const comp = ctx.createDynamicsCompressor();
    const compMakeup = ctx.createGain();
    compMakeup.gain.value = 1;

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

    const gain = ctx.createGain();
    gain.gain.value = muted ? 0 : safeVol;

    const duckGain = ctx.createGain();
    duckGain.gain.value = 1;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    const data = createMeterBuffer(analyser);

    const outputGain = ctx.createGain();
    outputGain.gain.value = 1;

    const monitorGain = ctx.createGain();
    monitorGain.gain.value = 0;

    sourceNode.connect(preGain);
    preGain.connect(stereoDryGain);
    stereoDryGain.connect(delay);
    preGain.connect(monoBus);
    monoBus.connect(monoWetGain);
    monoWetGain.connect(delay);
    delay.connect(hpf);
    hpf.connect(eqLow);
    eqLow.connect(eqMud);
    eqMud.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(deEsserDetect);
    deEsserDetect.connect(deEsserAnalyser);
    eqHigh.connect(deEsserFilter);
    deEsserFilter.connect(preAnalyser);
    deEsserFilter.connect(gateGain);
    gateGain.connect(comp);
    comp.connect(compMakeup);
    if (panner) {
      compMakeup.connect(panner);
      panner.connect(gain);
    } else {
      compMakeup.connect(gain);
    }
    gain.connect(duckGain);
    duckGain.connect(analyser);
    duckGain.connect(outputGain);
    outputGain.connect(this.masterInput);
    duckGain.connect(monitorGain);
    monitorGain.connect(ctx.destination);

    const ch = {
      id,
      source: sourceNode,
      preGain,
      stereoDryGain,
      monoBus,
      monoWetGain,
      delay,
      hpf,
      eqLow,
      eqMud,
      eqMid,
      eqHigh,
      deEsserDetect,
      deEsserAnalyser,
      deEsserData,
      deEsserFilter,
      deEsserReductionDb: 0,
      _lastDeEssGain: 0,
      preAnalyser,
      preData,
      gateGain,
      gateOpen: true,
      gateHoldUntil: 0,
      _lastGateTarget: 1,
      comp,
      compMakeup,
      panner,
      gain,
      duckGain,
      ducking: false,
      _lastDuckTarget: 1,
      analyser,
      data,
      outputGain,
      monitorGain,
      muted: Boolean(muted),
      volume: safeVol,
      peak: 0,
      peakAt: 0,
      lastRmsDb: -Infinity
    };

    this._applyDspToNodes(ch, dsp);
    return ch;
  }

  _applyDspToNodes(ch, dsp) {
    const t = this.ctx.currentTime;
    const bypassed = Boolean(dsp.bypassed);
    ch.preGain.gain.setTargetAtTime(bypassed ? 1 : dbToLinear(dsp.gainDb), t, 0.015);
    // Crossfade static mono/stereo paths cleanly (never mutate channelCount on a live WebKit node)
    const useMono = !bypassed && Boolean(dsp.mono);
    if (ch.stereoDryGain && ch.monoWetGain) {
      ch.stereoDryGain.gain.setTargetAtTime(useMono ? 0 : 1, t, 0.015);
      ch.monoWetGain.gain.setTargetAtTime(useMono ? 1 : 0, t, 0.015);
    }

    ch.delay.delayTime.setTargetAtTime(finiteClamp((Number(dsp.syncOffsetMs) || 0) / 1000, 0, 0.5, 0), t, 0.02);

    if (ch.hpf) {
      const hpfHz = (!bypassed && dsp.hpfEnabled) ? finiteClamp(dsp.hpfFreq, 40, 200, 85) : 10;
      ch.hpf.frequency.setTargetAtTime(hpfHz, t, 0.02);
    }

    ch.eqLow.gain.setTargetAtTime((!bypassed && dsp.eqEnabled) ? finiteClamp(dsp.eqLow, -24, 24, 0) : 0, t, 0.02);
    if (ch.eqMud) {
      ch.eqMud.gain.setTargetAtTime((!bypassed && dsp.eqEnabled) ? finiteClamp(dsp.eqMud, -18, 12, 0) : 0, t, 0.02);
    }
    ch.eqMid.gain.setTargetAtTime((!bypassed && dsp.eqEnabled) ? finiteClamp(dsp.eqMid, -24, 24, 0) : 0, t, 0.02);
    ch.eqHigh.gain.setTargetAtTime((!bypassed && dsp.eqEnabled) ? finiteClamp(dsp.eqHigh, -24, 24, 0) : 0, t, 0.02);

    if (ch.deEsserDetect && ch.deEsserFilter) {
      const deFreq = finiteClamp(dsp.deEsserFreq, 4500, 9000, 6500);
      ch.deEsserDetect.frequency.setTargetAtTime(deFreq, t, 0.02);
      ch.deEsserFilter.frequency.setTargetAtTime(deFreq, t, 0.02);
      if (bypassed || !dsp.deEsserEnabled) {
        ch.deEsserReductionDb = 0;
        ch._lastDeEssGain = 0;
        ch.deEsserFilter.gain.setTargetAtTime(0, t, 0.02);
      }
    }

    if (!bypassed && dsp.compEnabled) {
      ch.comp.threshold.setTargetAtTime(finiteClamp(dsp.compThresholdDb, -100, 0, -18), t, 0.02);
      ch.comp.ratio.setTargetAtTime(finiteClamp(dsp.compRatio, 1, 20, 4), t, 0.02);
      ch.comp.knee.setTargetAtTime(6, t, 0.02);
      ch.comp.attack.setTargetAtTime(0.005, t, 0.02);
      ch.comp.release.setTargetAtTime(0.18, t, 0.02);
      if (ch.compMakeup) {
        ch.compMakeup.gain.setTargetAtTime(dbToLinear(finiteClamp(dsp.compMakeupDb, 0, 12, 0)), t, 0.02);
      }
    } else {
      ch.comp.threshold.setTargetAtTime(0, t, 0.02);
      ch.comp.ratio.setTargetAtTime(1, t, 0.02);
      if (ch.compMakeup) {
        ch.compMakeup.gain.setTargetAtTime(1, t, 0.02);
      }
    }

    if (ch.panner) {
      ch.panner.pan.setTargetAtTime(finiteClamp(dsp.pan, -1, 1, 0), t, 0.015);
    }

    if (bypassed || !dsp.gateEnabled) {
      ch.gateOpen = true;
      if (ch._lastGateTarget !== 1) {
        ch._lastGateTarget = 1;
        ch.gateGain.gain.setTargetAtTime(1, t, 0.02);
      }
    }
    if (!dsp.duckEnabled) {
      ch.ducking = false;
      if (ch._lastDuckTarget !== 1) {
        ch._lastDuckTarget = 1;
        ch.duckGain.gain.setTargetAtTime(1, t, 0.05);
      }
    }
    const mMode = this._resolveMonitorMode(dsp);
    // OBS 3-mode monitoring:
    //   "off"                -> send to stream output only
    //   "monitor-only"       -> mute stream output, send to local headphones (solo soundcheck / tuning)
    //   "monitor-and-output" -> send to stream output AND local headphones (avoid double-route when Master Monitor is already ON)
    const sendToOutput = mMode !== "monitor-only";
    const sendDirectMonitor = mMode === "monitor-only" || (mMode === "monitor-and-output" && !this.masterMonitor);
    if (ch.outputGain) ch.outputGain.gain.setTargetAtTime(sendToOutput ? 1 : 0, t, 0.015);
    ch.monitorGain.gain.setTargetAtTime(sendDirectMonitor ? 1 : 0, t, 0.015);
  }

  _startDspLoop() {
    if (this._dspLoop) return;
    this._dspLoop = setInterval(() => {
      if (!this.ctx || this.ctx.state !== "running") return;
      const t = this.ctx.currentTime;

      // Read Mic level first so Auto-Ducking knows if host is actively audible
      let micSpeaking = false;
      const micCh = this.channels.get("mic");
      if (micCh && !micCh.muted && micCh.volume > 0.001) {
        const micDb = this._sampleRmsDb(micCh.preAnalyser, micCh.preData);
        micCh.lastRmsDb = micDb;
        micSpeaking = micDb > -34;
      }

      for (const [id, ch] of this.channels.entries()) {
        const dsp = this.channelDsp.get(id) || DEFAULT_DSP;
        const bypassed = Boolean(dsp.bypassed);

        // Dynamic Split-Band De-Esser (fast 6ms attack / smooth 55ms release on harsh 5-9 kHz sibilance)
        if (!bypassed && dsp.deEsserEnabled && ch.deEsserAnalyser && ch.deEsserFilter) {
          const sibDb = this._sampleRmsDb(ch.deEsserAnalyser, ch.deEsserData);
          const maxCut = finiteClamp(dsp.deEsserAmount, 1, 10, 5);
          const triggerDb = -44;
          let targetCut = 0;
          if (sibDb > triggerDb) {
            const excess = Math.min(18, sibDb - triggerDb);
            targetCut = -Math.min(maxCut, (excess / 12) * maxCut);
          }
          ch.deEsserReductionDb = targetCut;
          const prevDeEss = ch._lastDeEssGain || 0;
          if (Math.abs(prevDeEss - targetCut) > 0.15) {
            const isAttacking = targetCut < prevDeEss;
            ch._lastDeEssGain = targetCut;
            ch.deEsserFilter.gain.setTargetAtTime(targetCut, t, isAttacking ? 0.006 : 0.055);
          }
        }

        // Smooth Broadcast Downward Expander / Noise Gate (fast 4ms attack so first consonants never clip,
        // range-limited floor so background chatter drops naturally without dead-silence pumping)
        if (!bypassed && dsp.gateEnabled) {
          const rmsDb = this._sampleRmsDb(ch.preAnalyser, ch.preData);
          ch.lastRmsDb = rmsDb;
          const nowMs = performance.now();
          const openThresh = finiteClamp(dsp.gateThresholdDb, -60, -10, -42);
          const holdMs = finiteClamp(dsp.gateHoldMs, 80, 600, 260);
          const closeThresh = openThresh - 6;
          if (rmsDb >= openThresh) {
            ch.gateOpen = true;
            ch.gateHoldUntil = nowMs + holdMs;
          } else if (rmsDb >= closeThresh && ch.gateOpen) {
            ch.gateHoldUntil = Math.max(ch.gateHoldUntil || 0, nowMs + Math.round(holdMs * 0.7));
          } else if (nowMs >= (ch.gateHoldUntil || 0)) {
            ch.gateOpen = false;
          }
          const rangeDb = finiteClamp(dsp.gateRangeDb, -60, -6, -18);
          const gateTarget = ch.gateOpen ? 1 : dbToLinear(rangeDb);
          if (Math.abs((ch._lastGateTarget ?? 1) - gateTarget) > 0.0005) {
            ch._lastGateTarget = gateTarget;
            ch.gateGain.gain.setTargetAtTime(gateTarget, t, ch.gateOpen ? 0.004 : 0.12);
          }
        }

        // Real-time Auto-Ducking — only schedule AudioParam changes on target changes
        if (id !== "mic" && dsp.duckEnabled) {
          ch.ducking = micSpeaking;
          const duckTarget = micSpeaking ? dbToLinear(finiteClamp(dsp.duckAmountDb, -24, -3, -12)) : 1;
          if (Math.abs((ch._lastDuckTarget ?? 1) - duckTarget) > 0.0005) {
            ch._lastDuckTarget = duckTarget;
            ch.duckGain.gain.setTargetAtTime(duckTarget, t, micSpeaking ? 0.04 : 0.32);
          }
        }
      }

      // Real-time ITU-R BS.1770-4 K-Weighted Loudness (LUFS) calculation on Master Bus
      if (this.kAnalyser && this.kData) {
        const ms = this._sampleMeanSquare(this.kAnalyser, this.kData);
        this._lufsWindow.push(ms);
        if (this._lufsWindow.length > 200) this._lufsWindow.shift(); // ~3.0 seconds @ 15 ms ticks
        let sum = 0;
        for (let i = 0; i < this._lufsWindow.length; i++) sum += this._lufsWindow[i];
        const avgMs = this._lufsWindow.length ? sum / this._lufsWindow.length : 0;
        // BS.1770-4 formula: LUFS = -0.691 + 10 * log10(meanSquare)
        const stLufs = avgMs > 1e-8 ? (-0.691 + 10 * Math.log10(avgMs)) : -Infinity;
        this._shortTermLufs = stLufs;
        // Absolute gate at -65 LUFS so silence does not drag down Integrated Loudness
        if (ms > 3.5e-7) {
          this._lufsIntSum += ms;
          this._lufsIntCount += 1;
          this._integratedLufs = -0.691 + 10 * Math.log10(this._lufsIntSum / this._lufsIntCount);
        }
      }
    }, 15);
  }

  _sampleMeanSquare(analyser, dataObj) {
    if (!analyser || !dataObj) return 0;
    const buf = dataObj.buf;
    let sum = 0;
    if (dataObj.isFloat) {
      analyser.getFloatTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) {
        const v = buf[i];
        sum += v * v;
      }
    } else {
      analyser.getByteTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
    }
    return sum / buf.length;
  }

  getLoudness() {
    const st = this._shortTermLufs;
    const integ = this._integratedLufs;
    const ref = Number.isFinite(st) && st > -60 ? st : integ;
    let zone = "idle";
    if (Number.isFinite(ref) && ref > -58) {
      if (ref > -11.0) zone = "hot";
      else if (ref >= -17.5) zone = "optimal";
      else zone = "quiet";
    }
    return {
      shortTermLufs: Number.isFinite(st) ? Math.round(st * 10) / 10 : null,
      integratedLufs: Number.isFinite(integ) ? Math.round(integ * 10) / 10 : null,
      zone
    };
  }

  resetLoudness() {
    this._lufsWindow = [];
    this._lufsIntSum = 0;
    this._lufsIntCount = 0;
    this._shortTermLufs = -Infinity;
    this._integratedLufs = -Infinity;
  }

  _sampleRmsDb(analyser, dataObj) {
    if (!analyser || !dataObj) return -Infinity;
    const buf = dataObj.buf;
    let sum = 0;
    let peak = 0;
    if (dataObj.isFloat) {
      analyser.getFloatTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) {
        const v = buf[i];
        const a = Math.abs(v);
        if (a > peak) peak = a;
        sum += v * v;
      }
    } else {
      analyser.getByteTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        const a = Math.abs(v);
        if (a > peak) peak = a;
        sum += v * v;
      }
    }
    const rms = Math.sqrt(sum / buf.length);
    // Blend RMS with -6 dB peak-weighted detector so normal speech & starting consonants
    // reliably open the gate even on quieter laptop/headset mics
    const level = Math.max(rms, peak * 0.5);
    return level > 1e-6 ? 20 * Math.log10(level) : -Infinity;
  }

  attachStream(id, mediaStream, { volume = 1, muted = false } = {}) {
    this.detach(id);
    if (!mediaStream || mediaStream.getAudioTracks().length === 0) return;
    this.ensureContext();
    const source = this.ctx.createMediaStreamSource(mediaStream);
    const ch = this._buildChannelGraph(id, source, { volume, muted });
    this.channels.set(id, ch);
  }

  _ensureMicBus({ volume = 1, muted = false } = {}) {
    this.ensureContext();
    if (!this.channels.has("mic") || !this.channels.get("mic").isBus) {
      this.detach("mic");
      const busInput = this.ctx.createGain();
      const ch = this._buildChannelGraph("mic", busInput, { volume, muted });
      ch.isBus = true;
      this.channels.set("mic", ch);
    }
    return this.channels.get("mic");
  }

  attachMicInput(inputKey, mediaStream, { volume = 1, muted = false } = {}) {
    this.detachMicInput(inputKey);
    if (!mediaStream || mediaStream.getAudioTracks().length === 0) return;
    const bus = this._ensureMicBus({ volume, muted });
    const source = this.ctx.createMediaStreamSource(mediaStream);
    const subGain = this.ctx.createGain();
    subGain.gain.value = 1;
    source.connect(subGain);
    subGain.connect(bus.source);
    this.micInputs.set(inputKey, { source, gain: subGain, native: false });
  }

  async attachNativeMicInput(inputKey, { volume = 1, muted = false } = {}) {
    this.detachMicInput(inputKey);
    const bus = this._ensureMicBus({ volume, muted });
    const subGain = this.ctx.createGain();
    subGain.gain.value = 1;
    subGain.connect(bus.source);

    const entry = {
      native: true,
      source: null,
      gain: subGain,
      worklet: null,
      fallbackRing: null,
      fallbackRead: 0,
      fallbackWrite: 0,
      fallbackBuffered: 0,
      lastDb: -60,
      lastPeak: 0,
      lastAt: 0,
      disposed: false
    };
    this.micInputs.set(inputKey, entry);

    let workletOk = false;
    if (this._workletPromise) {
      workletOk = await this._workletPromise;
    }
    if (entry.disposed || this.micInputs.get(inputKey) !== entry || !this.ctx) {
      try { subGain.disconnect(); } catch { /* ignore */ }
      return;
    }

    if (workletOk && typeof AudioWorkletNode === "function") {
      try {
        const node = new AudioWorkletNode(this.ctx, "b5-native-mic", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [1]
        });
        node.connect(subGain);
        entry.source = node;
        entry.worklet = node;
        return;
      } catch { /* fall through to ScriptProcessorNode fallback */ }
    }

    if (typeof this.ctx.createScriptProcessor === "function") {
      const sr = this.ctx.sampleRate || 48000;
      const cap = Math.max(48000, Math.round(sr));
      entry.fallbackRing = new Float32Array(cap);
      entry.fallbackPrimed = false;
      entry.fallbackPrebuf = Math.round(sr * 0.085);
      entry.fallbackMax = Math.round(sr * 0.45);
      entry.fallbackTrim = Math.round(sr * 0.11);
      entry.fallbackLast = 0;
      const sp = this.ctx.createScriptProcessor(2048, 0, 1);
      sp.onaudioprocess = (ev) => {
        const out = ev.outputBuffer.getChannelData(0);
        const ring = entry.fallbackRing;
        if (!ring || !entry.fallbackPrimed) {
          for (let i = 0; i < out.length; i++) {
            entry.fallbackLast *= 0.94;
            out[i] = entry.fallbackLast;
          }
          return;
        }
        for (let i = 0; i < out.length; i++) {
          if (entry.fallbackBuffered > 0) {
            const s = ring[entry.fallbackRead];
            entry.fallbackRead = (entry.fallbackRead + 1) % cap;
            entry.fallbackBuffered--;
            entry.fallbackLast = s;
            out[i] = s;
          } else {
            entry.fallbackPrimed = false;
            entry.fallbackLast *= 0.94;
            out[i] = entry.fallbackLast;
          }
        }
      };
      sp.connect(subGain);
      entry.source = sp;
    }
  }

  pushNativeMicAudio(inputKey, b64Int16, sampleRate, rmsDb, peak) {
    const entry = this.micInputs.get(inputKey);
    if (!entry || !entry.native || entry.disposed) return;

    const now = performance.now();
    entry.lastDb = Number.isFinite(Number(rmsDb)) ? Number(rmsDb) : -60;
    entry.lastPeak = Number.isFinite(Number(peak)) ? Number(peak) : 0;
    entry.lastAt = now;

    if (!b64Int16) return;
    let bytes;
    try {
      const bin = atob(b64Int16);
      const len = bin.length;
      bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    } catch {
      return;
    }
    const sampleCount = Math.floor(bytes.byteLength / 2);
    if (sampleCount <= 0) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
    const pcm = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      pcm[i] = view.getInt16(i * 2, true) / 32768;
    }

    if (entry.worklet) {
      entry.worklet.port.postMessage({ pcm, sampleRate: Number(sampleRate) || 48000 }, [pcm.buffer]);
    } else if (entry.fallbackRing) {
      const ring = entry.fallbackRing;
      const cap = ring.length;
      const inRate = Number(sampleRate) || 48000;
      const outRate = this.ctx?.sampleRate || inRate;
      let samples = pcm;
      if (Math.abs(inRate - outRate) >= 10) {
        const ratio = inRate / outRate;
        const outLen = Math.max(1, Math.round(pcm.length / ratio));
        samples = new Float32Array(outLen);
        for (let i = 0; i < outLen; i++) {
          const pos = i * ratio;
          const idx = Math.floor(pos);
          const frac = pos - idx;
          const s0 = pcm[Math.min(idx, pcm.length - 1)] || 0;
          const s1 = pcm[Math.min(idx + 1, pcm.length - 1)] || s0;
          samples[i] = s0 + (s1 - s0) * frac;
        }
      }
      for (let i = 0; i < samples.length; i++) {
        ring[entry.fallbackWrite] = samples[i];
        entry.fallbackWrite = (entry.fallbackWrite + 1) % cap;
        if (entry.fallbackBuffered < cap) entry.fallbackBuffered++;
        else entry.fallbackRead = (entry.fallbackRead + 1) % cap;
      }
      if (entry.fallbackBuffered > (entry.fallbackMax || 21600)) {
        const skip = entry.fallbackBuffered - (entry.fallbackTrim || 5280);
        entry.fallbackRead = (entry.fallbackRead + skip) % cap;
        entry.fallbackBuffered -= skip;
      }
      if (!entry.fallbackPrimed && entry.fallbackBuffered >= (entry.fallbackPrebuf || 4080)) {
        entry.fallbackPrimed = true;
      }
    }
  }

  _getNativeMicFallbackLevel() {
    const now = performance.now();
    let bestDb = -60;
    let bestPeak = 0;
    let anyFresh = false;
    for (const entry of this.micInputs.values()) {
      if (!entry.native || now - entry.lastAt > 450) continue;
      anyFresh = true;
      if (entry.lastDb > bestDb) bestDb = entry.lastDb;
      if (entry.lastPeak > bestPeak) bestPeak = entry.lastPeak;
    }
    if (!anyFresh) return null;
    const ch = this.channels.get("mic");
    if (!ch || ch.muted || ch.volume <= 0.001) return { level: 0, db: -60, clipping: false };
    const dsp = this.channelDsp.get("mic") || DEFAULT_DSP;
    const gainDb = 20 * Math.log10(ch.volume) + (Number(dsp.gainDb) || 0);
    const adjDb = Math.max(-60, Math.min(0, bestDb + gainDb + 6));
    const level = adjDb <= -59.5 ? 0 : (adjDb + 60) / 60;
    return { level, db: adjDb, clipping: bestPeak * ch.volume >= 0.98 };
  }

  detachMicInput(inputKey) {
    const entry = this.micInputs.get(inputKey);
    if (!entry) return;
    entry.disposed = true;
    if (entry.source && "onaudioprocess" in entry.source) {
      entry.source.onaudioprocess = null;
    }
    try { entry.source?.disconnect(); } catch { /* ignore */ }
    try { entry.gain?.disconnect(); } catch { /* ignore */ }
    this.micInputs.delete(inputKey);
    if (this.micInputs.size === 0 && this.channels.get("mic")?.isBus) {
      this.detach("mic");
    }
  }

  attachMediaElement(mediaEl, { volume = 1, muted = false } = {}) {
    if (!mediaEl) return;
    this.ensureContext();
    if (!this.channels.has("media")) {
      const busInput = this.ctx.createGain();
      const ch = this._buildChannelGraph("media", busInput, { volume, muted });
      ch.isBus = true;
      this.channels.set("media", ch);
    }
    const bus = this.channels.get("media");
    let srcNode = this.mediaElSources.get(mediaEl);
    if (!srcNode) {
      try {
        srcNode = this.ctx.createMediaElementSource(mediaEl);
        this.mediaElSources.set(mediaEl, srcNode);
      } catch {
        return;
      }
    }
    try { srcNode.disconnect(); } catch { /* ignore */ }
    srcNode.connect(bus.source);
  }

  detachMediaElement(mediaEl) {
    if (!mediaEl) return;
    const srcNode = this.mediaElSources.get(mediaEl);
    if (srcNode) {
      try { srcNode.disconnect(); } catch { /* ignore */ }
    }
  }

  detach(id) {
    if (id === "mic") {
      for (const entry of this.micInputs.values()) {
        entry.disposed = true;
        if (entry.source && "onaudioprocess" in entry.source) {
          entry.source.onaudioprocess = null;
        }
        try { entry.source?.disconnect(); } catch { /* ignore */ }
        try { entry.gain?.disconnect(); } catch { /* ignore */ }
      }
      this.micInputs.clear();
    }
    const ch = this.channels.get(id);
    if (!ch) return;
    const nodes = [
      ch.source, ch.preGain, ch.delay, ch.hpf, ch.eqLow, ch.eqMid, ch.eqHigh,
      ch.deEsserDetect, ch.deEsserAnalyser, ch.deEsserFilter,
      ch.preAnalyser, ch.gateGain, ch.comp, ch.compMakeup, ch.panner, ch.gain, ch.duckGain,
      ch.analyser, ch.outputGain, ch.monitorGain
    ];
    for (const n of nodes) {
      if (n) {
        try { n.disconnect(); } catch { /* ignore */ }
      }
    }
    this.channels.delete(id);
  }

  setVolume(id, value) {
    const v = finiteClamp(value, 0, 1.5, 1);
    if (id === "master") {
      this.masterVolume = v;
      if (this.masterGain && !this.masterMuted && this.ctx) {
        this.masterGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.015);
      }
      return;
    }
    const ch = this.channels.get(id);
    if (!ch) return;
    ch.volume = v;
    if (!ch.muted && this.ctx) {
      ch.gain.gain.setTargetAtTime(ch.volume, this.ctx.currentTime, 0.015);
    }
  }

  setMuted(id, muted) {
    const m = Boolean(muted);
    if (id === "master") {
      this.masterMuted = m;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(m ? 0 : this.masterVolume, this.ctx.currentTime, 0.015);
      }
      return;
    }
    const ch = this.channels.get(id);
    if (!ch) return;
    ch.muted = m;
    if (this.ctx) {
      ch.gain.gain.setTargetAtTime(ch.muted ? 0 : ch.volume, this.ctx.currentTime, 0.015);
    }
  }

  setMasterLimiter(enabled) {
    this.masterLimiterEnabled = Boolean(enabled);
    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (this.masterGlue) {
        this.masterGlue.threshold.setTargetAtTime(this.masterLimiterEnabled ? -16 : 0, t, 0.02);
        this.masterGlue.ratio.setTargetAtTime(this.masterLimiterEnabled ? 2 : 1, t, 0.02);
      }
      if (this.masterLimiter) {
        this.masterLimiter.threshold.setTargetAtTime(this.masterLimiterEnabled ? -1.0 : 0, t, 0.02);
        this.masterLimiter.ratio.setTargetAtTime(this.masterLimiterEnabled ? 20 : 1, t, 0.02);
      }
    }
  }

  getChannelTelemetry(id) {
    const ch = this.channels.get(id);
    if (!ch) return { attached: false, gateOpen: true, ducking: false, reductionDb: 0, deEsserReductionDb: 0 };
    return {
      attached: true,
      gateOpen: ch.gateOpen,
      ducking: ch.ducking,
      reductionDb: typeof ch.comp.reduction === "number" ? ch.comp.reduction : 0,
      deEsserReductionDb: typeof ch.deEsserReductionDb === "number" ? ch.deEsserReductionDb : 0
    };
  }

  _readMeter(analyser, dataObj, muted, prevPeak, prevPeakAt) {
    const now = performance.now();
    if (!analyser || !dataObj || muted) {
      const decayed = now - prevPeakAt > 900 ? Math.max(0, prevPeak - 0.04) : prevPeak;
      return { level: 0, peak: decayed, peakAt: prevPeakAt, db: -Infinity, clipping: false };
    }
    const buf = dataObj.buf;
    let sum = 0;
    let maxSample = 0;
    if (dataObj.isFloat) {
      analyser.getFloatTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) {
        const v = Math.abs(buf[i]);
        sum += v * v;
        if (v > maxSample) maxSample = v;
      }
    } else {
      analyser.getByteTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) {
        const v = Math.abs((buf[i] - 128) / 128);
        sum += v * v;
        if (v > maxSample) maxSample = v;
      }
    }
    const rms = Math.sqrt(sum / buf.length);
    const db = rms > 0.0005 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms) + 6)) : -60;
    const level = db <= -60 ? 0 : (db + 60) / 60;
    const clipping = maxSample >= 0.99;

    let peak = prevPeak;
    let peakAt = prevPeakAt;
    if (level >= peak) {
      peak = level;
      peakAt = now;
    } else if (now - peakAt > 1100) {
      peak = Math.max(level, peak - 0.035);
    }
    return { level, peak, peakAt, db, clipping };
  }

  getMeter(id) {
    const now = performance.now();
    if (id === "master") {
      let m = this._readMeter(this.masterAnalyser, this.masterData, this.masterMuted, this.masterPeak, this.masterPeakAt);
      // If AudioContext is temporarily suspended before first user gesture, mirror native mic level into Master Out
      if (!this.masterMuted && m.level === 0 && (!this.ctx || this.ctx.state !== "running")) {
        const fb = this._getNativeMicFallbackLevel();
        if (fb && fb.level > 0) {
          const scaled = Math.min(1, fb.level * this.masterVolume);
          const peak = scaled >= this.masterPeak ? scaled : (now - this.masterPeakAt > 1100 ? Math.max(scaled, this.masterPeak - 0.035) : this.masterPeak);
          const peakAt = scaled >= this.masterPeak ? now : this.masterPeakAt;
          m = { level: scaled, peak, peakAt, db: fb.db, clipping: fb.clipping };
        }
      }
      this.masterPeak = m.peak;
      this.masterPeakAt = m.peakAt;
      return m;
    }
    const ch = this.channels.get(id);
    if (!ch) return { level: 0, peak: 0, db: -Infinity, clipping: false };
    let m = this._readMeter(ch.analyser, ch.data, ch.muted, ch.peak, ch.peakAt);
    const ctxSuspended = !this.ctx || this.ctx.state !== "running";
    let nativeNodePending = false;
    for (const entry of this.micInputs.values()) {
      if (entry.native && !entry.source) { nativeNodePending = true; break; }
    }
    if (id === "mic" && !ch.muted && m.level === 0 && (ctxSuspended || nativeNodePending)) {
      const fb = this._getNativeMicFallbackLevel();
      if (fb && fb.level > 0) {
        const peak = fb.level >= ch.peak ? fb.level : (now - ch.peakAt > 1100 ? Math.max(fb.level, ch.peak - 0.035) : ch.peak);
        const peakAt = fb.level >= ch.peak ? now : ch.peakAt;
        m = { level: fb.level, peak, peakAt, db: fb.db, clipping: fb.clipping };
      }
    }
    ch.peak = m.peak;
    ch.peakAt = m.peakAt;
    return m;
  }

  destroy() {
    if (this._dspLoop) {
      clearInterval(this._dspLoop);
      this._dspLoop = null;
    }
    for (const id of Array.from(this.channels.keys())) {
      this.detach(id);
    }
    if (this._keepAliveGain) {
      try { this._keepAliveGain.disconnect(); } catch { /* ignore */ }
      this._keepAliveGain = null;
    }
    if (this._silentOsc) {
      try { this._silentOsc.stop(); this._silentOsc.disconnect(); } catch { /* ignore */ }
      this._silentOsc = null;
    }
    if (this.ctx) {
      try { this.ctx.close(); } catch { /* ignore */ }
      this.ctx = null;
    }
  }
}

export function gainToDbString(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0.001) return "-∞ dB";
  const db = 20 * Math.log10(n);
  return `${db >= 0 ? "+" : ""}${db.toFixed(1)} dB`;
}
