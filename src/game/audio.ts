import type { TrashCategory } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public playPickup(category: TrashCategory) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const isSoft =
      category === 'burnable' ||
      category === 'cardboard' ||
      category === 'magazine' ||
      category === 'clothes' ||
      category === 'plastic';

    if (isSoft) {
      // Short soft paper/cloth/plastic rustle burst
      const bufferSize = Math.floor(ctx.sampleRate * 0.065);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.45));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.Q.setValueAtTime(1.2, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      noise.connect(filter).connect(gain).connect(ctx.destination);
      noise.start(now);
    } else {
      // Crisp subtle metallic/glass/ceramic clink
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(860, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.05);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  }

  public playCorrect(combo: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const freq = pentatonic[Math.min(Math.max(combo - 1, 0), pentatonic.length - 1)];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.09);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);

    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(190, now);
    thump.frequency.exponentialRampToValueAtTime(90, now + 0.08);
    tGain.gain.setValueAtTime(0.1, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    thump.connect(tGain).connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.095);
  }

  public playWrong() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.linearRampToValueAtTime(145, now + 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playBagSealed() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [440, 659.25, 880, 1046.5];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public playSkillUnlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [587.33, 880, 1174.66];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playStageClear() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Bright Japanese victory arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public playStack() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.07);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playHeadlampToggle(on: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1280 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 1720 : 540, now + 0.025);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playJump() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playSprayBurst() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.12;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - (i / bufferSize) * 0.35);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2600, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.005, now + dur);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  public playRoachDefeat() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392, 659.25, 987.77];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playDoorToggle(opening: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Metallic handle latch click
    const latch = ctx.createOscillator();
    const lGain = ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(opening ? 980 : 620, now);
    latch.frequency.exponentialRampToValueAtTime(opening ? 420 : 210, now + 0.045);
    lGain.gain.setValueAtTime(0.14, now);
    lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    latch.connect(lGain).connect(ctx.destination);
    latch.start(now);
    latch.stop(now + 0.06);

    // Heavy steel door swing / creak or closing thud
    const creak = ctx.createOscillator();
    const cFilter = ctx.createBiquadFilter();
    const cGain = ctx.createGain();
    creak.type = 'sawtooth';
    cFilter.type = 'bandpass';
    cFilter.frequency.setValueAtTime(opening ? 320 : 140, now + 0.05);
    cFilter.Q.setValueAtTime(3.2, now + 0.05);
    creak.frequency.setValueAtTime(opening ? 135 : 95, now + 0.05);
    creak.frequency.linearRampToValueAtTime(opening ? 205 : 58, now + (opening ? 0.36 : 0.16));
    cGain.gain.setValueAtTime(0.08, now + 0.05);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + (opening ? 0.4 : 0.2));
    creak.connect(cFilter).connect(cGain).connect(ctx.destination);
    creak.start(now + 0.05);
    creak.stop(now + (opening ? 0.42 : 0.22));
  }

  public playRoachScuttle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.09;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      // Rapid dry scratching pulses
      const pulse = Math.sin((i / bufferSize) * Math.PI * 10) > 0 ? 1 : 0.2;
      data[i] = (Math.random() * 2 - 1) * pulse * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3600, now);
    filter.Q.setValueAtTime(2.0, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.002, now + dur);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  public playBagRustle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.085;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.Q.setValueAtTime(1.5, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.002, now + dur);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  public playBagRipOpen() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sharp plastic tear + pop
    const dur = 0.22;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.55));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.002, now + dur);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);

    const pop = ctx.createOscillator();
    const pGain = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(260, now + 0.03);
    pop.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    pGain.gain.setValueAtTime(0.16, now + 0.03);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    pop.connect(pGain).connect(ctx.destination);
    pop.start(now + 0.03);
    pop.stop(now + 0.17);
  }

  public playValuableRecovered() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [659.25, 880, 1174.66, 1567.98];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playOwnerRageGameOver() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Harsh descending dissonant alarm + angry low slam
    const freqs = [240, 226, 120];
    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.48, now + 0.65);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(900, now);
      osc.connect(filt).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.72);
    });
  }

  public playSkillActivate() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 660, 990];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.15, t + 0.14);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public playMagnetZip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.075);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playFusumaSlide() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.24;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - Math.abs((i / bufferSize) * 2 - 1));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(640, now);
    filter.Q.setValueAtTime(2.5, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.002, now + dur);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  public playToolSwap() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.045);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Wet scrub / mop / brush friction sound; dull & muffled when wrong tool is used */
  public playCleanScrub(isEffective: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.13;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isEffective ? 1450 : 420, now);
    filter.frequency.linearRampToValueAtTime(isEffective ? 2100 : 320, now + dur);
    filter.Q.setValueAtTime(isEffective ? 1.8 : 2.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isEffective ? 0.13 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.002, now + dur);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);

    if (!isEffective) {
      // Subtle dull squelch thud signaling poor effectiveness
      const thud = ctx.createOscillator();
      const tGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(140, now);
      thud.frequency.exponentialRampToValueAtTime(88, now + 0.09);
      tGain.gain.setValueAtTime(0.08, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      thud.connect(tGain).connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.11);
    }
  }

  /** Trigger detergent / bleach foam spray sound */
  public playCleanSpray(isFoamy: boolean, isEffective: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.14;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const fizz = isFoamy ? 0.75 + 0.25 * Math.sin(i * 0.22) : 1;
      data[i] = (Math.random() * 2 - 1) * fizz * (1 - (i / bufferSize) * 0.45);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = isEffective ? 'highpass' : 'bandpass';
    filter.frequency.setValueAtTime(isEffective ? (isFoamy ? 2200 : 2800) : 760, now);
    if (!isEffective) filter.Q.setValueAtTime(2.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isEffective ? 0.11 : 0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.003, now + dur);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  /** Metallic rust scraper rasp + chemical fizz */
  public playCleanScrape(isEffective: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.12;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isEffective ? 3200 : 560, now);
    filter.Q.setValueAtTime(isEffective ? 4.2 : 2.5, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isEffective ? 0.13 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.002, now + dur);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);

    if (isEffective) {
      const rasp = ctx.createOscillator();
      const rGain = ctx.createGain();
      rasp.type = 'sawtooth';
      rasp.frequency.setValueAtTime(880, now);
      rasp.frequency.linearRampToValueAtTime(1120, now + 0.08);
      rGain.gain.setValueAtTime(0.032, now);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      rasp.connect(rGain).connect(ctx.destination);
      rasp.start(now);
      rasp.stop(now + 0.095);
    }
  }

  /** Iconic bright crystalline "チン！" bell chime when a stain snaps to 100% clean! */
  public playCleanSparkleDing() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Bright Japanese sparkle bell harmonics (C7 + G7 + C8 shimmer)
    const freqs = [2093.0, 3135.96, 4186.01];
    const gains = [0.16, 0.09, 0.055];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(gains[idx], now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.62 - idx * 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.65);
    });

    // Subtle secondary high twinkle 55ms later
    const twinkle = ctx.createOscillator();
    const twGain = ctx.createGain();
    twinkle.type = 'sine';
    twinkle.frequency.setValueAtTime(2637.02, now + 0.055);
    twGain.gain.setValueAtTime(0.11, now + 0.055);
    twGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.54);
    twinkle.connect(twGain).connect(ctx.destination);
    twinkle.start(now + 0.055);
    twinkle.stop(now + 0.56);
  }

  /** Urgent warning alert for "まぜるな危険！" (Acid + Chlorine mix block) */
  public playHazardWarning() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.11].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(640, now + offset);
      osc.frequency.linearRampToValueAtTime(420, now + offset + 0.09);
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(1600, now + offset);
      gain.gain.setValueAtTime(0.14, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
      osc.connect(filt).connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.11);
    });
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
