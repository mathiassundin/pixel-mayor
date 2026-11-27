/* Borgmästaren – deterministisk slump och brus (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /** Seedad slumpgenerator (mulberry32). */
  BM.RNG = function (seed) {
    let a = seed >>> 0;
    const f = function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = (n) => Math.floor(f() * n);
    f.range = (lo, hi) => lo + f() * (hi - lo);
    f.pick = (arr) => arr[Math.floor(f() * arr.length)];
    f.chance = (p) => f() < p;
    return f;
  };

  /** Hash av heltalskoordinater -> [0,1). */
  BM.hash2 = function (x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((s | 0) + 1, 982451653)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };

  /** Värdebrus med fraktal summering. */
  class Noise {
    constructor(seed) {
      this.seed = seed | 0;
    }
    value(x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const u = xf * xf * (3 - 2 * xf);
      const v = yf * yf * (3 - 2 * yf);
      const s = this.seed;
      const a = BM.hash2(xi, yi, s);
      const b = BM.hash2(xi + 1, yi, s);
      const c = BM.hash2(xi, yi + 1, s);
      const d = BM.hash2(xi + 1, yi + 1, s);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    fbm(x, y, oct) {
      let sum = 0;
      let amp = 0.5;
      let freq = 1;
      let norm = 0;
      const n = oct || 4;
      for (let i = 0; i < n; i++) {
        sum += this.value(x * freq + i * 17.3, y * freq - i * 9.1) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.03;
      }
      return sum / norm;
    }
  }
  BM.Noise = Noise;
})();
