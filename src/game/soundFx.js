/**
 * Procedural Web Audio synthesizer for sand pouring ticks and bucket completion pops.
 * Zero external audio files; safe no-op when AudioContext is unavailable (e.g. Node tests).
 */
export function createSoundFx() {
  let ctx = null;
  let muted = false;
  let lastPourTickMs = 0;
  let noiseBuffer = null;

  function getNoiseBuffer(ac) {
    if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) return noiseBuffer;
    const length = Math.max(1, Math.floor(ac.sampleRate * 0.25));
    const buf = ac.createBuffer(1, length, ac.sampleRate);
    const data = buf.getChannelData(0);
    // Subtle pink-weighted noise for warm granular sand texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.22));
    }
    noiseBuffer = buf;
    return buf;
  }

  function triggerHaptic(pattern) {
    if (muted) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }

  function ensureContext() {
    if (muted || typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) {
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
  }

  function isMuted() {
    return muted;
  }

  /**
   * ASMR bandpass-filtered granular noise burst whose center frequency rises with fill progress (900Hz..2400Hz).
   */
  function playPourTick(fillRatio = 0) {
    if (muted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - lastPourTickMs < 48) return;
    lastPourTickMs = nowMs;

    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const clamped = Math.max(0, Math.min(1, Number.isFinite(fillRatio) ? fillRatio : 0));
    const centerFreq = 900 + clamped * 1500;

    const src = ac.createBufferSource();
    src.buffer = getNoiseBuffer(ac);
    const offset = Math.random() * Math.max(0.01, src.buffer.duration - 0.06);

    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, t);
    filter.Q.setValueAtTime(2.2, t);

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.085, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(t, offset, 0.05);
  }

  /**
   * Bright two-note chime (523Hz -> 784Hz, 120ms) when a bucket completes and exits.
   * Pitch rises +1 semitone per combo step.
   */
  function playBucketCompletePop(combo = 1) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const semitones = Math.min(8, Math.max(0, Math.floor((combo || 1) - 1)));
    const pitchMul = Math.pow(2, semitones / 12);

    const notes = [
      { freq: 523.25 * pitchMul, start: 0, dur: 0.06 },
      { freq: 783.99 * pitchMul, start: 0.055, dur: 0.065 },
    ];
    for (const n of notes) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t + n.start);
      gain.gain.setValueAtTime(0.09, t + n.start);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t + n.start);
      osc.stop(t + n.start + n.dur + 0.005);
    }
  }

  /**
   * Celebratory ascending fanfare (523Hz -> 659Hz -> 784Hz -> 1046Hz) on level win.
   */
  function playWinFanfare() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const notes = [
      { freq: 523.25, start: 0, dur: 0.11 },
      { freq: 659.25, start: 0.1, dur: 0.11 },
      { freq: 783.99, start: 0.2, dur: 0.12 },
      { freq: 1046.5, start: 0.31, dur: 0.24 },
    ];
    for (const n of notes) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t + n.start);
      gain.gain.setValueAtTime(0.11, t + n.start);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t + n.start);
      osc.stop(t + n.start + n.dur + 0.01);
    }
  }

  /**
   * Short damped low-pitched thud (150Hz -> 85Hz, 90ms) when tapping a closed/blocked bucket.
   */
  function playBlockedThud() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(85, t + 0.09);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  /**
   * Short bright sparkle/reveal chime (587Hz -> 880Hz -> 1175Hz) when a mystery bucket reveals.
   */
  function playMysteryRevealChime() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const notes = [
      { freq: 587.33, start: 0, dur: 0.055 },
      { freq: 880.0, start: 0.045, dur: 0.06 },
      { freq: 1174.66, start: 0.095, dur: 0.09 },
    ];
    for (const n of notes) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, t + n.start);
      gain.gain.setValueAtTime(0.085, t + n.start);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t + n.start);
      osc.stop(t + n.start + n.dur + 0.005);
    }
  }

  /**
   * Layered high-pass noise crunch + crystalline burst when frozen bucket ice cracks or shatters.
   */
  function playIceShatter() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;

    const noiseSrc = ac.createBufferSource();
    noiseSrc.buffer = getNoiseBuffer(ac);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1800, t);
    const nGain = ac.createGain();
    nGain.gain.setValueAtTime(0.14, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    noiseSrc.connect(hp);
    hp.connect(nGain);
    nGain.connect(ac.destination);
    noiseSrc.start(t, 0, 0.095);

    const notes = [
      { freq: 1760, start: 0, dur: 0.045 },
      { freq: 2349.32, start: 0.025, dur: 0.05 },
      { freq: 3135.96, start: 0.05, dur: 0.06 },
    ];
    for (const n of notes) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t + n.start);
      osc.frequency.exponentialRampToValueAtTime(n.freq * 0.72, t + n.start + n.dur);
      gain.gain.setValueAtTime(0.075, t + n.start);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t + n.start);
      osc.stop(t + n.start + n.dur + 0.005);
    }
  }

  /**
   * Metallic lock-unlock click + ascending chime when a key bucket unlocks a pictureLock.
   */
  function playLockUnlock() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const notes = [
      { type: 'square', freq: 440, start: 0, dur: 0.035, vol: 0.05 },
      { type: 'triangle', freq: 659.25, start: 0.035, dur: 0.065, vol: 0.085 },
      { type: 'triangle', freq: 987.77, start: 0.09, dur: 0.11, vol: 0.095 },
    ];
    for (const n of notes) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, t + n.start);
      gain.gain.setValueAtTime(n.vol, t + n.start);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t + n.start);
      osc.stop(t + n.start + n.dur + 0.005);
    }
  }

  /**
   * Playful rubbery bounce (220Hz -> 390Hz -> 260Hz, 110ms) when tapping the Puffer Fish.
   */
  function playPufferBoing() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(390, t + 0.05);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.11);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.115);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  return {
    unlock,
    setMuted,
    isMuted,
    triggerHaptic,
    playPourTick,
    playBucketCompletePop,
    playWinFanfare,
    playBlockedThud,
    playMysteryRevealChime,
    playIceShatter,
    playLockUnlock,
    playPufferBoing,
  };
}
