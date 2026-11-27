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
      this.buildRoadSnow();
      this.buildHighContrast();
      this.buildBridges();
      this.buildDecor();
      this.buildPipes();
      this.buildMisc();
      this.buildBuildings();
      this.buildVehicles();
      this.ready = true;
      this.buildTime = Math.round(performance.now() - t0);
    },

    /* ======================= Terräng (alla årstider + snöstadier) ======================= */
    buildTerrain() {
      const noise = new BM.Noise(4711);
      const TONES = {
        spring: ['#7cc25a', '#88cb63', '#6eb34f'],
        summer: ['#6aae47', '#77b952', '#5e9f40'],
        autumn: ['#93a84a', '#9fb257', '#879d40'],
        winter: ['#80905c', '#8a9966', '#768654']
      };
      const FLOOR = { spring: '#5c9c40', summer: '#4f8f38', autumn: '#7d8a3a', winter: '#6b7550' };
      const SAND = { spring: '#e2cd8e', summer: '#e2cd8e', autumn: '#d8c286', winter: '#cbb985' };
      const COVER = { snow1: 0.36, snow2: 0.78, snow3: 1.1 };
      const seasonOf = (st) => (st.indexOf('snow') === 0 ? 'winter' : st);
      // Snöfläckar: brusvärde < täckningsgrad -> snö
      const snowy = (st, px, py, v) => {
        const cov = COVER[st];
        if (!cov) return null;
        // Lågfrekvent brus ger sammanhängande snöfläckar i stället för salt och peppar
        const n = noise.value((px + v * 37) * 0.13, (py + v * 11) * 0.24) * 0.9 + H2(px, py, 77 + v) * 0.1;
        if (n < cov) return Px.snowAt(1 - (n < cov - 0.1 ? 0 : 0.12) - (py % 16) * 0.004, px, py);
        return null;
      };
      for (const st of SpriteCache.GROUND) {
        const se = seasonOf(st);
        for (let tone = 0; tone < 3; tone++) {
          for (let v = 0; v < 4; v++) {
            const base = Px.hex(TONES[se][tone]);
            const b = tileBuf(0, (u, vv, px, py) => {
              const sn = snowy(st, px, py, v + tone * 4);
              if (sn != null) return sn;
              const h = H2(px, py, 31 + v * 7 + tone * 3);
              let f = 1;
              if (h < 0.07) f = 0.84;
              else if (h < 0.12) f = 0.92;
              else if (h > 0.965) f = 1.14;
              // grässtrån: små vertikala par
              if (H2(px, py - 1, 31 + v * 7 + tone * 3) < 0.07) f = 0.9;
              const fl = H2(px, py, 900 + v);
              if (se === 'spring' && fl < 0.014 && tone !== 2) return Px.col(['#ffffff', '#ffd84a', '#ff9ec4', '#c9a2ff'][Math.floor(H2(py, px, 901) * 4)]);
              if (se === 'summer' && fl < 0.004 && tone !== 2) return Px.col(v % 2 ? '#fff6c9' : '#ffd84a');
              if (se === 'autumn' && fl < 0.03) return Px.col(['#d9822b', '#c0502a', '#e0b030'][Math.floor(H2(py, px, 902) * 3)]);
              if (se === 'winter' && fl < 0.02) return Px.col('#a89a6a');
              return Px.shadeD(base, f, px, py);
            });
            const cv = b.toCanvas();
            this.s['grass_' + st + '_' + tone + '_' + v] = cv;
            if (st === 'summer') this.s['grass_' + tone + '_' + v] = cv;
          }
        }
        // Skogsmark
        for (let v = 0; v < 2; v++) {
          const base = Px.hex(FLOOR[se]);
          const cv = tileBuf(0, (u, vv, px, py) => {
            const sn = snowy(st === 'snow3' ? 'snow2' : st, px, py, v + 20);
            if (sn != null) return sn;
            const h = H2(px, py, 501 + v);
            let f = 1;
            if (h < 0.12) f = 0.82;
            else if (h > 0.94) f = 1.12;
            if (H2(px, py, 777 + v) < (se === 'autumn' ? 0.06 : 0.02)) return Px.col(se === 'autumn' ? '#c0702a' : '#7a5a34');
            return Px.shadeD(base, f, px, py);
          }).toCanvas();
          this.s['forestfloor_' + st + '_' + v] = cv;
          if (st === 'summer') this.s['forestfloor_' + v] = cv;
        }
        // Sand
        for (let v = 0; v < 3; v++) {
          const base = Px.hex(SAND[se]);
          const cv = tileBuf(0, (u, vv, px, py) => {
            const sn = snowy(st, px, py, v + 30);
            if (sn != null) return sn;
            const h = H2(px, py, 601 + v);
            let f = 1;
            if (h < 0.1) f = 0.9;
            else if (h > 0.92) f = 1.1;
            if (H2(px, py, 650 + v) < 0.012) return Px.col('#b9a26c');
            return Px.shadeD(base, f, px, py);
          }).toCanvas();
          this.s['sand_' + st + '_' + v] = cv;
          if (st === 'summer') this.s['sand_' + v] = cv;
        }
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

    /* ======================= Träd & dekor (per årstid) ======================= */
    buildDecor() {
      const bare = (buf, x, y, r, trunkTop, snow, light) => {
        const br = Px.col(light ? '#d8d6cf' : '#5a4130');
        const twigs = [
          [0, 0, 0, -r * 1.6],
          [0, -r * 0.35, -r * 0.95, -r * 1.25],
          [0, -r * 0.25, r * 0.95, -r * 1.3],
          [0, -r * 0.9, -r * 0.6, -r * 1.8],
          [0, -r * 0.8, r * 0.6, -r * 1.85]
        ];
        for (const [x0, y0, x1, y1] of twigs) {
          if (snow) buf.line(x + x0, trunkTop + y0 - 1, x + x1, trunkTop + y1 - 1, Px.col('#f4f8fc'));
          buf.line(x + x0, trunkTop + y0, x + x1, trunkTop + y1, br);
        }
      };
      const tree = (buf, x, y, kind, scale, seed, fs) => {
        const sc = scale || 1;
        const st = fs || 'summer';
        const winter = st === 'winter' || st === 'snow';
        const snow = st === 'snow';
        if (kind === 'conifer') {
          const h = Math.round(18 * sc);
          const w = 5.5 * sc;
          buf.fillRect(x, y - 3, 1, 3, Px.col('#5d3e24'));
          buf.fillRect(x - 1, y - 3, 1, 3, Px.col('#7a5430'));
          const dark = Px.hex(winter ? '#1f4f35' : '#24593a');
          const mid = Px.hex(winter ? '#29663b' : st === 'spring' ? '#357d48' : '#2f7442');
          for (let k = 0; k < h; k++) {
            const t = k / h;
            const tier = (k % 6) / 6;
            const half = Math.max(0.6, w * (1 - t) * (0.65 + tier * 0.45));
            for (let dx = -Math.ceil(half); dx <= Math.ceil(half); dx++) {
              if (Math.abs(dx) > half) continue;
              const side = dx / half;
              // Snö på granens grenvåningar
              if (snow && (k % 6 >= 4 || k === h - 1) && side < 0.6 && H2(x + dx, k, seed + 5) < 0.75) {
                buf.set(x + dx, y - 3 - k, Px.snowAt(1.05 - side * 0.15, x + dx, k));
                continue;
              }
              let f = 1.08 - side * 0.28 - t * 0.05;
              if (tier > 0.8) f *= 0.82;
              if (H2(x + dx, k, seed) < 0.12) f *= 1.18;
              buf.set(x + dx, y - 3 - k, Px.shadeD(side > 0.3 ? dark : mid, f, x + dx, k));
            }
          }
          return;
        }
        const r = 5 * sc;
        const birch = kind === 'birch';
        buf.fillRect(x, y - 5, 1, 5, Px.col(birch ? '#eeeeea' : '#5d3e24'));
        buf.fillRect(x - 1, y - 5, 1, 4, Px.col(birch ? '#cfcfc8' : '#7a5430'));
        if (birch) buf.set(x, y - 3, Px.col('#2b2b2b'));
        if (winter) {
          bare(buf, x, y, r, y - 5, snow, birch);
          return;
        }
        let base;
        if (st === 'autumn') {
          const k = H2(seed, 7, 3);
          base = Px.hex(birch ? '#e8c440' : k < 0.3 ? '#d9822b' : k < 0.55 ? '#e0b030' : k < 0.8 ? '#c0502a' : '#b8862c');
        } else if (st === 'spring') base = Px.hex(birch ? '#9ad46e' : '#7fc455');
        else base = Px.hex(birch ? '#6fb54c' : '#4c9a3d');
        const blossom = st === 'spring' && !birch && H2(seed, 2, 9) < 0.35;
        const cy = y - 5 - r;
        buf.ellipse(x + 0.5, cy, r + 0.5, r * 0.92, (dx, dy, px, py) => {
          let f = 1.1 - dx * 0.2 - dy * 0.25;
          const hh = H2(px, py, seed);
          if (blossom && hh > 0.86) return Px.col(hh > 0.93 ? '#ffffff' : '#ffb6d0');
          if (hh < 0.18) f *= 0.82;
          if (dx < -0.1 && dy < -0.2 && hh > 0.6) f *= 1.22;
          return Px.shadeD(base, f, px, py);
        });
        // Små klumpar för mjukare kontur
        buf.ellipse(x - r * 0.55, cy + r * 0.3, r * 0.5, r * 0.45, (dx, dy, px, py) => Px.shadeD(base, 0.98 - dy * 0.2, px, py));
        buf.ellipse(x + r * 0.6, cy + r * 0.25, r * 0.5, r * 0.45, (dx, dy, px, py) => Px.shadeD(base, 0.8 - dy * 0.15, px, py));
      };
      this._tree = tree;
      const TOP = 28;
      const ATOP = 18;
      for (const fs of SpriteCache.FOLIAGE) {
        // Skogsrutor: 8 varianter med 2–4 träd (samma placering alla årstider)
        for (let v = 0; v < 8; v++) {
          const b = new BM.PixelBuffer(36, 16 + TOP + 2);
          const rnd = BM.RNG(1000 + v);
          const n = 2 + Math.floor(rnd() * 3);
          const pts = [];
          for (let i = 0; i < n; i++) pts.push([0.18 + rnd() * 0.64, 0.18 + rnd() * 0.64, rnd()]);
          const scales = pts.map(() => 0.85 + rnd() * 0.3);
          const order = pts.map((p, i) => i).sort((a, c) => pts[a][0] + pts[a][1] - (pts[c][0] + pts[c][1]));
          for (const i of order) {
            const [u, vv, k] = pts[i];
            const x = Math.round(18 + (u - vv) * 16);
            const y = Math.round(TOP + (u + vv) * 8);
            tree(b, x, y, k < 0.55 ? 'conifer' : k < 0.85 ? 'leaf' : 'birch', scales[i], v * 13 + Math.floor(k * 100), fs);
          }
          b.outline(0.45);
          const cv = b.toCanvas();
          this.s['forest_' + fs + '_' + v] = cv;
          if (fs === 'summer') this.s['forest_' + v] = cv;
        }
        // Allé-träd per vägmask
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
            tree(b, x, y, 'leaf', 0.62, 300 + m * 4 + i, fs);
          });
          b.outline(0.45);
          const cv = b.toCanvas();
          this.s['avenue_' + fs + '_' + m] = cv;
          if (fs === 'summer') this.s['avenue_' + m] = cv;
        }
      }
      this.FOREST_TOP = TOP;
      this.FOREST_PADX = 2;
      this.AVENUE_TOP = ATOP;
    },

    /* ======================= Snö på vägar & högkontrastvägar ======================= */
    buildRoadSnow() {
      const shape = roadShape(0.3);
      const e = 0.075;
      for (let m = 0; m < 16; m++) {
        const straightX = (m & 5) !== 0 && (m & 10) === 0;
        const straightY = (m & 10) !== 0 && (m & 5) === 0;
        const track = (u, v) => (straightX && (Math.abs(v - 0.4) < 0.04 || Math.abs(v - 0.6) < 0.04)) || (straightY && (Math.abs(u - 0.4) < 0.04 || Math.abs(u - 0.6) < 0.04));
        for (let lv = 1; lv <= 3; lv++) {
          this.s['rsnow_' + lv + '_' + m] = tileBuf(0, (u, v, px, py) => {
            if (!shape(u, v, m)) return null;
            const n = H2(px, py, lv * 7 + m);
            const tr = track(u, v);
            if (lv === 1) {
              // Tunt lager: hjulspåren och fläckar av asfalt syns
              if (tr || n < 0.38) return null;
              return Px.snowAt(0.92, px, py);
            }
            if (lv === 2) {
              if (tr) return Px.shadeD(Px.hex('#aeb8c2'), n < 0.3 ? 0.92 : 1, px, py);
              return Px.snowAt(0.96, px, py);
            }
            if (tr && n < 0.25) return Px.shadeD(Px.hex('#c5ced8'), 1, px, py);
            return Px.snowAt(1.02, px, py);
          }).toCanvas();
        }
        // Plogad väg med snövallar längs kanterna (plogbladet har skjutit snön åt sidan)
        this.s['rbank_' + m] = tileBuf(0, (u, v, px, py) => {
          if (!shape(u, v, m)) return null;
          const e2 = e * 1.9;
          const curb = !shape(u + e, v, m) || !shape(u - e, v, m) || !shape(u, v + e, m) || !shape(u, v - e, m);
          const near = !shape(u + e2, v, m) || !shape(u - e2, v, m) || !shape(u, v + e2, m) || !shape(u, v - e2, m);
          if (!curb && !(near && H2(Math.floor(px / 2), py, 89) < 0.55)) return null;
          return Px.snowAt(curb ? 1.04 : 0.9, px, py);
        }).toCanvas();
      }
    },

    buildHighContrast() {
      const shape = roadShape(0.3);
      const e = 0.075;
      for (let type = 1; type <= 3; type++) {
        for (let m = 0; m < 16; m++) {
          const straightX = (m & 5) !== 0 && (m & 10) === 0;
          const straightY = (m & 10) !== 0 && (m & 5) === 0;
          this.s['roadhc_' + type + '_' + m] = tileBuf(0, (u, v) => {
            if (!shape(u, v, m)) return null;
            const curb = !shape(u + e, v, m) || !shape(u - e, v, m) || !shape(u, v + e, m) || !shape(u, v - e, m);
            if (curb) return Px.col('#ffffff');
            if ((straightX && Math.abs(v - 0.5) < 0.04 && Math.floor(u * 6) % 2 === 0) || (straightY && Math.abs(u - 0.5) < 0.04 && Math.floor(v * 6) % 2 === 0)) return Px.col('#ffe600');
            return Px.col(type === 1 ? '#4a3a22' : '#141414');
          }).toCanvas();
        }
      }
      // Tydligare vatten i högkontrastläge
      this.s.water_hc = tileBuf(0, (u, v) => {
        const d = Math.min(u, v, 1 - u, 1 - v);
        return Px.col(d < 0.04 ? '#9fd8ff' : '#0050c8');
      }).toCanvas();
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

    /* ======================= Byggnader (sommar + höst, vinter och snö) ======================= */
    buildBuildings() {
      const S = BS();
      this._buildingSet((key, spr) => {
        this.b[key] = spr;
      });
      this.rotor = S.rotorFrames();
      this.s.emoji = BM.ServiceSprites.emoji();
      // Årstidsvarianter: samma geometri, andra färger på gräs, buskar, träd och snö på tak och mark
      const M = Px.MODE;
      M.noGhost = true;
      for (const [mode, season, snow] of [
        ['autumn', 'autumn', false],
        ['winter', 'winter', false],
        ['snow', 'winter', true]
      ]) {
        M.season = season;
        M.snow = snow;
        this._buildingSet((key, spr) => {
          const base = this.b[key];
          if (base) (base.v || (base.v = {}))[mode] = spr.canvas;
        });
      }
      M.season = 'summer';
      M.snow = false;
      M.noGhost = false;
    },

    _buildingSet(add) {
      const S = BS();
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
      add('solar_1_0', S.solar(0));
      for (let m = 1; m < 4; m++) add('solar_c' + m, S.solar(m));
      add('coal_1_0', S.coal());
      add('pump_1_0', S.pump());
      add('tower_1_0', S.tower());
      add('lot_res', S.lot('res'));
      add('lot_com', S.lot('com'));
      add('lot_ind', S.lot('ind'));
      add('constr_1x1', S.construction(1, 1));
      add('constr_2x2', S.construction(2, 2));
      add('constr_3x3', S.construction(3, 3));
      BM.ServiceSprites.build(add);
      BM.ExtraSprites.build(add);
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
      // Kommunala fordon: brandbil, polisbil, ambulans, sopbil, servicebil, plogbil och buss
      this.veh = BM.ExtraSprites.vehicles();
      this.flames = BM.ExtraSprites.flameFrames();
      this.s.trash = BM.ExtraSprites.trashBags();
      for (const n of ['crime', 'health', 'trash', 'leak', 'fire']) this.s['icon_' + n] = BM.renderIcon(n, 1);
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
      if (def.cluster && b.cmask) return this.b[b.type + '_c' + b.cmask] || this.b[b.type + '_1_0'];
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

    /** Liten isometrisk karta (2×2 rutor) indelad i två färgade stadsdelar med hus. */
    _districtIcon() {
      const N = 2;
      const top = 30;
      const c = document.createElement('canvas');
      c.width = N * 32;
      c.height = N * 16 + top;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const cols = BM.C.DISTRICT_COLORS;
      const region = (x) => (x < 1 ? 0 : 1);
      const tt = (x, y) => [c.width / 2 + (x - y) * 16, top + (x + y) * 8];
      const poly = (pts) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
      };
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const t = tt(x, y);
          ctx.drawImage(this.s['grass_1_' + ((x + y) % 2)] || this.s.grass_1_0, t[0] - 16, t[1]);
          poly([[t[0], t[1]], [t[0] + 16, t[1] + 8], [t[0], t[1] + 16], [t[0] - 16, t[1] + 8]]);
          ctx.fillStyle = cols[region(x, y)];
          ctx.globalAlpha = 0.6;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      // Gränslinjer runt varje stadsdel
      ctx.lineWidth = 2;
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const t = tt(x, y);
          const r = region(x, y);
          const T = [t[0], t[1] + 1];
          const R = [t[0] + 15, t[1] + 8];
          const B = [t[0], t[1] + 15];
          const L = [t[0] - 15, t[1] + 8];
          const edges = [
            [x, y - 1, T, R],
            [x + 1, y, R, B],
            [x, y + 1, B, L],
            [x - 1, y, L, T]
          ];
          ctx.strokeStyle = cols[r];
          for (const [nx, ny, a, b] of edges) {
            const out = nx < 0 || ny < 0 || nx >= N || ny >= N;
            if (!out && region(nx, ny) === r) continue;
            ctx.beginPath();
            ctx.moveTo(a[0], a[1]);
            ctx.lineTo(b[0], b[1]);
            ctx.stroke();
          }
        }
      // Hus i båda stadsdelarna, ritade bakifrån och fram
      const houses = [
        [0, 0, 'res_1_0'],
        [1, 0, 'com_1_0']
      ];
      houses.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
      for (const [x, y, key] of houses) {
        const spr = this.b[key];
        if (!spr) continue;
        const t = tt(x, y);
        ctx.drawImage(spr.canvas, t[0] - spr.ax, t[1] - spr.ay);
      }
      return c;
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
        case 'cat_transit':
        case 'cat_leisure':
          cv = BM.renderIcon(toolId, 3);
          break;
        case 'district_erase':
          cv = BM.renderIcon('eraser', 3);
          break;
        case 'feature_districts':
          cv = this._fitIcon(this._districtIcon(), 40);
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

  /** Marktillstånd och lövtillstånd som förgenereras. */
  SpriteCache.GROUND = ['spring', 'summer', 'autumn', 'winter', 'snow1', 'snow2', 'snow3'];
  SpriteCache.FOLIAGE = ['spring', 'summer', 'autumn', 'winter', 'snow'];
  SpriteCache.CLIFF_D = CLIFF_D;
  BM.SpriteCache = SpriteCache;
})();
