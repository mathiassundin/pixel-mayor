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
      BM.FarmSprites.buildGround(this.s, SpriteCache.GROUND);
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
        // Berg: ett block per höjd. Toppen är en upphöjd romb och sidorna går ner till marken, avsats för avsats.
        // Avsatserna blir högre in mot mitten, så att berget blir brantare mot toppen. De högsta topparna har snö
        // året runt, och på vintern ligger snö även på avsatserna.
        const HP = SpriteCache.MTN_H;
        const MAX = BM.World.MOUNTAIN_MAX;
        const ROCK = Px.hex('#8f8a80');
        const ROCK_D = Px.hex('#6f6a62');
        const CAP = { spring: 0.55, summer: 0.32, autumn: 0.6, winter: 0.85 };
        const grass = Px.hex(TONES[se][2]);
        for (let h = 1; h <= MAX; h++) {
          const cov = Math.max(COVER[st] || 0, h >= 5 ? 1.2 : h === 4 ? CAP[se] : 0);
          for (let v = 0; v < 2; v++) {
            const D = HP[h];
            const b = new BM.PixelBuffer(32, 16 + D);
            for (let py = 0; py < b.h; py++)
              for (let px = 0; px < 32; px++) {
                const sx = px + 0.5 - 16;
                const sy = py + 0.5;
                const u = (sx / 16 + sy / 8) / 2;
                const w = (sy / 8 - sx / 16) / 2;
                if (u >= 0 && u < 1 && w >= 0 && w < 1) {
                  // Toppen: snö, gräs på de lägsta avsatserna, annars sten
                  const n = noise.value((px + v * 41 + h * 13) * 0.2, (py + v * 17) * 0.35);
                  if (n < cov) b.set(px, py, Px.snowAt(n < cov - 0.12 ? 1 : 0.88, px, py));
                  else if ((h === 1 && n > 0.3) || (h === 2 && n > 0.62 && se !== 'winter')) b.set(px, py, Px.shadeD(grass, H2(px, py, 951 + v) < 0.1 ? 0.88 : 1, px, py));
                  else {
                    const r = H2(px, py, 961 + v + h * 3);
                    b.set(px, py, Px.shadeD(ROCK, r < 0.08 ? 0.84 : r > 0.93 ? 1.18 : 1.05, px, py));
                  }
                  continue;
                }
                // Sidorna: vänster i ljus, höger i skugga
                const left = px < 16;
                const d = left ? sy - (sx / 2 + 16) : sy - (16 - sx / 2);
                if (d < 0 || d >= D) continue;
                let f = (left ? 0.95 : 0.7) * (1 - (d / D) * 0.12);
                const r = H2(px, py, 971 + v + h);
                if (r < 0.07) f *= 0.8;
                else if (r > 0.94) f *= 1.15;
                // Avsats: där en lägre nivå slutar
                const ledge = d >= 1 && HP.indexOf(Math.round(D - d)) > 0;
                if (ledge && COVER[st] && H2(px, py, 981 + v) < 0.85) b.set(px, py, Px.snowAt(0.9, px, py));
                else b.set(px, py, Px.shadeD(d >= D - 1 ? ROCK_D : ROCK, ledge ? f * 1.15 : f, px, py));
              }
            this.s['mtn_' + st + '_' + h + '_' + v] = b.toCanvas();
          }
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
      // Brobanan ligger i samma plan som vägen så att den fortsätter sömlöst från land.
      // Varje bro består av två delar: banan (med balksida, skugga och stöd) och räcket,
      // så att snö och plogning kan ritas på banan mellan dem.
      // Nyckel: bridge_{c|w}_{mask}_{landfästen}_{stöd}_{d|r}
      //   c = betongbro (asfalt/allé), w = träbro (grusväg)
      //   mask = vägriktningar (1 = -x, 2 = -y, 4 = +x, 8 = +y)
      //   landfästen = de riktningar i mask där grannrutan är land
      const TOP = 8;
      const HW = 0.36; // brobanans halva bredd (vägen på land: 0.3)
      const RW = 0.29; // körbanans halva bredd
      const DEPTH = 3; // balkens höjd under banan
      for (const kind of ['c', 'w']) {
        const wood = kind === 'w';
        for (let m = 0; m < 16; m++) {
          for (let ends = 0; ends < 16; ends++) {
            if ((ends & m) !== ends) continue;
            for (let pil = 0; pil < 2; pil++) {
              const d = this._bridgeDeck(m, ends, pil, wood, TOP, HW, RW, DEPTH);
              const r = this._bridgeRail(m, ends, wood, TOP, HW);
              this.s['bridge_' + kind + '_' + m + '_' + ends + '_' + pil + '_d'] = d;
              this.s['bridge_' + kind + '_' + m + '_' + ends + '_' + pil + '_r'] = r;
            }
          }
        }
      }
      this.BRIDGE_TOP = TOP;
    },

    /** Rektanglar (u0, v0, u1, v1) som brobanan täcker: mitten plus en arm per vägriktning. */
    _bridgeRects(m, HW) {
      const a = 0.5 - HW;
      const b = 0.5 + HW;
      const out = [[a, a, b, b]];
      if (m & 1) out.push([0, a, a, b]);
      if (m & 4) out.push([b, a, 1, b]);
      if (m & 2) out.push([a, 0, b, a]);
      if (m & 8) out.push([a, b, b, 1]);
      return out;
    },

    _bridgeDeck(m, ends, pil, wood, TOP, HW, RW, DEPTH) {
      const sp = new BM.IsoSprite(1, 1, TOP, 6, 10);
      const a = 0.5 - HW;
      const b = 0.5 + HW;
      const along = (m & 5) && !(m & 10) ? 'x' : (m & 10) && !(m & 5) ? 'y' : null;
      // Skugga på vattnet framför bron
      const sh = Px.pack(8, 24, 40, 70);
      const u0 = m & 1 ? 0 : a;
      const u1 = m & 4 ? 1 : b;
      const v0 = m & 2 ? 0 : a;
      const v1 = m & 8 ? 1 : b;
      if (!(m & 8)) sp.flat(u0, b, u1, Math.min(1.25, b + 0.2), -DEPTH - 1, () => sh);
      if (!(m & 4)) sp.flat(b, v0, Math.min(1.25, b + 0.2), v1, -DEPTH - 1, () => sh);
      // Stöd (pelare) mitt under banan, på varannan ruta och aldrig vid landfästen
      if (pil && !ends) {
        const col = (t, hh, px, py, top) => (top ? null : Px.shadeD(Px.hex(wood ? '#6b4a2a' : '#9a958c'), 1.05 - (t + 1) * 0.25, px, py));
        sp.cylinder(0.5, 0.5, 3, -DEPTH - 7, -DEPTH, col);
        sp.buf.ellipse(sp.p(0.5, 0.5, -DEPTH - 7)[0] + 0.5, sp.p(0.5, 0.5, -DEPTH - 7)[1] + 0.5, 5, 2, (dx, dy) => (Math.abs(Math.hypot(dx, dy) - 0.85) < 0.2 ? Px.pack(220, 238, 255, 150) : null));
      }
      // Balksidor som hänger ned mot vattnet (synliga sidor: +y och +x)
      const nearEnd = (uu, vv) => (ends & 1 && uu < 0.3) || (ends & 4 && uu > 0.7) || (ends & 2 && vv < 0.3) || (ends & 8 && vv > 0.7);
      const face = (fixedU, fixedV) => (s, t, len, H, px, py, side) => {
        const uu = fixedU != null ? fixedU : s / 16 + (fixedV.u0 || 0);
        const vv = fixedV && fixedV.v != null ? fixedV.v : (fixedU != null ? s / 16 + fixedU.v0 : 0);
        const f = Px.LIGHT[side] * (t < 1 ? 0.8 : 1);
        if (nearEnd(uu, vv)) return Px.shadeD(Px.hex(Math.floor(t) % 2 === (Math.floor(s / 3) % 2) ? '#9a8f80' : '#8a8072'), f, px, py);
        if (wood) return Px.col(t > H - 1 ? '#8e6238' : '#5e4026', f);
        return Px.col(t > H - 1 ? '#b8b4ab' : '#857f76', f);
      };
      if (!(m & 8)) sp.wallL(u0, u1, b, -DEPTH, 0, (s, t, len, H, px, py, side) => face(null, { u0: u0, v: b })(s, t, len, H, px, py, side));
      if (!(m & 4)) sp.wallR(v0, v1, b, -DEPTH, 0, (s, t, len, H, px, py, side) => {
        const vv = v0 + (1 - s / len) * (v1 - v0);
        const f = Px.LIGHT[side] * (t < 1 ? 0.8 : 1);
        if (nearEnd(b, vv)) return Px.shadeD(Px.hex(Math.floor(t) % 2 === (Math.floor(s / 3) % 2) ? '#9a8f80' : '#8a8072'), f, px, py);
        if (wood) return Px.col(t > H - 1 ? '#8e6238' : '#5e4026', f);
        return Px.col(t > H - 1 ? '#b8b4ab' : '#857f76', f);
      });
      // Brobanan
      const asphalt = Px.hex('#5d6168');
      for (const [x0, y0, x1, y1] of this._bridgeRects(m, HW)) {
        sp.flat(x0, y0, x1, y1, 0, (s, t, lx, ly, px, py) => {
          const u = x0 + s / 16;
          const v = y0 + t / 16;
          if (wood) {
            // Plankor tvärs över bron
            const k = along === 'y' ? v : u;
            const pl = Math.floor(k * 16);
            if (pl % 3 === 2) return Px.col('#5e4026');
            return Px.shadeD(Px.hex(pl % 2 ? '#a8774a' : '#9a6b40'), H2(px, py, 7) < 0.1 ? 0.9 : 1, px, py);
          }
          const inRoadV = Math.abs(v - 0.5) < RW;
          const inRoadU = Math.abs(u - 0.5) < RW;
          const road = (along === 'x' && inRoadV) || (along === 'y' && inRoadU) || (!along && ((inRoadU && inRoadV) || (inRoadV && (u < a || u > b)) || (inRoadU && (v < a || v > b))));
          if (!road) {
            // Gångbana med fogar
            const k = along === 'y' ? v : u;
            return Px.shadeD(Px.hex('#b9b5ac'), Math.floor(k * 16) % 4 === 0 ? 0.9 : 1, px, py);
          }
          if (along === 'x' && Math.abs(v - 0.5) < 0.03 && Math.floor(u * 6) % 2 === 0) return Px.col('#ecebe2');
          if (along === 'y' && Math.abs(u - 0.5) < 0.03 && Math.floor(v * 6) % 2 === 0) return Px.col('#ecebe2');
          return Px.shadeD(asphalt, H2(px, py, 5) < 0.1 ? 0.92 : 1, px, py);
        });
      }
      return sp.finish(false).canvas;
    },

    /** Räcken längs brons fria sidor. Bakre räcken ritas före de främre. */
    _bridgeRail(m, ends, wood, TOP, HW) {
      const sp = new BM.IsoSprite(1, 1, TOP, 6, 10);
      const a = 0.5 - HW + 0.03;
      const b = 0.5 + HW - 0.03;
      const post = Px.col(wood ? '#5e4026' : '#d6d3cb');
      const rail = Px.col(wood ? '#8e6238' : '#f2f0ea');
      const railD = Px.col(wood ? '#6b4a2a' : '#a9a6a0');
      const H = wood ? 3 : 3.5;
      const seg = (p0, p1) => {
        // p = [u, v]
        const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const n = Math.max(1, Math.round(len / 0.2));
        for (let i = 0; i <= n; i++) {
          const u = p0[0] + ((p1[0] - p0[0]) * i) / n;
          const v = p0[1] + ((p1[1] - p0[1]) * i) / n;
          sp.line3([u, v, 0], [u, v, H], post);
        }
        sp.line3([p0[0], p0[1], H], [p1[0], p1[1], H], rail);
        sp.line3([p0[0], p0[1], H * 0.45], [p1[0], p1[1], H * 0.45], railD);
      };
      // Räckessegment per sida: [p0, p1, bak?]
      const segs = [];
      const A = 0.5 - HW + 0.03;
      const B = 0.5 + HW - 0.03;
      // Sidor längs x (v = konstant)
      const xs = (v, back) => {
        // Mitten om tvärriktningen inte är ansluten
        if (!(m & (back ? 2 : 8))) segs.push([[A, v], [B, v], back]);
        if (m & 1) segs.push([[0, v], [A, v], back]);
        if (m & 4) segs.push([[B, v], [1, v], back]);
      };
      const ys = (u, back) => {
        if (!(m & (back ? 1 : 4))) segs.push([[u, A], [u, B], back]);
        if (m & 2) segs.push([[u, 0], [u, A], back]);
        if (m & 8) segs.push([[u, B], [u, 1], back]);
      };
      xs(A, true);
      ys(A, true);
      xs(B, false);
      ys(B, false);
      // Ta bort segment som skulle korsa en ansluten arm
      const keep = segs.filter(([p0, p1]) => {
        const mu = (p0[0] + p1[0]) / 2;
        const mv = (p0[1] + p1[1]) / 2;
        if (m & 2 && mv < A && Math.abs(mu - 0.5) < HW - 0.05) return false;
        if (m & 8 && mv > B && Math.abs(mu - 0.5) < HW - 0.05) return false;
        if (m & 1 && mu < A && Math.abs(mv - 0.5) < HW - 0.05) return false;
        if (m & 4 && mu > B && Math.abs(mv - 0.5) < HW - 0.05) return false;
        return true;
      });
      keep.sort((s1, s2) => (s2[2] ? 1 : 0) - (s1[2] ? 1 : 0));
      for (const [p0, p1] of keep) seg(p0, p1);
      // Kraftigare stolpar vid landfästena
      const endPost = (u, v) => {
        sp.line3([u, v, 0], [u, v, H + 1.5], Px.col(wood ? '#4a3220' : '#9a958c'));
        sp.line3([u + 0.02, v, 0], [u + 0.02, v, H + 1.5], Px.col(wood ? '#6b4a2a' : '#c9c5ba'));
      };
      if (ends & 1) {
        endPost(0.02, A);
        endPost(0.02, B);
      }
      if (ends & 4) {
        endPost(0.98, A);
        endPost(0.98, B);
      }
      if (ends & 2) {
        endPost(A, 0.02);
        endPost(B, 0.02);
      }
      if (ends & 8) {
        endPost(A, 0.98);
        endPost(B, 0.98);
      }
      return sp.finish(false).canvas;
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
      // Elens räckvidd: gul där elen räcker, orange där nätet har för lite el
      this.s.tint_power = tint(255, 220, 60, 85);
      this.s.tint_powershort = tint(255, 70, 30, 120);
      // Befintliga vägar när man bygger väg i snö: klarblått syns tydligt mot både snö och gräs
      this.s.tint_road = tint(60, 140, 255, 130);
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
      add('pump_l_1_0', S.pumpL());
      add('lot_res', S.lot('res'));
      add('lot_com', S.lot('com'));
      add('lot_ind', S.lot('ind'));
      add('lot_tech', S.lot('tech'));
      add('constr_1x1', S.construction(1, 1));
      add('constr_2x2', S.construction(2, 2));
      add('constr_3x3', S.construction(3, 3));
      add('constr_4x4', S.construction(4, 4));
      BM.ServiceSprites.build(add);
      BM.ExtraSprites.build(add);
      BM.CitySprites.build(add);
      BM.ZoneSprites.build(add);
      BM.TechSprites.build(add);
      BM.ProfileSprites.build(add);
      BM.CivicSprites.build(add);
      BM.StationSprites.build(add);
      BM.FarmSprites.build(add);
      BM.TourismSprites.build(add);
    },

    /** Färgad rutmarkering för en stadsdel (cachas per färg). */
    districtTint(hex) {
      const key = 'dt_' + hex;
      if (!this.s[key]) {
        const c = Px.hex(hex);
        // Jämn färg utan rutkant: stadsdelens gräns ritas som en egen linje runt hela området
        this.s[key] = tileBuf(0, () => Px.pack(c[0], c[1], c[2], 105)).toCanvas();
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
      for (const n of ['crime', 'health', 'trash', 'leak', 'fire', 'ticket', 'flask', 'telescope']) this.s['icon_' + n] = BM.renderIcon(n, 1);
      this.s.icon_build = BM.renderIcon('cat_service', 1);
      for (const k of Object.keys(BM.ERRANDS)) this.s[BM.ERRANDS[k].icon] = this._bubble(BM.renderIcon(BM.ERRANDS[k].icon, 1));
    },

    /** Ljus pratbubbla runt en liten ikon. Spetsen pekar nedåt. */
    _bubble(icon) {
      const W = icon.width + 4;
      const H = icon.height + 4;
      const out = document.createElement('canvas');
      out.width = W;
      out.height = H + 3;
      const ctx = out.getContext('2d');
      const m = W >> 1;
      ctx.fillStyle = '#1b1a24';
      ctx.fillRect(1, 0, W - 2, H);
      ctx.fillRect(0, 1, W, H - 2);
      ctx.fillRect(m - 2, H, 4, 1);
      ctx.fillRect(m - 1, H + 1, 2, 1);
      ctx.fillStyle = '#fff6df';
      ctx.fillRect(1, 1, W - 2, H - 2);
      ctx.fillRect(m - 1, H - 1, 2, 2);
      ctx.drawImage(icon, 2, 2);
      return out;
    },

    /* ======================= Fotgängare ======================= */
    /**
     * En liten invånare, 2 pixlar bred. look = { shirt, pants, hair, kid }, frame = 0 (står still), 1 eller 2 (steg),
     * back = sedd bakifrån (på väg bort från betraktaren). Bilderna skapas när de behövs första gången.
     */
    walker(look, frame, back) {
      const key = look.shirt + '.' + look.pants + '.' + look.hair + '.' + (look.kid ? 1 : 0) + '.' + frame + '.' + (back ? 1 : 0);
      const cache = this._walkers || (this._walkers = {});
      if (cache[key]) return cache[key];
      const SHIRT = ['#e04436', '#3c95e0', '#ffd23f', '#3aa860', '#ff7aa8', '#9a6ad8', '#f08a3d', '#e6e2d6'];
      const PANTS = ['#2d3b55', '#3b3b3b', '#5b4a3a'];
      const HAIR = ['#2a1d14', '#6b4a2b', '#d8b25a', '#a8a8a8'];
      const SKIN = '#f1c9a0';
      const kid = look.kid;
      const h = kid ? 5 : 7;
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = h;
      const g = c.getContext('2d');
      const px = (x, y, col) => {
        g.fillStyle = col;
        g.fillRect(x, y, 1, 1);
      };
      const hair = HAIR[look.hair % HAIR.length];
      const shirt = SHIRT[look.shirt % SHIRT.length];
      const pants = PANTS[look.pants % PANTS.length];
      // Huvud: hår överst, ansikte framifrån eller hår bakifrån
      px(0, 0, hair);
      px(1, 0, hair);
      px(0, 1, back ? hair : SKIN);
      px(1, 1, back ? hair : SKIN);
      const body = kid ? 1 : 2;
      for (let y = 2; y < 2 + body; y++) {
        px(0, y, shirt);
        px(1, y, shirt);
      }
      const legs = 2 + body;
      if (!kid) {
        px(0, legs, pants);
        px(1, legs, pants);
      }
      // Benen: stilla står den på båda, annars växlar stegen mellan vänster och höger ben
      const ly = h - 1;
      if (frame === 0) {
        px(0, ly, pants);
        px(1, ly, pants);
      } else px(frame === 1 ? 0 : 1, ly, pants);
      cache[key] = c;
      return c;
    },

    /** En liten hund, 3×2 pixlar. */
    dog(frame) {
      const cache = this._dogs || (this._dogs = []);
      if (cache[frame]) return cache[frame];
      const c = document.createElement('canvas');
      c.width = 3;
      c.height = 2;
      const g = c.getContext('2d');
      g.fillStyle = '#7a5230';
      g.fillRect(0, 0, 3, 1);
      g.fillRect(2, 0, 1, 1);
      g.fillStyle = '#4e331d';
      if (frame) {
        g.fillRect(0, 1, 1, 1);
        g.fillRect(2, 1, 1, 1);
      } else g.fillRect(1, 1, 1, 1);
      cache[frame] = c;
      return c;
    },

    /** Var huvudentrén syns på ett sammanslaget hus: långsidan (L), kortsidan (R) eller på baksidan (N). */
    _doorSide(b) {
      if (b.front === 1) return b.w > b.h ? 'L' : 'R';
      if (b.front === 0) return b.w > b.h ? 'R' : 'L';
      return 'N';
    },

    /** Väljer sprite för en byggnad. */
    buildingSprite(b) {
      const def = BM.BUILDINGS[b.type];
      // Avlånga byggnader är ritade längs x-axeln och speglas av kartvyn
      const foot = Math.max(b.w, b.h) + 'x' + Math.min(b.w, b.h);
      if (b.constr > 0) return this.b['constr_' + foot];
      if (def.kind === 'ruin') return this.b['ruin_' + foot + '_' + (b.variant % 2)];
      // Skridskobanan följer kalendern: isen ligger bara december–februari
      if (def.seasonal === 'winter' && this.seasonId !== 'winter') return this.b[b.type + '_closed'];
      if (def.growable) {
        if (b.level === 0) return this.b['lot_' + def.kind];
        if (b.merged) return this.b[b.type + '_m' + b.level + this._doorSide(b) + '_' + BM.ZoneSprites.look(b.x, b.y, BM.CitySprites.MERGED_LOOKS, 20 + b.level)];
        // Radhus i villaförorter
        const Z = BM.ZoneSprites;
        if (b.type === 'res' && b.level === 2 && b.prof === 'suburb' && b.variant % 2 === 0) return this.b['res_2_r' + Z.look(b.x, b.y, Z.ROWS, 9)];
        // Stadsdelens planering: egna hus för villaförort, tät stad och miljöprofil
        const pk = BM.ProfileSprites.pick(b);
        if (pk && this.b[pk]) return this.b[pk];
        return this.b[b.type + '_' + b.level + '_' + Z.look(b.x, b.y, Z.count(b.type, b.level), b.level)];
      }
      if (def.kind === 'farm') return this.b[b.type + '_1_' + (b.variant % 3)];
      // Påbyggnader: en bild per kombination
      if (b.ups) return this.b[b.type + '_u' + b.ups] || this.b[b.type + '_1_0'];
      if (def.cluster && b.cmask) return this.b[b.type + '_c' + b.cmask] || this.b[b.type + '_1_0'];
      return this.b[b.type + '_' + (def.maxLevel ? b.level : 1) + '_0'];
    },

    /* ======================= Ikoner till UI ======================= */
    /** Lägger ett rött kryss med mörk kant i nedre högra hörnet av en ikon (rivningsverktygen). */
    _crossed(cv) {
      const ctx = cv.getContext('2d');
      const n = Math.round(cv.width * 0.45);
      const x0 = cv.width - n - 1;
      const y0 = cv.height - n - 1;
      const dot = (x, y, s, c) => {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, s, s);
      };
      for (let i = 0; i < n; i++) {
        dot(x0 + i - 1, y0 + i - 1, 5, '#1b1a24');
        dot(x0 + n - i - 4, y0 + i - 1, 5, '#1b1a24');
      }
      for (let i = 0; i < n; i++) {
        dot(x0 + i, y0 + i, 3, '#e04436');
        dot(x0 + n - i - 3, y0 + i, 3, '#e04436');
      }
      return cv;
    },

    /**
     * Lägger en pil med mörk kant i nedre högra hörnet av en ikon: grön uppåt (uppgradera) eller orange nedåt (nedgradera).
     */
    _arrow(cv, down) {
      const ctx = cv.getContext('2d');
      const n = Math.round(cv.width * 0.42); // pilens höjd
      const x0 = cv.width - n - 1;
      const y0 = cv.height - n - 1;
      const mid = x0 + Math.floor(n / 2);
      const head = Math.ceil(n / 2);
      const sw = Math.max(3, Math.round(n / 4));
      // Rad i pilen räknat från spetsen. Nedåtpilen är spegelvänd i höjdled.
      const rect = (x, i, w, hgt) => ctx.fillRect(x, down ? y0 + n - i - hgt : y0 + i, w, hgt);
      const draw = (grow, col) => {
        ctx.fillStyle = col;
        // Pilspets: en triangel som blir bredare bort från spetsen
        for (let i = 0; i < head; i++) rect(mid - i - grow, i - grow, i * 2 + 1 + grow * 2, 1 + grow * 2);
        // Skaft
        rect(mid - Math.floor(sw / 2) - grow, head - grow, sw + grow * 2, n - head + grow * 2);
      };
      draw(1, '#1b1a24');
      draw(0, down ? '#e8772e' : '#5bc04a');
      return cv;
    },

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
        case 'road_upgrade':
          cv = this._arrow(this._fitIcon(this._tileWith(['grass_1_0', 'road_1_5']), 40), false);
          break;
        case 'road_downgrade': {
          // Trädallé som nedgraderas
          const c = document.createElement('canvas');
          c.width = 36;
          c.height = 16 + this.AVENUE_TOP + 2;
          const ctx = c.getContext('2d');
          ctx.drawImage(this.s.grass_1_0, 2, this.AVENUE_TOP);
          ctx.drawImage(this.s.road_2_5, 2, this.AVENUE_TOP);
          ctx.drawImage(this.s.avenue_5, 0, 0);
          cv = this._arrow(this._fitIcon(c, 40), true);
          break;
        }
        // Rivningsverktygen: samma bild som det som tas bort, med ett rött kryss
        case 'erase_road':
          cv = this._crossed(this._fitIcon(this._tileWith(['grass_1_0', 'road_2_5']), 40));
          break;
        case 'erase_power':
          cv = this._crossed(this._fitIcon(this.s.pole, 40));
          break;
        case 'erase_pipe': {
          const c = document.createElement('canvas');
          c.width = 36;
          c.height = 22;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#0e2340';
          ctx.fillRect(0, 0, 36, 22);
          ctx.drawImage(this.s.pipe_1_5, 0, 0);
          cv = this._crossed(this._fitIcon(c, 40));
          break;
        }
        case 'erase_zone':
          cv = this._crossed(this._fitIcon(this.b.lot_res.canvas, 40));
          break;
        case 'off':
          cv = this._fitIcon(this.b.off_2_0.canvas, 40);
          break;
        case 'tech':
          cv = this._fitIcon(this.b.tech_2_0.canvas, 40);
          break;
        case 'farm':
          cv = this._fitIcon(this.b.gard_1_0.canvas, 40);
          break;
        case 'district':
          cv = BM.renderIcon('district', 3);
          break;
        case 'cat_transit':
        case 'cat_leisure':
        case 'cat_deco':
          cv = BM.renderIcon(toolId, 3);
          break;
        case 'feature_taxes':
          cv = BM.renderIcon('coin', 3);
          break;
        case 'feature_tourism':
          cv = BM.renderIcon('cat_tourism', 3);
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
          const spr = BM.BUILDINGS[toolId] && this.b[toolId + '_1_0'];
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
          else if (t === T.MOUNTAIN) {
            // Snö på toppen, sten på sluttningarna
            const lv = world.mountainLevels()[i];
            col = lv >= 5 ? '#eef2f5' : lv >= 2 ? '#8f8a80' : '#a29d92';
          }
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
  /** Bergets höjd i pixlar för varje nivå (index = nivå, 1 = bergsfot). Brantare in mot toppen. */
  SpriteCache.MTN_H = [0, 5, 11, 18, 26, 35, 44, 53, 62];
  BM.SpriteCache = SpriteCache;
})();
