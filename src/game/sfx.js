class SoundFX {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.lastGrainTime = 0;
    this.enabled = true;
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
  }

  ensureCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        // Pre-build short white-noise buffer for organic sand rustle
        const sampleRate = this.ctx.sampleRate;
        const length = Math.floor(sampleRate * 0.08);
        this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playTone(freq, duration, gainVal = 0.08, slideTo = null) {
    if (!this.enabled) return;
    this.ensureCtx();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  // Soft wooden/tactile pop when tapping a trolley
  playTap() {
    this.playTone(210 + Math.random() * 20, 0.07, 0.09, 105);
  }

  // Bandpass-filtered noise "shhh" that sounds like fine sand flowing
  playGrain() {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastGrainTime < 65) return;
    this.lastGrainTime = nowMs;

    this.ensureCtx();
    if (!this.ctx || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2000 + Math.random() * 600, now);
    filter.Q.setValueAtTime(1.4, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.05);
  }

  // Warm two-note marimba chime when a trolley fills & clears
  playClear() {
    this.playTone(523.25, 0.14, 0.07);
    setTimeout(() => this.playTone(783.99, 0.18, 0.07), 65);
  }

  // Gentle major-7th arpeggio on Level Complete
  playWin() {
    const notes = [523.25, 659.25, 783.99, 987.77];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.28, 0.08), i * 85);
    });
  }
}

export const sfx = new SoundFX();
