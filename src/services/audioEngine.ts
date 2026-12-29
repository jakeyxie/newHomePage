export interface MixerLevels {
  rain: number; // 0..100
  wind: number; // 0..100
  fire: number; // 0..100
  noise: number; // 0..100
}

/**
 * Pure offline Web Audio API ambient sound synthesizer.
 * Zero external audio assets; compatible with Chrome MV3 and iOS Safari PWA.
 * Always call start()/toggle() inside a direct user click/touch handler for iOS AudioContext unlock.
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private gains: Record<keyof MixerLevels, GainNode | null> = {
    rain: null,
    wind: null,
    fire: null,
    noise: null,
  };
  private playing = false;
  private levels: MixerLevels = { rain: 68, wind: 24, fire: 14, noise: 12 };
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;

    const ctx = new Ctor();
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.78;

    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.analyser = analyser;
    this.freqBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    // Helper: create looping noise AudioBuffer (4s stereo)
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;

    const createNoiseSource = (type: 'white' | 'pink' | 'brown' | 'crackle') => {
      const buffer = ctx.createBuffer(2, length, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let b0 = 0,
          b1 = 0,
          b2 = 0,
          b3 = 0,
          b4 = 0,
          b5 = 0,
          b6 = 0;
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          if (type === 'white') {
            data[i] = white * 0.45;
          } else if (type === 'pink') {
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.969 * b2 + white * 0.153852;
            b3 = 0.8665 * b3 + white * 0.3104856;
            b4 = 0.55 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.016898;
            data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.075;
            b6 = white * 0.115926;
          } else if (type === 'brown') {
            lastOut = (lastOut + 0.02 * white) / 1.02;
            data[i] = lastOut * 2.2;
          } else {
            // Sparse sharp pops for cozy fireplace crackle
            const spike = Math.random() > 0.9992 ? (Math.random() * 2 - 1) * 0.95 : 0;
            data[i] = spike;
          }
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start();
      return src;
    };

    // 1. Rain: layered pink/white through gentle highpass + bandpass
    const rainGain = ctx.createGain();
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 380;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 3600;
    createNoiseSource('pink').connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(rainGain);
    rainGain.connect(masterGain);
    this.gains.rain = rainGain;

    // 2. Wind: warm brown noise with slow breathing LFO sweeping lowpass filter
    const windGain = ctx.createGain();
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 360;
    windFilter.Q.value = 2.4;

    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.13;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 210;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windFilter.frequency);
    windLfo.start();

    createNoiseSource('brown').connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    this.gains.wind = windGain;

    // 3. Bonfire: deep rumble + filtered high crackles
    const fireGain = ctx.createGain();
    const fireRumbleFilter = ctx.createBiquadFilter();
    fireRumbleFilter.type = 'lowpass';
    fireRumbleFilter.frequency.value = 170;
    createNoiseSource('brown').connect(fireRumbleFilter);
    fireRumbleFilter.connect(fireGain);

    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.frequency.value = 2700;
    crackleFilter.Q.value = 1.4;
    createNoiseSource('crackle').connect(crackleFilter);
    crackleFilter.connect(fireGain);

    fireGain.connect(masterGain);
    this.gains.fire = fireGain;

    // 4. Smooth Pink/White focus noise
    const noiseGain = ctx.createGain();
    const noiseLp = ctx.createBiquadFilter();
    noiseLp.type = 'lowpass';
    noiseLp.frequency.value = 2200;
    createNoiseSource('pink').connect(noiseLp);
    noiseLp.connect(noiseGain);
    noiseGain.connect(masterGain);
    this.gains.noise = noiseGain;

    this.applyChannelGains();
    return ctx;
  }

  private applyChannelGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const scale: Record<keyof MixerLevels, number> = {
      rain: 0.72,
      wind: 0.62,
      fire: 0.85,
      noise: 0.52,
    };
    (Object.keys(this.levels) as Array<keyof MixerLevels>).forEach((k) => {
      const g = this.gains[k];
      if (g) {
        const val = Math.max(0, Math.min(100, this.levels[k])) / 100;
        g.gain.setTargetAtTime(val * val * scale[k], now, 0.08);
      }
    });
  }

  setLevels(next: MixerLevels) {
    this.levels = { ...next };
    this.applyChannelGains();
  }

  isPlaying(): boolean {
    return this.playing;
  }

  start(): boolean {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    // Must resume synchronously inside click/touch handler for iOS Safari
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    this.applyChannelGains();
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.85, now, 0.25);
    this.playing = true;
    return true;
  }

  stop() {
    if (!this.ctx || !this.masterGain) {
      this.playing = false;
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.22);
    this.playing = false;
  }

  toggle(): boolean {
    if (this.playing) {
      this.stop();
      return false;
    }
    return this.start();
  }

  /** Play a gentle warm chime when Pomodoro finishes */
  playChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.95);
    });
  }

  /** Play an iOS-inspired warm bell motif for Todo alarm reminders */
  playAlarmChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const notes = [
      { f: 659.25, t: 0 },
      { f: 880.0, t: 0.16 },
      { f: 1046.5, t: 0.34 },
      { f: 880.0, t: 0.72 },
      { f: 1046.5, t: 0.88 },
    ];
    notes.forEach(({ f, t }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, now + t);
      gain.gain.exponentialRampToValueAtTime(0.16, now + t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + 0.5);
    });
  }

  getSpectrumBars(count = 20): number[] {
    if (!this.playing || !this.analyser || !this.freqBuf) {
      return Array.from({ length: count }, () => 0.08);
    }
    this.analyser.getByteFrequencyData(this.freqBuf);
    const out: number[] = [];
    const usable = Math.min(this.freqBuf.length, 24);
    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i / count) * usable);
      const v = this.freqBuf[idx] / 255;
      out.push(Math.max(0.1, Math.min(1, v * 1.35)));
    }
    return out;
  }
}

export const audioEngine = new AmbientAudioEngine();
