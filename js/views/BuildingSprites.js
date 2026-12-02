/* Borgmästaren – procedurella byggnadssprites i mjuk, högdetaljerad pixel art (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const Px = BM.Px;
  const L = Px.LIGHT;
  const H2 = BM.hash2;

  const mk = (w, h, top) => new BM.IsoSprite(w, h, top);
  const W = Px.wall;
  const R = Px.roof;

  /* ---------------- Gemensamma detaljer ---------------- */
  function yard(sp, kind, x0, y0, x1, y1) {
    const a = x0 == null ? 0.03 : x0;
    const b = y0 == null ? 0.03 : y0;
    const c = x1 == null ? sp.fw - 0.03 : x1;
    const d = y1 == null ? sp.fh - 0.03 : y1;
    const cols = { grass: '#73b34d', paved: '#bdb7aa', concrete: '#9a9b98', gravel: '#c7bfa9', dirt: '#9b7650' };
    const M = Px.MODE;
    let base = Px.hex(cols[kind] || cols.grass);
    // Gräsmattan följer årstiden: gulnande höstgräs och blekt vintergräs
    if (kind === 'grass' || !cols[kind]) {
      if (M.season === 'autumn') base = Px.hex('#95a94b');
      else if (M.season === 'winter') base = Px.hex('#879660');
    }
    sp.flat(a, b, c, d, 0, (s, t, lx, ly, px, py) => {
      let f = 1;
      if (kind === 'paved') {
        if (Math.floor(s) % 4 === 0 || Math.floor(t) % 4 === 0) f = 0.9;
      } else if (kind === 'grass') {
        const h = H2(px, py, 3);
        if (h < 0.12) f = 0.88;
        else if (h > 0.95) f = 1.12;
      } else {
        const h = H2(px, py, 9);
        if (h < 0.15) f = 0.9;
        else if (h > 0.93) f = 1.1;
      }
      if (s < 1 || t < 1 || s > lx - 1 || t > ly - 1) f *= 0.92;
      if (M.snow) {
        // Snö på tomten – på stenlagda ytor syns skottade fläckar
        const hard = kind === 'paved' || kind === 'concrete';
        if (!hard || H2(Math.floor(px / 2), py, 17) > 0.3) return Px.snowAt(f, px, py);
      } else if (M.season === 'autumn' && (kind === 'grass' || !cols[kind]) && H2(px, py, 19) < 0.035) {
        return Px.col(H2(px, py, 20) < 0.5 ? '#d9822b' : '#c9a032');
      }
      return Px.shadeD(base, f, px, py);
    });
  }

  function fence(sp, hex, gate) {
    const c = Px.hex(hex || '#f4f1e8');
    const sh = (s, t, len, H, px, py, side) => {
      const si = Math.floor(s);
      if (gate && side === 'L' && s > len / 2 - 2 && s < len / 2 + 2) return null;
      if (t >= 1.4 && t < 2.3) return Px.col(c, L[side]);
      if (si % 2 === 0) return Px.col(c, L[side] * (t > 2.4 ? 1.06 : 0.96));
      return null;
    };
    sp.wallL(0.04, sp.fw - 0.04, sp.fh - 0.03, 0, 3, sh);
    sp.wallR(0.04, sp.fh - 0.04, sp.fw - 0.03, 0, 3, sh);
  }

  function bush(sp, x, y, r, hex) {
    const c = sp.p(x, y, 0);
    const M = Px.MODE;
    let base = Px.hex(hex || '#3f8a3a');
    const seed = H2(Math.round(x * 100), Math.round(y * 100), 41);
    if (M.season === 'autumn') base = Px.hex(seed < 0.33 ? '#c8682c' : seed < 0.66 ? '#d9a032' : '#a3923c');
    const bare = M.season === 'winter';
    sp.buf.ellipse(c[0], c[1] - r * 0.7, r, r * 0.8, (dx, dy, px, py) => {
      if (bare) {
        // Kala vinterbuskar: glesa kvistar, snö på ovansidan
        if (H2(px, py, 13) < 0.5 && dx * dx + dy * dy > 0.2) return null;
        if (M.snow && dy < -0.1) return Px.snowAt(1.05 - dy * 0.1, px, py);
        return Px.shadeD(Px.hex('#6d5639'), 1 - dy * 0.2 - dx * 0.1, px, py);
      }
      let f = 1 - dy * 0.22 - dx * 0.18;
      if (dx * dx + dy * dy > 0.6 && H2(px, py, 11) < 0.3) f *= 0.82;
      if (dx < -0.2 && dy < -0.2 && H2(px, py, 12) < 0.4) f *= 1.25;
      return Px.shadeD(base, f, px, py);
    });
  }

  function flowers(sp, n, seed) {
    if (Px.MODE.season !== 'summer' || Px.MODE.snow) return;
    const cols = ['#ffffff', '#ffd84a', '#ff7aa8', '#c58bff'];
    for (let i = 0; i < n; i++) {
      const u = 0.1 + H2(i, seed, 1) * 0.8;
      const v = 0.1 + H2(seed, i, 2) * 0.8;
      if (u > 0.2 && u < 0.85 && v > 0.25 && v < 0.85) continue;
      const p = sp.p(u, v, 0);
      sp.buf.set(p[0], p[1], Px.col(cols[i % cols.length]));
    }
  }

  function chimney(sp, x, y, z0, z1, hex) {
    const sh = W({ base: hex || '#8c4b36', bricks: true });
    sp.box(x, y, x + 0.09, y + 0.09, z0, z1, { left: sh, right: sh, top: Px.solid('#3b2c28') });
  }

  function brickTop(hex) {
    return Px.solid(hex);
  }

  /** Markise (randig) som skjuter ut från vänsterfasaden. */
  function awningL(sp, x0, x1, y1, z, hex) {
    const P = sp.p(x0, y1, z);
    const A = sp.sub(sp.p(x1, y1, z), P);
    const B = sp.sub(sp.p(x0, y1 + 0.16, z - 3), P);
    const len = (x1 - x0) * 16;
    const c = Px.hex(hex);
    sp.buf.face(P, A, B, (u, v, px, py) => {
      const s = Math.floor(u * len);
      if (v > 0.8 && s % 2 === 1) return null;
      const stripe = Math.floor(s / 2) % 2 === 0;
      return Px.col(stripe ? c : [250, 246, 236], 1.02 - v * 0.15);
    });
  }
  function awningR(sp, y0, y1, x1, z, hex) {
    const P = sp.p(x1, y1, z);
    const A = sp.sub(sp.p(x1, y0, z), P);
    const B = sp.sub(sp.p(x1 + 0.16, y1, z - 3), P);
    const len = (y1 - y0) * 16;
    const c = Px.hex(hex);
    sp.buf.face(P, A, B, (u, v, px, py) => {
      const s = Math.floor(u * len);
      if (v > 0.8 && s % 2 === 1) return null;
      const stripe = Math.floor(s / 2) % 2 === 0;
      return Px.col(stripe ? c : [250, 246, 236], 0.78 - v * 0.1);
    });
  }

  /** Skylt (låda med vit text-pixlar). */
  function signBox(sp, x0, x1, y, z0, z1, hex) {
    const c = Px.hex(hex);
    const sh = (s, t, len, H, px, py, side) => {
      const si = Math.floor(s);
      const ti = Math.floor(t);
      if (ti > 0 && ti < H - 1 && si > 0 && si < len - 1 && (si * 5 + ti * 3) % 4 !== 0 && ti === Math.floor(H / 2)) return Px.col('#fffbe8');
      if (ti === 0 || ti === Math.floor(H) - 1) return Px.col(c, L[side] * 0.8);
      return Px.col(c, L[side]);
    };
    sp.box(x0, y, x1, y + 0.06, z0, z1, { left: sh, right: Px.solid(hex, 0.6), top: Px.solid(hex, 1.1) });
  }

  /** Silhuetter för den underjordiska vyn. De skapas först när de ska visas, så att spelet startar snabbare. */
  function lazyGhosts(res, buf, normal, dry) {
    const make = (name, args) => {
      let cv = null;
      Object.defineProperty(res, name, { enumerable: true, get: () => cv || (cv = buf.ghost(...args).toCanvas()) });
    };
    make('ghost', normal);
    make('ghostRed', dry);
  }

  function finish(sp, extra) {
    const res = sp.finish(true);
    const buf = res.buf;
    let minY = buf.h;
    for (let y = 0; y < buf.h && minY === buf.h; y++)
      for (let x = 0; x < buf.w; x++)
        if (buf.data[y * buf.w + x] >>> 24 >= 254) {
          minY = y;
          break;
        }
    res.topY = minY - res.ay;
    if (!Px.MODE.noGhost) {
      lazyGhosts(res, buf, [[150, 215, 255], 60, 160], [[255, 105, 105], 110, 220]);
    }
    delete res.buf;
    return Object.assign(res, extra || {});
  }

  /* ======================= BOSTÄDER ======================= */
  const RES1 = [
    ['#a63a2c', '#3c3e48'],
    ['#d9b45c', '#8e3528'],
    ['#7e97ad', '#3c3e48'],
    ['#e7e0cd', '#a33c2a']
  ];
  function resL1(v) {
    const pal = RES1[v % RES1.length];
    const sp = mk(1, 1, 30);
    yard(sp, 'grass');
    bush(sp, 0.15, 0.14, 3, '#3d8a3a');
    flowers(sp, 10, v + 1);
    sp.shadow(0.22, 0.3, 0.78, 0.76, 16);
    const wl = W({ base: pal[0], trim: '#f3efe4', planks: true, windows: { rows: [2.5], cols: [5.5], w: 3, h: 4 }, door: { at: 1.5, w: 3, h: 6, color: '#4e3424', side: 'L' } });
    const wr = W({ base: pal[0], trim: '#f3efe4', planks: true, windows: { rows: [2.5], w: 3, h: 4, gap: 3, margin: 1.5 } });
    sp.box(0.22, 0.3, 0.78, 0.76, 0, 9, { left: wl, right: wr });
    chimney(sp, 0.56, 0.4, 12, 18, '#8a4636');
    sp.gableX(0.22, 0.3, 0.78, 0.76, 9, 7, 0.06, R(pal[1]), W({ base: pal[0], planks: true, windows: { rows: [1], cols: [2.5], w: 2, h: 3 } }));
    fence(sp, '#f4f1e8', true);
    return finish(sp);
  }

  const RES2 = [
    ['#ece6d6', '#3d4f6b'],
    ['#e2c36d', '#3c3e48'],
    ['#9fc0d8', '#9a3b2b'],
    ['#b9d1a8', '#5a4038']
  ];
  function resL2(v) {
    const pal = RES2[v % RES2.length];
    const sp = mk(1, 1, 40);
    yard(sp, 'grass');
    bush(sp, 0.12, 0.13, 3, '#3a8436');
    bush(sp, 0.88, 0.16, 2.5, '#4c9a40');
    flowers(sp, 14, v + 7);
    sp.shadow(0.16, 0.22, 0.84, 0.8, 24);
    const wl = W({ base: pal[0], trim: '#fbfaf4', planks: true, windows: { rows: [2.5, 9.5], cols: [1.5, 6.5], w: 3, h: 4 } });
    const wr = W({ base: pal[0], trim: '#fbfaf4', planks: true, windows: { rows: [9.5], cols: [1.5, 6], w: 3, h: 4 }, door: { at: 1.5, w: 3, h: 6, color: '#7a2f26', side: 'R' } });
    const wr2 = (s, t, len, H, px, py, side) => (t < 7 && s >= 5.5 && s < 8.5 && t >= 2.5 && t < 6.5 ? W({ base: pal[0], windows: { rows: [2.5], cols: [5.5], w: 3, h: 4 } })(s, t, len, H, px, py, side) : wr(s, t, len, H, px, py, side));
    sp.box(0.16, 0.22, 0.84, 0.8, 0, 15, { left: wl, right: wr2 });
    // Farstukvist-tak över dörren
    sp.box(0.84, 0.6, 0.98, 0.76, 6.5, 7.5, { left: Px.solid('#f4f1e8', 0.95), right: Px.solid('#f4f1e8', 0.7), top: Px.solid(pal[1], 1.05) });
    chimney(sp, 0.42, 0.3, 18, 26, '#7d4334');
    sp.gableY(0.16, 0.22, 0.84, 0.8, 15, 8, 0.06, R(pal[1]), W({ base: pal[0], planks: true, windows: { rows: [1.5], cols: [4.5], w: 2, h: 3 } }));
    fence(sp, '#ffffff', false);
    return finish(sp);
  }

  const RES3 = [
    ['#a24e34', '#4a4b55', 'gable'],
    ['#7c4b33', '#3c3e48', 'gable'],
    ['#d7bd86', '#6d6a66', 'flat'],
    ['#d9a35f', '#5d5a58', 'flat']
  ];
  function resL3(v) {
    const pal = RES3[v % RES3.length];
    const sp = mk(1, 1, 50);
    yard(sp, 'paved');
    bush(sp, 0.9, 0.1, 2.5, '#3f8a3a');
    sp.shadow(0.08, 0.1, 0.92, 0.9, 40);
    const wl = W({ base: pal[0], bricks: true, windows: { rows: [3, 9.5, 16, 22.5], w: 3, h: 4, gap: 2, margin: 1.5, glass: '#36597e' }, door: { at: 'mid', w: 3, h: 6, color: '#3a2a20', side: 'L' } });
    const wr = W({ base: pal[0], bricks: true, windows: { rows: [3, 9.5, 16, 22.5], w: 3, h: 4, gap: 2, margin: 1.5, glass: '#36597e' } });
    sp.box(0.08, 0.1, 0.92, 0.9, 0, 28, { left: wl, right: wr, top: Px.flatRoof(pal[1], '#8f8a84') });
    // Balkonger
    for (const z of [9, 15.5, 22]) {
      sp.box(0.3, 0.9, 0.7, 0.98, z, z + 0.8, { left: Px.solid('#e8e4da', 0.95), right: Px.solid('#e8e4da', 0.7), top: Px.solid('#f4f1e8') });
      sp.wallL(0.3, 0.7, 0.98, z + 0.8, z + 2.6, (s, t, len, H, px, py, side) => (Math.floor(s) % 2 === 0 || t > 1.4 ? Px.col('#e8e4da', L[side]) : null));
    }
    if (pal[2] === 'gable') {
      sp.gableX(0.08, 0.1, 0.92, 0.9, 28, 7, 0.04, R(pal[1]), W({ base: pal[0], bricks: true }));
      chimney(sp, 0.25, 0.3, 30, 38, '#7d4334');
    } else {
      sp.box(0.55, 0.25, 0.8, 0.45, 28, 33, { left: W({ base: '#9b968e' }), right: W({ base: '#9b968e' }), top: Px.solid('#6d6a66') });
    }
    return finish(sp);
  }

  /* ======================= HANDEL ======================= */
  const COM1 = [
    ['#f2e6c8', '#e2574c', '#d23a32'],
    ['#c8e6dc', '#3f8fd8', '#2f6fb5'],
    ['#f5d0dc', '#e8b23a', '#9a5ad2']
  ];
  function comL1(v) {
    const pal = COM1[v % COM1.length];
    const sp = mk(1, 1, 30);
    yard(sp, 'paved');
    sp.shadow(0.2, 0.25, 0.8, 0.8, 14);
    const wl = W({ base: pal[0], trim: '#ffffff', shop: { z: 1, h: 5, glass: '#86c2dd', frame: '#4a3c36' } });
    const wr = W({ base: pal[0], trim: '#ffffff', windows: { rows: [2], cols: [5.5], w: 3, h: 4 }, door: { at: 1.5, w: 3, h: 6, color: '#6b4a32', side: 'R' } });
    sp.box(0.2, 0.25, 0.8, 0.8, 0, 9, { left: wl, right: wr, top: Px.flatRoof('#8b847c', '#d8d0c4') });
    awningL(sp, 0.2, 0.8, 0.8, 7.5, pal[1]);
    signBox(sp, 0.3, 0.72, 0.5, 9, 13.5, pal[2]);
    // Glasskiosk/stånd framför
    sp.box(0.82, 0.18, 0.97, 0.36, 0, 4, { left: Px.solid(pal[1], 0.95), right: Px.solid(pal[1], 0.7), top: Px.solid('#fff7e6') });
    return finish(sp);
  }

  const COM2 = [
    ['#a65a3c', '#2f8f6a', true],
    ['#e0c070', '#c2413a', false],
    ['#e9e4d8', '#3b6fc4', false]
  ];
  function comL2(v) {
    const pal = COM2[v % COM2.length];
    const sp = mk(1, 1, 40);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.15, 0.88, 0.85, 22);
    const common = { base: pal[0], bricks: pal[2], shop: { z: 1, h: 6, glass: '#7fbcd8', frame: '#3b302c' }, band: { z: 7.5, h: 2.5, color: pal[1], text: true }, windows: { rows: [11.5], w: 3, h: 4, gap: 2, margin: 1.5 } };
    sp.box(0.12, 0.15, 0.88, 0.85, 0, 18, { left: W(common), right: W(common), top: Px.flatRoof('#77706a', '#c9c1b5') });
    awningL(sp, 0.18, 0.82, 0.85, 7, pal[1]);
    sp.box(0.3, 0.3, 0.5, 0.45, 18, 21, { left: W({ base: '#c8cbd0' }), right: W({ base: '#c8cbd0' }), top: Px.solid('#e4e6ea') });
    return finish(sp);
  }

  const COM3 = [
    ['#5d9fc0', '#d23a32'],
    ['#6aaea0', '#2f6fb5'],
    ['#8b9cc4', '#e39b2a']
  ];
  function comL3(v) {
    const pal = COM3[v % COM3.length];
    const sp = mk(1, 1, 56);
    yard(sp, 'paved');
    sp.shadow(0.06, 0.08, 0.94, 0.92, 40);
    const g = W({ base: pal[0], glassGrid: '#dfe3e8', door: { at: 'mid', w: 4, h: 5, color: '#2c3440', side: 'L' } });
    sp.box(0.06, 0.08, 0.94, 0.92, 0, 4, { left: W({ base: '#e3e0d8', door: { at: 'mid', w: 4, h: 4, color: '#2c3440', side: 'L' } }), right: W({ base: '#e3e0d8' }) });
    sp.box(0.06, 0.08, 0.94, 0.92, 4, 30, { left: g, right: g, top: Px.flatRoof('#5d6168', '#b9bcc2') });
    signBox(sp, 0.2, 0.8, 0.6, 30, 37, pal[1]);
    return finish(sp);
  }

  /* ======================= INDUSTRI ======================= */
  const IND = [
    ['#8ea0b0', '#6e7a86', '#9c5638'],
    ['#b0a48a', '#7c6f5c', '#8a5a40']
  ];
  function crate(sp, x, y) {
    sp.box(x, y, x + 0.1, y + 0.1, 0, 3, { left: Px.solid('#a87a48', 0.95), right: Px.solid('#a87a48', 0.7), top: Px.solid('#c89a62') });
  }
  function indL1(v) {
    const pal = IND[v % IND.length];
    const sp = mk(1, 1, 28);
    yard(sp, 'concrete');
    sp.shadow(0.12, 0.2, 0.88, 0.85, 14);
    const wl = W({ base: pal[0], corrugated: true, door: { at: 2, w: 7, h: 8, color: '#555d66', side: 'L' } });
    const wr = W({ base: pal[0], corrugated: true, windows: { rows: [5], w: 3, h: 2, gap: 2, margin: 1.5, glass: '#4b6d8e' } });
    sp.box(0.12, 0.2, 0.88, 0.85, 0, 10, { left: wl, right: wr });
    sp.gableX(0.12, 0.2, 0.88, 0.85, 10, 4, 0.04, R(pal[1], { flatMetal: true }), W({ base: pal[0], corrugated: true }));
    crate(sp, 0.86, 0.06);
    crate(sp, 0.86, 0.9);
    return finish(sp);
  }
  function indL2(v) {
    const pal = IND[v % IND.length];
    const sp = mk(1, 1, 44);
    yard(sp, 'concrete');
    sp.shadow(0.06, 0.08, 0.94, 0.92, 22);
    sp.cylinder(0.78, 0.22, 2.5, 0, 36, (t, h, px, py, top) => {
      if (top) return Px.col('#2a2220');
      const band = h > 0.86 && h < 0.92;
      const base = band ? Px.hex('#f2eee6') : Px.hex('#9c5638');
      return Px.shadeD(base, 1.05 - (t + 1) * 0.2 - (Math.floor(py) % 2 ? 0 : 0.04), px, py);
    });
    const wl = W({ base: pal[2], bricks: true, windows: { rows: [5], w: 4, h: 5, gap: 2, margin: 1.5, glass: '#4f7192' }, door: { at: 1, w: 4, h: 6, color: '#4a4f57', side: 'L' } });
    const wr = W({ base: pal[2], bricks: true, windows: { rows: [5], w: 4, h: 5, gap: 2, margin: 1.5, glass: '#4f7192' } });
    sp.box(0.06, 0.4, 0.94, 0.92, 0, 14, { left: wl, right: wr });
    sp.gableX(0.06, 0.4, 0.94, 0.66, 14, 5, 0.02, R('#5d636b', { flatMetal: true }), W({ base: pal[2], bricks: true }));
    sp.gableX(0.06, 0.66, 0.94, 0.92, 14, 5, 0.02, R('#5d636b', { flatMetal: true }), W({ base: pal[2], bricks: true }));
    const top = 36 + 3;
    const c = sp.p(0.78, 0.22, top);
    return finish(sp, { emit: [[c[0], c[1], 'smoke']] });
  }
  function indL3(v) {
    const pal = IND[v % IND.length];
    const sp = mk(1, 1, 56);
    yard(sp, 'concrete');
    sp.shadow(0.05, 0.05, 0.95, 0.95, 28);
    const silo = (t, h, px, py, top) => {
      if (top) return Px.shadeD(Px.hex('#d9dcdf'), 1.05 - dyShade(t), px, py);
      let f = 1.08 - (t + 1) * 0.22;
      if (Math.floor(h * 24) % 6 === 0) f *= 0.85;
      return Px.shadeD(Px.hex('#cfd3d6'), f, px, py);
    };
    function dyShade(t) {
      return t * 0.1;
    }
    sp.cylinder(0.25, 0.2, 2, 0, 46, (t, h, px, py, top) => {
      if (top) return Px.col('#2a2220');
      const red = Math.floor(h * 10) % 2 === 0 && h > 0.6;
      return Px.shadeD(Px.hex(red ? '#c8463a' : '#efebe4'), 1.05 - (t + 1) * 0.2, px, py);
    });
    const wl = W({ base: pal[0], corrugated: true, door: { at: 3, w: 6, h: 9, color: '#4d555e', side: 'L' }, windows: { rows: [12], w: 3, h: 3, gap: 2, margin: 1.5 } });
    const wr = W({ base: pal[0], corrugated: true, windows: { rows: [12], w: 3, h: 3, gap: 2, margin: 1.5 } });
    sp.box(0.05, 0.35, 0.6, 0.95, 0, 20, { left: wl, right: wr, top: Px.flatRoof('#6f7880', '#aab3bb') });
    sp.cylinder(0.8, 0.28, 4.2, 0, 26, silo);
    sp.cylinder(0.8, 0.7, 4.2, 0, 26, silo);
    sp.line3([0.6, 0.5, 16], [0.75, 0.5, 22], Px.col('#5b6168'));
    sp.line3([0.6, 0.52, 15], [0.75, 0.52, 21], Px.col('#8a9096'));
    const c = sp.p(0.25, 0.2, 48);
    return finish(sp, { emit: [[c[0], c[1], 'smoke']] });
  }

  /* ======================= EL ======================= */
  function wind() {
    const sp = mk(1, 1, 60);
    sp.flat(0.3, 0.3, 0.7, 0.7, 0, Px.solid('#6d9a4c'));
    sp.flat(0.36, 0.36, 0.64, 0.64, 1, Px.solid('#b8b4aa'));
    sp.box(0.36, 0.36, 0.64, 0.64, 0, 1, { left: Px.solid('#a19d94', 0.95), right: Px.solid('#a19d94', 0.7) });
    const c = sp.p(0.5, 0.5, 0);
    for (let z = 1; z < 47; z++) {
      const hw = 1.8 - z / 40;
      for (let dx = -Math.ceil(hw); dx <= Math.ceil(hw); dx++) {
        if (Math.abs(dx) > hw + 0.3) continue;
        const f = dx < 0 ? 1.05 : dx === 0 ? 0.95 : 0.78;
        sp.buf.set(c[0] + dx, c[1] - z, Px.shadeD(Px.hex('#eef0f2'), f, c[0] + dx, z));
      }
    }
    sp.box(0.42, 0.44, 0.64, 0.56, 45, 49, { left: Px.solid('#f4f5f6', 0.95), right: Px.solid('#f4f5f6', 0.72), top: Px.solid('#ffffff') });
    const hub = sp.p(0.41, 0.5, 47);
    return finish(sp, { rotor: [hub[0], hub[1]] });
  }

  /** mask: bit 1 = granne längs +y (inget staket där), bit 2 = granne längs +x. */
  function solar(mask) {
    const m = mask || 0;
    const sp = mk(2, 2, 14);
    yard(sp, 'gravel');
    const panel = Px.hex('#26467e');
    for (let r = 0; r < 4; r++) {
      const y0 = 0.14 + r * 0.44;
      // ben
      for (let x = 0.2; x < 1.9; x += 0.4) sp.line3([x, y0 + 0.28, 0], [x, y0 + 0.28, 2], Px.col('#6b6f75'));
      const P = sp.p(0.12, y0, 5.5);
      const A = sp.sub(sp.p(1.88, y0, 5.5), P);
      const B = sp.sub(sp.p(0.12, y0 + 0.3, 1.5), P);
      const lenA = 1.76 * 16;
      sp.buf.face(P, A, B, (u, v, px, py) => {
        const s = u * lenA;
        if (u < 0.01 || u > 0.99 || v < 0.06 || v > 0.94) return Px.col('#c9ced6');
        if (Math.floor(s) % 4 === 0) return Px.col('#7fa3d6', 0.9);
        if (Math.floor(v * 6) === 3 && Math.floor(s * 3) % 2 === 0) return Px.col('#5c80b8');
        const glint = (px + py * 2) % 11 === 0 ? 1.45 : 1;
        return Px.shadeD(panel, (1.05 - v * 0.2) * glint, px, py);
      });
    }
    // Växelriktaren står bara i den fristående parkens hörn
    if (!m) sp.box(1.72, 1.72, 1.9, 1.9, 0, 5, { left: W({ base: '#d7d9dc' }), right: W({ base: '#d7d9dc' }), top: Px.solid('#eef0f2') });
    const mesh = (s, t, len, H, px, py, side) => (Math.floor(s) % 3 === 0 || t > H - 1 || (Math.floor(s) + Math.floor(t)) % 3 === 0 ? Px.col('#9aa0a8', L[side]) : null);
    if (!(m & 1)) sp.wallL(0.02, 1.98, 1.98, 0, 4, mesh);
    if (!(m & 2)) sp.wallR(0.02, 1.98, 1.98, 0, 4, mesh);
    return finish(sp);
  }

  /** Kolkraftverk. u = påbyggnaderna i samma ordning som BM.UPGRADES.coal: [andra pannan, ny turbinhall]. */
  function coal(u) {
    const [boiler2, turbine] = u || [];
    const sp = mk(3, 3, 80);
    yard(sp, 'concrete');
    // Kyltorn (bakre högra hörnet)
    const H = 34;
    for (let z = 0; z < H; z += 1) {
      const t = z / H;
      const r = 10 - Math.sin(t * Math.PI * 0.85) * 3.2;
      sp.cylinder(2.25, 0.72, r, z, z + 1.2, (dx, h, px, py, top) => {
        if (top) return z >= H - 1 ? Px.col('#4b4d50') : null;
        let f = 1.1 - (dx + 1) * 0.25;
        if (z % 6 === 0) f *= 0.93;
        return Px.shadeD(Px.hex('#d8d6d0'), f, px, py);
      });
    }
    const cyl = (hex) => (t, h, px, py, top) => {
      if (top) return Px.col('#2a2624');
      const band = h > 0.84 && h < 0.9 ? '#d0453a' : h > 0.9 ? '#f2efe8' : hex;
      return Px.shadeD(Px.hex(band), 1.08 - (t + 1) * 0.22, px, py);
    };
    sp.cylinder(0.55, 0.5, 3, 0, 66, cyl('#b8b2a8'));
    sp.cylinder(1.3, 0.42, 3, 0, 58, cyl('#b8b2a8'));
    // Andra pannan: en skorsten till och ett pannhus bakom huvudhallen
    if (boiler2) {
      sp.cylinder(0.92, 0.22, 3, 0, 62, cyl('#a9a399'));
      const b2 = W({ base: '#9aa4ad', corrugated: true, windows: { rows: [12], w: 2, h: 3, gap: 3, margin: 2 } });
      sp.box(0.2, 0.62, 1.15, 0.98, 0, 18, { left: b2, right: b2, top: Px.flatRoof('#6b737b', '#b9c0c6') });
    }
    // Huvudhall
    const hall = W({ base: '#8f4a33', bricks: true, windows: { rows: [6], w: 3, h: 8, gap: 3, margin: 2, glass: '#4b6d8e' }, door: { at: 4, w: 5, h: 7, color: '#3b3f46', side: 'L' } });
    sp.box(0.15, 1.0, 1.95, 2.45, 0, 20, { left: hall, right: hall });
    sp.gableX(0.15, 1.0, 1.95, 2.45, 20, 7, 0.04, R('#4a4c55'), W({ base: '#8f4a33', bricks: true }));
    // Pannhus
    const boiler = W({ base: '#9aa4ad', corrugated: true, windows: { rows: [18], w: 2, h: 3, gap: 3, margin: 2 } });
    sp.box(1.95, 1.4, 2.85, 2.85, 0, 28, { left: boiler, right: boiler, top: Px.flatRoof('#6b737b', '#b9c0c6') });
    // Transportband
    sp.line3([1.95, 2.0, 24], [2.2, 2.75, 4], Px.col('#4b4f55'));
    sp.line3([1.97, 2.02, 25], [2.22, 2.77, 5], Px.col('#7a8088'));
    // Ny turbinhall framför huvudhallen. Kolhögen flyttar då åt sidan.
    if (turbine) {
      const th = W({ base: '#5d7f9e', corrugated: true, windows: { rows: [6], w: 2.4, h: 3, gap: 2.4, margin: 2, glass: '#bfe0f2' }, band: { z: 10, h: 1.2, color: '#f2c230' } });
      sp.box(0.12, 2.5, 1.0, 2.92, 0, 12, { left: th, right: th, top: Px.flatRoof('#4a5560', '#9aa6b0') });
    }
    // Kolhög
    const cp = sp.p(turbine ? 1.42 : 0.75, 2.75, 0);
    sp.buf.ellipse(cp[0], cp[1] - 3, turbine ? 8 : 11, turbine ? 4 : 5, (dx, dy, px, py) => Px.shadeD(Px.hex('#2b2b30'), 1.25 - dy * 0.3 - dx * 0.2 + (H2(px, py, 4) < 0.2 ? 0.3 : 0), px, py));
    const c1 = sp.p(0.55, 0.5, 68);
    const c2 = sp.p(1.3, 0.42, 60);
    const c3 = sp.p(2.25, 0.72, H + 2);
    const emit = [
      [c1[0], c1[1], 'smoke'],
      [c2[0], c2[1], 'smoke'],
      [c3[0], c3[1], 'steam']
    ];
    if (boiler2) {
      const c4 = sp.p(0.92, 0.22, 64);
      emit.push([c4[0], c4[1], 'smoke']);
    }
    return finish(sp, { emit: emit });
  }

  /* ======================= VATTEN ======================= */
  /** Vattenpump. u = påbyggnaderna i samma ordning som BM.UPGRADES.pump: [starkare motor, extra pumpaggregat]. */
  function pump(u) {
    const [motor, extra] = u || [];
    const sp = mk(1, 1, 28);
    yard(sp, 'concrete', 0.08, 0.08, 0.92, 0.92);
    sp.shadow(0.35, 0.15, 0.85, 0.6, 12);
    sp.cylinder(0.24, 0.32, 2.6, 0, 6, (t, h, px, py, top) => (top ? Px.col('#7fc6ff') : Px.shadeD(Px.hex('#2f8ad8'), 1.1 - (t + 1) * 0.22, px, py)));
    const wl = W({ base: '#d8d4c8', bricks: false, planks: true, door: { at: 2, w: 3, h: 6, color: '#2f6fb5', side: 'L' } });
    const wr = W({ base: '#d8d4c8', planks: true, windows: { rows: [3], cols: [3], w: 2, h: 3 } });
    sp.box(0.38, 0.15, 0.85, 0.6, 0, 9, { left: wl, right: wr });
    sp.gableY(0.38, 0.15, 0.85, 0.6, 9, 4, 0.04, R('#2f6fb5'), W({ base: '#d8d4c8', planks: true }));
    // Blått rör ut mot vattnet
    sp.box(0.06, 0.66, 0.6, 0.78, 0, 2.6, { left: Px.solid('#2f8ad8', 0.95), right: Px.solid('#2f8ad8', 0.7), top: Px.solid('#5fb2f0') });
    const w = sp.p(0.3, 0.72, 4.5);
    sp.buf.ellipse(w[0], w[1], 2.5, 1.6, (dx, dy) => (dx * dx + dy * dy > 0.4 ? Px.col('#d8453a') : null));
    // Starkare pumpmotor: grått motorhus med gul varningsrand vid pumphuset
    if (motor) {
      sp.box(0.1, 0.42, 0.34, 0.6, 0, 4, { left: Px.solid('#7d848c', 0.95), right: Px.solid('#7d848c', 0.72), top: Px.solid('#a3aab2') });
      sp.box(0.1, 0.42, 0.34, 0.6, 4, 4.8, { left: Px.solid('#f2c230', 0.95), right: Px.solid('#f2c230', 0.72), top: Px.solid('#ffd84a') });
    }
    // Extra pumpaggregat: en blå tank till framför pumphuset
    if (extra) {
      sp.cylinder(0.7, 0.84, 2.4, 0, 5.5, (t, h, px, py, top) => (top ? Px.col('#7fc6ff') : Px.shadeD(Px.hex('#2f8ad8'), 1.1 - (t + 1) * 0.22, px, py)));
      sp.box(0.58, 0.8, 0.66, 0.88, 0, 2, { left: Px.solid('#2f8ad8', 0.95), right: Px.solid('#2f8ad8', 0.7), top: Px.solid('#5fb2f0') });
    }
    return finish(sp);
  }

  /**
   * Stor vattenpump: pumpstation i tegel med intagsrör mot vattnet och utjämningstankar.
   * u = påbyggnaderna i samma ordning som BM.UPGRADES.pump_l: [fler pumpaggregat, nytt vattenintag].
   */
  function pumpL(u) {
    const [pumps, intake] = u || [];
    const sp = mk(2, 2, 46);
    yard(sp, 'concrete', 0.08, 0.08, 1.92, 1.92);
    sp.shadow(0.3, 0.2, 1.4, 1.15, 22);
    // Två grova intagsrör ut mot vattnet
    for (const y of intake ? [1.2, 1.46, 1.72] : [1.3, 1.6]) {
      sp.box(0.06, y, 1.0, y + 0.16, 0, 3.4, { left: Px.solid('#2f8ad8', 0.95), right: Px.solid('#2f8ad8', 0.7), top: Px.solid('#5fb2f0') });
      const v = sp.p(0.5, y + 0.08, 5.2);
      sp.buf.ellipse(v[0], v[1], 3, 1.8, (dx, dy) => (dx * dx + dy * dy > 0.4 ? Px.col('#d8453a') : null));
    }
    // Pumphuset
    const wl = W({ base: '#a5523c', bricks: true, door: { at: 'mid', w: 4, h: 7, color: '#2f6fb5', side: 'L' }, band: { z: 12, h: 1.4, color: '#e8e2d4' } });
    const wr = W({ base: '#a5523c', bricks: true, windows: { rows: [4.5], w: 3, h: 4.4, gap: 2.4, margin: 2.4, glass: '#7fb8d8' }, band: { z: 12, h: 1.4, color: '#e8e2d4' } });
    sp.box(0.3, 0.2, 1.4, 1.15, 0, 15, { left: wl, right: wr });
    sp.gableY(0.3, 0.2, 1.4, 1.15, 15, 7, 0.05, R('#2f6fb5'), W({ base: '#a5523c', bricks: true }));
    // Två utjämningstankar
    const tank = (t, h, px, py, top) => {
      if (top) return Px.col('#bfe2ff');
      let f = 1.1 - (t + 1) * 0.22;
      if (h > 0.45 && h < 0.53) f *= 0.8;
      return Px.shadeD(Px.hex('#3d96e0'), f, px, py);
    };
    sp.cylinder(1.62, 0.5, 5, 0, 18, tank);
    sp.cylinder(1.62, 1.12, 5, 0, 14, tank);
    // Fler pumpaggregat: ett pumphus till med blått tak i stället för det låga elskåpet
    if (pumps) {
      const ph = W({ base: '#a5523c', bricks: true, door: { at: 1, w: 3, h: 5, color: '#2f6fb5', side: 'L' } });
      sp.box(1.3, 1.42, 1.88, 1.9, 0, 9, { left: ph, right: ph });
      sp.gableY(1.3, 1.42, 1.88, 1.9, 9, 4, 0.04, R('#2f6fb5'), W({ base: '#a5523c', bricks: true }));
    } else sp.box(1.36, 1.45, 1.86, 1.85, 0, 5, { left: Px.solid('#7d848c', 0.95), right: Px.solid('#7d848c', 0.72), top: Px.solid('#a3aab2') });
    return finish(sp);
  }

  /** Vattentorn. u = påbyggnaderna i samma ordning som BM.UPGRADES.tower: [större tank, tryckstegringsstation]. */
  function tower(u) {
    const [bigTank, booster] = u || [];
    const sp = mk(1, 1, 64);
    yard(sp, 'grass', 0.15, 0.15, 0.85, 0.85);
    sp.flat(0.3, 0.3, 0.7, 0.7, 0.5, Px.solid('#a9a59c'));
    const leg = Px.col('#575b62');
    const legHi = Px.col('#80858c');
    const legs = [
      [0.28, 0.28, 0.4, 0.4],
      [0.72, 0.28, 0.6, 0.4],
      [0.28, 0.72, 0.4, 0.6],
      [0.72, 0.72, 0.6, 0.6]
    ];
    // Bakre ben och stag först
    sp.line3([0.28, 0.28, 0], [0.4, 0.4, 35], leg);
    sp.line3([0.72, 0.28, 0], [0.6, 0.4, 35], leg);
    sp.line3([0.28, 0.72, 0], [0.4, 0.6, 35], leg);
    sp.line3([0.28, 0.28, 12], [0.72, 0.28, 24], legHi);
    sp.line3([0.72, 0.28, 12], [0.28, 0.28, 24], legHi);
    sp.cylinder(0.5, 0.5, 1.4, 0, 35, (t, h, px, py, top) => Px.shadeD(Px.hex('#8d9299'), 1.05 - (t + 1) * 0.2, px, py));
    sp.line3([0.28, 0.72, 12], [0.72, 0.72, 24], legHi);
    sp.line3([0.72, 0.72, 12], [0.28, 0.72, 24], legHi);
    sp.line3([0.72, 0.28, 18], [0.72, 0.72, 28], legHi);
    sp.line3([0.72, 0.72, 0], [0.6, 0.6, 35], leg);
    void legs;
    // Tank: den större tanken är bredare och högre
    const tr = bigTank ? 10.5 : 8.5;
    const tz = bigTank ? 50 : 47;
    sp.cylinder(0.5, 0.5, tr, 34, tz, (t, h, px, py, top) => {
      if (top) return Px.col('#bfc3c8');
      let f = 1.12 - (t + 1) * 0.24;
      if (h < 0.1 || (h > 0.48 && h < 0.56)) f *= 0.82;
      return Px.shadeD(Px.hex(bigTank ? '#c6d3dc' : '#cdd1d6'), f, px, py);
    });
    // Koniskt tak
    sp.cone(0.5, 0.5, tr + 1, tz, 9, (dx, dy, k, px, py) => Px.shadeD(Px.hex('#7a5844'), 1.12 - dx * 0.25 - k * 0.1 + (Math.floor(dx * 6) % 2 ? 0 : 0.05), px, py));
    // Tryckstegringsstation: litet pumphus med blå dörr vid foten
    if (booster) {
      const wl = W({ base: '#d8d4c8', planks: true, door: { at: 1, w: 2.4, h: 5, color: '#2f6fb5', side: 'L' } });
      sp.box(0.04, 0.38, 0.22, 0.64, 0, 6, { left: wl, right: W({ base: '#d8d4c8', planks: true }), top: Px.solid('#2f6fb5') });
    }
    const f = sp.p(0.5, 0.5, tz + 10);
    sp.buf.set(f[0], f[1], Px.col('#3a2a20'));
    sp.buf.set(f[0], f[1] - 1, Px.col('#3a2a20'));
    return finish(sp);
  }

  /* ======================= TOMTER & BYGGEN ======================= */
  const LOT_COL = { res: '#5ec24f', com: '#4a8fe0', off: '#b07ae0', ind: '#e8c440', tech: '#2fd0c4' };
  function lot(kind) {
    const sp = mk(1, 1, 12);
    const c = Px.hex(LOT_COL[kind]);
    sp.flat(0.02, 0.02, 0.98, 0.98, 0, (s, t, lx, ly, px, py) => {
      const edge = s < 1.5 || t < 1.5 || s > lx - 1.5 || t > ly - 1.5;
      const grid = Math.floor(s) % 8 === 0 || Math.floor(t) % 8 === 0;
      if (edge) return Px.pack(c[0], c[1], c[2], 220);
      if (grid) return Px.pack(c[0], c[1], c[2], 110);
      return Px.pack(c[0], c[1], c[2], 70);
    });
    sp.line3([0.28, 0.72, 0], [0.28, 0.72, 7], Px.col('#5a3a24'));
    sp.wallL(0.16, 0.42, 0.72, 5, 9, (s, t, len, H, px, py, side) => {
      if (s < 1 || s > len - 1 || t < 1 || t > H - 1) return Px.col('#fbf7ea');
      return Px.col(c, 1);
    });
    const res = sp.finish(false);
    res.topY = -14;
    if (!Px.MODE.noGhost) {
      res.ghost = sp.buf.ghost([150, 215, 255], 40, 120).toCanvas();
      res.ghostRed = res.ghost;
    }
    delete res.buf;
    return res;
  }

  function construction(w, h) {
    const Hh = 10 + 6 * Math.max(w, h);
    const sp = mk(w, h, Hh + 22);
    yard(sp, 'dirt');
    const x0 = 0.15;
    const y0 = 0.15;
    const x1 = w - 0.15;
    const y1 = h - 0.15;
    const half = W({ base: '#a7a29a', bricks: true });
    sp.box(x0, y0, x1, y1, 0, Hh * 0.45, { left: half, right: half, top: Px.solid('#6d5a46') });
    const wood = Px.col('#b9874c');
    const woodD = Px.col('#7c5530');
    const step = 0.33;
    for (let x = x0; x <= x1 + 0.01; x += step) {
      sp.line3([x, y1 + 0.05, 0], [x, y1 + 0.05, Hh], woodD);
    }
    for (let y = y0; y <= y1 + 0.01; y += step) {
      sp.line3([x1 + 0.05, y, 0], [x1 + 0.05, y, Hh], woodD);
    }
    for (const z of [Hh * 0.5, Hh]) {
      sp.line3([x0, y1 + 0.05, z], [x1 + 0.05, y1 + 0.05, z], wood);
      sp.line3([x1 + 0.05, y0, z], [x1 + 0.05, y1 + 0.05, z], wood);
      sp.line3([x0, y0, z], [x1, y0, z], woodD);
      sp.line3([x0, y0, z], [x0, y1, z], woodD);
    }
    if (w >= 2 || h >= 2) {
      // Liten byggkran
      sp.line3([x0 + 0.2, y0 + 0.2, 0], [x0 + 0.2, y0 + 0.2, Hh + 18], Px.col('#e0b02a'));
      sp.line3([x0 + 0.22, y0 + 0.2, 0], [x0 + 0.22, y0 + 0.2, Hh + 18], Px.col('#a77c12'));
      sp.line3([x0 - 0.2, y0 + 0.2, Hh + 18], [x1, y0 + 0.2, Hh + 18], Px.col('#e0b02a'));
      sp.line3([x1 - 0.3, y0 + 0.2, Hh + 18], [x1 - 0.3, y0 + 0.2, Hh + 6], Px.col('#2a2a2a'));
    }
    return finish(sp);
  }

  /* ======================= FORDON ======================= */
  const CAR_COLORS = ['#d94a3a', '#3a78d9', '#f2f2ee', '#e8c33a', '#3aa860', '#5a5f6b'];
  function car(dir, colIdx) {
    const sp = new BM.IsoSprite(1, 1, 10, 0, 0);
    const col = CAR_COLORS[colIdx % CAR_COLORS.length];
    const alongX = dir === 0 || dir === 2;
    const hl = 0.17;
    const hw = 0.09;
    const bx0 = alongX ? 0.5 - hl : 0.5 - hw;
    const bx1 = alongX ? 0.5 + hl : 0.5 + hw;
    const by0 = alongX ? 0.5 - hw : 0.5 - hl;
    const by1 = alongX ? 0.5 + hw : 0.5 + hl;
    sp.shadow(bx0, by0, bx1, by1, 6, 60);
    const body = W({ base: col });
    sp.box(bx0, by0, bx1, by1, 0.5, 3, { left: body, right: body, top: Px.solid(col, 1.08) });
    // Hytt förskjuten bakåt
    const off = 0.04;
    let cx0 = bx0 + 0.05;
    let cx1 = bx1 - 0.05;
    let cy0 = by0 + 0.015;
    let cy1 = by1 - 0.015;
    if (alongX) {
      cx0 += dir === 0 ? -off : off;
      cx1 += dir === 0 ? -off : off;
    } else {
      const shift = dir === 1 ? -off : off;
      cy0 = by0 + 0.05 + shift;
      cy1 = by1 - 0.05 + shift;
      cx0 = bx0 + 0.015;
      cx1 = bx1 - 0.015;
    }
    const glass = (s, t, len, H, px, py, side) => (t > 0.6 ? Px.col('#9fd0ee', L[side]) : Px.col(col, L[side]));
    sp.box(cx0, cy0, cx1, cy1, 3, 5.2, { left: glass, right: glass, top: Px.solid(col, 1.15) });
    const res = sp.finish(true);
    const c = sp.p(0.5, 0.5, 0);
    res.cx = c[0];
    res.cy = c[1];
    delete res.buf;
    return res;
  }

  /** Rotorblad i 8 rotationsfaser. */
  function rotorFrames() {
    const frames = [];
    for (let f = 0; f < 8; f++) {
      const b = new BM.PixelBuffer(29, 29);
      const cx = 14;
      const cy = 14;
      for (let k = 0; k < 3; k++) {
        const a = (f / 8) * ((Math.PI * 2) / 3) + (k * Math.PI * 2) / 3 - Math.PI / 2;
        const ex = cx + Math.cos(a) * 12.5;
        const ey = cy + Math.sin(a) * 12.5;
        b.line(cx, cy, ex, ey, Px.col('#f4f5f6'));
        const nx = -Math.sin(a);
        const ny = Math.cos(a);
        b.line(cx + nx, cy + ny, cx + nx + Math.cos(a) * 6, cy + ny + Math.sin(a) * 6, Px.col('#c9ced4'));
      }
      b.ellipse(cx + 0.5, cy + 0.5, 1.8, 1.8, Px.col('#dfe3e7'));
      b.outline(0.35);
      frames.push(b.toCanvas());
    }
    return frames;
  }

  BM.BuildingSprites = {
    resL1,
    resL2,
    resL3,
    comL1,
    comL2,
    comL3,
    indL1,
    indL2,
    indL3,
    wind,
    solar,
    coal,
    pump,
    pumpL,
    tower,
    lot,
    construction,
    car,
    rotorFrames,
    CAR_COLORS,
    bush,
    helpers: { mk, yard, fence, bush, flowers, chimney, signBox, awningL, awningR, finish, crate, RES2 }
  };
})();
