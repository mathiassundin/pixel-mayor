/* Borgmästaren – pixel art för fler hustyper i zonerna: bostäder, butiker, kontor och industri (View) */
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

  /* ---------------- Gemensamma delar ---------------- */
  /** Låda med samma väggmaterial på båda synliga sidorna. */
  function block(sp, x0, y0, x1, y1, z0, z1, wall, top) {
    const w = typeof wall === 'function' ? wall : W(wall);
    sp.box(x0, y0, x1, y1, z0, z1, { left: w, right: w, top: top });
  }
  /** Enfärgad låda, till exempel skärmtak, fläktar och pelare. */
  function solid(sp, x0, y0, x1, y1, z0, z1, hex) {
    sp.box(x0, y0, x1, y1, z0, z1, { left: Px.solid(hex, L.L), right: Px.solid(hex, L.R), top: snowTop(hex, 1.1) });
  }
  /** Buske på valfri höjd (takträdgårdar och terrasser) som följer årstiden. */
  function shrub(sp, x, y, z, r) {
    const M = Px.MODE;
    const c = sp.p(x, y, z);
    const base = Px.hex(M.season === 'autumn' ? (H2(Math.round(x * 50), Math.round(y * 50), 8) < 0.5 ? '#c8682c' : '#d9a032') : M.season === 'winter' ? '#6f6a48' : '#4a9440');
    sp.buf.ellipse(c[0] + 0.5, c[1] - r * 0.6, r, r * 0.8, (dx, dy, px, py) => (M.snow && dy < 0 ? Px.snowAt(1, px, py) : Px.shadeD(base, 1.05 - dy * 0.25 - dx * 0.2, px, py)));
  }
  /** Räcke längs framkanterna av en terrass. */
  function rail(sp, x0, y0, x1, y1, z, hex) {
    const c = Px.hex(hex || '#e8e4da');
    const sh = (s, t, len, H, px, py, side) => (Math.floor(s) % 2 === 0 || t > H - 1 ? Px.col(c, L[side]) : null);
    sp.wallL(x0, x1, y1, z, z + 2.4, sh);
    sp.wallR(y0, y1, x1, z, z + 2.4, sh);
  }
  function balconies(sp, x0, x1, y1, rows, hex) {
    const c = hex || '#e8e4da';
    for (const z of rows) {
      sp.box(x0, y1, x1, y1 + 0.07, z, z + 0.8, { left: Px.solid(c, 0.95), right: Px.solid(c, 0.7), top: Px.solid(c, 1.05) });
      sp.wallL(x0, x1, y1 + 0.07, z + 0.8, z + 2.8, Px.solid(c, 0.9));
    }
  }
  function parasol(sp, x, y, hex) {
    sp.line3([x, y, 0], [x, y, 6], Px.col('#f2efe6'));
    sp.cone(x, y, 3, 5, 2.4, (dx, dy, k, px) => Px.col(px % 2 ? hex : '#fff7e6', 1.05 - dx * 0.2));
  }
  /** Kupa på kupé: två takkupor med fönster på framsidans takfall. */
  function dormers(sp, xs, y, z, wallHex, roofHex) {
    for (const x of xs) {
      sp.box(x, y - 0.12, x + 0.15, y, z, z + 4, { left: W({ base: wallHex, windows: { rows: [0.4], cols: [0.2], w: 2, h: 3.2 } }), right: Px.solid(wallHex, L.R), top: snowTop(roofHex) });
    }
  }
  function stack(sp, x, y, r, z1, hex, bandHex) {
    sp.cylinder(x, y, r, 0, z1, (t, hh, px, py, top) => {
      if (top) return Px.col('#2a2220');
      const band = hh > 0.82 && hh < 0.92;
      return Px.shadeD(Px.hex(band ? bandHex || '#f2eee6' : hex), 1.06 - (t + 1) * 0.2, px, py);
    });
    const c = sp.p(x, y, z1 + 3);
    return [c[0], c[1], 'smoke'];
  }
  const metal = (hex, ring) => (t, hh, px, py, top) => (top ? Px.shadeD(Px.hex(Px.MODE.snow ? '#eef3f8' : hex), 1.12, px, py) : Px.shadeD(Px.hex(hex), (1.12 - (t + 1) * 0.24) * (Math.floor(hh * 22) % (ring || 6) === 0 ? 0.84 : 1), px, py));
  const copper = () => R('#5f9f86', { flatMetal: true });

  /* ======================= BOSTÄDER 1: STUGOR ======================= */
  /** Rött torp med veranda och äppelträd. */
  function torp() {
    const { mk, yard, finish, flowers, chimney } = h();
    const sp = mk(1, 1, 32);
    yard(sp, 'grass');
    flowers(sp, 12, 51);
    sp.shadow(0.28, 0.2, 0.84, 0.66, 16);
    X().tree(sp, 0.17, 0.22, 0.75, 4);
    block(sp, 0.3, 0.2, 0.84, 0.66, 0, 8, { base: '#9c2f24', trim: '#f3efe4', planks: true, windows: { rows: [2.5], cols: [1], w: 2, h: 4 }, door: { at: 4, w: 3, h: 6, color: '#2f5f46', side: 'L' } });
    chimney(sp, 0.5, 0.28, 12, 19, '#8a4636');
    sp.gableY(0.3, 0.2, 0.84, 0.66, 8, 8, 0.05, R('#b5482f'), W({ base: '#9c2f24', planks: true, windows: { rows: [1.5], cols: [3.2], w: 2, h: 3 } }));
    // Veranda med vita stolpar
    solid(sp, 0.42, 0.66, 0.78, 0.82, 0, 1, '#c9a87a');
    for (const x of [0.44, 0.76]) sp.line3([x, 0.81, 1], [x, 0.81, 6], Px.col('#fbf7ee'));
    solid(sp, 0.4, 0.66, 0.8, 0.85, 6, 7, '#f4f1e8');
    return finish(sp);
  }

  /** Modern bungalow i vitt och trä med garage och häck. */
  function bungalow() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 24);
    yard(sp, 'grass');
    X().path(sp, 0.64, 0.78, 0.86, 0.97, '#b5b0a5');
    sp.shadow(0.1, 0.22, 0.92, 0.78, 12);
    for (let k = 0; k < 4; k++) shrub(sp, 0.12 + k * 0.2, 0.1, 0, 2.2);
    block(sp, 0.1, 0.24, 0.6, 0.78, 0, 7, { base: '#f1eee6', windows: { rows: [1.5], w: 5, h: 5, gap: 1, margin: 1, glass: '#5f93b8', frame: '#4a4640' } });
    block(sp, 0.6, 0.34, 0.92, 0.78, 0, 7, { base: '#a0704a', planks: true, door: { at: 1, w: 4, h: 5, color: '#e4e0d6', side: 'L' } });
    solid(sp, 0.07, 0.21, 0.95, 0.82, 7, 8.2, '#4b4e56');
    sp.flat(0.12, 0.26, 0.9, 0.77, 8.2, Px.flatRoof('#6a6d74', '#4b4e56', 0.5));
    solid(sp, 0.24, 0.36, 0.34, 0.46, 8.2, 12, '#e6e2d8');
    shrub(sp, 0.2, 0.92, 0, 2);
    shrub(sp, 0.4, 0.92, 0, 2);
    return finish(sp);
  }

  /** Gul vinkelstuga med litet växthus. */
  function vinkelstuga() {
    const { mk, yard, finish, flowers, fence, chimney } = h();
    const sp = mk(1, 1, 30);
    yard(sp, 'grass');
    flowers(sp, 14, 57);
    sp.shadow(0.12, 0.16, 0.86, 0.5, 14);
    const wall = { base: '#e8c565', trim: '#fbf7ee', planks: true };
    block(sp, 0.14, 0.16, 0.88, 0.5, 0, 8, Object.assign({ windows: { rows: [2.5], w: 2, h: 4, gap: 2, margin: 1.5 } }, wall));
    chimney(sp, 0.68, 0.22, 11, 17, '#8a4636');
    sp.gableX(0.14, 0.16, 0.88, 0.5, 8, 6, 0.04, R('#6b4a3c'), W(wall));
    block(sp, 0.18, 0.48, 0.52, 0.82, 0, 8, Object.assign({ windows: { rows: [2.5], cols: [1.5], w: 2, h: 4, side: 'R' }, door: { at: 'mid', w: 2, h: 6, color: '#3f6f8a', side: 'L' } }, wall));
    sp.gableY(0.18, 0.48, 0.52, 0.82, 8, 6, 0.04, R('#6b4a3c'), W(wall));
    const glass = (s, t, len, H, px, py, side) => Px.col(Math.floor(s) % 2 === 0 || t > H - 1 ? '#eef6f4' : '#8fcfc4', L[side] + 0.1);
    block(sp, 0.66, 0.62, 0.9, 0.84, 0, 4, glass);
    sp.gableX(0.66, 0.62, 0.9, 0.84, 4, 2.4, 0.01, Px.MODE.snow ? R('#d5ece8', { flatMetal: true }) : (u, v, len, px, py) => Px.col((px + py) % 3 === 0 ? '#eef6f4' : '#a5ded4'), glass);
    fence(sp, '#f4f1e8', true);
    return finish(sp);
  }

  /** Timmerstuga med gräs på taket och en vedtrave. */
  function timmerstuga() {
    const { mk, yard, finish, bush } = h();
    const M = Px.MODE;
    const sp = mk(1, 1, 30);
    yard(sp, 'grass');
    bush(sp, 0.14, 0.16, 3.4, '#2f6b3a');
    sp.shadow(0.2, 0.28, 0.8, 0.74, 14);
    const log = W({ base: '#8a5c38', planks: true, trim: '#6b4426', windows: { rows: [2.5], cols: [5.5], w: 2, h: 4 }, door: { at: 1.5, w: 3, h: 6, color: '#3f6f4e', side: 'L' } });
    block(sp, 0.2, 0.28, 0.8, 0.74, 0, 8, log);
    solid(sp, 0.3, 0.36, 0.42, 0.48, 10, 18, '#9b978e');
    const sod = M.season === 'autumn' ? '#9a9a48' : M.season === 'winter' ? '#7d7f52' : '#67a045';
    sp.gableX(0.2, 0.28, 0.8, 0.74, 8, 7, 0.07, R(sod), log);
    // Vedtrave
    sp.box(0.84, 0.36, 0.95, 0.7, 0, 4, { left: Px.solid('#b98a58', 0.95), right: (s, t, len, H, px, py, side) => Px.col((Math.floor(s) + Math.floor(t)) % 2 ? '#d9b27c' : '#8a5c38', L[side] + 0.12), top: snowTop('#8a5c38') });
    return finish(sp);
  }

  /* ======================= BOSTÄDER 2: VILLOR ======================= */
  /** Vit funkisvilla med takterrass. */
  function funkisvilla() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 34);
    yard(sp, 'grass');
    sp.shadow(0.12, 0.16, 0.9, 0.82, 22);
    shrub(sp, 0.1, 0.12, 0, 2.6);
    const white = { base: '#f3f1ea', windows: { rows: [2.5], w: 4, h: 4.5, gap: 1.5, margin: 1.5, glass: '#4f86ac', frame: '#3b3f46' } };
    block(sp, 0.12, 0.16, 0.9, 0.82, 0, 9, Object.assign({ door: { at: 9, w: 3, h: 6, color: '#b5763c', side: 'L' } }, white), Px.flatRoof('#b98a5a', '#e4e0d6', 1));
    block(sp, 0.12, 0.16, 0.6, 0.7, 9, 18, { base: '#f3f1ea', windows: { rows: [2.5], w: 4, h: 4.5, gap: 1, margin: 1, glass: '#4f86ac', frame: '#3b3f46' } }, Px.flatRoof('#5d6168', '#dedad0'));
    shrub(sp, 0.72, 0.3, 9, 2);
    rail(sp, 0.12, 0.16, 0.9, 0.82, 9, '#c9ccd2');
    shrub(sp, 0.95, 0.5, 0, 1.8);
    return finish(sp);
  }

  /** Villa med brutet tak och takkupor. */
  function brutetTak() {
    const { mk, yard, finish, fence, flowers, chimney } = h();
    const sp = mk(1, 1, 42);
    yard(sp, 'grass');
    flowers(sp, 12, 63);
    sp.shadow(0.14, 0.2, 0.86, 0.78, 24);
    block(sp, 0.16, 0.22, 0.84, 0.76, 0, 10, { base: '#dfe6d2', trim: '#fbfaf4', planks: true, windows: { rows: [3], cols: [0.8, 8], w: 2.4, h: 4.5 }, door: { at: 4, w: 3, h: 6, color: '#2f5f8a', side: 'L' } });
    const tile = (s, t, len, H, px, py, side) => (Px.MODE.snow ? Px.snowAt(side === 'L' ? 1 : 0.8, px, py) : Px.shadeD(Px.hex('#8f3f2e'), L[side] * (Math.floor(t) % 3 === 2 ? 0.8 : 1.05), px, py));
    block(sp, 0.12, 0.18, 0.88, 0.8, 10, 16, tile);
    dormers(sp, [0.22, 0.56], 0.84, 10.8, '#fbfaf4', '#8f3f2e');
    chimney(sp, 0.64, 0.36, 18, 25, '#7d4334');
    sp.gableX(0.14, 0.2, 0.86, 0.78, 16, 5, 0.01, R('#9c4632'), tile);
    fence(sp, '#ffffff', true);
    return finish(sp);
  }

  /** Sekelskiftesvilla med torn och glasveranda. */
  function tornvilla() {
    const { mk, yard, finish, bush } = h();
    const sp = mk(1, 1, 48);
    yard(sp, 'grass');
    bush(sp, 0.88, 0.12, 3, '#c25c86');
    sp.shadow(0.22, 0.16, 0.86, 0.72, 26);
    block(sp, 0.24, 0.16, 0.88, 0.72, 0, 16, { base: '#e8b9b0', trim: '#fbf7ee', planks: true, windows: { rows: [3, 10], w: 2.5, h: 4, gap: 2, margin: 2 } });
    sp.gableX(0.24, 0.16, 0.88, 0.72, 16, 8, 0.05, R('#4b5a6e'), W({ base: '#e8b9b0', planks: true, windows: { rows: [1.5], cols: [3.5], w: 2, h: 3 } }));
    const z = 23;
    sp.cylinder(0.3, 0.7, 4.6, 0, z, (t, hh, px, py, top) => {
      if (top) return Px.col('#fbf7ee');
      const zz = hh * z;
      if (((zz > 4 && zz < 9) || (zz > 13 && zz < 18)) && Math.abs(t) < 0.7) return Px.col(Math.abs(t) < 0.12 ? '#fbf7ee' : '#3d5f86', 1.05 - (t + 1) * 0.15);
      if (Math.floor(zz) === 11 || Math.floor(zz) === 21) return Px.col('#fbf7ee', 1 - (t + 1) * 0.12);
      return Px.shadeD(Px.hex('#eec5bc'), 1.08 - (t + 1) * 0.2, px, py);
    });
    sp.cone(0.3, 0.7, 5.8, z, 11, (dx, dy, k, px, py) => (Px.MODE.snow && dy < 0.1 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex('#4b5a6e'), 1.15 - dx * 0.3, px, py)));
    const tp = sp.p(0.3, 0.7, z + 12);
    sp.buf.set(tp[0], tp[1], Px.col('#e8c33a'));
    block(sp, 0.52, 0.72, 0.82, 0.86, 0, 6, { base: '#fbf7ee', windows: { rows: [1], w: 2, h: 4, gap: 0.6, margin: 0.4, glass: '#7fb4d0' } }, snowTop('#4b5a6e'));
    return finish(sp);
  }

  /** Tegelvilla med sidobyggt garage. */
  function tegelvilla() {
    const { mk, yard, finish, flowers, chimney } = h();
    const sp = mk(1, 1, 40);
    yard(sp, 'grass');
    flowers(sp, 10, 69);
    X().path(sp, 0.64, 0.78, 0.88, 0.98, '#b5b0a5');
    sp.shadow(0.12, 0.16, 0.9, 0.8, 22);
    block(sp, 0.6, 0.36, 0.92, 0.78, 0, 8, { base: '#a85a3e', bricks: true, door: { at: 0.6, w: 4, h: 6, color: '#f0ede4', side: 'L' } }, Px.flatRoof('#5d5a58', '#e4e0d6', 1));
    block(sp, 0.1, 0.16, 0.6, 0.8, 0, 14, { base: '#b0603f', bricks: true, windows: { rows: [2.5, 9], w: 2.4, h: 4, gap: 1.6, margin: 1.2 } });
    chimney(sp, 0.2, 0.28, 18, 26, '#6d3b2e');
    sp.gableY(0.1, 0.16, 0.6, 0.8, 14, 8, 0.05, R('#4a4b55'), W({ base: '#f0ede4', planks: true, windows: { rows: [1.5], cols: [3], w: 2, h: 3 } }));
    shrub(sp, 0.16, 0.92, 0, 2);
    shrub(sp, 0.5, 0.92, 0, 2);
    return finish(sp);
  }

  /* ======================= BOSTÄDER 3: FLERBOSTADSHUS ======================= */
  /** Terrasshus som trappar av nedåt mot gatan. */
  function terrasshus() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 44);
    yard(sp, 'paved');
    sp.shadow(0.08, 0.1, 0.92, 0.9, 36);
    const o = (door) => ({ base: '#ece7da', windows: { rows: [2.5], w: 4, h: 4.5, gap: 1.2, margin: 1.2, glass: '#4f86ac', frame: '#6b5a48' }, door: door ? { at: 'mid', w: 3, h: 6, color: '#8a5a35', side: 'L' } : null });
    const deck = Px.flatRoof('#b48a5e', '#dcd6c8', 0.8);
    const tiers = [
      [0.9, 0, 10],
      [0.74, 10, 18],
      [0.57, 18, 26],
      [0.4, 26, 34]
    ];
    tiers.forEach(([y1, z0, z1], i) => {
      block(sp, 0.08, 0.1, 0.92, y1, z0, z1, o(i === 0), i === 3 ? Px.flatRoof('#5d6168', '#c9c4b8') : deck);
      if (i < 3) {
        rail(sp, 0.08, tiers[i + 1][0], 0.92, y1, z1, '#f4f1e8');
        for (const x of [0.18, 0.5, 0.8]) shrub(sp, x, y1 - 0.05, z1, 1.6);
      }
    });
    return finish(sp);
  }

  /** Lamellhus i puts med färgglada balkonger och ett högt trapphusfönster. */
  function lamellhus() {
    const { mk, yard, finish, bush } = h();
    const sp = mk(1, 1, 46);
    yard(sp, 'grass');
    bush(sp, 0.93, 0.12, 2.4);
    sp.shadow(0.1, 0.1, 0.9, 0.86, 36);
    const base = { base: '#f0dfae', windows: { rows: [3, 9.5, 16, 22.5], w: 3, h: 4, gap: 2, margin: 1.5, glass: '#36597e' } };
    const wall = W(base);
    const left = (s, t, len, H, px, py, side) => {
      if (s > 5 && s < 8) {
        if (t < 6) return Px.col('#6b4a32', L[side]);
        if (t < 27) return Px.col(Math.floor(t) % 4 === 0 || Math.floor(s) === 6 ? '#fbf7ee' : '#7fb4d0', L[side]);
      }
      return wall(s, t, len, H, px, py, side);
    };
    sp.box(0.1, 0.1, 0.9, 0.86, 0, 29, { left: left, right: wall, top: Px.flatRoof('#6b6f76', '#fbf7ee') });
    balconies(sp, 0.13, 0.38, 0.86, [8.5, 15, 21.5], '#d9693f');
    balconies(sp, 0.64, 0.87, 0.86, [8.5, 15, 21.5], '#3f8f9a');
    solid(sp, 0.3, 0.26, 0.48, 0.44, 29, 33, '#d8d2c4');
    return finish(sp);
  }

  /** Jugendhus med hörntorn och koppartak. */
  function jugendhus() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 60);
    yard(sp, 'paved');
    sp.shadow(0.06, 0.08, 0.86, 0.84, 40);
    block(sp, 0.08, 0.1, 0.86, 0.84, 0, 8, { base: '#b5a58c', bricks: true, windows: { rows: [2], w: 3, h: 4.5, gap: 2, margin: 1, glass: '#36597e' }, door: { at: 2, w: 3, h: 7, color: '#4e3424', side: 'L' } });
    block(sp, 0.08, 0.1, 0.86, 0.84, 8, 29, { base: '#efe0bd', trim: '#fbf7ee', windows: { rows: [2, 9, 16], w: 2.4, h: 4.6, gap: 2, margin: 1.4, glass: '#36597e' }, band: { z: 20, h: 1, color: '#b5a58c' } });
    sp.gableX(0.08, 0.1, 0.86, 0.84, 29, 8, 0.04, copper(), W({ base: '#efe0bd', windows: { rows: [2], cols: [5], w: 2, h: 3 } }));
    const top = 34;
    sp.cylinder(0.78, 0.76, 4.4, 0, top, (t, hh, px, py, tp) => {
      if (tp) return Px.col('#fbf7ee');
      const z = hh * top;
      if (z < 8) return Px.shadeD(Px.hex('#b5a58c'), 1.05 - (t + 1) * 0.2, px, py);
      const k = (z - 8) % 7;
      if (k > 2 && k < 6 && Math.abs(t) < 0.65 && z < 30) return Px.col(Math.abs(t) < 0.12 ? '#fbf7ee' : '#36597e', 1.05 - (t + 1) * 0.15);
      return Px.shadeD(Px.hex('#f5e8c8'), 1.06 - (t + 1) * 0.2, px, py);
    });
    sp.cone(0.78, 0.76, 5.6, top, 12, (dx, dy, k, px, py) => (Px.MODE.snow && dy < 0 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex('#5f9f86'), 1.18 - dx * 0.3, px, py)));
    const p = sp.p(0.78, 0.76, top + 13);
    sp.buf.set(p[0], p[1], Px.col('#e8c33a'));
    sp.buf.set(p[0], p[1] - 1, Px.col('#e8c33a'));
    return finish(sp);
  }

  /** Kvartershus med butik i bottenvåningen och takkupor. */
  function butikshus() {
    const { mk, yard, finish, awningL, chimney } = h();
    const sp = mk(1, 1, 54);
    yard(sp, 'paved');
    sp.shadow(0.08, 0.1, 0.92, 0.88, 40);
    block(sp, 0.08, 0.1, 0.92, 0.88, 0, 8, { base: '#e8e1d0', shop: { z: 1, h: 5.5, glass: '#7fbcd8', frame: '#3b302c' } });
    block(sp, 0.08, 0.1, 0.92, 0.88, 8, 26, { base: '#7f9a8c', trim: '#f4f1e8', windows: { rows: [2, 8, 14], w: 2.6, h: 4, gap: 2, margin: 1.5, glass: '#36597e' } });
    awningL(sp, 0.14, 0.86, 0.88, 7.5, '#c2413a');
    const slate = (s, t, len, H, px, py, side) => (Px.MODE.snow ? Px.snowAt(side === 'L' ? 1 : 0.8, px, py) : Px.shadeD(Px.hex('#4a4b55'), L[side] * (Math.floor(t) % 2 ? 0.85 : 1.1), px, py));
    block(sp, 0.06, 0.08, 0.94, 0.9, 26, 32, slate);
    dormers(sp, [0.16, 0.42, 0.68], 0.94, 26.8, '#f4f1e8', '#4a4b55');
    chimney(sp, 0.3, 0.3, 34, 41, '#7d4334');
    sp.gableX(0.08, 0.1, 0.92, 0.88, 32, 4, 0, R('#5a5b66'), slate);
    return finish(sp);
  }

  /* ======================= BOSTÄDER 4: HÖGHUS ======================= */
  const towerWall = (hex, top, o) => {
    const rows = [];
    for (let z = 3; z < top - 3; z += 7) rows.push(z);
    return W(Object.assign({ base: hex, windows: { rows: rows, w: 3, h: 4, gap: 2, margin: 1.5, glass: '#3d5f86', lit: true } }, o || {}));
  };
  const steps = (a, b, d) => {
    const out = [];
    for (let z = a; z < b; z += d) out.push(z);
    return out;
  };
  const towerDoor = { door: { at: 'mid', w: 3, h: 5, color: '#3a2a20', side: 'L' } };

  /** Två sammanbyggda torn i olika höjd. */
  function parhus() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 82);
    yard(sp, 'paved');
    sp.shadow(0.08, 0.1, 0.92, 0.88, 58);
    block(sp, 0.1, 0.1, 0.56, 0.7, 0, 64, towerWall('#e2d3b8', 64), Px.flatRoof('#5d5a58', '#a9a49c'));
    solid(sp, 0.24, 0.24, 0.42, 0.42, 64, 69, '#9b968e');
    block(sp, 0.46, 0.34, 0.92, 0.9, 0, 46, towerWall('#b5674a', 46, Object.assign({ bricks: true }, towerDoor)), Px.flatRoof('#5d5a58', '#d8d2c4'));
    balconies(sp, 0.52, 0.86, 0.9, steps(9, 42, 7));
    shrub(sp, 0.6, 0.5, 46, 2.2);
    shrub(sp, 0.8, 0.7, 46, 1.8);
    return finish(sp);
  }

  /** Vitt punkthus med inglasade balkonger. */
  function glashus() {
    const { mk, yard, finish, bush } = h();
    const sp = mk(1, 1, 80);
    yard(sp, 'grass');
    bush(sp, 0.93, 0.1, 2.4);
    sp.shadow(0.12, 0.12, 0.88, 0.86, 58);
    const w = towerWall('#f0eee8', 60, towerDoor);
    const left = (s, t, len, H, px, py, side) => {
      if (t > 7 && (s < 4.2 || s > len - 4.2)) {
        const k = Math.floor(t) % 7;
        if (k === 0) return Px.col('#fbfaf4', L[side]);
        if (Math.floor(s) % 2 === 0 && k < 3) return Px.col('#cfe9ee', L[side]);
        return Px.col(k < 3 ? '#a8d8e0' : '#5aa7b8', L[side]);
      }
      return w(s, t, len, H, px, py, side);
    };
    sp.box(0.12, 0.12, 0.88, 0.86, 0, 60, { left: left, right: w, top: Px.flatRoof('#8b8f96', '#fbfaf4') });
    block(sp, 0.28, 0.28, 0.72, 0.7, 60, 66, { base: '#5aa7b8', glassGrid: '#f0eee8' }, Px.flatRoof('#8b8f96', '#fbfaf4', 1));
    return finish(sp);
  }

  /** Trappat höghus med takträdgårdar. */
  function tradgardshus() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 84);
    yard(sp, 'paved');
    sp.shadow(0.08, 0.1, 0.92, 0.9, 56);
    const green = Px.MODE.season === 'winter' ? '#879660' : Px.MODE.season === 'autumn' ? '#95a94b' : '#6fae4d';
    const garden = Px.flatRoof(green, '#d8d2c4', 1);
    block(sp, 0.08, 0.1, 0.92, 0.9, 0, 26, towerWall('#cbb89c', 26, towerDoor), garden);
    for (const [x, y] of [[0.2, 0.84], [0.5, 0.85], [0.86, 0.8], [0.87, 0.5]]) shrub(sp, x, y, 26, 2);
    block(sp, 0.12, 0.14, 0.78, 0.74, 26, 48, towerWall('#dccbb0', 22), garden);
    for (const [x, y] of [[0.2, 0.7], [0.5, 0.71], [0.73, 0.5]]) shrub(sp, x, y, 48, 1.8);
    block(sp, 0.16, 0.18, 0.62, 0.58, 48, 68, towerWall('#ecdcc2', 20), garden);
    X().tree(sp, 0.95, 0.96, 0.5, 11);
    shrub(sp, 0.3, 0.4, 68, 2.2);
    shrub(sp, 0.5, 0.5, 68, 1.8);
    return finish(sp);
  }

  /** Tegeltorn med koppartak. */
  function tegeltorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 84);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.12, 0.88, 0.88, 58);
    block(sp, 0.1, 0.1, 0.9, 0.9, 0, 8, Object.assign({ base: '#d9d2c2', windows: { rows: [2], w: 4, h: 4.5, gap: 1.5, margin: 1.5, glass: '#6fa8c8' } }, towerDoor), snowTop('#d9d2c2'));
    block(sp, 0.14, 0.14, 0.86, 0.86, 8, 58, towerWall('#8f4632', 50, { bricks: true, trim: '#c98a64' }));
    solid(sp, 0.12, 0.12, 0.88, 0.88, 58, 60, '#d9d2c2');
    balconies(sp, 0.36, 0.64, 0.86, steps(16, 54, 7), '#4b4e56');
    sp.gableX(0.14, 0.14, 0.86, 0.86, 60, 12, 0.02, copper(), W({ base: '#8f4632', bricks: true, windows: { rows: [2], cols: [4.5], w: 3, h: 4 } }));
    return finish(sp);
  }

  /** Runt höghus med fönsterband. */
  function runthus() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 84);
    yard(sp, 'paved');
    sp.shadow(0.2, 0.2, 0.8, 0.8, 58);
    const top = 62;
    sp.cylinder(0.5, 0.5, 11.5, 0, top, (t, hh, px, py, tp) => {
      if (tp) return Px.MODE.snow ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#8b8f96'), 1, px, py);
      const z = Math.floor(hh * top);
      const f = 1.1 - (t + 1) * 0.22;
      if (z < 6) return Math.abs(t + 0.3) < 0.16 ? Px.col('#2c3440') : Px.col('#c9c2b2', f);
      const k = (z - 6) % 6;
      if (k === 0) return Px.col('#fbfaf4', f);
      if (k > 2) return Math.floor((Math.asin(BM.clamp(t, -1, 1)) + 1.6) * 6) % 4 === 0 ? Px.col('#e9e4d8', f) : Px.col(H2(Math.floor(px / 2), z, 4) < 0.12 ? '#f6d77a' : '#4f7fa6', f);
      return Px.shadeD(Px.hex('#e9e4d8'), f, px, py);
    });
    sp.cylinder(0.5, 0.5, 6, top, top + 5, metal('#b9bcc2', 30));
    sp.line3([0.5, 0.5, top + 6], [0.5, 0.5, top + 14], Px.col('#c9ccd2'));
    return finish(sp);
  }

  /** Höghus med fasadplattor i glada färger. */
  function fargtorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 78);
    yard(sp, 'grass');
    sp.shadow(0.12, 0.12, 0.88, 0.88, 56);
    const cols = ['#e8b84a', '#e07a4a', '#4fa39a', '#e8b84a', '#7fb8d0'];
    const base = towerWall('#f0ede4', 56, towerDoor);
    const wall = (s, t, len, H, px, py, side) => {
      const c = base(s, t, len, H, px, py, side);
      const floor = Math.floor(t / 7);
      const tz = t - floor * 7;
      if (floor > 0 && floor < 8 && tz < 2.6) return Px.col(cols[(floor * 2 + Math.floor(s / 6.1) + (side === 'L' ? 0 : 1)) % cols.length], L[side]);
      return c;
    };
    block(sp, 0.12, 0.12, 0.88, 0.88, 0, 58, wall, Px.flatRoof('#6b6f76', '#d8d2c4'));
    solid(sp, 0.5, 0.22, 0.78, 0.46, 58, 63, '#4fa39a');
    shrub(sp, 0.94, 0.94, 0, 2);
    return finish(sp);
  }

  /** Extra radhus i villaförorter. */
  function radhusTak(v) {
    const { mk, yard, finish, fence, flowers } = h();
    const hexes = v ? ['#f0dfae', '#f0dfae', '#f0dfae'] : ['#f3f1ea', '#5d6f7c', '#f3f1ea'];
    const roof = v ? '#9c4632' : '#3c3e48';
    const sp = mk(1, 1, 34);
    yard(sp, 'grass');
    flowers(sp, 12, 210 + v);
    sp.shadow(0.06, 0.26, 0.94, 0.74, 18);
    for (let k = 0; k < 3; k++) {
      const x0 = 0.07 + k * 0.287;
      const wall = { base: hexes[k], planks: !!v, windows: { rows: [7.5], cols: [1.2], w: 2, h: 3.4 }, door: { at: 1, w: 2, h: 5, color: ['#b5482f', '#e8b84a', '#3f6f8a'][k], side: 'L' } };
      block(sp, x0, 0.28, x0 + 0.287, 0.74, 0, 11, wall);
      sp.gableY(x0, 0.28, x0 + 0.287, 0.74, 11, 6, 0.015, R(roof), W({ base: hexes[k], planks: !!v }));
    }
    fence(sp, '#ffffff', false);
    return finish(sp);
  }

  /* ======================= BUTIKER 1 ======================= */
  /** Kafé med uteservering. */
  function kafe() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 30);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.14, 0.76, 0.6, 14);
    block(sp, 0.14, 0.14, 0.76, 0.6, 0, 8, { base: '#7d5a44', planks: true, trim: '#f4e6cc', shop: { z: 1.5, h: 5, glass: '#f2d58a', frame: '#3b2a20' } });
    sp.gableX(0.14, 0.14, 0.76, 0.6, 8, 5, 0.04, R('#3f6f5a'), W({ base: '#7d5a44', planks: true }));
    for (const [x, y, c] of [[0.3, 0.84, '#d9693f'], [0.88, 0.5, '#e8b84a']]) {
      solid(sp, x - 0.05, y - 0.05, x + 0.05, y + 0.05, 1.4, 2.2, '#f4f1e8');
      parasol(sp, x, y, c);
    }
    return finish(sp);
  }

  /** Blomsterhandel i ett litet växthus. */
  function blomsterhandel() {
    const { mk, yard, finish, signBox } = h();
    const sp = mk(1, 1, 30);
    yard(sp, 'paved');
    sp.shadow(0.16, 0.18, 0.84, 0.66, 14);
    const glass = (s, t, len, H, px, py, side) => {
      if (side === 'L' && s > len / 2 - 2 && s < len / 2 + 2 && t < 6) return Px.col('#3f7f5a', L[side]);
      if (Math.floor(s) % 3 === 0 || t > H - 1 || Math.floor(t) === 4) return Px.col('#f4f8f2', L[side]);
      return Px.col(t < 3 && H2(px, py, 5) < 0.5 ? ['#e86a9a', '#ffd84a', '#5bae4a'][px % 3] : '#9fdcc8', L[side] + 0.08);
    };
    block(sp, 0.16, 0.18, 0.84, 0.66, 0, 8, glass);
    sp.gableX(0.16, 0.18, 0.84, 0.66, 8, 6, 0.02, Px.MODE.snow ? R('#d5ece8', { flatMetal: true }) : (u, v, len, px, py) => Px.col(px % 4 === 0 ? '#f4f8f2' : '#b4e6d8', v < 0.1 ? 1.1 : 1), glass);
    signBox(sp, 0.3, 0.7, 0.7, 7, 11, '#d2568a');
    X().flowerBed(sp, 0.12, 0.78, 0.42, 0.92, 61);
    X().flowerBed(sp, 0.58, 0.78, 0.9, 0.92, 67);
    return finish(sp);
  }

  /** Glasskiosk med en jättestrut på taket. */
  function glasskiosk() {
    const { mk, yard, finish, awningL } = h();
    const sp = mk(1, 1, 36);
    yard(sp, 'paved');
    sp.shadow(0.22, 0.22, 0.76, 0.72, 12);
    block(sp, 0.24, 0.24, 0.76, 0.72, 0, 8, { base: '#f7d6e0', trim: '#ffffff', shop: { z: 3, h: 4, glass: '#bfe6f2', frame: '#e86a9a' } });
    solid(sp, 0.18, 0.18, 0.82, 0.78, 8, 9.4, '#ffffff');
    awningL(sp, 0.24, 0.76, 0.72, 7.6, '#e86a9a');
    for (let k = 0; k < 8; k++) {
      const c = sp.p(0.5, 0.48, 10 + k);
      const r = 0.6 + k * 0.42;
      for (let dx = -Math.round(r); dx <= Math.round(r); dx++) sp.buf.set(c[0] + dx, c[1], Px.col((dx + k) % 2 ? '#d99a4e' : '#c27f38'));
    }
    const p = sp.p(0.5, 0.48, 20);
    sp.buf.ellipse(p[0] + 0.5, p[1], 4, 3.6, (dx, dy, px, py) => Px.shadeD(Px.hex('#f7a6c0'), 1.12 - dx * 0.2 - dy * 0.15, px, py));
    sp.buf.ellipse(p[0] + 0.5, p[1] - 4, 3, 2.8, (dx, dy, px, py) => Px.shadeD(Px.hex('#fff6e0'), 1.05 - dx * 0.2 - dy * 0.1, px, py));
    sp.buf.set(p[0], p[1] - 7, Px.col('#d23a32'));
    X().bench(sp, 0.3, 0.88, true);
    X().bench(sp, 0.6, 0.88, true);
    return finish(sp);
  }

  /* ======================= BUTIKER 2 ======================= */
  /** Matbutik med parkering och skyltstolpe. */
  function matbutik() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 40);
    yard(sp, 'concrete');
    sp.shadow(0.06, 0.08, 0.9, 0.64, 18);
    for (let k = 0; k < 4; k++) sp.line3([0.12 + k * 0.2, 0.76, 0], [0.12 + k * 0.2, 0.95, 0], Px.col('#f2f2ee'));
    block(sp, 0.06, 0.08, 0.92, 0.64, 0, 13, { base: '#eceae2', shop: { z: 1, h: 5, glass: '#86c2dd', frame: '#4a4640' }, band: { z: 8, h: 3.4, color: '#2f9a52', text: true } }, Px.flatRoof('#83878e', '#2f9a52'));
    solid(sp, 0.2, 0.2, 0.36, 0.34, 13, 16, '#d0d4da');
    solid(sp, 0.5, 0.26, 0.62, 0.38, 13, 15, '#d0d4da');
    const car = (x, hex) => {
      solid(sp, x, 0.76, x + 0.11, 0.94, 0.5, 3, hex);
      sp.box(x + 0.01, 0.8, x + 0.1, 0.9, 3, 4.6, { left: Px.solid('#9fd0ee', 0.95), right: Px.solid('#9fd0ee', 0.7), top: snowTop(hex, 1.1) });
    };
    car(0.15, '#d94a3a');
    car(0.55, '#3a78d9');
    sp.line3([0.93, 0.93, 0], [0.93, 0.93, 20], Px.col('#8a8f96'));
    sp.box(0.82, 0.9, 1, 0.95, 16, 24, { left: W({ base: '#2f9a52', band: { z: 2, h: 3, color: '#ffd23f' } }), right: Px.solid('#2f9a52', 0.7), top: snowTop('#2f9a52') });
    return finish(sp);
  }

  /** Smalt gavelhus med butik, som i en gammal stadskärna. */
  function gavelhus() {
    const { mk, yard, finish, awningL } = h();
    const sp = mk(1, 1, 48);
    yard(sp, 'paved');
    sp.shadow(0.1, 0.14, 0.9, 0.86, 26);
    const half = (x0, x1, hex, shopHex, z1, rise) => {
      block(sp, x0, 0.16, x1, 0.84, 0, z1, { base: hex, trim: '#fbf7ee', shop: { z: 1, h: 5.5, glass: '#7fbcd8', frame: shopHex }, windows: { rows: steps(9.5, z1 - 4, 6), w: 2, h: 4, gap: 1.2, margin: 1 } });
      sp.gableY(x0, 0.16, x1, 0.84, z1, rise, 0.02, R('#a8482f'), W({ base: hex, windows: { rows: [1.5], cols: [2], w: 2, h: 3 } }));
      awningL(sp, x0 + 0.03, x1 - 0.03, 0.84, 7.5, shopHex);
    };
    half(0.1, 0.5, '#e0a44e', '#3f6f8a', 17, 9);
    half(0.5, 0.9, '#c96a5a', '#3f7f5a', 21, 8);
    return finish(sp);
  }

  /** Restaurang med servering på takterrassen. */
  function restaurang() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 40);
    yard(sp, 'paved');
    sp.shadow(0.1, 0.12, 0.9, 0.88, 22);
    block(sp, 0.1, 0.12, 0.9, 0.88, 0, 11, { base: '#3f4f5c', shop: { z: 1.5, h: 6, glass: '#f2c96a', frame: '#1f2a33' } }, Px.flatRoof('#a87a50', '#d8d2c4', 1));
    block(sp, 0.1, 0.12, 0.46, 0.5, 11, 19, { base: '#e9e0cc', windows: { rows: [2], w: 3, h: 4, gap: 1.2, margin: 1 } }, Px.flatRoof('#6b6f76', '#d8d2c4'));
    for (const [x, y, c] of [[0.7, 0.42, '#e8b84a'], [0.36, 0.74, '#d23a32']]) {
      sp.line3([x, y, 11], [x, y, 16], Px.col('#f2efe6'));
      sp.cone(x, y, 3, 16, 2.4, (dx, dy, k, px) => Px.col(px % 2 ? c : '#fff7e6', 1.05 - dx * 0.2));
    }
    rail(sp, 0.1, 0.12, 0.9, 0.88, 11, '#f4f1e8');
    return finish(sp);
  }

  /* ======================= BUTIKER 3 ======================= */
  /** Klassiskt varuhus i sten med kopparkupol. */
  function stenvaruhus() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 62);
    yard(sp, 'paved');
    sp.shadow(0.06, 0.08, 0.94, 0.92, 40);
    block(sp, 0.06, 0.08, 0.94, 0.92, 0, 8, { base: '#a99a80', shop: { z: 1, h: 5.5, glass: '#f0d48a', frame: '#4a3c30' }, door: { at: 'mid', w: 4, h: 7, color: '#6b4a24', side: 'L' } });
    const stone = Px.hex('#e6d8b8');
    const arch = (s, t, len, H, px, py, side) => {
      const ls = (s - 0.6) % 4;
      if (s > 0.6 && s < len - 1 && ls < 2.7 && t > 1 && t < H - 4 - (ls < 0.6 || ls > 2.1 ? 1 : 0)) return Px.col(Math.floor(t) % 7 === 0 ? '#e6d8b8' : ls < 0.9 ? '#8fb6cc' : '#3d6a8c', L[side]);
      if (Math.floor(t) === Math.floor(H) - 2) return Px.col('#b5a380', L[side]);
      return Px.shadeD(stone, L[side] * (0.95 + t / H / 12), px, py);
    };
    block(sp, 0.06, 0.08, 0.94, 0.92, 8, 30, arch, Px.flatRoof('#7a756a', '#f0e6cc'));
    const z = 30;
    sp.cylinder(0.5, 0.5, 7.5, z, z + 5, (t, hh, px, py, top) => (top ? Px.col('#5f9f86') : Px.col(Math.floor(px) % 3 === 0 ? '#f0e6cc' : '#3d6a8c', 1.08 - (t + 1) * 0.2)));
    const c = sp.p(0.5, 0.5, z + 5);
    sp.buf.ellipse(c[0] + 0.5, c[1] - 2.5, 7.5, 7, (dx, dy, px, py) => (dy > 0.55 ? null : Px.MODE.snow && dy < -0.15 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex('#5f9f86'), (1.15 - dx * 0.3 - dy * 0.12) * (Math.abs(dx * 8) % 3 < 0.7 ? 0.88 : 1), px, py)));
    sp.buf.line(c[0], c[1] - 14, c[0], c[1] - 9, Px.col('#e8c33a'));
    sp.buf.fillRect(c[0] + 1, c[1] - 14, 4, 2, Px.col('#d23a32'));
    return finish(sp);
  }

  /** Hotell med lodrät neonskylt. */
  function hotell() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 70);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.1, 0.9, 0.86, 48);
    const rows = steps(3, 38, 6);
    block(sp, 0.12, 0.1, 0.9, 0.84, 0, 9, { base: '#e9dfc8', windows: { rows: [2], w: 4, h: 5, gap: 1.5, margin: 1.5, glass: '#f0d48a' }, door: { at: 'mid', w: 4, h: 7, color: '#7a2f26', side: 'L' } });
    block(sp, 0.12, 0.1, 0.9, 0.84, 9, 48, { base: '#7a3b34', bricks: true, trim: '#e9dfc8', windows: { rows: rows, w: 2.6, h: 3.6, gap: 2, margin: 2, lit: true } }, Px.flatRoof('#5d5a58', '#e9dfc8'));
    solid(sp, 0.34, 0.84, 0.7, 0.98, 8, 9.4, '#d23a32');
    for (const x of [0.36, 0.68]) sp.line3([x, 0.96, 0], [x, 0.96, 8], Px.col('#e8c33a'));
    // Skylten sticker ut från hörnet
    sp.box(0.9, 0.78, 1.02, 0.84, 18, 46, { left: (s, t, len, H) => Px.col(t < 1 || t > H - 1 ? '#ffd23f' : Math.floor(t) % 4 === 0 ? '#1f3350' : Math.floor(t) % 4 === 2 ? '#fff6c9' : '#ffd23f'), right: Px.solid('#1f3350', 1), top: Px.solid('#ffd23f') });
    solid(sp, 0.3, 0.26, 0.5, 0.42, 48, 52, '#9b968e');
    return finish(sp);
  }

  /** Köpcenter i mörk plåt med stora ljusskärmar. */
  function skarmhus() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 52);
    yard(sp, 'paved');
    sp.shadow(0.06, 0.08, 0.94, 0.92, 36);
    const screen = (s0, s1, t0, t1, a, b) => (s, t) => {
      if (s < s0 || s > s1 || t < t0 || t > t1) return null;
      if (s < s0 + 0.8 || s > s1 - 0.8 || t < t0 + 0.8 || t > t1 - 0.8) return Px.col('#dfe6ee');
      return Px.col((s - s0) / (s1 - s0) > (t - t0) / (t1 - t0) ? a : b);
    };
    const dark = W({ base: '#3d4450', corrugated: true });
    const lower = W({ base: '#d8dce2', shop: { z: 1, h: 5, glass: '#8fd0e8', frame: '#2c3440' }, door: { at: 'mid', w: 5, h: 6, color: '#2c3440', side: 'L' } });
    const s1 = screen(1.5, 8.5, 6, 18, '#f2559a', '#ffb84a');
    const s2 = screen(2, 11, 4, 12, '#3fc0e0', '#4a6af0');
    block(sp, 0.06, 0.08, 0.94, 0.92, 0, 8, lower);
    sp.box(0.06, 0.08, 0.94, 0.92, 8, 31, {
      left: (s, t, len, H, px, py, side) => s1(s, t) || dark(s, t, len, H, px, py, side),
      right: (s, t, len, H, px, py, side) => s2(s, t) || dark(s, t, len, H, px, py, side),
      top: Px.flatRoof('#5d6168', '#8fd0e8')
    });
    block(sp, 0.1, 0.12, 0.5, 0.5, 31, 39, { base: '#5a6472', glassGrid: '#8fd0e8' }, Px.flatRoof('#5d6168', '#b9bcc2'));
    return finish(sp);
  }

  /* ======================= KONTOR 1 ======================= */
  /** Litet kontor i tegel från sekelskiftet. */
  function tegelkontor() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 38);
    yard(sp, 'paved');
    sp.shadow(0.14, 0.18, 0.86, 0.84, 20);
    block(sp, 0.14, 0.18, 0.86, 0.84, 0, 15, { base: '#9c5238', bricks: true, trim: '#e8dcc2', windows: { rows: [2.5, 9], w: 2.4, h: 4.4, gap: 1.8, margin: 1.6 }, door: { at: 'mid', w: 2.6, h: 6, color: '#2f4a3c', side: 'L' } });
    sp.gableY(0.14, 0.18, 0.86, 0.84, 15, 8, 0.03, R('#4a5a58'), W({ base: '#9c5238', bricks: true, windows: { rows: [1.5], cols: [4], w: 3, h: 3.4 } }));
    return finish(sp);
  }

  /** Kontor i trä med solceller på taket. */
  function trakontor() {
    const { mk, yard, finish, bush } = h();
    const sp = mk(1, 1, 32);
    yard(sp, 'grass');
    bush(sp, 0.92, 0.12, 2.4);
    sp.shadow(0.12, 0.18, 0.88, 0.84, 18);
    block(sp, 0.12, 0.18, 0.88, 0.84, 0, 14, { base: '#b88455', planks: true, windows: { rows: [2, 8.5], w: 5, h: 4, gap: 1, margin: 1.2, glass: '#5f93b8', frame: '#f0e6d2' } }, Px.flatRoof('#7d8078', '#e8dcc2'));
    for (let k = 0; k < 3; k++) {
      const y0 = 0.24 + k * 0.19;
      const P = sp.p(0.2, y0, 18);
      sp.buf.face(P, sp.sub(sp.p(0.8, y0, 18), P), sp.sub(sp.p(0.2, y0 + 0.14, 14.5), P), (u, v, px, py) => (Px.MODE.snow && H2(px, py, 2) < 0.5 ? Px.col('#e9eff6') : u < 0.03 || u > 0.97 || v > 0.92 ? Px.col('#c9ced6') : Px.col(Math.floor(u * 8) % 2 ? '#26467e' : '#3a62a4')));
    }
    return finish(sp);
  }

  /** Glaspaviljong på en indragen bottenvåning. */
  function glaspaviljong() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 32);
    yard(sp, 'paved');
    sp.shadow(0.1, 0.12, 0.92, 0.88, 18);
    block(sp, 0.24, 0.26, 0.76, 0.74, 0, 6, { base: '#4b5058', door: { at: 'mid', w: 3, h: 5, color: '#d8a24a', side: 'L' } });
    solid(sp, 0.1, 0.12, 0.92, 0.88, 6, 7.2, '#f0eee8');
    block(sp, 0.1, 0.12, 0.92, 0.88, 7, 15, { base: '#6fb4c4', glassGrid: '#f0eee8' }, Px.flatRoof('#8b9098', '#f0eee8'));
    for (const [x, y] of [[0.14, 0.84], [0.88, 0.84], [0.88, 0.2]]) sp.line3([x, y, 0], [x, y, 6], Px.col('#f0eee8'));
    solid(sp, 0.36, 0.34, 0.56, 0.5, 15, 17.4, '#d0d4da');
    return finish(sp);
  }

  /** Vitt kontor med orange lameller. */
  function lamellkontor() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 36);
    yard(sp, 'paved');
    sp.shadow(0.14, 0.16, 0.86, 0.86, 20);
    const wall = (s, t, len, H, px, py, side) => {
      if (t < 5) return side === 'L' && s > len / 2 - 2 && s < len / 2 + 2 ? Px.col('#2c3440', L[side]) : Px.col('#c9c4b8', L[side]);
      if (Math.floor(s) % 3 === 0) return Px.col('#e2803c', L[side]);
      if (Math.floor(t) % 6 === 5) return Px.col('#f4f1e8', L[side]);
      return Px.col('#466a86', L[side] * (Math.floor(t) % 6 > 2 ? 1.15 : 1));
    };
    block(sp, 0.14, 0.16, 0.86, 0.86, 0, 18, wall, Px.flatRoof('#7d828a', '#f4f1e8'));
    solid(sp, 0.3, 0.3, 0.5, 0.5, 18, 21, '#f4f1e8');
    shrub(sp, 0.94, 0.4, 0, 1.8);
    return finish(sp);
  }

  /* ======================= KONTOR 2 ======================= */
  /** Loftkontor i en gammal fabrik. */
  function loftkontor() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 52);
    yard(sp, 'paved');
    sp.shadow(0.08, 0.1, 0.92, 0.9, 34);
    block(sp, 0.08, 0.1, 0.92, 0.9, 0, 31, { base: '#8f4a36', bricks: true, trim: '#6d3628', windows: { rows: [2.5, 10, 17.5, 25], w: 4, h: 5.4, gap: 1.4, margin: 1.4, glass: '#5f8aa8', frame: '#2f3338' }, door: { at: 5, w: 4, h: 6, color: '#2f3338', side: 'L' } }, Px.flatRoof('#5d5a58', '#b58a6a'));
    sp.cylinder(0.32, 0.34, 4, 34, 41, metal('#8a5c38', 5));
    sp.cone(0.32, 0.34, 4.6, 41, 4, (dx, dy, k, px, py) => Px.shadeD(Px.hex(Px.MODE.snow ? '#e9eff6' : '#5d3f28'), 1.1 - dx * 0.25, px, py));
    for (const [x, y] of [[0.22, 0.4], [0.42, 0.4]]) sp.line3([x, y, 31], [x, y, 35], Px.col('#3b3f46'));
    solid(sp, 0.6, 0.5, 0.78, 0.66, 31, 34, '#9aa0a8');
    return finish(sp);
  }

  /** Trappat glashus. */
  function trappkontor() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 56);
    yard(sp, 'paved');
    sp.shadow(0.08, 0.1, 0.92, 0.9, 34);
    const g = { base: '#6f8fc4', glassGrid: '#eef1f4' };
    block(sp, 0.08, 0.1, 0.92, 0.9, 0, 4, { base: '#eef1f4', door: { at: 'mid', w: 4, h: 4, color: '#2c3440', side: 'L' } });
    block(sp, 0.08, 0.1, 0.92, 0.9, 4, 18, g, Px.flatRoof('#86a86a', '#eef1f4'));
    for (const [x, y] of [[0.8, 0.84], [0.86, 0.3], [0.3, 0.86]]) shrub(sp, x, y, 18, 1.7);
    block(sp, 0.08, 0.1, 0.74, 0.74, 18, 29, g, Px.flatRoof('#86a86a', '#eef1f4'));
    shrub(sp, 0.66, 0.66, 29, 1.7);
    block(sp, 0.08, 0.1, 0.54, 0.56, 29, 40, g, Px.flatRoof('#6b7078', '#eef1f4'));
    return finish(sp);
  }

  /** Mörkt kontorshus med lodräta bronslister. */
  function bronskontor() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 56);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.12, 0.88, 0.88, 36);
    const wall = (s, t, len, H, px, py, side) => {
      if (Math.floor(s) % 3 === 0) return Px.shadeD(Px.hex('#c08a4e'), L[side] * 1.05, px, py);
      if (Math.floor(t) % 6 === 0) return Px.col('#2b3038', L[side]);
      return Px.col(H2(Math.floor(s / 3), Math.floor(t / 6), 9) < 0.18 ? '#f0cf7a' : '#3f5568', L[side] * (Math.floor(t) % 6 > 3 ? 1.2 : 1));
    };
    block(sp, 0.16, 0.16, 0.84, 0.84, 0, 5, { base: '#2b3038', windows: { rows: [1], w: 4, h: 3.4, gap: 1, margin: 1, glass: '#f0cf7a' } });
    block(sp, 0.12, 0.12, 0.88, 0.88, 5, 37, wall, Px.flatRoof('#3b4048', '#c08a4e'));
    block(sp, 0.3, 0.3, 0.7, 0.7, 37, 41, { base: '#2b3038' }, snowTop('#4b5058'));
    return finish(sp);
  }

  /** Kontor med rundat glashörn. */
  function hornkontor() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 54);
    yard(sp, 'paved');
    sp.shadow(0.08, 0.1, 0.84, 0.84, 34);
    block(sp, 0.08, 0.1, 0.84, 0.84, 0, 32, { base: '#f0ece2', windows: { rows: steps(2.5, 28, 6), w: 4, h: 3.6, gap: 1.2, margin: 1.2, glass: '#4f9a8a' } }, Px.flatRoof('#7d828a', '#cfd3d8'));
    const top = 37;
    sp.cylinder(0.69, 0.69, 6.4, 0, top, (t, hh, px, py, tp) => {
      if (tp) return Px.MODE.snow ? Px.snowAt(1, px, py) : Px.col('#8fc4b8');
      const z = Math.floor(hh * top);
      const f = 1.12 - (t + 1) * 0.22;
      if (z < 5) return Math.abs(t) < 0.3 ? Px.col('#2c3440') : Px.col('#f0ece2', f);
      if ((z - 5) % 5 === 0) return Px.col('#f0ece2', f);
      return Px.shadeD(Px.hex((px + z) % 7 < 2 ? '#a8e0d4' : '#5fae9e'), f, px, py);
    });
    return finish(sp);
  }

  /* ======================= KONTOR 3 ======================= */
  /** Skyskrapa i avsmalnande block. */
  function etagetorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 96);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.12, 0.88, 0.88, 60);
    const stone = (H0) => ({ base: '#e2d4b6', trim: '#f4ead2', windows: { rows: steps(2.5, H0 - 4, 6), w: 2, h: 4.4, gap: 1.3, margin: 1.4, glass: '#4a6a86' } });
    block(sp, 0.08, 0.1, 0.92, 0.9, 0, 18, Object.assign({ door: { at: 'mid', w: 4, h: 6, color: '#6b4a24', side: 'L' } }, stone(18)), snowTop('#b5a380'));
    block(sp, 0.16, 0.18, 0.84, 0.82, 18, 42, stone(24), snowTop('#b5a380'));
    block(sp, 0.25, 0.27, 0.75, 0.73, 42, 62, stone(20), snowTop('#b5a380'));
    block(sp, 0.34, 0.36, 0.66, 0.64, 62, 70, { base: '#5f9f86' });
    sp.cone(0.5, 0.5, 6, 70, 13, (dx, dy, k, px, py) => (Px.MODE.snow && dy < 0 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex('#5f9f86'), 1.16 - dx * 0.3, px, py)));
    sp.line3([0.5, 0.5, 82], [0.5, 0.5, 90], Px.col('#e8c33a'));
    return finish(sp);
  }

  /** Runt glastorn. */
  function rundtorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 92);
    yard(sp, 'paved');
    sp.shadow(0.2, 0.2, 0.8, 0.8, 60);
    const top = 70;
    sp.cylinder(0.5, 0.5, 11, 0, top, (t, hh, px, py, tp) => {
      if (tp) return Px.MODE.snow ? Px.snowAt(1, px, py) : Px.col('#5d6f86');
      const z = Math.floor(hh * top);
      const f = 1.2 - (t + 1) * 0.28;
      if (z < 6) return Math.abs(t + 0.3) < 0.2 ? Px.col('#2c3440') : Px.col('#dfe5ea', f);
      if ((z - 6) % 6 === 0) return Px.col('#eef2f6', f);
      if (Math.floor((Math.asin(BM.clamp(t, -1, 1)) + 1.6) * 7) % 3 === 0) return Px.col('#b8ccdc', f);
      return Px.shadeD(Px.hex((px * 2 + z) % 11 < 3 ? '#8cc4ec' : '#4a86bc'), f, px, py);
    });
    sp.cylinder(0.5, 0.5, 7, top, top + 5, (t, hh, px, py, tp) => (tp ? Px.col(Px.MODE.snow ? '#e9eff6' : '#8fa0b4') : Px.col('#4a86bc', 1.15 - (t + 1) * 0.25)));
    sp.line3([0.5, 0.5, top + 6], [0.5, 0.5, top + 16], Px.col('#c9ccd2'));
    const tp = sp.p(0.5, 0.5, top + 16);
    sp.buf.set(tp[0], tp[1], Px.col('#e04436'));
    return finish(sp);
  }

  /** Torn av förskjutna block. */
  function blocktorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 86);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.12, 0.88, 0.88, 60);
    const parts = [
      [0.1, 0.12, 0.8, 0.82, '#56657a', '#dfe5ea'],
      [0.2, 0.2, 0.92, 0.9, '#7f9fb8', '#f4f6f8'],
      [0.1, 0.14, 0.78, 0.8, '#56657a', '#dfe5ea'],
      [0.22, 0.2, 0.88, 0.86, '#7f9fb8', '#f4f6f8']
    ];
    parts.forEach(([x0, y0, x1, y1, hex, grid], k) => {
      const z = k ? 5 + k * 17 - 5 : 0;
      block(sp, x0, y0, x1, y1, z, 17 + k * 17, { base: hex, glassGrid: grid, door: k ? null : { at: 'mid', w: 4, h: 5, color: '#1f2a33', side: 'L' } }, Px.flatRoof('#7d8a6c', grid));
      if (k < 3) shrub(sp, x1 - 0.06, y1 - 0.4, 17 + k * 17, 1.6);
    });
    solid(sp, 0.4, 0.4, 0.62, 0.6, 68, 72, '#b9bec4');
    return finish(sp);
  }

  /** Torn med snedskuret tak i guldglas. */
  function guldtorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 96);
    yard(sp, 'paved');
    sp.shadow(0.14, 0.14, 0.86, 0.86, 60);
    const g = W({ base: '#c9984a', glassGrid: '#f0dca8' });
    block(sp, 0.12, 0.12, 0.88, 0.88, 0, 6, { base: '#4b4238', door: { at: 'mid', w: 4, h: 5, color: '#f0dca8', side: 'L' } }, snowTop('#4b4238'));
    block(sp, 0.16, 0.16, 0.84, 0.84, 6, 60, g);
    for (let k = 0; k < 8; k++) block(sp, 0.16, 0.16, 0.84 - k * 0.075, 0.84, 60 + k * 2.2, 62.2 + k * 2.2, g, snowTop('#e2bd74'));
    sp.line3([0.2, 0.5, 77], [0.2, 0.5, 88], Px.col('#f0dca8'));
    return finish(sp);
  }

  /* ======================= INDUSTRI 1 ======================= */
  /** Bilverkstad med däck och en bil på lyft. */
  function bilverkstad() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 28);
    yard(sp, 'concrete');
    sp.shadow(0.1, 0.12, 0.8, 0.72, 14);
    const base = W({ base: '#3f78b0', corrugated: true, band: { z: 8, h: 2, color: '#f2f2ee', text: true } });
    const left = (s, t, len, H, px, py, side) => {
      const k = (s - 1) % 5.2;
      if (t < 7 && s > 1 && s < 11.2 && k < 4.2) return k < 0.7 || k > 3.5 ? Px.col('#e8e4da', L[side]) : Px.col(Math.floor(t) % 2 ? '#39424d' : '#4b5663', L[side]);
      return base(s, t, len, H, px, py, side);
    };
    sp.box(0.1, 0.12, 0.8, 0.72, 0, 11, { left: left, right: base, top: Px.flatRoof('#7a828c', '#c9ced6') });
    const tire = (x, y, n) => {
      for (let k = 0; k < n; k++) {
        const p = sp.p(x, y, 1 + k * 1.6);
        sp.buf.ellipse(p[0] + 0.5, p[1], 2.4, 1.5, (dx, dy) => Px.col(dx * dx + dy * dy < 0.2 ? '#6a6e74' : '#23262b'));
      }
    };
    tire(0.9, 0.22, 3);
    tire(0.92, 0.4, 2);
    solid(sp, 0.24, 0.8, 0.5, 0.92, 0.5, 3, '#d94a3a');
    sp.box(0.29, 0.81, 0.43, 0.91, 3, 4.8, { left: Px.solid('#9fd0ee', 0.95), right: Px.solid('#9fd0ee', 0.7), top: snowTop('#d94a3a') });
    return finish(sp);
  }

  /** Lager med lastkajer och containrar. */
  function lager() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 28);
    yard(sp, 'concrete');
    sp.shadow(0.08, 0.1, 0.92, 0.62, 14);
    const wall = { base: '#d9d4c6', corrugated: true, band: { z: 9, h: 1.6, color: '#c8463a' } };
    const base = W(wall);
    const left = (s, t, len, H, px, py, side) => {
      const k = (s - 0.8) % 4.4;
      if (t > 1.5 && t < 7 && s > 0.8 && s < len - 0.6 && k < 3) return Px.col(Math.floor(t) % 2 ? '#8b9098' : '#727780', L[side]);
      return base(s, t, len, H, px, py, side);
    };
    sp.box(0.08, 0.1, 0.92, 0.6, 0, 12, { left: left, right: base, top: Px.flatRoof('#8f959c', '#c9ced6') });
    const cont = (x, y, z, hex) => block(sp, x, y, x + 0.34, y + 0.15, z, z + 3.6, { base: hex, corrugated: true }, snowTop(hex, 1.1));
    cont(0.12, 0.76, 0, '#2f8f6a');
    cont(0.56, 0.74, 0, '#e0902c');
    cont(0.6, 0.74, 3.6, '#3a78d9');
    return finish(sp);
  }

  /** Sågverk med timmerstockar. */
  function sagverk() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 30);
    yard(sp, 'dirt');
    sp.shadow(0.1, 0.12, 0.84, 0.54, 14);
    block(sp, 0.1, 0.12, 0.84, 0.54, 0, 9, { base: '#9c3a2a', planks: true, door: { at: 2, w: 7, h: 7, color: '#3b2a20', side: 'L' }, windows: { rows: [3], cols: [2.5], w: 2, h: 3, side: 'R' } });
    sp.gableX(0.1, 0.12, 0.84, 0.54, 9, 6, 0.06, R('#7d8288', { flatMetal: true }), W({ base: '#9c3a2a', planks: true }));
    const log = (y, z) => {
      sp.box(0.14, y, 0.56, y + 0.08, z, z + 2, { left: Px.solid('#8a5c38', 0.95), right: Px.solid('#e0b880', 1), top: snowTop('#a8744a') });
    };
    log(0.68, 0);
    log(0.78, 0);
    log(0.73, 2);
    log(0.88, 0);
    log(0.83, 2);
    // Staplade plankor
    for (let k = 0; k < 4; k++) sp.box(0.68, 0.66, 0.92, 0.86, k * 1.4, k * 1.4 + 1, { left: Px.solid('#e8c890', 0.95), right: Px.solid('#e8c890', 0.75), top: snowTop('#f0d8a8') });
    return finish(sp);
  }

  /** Tegelverkstad med sågtandstak. */
  function tegelverkstad() {
    const { mk, yard, finish, crate } = h();
    const sp = mk(1, 1, 32);
    yard(sp, 'concrete');
    sp.shadow(0.08, 0.14, 0.9, 0.84, 16);
    block(sp, 0.08, 0.14, 0.9, 0.84, 0, 10, { base: '#a0583c', bricks: true, windows: { rows: [3], w: 3, h: 4, gap: 2, margin: 1.5, glass: '#5f8aa8' }, door: { at: 5, w: 4, h: 7, color: '#3f6f4e', side: 'L' } });
    for (let k = 0; k < 3; k++) {
      const y0 = 0.14 + k * 0.233;
      sp.gableX(0.08, y0, 0.9, y0 + 0.233, 10, 4, 0, R('#6b7680', { flatMetal: true }), W({ base: '#a0583c', bricks: true }));
    }
    crate(sp, 0.1, 0.02);
    crate(sp, 0.88, 0.88);
    return finish(sp);
  }

  /* ======================= INDUSTRI 2 ======================= */
  /** Bryggeri med blanka koppartankar. */
  function bryggeri() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 48);
    yard(sp, 'concrete');
    sp.shadow(0.08, 0.1, 0.92, 0.62, 24);
    const e = stack(sp, 0.16, 0.16, 2.2, 36, '#8f4a36');
    block(sp, 0.22, 0.1, 0.92, 0.6, 0, 18, { base: '#b5674a', bricks: true, trim: '#e8dcc2', windows: { rows: [3, 11], w: 3, h: 5, gap: 1.8, margin: 1.6, glass: '#5f8aa8' } });
    sp.gableX(0.22, 0.1, 0.92, 0.6, 18, 6, 0.03, R('#4a5a58'), W({ base: '#b5674a', bricks: true }));
    for (const x of [0.2, 0.5, 0.8]) {
      sp.cylinder(x, 0.78, 3.2, 0, 11, metal('#b5703a', 8));
      sp.cone(x, 0.78, 3.4, 11, 3, (dx, dy, k, px, py) => Px.shadeD(Px.hex(Px.MODE.snow && dy < 0 ? '#e9eff6' : '#e2a266'), 1.15 - dx * 0.3, px, py));
    }
    sp.line3([0.2, 0.78, 14], [0.8, 0.78, 14], Px.col('#8a5a35'));
    return finish(sp, { emit: [e] });
  }

  /** Ljusgrön fabrik med sågtandstak. */
  function sagtandsfabrik() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 44);
    yard(sp, 'concrete');
    sp.shadow(0.06, 0.08, 0.94, 0.92, 22);
    const e = stack(sp, 0.84, 0.18, 2.2, 32, '#b9bec4', '#3f8f6a');
    block(sp, 0.06, 0.24, 0.94, 0.92, 0, 13, { base: '#8fb8a2', corrugated: true, windows: { rows: [5], w: 4, h: 4, gap: 1.6, margin: 1.6, glass: '#d4eef0' }, door: { at: 1, w: 5, h: 8, color: '#f2efe6', side: 'L' } });
    // Sågtänder: glas mot +y, plåt bakom
    for (let k = 0; k < 3; k++) {
      const y0 = 0.24 + k * 0.227;
      const y1 = y0 + 0.227;
      const P = sp.p(0.06, y0, 13);
      const tin = R('#5f8f7a', { flatMetal: true });
      const B = sp.sub(sp.p(0.06, y1, 20), P);
      sp.buf.face(P, sp.sub(sp.p(0.94, y0, 13), P), B, (u, v, px, py) => tin(u, 1 - v, 8, px, py, 'front'));
      sp.wallL(0.06, 0.94, y1, 13, 20, (s, t, len, H, px, py, side) => Px.col(Math.floor(s) % 3 === 0 || t > H - 1 ? '#f2efe6' : '#a8dce8', L[side]));
      const Q = sp.p(0.94, y1, 13);
      sp.buf.face(Q, sp.sub(sp.p(0.94, y0, 13), Q), [0, -7], (u, v, px, py) => (v > 1 - u ? null : Px.shadeD(Px.hex('#8fb8a2'), L.R, px, py)));
    }
    return finish(sp, { emit: [e] });
  }

  /** Distributionscentral med lastbilar vid kajen. */
  function distribution() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 36);
    yard(sp, 'concrete');
    sp.shadow(0.06, 0.06, 0.94, 0.6, 22);
    block(sp, 0.06, 0.06, 0.94, 0.58, 0, 19, { base: '#e4e6ea', corrugated: true, band: { z: 13, h: 3.4, color: '#e0902c', text: true } }, Px.flatRoof('#8f959c', '#e0902c'));
    solid(sp, 0.2, 0.16, 0.4, 0.3, 19, 22, '#c9ced6');
    solid(sp, 0.56, 0.2, 0.7, 0.34, 19, 21, '#c9ced6');
    solid(sp, 0.08, 0.58, 0.92, 0.63, 0, 2, '#8f8a80');
    for (const [x, hex] of [[0.14, '#d94a3a'], [0.42, '#f2f2ee'], [0.7, '#2f8f6a']]) {
      block(sp, x, 0.62, x + 0.16, 0.86, 1, 6.5, { base: hex, corrugated: true }, snowTop(hex, 1.1));
      sp.box(x, 0.87, x + 0.16, 0.96, 0.6, 4.8, { left: (s, t, len, H, px, py, side) => Px.col(t > 2.2 ? '#9fd0ee' : '#3a4a5c', L[side]), right: Px.solid('#3a4a5c', L.R), top: snowTop('#4b5b6e') });
    }
    return finish(sp);
  }

  /** Metallverkstad med travers och skrothög. */
  function metallverkstad() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 44);
    yard(sp, 'concrete');
    sp.shadow(0.06, 0.1, 0.66, 0.9, 22);
    const e = stack(sp, 0.18, 0.2, 2.4, 34, '#6e7a86', '#e0b02a');
    block(sp, 0.06, 0.34, 0.6, 0.92, 0, 16, { base: '#c79a3c', corrugated: true, windows: { rows: [10], w: 3, h: 3, gap: 1.6, margin: 1.4 }, door: { at: 2, w: 5, h: 8, color: '#3b3f46', side: 'L' } });
    sp.gableY(0.06, 0.34, 0.6, 0.92, 16, 4, 0.02, R('#5d636b', { flatMetal: true }), W({ base: '#c79a3c', corrugated: true }));
    const heap = sp.p(0.8, 0.62, 0);
    sp.buf.ellipse(heap[0], heap[1] - 2, 6.5, 4, (dx, dy, px, py) => (Px.MODE.snow && dy < -0.3 ? Px.snowAt(1, px, py) : Px.col(['#8a5c48', '#6e7a86', '#a8acb2', '#5d4a40'][Math.floor(H2(px, py, 3) * 4)], 1.05 - dy * 0.2)));
    // Gul travers över gården
    const y = '#e8b92e';
    for (const [a, b] of [[0.68, 0.3], [0.68, 0.94], [0.94, 0.3], [0.94, 0.94]]) sp.line3([a, b, 0], [a, b, 15], Px.col(y, b > 0.5 ? 1 : 0.8));
    solid(sp, 0.66, 0.6, 0.96, 0.66, 15, 17, y);
    sp.line3([0.94, 0.3, 15], [0.94, 0.94, 15], Px.col(y));
    sp.line3([0.68, 0.3, 15], [0.68, 0.94, 15], Px.col(y, 0.85));
    sp.line3([0.82, 0.63, 15], [0.82, 0.63, 8], Px.col('#2a2a2a'));
    return finish(sp, { emit: [e] });
  }

  /* ======================= INDUSTRI 3 ======================= */
  /** Kemisk fabrik med runda tankar och rör. */
  function kemifabrik() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 60);
    yard(sp, 'concrete');
    sp.shadow(0.06, 0.06, 0.94, 0.94, 28);
    const e1 = stack(sp, 0.2, 0.16, 1.8, 46, '#dfe3e8', '#e0902c');
    sp.cylinder(0.46, 0.18, 2.6, 0, 38, metal('#b9c4cc', 4));
    block(sp, 0.56, 0.08, 0.94, 0.46, 0, 24, { base: '#7f96a8', corrugated: true, windows: { rows: [16], w: 3, h: 3, gap: 1.4, margin: 1.2 } }, Px.flatRoof('#5f7080', '#c9d4dc'));
    const ball = (x, y, r, hex) => {
      for (const d of [-0.12, 0.12]) sp.line3([x + d, y - d, 0], [x + d, y - d, 6], Px.col('#5b6168'));
      sp.line3([x, y, 0], [x, y, 5], Px.col('#6f757c'));
      const c = sp.p(x, y, 5 + r);
      sp.buf.ellipse(c[0] + 0.5, c[1], r, r, (dx, dy, px, py) => (Px.MODE.snow && dy < -0.35 ? Px.snowAt(1 - dx * 0.2, px, py) : Math.abs(dy) < 0.12 ? Px.col('#8f9aa4', 1.05 - dx * 0.2) : Px.shadeD(Px.hex(hex), 1.15 - dx * 0.3 - dy * 0.25, px, py)));
    };
    ball(0.34, 0.6, 4.4, '#f0eee6');
    ball(0.74, 0.78, 4.8, '#f2d98a');
    sp.line3([0.34, 0.6, 14], [0.6, 0.44, 18], Px.col('#e0902c'));
    sp.line3([0.74, 0.78, 15], [0.8, 0.46, 15], Px.col('#e0902c'));
    sp.line3([0.2, 0.2, 30], [0.46, 0.2, 30], Px.col('#8a9096'));
    return finish(sp, { emit: [e1] });
  }

  /** Stålverk med glödande port. */
  function stalverk() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 62);
    yard(sp, 'concrete');
    sp.shadow(0.05, 0.1, 0.95, 0.94, 30);
    const e = [stack(sp, 0.3, 0.14, 2.6, 48, '#5d5650', '#c8463a'), stack(sp, 0.62, 0.14, 2.6, 42, '#5d5650', '#c8463a')];
    const base = W({ base: '#8a5a48', corrugated: true, windows: { rows: [17], w: 3, h: 2.6, gap: 1.6, margin: 1.4, glass: '#f0a83c' } });
    const left = (s, t, len, H, px, py, side) => {
      if (s > 3 && s < 10 && t < 11) {
        const d = Math.min(s - 3, 10 - s, 11 - t);
        return Px.col(d < 0.8 ? '#3b3230' : t < 4 ? '#fff0a0' : t < 7 ? '#ffb83c' : '#e8622c');
      }
      return base(s, t, len, H, px, py, side);
    };
    sp.box(0.05, 0.3, 0.95, 0.92, 0, 22, { left: left, right: base });
    sp.gableX(0.05, 0.3, 0.95, 0.92, 22, 6, 0.02, R('#5a5450', { flatMetal: true }), W({ base: '#8a5a48', corrugated: true }));
    sp.box(0.2, 0.54, 0.8, 0.68, 27, 30, { left: W({ base: '#4b4642' }), right: W({ base: '#4b4642' }), top: snowTop('#6a6460') });
    return finish(sp, { emit: e });
  }

  /** Högteknologisk fabrik med solceller och grön vägg. */
  function robotfabrik() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 46);
    yard(sp, 'grass');
    sp.shadow(0.05, 0.06, 0.95, 0.92, 28);
    const green = Px.MODE.season === 'winter' ? '#7d8a52' : Px.MODE.season === 'autumn' ? '#a89a3c' : '#5aa048';
    const base = W({ base: '#f0f2f4', corrugated: true, windows: { rows: [4], w: 5, h: 5, gap: 1, margin: 1.2, glass: '#4ab0d0' }, band: { z: 23, h: 1.4, color: '#4ab0d0' } });
    const right = (s, t, len, H, px, py, side) => (s > 2 && s < 8 && t > 3 && t < 22 ? Px.shadeD(Px.hex(green), L[side] * (H2(px, py, 12) < 0.3 ? 0.8 : 1.2), px, py) : base(s, t, len, H, px, py, side));
    sp.box(0.06, 0.08, 0.94, 0.9, 0, 26, { left: base, right: right, top: Px.flatRoof('#8f959c', '#f0f2f4') });
    for (let k = 0; k < 4; k++) {
      const y0 = 0.14 + k * 0.18;
      const P = sp.p(0.14, y0, 30);
      sp.buf.face(P, sp.sub(sp.p(0.86, y0, 30), P), sp.sub(sp.p(0.14, y0 + 0.13, 26.6), P), (u, v, px, py) => (Px.MODE.snow && H2(px, py, 2) < 0.5 ? Px.col('#e9eff6') : u < 0.02 || u > 0.98 || v > 0.9 ? Px.col('#c9ced6') : Px.col(Math.floor(u * 9) % 2 ? '#26467e' : '#3a62a4')));
    }
    return finish(sp);
  }

  /** Cementfabrik med höga silor och transportband. */
  function cementfabrik() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 64);
    yard(sp, 'gravel');
    sp.shadow(0.06, 0.06, 0.9, 0.7, 32);
    for (const x of [0.2, 0.44]) sp.cylinder(x, 0.24, 4, 0, 40, metal('#cfc8b8', 7));
    block(sp, 0.12, 0.14, 0.54, 0.34, 43, 50, { base: '#a8b4bc', corrugated: true, windows: { rows: [2], w: 2, h: 3, gap: 1.4, margin: 1 } }, snowTop('#7f8890'));
    const e = stack(sp, 0.86, 0.16, 2.2, 44, '#cfc8b8', '#c8463a');
    block(sp, 0.56, 0.3, 0.94, 0.66, 0, 18, { base: '#a8b4bc', corrugated: true, door: { at: 1, w: 4, h: 7, color: '#4d555e', side: 'L' } }, Px.flatRoof('#7f8890', '#cfc8b8'));
    // Transportband från grushögen upp till silorna
    const heap = sp.p(0.3, 0.8, 0);
    sp.buf.ellipse(heap[0], heap[1] - 3, 8, 4.6, (dx, dy, px, py) => (Px.MODE.snow && dy < -0.2 ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#b5a68c'), 1.18 - dy * 0.3 - dx * 0.2, px, py)));
    for (const d of [0, 1, 2]) sp.line3([0.34, 0.76, 6 + d], [0.4, 0.34, 44 + d], Px.col(d === 1 ? '#3b3f46' : '#e0902c'));
    sp.line3([0.37, 0.55, 0], [0.37, 0.55, 24], Px.col('#5b6168'));
    return finish(sp, { emit: [e] });
  }

  /**
   * Hustyper per zon och nivå utöver grundspriterna. Numreringen fortsätter där grundspriterna slutar.
   */
  const MORE = {
    res: {
      1: [torp, bungalow, vinkelstuga, timmerstuga],
      2: [funkisvilla, brutetTak, tornvilla, tegelvilla],
      3: [terrasshus, lamellhus, jugendhus, butikshus],
      4: [parhus, glashus, tradgardshus, tegeltorn, runthus, fargtorn]
    },
    com: { 1: [kafe, blomsterhandel, glasskiosk], 2: [matbutik, gavelhus, restaurang], 3: [stenvaruhus, hotell, skarmhus] },
    off: { 1: [tegelkontor, trakontor, glaspaviljong, lamellkontor], 2: [loftkontor, trappkontor, bronskontor, hornkontor], 3: [etagetorn, rundtorn, blocktorn, guldtorn] },
    ind: { 1: [bilverkstad, lager, sagverk, tegelverkstad], 2: [bryggeri, sagtandsfabrik, distribution, metallverkstad], 3: [kemifabrik, stalverk, robotfabrik, cementfabrik] }
  };
  /** Antal grundsprites per zon och nivå (se BuildingSprites och ServiceSprites). */
  const BASE = { res: [0, 4, 4, 4, 2], com: [0, 3, 3, 3], off: [0, 2, 2, 2], ind: [0, 2, 2, 2] };
  const ROWS_BASE = 2;
  const looks = new Map(); // redan valda utseenden

  BM.ZoneSprites = {
    build(add) {
      for (const type in MORE) for (const level in MORE[type]) MORE[type][level].forEach((fn, i) => add(type + '_' + level + '_' + (BASE[type][level] + i), fn()));
      for (let v = 0; v < 2; v++) add('res_2_r' + (ROWS_BASE + v), radhusTak(v));
    },

    /** Antal olika utseenden för en zontyp och nivå. */
    count(type, level) {
      if (type === 'tech') return BM.TechSprites.count(level);
      return BASE[type][level] + MORE[type][level].length;
    },
    ROWS: ROWS_BASE + 2,
    parts: { block, solid, shrub, rail, snowTop },

    /**
     * Väljer utseende efter husets plats på kartan, så att ett hus alltid ser likadant ut.
     * Rutorna delas in i fyra klasser (0–3) där en ruta aldrig har samma klass som någon av sina åtta grannar.
     * Varje ruta väljer det utseende som är minst använt bland grannar av lägre klass. Grannar sida vid sida
     * väger tyngst. Med minst fem utseenden blir de därför aldrig lika, och hus snett mot varandra sällan.
     */
    look(x, y, n, salt) {
      const key = ((x * 256 + y) * 32 + n) * 64 + (salt || 0);
      const known = looks.get(key);
      if (known != null) return known;
      const cls = (a, b) => (a & 1) + 2 * (b & 1);
      const mine = cls(x, y);
      const cost = new Array(n).fill(0);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (x + dx < 0 || y + dy < 0 || cls(x + dx, y + dy) >= mine) continue;
          cost[this.look(x + dx, y + dy, n, salt)] += dx && dy ? 1 : 10;
        }
      let best = 0;
      for (let i = 0; i < n; i++) {
        cost[i] += H2(x * 31 + i * 7, y * 17 + i * 3, 211 + (salt || 0)) * 0.99;
        if (cost[i] < cost[best]) best = i;
      }
      looks.set(key, best);
      return best;
    }
  };
})();
