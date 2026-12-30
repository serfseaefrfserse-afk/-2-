import { WeaponId } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;
  public volume = 0.8;
  private masterGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      const bufferSize = this.ctx.sampleRate * 1.5;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private get output(): AudioNode {
    return this.masterGain ?? this.ctx!.destination;
  }

  public unlock() {
    this.ensureContext();
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(m ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  public setMasterVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  public playShot(weaponId: WeaponId, distant = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const gainScale = distant ? 0.14 : 0.34;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    if (weaponId === 'knife') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400 * pitchJitter, now);
      filter.frequency.exponentialRampToValueAtTime(380, now + 0.14);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(filter).connect(gain).connect(this.output);
      src.start(now);
      src.stop(now + 0.16);
      return;
    }

    const isSuppressed = weaponId === 'usp_s' || weaponId === 'm4a1_s';
    const isSniper = weaponId === 'awp' || weaponId === 'ssg08';
    const isHeavy = weaponId === 'deagle' || weaponId === 'nova' || weaponId === 'ak47';

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = isSuppressed ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      (isSuppressed ? 1800 : isSniper ? 3200 : isHeavy ? 2100 : 2800) * pitchJitter,
      now,
    );
    filter.frequency.exponentialRampToValueAtTime(isSuppressed ? 600 : 220, now + (isSniper ? 0.42 : 0.16));

    const nGain = ctx.createGain();
    const vol = isSuppressed ? gainScale * 0.45 : isSniper ? gainScale * 1.35 : gainScale;
    nGain.gain.setValueAtTime(vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (isSniper ? 0.45 : 0.17));
    noise.connect(filter).connect(nGain).connect(this.output);
    noise.start(now);
    noise.stop(now + (isSniper ? 0.48 : 0.18));

    // Punchy low oscillator thump
    const osc = ctx.createOscillator();
    osc.type = isSniper ? 'sawtooth' : 'triangle';
    const startFreq = (isSniper ? 160 : isHeavy ? 145 : isSuppressed ? 240 : 190) * pitchJitter;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (isSniper ? 0.25 : 0.08));
    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(isSuppressed ? 0.08 * gainScale : 0.65 * gainScale, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + (isSniper ? 0.28 : 0.09));
    osc.connect(oGain).connect(this.output);
    osc.start(now);
    osc.stop(now + (isSniper ? 0.3 : 0.1));
  }

  public playReload() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const click = (offset: number, freq: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + offset + 0.045);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
      osc.connect(gain).connect(this.output);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    };
    click(0.05, 620);
    click(0.55, 860);
    click(0.95, 520);
  }

  public playHit(headshot: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = headshot ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1750 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 1180 : 210, now + (headshot ? 0.11 : 0.055));
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(headshot ? 0.22 : 0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (headshot ? 0.13 : 0.065));
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playGrenadeBounce() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const f = 920 + Math.random() * 240;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.6, now + 0.07);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playExplosion() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.9);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    noise.connect(filter).connect(gain).connect(this.output);
    noise.start(now);
    noise.stop(now + 1.05);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.65);
    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.45, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(oGain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  public playSmokeHiss() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1900, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    noise.connect(filter).connect(gain).connect(this.output);
    noise.start(now);
    noise.stop(now + 1.4);
  }

  public playFlashRing() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3400, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 1.25);
  }

  public playDroneLock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1480, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playDroneLaunch() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.45);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(filter).connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.55);
  }

  public playCaseTick(isGold = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = isGold ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(isGold ? 980 : 540, now);
    if (isGold) {
      osc.frequency.setValueAtTime(1320, now + 0.08);
      osc.frequency.setValueAtTime(1760, now + 0.16);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isGold ? 0.18 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGold ? 0.45 : 0.04));
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + (isGold ? 0.5 : 0.05));
  }

  public playBuyClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.06);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playKnifeInspect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(2200, now + 0.09);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playKnifeDraw(sharp = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sharp ? 920 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(sharp ? 2900 : 1850, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(sharp ? 1100 : 780, now + 0.15);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playGrenadePinPull() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1600, now);
    osc.frequency.exponentialRampToValueAtTime(3400, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(1250, now + 0.12);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    filter.Q.value = 2.5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(filter).connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playFootstep(isCrouch = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = 92 + Math.random() * 24;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.055);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isCrouch ? 0.025 : 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playBombBeep(urgency = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2600 + urgency * 700, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06 + urgency * 0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playBombPlant() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [520, 740, 1040].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.12);
      osc.connect(gain).connect(this.output);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.13);
    });
  }

  public playBombDefuse() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1180, 1520].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.22);
      osc.connect(gain).connect(this.output);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.23);
    });
  }

  public playWeaponDrop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.1);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playWeaponPickup() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.07);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.output);
    osc.start(now);
    osc.stop(now + 0.1);
  }
}

export const soundEngine = new SoundEngine();
