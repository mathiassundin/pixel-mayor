/* Borgmästaren – ljus och färg ovanpå sprites: nattmörker, tända fönster, gatlyktor och färgade kartvyer (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  // Mörkret över kartan på natten. Samma färg används för marken och för alla sprites.
  const NIGHT = 'rgb(10,16,42)';
  // Fönsterljus: varmt från lampor, ibland kallare från en tv
  const WARM = [
    [255, 214, 120],
    [255, 226, 150],
    [255, 200, 105],
    [252, 232, 172]
  ];
  const TV = [188, 214, 255];

  const tints = new WeakMap();
  const lits = new WeakMap();
  const darks = new WeakMap();
  const glows = {};
  /** Mörkret delas in i steg om 0,05, så att färdigmörkade kopior kan sparas. */
  const STEPS = 20;

  BM.NightFx = {
    NIGHT: NIGHT,

    /** Bildens siluett i en enda färg. Sparas per bild och färg. */
    tinted(img, css) {
      let m = tints.get(img);
      if (!m) {
        m = new Map();
        tints.set(img, m);
      }
      let c = m.get(css);
      if (!c) {
        c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = css;
        g.fillRect(0, 0, c.width, c.height);
        m.set(css, c);
      }
      return c;
    },

    /** Mörkersteget för ett mörker 0–1. */
    level(dark) {
      return Math.round(dark * STEPS);
    },

    /**
     * En färdigmörkad kopia av en liten bild (stolpe, träd, bil, fotgängare), så att den bara behöver ritas en gång.
     * level = mörkersteg (se level).
     */
    darkened(img, level) {
      if (!level) return img;
      let m = darks.get(img);
      if (!m) {
        m = new Map();
        darks.set(img, m);
      }
      let c = m.get(level);
      if (!c) {
        c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        g.globalCompositeOperation = 'source-atop';
        g.globalAlpha = level / STEPS;
        g.fillStyle = NIGHT;
        g.fillRect(0, 0, c.width, c.height);
        m.set(level, c);
      }
      return c;
    },

    /**
     * Tända fönster i en byggnadsbild, eller null om bilden saknar fönster.
     * Fönsterglaset är markerat med alfa 254 (se Px.glass). Varje fönster tänds eller släcks för sig:
     * early = fönster som lyser på kvällen, late = de färre som fortfarande lyser mitt i natten.
     */
    lit(img) {
      if (lits.has(img)) return lits.get(img);
      const W = img.width;
      const H = img.height;
      let res = null;
      if (W > 0 && H > 0) {
        const src = img.getContext ? img.getContext('2d').getImageData(0, 0, W, H).data : null;
        if (src) res = this._extract(src, W, H);
      }
      lits.set(img, res);
      return res;
    },

    _extract(src, W, H) {
      const n = W * H;
      const label = new Int32Array(n).fill(-1);
      const glass = (i) => src[i * 4 + 3] === 254;
      let count = 0;
      const stack = [];
      // Sammanhängande glas är ett fönster
      for (let i = 0; i < n; i++) {
        if (label[i] >= 0 || !glass(i)) continue;
        label[i] = count;
        stack.push(i);
        while (stack.length) {
          const p = stack.pop();
          const x = p % W;
          const y = (p / W) | 0;
          const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1];
          for (const q of nb) {
            if (q < 0 || label[q] >= 0 || !glass(q)) continue;
            label[q] = count;
            stack.push(q);
          }
        }
        count++;
      }
      if (!count) return null;
      const salt = W * 131 + H;
      const make = (share) => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d');
        const img = g.createImageData(W, H);
        const d = img.data;
        let any = false;
        for (let i = 0; i < n; i++) {
          const l = label[i];
          if (l < 0 || BM.hash2(l, salt, 91) >= share) continue;
          const h = BM.hash2(l, salt, 92);
          const col = h < 0.1 ? TV : WARM[Math.floor(h * 40) % WARM.length];
          d[i * 4] = col[0];
          d[i * 4 + 1] = col[1];
          d[i * 4 + 2] = col[2];
          d[i * 4 + 3] = 255;
          any = true;
          // Svagt sken på fasaden runt fönstret
          const x = i % W;
          const y = (i / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const q = yy * W + xx;
            if (label[q] >= 0 || src[q * 4 + 3] < 200 || d[q * 4 + 3] > 0) continue;
            d[q * 4] = col[0];
            d[q * 4 + 1] = col[1];
            d[q * 4 + 2] = col[2];
            d[q * 4 + 3] = 64;
          }
        }
        if (!any) return null;
        g.putImageData(img, 0, 0);
        // Beskär till fönstren, så att det går fort att rita
        let x0 = W;
        let y0 = H;
        let x1 = -1;
        let y1 = -1;
        for (let i = 0; i < n; i++) {
          if (!d[i * 4 + 3]) continue;
          const x = i % W;
          const y = (i / W) | 0;
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
        const out = document.createElement('canvas');
        out.width = x1 - x0 + 1;
        out.height = y1 - y0 + 1;
        out.getContext('2d').drawImage(c, -x0, -y0);
        return { canvas: out, ox: x0, oy: y0 };
      };
      const early = make(0.62);
      if (!early) return null;
      return { early: early, late: make(0.28) || early };
    },

    /** Mjukt elliptiskt ljussken: key, bredd, höjd och färg [r, g, b, alfa i mitten]. */
    glow(key, w, h, rgba) {
      if (glows[key]) return glows[key];
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.translate(w / 2, h / 2);
      g.scale(1, h / w);
      const grd = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      const [r, gg, b, a] = rgba;
      grd.addColorStop(0, 'rgba(' + r + ',' + gg + ',' + b + ',' + a + ')');
      grd.addColorStop(0.45, 'rgba(' + r + ',' + gg + ',' + b + ',' + a * 0.45 + ')');
      grd.addColorStop(1, 'rgba(' + r + ',' + gg + ',' + b + ',0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(0, 0, w / 2, 0, Math.PI * 2);
      g.fill();
      glows[key] = c;
      return c;
    }
  };
})();
