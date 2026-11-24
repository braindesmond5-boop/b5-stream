// Pro Web Audio API Broadcast Mixer & DSP Engine for B5 Stream.
// Per-channel DSP chain:
//   Source -> PreGain (with optional Mono sum) -> SyncDelay (0..500ms) -> 3-Band EQ (Low/Mid/High)
//          -> NoiseGate (Float32 RMS) -> Compressor -> StereoPanner -> ChannelFader -> DuckGain -> Analyser -> MasterBus
//                                                                                                         -> Optional MonitorGain -> Speakers
// Master Bus:
//   MasterInput -> MasterLimiter (-1.5 dBFS brickwall) -> MasterGain -> MasterAnalyser -> MediaStreamDestination

export const DEFAULT_DSP = Object.freeze({
  gainDb: 0,           // -12 .. +18 dB preamp trim
  syncOffsetMs: 0,     // 0 .. 500 ms lip-sync delay
  pan: 0,              // -1 (L) .. +1 (R)
  mono: false,
  monitor: false,      // Legacy boolean mirror of monitorMode !== "off"
  monitorMode: "off",  // OBS-style: "off" | "monitor-only" | "monitor-and-output"
  eqEnabled: false,
  eqLow: 0,            // -12 .. +12 dB @ 120 Hz
  eqMid: 0,            // -12 .. +12 dB @ 1.2 kHz
  eqHigh: 0,           // -12 .. +12 dB @ 8 kHz
  gateEnabled: false,
  gateThresholdDb: -42, // -60 .. -10 dBFS
  compEnabled: false,
  compThresholdDb: -18, // -40 .. 0 dB
  compRatio: 4,         // 1 .. 16
  duckEnabled: false,   // Auto-duck when Mic is speaking (for Screen / Media channels)
  duckAmountDb: -12     // -24 .. -3 dB
});

export const DSP_PRESETS = {
  flat: {
    label: "Flat (Bypass)",
    eqEnabled: false, eqLow: 0, eqMid: 0, eqHigh: 0,
    gateEnabled: false, compEnabled: false, gainDb: 0
  },
  voice: {
    label: "Broadcast Voice",
    eqEnabled: true, eqLow: -2, eqMid: 2.5, eqHigh: 3,
    gateEnabled: true, gateThresholdDb: -42,
    compEnabled: true, compThresholdDb: -18, compRatio: 4,
    gainDb: 2
  },
  podcast: {
    label: "Warm Podcast",
    eqEnabled: true, eqLow: 3.5, eqMid: -1, eqHigh: 2.5,
    gateEnabled: true, gateThresholdDb: -45,
    compEnabled: true, compThresholdDb: -20, compRatio: 5,
    gainDb: 3
  },
  noisyRoom: {
    label: "Noisy Room Cut",
    eqEnabled: true, eqLow: -5, eqMid: 1.5, eqHigh: -1,
    gateEnabled: true, gateThresholdDb: -34,
    compEnabled: true, compThresholdDb: -16, compRatio: 3.5,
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
    this.masterLimiter = null;
    this.masterGain = null;
    this.masterMonitorGain = null;
    this.masterAnalyser = null;
    this.masterData = null;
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
      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = this.masterLimiterEnabled ? -1.5 : 0;
      this.masterLimiter.knee.value = 3;
      this.masterLimiter.ratio.value = this.masterLimiterEnabled ? 20 : 1;
      this.masterLimiter.attack.value = 0.002;
      this.masterLimiter.release.value = 0.08;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterMuted ? 0 : this.masterVolume;

      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 256;
      this.masterData = createMeterBuffer(this.masterAnalyser);

      this.masterInput.connect(this.masterLimiter);
      this.masterLimiter.connect(this.masterGain);
      this.masterGain.connect(this.masterAnalyser);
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
    const mMode = this._resolveMonitorMode(d);
    return Boolean(
      d.eqEnabled || d.gateEnabled || d.compEnabled || d.duckEnabled ||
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
    const delay = ctx.createDelay(0.6);

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = "lowshelf";
    eqLow.frequency.value = 120;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = "peaking";
    eqMid.frequency.value = 1200;
    eqMid.Q.value = 1.1;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = "highshelf";
    eqHigh.frequency.value = 8000;

    const preAnalyser = ctx.createAnalyser();
    preAnalyser.fftSize = 256;
    const preData = createMeterBuffer(preAnalyser);

    const gateGain = ctx.createGain();
    gateGain.gain.value = 1;

    const comp = ctx.createDynamicsCompressor();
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
    preGain.connect(delay);
    delay.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(preAnalyser);
    eqHigh.connect(gateGain);
    gateGain.connect(comp);
    if (panner) {
      comp.connect(panner);
      panner.connect(gain);
    } else {
      comp.connect(gain);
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
      delay,
      eqLow,
      eqMid,
      eqHigh,
      preAnalyser,
      preData,
      gateGain,
      gateOpen: true,
      _lastGateTarget: 1,
      comp,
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
    ch.preGain.gain.setTargetAtTime(dbToLinear(dsp.gainDb), t, 0.015);
    // Apply mono downmix BEFORE StereoPannerNode so panning still works on mono-summed mics!
    ch.preGain.channelCount = dsp.mono ? 1 : 2;
    ch.preGain.channelCountMode = dsp.mono ? "explicit" : "max";

    ch.delay.delayTime.setTargetAtTime(finiteClamp((Number(dsp.syncOffsetMs) || 0) / 1000, 0, 0.5, 0), t, 0.02);

    ch.eqLow.gain.setTargetAtTime(dsp.eqEnabled ? finiteClamp(dsp.eqLow, -24, 24, 0) : 0, t, 0.02);
    ch.eqMid.gain.setTargetAtTime(dsp.eqEnabled ? finiteClamp(dsp.eqMid, -24, 24, 0) : 0, t, 0.02);
    ch.eqHigh.gain.setTargetAtTime(dsp.eqEnabled ? finiteClamp(dsp.eqHigh, -24, 24, 0) : 0, t, 0.02);

    if (dsp.compEnabled) {
      ch.comp.threshold.setTargetAtTime(finiteClamp(dsp.compThresholdDb, -100, 0, -18), t, 0.02);
      ch.comp.ratio.setTargetAtTime(finiteClamp(dsp.compRatio, 1, 20, 4), t, 0.02);
      ch.comp.knee.setTargetAtTime(6, t, 0.02);
      ch.comp.attack.setTargetAtTime(0.005, t, 0.02);
      ch.comp.release.setTargetAtTime(0.18, t, 0.02);
    } else {
      ch.comp.threshold.setTargetAtTime(0, t, 0.02);
      ch.comp.ratio.setTargetAtTime(1, t, 0.02);
    }

    if (ch.panner) {
      ch.panner.pan.setTargetAtTime(finiteClamp(dsp.pan, -1, 1, 0), t, 0.015);
    }

    if (!dsp.gateEnabled) {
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

        // Real-time Noise Gate envelope — only schedule AudioParam changes on state transitions
        if (dsp.gateEnabled) {
          const rmsDb = this._sampleRmsDb(ch.preAnalyser, ch.preData);
          ch.lastRmsDb = rmsDb;
          const openThresh = finiteClamp(dsp.gateThresholdDb, -60, -10, -42);
          const closeThresh = openThresh - 4;
          if (rmsDb >= openThresh) ch.gateOpen = true;
          else if (rmsDb < closeThresh) ch.gateOpen = false;
          const gateTarget = ch.gateOpen ? 1 : 0.0001;
          if (ch._lastGateTarget !== gateTarget) {
            ch._lastGateTarget = gateTarget;
            ch.gateGain.gain.setTargetAtTime(gateTarget, t, ch.gateOpen ? 0.012 : 0.09);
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
    }, 35);
  }

  _sampleRmsDb(analyser, dataObj) {
    if (!analyser || !dataObj) return -Infinity;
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
    const rms = Math.sqrt(sum / buf.length);
    return rms > 1e-6 ? 20 * Math.log10(rms) : -Infinity;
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
      const cap = 24000;
      entry.fallbackRing = new Float32Array(cap);
      const sp = this.ctx.createScriptProcessor(2048, 0, 1);
      sp.onaudioprocess = (ev) => {
        const out = ev.outputBuffer.getChannelData(0);
        const ring = entry.fallbackRing;
        if (!ring) { out.fill(0); return; }
        for (let i = 0; i < out.length; i++) {
          if (entry.fallbackBuffered > 0) {
            out[i] = ring[entry.fallbackRead];
            entry.fallbackRead = (entry.fallbackRead + 1) % cap;
            entry.fallbackBuffered--;
          } else {
            out[i] = 0;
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
      for (let i = 0; i < pcm.length; i++) {
        ring[entry.fallbackWrite] = pcm[i];
        entry.fallbackWrite = (entry.fallbackWrite + 1) % cap;
        if (entry.fallbackBuffered < cap) entry.fallbackBuffered++;
        else entry.fallbackRead = (entry.fallbackRead + 1) % cap;
      }
      if (entry.fallbackBuffered > 9600) {
        const skip = entry.fallbackBuffered - 2880;
        entry.fallbackRead = (entry.fallbackRead + skip) % cap;
        entry.fallbackBuffered -= skip;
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
      ch.source, ch.preGain, ch.delay, ch.eqLow, ch.eqMid, ch.eqHigh,
      ch.preAnalyser, ch.gateGain, ch.comp, ch.panner, ch.gain, ch.duckGain,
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
    if (this.masterLimiter && this.ctx) {
      const t = this.ctx.currentTime;
      this.masterLimiter.threshold.setTargetAtTime(this.masterLimiterEnabled ? -1.5 : 0, t, 0.02);
      this.masterLimiter.ratio.setTargetAtTime(this.masterLimiterEnabled ? 20 : 1, t, 0.02);
    }
  }

  getChannelTelemetry(id) {
    const ch = this.channels.get(id);
    if (!ch) return { attached: false, gateOpen: true, ducking: false, reductionDb: 0 };
    return {
      attached: true,
      gateOpen: ch.gateOpen,
      ducking: ch.ducking,
      reductionDb: typeof ch.comp.reduction === "number" ? ch.comp.reduction : 0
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
