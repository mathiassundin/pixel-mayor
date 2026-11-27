/* Borgmästaren – SpriteCache: all procedurell pixel art genereras EN gång vid uppstart (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const Px = BM.Px;
  const H2 = BM.hash2;
  const BS = () => BM.BuildingSprites;

  const CLIFF_D = 20;

  /** Skapar en rut-sprite (32×16 romb) med valfri extra höjd ovanför (top). */
  function tileBuf(top, shader, padB) {
    const b = new BM.PixelBuffer(32, 16 + top + (padB || 0));
    for (let py = 0; py < 16; py++) {
      for (let px = 0; px < 32; px++) {
        const sx = px + 0.5 - 16;
        const sy = py + 0.5;
        const u = (sx / 16 + sy / 8) / 2;
        const v = (sy / 8 - sx / 16) / 2;
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
        const c = shader(u, v, px, py + top);
        if (c != null) b.set(px, py + top, c);
      }
    }
    return b;
  }

  /* ---------------- Vägform ---------------- */
  // Maskbitar: 1 = (x-1), 2 = (y-1), 4 = (x+1), 8 = (y+1)
  function roadShape(hw) {
    return function (u, v, mask) {
      const inV = Math.abs(v - 0.5) < hw;
      const inU = Math.abs(u - 0.5) < hw;
      if (inU && inV) return true;
      if (mask & 1 && u <= 0.5 && inV) return true;
      if (mask & 4 && u >= 0.5 && inV) return true;
      if (mask & 2 && v <= 0.5 && inU) return true;
      if (mask & 8 && v >= 0.5 && inU) return true;
      return false;
    };
  }

  const SpriteCache = {
    ready: false,
    s: {},
    b: {},
    cars: [],
    rotor: [],
    icons: {},

    build() {
      const t0 = performance.now();
      this.buildTerrain();
      this.buildWater();
      this.buildRoads();
      this.buildBridges();
      this.buildDecor();
      this.buildPipes();
      this.buildMisc();
      this.buildBuildings();
      this.buildVehicles();
      this.ready = true;
      this.buildTime = Math.round(performance.now() - t0);
    },

    /* ======================= Terräng ======================= */
    buildTerrain() {
      const tones = [Px.hex('#6aae47'), Px.hex('#77b952'), Px.hex('#5e9f40')];
      for (let tone = 0; tone < 3; tone++) {
        for (let v = 0; v < 4; v++) {
          const base = tones[tone];
          const b = tileBuf(0, (u, vv, px, py) => {
            const h = H2(px, py, 31 + v * 7 + tone * 3);
            let f = 1;
            if (h < 0.07) f = 0.84;
            else if (h < 0.12) f = 0.92;
            else if (h > 0.965) f = 1.14;
            // grässtrån: små vertikala par
            if (H2(px, py - 1, 31 + v * 7 + tone * 3) < 0.07) f = 0.9;
            if (H2(px, py, 900 + v) < 0.004 && tone !== 2) return Px.col(v % 2 ? '#fff6c9' : '#ffd84a');
            return Px.shadeD(base, f, px, py);
          });
          this.s['grass_' + tone + '_' + v] = b.toCanvas();
        }
      }
      // Skogsmark
      for (let v = 0; v < 2; v++) {
        const base = Px.hex('#4f8f38');
        this.s['forestfloor_' + v] = tileBuf(0, (u, vv, px, py) => {
          const h = H2(px, py, 501 + v);
          let f = 1;
          if (h < 0.12) f = 0.82;
          else if (h > 0.94) f = 1.12;
          if (H2(px, py, 777 + v) < 0.02) return Px.col('#7a5a34');
          return Px.shadeD(base, f, px, py);
        }).toCanvas();
      }
      // Sand
      for (let v = 0; v < 3; v++) {
        const base = Px.hex('#e2cd8e');
        this.s['sand_' + v] = tileBuf(0, (u, vv, px, py) => {
          const h = H2(px, py, 601 + v);
          let f = 1;
          if (h < 0.1) f = 0.9;
          else if (h > 0.92) f = 1.1;
          if (H2(px, py, 650 + v) < 0.012) return Px.col('#b9a26c');
          return Px.shadeD(base, f, px, py);
        }).toCanvas();
      }
    },

    /* ======================= Vatten ======================= */
    buildWater() {
      const deep = Px.hex('#2f7fcf');
      const shallow = Px.hex('#3e98e0');
      const light = Px.hex('#6cbcf0');
      const foam = Px.col('#d9f1ff');
      const lip = Px.col('#5a9a3c');
      const dirt = Px.hex('#8a5a35');
      for (let sh = 0; sh < 2; sh++) {
        for (let m = 0; m < 16; m++) {
          for (let fr = 0; fr < 1; fr++) {
            const b = tileBuf(0, (u, v, px, py) => {
              // Bakre kanter (land högre upp): synlig jordslänt
              const dl = m & 1 ? 16 * u : 99;
              const dr = m & 2 ? 16 * v : 99;
              const db = Math.min(dl, dr);
              if (db < 3.2) {
                if (db < 1) return lip;
                return Px.shadeD(dirt, db < 2.1 ? 1.0 : 0.78, px, py);
              }
              if (db < 4.2) return foam;
              // Främre kanter: skum mot strandkanten
              const df = Math.min(m & 4 ? 16 * (1 - u) : 99, m & 8 ? 16 * (1 - v) : 99);
              if (df < 1.2) return foam;
              const edge = Math.min(db - 4.2, df - 1.2);
              const base = sh ? shallow : deep;
              let c = base;
              if (edge < 4) c = Px.mix(light, base, edge / 4);
              let f = 1;
              // vågmönster
              const wv = H2(Math.floor(px / 3), py, 71 + m);
              if (wv < 0.08) f = 1.18;
              else if (wv > 0.94) f = 0.92;
              return Px.shadeD(c, f, px, py);
            });
            this.s['water_' + sh + '_' + m] = b.toCanvas();
          }
        }
      }
    },

    /* ======================= Vägar ======================= */
    buildRoads() {
      const shape = roadShape(0.3);
      const e = 0.075;
      const asphalt = Px.hex('#5b5f68');
      const walk = Px.hex('#b7b3aa');
      const gravel = Px.hex('#b89c6d');
      for (let type = 1; type <= 3; type++) {
        for (let m = 0; m < 16; m++) {
          const straightX = (m & 5) !== 0 && (m & 10) === 0;
          const straightY = (m & 10) !== 0 && (m & 5) === 0;
          const b = tileBuf(0, (u, v, px, py) => {
            if (!shape(u, v, m)) return null;
            const curb = !shape(u + e, v, m) || !shape(u - e, v, m) || !shape(u, v + e, m) || !shape(u, v - e, m);
            if (type === 1) {
              let f = 1;
              const h = H2(px, py, 81);
              if (h < 0.14) f = 0.86;
              else if (h > 0.9) f = 1.1;
              // hjulspår
              if (straightX && (Math.abs(v - 0.38) < 0.03 || Math.abs(v - 0.62) < 0.03)) f *= 0.88;
              if (straightY && (Math.abs(u - 0.38) < 0.03 || Math.abs(u - 0.62) < 0.03)) f *= 0.88;
              if (curb) f *= 0.92;
              return Px.shadeD(gravel, f, px, py);
            }
            if (curb) {
              const outer = !shape(u + e * 0.45, v, m) || !shape(u - e * 0.45, v, m) || !shape(u, v + e * 0.45, m) || !shape(u, v - e * 0.45, m);
              return Px.shadeD(walk, outer ? 1.08 : 0.92, px, py);
            }
            let f = 1;
            const h = H2(px, py, 91);
            if (h < 0.1) f = 0.92;
            else if (h > 0.95) f = 1.08;
            // mittlinje
            if (straightX && Math.abs(v - 0.5) < 0.035 && Math.floor(u * 6) % 2 === 0) return Px.col('#ecebe2');
            if (straightY && Math.abs(u - 0.5) < 0.035 && Math.floor(v * 6) % 2 === 0) return Px.col('#ecebe2');
            // övergångsställe vid korsningar
            const deg = (m & 1 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0) + (m & 8 ? 1 : 0);
            if (deg >= 3) {
              const zebra = (cond, coord) => cond && Math.floor(coord * 20) % 2 === 0;
              if ((m & 1 && u < 0.16 && zebra(true, v)) || (m & 4 && u > 0.84 && zebra(true, v)) || (m & 2 && v < 0.16 && zebra(true, u)) || (m & 8 && v > 0.84 && zebra(true, u))) return Px.col('#e9e8df');
            }
            return Px.shadeD(asphalt, f, px, py);
          });
          this.s['road_' + type + '_' + m] = b.toCanvas();
        }
      }
    },

    /* ======================= Broar ======================= */
    buildBridges() {
      const shape = roadShape(0.3);
      const e = 0.075;
      const TOP = 12;
      const LIFT = 6;
      const deck = Px.hex('#62666e');
      for (let m = 0; m < 16; m++) {
        const b = new BM.PixelBuffer(32, 16 + TOP + 10);
        const isDeck = new Uint8Array(b.w * b.h);
        // Brobana
        for (let py = 0; py < 16; py++) {
          for (let px = 0; px < 32; px++) {
            const sx = px + 0.5 - 16;
            const sy = py + 0.5;
            const u = (sx / 16 + sy / 8) / 2;
            const v = (sy / 8 - sx / 16) / 2;
            if (u < 0 || u >= 1 || v < 0 || v >= 1 || !shape(u, v, m)) continue;
            const y = py + TOP - LIFT;
            const curb = !shape(u + e, v, m) || !shape(u - e, v, m) || !shape(u, v + e, m) || !shape(u, v - e, m);
            const straightX = (m & 5) !== 0 && (m & 10) === 0;
            const straightY = (m & 10) !== 0 && (m & 5) === 0;
            let c;
            if (curb) c = Px.col('#d6d3cb');
            else if ((straightX && Math.abs(v - 0.5) < 0.035 && Math.floor(u * 6) % 2 === 0) || (straightY && Math.abs(u - 0.5) < 0.035 && Math.floor(v * 6) % 2 === 0)) c = Px.col('#ecebe2');
            else c = Px.shadeD(deck, H2(px, py, 5) < 0.1 ? 0.92 : 1, px, py);
            b.set(px, y, c);
            isDeck[y * b.w + px] = curb ? 2 : 1;
          }
        }
        // Räcken: en pixel ovanför kantpixlarna
        for (let y = 0; y < b.h; y++)
          for (let x = 0; x < b.w; x++) {
            if (isDeck[y * b.w + x] === 2 && y > 0 && !isDeck[(y - 1) * b.w + x]) {
              b.set(x, y - 1, Px.col(x % 3 === 0 ? '#f2f0ea' : '#a9a6a0'));
            }
          }
        // Sidor under brobanan
        for (let x = 0; x < b.w; x++) {
          let low = -1;
          for (let y = b.h - 1; y >= 0; y--)
            if (isDeck[y * b.w + x]) {
              low = y;
              break;
            }
          if (low < 0) continue;
          for (let k = 1; k <= 3; k++) {
            if (!isDeck[(low + k) * b.w + x]) b.set(x, low + k, Px.col(k === 1 ? '#8b877f' : '#6c6962'));
          }
        }
        // Brostöd i mitten
        const cx = 16;
        const deckBottom = 8 + TOP - LIFT + 4;
        const water = 8 + TOP + 3;
        for (let y = deckBottom; y <= water; y++) {
          for (let dx = -2; dx <= 1; dx++) {
            const f = dx < 0 ? 0.95 : 0.7;
            b.set(cx + dx, y, Px.col('#8f8b84', f));
          }
        }
        b.outline(0.4);
        this.s['bridge_' + m] = b.toCanvas();
      }
      this.BRIDGE_TOP = TOP;
    },

    /* ======================= Träd & dekor ======================= */
    buildDecor() {
      const tree = (buf, x, y, kind, scale, seed) => {
        const sc = scale || 1;
        if (kind === 'conifer') {
          const h = Math.round(18 * sc);
          const w = 5.5 * sc;
          buf.fillRect(x, y - 3, 1, 3, Px.col('#5d3e24'));
          buf.fillRect(x - 1, y - 3, 1, 3, Px.col('#7a5430'));
          const dark = Px.hex('#24593a');
          const mid = Px.hex('#2f7442');
          for (let k = 0; k < h; k++) {
            const t = k / h;
            const tier = (k % 6) / 6;
            const half = Math.max(0.6, w * (1 - t) * (0.65 + tier * 0.45));
            for (let dx = -Math.ceil(half); dx <= Math.ceil(half); dx++) {
              if (Math.abs(dx) > half) continue;
              const side = dx / half;
              let f = 1.08 - side * 0.28 - t * 0.05;
              if (tier > 0.8) f *= 0.82;
              if (H2(x + dx, k, seed) < 0.12) f *= 1.18;
              buf.set(x + dx, y - 3 - k, Px.shadeD(side > 0.3 ? dark : mid, f, x + dx, k));
            }
          }
        } else {
          const r = 5 * sc;
          buf.fillRect(x, y - 5, 1, 5, Px.col('#5d3e24'));
          buf.fillRect(x - 1, y - 5, 1, 4, Px.col('#7a5430'));
          const base = Px.hex(kind === 'birch' ? '#6fb54c' : '#4c9a3d');
          if (kind === 'birch') {
            buf.fillRect(x, y - 6, 1, 6, Px.col('#eeeeea'));
            buf.set(x, y - 3, Px.col('#2b2b2b'));
          }
          const cy = y - 5 - r;
          buf.ellipse(x + 0.5, cy, r + 0.5, r * 0.92, (dx, dy, px, py) => {
            let f = 1.1 - dx * 0.2 - dy * 0.25;
            const h = H2(px, py, seed);
            if (h < 0.18) f *= 0.82;
            if (dx < -0.1 && dy < -0.2 && h > 0.6) f *= 1.22;
            return Px.shadeD(base, f, px, py);
          });
          // Små klumpar för mjukare kontur
          buf.ellipse(x - r * 0.55, cy + r * 0.3, r * 0.5, r * 0.45, (dx, dy, px, py) => Px.shadeD(base, 0.98 - dy * 0.2, px, py));
          buf.ellipse(x + r * 0.6, cy + r * 0.25, r * 0.5, r * 0.45, (dx, dy, px, py) => Px.shadeD(base, 0.8 - dy * 0.15, px, py));
        }
      };
      this._tree = tree;
      // Skogsrutor: 8 varianter med 2–4 träd
      const TOP = 28;
      for (let v = 0; v < 8; v++) {
        const b = new BM.PixelBuffer(36, 16 + TOP + 2);
        const rnd = BM.RNG(1000 + v);
        const n = 2 + Math.floor(rnd() * 3);
        const pts = [];
        for (let i = 0; i < n; i++) pts.push([0.18 + rnd() * 0.64, 0.18 + rnd() * 0.64, rnd()]);
        pts.sort((a, c) => a[0] + a[1] - (c[0] + c[1]));
        for (const [u, vv, k] of pts) {
          const x = Math.round(18 + (u - vv) * 16);
          const y = Math.round(TOP + (u + vv) * 8);
          tree(b, x, y, k < 0.55 ? 'conifer' : k < 0.85 ? 'leaf' : 'birch', 0.85 + rnd() * 0.3, v * 13 + Math.floor(k * 100));
        }
        b.outline(0.45);
        this.s['forest_' + v] = b.toCanvas();
      }
      this.FOREST_TOP = TOP;
      this.FOREST_PADX = 2;
      // Allé-träd per vägmask
      const ATOP = 18;
      for (let m = 0; m < 16; m++) {
        const b = new BM.PixelBuffer(36, 16 + ATOP + 2);
        const pts = [
          [0.08, 0.08],
          [0.92, 0.08],
          [0.08, 0.92],
          [0.92, 0.92]
        ];
        pts.sort((a, c) => a[0] + a[1] - (c[0] + c[1]));
        pts.forEach(([u, vv], i) => {
          const x = Math.round(18 + (u - vv) * 16);
          const y = Math.round(ATOP + (u + vv) * 8);
          tree(b, x, y, 'leaf', 0.62, 300 + m * 4 + i);
        });
        b.outline(0.45);
        this.s['avenue_' + m] = b.toCanvas();
      }
      this.AVENUE_TOP = ATOP;
    },

    /* ======================= Rör ======================= */
    buildPipes() {
      const shape = roadShape(0.085);
      const joint = (u, v) => Math.abs(u - 0.5) < 0.13 && Math.abs(v - 0.5) < 0.13;
      for (const wet of [0, 1]) {
        const base = Px.hex(wet ? '#38aefc' : '#8b939d');
        const hi = Px.col(wet ? '#c6f0ff' : '#d4d8de');
        const dark = Px.col(wet ? '#145c9e' : '#4c535b');
        for (let m = 0; m < 16; m++) {
          const b = new BM.PixelBuffer(36, 22);
          const mask = new Uint8Array(36 * 22);
          for (let py = 0; py < 16; py++)
            for (let px = 0; px < 32; px++) {
              const sx = px + 0.5 - 16;
              const sy = py + 0.5;
              const u = (sx / 16 + sy / 8) / 2;
              const v = (sy / 8 - sx / 16) / 2;
              if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
              if (!shape(u, v, m) && !joint(u, v)) continue;
              mask[(py + 3) * 36 + px + 2] = 1;
            }
          // Glöd runt trycksatta rör
          if (wet) {
            for (let y = 0; y < 22; y++)
              for (let x = 0; x < 36; x++) {
                if (mask[y * 36 + x]) continue;
                let near = 0;
                for (let dy = -2; dy <= 2; dy++)
                  for (let dx = -2; dx <= 2; dx++) {
                    const xx = x + dx;
                    const yy = y + dy;
                    if (xx >= 0 && yy >= 0 && xx < 36 && yy < 22 && mask[yy * 36 + xx]) near = Math.max(near, 3 - Math.max(Math.abs(dx), Math.abs(dy)));
                  }
                if (near) b.data[y * 36 + x] = Px.pack(80, 190, 255, near * 38);
              }
          }
          for (let y = 0; y < 22; y++)
            for (let x = 0; x < 36; x++) {
              if (!mask[y * 36 + x]) continue;
              const up = y > 0 && mask[(y - 1) * 36 + x];
              const down = y < 21 && mask[(y + 1) * 36 + x];
              let c;
              if (!up) c = hi;
              else if (!down) c = dark;
              else c = Px.shadeD(base, 1, x, y);
              b.data[y * 36 + x] = c;
            }
          this.s['pipe_' + wet + '_' + m] = b.toCanvas();
        }
      }
    },

    /* ======================= Övrigt ======================= */
    buildMisc() {
      // Elstolpe
      const pole = new BM.PixelBuffer(13, 32);
      for (let y = 6; y < 31; y++) {
        pole.set(6, y, Px.col('#6b4a2c'));
        pole.set(7, y, Px.col('#4e341e'));
      }
      for (let x = 1; x < 12; x++) pole.set(x, 6, Px.col('#5a3c22'));
      for (const x of [1, 4, 9, 11]) pole.set(x, 5, Px.col('#d8e4ea'));
      pole.outline(0.35);
      this.s.pole = pole.toCanvas();
      this.POLE_AX = 6;
      this.POLE_AY = 30;
      this.POLE_ARM = 24; // höjd för ledningsfästen över basen

      // Färgade rutmarkeringar
      const tint = (r, g, bl, a) => tileBuf(0, () => Px.pack(r, g, bl, a)).toCanvas();
      this.s.tint_green = tint(90, 230, 110, 120);
      this.s.tint_red = tint(255, 70, 70, 135);
      this.s.tint_blue = tint(80, 180, 255, 60);
      this.s.tint_yellow = tint(255, 214, 60, 105);
      this.s.tint_redsoft = tint(255, 80, 80, 90);
      this.s.tint_gold = tint(255, 214, 60, 45);
      const outline = (hex) =>
        tileBuf(0, (u, v) => {
          const d = Math.min(u, v, 1 - u, 1 - v);
          return d < 0.07 ? Px.col(hex) : null;
        }).toCanvas();
      this.s.outline_white = outline('#ffffff');
      this.s.outline_yellow = outline('#ffd23f');
      this.s.outline_red = outline('#ff5050');
      this.s.grid = tileBuf(0, (u, v) => (Math.min(u, v) < 0.035 ? Px.pack(255, 255, 255, 60) : null)).toCanvas();
      this.s.grid_ug = tileBuf(0, (u, v) => (Math.min(u, v) < 0.035 ? Px.pack(120, 170, 230, 55) : null)).toCanvas();

      // Klippkanter runt kartan
      const cliff = (side, water) => {
        const b = new BM.PixelBuffer(32, 16 + CLIFF_D + 1);
        for (let py = 0; py < b.h; py++)
          for (let px = 0; px < 32; px++) {
            const sx = px + 0.5 - 16;
            const sy = py + 0.5;
            let d;
            if (side === 'L') {
              if (px >= 16) continue;
              d = sy - (sx / 2 + 16);
            } else {
              if (px < 16) continue;
              d = sy - (16 - sx / 2);
            }
            if (d < 0 || d >= CLIFF_D) continue;
            const L = side === 'L' ? 0.95 : 0.72;
            let c;
            const wav = Math.sin(px * 0.7) * 0.8;
            if (water && d < 4) c = Px.hex(d < 1 ? '#7cc4f2' : '#2a6db2');
            else if (!water && d < 1.6) c = Px.hex('#4f8f36');
            else if (d + wav < 6) c = Px.hex('#8a5a35');
            else if (d + wav < 11) c = Px.hex('#74482a');
            else if (d + wav < 16) c = Px.hex('#5e3a22');
            else c = Px.hex('#3f2716');
            let f = L * (1 - (d / CLIFF_D) * 0.25);
            if (H2(px, py, side === 'L' ? 1 : 2) < 0.07) f *= 1.25;
            b.set(px, py, Px.shadeD(c, f, px, py));
          }
        return b.toCanvas();
      };
      this.s.cliffL_0 = cliff('L', false);
      this.s.cliffL_1 = cliff('L', true);
      this.s.cliffR_0 = cliff('R', false);
      this.s.cliffR_1 = cliff('R', true);

      // Statusikon: ingen el
      const nb = new BM.PixelBuffer(11, 13);
      const ic = BM.ICONS.bolt_warn;
      const pal = { k: '#1b1a24', y: '#ffd23f', r: '#e04436', w: '#ffffff' };
      for (let y = 0; y < 12; y++)
        for (let x = 0; x < 12; x++) {
          const ch = ic[y][x];
          if (pal[ch] && x < 11) nb.set(x, y, Px.col(pal[ch]));
        }
      this.s.icon_nopower = nb.toCanvas();
      // Vattenfärg-ikon
      this.s.icon_nowater = BM.renderIcon('drop', 1);
    },

    /* ======================= Byggnader ======================= */
    buildBuildings() {
      const S = BS();
      const add = (key, spr) => {
        this.b[key] = spr;
      };
      for (let v = 0; v < 4; v++) {
        add('res_1_' + v, S.resL1(v));
        add('res_2_' + v, S.resL2(v));
        add('res_3_' + v, S.resL3(v));
      }
      for (let v = 0; v < 3; v++) {
        add('com_1_' + v, S.comL1(v));
        add('com_2_' + v, S.comL2(v));
        add('com_3_' + v, S.comL3(v));
      }
      for (let v = 0; v < 2; v++) {
        add('ind_1_' + v, S.indL1(v));
        add('ind_2_' + v, S.indL2(v));
        add('ind_3_' + v, S.indL3(v));
      }
      add('wind_1_0', S.wind());
      add('solar_1_0', S.solar());
      add('coal_1_0', S.coal());
      add('pump_1_0', S.pump());
      add('tower_1_0', S.tower());
      add('lot_res', S.lot('res'));
      add('lot_com', S.lot('com'));
      add('lot_ind', S.lot('ind'));
      add('constr_1x1', S.construction(1, 1));
      add('constr_2x2', S.construction(2, 2));
      add('constr_3x3', S.construction(3, 3));
      this.rotor = S.rotorFrames();
      BM.ServiceSprites.build(add);
      this.s.emoji = BM.ServiceSprites.emoji();
    },

    /** Färgad rutmarkering för en stadsdel (cachas per färg). */
    districtTint(hex) {
      const key = 'dt_' + hex;
      if (!this.s[key]) {
        const c = Px.hex(hex);
        this.s[key] = tileBuf(0, (u, v) => {
          const edge = Math.min(u, v, 1 - u, 1 - v) < 0.06;
          return Px.pack(c[0], c[1], c[2], edge ? 120 : 72);
        }).toCanvas();
      }
      return this.s[key];
    },

    buildVehicles() {
      const S = BS();
      this.cars = [];
      for (let d = 0; d < 4; d++) {
        const row = [];
        for (let c = 0; c < S.CAR_COLORS.length; c++) row.push(S.car(d, c));
        this.cars.push(row);
      }
    },

    /** Väljer sprite för en byggnad. */
    buildingSprite(b) {
      const def = BM.BUILDINGS[b.type];
      if (b.constr > 0) return this.b['constr_' + b.w + 'x' + b.h];
      if (def.growable) {
        if (b.level === 0) return this.b['lot_' + def.kind];
        // Radhus i villaförorter
        if (b.type === 'res' && b.level === 2 && b.prof === 'suburb' && b.variant % 2 === 0) return this.b['res_2_r' + ((b.variant >> 1) % 2)];
        const nv = def.variants || 1;
        return this.b[b.type + '_' + b.level + '_' + (b.variant % nv)] || this.b[b.type + '_' + b.level + '_' + (b.variant % 2)] || this.b[b.type + '_' + b.level + '_0'];
      }
      return this.b[b.type + '_' + (def.maxLevel ? b.level : 1) + '_0'];
    },

    /* ======================= Ikoner till UI ======================= */
    _fitIcon(canvas, size, bg) {
      const out = document.createElement('canvas');
      out.width = size;
      out.height = size;
      const ctx = out.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      if (bg) {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, size, size);
      }
      const k = Math.min(size / canvas.width, size / canvas.height);
      const s = k >= 1 ? Math.floor(k) : k;
      const w = canvas.width * s;
      const h = canvas.height * s;
      ctx.drawImage(canvas, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
      return out;
    },

    _tileWith(keys, extraTop) {
      const top = extraTop || 0;
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 16 + top;
      const ctx = c.getContext('2d');
      for (const k of keys) ctx.drawImage(this.s[k], 0, top);
      return c;
    },

    toolIcon(toolId) {
      if (this.icons[toolId]) return this.icons[toolId];
      let cv;
      switch (toolId) {
        case 'res':
          cv = this._fitIcon(this.b.res_2_0.canvas, 40);
          break;
        case 'com':
          cv = this._fitIcon(this.b.com_1_0.canvas, 40);
          break;
        case 'ind':
          cv = this._fitIcon(this.b.ind_2_0.canvas, 40);
          break;
        case 'road_gravel':
          cv = this._fitIcon(this._tileWith(['grass_1_0', 'road_1_5']), 40);
          break;
        case 'road_asphalt':
          cv = this._fitIcon(this._tileWith(['grass_1_0', 'road_2_5']), 40);
          break;
        case 'road_avenue': {
          const c = document.createElement('canvas');
          c.width = 36;
          c.height = 16 + this.AVENUE_TOP + 2;
          const ctx = c.getContext('2d');
          ctx.drawImage(this.s.grass_1_0, 2, this.AVENUE_TOP);
          ctx.drawImage(this.s.road_2_5, 2, this.AVENUE_TOP);
          ctx.drawImage(this.s.avenue_5, 0, 0);
          cv = this._fitIcon(c, 40);
          break;
        }
        case 'pipe': {
          const c = document.createElement('canvas');
          c.width = 36;
          c.height = 22;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#0e2340';
          ctx.fillRect(0, 0, 36, 22);
          ctx.drawImage(this.s.pipe_1_5, 0, 0);
          cv = this._fitIcon(c, 40);
          break;
        }
        case 'powerline':
          cv = this._fitIcon(this.s.pole, 40);
          break;
        case 'off':
          cv = this._fitIcon(this.b.off_2_0.canvas, 40);
          break;
        case 'district':
          cv = BM.renderIcon('district', 3);
          break;
        case 'district_erase':
          cv = BM.renderIcon('eraser', 3);
          break;
        case 'buyland':
          cv = BM.renderIcon('land', 3);
          break;
        case 'bulldozer':
          cv = BM.renderIcon('cat_bulldozer', 3);
          break;
        case 'cat_zones':
          cv = this._fitIcon(this._tileWith(['grass_1_1', 'tint_green']), 40);
          break;
        case 'cat_roads':
          cv = this._fitIcon(this._tileWith(['grass_1_0', 'road_2_5']), 40);
          break;
        default: {
          const spr = BM.BUILDINGS[toolId] && this.b[toolId + '_' + (BM.BUILDINGS[toolId].maxLevel ? 2 : 1) + '_0'];
          cv = spr ? this._fitIcon(spr.canvas, 40) : BM.renderIcon(toolId, 3);
        }
      }
      this.icons[toolId] = cv.toDataURL();
      return this.icons[toolId];
    },

    /** Liten top-down förhandsvisning av en karttyp. */
    mapPreview(type) {
      const world = BM.MapGenerator.generate(type, 64, 20240 + type.length * 7);
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(64, 64);
      const d = new Uint32Array(img.data.buffer);
      const T = BM.C.TERRAIN;
      for (let y = 0; y < 64; y++)
        for (let x = 0; x < 64; x++) {
          const i = y * 64 + x;
          const t = world.terrain[i];
          let col;
          if (t === T.WATER) {
            const near = world.isWater(x - 1, y) && world.isWater(x + 1, y) && world.isWater(x, y - 1) && world.isWater(x, y + 1);
            col = near ? (H2(x, y, 1) < 0.05 ? '#7cc4f2' : '#2f7fcf') : '#5fb0ea';
          } else if (t === T.SAND) col = '#e2cd8e';
          else if (t === T.FOREST) col = H2(x, y, 2) < 0.5 ? '#2c6b37' : '#3a8243';
          else col = H2(x, y, 3) < 0.15 ? '#78b852' : '#6aae47';
          d[i] = Px.col(col);
        }
      ctx.putImageData(img, 0, 0);
      return c;
    }
  };

  SpriteCache.CLIFF_D = CLIFF_D;
  BM.SpriteCache = SpriteCache;
})();
