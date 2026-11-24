// Real-time AudioWorklet processor for B5 Stream native macOS AVFoundation microphone capture.
// Receives mono Int16-converted Float32 PCM chunks with optional linear resampling into AudioContext's sampleRate.

class B5NativeMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.cap = 24000; // ~500 ms ring buffer @ 48 kHz
    this.ring = new Float32Array(this.cap);
    this.readPos = 0;
    this.writePos = 0;
    this.buffered = 0;
    this.lastSample = 0;
    this.maxBuffered = Math.round(sampleRate * 0.20); // cap drift at 200 ms
    this.targetBuffered = Math.round(sampleRate * 0.06); // trim back to 60 ms

    this.port.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || !msg.pcm) return;
      const src = msg.pcm;
      const inRate = Number(msg.sampleRate) || sampleRate;
      if (Math.abs(inRate - sampleRate) < 10) {
        this._pushSamples(src);
      } else {
        const ratio = inRate / sampleRate;
        const outLen = Math.max(1, Math.round(src.length / ratio));
        const resampled = new Float32Array(outLen);
        for (let i = 0; i < outLen; i++) {
          const pos = i * ratio;
          const idx = Math.floor(pos);
          const frac = pos - idx;
          const s0 = src[Math.min(idx, src.length - 1)] || 0;
          const s1 = src[Math.min(idx + 1, src.length - 1)] || s0;
          resampled[i] = s0 + (s1 - s0) * frac;
        }
        this._pushSamples(resampled);
      }
    };
  }

  _pushSamples(samples) {
    const cap = this.cap;
    for (let i = 0; i < samples.length; i++) {
      this.ring[this.writePos] = samples[i];
      this.writePos = (this.writePos + 1) % cap;
      if (this.buffered < cap) {
        this.buffered++;
      } else {
        this.readPos = (this.readPos + 1) % cap;
      }
    }
    // Keep latency tight if chunks arrive in a burst (e.g. after tab wake)
    if (this.buffered > this.maxBuffered) {
      const skip = this.buffered - this.targetBuffered;
      this.readPos = (this.readPos + skip) % cap;
      this.buffered -= skip;
    }
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out || !out.length) return true;
    const ch0 = out[0];
    const frames = ch0.length;
    const cap = this.cap;

    for (let i = 0; i < frames; i++) {
      if (this.buffered > 0) {
        const s = this.ring[this.readPos];
        this.readPos = (this.readPos + 1) % cap;
        this.buffered--;
        this.lastSample = s;
        ch0[i] = s;
      } else {
        // Gentle decay to silence on underrun to avoid clicks
        this.lastSample *= 0.92;
        ch0[i] = this.lastSample;
      }
    }
    for (let c = 1; c < out.length; c++) {
      out[c].set(ch0);
    }
    return true;
  }
}

registerProcessor("b5-native-mic", B5NativeMicProcessor);
