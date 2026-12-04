class SoundEffects {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  tone(freq, duration = 0.08, type = 'sine', gainVal = 0.05, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  click() {
    this.tone(680, 0.04, 'triangle', 0.035);
  }

  focus() {
    this.tone(420, 0.07, 'sine', 0.03);
    this.tone(560, 0.09, 'sine', 0.025, 0.04);
  }

  success() {
    this.tone(523.25, 0.1, 'triangle', 0.05, 0);
    this.tone(659.25, 0.1, 'triangle', 0.05, 0.08);
    this.tone(783.99, 0.18, 'triangle', 0.06, 0.16);
  }

  error() {
    this.tone(190, 0.12, 'sawtooth', 0.04, 0);
    this.tone(150, 0.16, 'sawtooth', 0.04, 0.1);
  }

  alert() {
    this.tone(880, 0.08, 'square', 0.035, 0);
    this.tone(660, 0.12, 'square', 0.035, 0.12);
    this.tone(880, 0.12, 'square', 0.035, 0.24);
  }

  step() {
    this.tone(110, 0.045, 'sine', 0.015, 0);
  }

  cableSnap() {
    this.tone(520, 0.03, 'triangle', 0.04, 0);
    this.tone(940, 0.045, 'sine', 0.04, 0.025);
  }
}

export const sfx = new SoundEffects();
