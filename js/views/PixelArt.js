/* Borgmästaren – pixel art-motor: pixelbuffert, färger, dithering och isometriska ytor (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

  const hexCache = new Map();

  const Px = {
    /** Hexfärg -> [r, g, b]. Resultatet sparas och delas mellan alla anrop, så ändra aldrig i listan. */
    hex(h) {
      let c = hexCache.get(h);
      if (!c) {
        const s = h.replace('#', '');
        c = [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
        hexCache.set(h, c);
      }
      return c;
    },
    pack(r, g, b, a) {
      r = r < 0 ? 0 : r > 255 ? 255 : r | 0;
      g = g < 0 ? 0 : g > 255 ? 255 : g | 0;
      b = b < 0 ? 0 : b > 255 ? 255 : b | 0;
      a = a == null ? 255 : a < 0 ? 0 : a > 255 ? 255 : a | 0;
      return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
    },
    unpack(c) {
      return [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) & 255];
    },
    /**
     * Markerar en färg som fönsterglas: alfa 254 i stället för 255. Det syns inte, men nattljuset
     * hittar fönstren i den färdiga bilden och tänder dem på kvällen (se BM.NightFx).
     */
    glass(c) {
      return ((c & 0x00ffffff) | 0xfe000000) >>> 0;
    },
    /** Hex eller [r,g,b] -> packad färg med ljusfaktor f. */
    col(c, f) {
      const a = typeof c === 'string' ? Px.hex(c) : c;
      const k = f == null ? 1 : f;
      if (k <= 1) return Px.pack(a[0] * k, a[1] * k, a[2] * k);
      const t = k - 1;
      return Px.pack(a[0] + (255 - a[0]) * t, a[1] + (255 - a[1]) * t, a[2] + (255 - a[2]) * t);
    },
    rgb(c, f) {
      return Px.unpack(Px.col(c, f));
    },
    mix(a, b, t) {
      const A = typeof a === 'string' ? Px.hex(a) : a;
      const B = typeof b === 'string' ? Px.hex(b) : b;
      return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    },
    bayer(x, y) {
      return BAYER[((y & 3) << 2) | (x & 3)];
    },
    /** Ordnad dithering mellan två packade färger. */
    dither(c1, c2, t, x, y) {
      return t > Px.bayer(x, y) ? c2 : c1;
    },
    /** Mjuk skuggning: ljusfaktor med dithering till närmaste 4 % steg. */
    shadeD(base, f, x, y) {
      const q = 0.05;
      const lo = Math.floor(f / q) * q;
      const t = (f - lo) / q;
      return Px.col(base, t > Px.bayer(x, y) ? lo + q : lo);
    },
    css(c, a) {
      const r = typeof c === 'string' ? Px.hex(c) : c;
      return 'rgba(' + (r[0] | 0) + ',' + (r[1] | 0) + ',' + (r[2] | 0) + ',' + (a == null ? 1 : a) + ')';
    }
  };
  BM.Px = Px;

  /**
   * Genereringsläge för sprites: season = 'summer' | 'autumn' | 'winter', snow = snö på tak och mark.
   * SpriteCache bygger byggnaderna en gång per läge vid uppstart (årstidsvarianter).
   */
  Px.MODE = { season: 'summer', snow: false, noGhost: false };
  Px.SNOW = Px.hex('#e9eff6');
  Px.SNOW_SHADE = Px.hex('#c9d6e4');
  /** Snöyta med mjuk blåaktig skuggning och glitter. */
  Px.snowAt = function (f, px, py) {
    if (((px * 7 + py * 13) % 37) === 0) return Px.col('#ffffff');
    return Px.shadeD(Px.mix(Px.SNOW_SHADE, Px.SNOW, BM.clamp((f - 0.7) / 0.45, 0, 1)), 0.97 + (f - 0.9) * 0.15, px, py);
  };

  /* ============================ PixelBuffer ============================ */
  class PixelBuffer {
    constructor(w, h) {
      this.w = Math.max(1, Math.ceil(w));
      this.h = Math.max(1, Math.ceil(h));
      this.data = new Uint32Array(this.w * this.h);
    }
    set(x, y, c) {
      x |= 0;
      y |= 0;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h || c == null) return;
      const a = c >>> 24;
      // 254 = fönsterglas (se Px.glass), som är lika ogenomskinligt som 255
      if (a >= 254) this.data[y * this.w + x] = c;
      else if (a > 0) this.blend(x, y, c);
    }
    get(x, y) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
      return this.data[y * this.w + x];
    }
    blend(x, y, c) {
      const i = y * this.w + x;
      const d = this.data[i];
      const sa = (c >>> 24) / 255;
      const da = (d >>> 24) / 255;
      const oa = sa + da * (1 - sa);
      if (oa <= 0) return;
      const mixc = (s, dd) => (s * sa + dd * da * (1 - sa)) / oa;
      // Alfa 254 är reserverat för fönsterglas
      const a = Math.round(oa * 255);
      this.data[i] = Px.pack(mixc(c & 255, d & 255), mixc((c >>> 8) & 255, (d >>> 8) & 255), mixc((c >>> 16) & 255, (d >>> 16) & 255), a === 254 ? 253 : a);
    }
    fillRect(x, y, w, h, c) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
    }
    /**
     * Fyller ett parallellogram P + u*A + v*B (u,v i [0,1]) pixel för pixel.
     * shader(u, v, px, py) -> packad färg eller null.
     */
    face(P, A, B, shader) {
      const det = A[0] * B[1] - A[1] * B[0];
      if (Math.abs(det) < 1e-6) return;
      const xs = [P[0], P[0] + A[0], P[0] + B[0], P[0] + A[0] + B[0]];
      const ys = [P[1], P[1] + A[1], P[1] + B[1], P[1] + A[1] + B[1]];
      const x0 = Math.max(0, Math.floor(Math.min.apply(null, xs)));
      const x1 = Math.min(this.w - 1, Math.ceil(Math.max.apply(null, xs)));
      const y0 = Math.max(0, Math.floor(Math.min.apply(null, ys)));
      const y1 = Math.min(this.h - 1, Math.ceil(Math.max.apply(null, ys)));
      const e = 0.001;
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const dx = px + 0.5 - P[0];
          const dy = py + 0.5 - P[1];
          const u = (dx * B[1] - dy * B[0]) / det;
          const v = (A[0] * dy - A[1] * dx) / det;
          if (u < -e || u > 1 + e || v < -e || v > 1 + e) continue;
          const c = shader(u < 0 ? 0 : u > 1 ? 1 : u, v < 0 ? 0 : v > 1 ? 1 : v, px, py);
          if (c != null) this.set(px, py, c);
        }
      }
    }
    /** Fylld cirkel/ellips med shader(dx, dy, px, py) där dx,dy i [-1,1]. */
    ellipse(cx, cy, rx, ry, shader) {
      for (let py = Math.floor(cy - ry); py <= Math.ceil(cy + ry); py++) {
        for (let px = Math.floor(cx - rx); px <= Math.ceil(cx + rx); px++) {
          const dx = (px + 0.5 - cx) / rx;
          const dy = (py + 0.5 - cy) / ry;
          if (dx * dx + dy * dy > 1) continue;
          const c = typeof shader === 'function' ? shader(dx, dy, px, py) : shader;
          if (c != null) this.set(px, py, c);
        }
      }
    }
    line(x0, y0, x1, y1, c) {
      x0 = Math.round(x0);
      y0 = Math.round(y0);
      x1 = Math.round(x1);
      y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0);
      const dy = -Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (let guard = 0; guard < 2000; guard++) {
        this.set(x0, y0, typeof c === 'function' ? c(x0, y0) : c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) {
          err += dy;
          x0 += sx;
        }
        if (e2 <= dx) {
          err += dx;
          y0 += sy;
        }
      }
    }
    /** Mörk pixelkontur runt alla helt ogenomskinliga pixlar. */
    outline(factor, alpha) {
      const f = factor == null ? 0.42 : factor;
      const src = this.data.slice();
      const W = this.w;
      const H = this.h;
      const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && src[y * W + x] >>> 24 >= 254;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (solid(x, y)) continue;
          let n = 0;
          if (solid(x - 1, y)) n = src[y * W + x - 1];
          else if (solid(x + 1, y)) n = src[y * W + x + 1];
          else if (solid(x, y - 1)) n = src[(y - 1) * W + x];
          else if (solid(x, y + 1)) n = src[(y + 1) * W + x];
          if (n) {
            const c = Px.unpack(n);
            this.data[y * W + x] = Px.pack(c[0] * f * 0.8 + 8, c[1] * f * 0.8 + 6, c[2] * f + 12, alpha || 255);
          }
        }
      }
    }
    toCanvas() {
      const cv = document.createElement('canvas');
      cv.width = this.w;
      cv.height = this.h;
      const ctx = cv.getContext('2d');
      const img = ctx.createImageData(this.w, this.h);
      new Uint32Array(img.data.buffer).set(this.data);
      ctx.putImageData(img, 0, 0);
      return cv;
    }
    /** Skapar en spöksiluett (för underjordisk vy) av bufferten. */
    ghost(rgb, aFill, aEdge) {
      const g = new PixelBuffer(this.w, this.h);
      const W = this.w;
      const H = this.h;
      const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && this.data[y * W + x] >>> 24 > 200;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (!solid(x, y)) continue;
          const edge = !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1);
          const c = Px.unpack(this.data[y * W + x]);
          const lum = (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) / 255;
          const k = edge ? 1.0 : 0.55 + lum * 0.45;
          g.data[y * W + x] = Px.pack(rgb[0] * k, rgb[1] * k, rgb[2] * k, edge ? aEdge : aFill * (0.7 + lum * 0.5));
        }
      }
      return g;
    }
  }
  BM.PixelBuffer = PixelBuffer;

  /* ============================ IsoSprite ============================ */
  /**
   * Isometrisk sprite-byggare. Fotavtryck w×h rutor, top = extra höjd ovanför i pixlar.
   * Koordinater: (x, y) i rutor relativt fotavtryckets övre hörn, z i pixlar uppåt.
   */
  class IsoSprite {
    constructor(w, h, top, padR, padB) {
      this.fw = w;
      this.fh = h;
      this.padR = padR == null ? 8 : padR;
      this.padB = padB == null ? 5 : padB;
      this.top = top;
      this.ox = h * 16;
      this.oy = top;
      this.buf = new PixelBuffer((w + h) * 16 + this.padR, (w + h) * 8 + top + this.padB);
    }
    p(x, y, z) {
      return [(x - y) * 16 + this.ox, (x + y) * 8 - (z || 0) + this.oy];
    }
    sub(a, b) {
      return [a[0] - b[0], a[1] - b[1]];
    }
    /** Vägg längs x-axeln vid y = y1 (vänstervänd, ljus). */
    wallL(x0, x1, y1, z0, z1, shader) {
      const P = this.p(x0, y1, z1);
      const A = this.sub(this.p(x1, y1, z1), P);
      const B = this.sub(this.p(x0, y1, z0), P);
      const len = (x1 - x0) * 16;
      const H = z1 - z0;
      this.buf.face(P, A, B, (u, v, px, py) => shader(u * len, (1 - v) * H, len, H, px, py, 'L'));
    }
    /** Vägg längs y-axeln vid x = x1 (högervänd, mörkare). */
    wallR(y0, y1, x1, z0, z1, shader) {
      const P = this.p(x1, y1, z1);
      const A = this.sub(this.p(x1, y0, z1), P);
      const B = this.sub(this.p(x1, y1, z0), P);
      const len = (y1 - y0) * 16;
      const H = z1 - z0;
      this.buf.face(P, A, B, (u, v, px, py) => shader(u * len, (1 - v) * H, len, H, px, py, 'R'));
    }
    /** Horisontell yta på höjd z. shader(u*lenX, v*lenY, lenX, lenY, px, py). */
    flat(x0, y0, x1, y1, z, shader) {
      const P = this.p(x0, y0, z);
      const A = this.sub(this.p(x1, y0, z), P);
      const B = this.sub(this.p(x0, y1, z), P);
      const lx = (x1 - x0) * 16;
      const ly = (y1 - y0) * 16;
      this.buf.face(P, A, B, (u, v, px, py) => shader(u * lx, v * ly, lx, ly, px, py));
    }
    box(x0, y0, x1, y1, z0, z1, sh) {
      if (sh.left) this.wallL(x0, x1, y1, z0, z1, sh.left);
      if (sh.right) this.wallR(y0, y1, x1, z0, z1, sh.right);
      if (sh.top) this.flat(x0, y0, x1, y1, z1, sh.top);
    }
    /** Kastad skugga på marken åt höger (+x). */
    shadow(x0, y0, x1, y1, height, alpha) {
      const off = Math.min(0.55, height / 46);
      const c = Px.pack(10, 20, 30, alpha || 70);
      const P = this.p(x0 + 0.05, y0 + 0.05, 0);
      const A = this.sub(this.p(x1 + off, y0 + 0.05, 0), P);
      const B = this.sub(this.p(x0 + 0.05, y1 + off * 0.35, 0), P);
      this.buf.face(P, A, B, () => c);
    }
    /** Sadeltak med nock längs x-axeln. */
    gableX(x0, y0, x1, y1, zt, rise, ov, roofSh, gableSh) {
      const ym = (y0 + y1) / 2;
      const zr = zt + rise;
      // Gavelröstet på högersidan
      if (gableSh) {
        const P = this.p(x1, y1, zt);
        const A = this.sub(this.p(x1, y0, zt), P);
        const B = [0, -rise];
        const len = (y1 - y0) * 16;
        this.buf.face(P, A, B, (u, v, px, py) => {
          if (v > 1 - Math.abs(2 * u - 1)) return null;
          return gableSh(u * len, v * rise, len, rise, px, py, 'R');
        });
      }
      // Bakre takfall
      let P = this.p(x0 - ov, y0 - ov, zt);
      let A = this.sub(this.p(x1 + ov, y0 - ov, zt), P);
      let B = this.sub(this.p(x0 - ov, ym, zr), P);
      let lenB = Math.hypot(B[0], B[1]);
      this.buf.face(P, A, B, (u, v, px, py) => roofSh(u, 1 - v, lenB, px, py, 'back'));
      // Främre takfall
      P = this.p(x0 - ov, ym, zr);
      A = this.sub(this.p(x1 + ov, ym, zr), P);
      B = this.sub(this.p(x0 - ov, y1 + ov, zt), P);
      lenB = Math.hypot(B[0], B[1]);
      this.buf.face(P, A, B, (u, v, px, py) => roofSh(u, v, lenB, px, py, 'front'));
    }
    /** Sadeltak med nock längs y-axeln (gavel mot vänster/framåt). */
    gableY(x0, y0, x1, y1, zt, rise, ov, roofSh, gableSh) {
      const xm = (x0 + x1) / 2;
      const zr = zt + rise;
      if (gableSh) {
        const P = this.p(x0, y1, zt);
        const A = this.sub(this.p(x1, y1, zt), P);
        const B = [0, -rise];
        const len = (x1 - x0) * 16;
        this.buf.face(P, A, B, (u, v, px, py) => {
          if (v > 1 - Math.abs(2 * u - 1)) return null;
          return gableSh(u * len, v * rise, len, rise, px, py, 'L');
        });
      }
      // Vänster takfall (mot -x)
      let P = this.p(x0 - ov, y0 - ov, zt);
      let A = this.sub(this.p(xm, y0 - ov, zr), P);
      let B = this.sub(this.p(x0 - ov, y1 + ov, zt), P);
      let lenA = Math.hypot(A[0], A[1]);
      this.buf.face(P, A, B, (u, v, px, py) => roofSh(v, 1 - u, lenA, px, py, 'back'));
      // Höger takfall (mot +x)
      P = this.p(xm, y0 - ov, zr);
      A = this.sub(this.p(x1 + ov, y0 - ov, zt), P);
      B = this.sub(this.p(xm, y1 + ov, zr), P);
      lenA = Math.hypot(A[0], A[1]);
      this.buf.face(P, A, B, (u, v, px, py) => roofSh(v, u, lenA, px, py, 'side'));
    }
    /** Vertikal cylinder centrerad i (cx, cy) med radie r pixlar. */
    cylinder(cx, cy, r, z0, z1, colFn) {
      const c = this.p(cx, cy, 0);
      const ry = r / 2;
      for (let dx = -r; dx <= r; dx++) {
        const t = dx / r;
        const ey = ry * Math.sqrt(Math.max(0, 1 - t * t));
        const yTop = c[1] - z1 - ey;
        const yBot = c[1] - z0 + ey;
        for (let y = Math.floor(yTop); y <= Math.ceil(yBot); y++) {
          const h = (c[1] - z0 + ey - y) / Math.max(1, z1 - z0);
          const col = colFn(t, h, c[0] + dx, y, false);
          if (col != null) this.buf.set(c[0] + dx, y, col);
        }
      }
      // Topp-ellips
      this.buf.ellipse(c[0] + 0.5, c[1] - z1 + 0.5, r + 0.5, ry + 0.5, (dx, dy, px, py) => colFn(dx, dy, px, py, true));
    }
    /** Kon (t.ex. tak på vattentorn). */
    cone(cx, cy, r, z0, h, colFn) {
      const steps = Math.ceil(h);
      for (let k = 0; k <= steps; k++) {
        const rr = r * (1 - k / steps);
        const c = this.p(cx, cy, z0 + k);
        this.buf.ellipse(c[0] + 0.5, c[1] + 0.5, Math.max(0.6, rr + 0.5), Math.max(0.4, rr / 2 + 0.5), (dx, dy, px, py) => colFn(dx, dy, k / steps, px, py));
      }
    }
    line3(a, b, c) {
      const A = this.p(a[0], a[1], a[2]);
      const B = this.p(b[0], b[1], b[2]);
      this.buf.line(A[0], A[1], B[0], B[1], c);
    }
    finish(outline) {
      if (outline !== false) this.buf.outline();
      return { canvas: this.buf.toCanvas(), ax: this.ox, ay: this.oy, buf: this.buf };
    }
  }
  BM.IsoSprite = IsoSprite;

  /* ============================ Materialshaders ============================ */
  const LIGHT = { L: 0.94, R: 0.7 };
  const colCache = new Map();
  function autoCols(len, ww, gap, margin) {
    const key = len.toFixed(2) + '|' + ww + '|' + gap + '|' + margin;
    let c = colCache.get(key);
    if (c) return c;
    c = [];
    const per = ww + gap;
    const n = Math.max(0, Math.floor((len - margin * 2 + gap) / per));
    const used = n * per - gap;
    const start = (len - used) / 2;
    for (let k = 0; k < n; k++) c.push(Math.round(start + k * per));
    colCache.set(key, c);
    return c;
  }

  /**
   * Väggshader-fabrik. opts:
   * base, trim, planks, bricks, corrugated, glassGrid,
   * windows: { rows:[z...], w, h, gap, margin, frame, glass },
   * door: { at: 'mid'|number, w, h, color, side:'L'|'R'|'both' },
   * band: { z, h, color }, shop: { z, h, glass, frame }
   */
  Px.wall = function (opts) {
    const base = Px.hex(opts.base);
    const trim = opts.trim ? Px.hex(opts.trim) : null;
    const frame = Px.hex((opts.windows && opts.windows.frame) || '#efe9da');
    const glass = Px.hex((opts.windows && opts.windows.glass) || '#3d5f86');
    const glassHi = Px.mix(glass, [200, 230, 255], 0.55);
    return function (s, t, len, H, px, py, side) {
      let f = LIGHT[side] * (0.9 + 0.12 * (t / Math.max(1, H)));
      if (t < 1.2) f *= 0.82;
      const si = Math.floor(s);
      const ti = Math.floor(t);
      // Dörr
      if (opts.door && (opts.door.side || 'L') === side) {
        const dw = opts.door.w || 3;
        const dh = opts.door.h || 6;
        const at = opts.door.at === 'mid' || opts.door.at == null ? Math.floor(len / 2 - dw / 2) : opts.door.at;
        if (si >= at && si < at + dw && t < dh) {
          const dc = Px.hex(opts.door.color || '#5a3a24');
          if (si === at || si === at + dw - 1 || ti === dh - 1) return Px.col(Px.mix(dc, [255, 255, 255], 0.35), LIGHT[side]);
          return Px.col(dc, LIGHT[side] * (ti === Math.floor(dh / 2) && si === at + dw - 2 ? 1.6 : 1));
        }
      }
      // Skyltfönster (butik)
      if (opts.shop && t >= opts.shop.z && t < opts.shop.z + opts.shop.h && s > 1.5 && s < len - 1.5) {
        const sg = Px.hex(opts.shop.glass || '#6fa8c8');
        if (ti === opts.shop.z || si % 6 === 0) return Px.col(opts.shop.frame || '#3a3030', LIGHT[side]);
        const hi = (si + ti) % 7 === 0 ? 1.35 : 1;
        return Px.glass(Px.col(sg, LIGHT[side] * hi));
      }
      // Band / skylt
      if (opts.band && t >= opts.band.z && t < opts.band.z + opts.band.h) {
        const bc = Px.hex(opts.band.color);
        if (opts.band.text && ti === opts.band.z + 1 && si > 2 && si < len - 3 && (si * 7) % 3 !== 0) return Px.col('#fff7e0', 1);
        return Px.col(bc, LIGHT[side]);
      }
      // Hörnlister
      if (trim && (s < 1 || s > len - 1)) return Px.col(trim, LIGHT[side]);
      // Fönster
      if (opts.windows && (!opts.windows.side || opts.windows.side === side)) {
        const W = opts.windows;
        const ww = W.w || 3;
        const wh = W.h || 4;
        const cols = W.cols || autoCols(len, ww, W.gap || 3, W.margin == null ? 2 : W.margin);
        for (let ri = 0; ri < W.rows.length; ri++) {
          const r = W.rows[ri];
          if (t < r || t >= r + wh) continue;
          for (let k = 0; k < cols.length; k++) {
            const c0 = cols[k];
            if (s < c0 || s >= c0 + ww || c0 + ww > len + 0.01) continue;
            const ls = s - c0;
            const lt = t - r;
            if (lt >= wh - 1) return Px.col(frame, LIGHT[side]);
            if (lt < 1 && W.lintel !== false) return Px.col(frame, LIGHT[side] * 1.04);
            if (ls < 1) return Px.glass(Px.col(glassHi, LIGHT[side]));
            return Px.glass(Px.col(W.lit && (k + ri) % 3 === 0 ? '#f6d77a' : glass, LIGHT[side] * (lt > wh / 2 ? 0.88 : 1.05)));
          }
        }
      }
      // Ytstruktur
      if (opts.planks && ti % 3 === 0) f *= 0.88;
      if (opts.bricks) {
        const row = Math.floor(t / 2);
        const off = row % 2 ? 2 : 0;
        if (ti % 2 === 0 || (si + off) % 4 === 0) f *= 0.86;
        if (((si * 13 + ti * 7) % 11) === 0) f *= 1.08;
      }
      if (opts.corrugated && si % 2 === 0) f *= 0.87;
      if (opts.glassGrid) {
        if (si % 4 === 0 || ti % 6 === 0) return Px.col(opts.glassGrid, LIGHT[side]);
        const refl = ((si + ti) % 9) < 2 ? 1.25 : 1;
        return Px.glass(Px.shadeD(base, f * refl, px, py));
      }
      return Px.shadeD(base, f, px, py);
    };
  };

  /** Takshader: tegelrader längs takfallet. */
  Px.roof = function (hex, opts) {
    const base = Px.hex(hex);
    const o = opts || {};
    const snow = Px.MODE.snow && !o.noSnow;
    return function (u, v, lenB, px, py, part) {
      let f = part === 'back' ? 1.08 : part === 'side' ? 0.72 : 0.95;
      const d = v * lenB; // avstånd från nock
      if (snow) {
        // Snötäckt tak: takfoten och nocken syns svagt genom snön
        if (d > lenB - 1) return Px.col(base, f * 0.75);
        if (Math.floor(d) % 4 === 3) f *= 0.95;
        return Px.snowAt(f, px, py);
      }
      if (!o.flatMetal) {
        if (Math.floor(d) % 3 === 2) f *= 0.82;
        if (((px * 5 + py * 3) % 13) === 0) f *= 1.1;
      } else if (px % 3 === 0) f *= 0.9;
      if (d < 1) f *= 1.18; // nockhöjdpunkt
      if (d > lenB - 1) f *= 0.7; // takfot
      return Px.shadeD(base, f, px, py);
    };
  };

  /** Plan takyta med kant (för platta tak). */
  Px.flatRoof = function (hex, rimHex, rim) {
    const base = Px.hex(hex);
    const rimc = Px.hex(rimHex || hex);
    const r = rim == null ? 1.5 : rim;
    const snow = Px.MODE.snow;
    return function (s, t, lx, ly, px, py) {
      if (s < r || t < r || s > lx - r || t > ly - r) return Px.col(rimc, 1.12);
      if (snow) return Px.snowAt(1 - (t / ly) * 0.12, px, py);
      let f = 1;
      if (((px * 7 + py * 11) % 9) === 0) f = 0.9;
      return Px.shadeD(base, f, px, py);
    };
  };

  Px.solid = function (hex, f) {
    const c = Px.col(hex, f == null ? 1 : f);
    return () => c;
  };
  Px.LIGHT = LIGHT;

  /* ============================ Pixelikoner ============================ */
  const PAL = {
    k: '#1b1a24',
    w: '#ffffff',
    W: '#e6e2d6',
    y: '#ffd23f',
    Y: '#f2a81d',
    o: '#e8772e',
    r: '#e04436',
    R: '#9b2a22',
    b: '#3c95e0',
    B: '#1f5fa8',
    c: '#9fd8ff',
    g: '#5bc04a',
    G: '#2f7d32',
    n: '#8a5a35',
    N: '#5b3a22',
    e: '#8a8f99',
    E: '#55595f',
    l: '#c9ccd2',
    p: '#f08cb0',
    v: '#9a6ad8'
  };

  const ICONS = {
    play: ['............', '...kk.......', '...kyk......', '...kyyk.....', '...kyyyk....', '...kyyyyk...', '...kyyyyk...', '...kyyyk....', '...kyyk.....', '...kyk......', '...kk.......', '............'],
    pause: ['............', '..kkk..kkk..', '..kwk..kwk..', '..kwk..kwk..', '..kwk..kwk..', '..kwk..kwk..', '..kwk..kwk..', '..kwk..kwk..', '..kwk..kwk..', '..kwk..kwk..', '..kkk..kkk..', '............'],
    bell: ['.....kk.....', '....kyyk....', '...kyyyyk...', '..kyyyyyyk..', '..kyyyyyyk..', '..kyyyyyyk..', '..kyyyyyyk..', '.kyyyyyyyyk.', 'kYYYYYYYYYYk', '.kkkkkkkkkk.', '....kYYk....', '.....kk.....'],
    sound: ['............', '.....k......', '....kk...k..', '..kkwk..k.k.', '.kwwwk.k..k.', '.kwwwk.k..k.', '.kwwwk.k..k.', '.kwwwk.k..k.', '..kkwk..k.k.', '....kk...k..', '.....k......', '............'],
    mute: ['............', '.....k......', '....kk......', '..kkwk......', '.kwwwk.r...r', '.kwwwk..r.r.', '.kwwwk...r..', '.kwwwk..r.r.', '..kkwk.r...r', '....kk......', '.....k......', '............'],
    gear: ['.....kk.....', '..k.kllk.k..', '.klkkllkklk.', '..klllllllk.', '.kllkkkkllk.', 'kllk....kllk', 'kllk....kllk', '.kllkkkkllk.', '..kllllllk..', '.klkkllkklk.', '..k.kllk.k..', '.....kk.....'],
    cat_service: ['........kkk.', '.......kllk.', '.......klk..', '......kllk.k', '.....kllllkk', '....klllllk.', '...klllkkk..', '..klllk.....', '.klllk......', 'klllk.......', 'kllk........', '.kk.........'],
    cat_edu: ['.....kk.....', '....krrk....', '...krrrrk...', '..krrrrrrk..', '.kkkkkkkkkk.', '.kWWWWWWWWk.', '.kWbWkkWbWk.', '.kWWWknWWWk.', '.kWbWknWbWk.', '.kWWWknWWWk.', 'kkkkkkkkkkkk', '............'],
    district: ['kkkkkkkkkkkk', 'koooookbbbbk', 'koooookbbbbk', 'koooookbbbbk', 'kooookkkbbbk', 'kkkkkvvvkkkk', 'kgggkvvvvvvk', 'kgggkvvvvvvk', 'kgggkvvvvvvk', 'kgggkkvvvvvk', 'kggggkvvvvvk', 'kkkkkkkkkkkk'],
    eraser: ['............', '.......kkk..', '......kpppk.', '.....kppppkk', '....kppppkWk', '...kppppkWWk', '..kWWWkkWWk.', '.kWWWWWkWk..', '.kWWWWWWk...', '..kWWWWk....', '...kkkk.....', '............'],
    chart: ['............', 'k...........', 'k........gg.', 'k........gg.', 'k....yy..gg.', 'k....yy..gg.', 'k.bb.yy..gg.', 'k.bb.yy..gg.', 'k.bb.yy..gg.', 'k.bb.yy..gg.', 'kkkkkkkkkkkk', '............'],
    lock: ['............', '....kkkk....', '...k....k...', '...k....k...', '...k....k...', '.kkkkkkkkkk.', '.kyyyyyyyyk.', '.kyyykkyyyk.', '.kyyykkyyyk.', '.kyyyyyyyyk.', '.kkkkkkkkkk.', '............'],
    export: ['.....kk.....', '....kyyk....', '....kyyk....', '....kyyk....', '.kk.kyyk.kk.', '.kyykyykyyk.', '..kyyyyyyk..', '...kyyyyk...', 'kk..kyyk..kk', 'kWk..kk..kWk', 'kWWkkkkkkWWk', 'kkkkkkkkkkkk'],
    save: ['kkkkkkkkkkk.', 'kbbkwwwwkbbk', 'kbbkwwwwkbbk', 'kbbkwwwwkbbk', 'kbbkkkkkkbbk', 'kbbbbbbbbbbk', 'kbbwwwwwwbbk', 'kbbwkkkkwbbk', 'kbbwwwwwwbbk', 'kbbwkkkkwbbk', 'kbbwwwwwwbbk', 'kkkkkkkkkkkk'],
    exit: ['kkkkkkk.....', 'krrrrrk.....', 'krrrrrk..k..', 'krrrrrk..kk.', 'krrrkkkkkwwk', 'krrrkwwwwwwk', 'krrrkwwwwwwk', 'krrrkkkkkwwk', 'krrrrrk..kk.', 'krrrrrk..k..', 'krrrrrk.....', 'kkkkkkk.....'],
    bolt: ['.......kk...', '......kyk...', '.....kyyk...', '....kyyk....', '...kyyk.....', '..kyyyyyyk..', '..kkkyyyk...', '....kyyk....', '...kyyk.....', '...kyk......', '..kyk.......', '..kk........'],
    bolt_warn: ['.......kk...', '......kyk...', '.....kyyk...', '....kyyk....', '...kyyk.....', '..kyyyyyyk..', '..kkkyyyk...', '....kyyk....', '...kyyk.....', '...kyk..rr..', '..kyk..rwwr.', '..kk...rrrr.'],
    drop: ['.....kk.....', '.....kbk....', '....kbbk....', '....kbbbk...', '...kbcbbk...', '...kbcbbbk..', '..kbcbbbbk..', '..kbcbbbbk..', '..kbbbbbbk..', '...kbbbbk...', '....kkkk....', '............'],
    leak: ['.....kk.....', '....kbbk....', '...kbcbbk...', '...kbbbbk...', '....kkkk....', '..b......b..', '.b..kkkk..b.', '...kbbbbk...', 'kkkbbbbbbkkk', 'keeeeeeeeeek', 'kkkkkkkkkkkk', '............'],
    layers: ['............', '.....kk.....', '...kkbbkk...', '.kkbbbbbbkk.', 'kbbbbbbbbbbk', '.kkbbbbbbkk.', 'k..kkbbkk..k', 'kkk..kk..kkk', '.kkkk..kkkk.', '...kkkkkk...', '.....kk.....', '............'],
    warn: ['.....kk.....', '....kyyk....', '....kyyk....', '...kyykyk...', '...kykkyk...', '..kyykkyyk..', '..kyykkyyk..', '.kyyykkyyyk.', '.kyyyyyyyyk.', 'kyyyykkyyyyk', 'kyyyyyyyyyyk', 'kkkkkkkkkkkk'],
    smile: ['....kkkk....', '..kkggggkk..', '.kggggggggk.', '.kggkggkggk.', 'kgggkggkgggk', 'kggggggggggk', 'kggggggggggk', 'kggkggggkggk', '.kggkkkkggk.', '.kggggggggk.', '..kkggggkk..', '....kkkk....'],
    coin: ['....kkkk....', '..kkyyyykk..', '.kyyYYYYyyk.', '.kyYyyyyYyk.', 'kyYyykkyyYyk', 'kyYykyyyyYyk', 'kyYyykkyyYyk', 'kyYyyyykyYyk', '.kyYykkyYyk.', '.kyyYYYYyyk.', '..kkyyyykk..', '....kkkk....'],
    fire: ['.....k......', '....kok.....', '....kook....', '...kooyok...', '..kooyyok.k.', '..koyyyyokok', '.kooyyyyyook', '.koyywwyyyok', '.koyywwwyyok', '..koyyyyyok.', '...kooooook.', '....kkkkkk..'],
    crime: ['....kkkk....', '...kBBBBk...', '..kBByyBBk..', '..kkkkkkkk..', '...kllllk...', '...klkklk...', '...kllllk...', '....kkkk....', '..kBBBBBBk..', '.kBBByyBBBk.', '.kBBBBBBBBk.', '.kkkkkkkkkk.'],
    trash: ['....kkkk....', '.kkkkeekkkk.', '.keeeeeeeek.', '.kkkkkkkkkk.', '..klelelek..', '..klelelek..', '..klelelek..', '..klelelek..', '..klelelek..', '..klelelek..', '..kkkkkkkk..', '............'],
    leaf: ['.........kk.', '......kkkgk.', '....kkggggk.', '...kgggoggk.', '..kggoogggk.', '..kgoogggk..', '.kgooggggk..', '.kgoggggk...', '.kggggkk....', 'kkkkkk......', 'k...........', '............'],
    snow: ['.....kk.....', '..k..cc..k..', '...kkcckk...', '.k..kcck..k.', '..kkkcckkk..', 'kcccccccccck', 'kcccccccccck', '..kkkcckkk..', '.k..kcck..k.', '...kkcckk...', '..k..cc..k..', '.....kk.....'],
    school: ['.....kk.....', '....krrk....', '...krrrrk...', '..krrrrrrk..', '.kkkkkkkkkk.', '.kWWWWWWWWk.', '.kWbWkkWbWk.', '.kWWWknWWWk.', '.kWbWknWbWk.', '.kWWWknWWWk.', 'kkkkkkkkkkkk', '............'],
    star: ['.....kk.....', '.....yk.....', '....kyyk....', '....kyyk....', 'kkkkyyyykkkk', 'kyyyyyyyyyyk', '.kyyyyyyyyk.', '..kyyyyyyk..', '..kyyyyyyk..', '.kyyykkyyyk.', '.kyyk..kyyk.', '.kkk....kkk.'],
    info: ['....kkkk....', '..kkbbbbkk..', '.kbbbwwbbbk.', '.kbbbwwbbbk.', 'kbbbbbbbbbbk', 'kbbbwwwbbbbk', 'kbbbbwwbbbbk', 'kbbbbwwbbbbk', '.kbbbwwbbbk.', '.kbbwwwwbbk.', '..kkbbbbkk..', '....kkkk....'],
    land: ['............', '.....kk.....', '...kkggkk...', '.kkggggggkk.', 'kggggggggggk', 'kyykggggkyyk', 'kgyykggkyygk', 'kggyykkyyggk', '.kkggyyggkk.', '...kkggkk...', '.....kk.....', '............'],
    cat_water: ['.....kk.....', '.....kbk....', '....kbbk....', '....kbbbk...', '...kbcbbk...', '...kbcbbbk..', '..kbcbbbbk..', '..kbcbbbbk..', '..kbbbbbbk..', '...kbbbbk...', '....kkkk....', '............'],
    cat_power: ['.......kk...', '......kyk...', '.....kyyk...', '....kyyk....', '...kyyk.....', '..kyyyyyyk..', '..kkkyyyk...', '....kyyk....', '...kyyk.....', '...kyk......', '..kyk.......', '..kk........'],
    cat_land: ['............', '.....kk.....', '...kkggkk...', '.kkggggggkk.', 'kggggggggggk', 'kyykggggkyyk', 'kgyykggkyygk', 'kggyykkyyggk', '.kkggyyggkk.', '...kkggkk...', '.....kk.....', '............'],
    cat_bulldozer: ['............', '.....kkkk...', '.....kccyk..', '.....kcyyk..', '..kkkkyyyyk.', 'k.kyyyyyyyk.', 'kkkyyyyyyyk.', 'kyk.kkkkkkk.', 'kyk.keeeeek.', 'kkkkkEeEeEk.', '...kkkkkkk..', '............'],
    close: ['............', '.kk......kk.', '.kwk....kwk.', '..kwk..kwk..', '...kwkkwk...', '....kwwk....', '....kwwk....', '...kwkkwk...', '..kwk..kwk..', '.kwk....kwk.', '.kk......kk.', '............'],
    chevron_down: ['............', '............', '............', '.kkkkkkkkkk.', '.kyyyyyyyyk.', '..kyyyyyyk..', '...kyyyyk...', '....kyyk....', '.....kk.....', '............', '............', '............'],
    chevron_up: ['............', '............', '............', '.....kk.....', '....kyyk....', '...kyyyyk...', '..kyyyyyyk..', '.kyyyyyyyyk.', '.kkkkkkkkkk.', '............', '............', '............'],
    money: ['............', 'kkkkkkkkkkkk', 'kggggggggggk', 'kgGGgkkgGGgk', 'kgGgkggkgGgk', 'kggkgGGgkggk', 'kggkgGGgkggk', 'kgGgkggkgGgk', 'kgGGgkkgGGgk', 'kggggggggggk', 'kkkkkkkkkkkk', '............'],
    people: ['............', '..kk....kk..', '.kppk..kppk.', '.kppk..kppk.', '..kk....kk..', '.kbbk..krrk.', 'kbbbbkkrrrrk', 'kbbbbkkrrrrk', 'kbbbbkkrrrrk', '.kbbk..krrk.', '.kkkk..kkkk.', '............'],
    calendar: ['.k..k..k..k.', 'kkkkkkkkkkkk', 'krrrrrrrrrrk', 'kkkkkkkkkkkk', 'kWWWWWWWWWWk', 'kWkWkWkWkWWk', 'kWWWWWWWWWWk', 'kWkWkWkWkWWk', 'kWWWWWWWWWWk', 'kWkWkWkWWWWk', 'kWWWWWWWWWWk', 'kkkkkkkkkkkk'],
    sun: ['.....yy.....', '.y...yy...y.', '..y.kkkk.y..', '...kyyyyk...', '..kyyyyyyk..', 'yykyyyyyykyy', 'yykyyyyyykyy', '..kyyyyyyk..', '...kyyyyk...', '..y.kkkk.y..', '.y...yy...y.', '.....yy.....'],
    cloud: ['............', '............', '....kkk.....', '...kWWWk....', '..kWWWWWkk..', '.kkWWWWWWWk.', 'kWWWWWWWWWWk', 'kWWWWWWWWWlk', 'kllWWWWWlllk', '.kkkkkkkkkk.', '............', '............'],
    rain: ['....kkk.....', '...kWWWk....', '..kWWWWWkk..', '.kkWWWWWWWk.', 'kWWWWWWWWWWk', 'kllWWWWWlllk', '.kkkkkkkkkk.', '..b..b..b...', '.b..b..b....', '...b..b..b..', '..b..b..b...', '............'],
    wind: ['............', '......ccc...', '.........c..', 'cccccccccc..', '............', 'ccccccccccc.', '..........c.', '.........c..', '............', 'ccccccc.....', '.......c....', '......c.....'],
    cat_transit: ['............', '.kkkkkkkkkk.', 'krrrrrrrrrrk', 'kcckcckcckrk', 'kcckcckcckrk', 'krrrrrrrrrrk', 'kWWWWWWWWWWk', 'kRRRRRRRRRRk', '.kkkkkkkkkk.', '..kEk..kEk..', '...k....k...', '............'],
    cat_leisure: ['....kkkk....', '..kkggggkk..', '.kgggGgggGk.', 'kggGggggggGk', 'kgggggGggggk', 'kGggggggggGk', '.kGggggggGk.', '..kkkNNkkk..', '.....NN.....', '.....NN.....', '...kkNNkk...', '..kkkkkkkk..'],
    health: ['............', '....kkkk....', '....krrk....', '....krrk....', '.kkkkrrkkkk.', '.krrrrrrrrk.', '.krrrrrrrrk.', '.kkkkrrkkkk.', '....krrk....', '....krrk....', '....kkkk....', '............'],
    check: ['............', '..........kk', '.........kgk', '........kggk', '.kk....kggk.', 'kggk..kggk..', 'kgggkkggk...', '.kgggggk....', '..kgggk.....', '...kgk......', '....k.......', '............'],
    help: ['....kkkk....', '..kkyyyykk..', '.kyyykkyyyk.', '.kyyk..kyyk.', '..kk..kyyyk.', '.....kyyyk..', '....kyyyk...', '....kyyk....', '.....kk.....', '....kyyk....', '....kyyk....', '.....kk.....'],
    candle: ['......k.....', '.....kok....', '.....kyk....', '.....kyk....', '......k.....', '....kkkkk...', '....kWWlk...', '....kWWlk...', '....kWWlk...', '....kWWlk...', '..kkkkkkkkk.', '..kYYYYYYYk.'],
    cat_deco: ['.....kk.....', '....kyyk....', '....kyyk....', '...kkYYkk...', '..kyyYYyyk..', '...kkYYkk...', '....kYYk....', '....kYYk....', '..kkkkkkkk..', '..klWWWWlk..', '.kllWWWWllk.', '.kkkkkkkkkk.'],
    up_antenna: ['.....rr.....', '.....kk.....', '..b..kk..b..', '.b..krwk..b.', '.b..kwrk..b.', '..b.krwk.b..', '....kwrk....', '...krwrwk...', '...kwk.krk..', '..krk..kwk..', '..kwk..krk..', '.kkkkkkkkkk.'],
    up_garage: ['............', '.....kk.....', '...kkrrkk...', '.kkrrrrrrkk.', 'krrrrrrrrrrk', 'kkkkkkkkkkkk', 'kWkkkkkkkkWk', 'kWklllllkkWk', 'kWkkkkkkkkWk', 'kWklllllkkWk', 'kWkkkkkkkkWk', 'kkkkkkkkkkkk'],
    up_floor: ['.....kk.....', '....kggk....', '...kggggk...', '..kkkggkkk..', '....kggk....', '..kkkkkkkk..', '..kWbWWbWk..', '..kWWWWWWk..', '..kkkkkkkk..', '..kWbWWbWk..', '..kWWnnWWk..', '..kkkkkkkk..'],
    up_reach: ['....cccc....', '..cc....cc..', '.c........c.', '.c..kkkk..c.', 'c..kyyyyk..c', 'c..kyyyyk..c', 'c..kyyyyk..c', 'c..kyyyyk..c', '.c..kkkk..c.', '.c........c.', '..cc....cc..', '....cccc....'],
    cat_civic: ['.....krrrr..', '.....krrrr..', '.....kk.....', '...kkyykk...', '.kkyyyyyykk.', 'kkkkkkkkkkkk', '.kWkWkkWkWk.', '.kWkWkkWkWk.', '.kWkWkkWkWk.', '.kWkWnnWkWk.', 'kWWWWnnWWWWk', 'kkkkkkkkkkkk'],
    chip: ['...k..k..k..', '.kkkkkkkkkk.', '.kGGGGGGGGk.', 'kkGkkkkkkGkk', '.kGkccccgGk.', '.kGkccbbkGk.', 'kkGkcbbbkGkk', '.kGkcbbbkGk.', '.kGkkkkkkGk.', 'kkGGGGGGGGkk', '.kkkkkkkkkk.', '...k..k..k..'],
    // Blåljus, turism, evenemang och forskning
    cat_rescue: ['.....kk.....', 'b...kbck...b', '.b.kbbcbk.b.', '...kbbbbk...', 'bb.kbbbbk.bb', '...kbbbbk...', '.b.kbbbbk.b.', 'b.kkkkkkkk.b', '..kWWWWWWk..', '.kkkkkkkkkk.', '.krrrrrrrrk.', '.kkkkkkkkkk.'],
    cat_tourism: ['....kkkk....', '...kk..kk...', '.kkkkkkkkkk.', 'kooooooooook', 'kobbooooyyok', 'kobboooyyyok', 'kNNNNNNNNNNk', 'kooooooooook', 'kooggooooook', 'kooggooooook', 'kkkkkkkkkkkk', '.kk......kk.'],
    ticket: ['............', '............', 'kkkkkkkkkkkk', 'kyyyyyYyyyyk', 'kyrrryYyyyyk', '.kyyyyYyyyk.', '.kyyyyYyyyk.', 'kyrrryYyyyyk', 'kyyyyyYyyyyk', 'kkkkkkkkkkkk', '............', '............'],
    ball: ['....kkkk....', '..kkwwwwkk..', '.kwwwkkwwwk.', '.kwwkkkkwwk.', 'kwwwkkkkwwwk', 'kkwwwkkwwwkk', 'kkkwwwwwwkkk', 'kwwwwwwwwwwk', '.kwwkwwkwwk.', '.kwkkwwkkwk.', '..kkwwwwkk..', '....kkkk....'],
    note: ['.....kk.....', '.....kvk....', '.....kvvk...', '.....kvkvk..', '.....kvk.vk.', '.....kvk..k.', '.....kvk....', '..kkkkvk....', '.kvvvvvk....', 'kvvvvvvk....', 'kvvvvvk.....', '.kkkkk......'],
    mask: ['............', '.kkkkkkkkkk.', 'kWWWWWWWWWWk', 'kWkkWWWWkkWk', 'kWkkWWWWkkWk', 'kWWWWWWWWWWk', 'kWWWWkkWWWWk', '.kWWWWWWWWk.', '.kWkWWWWkWk.', '..kWkkkkWk..', '...kWWWWk...', '....kkkk....'],
    telescope: ['..........kk', '........kkbk', '......kkbbk.', '....kkbbbk..', '..kkbbbkk...', '.kbbbkkk....', 'kbbkk.k.....', '.kk..k.k....', '.....k.k....', '....k...k...', '....k...k...', '...kk...kk..'],
    flask: ['....kkkk....', '....kWWk....', '....kWWk....', '....kWWk....', '...kWWWWk...', '..kWWWWWWk..', '.kWggggggWk.', '.kggwggggGk.', 'kgggggwgggGk', 'kggggggggGGk', '.kkkkkkkkkk.', '............'],
    trip_tour: ['..kk....', 'kkkkkkkk', 'kWWkkWWk', 'kWkbbkWk', 'kWkbbkWk', 'kWWkkWWk', 'kkkkkkkk', '........'],
    // Små ikoner (8×8) för bilarnas ärenden
    trip_work: ['..kkkk..', '..k..k..', 'kkkkkkkk', 'knnnnnnk', 'kkkyykkk', 'knnnnnnk', 'knnnnnnk', 'kkkkkkkk'],
    trip_shop: ['..kkkk..', '..k..k..', 'kkkkkkkk', 'kbbbbbbk', 'kwwwwwwk', 'kbbbbbbk', 'kbbbbbbk', 'kkkkkkkk'],
    trip_school: ['...kk...', '.kkvvkk.', 'kvvvvvvk', '.kkvvkk.', '.kvkkvky', '.kvvvvky', '..kkkk.y', '........'],
    trip_leisure: ['..kkkk..', '.kggggk.', 'kggggggk', 'kggggggk', '.kggggk.', '..knnk..', '..knnk..', '..kkkk..'],
    trip_visit: ['.kk..kk.', 'kppkkppk', 'kppppppk', 'kppppppk', '.kppppk.', '..kppk..', '...kk...', '........'],
    trip_home: ['...kk...', '..krrk..', '.krrrrk.', 'krrrrrrk', 'kkkkkkkk', '.kWnnWk.', '.kWnnWk.', '.kkkkkk.'],
    farm: ['.....kk.....', '....kyyk....', '.kk.kYYk.kk.', 'kyykkyykkyyk', 'kYYykYYkyYYk', '.kyYkyykYyk.', '..kykYYkyk..', '.kkkkyykkkk.', 'kyyykYYkyyyk', '.kYYykkyYYk.', '..kkkggkkk..', '....kggk....'],
    gavel: ['.kkkkk......', 'kNnnnNk.....', 'kNnnnNk.....', 'kNnnnNk.....', '.kkkkkkk....', '.....kNnk...', '......kNnk..', '.......kNnk.', '........kNk.', '..kkkkkkkk..', '.knnnnnnnnk.', '.kkkkkkkkkk.'],
    paper: ['kkkkkkkkkk..', 'kWWWWWWWWkk.', 'kWkkkkkkWkWk', 'kWWWWWWWWkWk', 'kWkkkWllWkWk', 'kWkkkWWWWkWk', 'kWkkkWllWkWk', 'kWWWWWWWWkWk', 'kWllWllWWkWk', 'kWWWWWWWWkWk', '.kkkkkkkkkkk', '............'],
    moon: ['....kkkk....', '..kkyyk.....', '.kyyyk......', '.kyyk.......', 'kyyyk.......', 'kyyyk.......', 'kyyyk.....k.', 'kyyyyk...kk.', '.kyyyykkkyk.', '.kyyyyyyyk..', '..kkyyyykk..', '....kkkk....'],
    ballot: ['....kkkk....', '....kWWk....', '....kWlk....', '.kkkkWWkkkk.', '.kbbkkkkbbk.', '.kbbbbbbbbk.', '.kbbWWWWbbk.', '.kbbbbbbbbk.', '.kbbbbbbbbk.', '.kBBBBBBBBk.', '.kkkkkkkkkk.', '............'],
    undo: ['............', '...k........', '..kyk.......', '.kyyykkkk...', 'kyyyyyyyykk.', '.kyyykkkkyyk', '..kyk....kyk', '...k.....kyk', '.........kyk', '.......kkyyk', '......kyyyk.', '......kkkk..'],
    daynight: ['.y...y......', '...kk.......', '..kyyk......', 'y.kyyk.y....', '...kk.......', '.y...y...kk.', '........kyk.', '.......kyk..', '.......kyk..', '......kyyk.k', '.......kyyyk', '........kkk.'],
    keyboard: ['............', '............', 'kkkkkkkkkkkk', 'kWkWkWkWkWWk', 'kkkkkkkkkkkk', 'kWWkWkWkWWWk', 'kkkkkkkkkkkk', 'kWWkWWWWkWWk', 'kkkkkkkkkkkk', '............', '............', '............']
  };

  /** Renderar en ikon till canvas (skala = pixelstorlek). */
  BM.renderIcon = function (name, scale) {
    const rows = ICONS[name] || ICONS.info;
    const s = scale || 1;
    const H = rows.length;
    const W = rows[0].length;
    const cv = document.createElement('canvas');
    cv.width = W * s;
    cv.height = H * s;
    const ctx = cv.getContext('2d');
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch = rows[y][x];
        if (ch === '.' || !PAL[ch]) continue;
        ctx.fillStyle = PAL[ch];
        ctx.fillRect(x * s, y * s, s, s);
      }
    }
    return cv;
  };
  BM.ICONS = ICONS;

  const iconUrlCache = {};
  BM.iconURL = function (name, scale) {
    const key = name + '@' + (scale || 2);
    if (!iconUrlCache[key]) iconUrlCache[key] = BM.renderIcon(name, scale || 2).toDataURL();
    return iconUrlCache[key];
  };
  BM.iconImg = function (name, cls, scale) {
    return '<img class="px-icon ' + (cls || '') + '" src="' + BM.iconURL(name, scale) + '" alt="" aria-hidden="true">';
  };
})();
