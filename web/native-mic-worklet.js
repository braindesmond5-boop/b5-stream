// Real-time AudioWorklet processor for B5 Stream native macOS AVFoundation microphone capture.
// Features a 1-second ring buffer, 85 ms jitter pre-buffer (prevents IPC timing micro-cutouts),
// smooth ±1% clock-drift compensation (prevents buffer overflow/underrun syllable skips),
// and click-free fade-in/out on genuine underruns.

class B5NativeMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.cap = Math.max(48000, Math.round(sampleRate)); // 1.0s ring buffer
    this.ring = new Float32Array(this.cap);
    this.readPos = 0;      // Fractional read index for smooth drift compensation
    this.writePos = 0;     // Integer write index
    this.buffered = 0;     // Fractional available samples
    this.lastSample = 0;

    // Jitter buffer tuning (eliminates cutouts during brief UI/IPC pauses on busy CPUs)
    this.prebufferSamples = Math.round(sampleRate * 0.085); // 85 ms jitter cushion
    this.targetLow = Math.round(sampleRate * 0.055);        // Gently slow down below 55 ms
    this.targetHigh = Math.round(sampleRate * 0.170);       // Gently speed up above 170 ms
    this.maxBuffered = Math.round(sampleRate * 0.450);      // Emergency trim only above 450 ms
    this.trimTarget = Math.round(sampleRate * 0.110);       // Trim to 110 ms on tab-wake burst
    this.primed = false;
    this.fadeInLeft = 0;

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
      if (this.buffered < cap - 2) {
        this.buffered += 1;
      } else {
        this.readPos = (this.readPos + 1) % cap;
      }
    }

    // Only hard-trim on extreme bursts (e.g. after system sleep or long stall >450ms)
    if (this.buffered > this.maxBuffered) {
      const skip = Math.floor(this.buffered - this.trimTarget);
      this.readPos = (this.readPos + skip) % cap;
      this.buffered -= skip;
      this.fadeInLeft = 64;
    }

    if (!this.primed && this.buffered >= this.prebufferSamples) {
      this.primed = true;
      this.fadeInLeft = 64;
    }
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out || !out.length) return true;
    const ch0 = out[0];
    const frames = ch0.length;
    const cap = this.cap;

    if (!this.primed) {
      for (let i = 0; i < frames; i++) {
        this.lastSample *= 0.94;
        ch0[i] = this.lastSample;
      }
      for (let c = 1; c < out.length; c++) out[c].set(ch0);
      return true;
    }

    // Gentle ±1% playback rate nudge to absorb clock drift without cutting syllables
    let step = 1.0;
    if (this.buffered > this.targetHigh) step = 1.01;
    else if (this.buffered < this.targetLow) step = 0.99;

    for (let i = 0; i < frames; i++) {
      if (this.buffered >= 2) {
        const idx0 = Math.floor(this.readPos) % cap;
        const idx1 = (idx0 + 1) % cap;
        const frac = this.readPos - Math.floor(this.readPos);
        let s = this.ring[idx0] + (this.ring[idx1] - this.ring[idx0]) * frac;

        if (this.fadeInLeft > 0) {
          const gain = (64 - this.fadeInLeft) / 64;
          s = this.lastSample * (1 - gain) + s * gain;
          this.fadeInLeft--;
        }

        this.readPos += step;
        if (this.readPos >= cap) this.readPos -= cap;
        this.buffered -= step;
        this.lastSample = s;
        ch0[i] = s;
      } else {
        // True underrun: decay smoothly and re-prime to prevent rapid stutter-chopping
        this.primed = false;
        this.lastSample *= 0.94;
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
