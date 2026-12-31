/**
 * Procedural Web Audio synthesizer tailored for Vietnamese Ô Ăn Quan.
 * Zero external audio files — generates organic wood/stone clacks,
 * bamboo scoop rattles, bronze gongs, and pentatonic đàn tranh chimes.
 */

// Vietnamese Bắc pentatonic scale frequencies (D4, E4, G4, A4, B4, D5, E5, G5, A5)
const PENTATONIC = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0];

export class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private ambientTimer: number | null = null;
  private ambientActive = false;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
    if (mute) {
      this.stopAmbient();
    } else if (this.ambientActive) {
      this.startAmbientLoop();
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || !this.masterGain) return null;
    if (this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /** Subtle hover tick on wood */
  playHover(): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 + Math.random() * 80, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.032);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  /** Selecting a pit */
  playSelect(): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(392, t);
    osc.frequency.exponentialRampToValueAtTime(587.33, t + 0.08);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  /** Wooden scoop + cascading pebble rattle on pickup */
  playPickup(count: number): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const hits = Math.min(4, Math.max(2, Math.floor(count / 2)));

    for (let i = 0; i < hits; i++) {
      const dt = i * 0.032;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const base = 340 + i * 55 + Math.random() * 60;
      osc.frequency.setValueAtTime(base, t + dt);
      osc.frequency.exponentialRampToValueAtTime(base * 0.55, t + dt + 0.04);
      g.gain.setValueAtTime(0.11 - i * 0.015, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.045);
      osc.connect(g).connect(this.masterGain);
      osc.start(t + dt);
      osc.stop(t + dt + 0.05);
    }

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1800;
      filt.Q.value = 2.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      src.connect(filt).connect(g).connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.12);
    }
  }

  /** Crisp organic pebble-on-wood clack when dropping into a pit */
  playDrop(stepIndex: number, isQuanPit: boolean): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    // Wood resonance body
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = isQuanPit ? 'sine' : 'triangle';
    const noteFreq = PENTATONIC[stepIndex % 5] * (isQuanPit ? 0.75 : 1.0);
    const jitter = 0.94 + Math.random() * 0.12;
    osc.frequency.setValueAtTime(noteFreq * jitter * 1.18, t);
    osc.frequency.exponentialRampToValueAtTime(noteFreq * jitter * 0.58, t + (isQuanPit ? 0.12 : 0.075));
    g.gain.setValueAtTime(isQuanPit ? 0.22 : 0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isQuanPit ? 0.15 : 0.085));
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + (isQuanPit ? 0.16 : 0.095));

    // Sharp stone click transient
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = isQuanPit ? 2100 : 2800;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(isQuanPit ? 0.1 : 0.075, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
      src.connect(filt).connect(ng).connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.03);
    }
  }

  /** Capture celebration — scales with points & combo chain; gong+drum for Quan! */
  playCapture(points: number, comboIndex: number, hasQuan: boolean): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    const baseIdx = Math.min(PENTATONIC.length - 3, Math.max(0, comboIndex));
    const chord = hasQuan
      ? [PENTATONIC[0] * 0.5, PENTATONIC[3], PENTATONIC[5], PENTATONIC[7]]
      : [PENTATONIC[baseIdx], PENTATONIC[baseIdx + 2]];

    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      overtone.type = 'triangle';
      const delay = i * 0.055;
      osc.frequency.setValueAtTime(freq, t + delay);
      overtone.frequency.setValueAtTime(freq * 2.01, t + delay);

      const peak = hasQuan ? 0.24 : Math.min(0.22, 0.13 + points * 0.008);
      g.gain.setValueAtTime(0.001, t + delay);
      g.gain.linearRampToValueAtTime(peak, t + delay + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + delay + (hasQuan ? 1.1 : 0.55));

      const og = ctx.createGain();
      og.gain.value = 0.28;
      osc.connect(g);
      overtone.connect(og).connect(g);
      g.connect(this.masterGain!);
      osc.start(t + delay);
      overtone.start(t + delay);
      osc.stop(t + delay + (hasQuan ? 1.15 : 0.6));
      overtone.stop(t + delay + (hasQuan ? 1.15 : 0.6));
    });

    // Deep festival drum thump on Mandarin capture
    if (hasQuan) {
      const drum = ctx.createOscillator();
      const dg = ctx.createGain();
      drum.type = 'sine';
      drum.frequency.setValueAtTime(145, t);
      drum.frequency.exponentialRampToValueAtTime(48, t + 0.35);
      dg.gain.setValueAtTime(0.4, t);
      dg.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      drum.connect(dg).connect(this.masterGain);
      drum.start(t);
      drum.stop(t + 0.44);
    }
  }

  /** Bamboo xylophone arpeggio for Rải Quân (re-seed) */
  playReseed(): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      const dt = i * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(PENTATONIC[i + 1], t + dt);
      g.gain.setValueAtTime(0.14, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.22);
      osc.connect(g).connect(this.masterGain);
      osc.start(t + dt);
      osc.stop(t + dt + 0.24);
    }
  }

  playTurnStart(isMyTurn: boolean): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const f = isMyTurn ? 587.33 : 392.0;
    osc.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  playReaction(): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(493.88, t);
    osc.frequency.exponentialRampToValueAtTime(783.99, t + 0.1);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  /** Playful wooden clack for Oẳn - Tù - Xì shake beat */
  playRpsShake(step = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const base = 300 + (step % 3) * 65;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.45, t + 0.065);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  /** Crisp reveal chime when hands open in Oẳn Tù Xì */
  playRpsReveal(won: boolean): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const notes = won ? [392.0, 587.33, 783.99] : [440.0, 329.63];
    notes.forEach((f, i) => {
      const dt = i * 0.07;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = won ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t + dt);
      g.gain.setValueAtTime(0.001, t + dt);
      g.gain.linearRampToValueAtTime(0.18, t + dt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.35);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.38);
    });
  }

  /** Quick double wooden knock on Oẳn Tù Xì draw */
  playRpsDraw(): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    [392.0, 392.0].forEach((f, i) => {
      const dt = i * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + dt);
      g.gain.setValueAtTime(0.14, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.16);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.18);
    });
  }

  playVictory(): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const notes = [392.0, 493.88, 587.33, 783.99, 880.0];
    const t = ctx.currentTime;
    notes.forEach((f, i) => {
      const dt = i * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + dt);
      g.gain.setValueAtTime(0.001, t + dt);
      g.gain.linearRampToValueAtTime(0.2, t + dt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.9);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.95);
    });
  }

  playDefeat(): void {
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const notes = [440.0, 392.0, 329.63, 293.66];
    const t = ctx.currentTime;
    notes.forEach((f, i) => {
      const dt = i * 0.16;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + dt);
      g.gain.setValueAtTime(0.001, t + dt);
      g.gain.linearRampToValueAtTime(0.15, t + dt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.65);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.7);
    });
  }

  /** Gentle ambient pentatonic zither/wind-chime notes */
  setAmbientEnabled(enabled: boolean): void {
    this.ambientActive = enabled;
    if (enabled && !this.muted) {
      this.startAmbientLoop();
    } else {
      this.stopAmbient();
    }
  }

  private startAmbientLoop(): void {
    if (this.ambientTimer !== null || typeof window === 'undefined') return;
    const playChime = () => {
      const ctx = this.ready();
      if (ctx && this.masterGain) {
        const t = ctx.currentTime;
        const f = PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.032, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 2.4);
        osc.connect(g).connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 2.5);
      }
      this.ambientTimer = window.setTimeout(playChime, 2600 + Math.random() * 2400);
    };
    this.ambientTimer = window.setTimeout(playChime, 1400);
  }

  private stopAmbient(): void {
    if (this.ambientTimer !== null) {
      window.clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  dispose(): void {
    this.stopAmbient();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
