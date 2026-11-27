/* Borgmästaren – procedurellt ljud med Web Audio API, inga externa ljudfiler (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  class SoundView {
    constructor(settings) {
      this.settings = settings;
      this.ctx = null;
      this.unlocked = false;
      this._water = null;
      this._ambientTimer = null;
      this._lastPlay = {};
    }

    /** Initieras/låses upp vid spelarens första klick eller tangenttryck. */
    unlock() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          const ctx = new AC();
          this.ctx = ctx;
          this.master = ctx.createGain();
          this.comp = ctx.createDynamicsCompressor();
          this.comp.threshold.value = -14;
          this.comp.ratio.value = 4;
          this.master.connect(this.comp);
          this.comp.connect(ctx.destination);
          this.sfx = ctx.createGain();
          this.music = ctx.createGain();
          this.sfx.connect(this.master);
          this.music.connect(this.master);
          // Brusbuffer (2 s vitt brus)
          const len = ctx.sampleRate * 2;
          this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
          const d = this.noise.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          this.applySettings();
          this.startAmbient();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        this.unlocked = true;
      } catch (e) {
        this.ctx = null;
      }
    }

    applySettings() {
      if (!this.ctx) return;
      const s = this.settings.data.sound;
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05);
      this.sfx.gain.setTargetAtTime(s.sfxVolume, t, 0.05);
      this.music.gain.setTargetAtTime(s.musicVolume * 0.55, t, 0.2);
    }

    get muted() {
      return this.settings.data.sound.muted;
    }
    toggleMute() {
      this.settings.setSound('muted', !this.settings.data.sound.muted);
      this.applySettings();
      return this.settings.data.sound.muted;
    }

    _ok(name, minGap) {
      if (!this.ctx || this.ctx.state !== 'running') return false;
      const now = this.ctx.currentTime;
      if (minGap && this._lastPlay[name] && now - this._lastPlay[name] < minGap) return false;
      this._lastPlay[name] = now;
      return true;
    }

    _tone(type, f0, f1, t0, dur, vol, dest) {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.012, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(dest || this.sfx);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
      return o;
    }

    _noise(t0, dur, vol, filterType, freq, q, freqEnd, dest) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = filterType || 'bandpass';
      f.frequency.setValueAtTime(freq || 1000, t0);
      if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
      f.Q.value = q || 1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.02, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(dest || this.sfx);
      src.start(t0, Math.random() * 1.5);
      src.stop(t0 + dur + 0.05);
    }

    /* ---------------- Ljudeffekter ---------------- */
    click() {
      if (!this._ok('click', 0.03)) return;
      const t = this.ctx.currentTime;
      this._tone('square', 900, 620, t, 0.05, 0.05);
    }
    hover() {
      if (!this._ok('hover', 0.06)) return;
      this._tone('sine', 1200, 1300, this.ctx.currentTime, 0.03, 0.015);
    }
    place() {
      if (!this._ok('place', 0.04)) return;
      const t = this.ctx.currentTime;
      this._tone('triangle', 520, 380, t, 0.07, 0.12);
      this._noise(t, 0.05, 0.05, 'highpass', 2500, 0.7);
    }
    /** Hammarslag vid bygge. */
    build() {
      if (!this._ok('build', 0.15)) return;
      const t = this.ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const tt = t + i * 0.14 + Math.random() * 0.02;
        this._noise(tt, 0.06, 0.22, 'bandpass', 1900 + Math.random() * 400, 2.5);
        this._tone('sine', 190, 90, tt, 0.1, 0.25);
        this._tone('square', 2400, 1800, tt, 0.02, 0.03);
      }
    }
    /** Dovt muller vid rivning. */
    demolish() {
      if (!this._ok('demolish', 0.2)) return;
      const t = this.ctx.currentTime;
      this._noise(t, 0.8, 0.35, 'lowpass', 700, 0.8, 110);
      this._tone('sine', 70, 38, t, 0.75, 0.35);
      this._noise(t + 0.05, 0.3, 0.12, 'bandpass', 1400, 1.5, 500);
    }
    /** Myntklirr vid månadsskifte. */
    coin() {
      if (!this._ok('coin', 0.3)) return;
      const t = this.ctx.currentTime;
      this._tone('sine', 1318, 1318, t, 0.22, 0.12);
      this._tone('sine', 1760, 1760, t + 0.08, 0.3, 0.1);
      this._tone('sine', 2637, 2637, t + 0.08, 0.15, 0.03);
    }
    error() {
      if (!this._ok('error', 0.15)) return;
      const t = this.ctx.currentTime;
      this._tone('square', 160, 120, t, 0.16, 0.06);
      this._tone('square', 120, 100, t + 0.09, 0.14, 0.05);
    }
    notify() {
      if (!this._ok('notify', 0.4)) return;
      const t = this.ctx.currentTime;
      this._tone('sine', 880, 880, t, 0.18, 0.08);
      this._tone('sine', 1175, 1175, t + 0.1, 0.26, 0.07);
    }
    warn() {
      if (!this._ok('warn', 0.6)) return;
      const t = this.ctx.currentTime;
      this._tone('triangle', 660, 660, t, 0.16, 0.1);
      this._tone('triangle', 494, 494, t + 0.17, 0.22, 0.1);
    }
    /** Sirener vid utryckning. */
    siren(duration) {
      if (!this._ok('siren', 2)) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const dur = duration || 1.6;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1800;
      for (let k = 0; k < dur / 0.4; k++) {
        o.frequency.setValueAtTime(k % 2 ? 960 : 720, t + k * 0.4);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.05);
      g.gain.setValueAtTime(0.05, t + dur - 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f);
      f.connect(g);
      g.connect(this.sfx);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    buyLand() {
      if (!this._ok('buy', 0.5)) return;
      const t = this.ctx.currentTime;
      [523, 659, 784, 1047].forEach((f, i) => this._tone('triangle', f, f, t + i * 0.09, 0.3, 0.1));
    }
    save() {
      if (!this._ok('save', 0.5)) return;
      const t = this.ctx.currentTime;
      this._tone('sine', 660, 660, t, 0.15, 0.07);
      this._tone('sine', 990, 990, t + 0.08, 0.22, 0.06);
    }
    toggle(on) {
      if (!this._ok('toggle', 0.05)) return;
      const t = this.ctx.currentTime;
      this._tone('sine', on ? 500 : 700, on ? 800 : 420, t, 0.1, 0.07);
    }

    /* ---------------- Porlande vatten i rörvyn ---------------- */
    startWater() {
      if (!this.ctx || this._water) return;
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 650;
      f.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      g.gain.setTargetAtTime(0.06, ctx.currentTime, 0.3);
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      lfo.frequency.value = 0.35;
      lfoG.gain.value = 220;
      lfo.connect(lfoG);
      lfoG.connect(f.frequency);
      src.connect(f);
      f.connect(g);
      g.connect(this.sfx);
      src.start();
      lfo.start();
      const bubbles = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        const t = this.ctx.currentTime;
        const n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const tt = t + Math.random() * 0.25;
          const f0 = 280 + Math.random() * 380;
          this._tone('sine', f0, f0 * (2 + Math.random()), tt, 0.06 + Math.random() * 0.04, 0.035);
        }
      }, 260);
      this._water = { src, g, lfo, bubbles };
    }
    stopWater() {
      if (!this._water) return;
      const w = this._water;
      this._water = null;
      clearInterval(w.bubbles);
      try {
        w.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
        w.src.stop(this.ctx.currentTime + 0.6);
        w.lfo.stop(this.ctx.currentTime + 0.6);
      } catch (e) {
        /* redan stoppad */
      }
    }

    /* ---------------- Mjukt bakgrundsljud ---------------- */
    startAmbient() {
      if (this._ambientTimer || !this.ctx) return;
      const ctx = this.ctx;
      // Filtrerad vindbädd
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;
      const g = ctx.createGain();
      g.gain.value = 0.025;
      src.connect(lp);
      lp.connect(g);
      g.connect(this.music);
      src.start();
      // Pad-ackord + fågelkvitter
      const chords = [
        [130.81, 196.0, 246.94, 329.63],
        [110.0, 164.81, 220.0, 261.63],
        [87.31, 174.61, 220.0, 261.63],
        [98.0, 146.83, 196.0, 246.94]
      ];
      let idx = 0;
      let next = ctx.currentTime + 0.5;
      let birdNext = ctx.currentTime + 6;
      const padOut = ctx.createBiquadFilter();
      padOut.type = 'lowpass';
      padOut.frequency.value = 1100;
      padOut.connect(this.music);
      const tick = () => {
        if (!this.ctx) return;
        const now = ctx.currentTime;
        while (next < now + 2) {
          const ch = chords[idx % chords.length];
          idx++;
          for (let i = 0; i < ch.length; i++) {
            const o = ctx.createOscillator();
            const og = ctx.createGain();
            o.type = i === 0 ? 'sine' : 'triangle';
            o.frequency.value = ch[i];
            o.detune.value = (Math.random() - 0.5) * 8;
            og.gain.setValueAtTime(0.0001, next);
            og.gain.exponentialRampToValueAtTime(i === 0 ? 0.05 : 0.022, next + 2.2);
            og.gain.exponentialRampToValueAtTime(0.0001, next + 7.5);
            o.connect(og);
            og.connect(padOut);
            o.start(next);
            o.stop(next + 7.6);
          }
          next += 6;
        }
        if (now > birdNext) {
          const chirps = 2 + Math.floor(Math.random() * 4);
          const base = 2600 + Math.random() * 1600;
          for (let i = 0; i < chirps; i++) {
            const tt = now + i * 0.11;
            this._tone('sine', base, base * (1.15 + Math.random() * 0.2), tt, 0.07, 0.012, this.music);
          }
          birdNext = now + 7 + Math.random() * 14;
        }
      };
      this._ambientTimer = setInterval(tick, 700);
      tick();
    }
  }

  BM.SoundView = SoundView;
})();
