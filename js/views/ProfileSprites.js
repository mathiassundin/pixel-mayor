/* Borgmästaren – hus som visar stadsdelens planering: villaförort, tät stad och miljöprofil (View) */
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
  const Z = () => BM.ZoneSprites.parts;

  /* ---------------- Gemensamma delar ---------------- */
  /** Grönska på tak och balkonger som följer årstiden. */
  const leafy = () => (Px.MODE.season === 'winter' ? '#879660' : Px.MODE.season === 'autumn' ? '#95a94b' : '#6fae4d');
  /** Sedumtak (platt) med kant. */
  const sedum = (rim) => Px.flatRoof(leafy(), rim || '#8a8378', 1);

  /** Lutande solpanel: bakkanten (y0) ligger högre än framkanten (y1). */
  function solarPanel(sp, x0, y0, x1, y1, z, tilt) {
    const P = sp.p(x0, y0, z + tilt);
    const A = sp.sub(sp.p(x1, y0, z + tilt), P);
    const B = sp.sub(sp.p(x0, y1, z), P);
    sp.buf.face(P, A, B, (u, v, px, py) => {
      if (Px.MODE.snow && H2(px, py, 2) < 0.5) return Px.col('#e9eff6');
      if (u < 0.03 || u > 0.97 || v < 0.06 || v > 0.94) return Px.col('#c9ced6');
      return Px.col(Math.floor(u * 9) % 2 ? '#26467e' : '#3a62a4', v < 0.5 ? 1.08 : 1);
    });
  }

  /** Cykel parkerad längs x-axeln. */
  function bike(sp, x, y, hex) {
    const a = sp.p(x, y, 1.5);
    const b = sp.p(x + 0.12, y, 1.5);
    const tyre = Px.col('#2a2a30');
    for (const c of [a, b]) {
      sp.buf.set(c[0] - 1, c[1], tyre);
      sp.buf.set(c[0] + 1, c[1], tyre);
      sp.buf.set(c[0], c[1] - 1, tyre);
      sp.buf.set(c[0], c[1] + 1, tyre);
    }
    sp.buf.line(a[0], a[1] - 1, b[0], b[1] - 2, Px.col(hex));
  }

  /** Balkongplatta längs framsidan (y = y1) med räcke. */
  function balcony(sp, x0, x1, y1, z, hex) {
    const c = hex || '#e8e4da';
    sp.box(x0, y1, x1, y1 + 0.07, z, z + 0.8, { left: Px.solid(c, 0.95), right: Px.solid(c, 0.7), top: Px.solid(c, 1.05) });
    sp.wallL(x0, x1, y1 + 0.07, z + 0.8, z + 2.8, (s, t, len, H, px, py, side) => (Math.floor(s) % 2 === 0 || t > H - 0.8 ? Px.col('#2f3338', L[side]) : null));
  }

  /** Odlingslåda med grönsaksrader (bruna på vintern). */
  function plantBox(sp, x0, y0, x1, y1) {
    const wood = '#8a5a35';
    const M = Px.MODE;
    sp.box(x0, y0, x1, y1, 0, 1.6, {
      left: Px.solid(wood, 0.95),
      right: Px.solid(wood, 0.7),
      top: (s, t, lx, ly, px, py) => {
        if (M.snow) return Px.snowAt(1, px, py);
        if (M.season === 'winter') return Px.shadeD(Px.hex('#6e5238'), 1, px, py);
        return Math.floor(s) % 2 ? Px.shadeD(Px.hex('#4a9440'), 1.05, px, py) : Px.col('#6e5238');
      }
    });
  }

  /* ======================= SMÅHUS & VILLAFÖRORT ======================= */
  /** Gul stuga med flaggstång, vimpel och studsmatta. */
  function flaggstuga() {
    const { mk, yard, finish, flowers, fence, chimney } = h();
    const { block } = Z();
    const sp = mk(1, 1, 34);
    yard(sp, 'grass');
    flowers(sp, 12, 301);
    // Studsmatta på gräsmattan
    const tr = sp.p(0.26, 0.78, 1.6);
    sp.buf.ellipse(tr[0], tr[1], 5.5, 2.8, (dx, dy) => (dx * dx + dy * dy > 0.55 ? Px.col('#2f7fcf') : Px.col('#2a2a30')));
    sp.shadow(0.34, 0.18, 0.88, 0.6, 14);
    const wall = { base: '#f2d27a', trim: '#fbf7ee', planks: true };
    block(sp, 0.34, 0.18, 0.88, 0.6, 0, 8, Object.assign({ windows: { rows: [2.5], w: 2, h: 4, gap: 2.5, margin: 1.5 }, door: { at: 3, w: 3, h: 6, color: '#3f6f8a', side: 'L' } }, wall));
    chimney(sp, 0.72, 0.26, 11, 17, '#8a4636');
    sp.gableX(0.34, 0.18, 0.88, 0.6, 8, 6, 0.05, R('#4a4b55'), W(wall));
    // Flaggstång med blågul vimpel
    sp.line3([0.14, 0.22, 0], [0.14, 0.22, 27], Px.col('#f4f1e8'));
    const top = sp.p(0.14, 0.22, 26);
    for (let i = 0; i < 7; i++) sp.buf.set(top[0] + 1 + i, top[1], Px.col('#2f6fb5'));
    for (let i = 0; i < 5; i++) sp.buf.set(top[0] + 1 + i, top[1] + 1, Px.col('#f2c230'));
    fence(sp, '#ffffff', true);
    return finish(sp);
  }

  /** Modern villa med pool och trädäck. */
  function poolvilla() {
    const { mk, yard, finish } = h();
    const { block, shrub } = Z();
    const sp = mk(1, 1, 30);
    yard(sp, 'grass');
    sp.flat(0.5, 0.56, 0.96, 0.96, 0.3, (s, t, lx, ly, px, py) => (Px.MODE.snow ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#b98a5a'), Math.floor(s) % 3 === 0 ? 0.88 : 1, px, py)));
    // Poolen är täckt under vintern
    const winter = Px.MODE.season === 'winter';
    sp.flat(0.57, 0.63, 0.89, 0.89, 0.6, (s, t, lx, ly, px, py) => (winter ? (Px.MODE.snow ? Px.snowAt(0.95, px, py) : Px.col('#4f6f7f')) : Px.col((px + py * 2) % 7 === 0 ? '#c8f2ff' : '#3fb6e0')));
    sp.shadow(0.08, 0.1, 0.6, 0.56, 18);
    block(sp, 0.08, 0.1, 0.6, 0.56, 0, 9, { base: '#f3f1ea', windows: { rows: [2], w: 5, h: 5.5, gap: 1, margin: 1, glass: '#4f86ac', frame: '#3b3f46' }, door: { at: 2, w: 3, h: 6, color: '#3b3f46', side: 'R' } }, Px.flatRoof('#5d6168', '#e4e0d6', 1));
    block(sp, 0.08, 0.1, 0.52, 0.4, 9, 17, { base: '#a0704a', planks: true, windows: { rows: [2.5], w: 4, h: 4, gap: 1.5, margin: 1.2, glass: '#4f86ac', frame: '#3b3f46' } }, Px.flatRoof('#5d6168', '#e4e0d6', 1));
    // Solstolar vid poolen
    if (!winter) for (const x of [0.62, 0.76]) sp.box(x, 0.58, x + 0.08, 0.62, 0.6, 1.6, { left: Px.solid('#f4f1e8', 0.95), right: Px.solid('#f4f1e8', 0.7), top: Px.solid('#e86a4a', 1.05) });
    shrub(sp, 0.9, 0.14, 0, 2.4);
    shrub(sp, 0.12, 0.88, 0, 2);
    shrub(sp, 0.3, 0.9, 0, 1.8);
    return finish(sp);
  }

  /** Två kedjehus i trä med carport emellan. */
  function kedjehus() {
    const { mk, yard, finish, flowers } = h();
    const { block, solid, shrub } = Z();
    const sp = mk(1, 1, 30);
    yard(sp, 'grass');
    flowers(sp, 10, 317);
    sp.shadow(0.06, 0.24, 0.94, 0.72, 16);
    const house = (x0, x1, base, door) => {
      const wall = { base: base, planks: true, trim: '#f4f1e8', windows: { rows: [2.5], w: 2.4, h: 4, gap: 2, margin: 1.2 }, door: { at: 1, w: 2, h: 6, color: door, side: 'L' } };
      block(sp, x0, 0.24, x1, 0.72, 0, 8, wall);
      sp.gableY(x0, 0.24, x1, 0.72, 8, 5, 0.03, R('#3c3e48'), W({ base: base, planks: true, windows: { rows: [0.8], cols: [2.2], w: 1.6, h: 2 } }));
    };
    house(0.06, 0.38, '#8a5a3a', '#e8b84a');
    // Carport mellan husen
    solid(sp, 0.38, 0.32, 0.62, 0.72, 7, 7.8, '#4b4e56');
    for (const x of [0.4, 0.6]) sp.line3([x, 0.71, 0], [x, 0.71, 7], Px.col('#e4e0d6'));
    house(0.62, 0.94, '#5d7f6a', '#f4f1e8');
    for (const x of [0.12, 0.32, 0.7, 0.88]) shrub(sp, x, 0.9, 0, 1.8);
    return finish(sp);
  }

  /** Närbutik med markis, cykelställ och pizzeriaskylt på stolpe. */
  function narlivs() {
    const { mk, yard, finish, awningL, signBox } = h();
    const { block } = Z();
    const sp = mk(1, 1, 30);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.14, 0.86, 0.6, 14);
    block(sp, 0.12, 0.14, 0.86, 0.6, 0, 10, { base: '#e8dcc4', shop: { z: 1, h: 5, glass: '#86c2dd', frame: '#3b302c' }, band: { z: 7, h: 2.4, color: '#c2413a', text: true } }, Px.flatRoof('#7d8188', '#e8dcc4'));
    awningL(sp, 0.18, 0.8, 0.6, 6.6, '#2f9a52');
    bike(sp, 0.2, 0.82, '#d23a32');
    bike(sp, 0.38, 0.84, '#2f6fb5');
    X().bench(sp, 0.56, 0.84, true);
    sp.line3([0.92, 0.9, 0], [0.92, 0.9, 12], Px.col('#3b3f46'));
    signBox(sp, 0.84, 0.98, 0.9, 12, 16, '#e8b84a');
    return finish(sp);
  }

  /* ======================= TÄT STADSBEBYGGELSE ======================= */
  /** Stenstadshus med butiker i gatuplan, smidesbalkonger och plåttak. */
  function stenstadshus() {
    const { mk, yard, finish, awningL, chimney } = h();
    const { block } = Z();
    const sp = mk(1, 1, 52);
    yard(sp, 'paved');
    sp.shadow(0.04, 0.06, 0.96, 0.94, 46);
    block(sp, 0.04, 0.06, 0.96, 0.94, 0, 8, { base: '#6b5a4a', shop: { z: 1, h: 5.5, glass: '#f2d58a', frame: '#2a2220' } });
    block(sp, 0.04, 0.06, 0.96, 0.94, 8, 38, { base: '#d9b48a', trim: '#f4ead4', windows: { rows: [2, 9, 16, 23], w: 2.4, h: 4.5, gap: 2, margin: 1.4, glass: '#36597e', lit: true }, band: { z: 29.5, h: 1.2, color: '#f4ead4' } });
    awningL(sp, 0.1, 0.48, 0.94, 7.6, '#2f5f8a');
    awningL(sp, 0.54, 0.9, 0.94, 7.6, '#c2413a');
    for (const z of [15.5, 22.5]) balcony(sp, 0.36, 0.64, 0.94, z, '#d9b48a');
    // Kraftig taklist och plåttak
    block(sp, 0.02, 0.04, 0.98, 0.96, 38, 40, { base: '#f4ead4' });
    chimney(sp, 0.2, 0.3, 44, 50, '#7d4334');
    sp.gableX(0.04, 0.06, 0.96, 0.94, 40, 9, 0.02, R('#4a4b55', { flatMetal: true }), W({ base: '#d9b48a', windows: { rows: [2], cols: [5.5], w: 2, h: 3 } }));
    return finish(sp);
  }

  /** Hörnhus med rundat torn, kopparhuv och kafé i gatuplan. */
  function hornhus() {
    const { mk, yard, finish } = h();
    const { block } = Z();
    const sp = mk(1, 1, 58);
    yard(sp, 'paved');
    sp.shadow(0.04, 0.06, 0.92, 0.92, 46);
    block(sp, 0.04, 0.06, 0.9, 0.9, 0, 8, { base: '#3f4a52', shop: { z: 1, h: 5.5, glass: '#f2d58a', frame: '#1b1a24' } });
    block(sp, 0.04, 0.06, 0.9, 0.9, 8, 40, { base: '#c97f5a', trim: '#f4ead4', windows: { rows: [2, 9, 16, 23], w: 2.4, h: 4.5, gap: 2, margin: 1.4, glass: '#36597e', lit: true }, band: { z: 30, h: 1, color: '#f4ead4' } }, Px.flatRoof('#5d5a58', '#f4ead4'));
    const top = 46;
    sp.cylinder(0.8, 0.8, 5.4, 0, top, (t, hh, px, py, tp) => {
      if (tp) return Px.col('#f4ead4');
      const z = hh * top;
      const f = 1.06 - (t + 1) * 0.2;
      if (z < 8) return z > 1 && z < 6.5 && Math.abs(t) < 0.6 ? Px.glass(Px.col('#f2d58a', f + 0.1)) : Px.col('#3f4a52', f);
      const k = (z - 10) % 7;
      if (k >= 0 && k < 4.5 && Math.abs(t) < 0.75 && z < 38) return Px.col(Math.abs(t) < 0.1 ? '#f4ead4' : '#36597e', f + 0.05);
      return Px.shadeD(Px.hex('#d98f6a'), f, px, py);
    });
    sp.cone(0.8, 0.8, 6.2, top, 9, (dx, dy, k, px, py) => (Px.MODE.snow && dy < 0.1 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex('#5f9f86'), 1.15 - dx * 0.3, px, py)));
    const tip = sp.p(0.8, 0.8, top + 10);
    sp.buf.set(tip[0], tip[1], Px.col('#e8c33a'));
    // Kafébord på trottoaren
    for (const x of [0.2, 0.42]) sp.box(x, 0.93, x + 0.08, 0.98, 0, 1.6, { left: Px.solid('#2f3338', 0.95), right: Px.solid('#2f3338', 0.7), top: Px.solid('#f4f1e8', 1) });
    return finish(sp);
  }

  /** Smal skyskrapa i glas som trappar av mot toppen, med antenn och flygvarningsljus. */
  function skyskrapa() {
    const { mk, yard, finish } = h();
    const { block } = Z();
    const sp = mk(1, 1, 104);
    yard(sp, 'paved');
    sp.shadow(0.14, 0.14, 0.86, 0.86, 74);
    const glass = { base: '#5f8fb5', glassGrid: '#d8dee6' };
    block(sp, 0.12, 0.12, 0.88, 0.88, 0, 7, { base: '#2f3a44', shop: { z: 0.6, h: 5, glass: '#f2d58a', frame: '#1b1a24' } });
    block(sp, 0.14, 0.14, 0.86, 0.86, 7, 60, glass, Px.flatRoof('#6b6f76', '#d8dee6', 1));
    block(sp, 0.22, 0.22, 0.78, 0.78, 60, 76, glass, Px.flatRoof('#6b6f76', '#d8dee6', 1));
    block(sp, 0.3, 0.3, 0.7, 0.7, 76, 88, { base: '#3d5f86', glassGrid: '#d8dee6' }, Px.flatRoof('#4b4e56', '#d8dee6', 1));
    sp.line3([0.5, 0.5, 88], [0.5, 0.5, 101], Px.col('#c9ccd2'));
    const tip = sp.p(0.5, 0.5, 102);
    sp.buf.set(tip[0], tip[1], Px.col('#ff3a2e'));
    return finish(sp);
  }

  /** Vitt bostadstorn med mörka balkongband och indragen takvåning. */
  function punkttorn() {
    const { mk, yard, finish } = h();
    const { block, shrub } = Z();
    const sp = mk(1, 1, 86);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.12, 0.88, 0.88, 64);
    const rows = [];
    for (let z = 3; z < 64; z += 7) rows.push(z);
    const wall = W({ base: '#f0eee8', windows: { rows: rows, w: 3, h: 4, gap: 2, margin: 1.5, glass: '#3d5f86', lit: true }, door: { at: 'mid', w: 3, h: 5, color: '#2f3338', side: 'L' } });
    // Mörka balkongband vartannat våningsplan
    const banded = (s, t, len, H, px, py, side) => (t > 9 && Math.floor(t) % 14 < 2 ? Px.col('#2f3338', L[side]) : wall(s, t, len, H, px, py, side));
    sp.box(0.12, 0.12, 0.88, 0.88, 0, 66, { left: banded, right: banded, top: Px.flatRoof('#8b8f96', '#fbfaf4') });
    block(sp, 0.24, 0.24, 0.68, 0.68, 66, 76, { base: '#2f3338', glassGrid: '#8b8f96' }, Px.flatRoof('#5d6168', '#fbfaf4', 1));
    shrub(sp, 0.8, 0.5, 66, 2);
    shrub(sp, 0.5, 0.8, 66, 2);
    return finish(sp);
  }

  /** Galleria i tegel med glaskupol över ljusgården. */
  function citygalleria() {
    const { mk, yard, finish } = h();
    const { block } = Z();
    const sp = mk(1, 1, 46);
    yard(sp, 'paved');
    sp.shadow(0.04, 0.06, 0.96, 0.94, 32);
    block(sp, 0.04, 0.06, 0.96, 0.94, 0, 10, { base: '#e9e4d8', shop: { z: 1, h: 7, glass: '#7fbcd8', frame: '#3b3f46' } });
    block(sp, 0.04, 0.06, 0.96, 0.94, 10, 30, { base: '#c0563f', bricks: true, band: { z: 13, h: 3.4, color: '#1b1a24', text: true }, windows: { rows: [21], w: 4, h: 4, gap: 1.5, margin: 1.5, glass: '#36597e' } }, Px.flatRoof('#7d8188', '#e9e4d8'));
    // Glaskupol
    const c = sp.p(0.5, 0.5, 30);
    sp.buf.ellipse(c[0] + 0.5, c[1] - 3, 10, 7, (dx, dy, px, py) => {
      if (dy > 0.45) return null;
      if (Px.MODE.snow && dy < -0.3) return Px.snowAt(1, px, py);
      if (px % 4 === 0 || py % 3 === 0) return Px.col('#e9e4d8');
      return Px.glass(Px.col('#7fbcd8', 1.15 - dx * 0.25 - dy * 0.2));
    });
    // Flaggor på taket
    for (const [x, y, col] of [[0.12, 0.88, '#2f9a52'], [0.88, 0.12, '#e8b84a']]) {
      sp.line3([x, y, 30], [x, y, 42], Px.col('#c9ccd2'));
      const p = sp.p(x, y, 41);
      sp.buf.fillRect(p[0] + 1, p[1], 4, 2, Px.col(col));
    }
    return finish(sp);
  }

  /* ======================= MILJÖPROFIL ======================= */
  /** Trävilla med solceller, regntunna och odlingslådor. */
  function solvilla() {
    const { mk, yard, finish } = h();
    const { block, shrub } = Z();
    const sp = mk(1, 1, 38);
    yard(sp, 'grass');
    plantBox(sp, 0.14, 0.8, 0.34, 0.94);
    plantBox(sp, 0.42, 0.8, 0.62, 0.94);
    sp.shadow(0.14, 0.16, 0.84, 0.68, 22);
    const wood = { base: '#c79a62', planks: true, trim: '#f4f1e8', windows: { rows: [2.5, 9.5], w: 3, h: 4, gap: 2, margin: 1.4, glass: '#4f86ac', frame: '#4a4640' }, door: { at: 2, w: 3, h: 6, color: '#3f6f4e', side: 'L' } };
    block(sp, 0.14, 0.16, 0.84, 0.68, 0, 15, wood, Px.flatRoof('#5d6168', '#4a4640', 1));
    solarPanel(sp, 0.18, 0.2, 0.8, 0.64, 15, 6);
    // Regntunna vid hörnet
    sp.cylinder(0.92, 0.5, 2, 0, 5, (t, hh, px, py, top) => (top ? Px.col('#2a4a3a') : Px.shadeD(Px.hex('#3f7f5a'), 1.08 - (t + 1) * 0.22, px, py)));
    shrub(sp, 0.9, 0.12, 0, 2.4);
    shrub(sp, 0.84, 0.88, 0, 2);
    return finish(sp);
  }

  /** Flerbostadshus i trä med gröna balkonger och sedumtak. */
  function trahus() {
    const { mk, yard, finish, bush } = h();
    const { shrub } = Z();
    const sp = mk(1, 1, 40);
    yard(sp, 'grass');
    bush(sp, 0.93, 0.12, 2.4);
    sp.shadow(0.1, 0.1, 0.9, 0.84, 34);
    const wall = W({ base: '#b98a56', planks: true, windows: { rows: [3, 9.5, 16, 22.5], w: 3, h: 4, gap: 2, margin: 1.5, glass: '#36597e', lit: true }, door: { at: 'mid', w: 3, h: 5.5, color: '#3f6f4e', side: 'L' } });
    sp.box(0.1, 0.1, 0.9, 0.84, 0, 29, { left: wall, right: wall, top: sedum('#8a6a48') });
    for (const z of [8.5, 15, 21.5]) {
      sp.box(0.14, 0.84, 0.86, 0.91, z, z + 0.8, { left: Px.solid('#8a6a48', 0.95), right: Px.solid('#8a6a48', 0.7), top: Px.solid('#a87a4e', 1.05) });
      for (const x of [0.22, 0.5, 0.78]) shrub(sp, x, 0.88, z + 0.8, 1.5);
    }
    for (const [x, y] of [[0.3, 0.3], [0.6, 0.5], [0.4, 0.7]]) shrub(sp, x, y, 29, 1.8);
    return finish(sp);
  }

  /** Grönt höghus där träd och buskar växer på varje våning. */
  function grontorn() {
    const { mk, yard, finish } = h();
    const { shrub } = Z();
    const sp = mk(1, 1, 78);
    yard(sp, 'grass');
    sp.shadow(0.16, 0.16, 0.84, 0.84, 62);
    const rows = [];
    for (let z = 3; z < 66; z += 7) rows.push(z);
    const wall = W({ base: '#e6e2d8', windows: { rows: rows, w: 3, h: 4, gap: 2, margin: 1.5, glass: '#3d5f86', lit: true }, door: { at: 'mid', w: 3, h: 5, color: '#3f6f4e', side: 'L' } });
    sp.box(0.18, 0.18, 0.82, 0.82, 0, 68, { left: wall, right: wall, top: sedum('#c9c4b8') });
    const slab = { left: Px.solid('#c9c4b8', 0.95), right: Px.solid('#c9c4b8', 0.7), top: Px.solid('#d8d2c4', 1.05) };
    for (let z = 10; z < 66; z += 10) {
      sp.box(0.14, 0.82, 0.86, 0.88, z, z + 1, slab);
      sp.box(0.82, 0.14, 0.88, 0.82, z, z + 1, slab);
      for (const x of [0.22, 0.46, 0.7]) shrub(sp, x, 0.86, z + 1, 2.2);
      for (const y of [0.3, 0.56]) shrub(sp, 0.86, y, z + 1, 2);
    }
    shrub(sp, 0.4, 0.4, 68, 3);
    shrub(sp, 0.62, 0.6, 68, 2.6);
    return finish(sp);
  }

  /** Ekobutik i trä med grönt sadeltak och cykelställ. */
  function ekobutik() {
    const { mk, yard, finish } = h();
    const { block } = Z();
    const sp = mk(1, 1, 30);
    yard(sp, 'paved');
    sp.shadow(0.1, 0.14, 0.9, 0.64, 16);
    block(sp, 0.1, 0.14, 0.9, 0.64, 0, 9, { base: '#b98a56', planks: true, shop: { z: 1, h: 5, glass: '#9fdcc8', frame: '#4e3424' }, band: { z: 6.6, h: 2, color: '#3f7f37', text: true } });
    sp.gableX(0.1, 0.14, 0.9, 0.64, 9, 6, 0.05, R(leafy()), W({ base: '#b98a56', planks: true }));
    X().flowerBed(sp, 0.12, 0.78, 0.42, 0.92, 331);
    bike(sp, 0.56, 0.82, '#3f7f37');
    bike(sp, 0.74, 0.84, '#e8b84a');
    return finish(sp);
  }

  /** Kontor i trä och glas med takterrass och solceller. */
  function sedumkontor() {
    const { mk, yard, finish } = h();
    const { block, shrub } = Z();
    const sp = mk(1, 1, 38);
    yard(sp, 'grass');
    sp.shadow(0.08, 0.1, 0.92, 0.86, 30);
    block(sp, 0.08, 0.1, 0.92, 0.86, 0, 14, { base: '#a87a4e', planks: true, windows: { rows: [2, 8.5], w: 4, h: 4.5, gap: 1, margin: 1, glass: '#4f86ac', frame: '#3b3f46' }, door: { at: 'mid', w: 4, h: 6, color: '#3b3f46', side: 'L' } }, sedum('#c9c4b8'));
    for (const [x, y] of [[0.7, 0.8], [0.86, 0.7], [0.86, 0.3]]) shrub(sp, x, y, 14, 1.8);
    block(sp, 0.08, 0.1, 0.6, 0.6, 14, 28, { base: '#cfe0e6', glassGrid: '#a87a4e' }, Px.flatRoof('#5d6168', '#c9c4b8', 1));
    solarPanel(sp, 0.12, 0.14, 0.56, 0.56, 28, 5);
    return finish(sp);
  }

  /** Liten verkstad med solceller på taket och ett eget vindkraftverk. */
  function ekoverkstad() {
    const { mk, yard, finish } = h();
    const { block } = Z();
    const sp = mk(1, 1, 40);
    yard(sp, 'gravel');
    sp.shadow(0.1, 0.18, 0.8, 0.8, 14);
    block(sp, 0.1, 0.18, 0.8, 0.8, 0, 10, { base: '#5d7f6a', corrugated: true, door: { at: 2, w: 5, h: 7, color: '#d8d2c4', side: 'L' }, windows: { rows: [4], w: 3, h: 3, gap: 2, margin: 2, side: 'R' } }, Px.flatRoof('#7d8188', '#5d7f6a'));
    solarPanel(sp, 0.14, 0.22, 0.76, 0.76, 10, 4);
    // Litet vindkraftverk med tre blad
    sp.line3([0.9, 0.16, 0], [0.9, 0.16, 32], Px.col('#f2f2ee'));
    const hub = sp.p(0.9, 0.16, 32);
    for (const a of [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]) sp.buf.line(hub[0], hub[1], hub[0] + Math.cos(a) * 6, hub[1] + Math.sin(a) * 6, Px.col('#fbfaf4'));
    sp.buf.set(hub[0], hub[1], Px.col('#8b8f96'));
    return finish(sp);
  }

  /**
   * Hus per bebyggelsetyp, zontyp och nivå. Miljöprofilen går ihop med alla bebyggelsetyper,
   * så ett hus i en tät stadsdel med miljöprofil kan få både den täta och den gröna stilen.
   */
  const SETS = {
    suburb: { res: { 1: [flaggstuga], 2: [poolvilla, kedjehus] }, com: { 1: [narlivs] } },
    dense: { res: { 3: [stenstadshus, hornhus], 4: [skyskrapa, punkttorn] }, com: { 3: [citygalleria] } },
    green: { res: { 2: [solvilla], 3: [trahus], 4: [grontorn] }, com: { 2: [ekobutik] }, off: { 2: [sedumkontor] }, ind: { 1: [ekoverkstad] } }
  };
  /** Andel av husen i en planerad stadsdel som får stadsdelens egen stil. Resten blandas med de vanliga husen. */
  const SHARE = 0.7;
  const key = (prof, type, level, i) => 'pf_' + prof + '_' + type + '_' + level + '_' + i;

  BM.ProfileSprites = {
    build(add) {
      for (const prof in SETS) for (const type in SETS[prof]) for (const level in SETS[prof][type]) SETS[prof][type][level].forEach((fn, i) => add(key(prof, type, level, i), fn()));
    },

    /** Spritenyckeln för ett hus i en planerad stadsdel, eller null om huset ska se ut som vanligt. */
    pick(b) {
      if (b.merged || !b.level) return null;
      const keys = [];
      const from = (prof) => {
        const list = SETS[prof] && SETS[prof][b.type] && SETS[prof][b.type][b.level];
        if (list) for (let i = 0; i < list.length; i++) keys.push(key(prof, b.type, b.level, i));
      };
      if (b.eco) from('green');
      if (b.prof && b.prof !== 'free') from(b.prof);
      if (!keys.length || H2(b.x, b.y, 613) >= SHARE) return null;
      return keys[BM.ZoneSprites.look(b.x, b.y, keys.length, 50 + b.level)];
    }
  };
})();
