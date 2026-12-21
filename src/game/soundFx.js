/**
 * Procedural Web Audio synthesizer for sand pouring ticks and bucket completion pops.
 * Zero external audio files; safe no-op when AudioContext is unavailable (e.g. Node tests).
 */
export function createSoundFx() {
  let ctx = null;
  let muted = false;
  let lastPourTickMs = 0;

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
   * Subtle pouring grain tick whose base pitch rises with bucket fill progress (280Hz..700Hz).
   */
  function playPourTick(fillRatio = 0) {
    if (muted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - lastPourTickMs < 55) return;
    lastPourTickMs = nowMs;

    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const clamped = Math.max(0, Math.min(1, Number.isFinite(fillRatio) ? fillRatio : 0));
    const freq = 280 + clamped * 420;

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.15, t + 0.03);

    gain.gain.setValueAtTime(0.035, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  /**
   * Bright two-note chime (523Hz -> 784Hz, 120ms) when a bucket completes and exits.
   */
  function playBucketCompletePop() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;

    const notes = [
      { freq: 523.25, start: 0, dur: 0.06 },
      { freq: 783.99, start: 0.055, dur: 0.065 },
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

  return {
    unlock,
    setMuted,
    isMuted,
    playPourTick,
    playBucketCompletePop,
    playWinFanfare,
    playBlockedThud,
  };
}
