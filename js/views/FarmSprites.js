/* Borgmästaren – pixel art för jordbruk: bondgårdar, åkrar som följer årstiderna, stängsel och betande djur (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const Px = BM.Px;
  const L = Px.LIGHT;
  const W = Px.wall;
  const R = Px.roof;
  const H2 = BM.hash2;

  const h = () => BM.BuildingSprites.helpers;
  const X = () => BM.ExtraSprites.parts;
  const snowTop = (hex, f) => (Px.MODE.snow ? Px.solid('#e9eff6') : Px.solid(hex, f));

  /* ======================= BONDGÅRDAR (2×2 rutor) ======================= */
  function block(sp, x0, y0, x1, y1, z0, z1, wall, top) {
    const w = typeof wall === 'function' ? wall : W(wall);
    sp.box(x0, y0, x1, y1, z0, z1, { left: w, right: w, top: top });
  }

  /** Ladugårdsvägg med vita knutar och en stor port med vitt kryss. */
  function barnWall(hex, side, at, width, height) {
    const w = W({ base: hex, planks: true, trim: '#f3efe4' });
    return (s, t, len, H, px, py, sd) => {
      const ls = s - (at == null ? len / 2 - width / 2 : at);
      if (sd === side && ls >= 0 && ls < width && t < height) {
        const k = ls / width;
        const v = t / height;
        const edge = ls < 0.9 || ls > width - 0.9 || t > height - 1 || Math.abs(ls - width / 2) < 0.5;
        const diag = Math.abs((k * 2) % 1 - v) < 0.13 || Math.abs((k * 2) % 1 - (1 - v)) < 0.13;
        return Px.col(edge || diag ? '#f3efe4' : '#7a2a20', L[sd]);
      }
      return w(s, t, len, H, px, py, sd);
    };
  }

  function silo(sp, x, y, r, z) {
    sp.cylinder(x, y, r, 0, z, (t, hh, px, py, top) => (top ? Px.col('#b8bec4') : Px.shadeD(Px.hex('#c9ced3'), (1.12 - (t + 1) * 0.24) * (Math.floor(hh * 24) % 5 === 0 ? 0.84 : 1), px, py)));
    sp.cone(x, y, r + 0.4, z, 4.5, (dx, dy, k, px, py) => (Px.MODE.snow && dy < 0.2 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex('#8f9aa4'), 1.15 - dx * 0.3, px, py)));
  }

  function bale(sp, x, y, z) {
    const c = sp.p(x, y, (z || 0) + 2);
    sp.buf.ellipse(c[0] + 0.5, c[1], 3, 2.6, (dx, dy, px, py) => (Px.MODE.snow && dy < -0.4 ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#dcb85a'), 1.1 - dx * 0.25 + (Math.floor(Math.hypot(dx, dy) * 3) % 2 ? -0.14 : 0), px, py)));
  }

  function tractor(sp, x, y) {
    const wheel = (wx, wy, r) => {
      const c = sp.p(wx, wy, r);
      sp.buf.ellipse(c[0] + 0.5, c[1] + 0.5, r, r, (dx, dy) => Px.col(dx * dx + dy * dy < 0.25 ? '#e8c33a' : '#26282c'));
    };
    sp.box(x, y, x + 0.16, y + 0.2, 1.5, 5, { left: Px.solid('#2f8f4a', L.L), right: Px.solid('#2f8f4a', L.R), top: snowTop('#3aa85a') });
    sp.box(x + 0.02, y - 0.12, x + 0.14, y + 0.02, 2, 8, { left: (s, t, len, H, px, py, side) => Px.col(t > 3 ? '#a8d8ee' : '#2f8f4a', L[side]), right: (s, t, len, H, px, py, side) => Px.col(t > 3 ? '#a8d8ee' : '#2f8f4a', L[side]), top: snowTop('#2f8f4a') });
    wheel(x + 0.17, y - 0.06, 2.4);
    wheel(x + 0.17, y + 0.17, 1.5);
  }

  /** Falurött: stor ladugård, vitt boningshus och silo. */
  function redFarm() {
    const { mk, yard, finish, flowers, chimney } = h();
    const sp = mk(2, 2, 46);
    yard(sp, 'grass');
    X().path(sp, 0.1, 1.28, 1.96, 1.66, '#c9b58c');
    flowers(sp, 16, 131);
    silo(sp, 1.62, 0.28, 4.4, 26);
    sp.shadow(0.14, 0.2, 1.36, 0.98, 24);
    const red = '#a5352a';
    block(sp, 0.12, 0.2, 1.36, 0.98, 0, 13, barnWall(red, 'L', null, 8, 9.5));
    sp.gableX(0.12, 0.2, 1.36, 0.98, 13, 11, 0.05, R('#5d636b', { flatMetal: true }), W({ base: red, planks: true, windows: { rows: [3], cols: [5], w: 2.6, h: 3.6, frame: '#f3efe4' } }));
    sp.shadow(1.3, 1.0, 1.84, 1.5, 16);
    block(sp, 1.36, 0.9, 1.88, 1.32, 0, 10, { base: '#f1ead6', trim: '#ffffff', planks: true, windows: { rows: [3], w: 2.4, h: 4.2, gap: 1.6, margin: 1.2 } });
    chimney(sp, 1.56, 1.0, 13, 20, '#8a4636');
    sp.gableX(1.36, 0.9, 1.88, 1.32, 10, 6, 0.05, R('#b5482f'), W({ base: '#f1ead6', planks: true }));
    tractor(sp, 0.9, 1.38);
    for (const [x, y, z] of [[0.24, 1.2, 0], [0.42, 1.16, 0], [0.33, 1.18, 4]]) bale(sp, x, y, z);
    X().tree(sp, 1.8, 1.8, 0.9, 133);
    return finish(sp);
  }

  /** Skånelänga: vitkalkade längor med halmtak runt en gårdsplan. */
  function whiteFarm() {
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 40);
    yard(sp, 'grass');
    X().path(sp, 0.52, 0.6, 1.5, 1.92, '#d8cfb8');
    sp.shadow(0.12, 0.14, 1.88, 0.62, 18);
    const thatch = R('#a98d55');
    const beam = (door) => {
      const w = W({ base: '#f4f0e4', windows: { rows: [2.5], w: 2.4, h: 4, gap: 3.6, margin: 2.4, frame: '#3f5f4a' }, door: door });
      return (s, t, len, H, px, py, side) => (t < 1.4 ? Px.col('#3b3733', L[side]) : w(s, t, len, H, px, py, side));
    };
    block(sp, 0.12, 0.14, 1.88, 0.6, 0, 9, beam({ at: 13, w: 3, h: 6.4, color: '#3f7f5a', side: 'L' }));
    sp.gableX(0.12, 0.14, 1.88, 0.6, 9, 9, 0.07, thatch, W({ base: '#f4f0e4' }));
    block(sp, 0.12, 0.62, 0.54, 1.62, 0, 8, beam(null));
    sp.gableY(0.12, 0.62, 0.54, 1.62, 8, 8, 0.06, thatch, W({ base: '#8a3b2c', planks: true }));
    block(sp, 1.48, 0.62, 1.9, 1.4, 0, 8, barnWall('#f4f0e4', 'R', null, 6, 6.6));
    sp.gableY(1.48, 0.62, 1.9, 1.4, 8, 8, 0.06, thatch, W({ base: '#8a3b2c', planks: true }));
    X().tree(sp, 1.02, 1.12, 1, 141);
    tractor(sp, 1.16, 1.62);
    bale(sp, 1.66, 1.72, 0);
    bale(sp, 1.82, 1.66, 0);
    return finish(sp);
  }

  /** Gul mangårdsbyggnad, grå lada och en väderkvarn. */
  function millFarm() {
    const { mk, yard, finish, flowers, fence, chimney } = h();
    const sp = mk(2, 2, 58);
    yard(sp, 'grass');
    X().path(sp, 0.9, 0.9, 1.14, 1.96, '#c9b58c');
    flowers(sp, 18, 151);
    // Väderkvarn
    const kx = 0.46;
    const ky = 0.42;
    for (let z = 0; z < 26; z++) {
      const r = 7 - z * 0.13;
      sp.cylinder(kx, ky, r, z, z + 1, (t, hh, px, py, top) => (top ? null : Px.shadeD(Px.hex(z < 3 ? '#8f8a80' : '#8a4a36'), (1.12 - (t + 1) * 0.22) * (z % 3 === 0 ? 0.88 : 1), px, py)));
    }
    sp.cone(kx, ky, 4.8, 26, 7, (dx, dy, k, px, py) => (Px.MODE.snow && dy < 0.2 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex('#4b4e56'), 1.15 - dx * 0.3, px, py)));
    const hub = sp.p(kx + 0.16, ky + 0.16, 27);
    for (let a = 0; a < 4; a++) {
      const ang = Math.PI / 4 + (a * Math.PI) / 2 + 0.2;
      const ex = hub[0] + Math.cos(ang) * 13;
      const ey = hub[1] + Math.sin(ang) * 13;
      sp.buf.line(hub[0], hub[1], ex, ey, Px.col('#f4f1e8'));
      const nx = -Math.sin(ang) * 1.6;
      const ny = Math.cos(ang) * 1.6;
      sp.buf.line(hub[0] + Math.cos(ang) * 4 + nx, hub[1] + Math.sin(ang) * 4 + ny, ex + nx, ey + ny, Px.col('#d8d2c2'));
    }
    sp.shadow(1.14, 0.2, 1.88, 0.86, 18);
    block(sp, 1.14, 0.16, 1.88, 0.82, 0, 12, { base: '#e9c765', trim: '#ffffff', planks: true, windows: { rows: [3], w: 2.6, h: 5, gap: 1.6, margin: 1.4 }, door: { at: 4.5, w: 3, h: 7, color: '#3f6f4e', side: 'L' } });
    chimney(sp, 1.32, 0.3, 17, 25, '#8a4636');
    sp.gableX(1.14, 0.16, 1.88, 0.82, 12, 8, 0.05, R('#a8432f'), W({ base: '#e9c765', planks: true, windows: { rows: [2], cols: [4], w: 2.6, h: 3.4 } }));
    sp.shadow(0.16, 1.16, 0.84, 1.7, 14);
    block(sp, 0.16, 1.16, 0.84, 1.7, 0, 10, barnWall('#a5352a', 'R', null, 6.4, 7.6));
    sp.gableX(0.16, 1.16, 0.84, 1.7, 10, 7, 0.05, R('#5d636b', { flatMetal: true }), W({ base: '#a5352a', planks: true }));
    // Köksträdgård
    X().flowerBed(sp, 1.3, 1.2, 1.84, 1.4, 157);
    X().flowerBed(sp, 1.3, 1.52, 1.84, 1.72, 159);
    X().tree(sp, 1.22, 1.06, 0.7, 153);
    fence(sp, '#f4f1e8', true);
    return finish(sp);
  }

  /* ======================= ÅKRAR ======================= */
  const TILE = (top, shader) => {
    const b = new BM.PixelBuffer(32, 16 + top);
    for (let py = 0; py < 16; py++)
      for (let px = 0; px < 32; px++) {
        const sx = px + 0.5 - 16;
        const sy = py + 0.5;
        const u = (sx / 16 + sy / 8) / 2;
        const v = (sy / 8 - sx / 16) / 2;
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
        shader(u, v, px, py + top, b);
      }
    return b;
  };
  const SOIL = '#7d5836';

  /**
   * Utseende per gröda och årstid. base: färg mellan raderna, row: färg på raderna, dots: småprickar [färg, andel],
   * tall: hur många pixlar grödan sticker upp, dir: rader längs x eller y.
   */
  const LOOK = {
    wheat: {
      dir: 'x',
      spring: { base: SOIL, row: '#6fae48' },
      summer: { base: '#b9a83e', row: '#dcc558', dots: ['#f0de86', 0.12], tall: 2 },
      autumn: { base: '#a88a52', row: '#cfb272', dots: ['#e6d09a', 0.08] },
      winter: { base: '#6e5238', row: '#7a7a48' }
    },
    rape: {
      dir: 'y',
      spring: { base: '#5f8a3a', row: '#86ae3c', dots: ['#f2dd3a', 0.3] },
      summer: { base: '#d8c22a', row: '#f4e040', dots: ['#8fb83c', 0.1], tall: 2 },
      autumn: { base: '#86643c', row: '#a08050' },
      winter: { base: '#6a4e36', row: '#7d6246' }
    },
    potato: {
      dir: 'y',
      spring: { base: '#694a2e', row: '#8a6440', dots: ['#6fae48', 0.08] },
      summer: { base: '#5f4429', row: '#3f8a38', dots: ['#f4f1ea', 0.07], tall: 1 },
      autumn: { base: '#5f4429', row: '#80603c', dots: ['#dcbc78', 0.14] },
      winter: { base: '#5d442e', row: '#735438' }
    },
    corn: {
      dir: 'x',
      spring: { base: SOIL, row: '#8a6440', dots: ['#7abb4c', 0.16] },
      summer: { base: '#2f6f34', row: '#4f9f42', dots: ['#e8d45a', 0.07], tall: 5 },
      autumn: { base: '#94783c', row: '#c2a254', dots: ['#f0c84a', 0.1], tall: 4 },
      winter: { base: '#6e5238', row: '#94805a' }
    }
  };
  const PASTURE = { spring: '#86c95e', summer: '#78b94e', autumn: '#a3ad56', winter: '#8c9866' };
  const VERGE = { spring: '#6fb04c', summer: '#5f9c42', autumn: '#8b9a48', winter: '#748056' };
  const COVER = { snow1: 0.36, snow2: 0.72, snow3: 1.02 };

  const COW = [
    ['.....kk..', 'wwkkwwwk.', 'wkkkwwwpp', 'wwwwkww..', 'k.k..k.k.'],
    ['.........', 'wwkkww...', 'wkkkwwkk.', 'wwwwkwwwk', 'k.k..kpp.']
  ];
  const SHEEP = [
    ['.WWWW...', 'WWWWWkk.', 'WWWWWkk.', '.WWWW...', '.k..k...'],
    ['.WWWW...', 'WWWWW...', 'WWWWWkk.', '.WWWWkk.', '.k..k...']
  ];

  function animal(rows) {
    const pal = { w: '#f6f2ea', W: '#f2eee2', k: '#2d2a2b', p: '#e8a8a0' };
    const b = new BM.PixelBuffer(rows[0].length + 2, rows.length + 2);
    rows.forEach((r, y) => r.split('').forEach((ch, x) => pal[ch] && b.set(x + 1, y + 1, Px.col(pal[ch]))));
    b.outline(0.4);
    return b.toCanvas();
  }

  const TOP = 6; // plats ovanför rutan för höga grödor

  BM.FarmSprites = {
    TOP: TOP,
    VARIANTS: 3,

    build(add) {
      add('gard_1_0', redFarm());
      add('gard_1_1', whiteFarm());
      add('gard_1_2', millFarm());
    },

    /** Markrutor för åkrarna i alla årstider och snöstadier: farm_{gröda}_{mark}_{variant}. */
    buildGround(s, grounds) {
      const noise = new BM.Noise(4711);
      for (const st of grounds) {
        const snow = st.indexOf('snow') === 0;
        const se = snow ? 'winter' : st;
        const cover = COVER[st] || 0;
        const covered = (px, py, v) => cover && noise.value((px + v * 37) * 0.13, (py + v * 11) * 0.24) * 0.9 + H2(px, py, 77 + v) * 0.1 < cover;
        for (let v = 0; v < this.VARIANTS; v++) {
          for (const crop of BM.CROPS) {
            const key = 'farm_' + crop.id + '_' + st + '_' + v;
            if (crop.id === 'pasture') {
              const base = Px.hex(PASTURE[se]);
              s[key] = TILE(TOP, (u, w, px, py, b) => {
                if (covered(px, py, v)) return b.set(px, py, Px.snowAt(1, px, py));
                const r = H2(px, py, 331 + v);
                if (se === 'spring' && r < 0.03) return b.set(px, py, Px.col(r < 0.015 ? '#ffffff' : '#ffd84a'));
                if (r > 0.9) return b.set(px, py, Px.shadeD(base, 1.16, px, py));
                b.set(px, py, Px.shadeD(base, r < 0.1 ? 0.84 : 1, px, py));
              }).toCanvas();
              continue;
            }
            const look = LOOK[crop.id];
            const c = look[se];
            const base = Px.hex(c.base);
            const row = Px.hex(c.row);
            const tall = snow && cover > 0.5 ? 0 : c.tall || 0;
            s[key] = TILE(TOP, (u, w, px, py, b) => {
              const along = look.dir === 'x' ? w : u;
              const onRow = Math.floor(along * 10) % 2 === 0;
              const snowHere = covered(px, py, v) && (!onRow || cover > 0.8);
              const r = H2(px, py, 371 + v * 5);
              let col;
              if (snowHere) col = Px.snowAt(onRow ? 0.9 : 1, px, py);
              else if (onRow && c.dots && r < c.dots[1] * 2) col = Px.col(c.dots[0]);
              else col = Px.shadeD(onRow ? row : base, r > 0.9 ? 1.14 : r < 0.12 ? 0.86 : 1, px, py);
              b.set(px, py, col);
              // Höga grödor: ljusare toppar som sticker upp ovanför marken
              if (tall && onRow && !snowHere) for (let z = 1; z <= tall; z++) b.set(px, py - z, z === tall ? (c.dots && r < c.dots[1] * 2 ? Px.col(c.dots[0]) : Px.shadeD(row, 1.16, px, py)) : Px.shadeD(row, 0.94, px, py));
            }).toCanvas();
          }
        }
        // Gräsren mellan olika fält. Bit: 0 = -x, 1 = -y, 2 = +x, 3 = +y
        const verge = Px.hex(VERGE[se]);
        for (let bit = 0; bit < 4; bit++) {
          s['farm_edge_' + st + '_' + bit] = TILE(0, (u, w, px, py, b) => {
            const d = [u, w, 1 - u, 1 - w][bit];
            if (d > 0.1) return;
            if (covered(px, py, 1)) return b.set(px, py, Px.snowAt(1, px, py));
            b.set(px, py, Px.shadeD(verge, d > 0.065 ? 0.8 : H2(px, py, 391) < 0.2 ? 1.15 : 1, px, py));
          }).toCanvas();
        }
      }
      // Utmålad mark som ännu inte är odlad
      const mark = Px.hex('#d98a3a');
      s.farm_marked = TILE(0, (u, w, px, py, b) => {
        const d = Math.min(u, w, 1 - u, 1 - w);
        b.set(px, py, Px.pack(mark[0], mark[1], mark[2], d < 0.07 ? 215 : Math.floor(w * 10) % 2 ? 120 : 62));
      }).toCanvas();
      // Trästängsel runt betesmark, en bild per sida
      for (let bit = 0; bit < 4; bit++) {
        const sp = new BM.IsoSprite(1, 1, 5, 0, 1);
        const e = 0.06;
        const a = [[e, e], [e, e], [1 - e, e], [e, 1 - e]][bit];
        const c = [[e, 1 - e], [1 - e, e], [1 - e, 1 - e], [1 - e, 1 - e]][bit];
        for (const z of [1.6, 3.4]) sp.line3([a[0], a[1], z], [c[0], c[1], z], Px.col(z > 2 ? '#b98d5c' : '#94683e'));
        for (const t of [0, 0.5, 1]) sp.line3([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, 0], [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, 4], Px.col('#75502f'));
        s['farm_fence_' + bit] = sp.buf.toCanvas();
      }
      // Höbal på stubbåkern och fågelskrämma i potatislandet
      const bl = new BM.PixelBuffer(10, 9);
      bl.ellipse(5, 4.5, 3.6, 3.2, (dx, dy, px, py) => Px.shadeD(Px.hex('#e0bc5e'), 1.12 - dx * 0.25 + (Math.floor(Math.hypot(dx, dy) * 3) % 2 ? -0.16 : 0), px, py));
      bl.outline(0.4);
      s.farm_bale = bl.toCanvas();
      const sc = new BM.PixelBuffer(11, 15);
      ['....nnn....', '...nnnnn...', '....fff....', '....fff....', '.bbbrrrbbb.', '....rrr....', '....rrr....', '....rrr....', '.....s.....', '.....s.....', '.....s.....'].forEach((r, y) =>
        r.split('').forEach((ch, x) => {
          const col = { n: '#6b4426', f: '#ecc98e', b: '#b98d5c', r: '#c8463a', s: '#75502f' }[ch];
          if (col) sc.set(x, y + 2, Px.col(col));
        })
      );
      sc.outline(0.4);
      s.farm_scarecrow = sc.toCanvas();
      s.cow = COW.map(animal);
      s.sheep = SHEEP.map(animal);
    }
  };
})();
