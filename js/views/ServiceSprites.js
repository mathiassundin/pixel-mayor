/* Borgmästaren – pixel art för kultur, utbildning, kontor, höghus och avancerade verk (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const Px = BM.Px;
  const L = Px.LIGHT;
  const W = Px.wall;
  const R = Px.roof;
  const H2 = BM.hash2;

  const h = () => BM.BuildingSprites.helpers;

  /* ---------------- Gemensamt ---------------- */
  function vehicle(sp, x, y, alongX, body, opts) {
    const o = opts || {};
    const len = 0.38;
    const wid = 0.18;
    const x1 = alongX ? x + len : x + wid;
    const y1 = alongX ? y + wid : y + len;
    const sh = W({ base: body, band: o.stripe ? { z: 1.5, h: 1, color: o.stripe } : null });
    sp.box(x, y, x1, y1, 0.5, 4.5, { left: sh, right: sh, top: Px.solid(body, 1.08) });
    const glass = (s, t, l, H, px, py, side) => (t > 0.8 ? Px.col('#9fd0ee', L[side]) : Px.col(body, L[side]));
    if (alongX) sp.box(x1 - 0.13, y, x1, y1, 4.5, 7, { left: glass, right: glass, top: Px.solid(body, 1.15) });
    else sp.box(x, y1 - 0.13, x1, y1, 4.5, 7, { left: glass, right: glass, top: Px.solid(body, 1.15) });
    if (o.light) {
      const c = alongX ? sp.p(x1 - 0.07, y + wid / 2, 7.5) : sp.p(x + wid / 2, y1 - 0.07, 7.5);
      sp.buf.set(c[0] - 1, c[1], Px.col('#3a7bff'));
      sp.buf.set(c[0] + 1, c[1], Px.col(o.light));
    }
    if (o.plow) {
      if (alongX) sp.box(x1, y - 0.03, x1 + 0.05, y1 + 0.03, 0.2, 2.5, { left: Px.solid('#8a8f96'), right: Px.solid('#8a8f96', 0.7) });
      else sp.box(x - 0.03, y1, x1 + 0.03, y1 + 0.05, 0.2, 2.5, { left: Px.solid('#8a8f96'), right: Px.solid('#8a8f96', 0.7) });
    }
  }

  function kids(sp, x0, y0, x1, y1, n, seed) {
    const cols = ['#e04436', '#3c95e0', '#ffd23f', '#5bc04a', '#f08cb0', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const u = x0 + H2(i, seed, 3) * (x1 - x0);
      const v = y0 + H2(seed, i, 4) * (y1 - y0);
      const p = sp.p(u, v, 0);
      sp.buf.set(p[0], p[1] - 1, Px.col(cols[i % cols.length]));
      sp.buf.set(p[0], p[1] - 2, Px.col('#f1c9a0'));
      sp.buf.set(p[0], p[1], Px.col('#3a3040'));
    }
  }

  /* ======================= KULTUR ======================= */
  function church(u) {
    const { mk, yard, finish, bush, flowers } = h();
    const bells = u[0];
    const TH = bells ? 33 : 27;
    const sp = mk(1, 1, 70);
    yard(sp, 'grass');
    flowers(sp, 8, 91);
    bush(sp, 0.9, 0.12, 2.5, '#3a7d32');
    sp.shadow(0.08, 0.25, 0.9, 0.85, 34);
    const white = '#f3f0e7';
    const arch = (s, t, len, H, px, py, side) => {
      const k = Math.floor((s - 2) / 3.5);
      const ls = s - 2 - k * 3.5;
      if (k >= 0 && ls < 1.8 && t > 3 && t < 9 && 2 + k * 3.5 + 1.8 < len - 1) return Px.col(t > 8 ? '#6a7e98' : '#3d5f86', L[side]);
      return Px.shadeD(Px.hex(white), L[side] * (t < 1.2 ? 0.85 : 1), px, py);
    };
    sp.box(0.32, 0.25, 0.9, 0.85, 0, 13, { left: arch, right: arch });
    sp.gableX(0.32, 0.25, 0.9, 0.85, 13, 9, 0.05, R('#8a3b2e'), (s, t, len, H, px, py, side) => Px.col(white, L[side]));
    const tower = (s, t, len, H, px, py, side) => {
      // Klockspel: öppen klockvåning med förgyllda klockor och ett urverk
      if (bells && t > 25 && t < 31 && Math.abs(s - len / 2) < 1.6) return Px.col(Math.floor(t) === 27 || (Math.floor(t) === 28 && Math.abs(s - len / 2) < 0.9) ? '#ffd23f' : '#2b2b30', L[side]);
      if (bells && Math.hypot(s - len / 2, t - 20) < 1.9) return Px.col(Math.hypot(s - len / 2, t - 20) < 1 ? '#fffbe8' : '#e8b92e', 1);
      if (!bells && t > 18 && t < 22 && Math.abs(s - len / 2) < 1.5) return Px.col('#2b2b30', L[side]);
      if (t > 7 && t < 12 && Math.abs(s - len / 2) < 0.8) return Px.col('#3d5f86', L[side]);
      if (t < 6 && Math.abs(s - len / 2) < 1.5 && side === 'L') return Px.col('#6b4426', L[side]);
      return Px.shadeD(Px.hex(white), L[side] * (t < 1.2 ? 0.85 : 1), px, py);
    };
    sp.box(0.08, 0.42, 0.32, 0.66, 0, TH, { left: tower, right: tower, top: Px.solid('#d8d4ca') });
    sp.cone(0.2, 0.54, 4.5, TH, 17, (dx, dy, k, px, py) => Px.shadeD(Px.hex('#3d3f48'), 1.15 - dx * 0.3, px, py));
    const top = sp.p(0.2, 0.54, TH + 18);
    sp.buf.set(top[0], top[1], Px.col('#e8c33a'));
    sp.buf.set(top[0], top[1] - 1, Px.col('#e8c33a'));
    sp.buf.set(top[0] - 1, top[1] - 1, Px.col('#e8c33a'));
    sp.buf.set(top[0] + 1, top[1] - 1, Px.col('#e8c33a'));
    sp.buf.set(top[0], top[1] - 2, Px.col('#e8c33a'));
    return finish(sp);
  }

  function cemetery(u) {
    const { mk, yard, finish, bush } = h();
    const grove = u[0];
    const X = BM.ExtraSprites.parts;
    const sp = mk(2, 2, 26);
    yard(sp, 'grass');
    const stone = (s, t, len, H, px, py, side) => Px.shadeD(Px.hex('#9a978f'), L[side] * (Math.floor(s + t) % 4 === 0 ? 0.85 : 1), px, py);
    sp.wallL(0.03, 1.97, 0.05, 0, 3, stone);
    sp.wallR(0.03, 1.97, 0.05, 0, 3, stone);
    // Kapell
    sp.box(1.4, 0.18, 1.85, 0.55, 0, 8, { left: W({ base: '#f3f0e7', door: { at: 'mid', w: 2, h: 5, color: '#6b4426', side: 'L' } }), right: W({ base: '#f3f0e7' }) });
    sp.gableX(1.4, 0.18, 1.85, 0.55, 8, 5, 0.03, R('#3d3f48'), W({ base: '#f3f0e7' }));
    bush(sp, 0.25, 0.25, 4, '#2f6b3a');
    // Gravstenar
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const x = 0.3 + c * 0.24;
        const y = 0.7 + r * 0.24;
        if ((x > 1.3 && y < 0.7) || (grove && x > 1.1)) continue;
        const cross = (r + c) % 4 === 0;
        if (cross) {
          sp.line3([x, y, 0], [x, y, 4], Px.col('#cfcbc2'));
          sp.line3([x - 0.04, y + 0.04, 3], [x + 0.04, y - 0.04, 3], Px.col('#cfcbc2'));
        } else sp.box(x, y, x + 0.09, y + 0.04, 0, 3.5, { left: Px.solid('#a8a59d'), right: Px.solid('#a8a59d', 0.72), top: Px.solid('#c9c6be') });
      }
    }
    if (grove) {
      // Minneslund: stenlagd cirkel med blommor, ljuslyktor och träd
      X.tree(sp, 1.2, 0.84, 0.8, 41);
      X.tree(sp, 1.82, 0.8, 0.8, 42);
      const c = sp.p(1.48, 1.3, 0);
      sp.buf.ellipse(c[0], c[1], 10, 5, (dx, dy, px, py) => (Px.MODE.snow ? Px.snowAt(0.95, px, py) : Px.shadeD(Px.hex('#cfc8b8'), H2(px, py, 6) < 0.15 ? 0.9 : 1, px, py)));
      X.flowerBed(sp, 1.35, 1.17, 1.61, 1.43, 93);
      for (const [x, y] of [[1.26, 1.28], [1.48, 1.1], [1.7, 1.32], [1.48, 1.52]]) {
        const q = sp.p(x, y, 1);
        sp.buf.fillRect(Math.round(q[0]), Math.round(q[1]) - 1, 1, 2, Px.col('#f4f1e8'));
        sp.buf.set(q[0], q[1] - 2, Px.col('#ffc94a'));
      }
    }
    bush(sp, 1.8, 1.8, 3.5, '#3a7d32');
    sp.wallL(0.03, 1.97, 1.97, 0, 3, stone);
    sp.wallR(0.03, 1.97, 1.97, 0, 3, stone);
    return finish(sp);
  }

  /* ======================= BORGMÄSTARENS HUS ======================= */
  function mayor() {
    const { mk, yard, finish, bush, flowers, fence, chimney } = h();
    const sp = mk(2, 2, 60);
    yard(sp, 'grass');
    flowers(sp, 30, 123);
    // Grusgång
    sp.flat(0.9, 1.55, 1.1, 1.98, 0, Px.solid('#d8c9a0'));
    bush(sp, 0.2, 0.2, 4, '#3a8436');
    bush(sp, 1.8, 0.25, 3.5, '#4c9a40');
    // Flaggstång med svensk flagga
    sp.line3([0.18, 1.75, 0], [0.18, 1.75, 34], Px.col('#f2f2ee'));
    const fp = sp.p(0.18, 1.75, 34);
    for (let y = 0; y < 6; y++)
      for (let x = 1; x < 10; x++) {
        const cross = y === 2 || y === 3 || x === 4 || x === 5;
        sp.buf.set(fp[0] + x, fp[1] + y + Math.round(Math.sin(x * 0.7) * 0.6), Px.col(cross ? '#ffcd00' : '#006aa7'));
      }
    sp.shadow(0.3, 0.5, 1.7, 1.55, 30);
    const wall = { base: '#e9c77a', trim: '#fbf7ee', windows: { rows: [3, 11], w: 3, h: 5, gap: 3.5, margin: 2.5, frame: '#fbf7ee' } };
    sp.box(0.3, 0.5, 1.7, 1.55, 0, 19, { left: W(Object.assign({}, wall, { door: { at: 'mid', w: 4, h: 7, color: '#3e6b45', side: 'L' } })), right: W(wall) });
    chimney(sp, 0.55, 0.75, 22, 31, '#8a4636');
    chimney(sp, 1.35, 0.75, 22, 31, '#8a4636');
    sp.gableX(0.3, 0.5, 1.7, 1.55, 19, 9, 0.05, R('#a33c2a'), W({ base: '#e9c77a', windows: { rows: [2], cols: [6], w: 3, h: 3 } }));
    // Portik med pelare
    for (const x of [0.8, 0.93, 1.07, 1.2]) {
      sp.line3([x, 1.68, 0], [x, 1.68, 12], Px.col('#fbf7ee'));
      sp.line3([x + 0.02, 1.68, 0], [x + 0.02, 1.68, 12], Px.col('#d8d2c4'));
    }
    sp.gableY(0.76, 1.55, 1.24, 1.74, 12, 5, 0, R('#a33c2a'), W({ base: '#fbf7ee' }));
    fence(sp, '#ffffff', true);
    return finish(sp);
  }

  /* ======================= UTBILDNING ======================= */
  function schoolBody(sp, x0, y0, x1, y1, floors, style) {
    const H = 3 + floors * 7;
    const rows = [];
    for (let f = 0; f < floors; f++) rows.push(2.5 + f * 7);
    const base = { base: style.wall, bricks: !!style.bricks, planks: !!style.planks, trim: style.trim, windows: { rows: rows, w: style.ww || 3, h: 4, gap: 2.5, margin: 2, glass: style.glass || '#3d5f86' } };
    sp.shadow(x0, y0, x1, y1, H + 8);
    sp.box(x0, y0, x1, y1, 0, H, { left: W(Object.assign({}, base, { door: { at: 'mid', w: 4, h: 6, color: style.door || '#4a3424', side: 'L' } })), right: W(base), top: style.roof === 'flat' ? Px.flatRoof(style.roofCol, '#b9b3a8') : null });
    if (style.roof !== 'flat') sp.gableX(x0, y0, x1, y1, H, style.rise || 7, 0.04, R(style.roofCol), W(base));
    if (style.sign) signBox(sp, (x0 + x1) / 2 - 0.25, (x0 + x1) / 2 + 0.25, y1 - 0.02, H - 2.5, H + (style.roof === 'flat' ? 2 : -0.5), style.sign);
    return H;
  }
  function signBox() {
    return h().signBox.apply(null, arguments);
  }

  function preschool(level) {
    const { mk, yard, finish, fence, flowers } = h();
    const sp = mk(1, 1, 30 + level * 7);
    yard(sp, 'grass');
    flowers(sp, 8, 300 + level);
    // Lekplats: sandlåda och rutschkana
    sp.flat(0.66, 0.66, 0.94, 0.94, 0.5, Px.solid('#e2cd8e'));
    sp.line3([0.75, 0.15, 0], [0.75, 0.15, 6], Px.col('#e04436'));
    sp.line3([0.75, 0.15, 6], [0.95, 0.15, 0], Px.col('#ffd23f'));
    schoolBody(sp, 0.15, 0.25, 0.65, 0.85, level, { wall: '#f2c14e', planks: true, trim: '#ffffff', roofCol: '#c8463a', rise: 6, door: '#3c95e0' });
    kids(sp, 0.66, 0.3, 0.95, 0.95, 5, level);
    fence(sp, '#ffffff', true);
    return finish(sp);
  }

  function primary(level) {
    const { mk, yard, finish, bush } = h();
    const sp = mk(2, 2, 34 + level * 7);
    yard(sp, 'paved');
    // Skolgård med lekredskap
    sp.flat(0.1, 1.3, 0.9, 1.9, 0.2, Px.solid('#7aa85a'));
    sp.line3([0.3, 1.5, 0], [0.3, 1.5, 6], Px.col('#5b6168'));
    sp.line3([0.6, 1.5, 0], [0.6, 1.5, 6], Px.col('#5b6168'));
    sp.line3([0.3, 1.5, 6], [0.6, 1.5, 6], Px.col('#5b6168'));
    bush(sp, 1.85, 0.2, 3.5);
    schoolBody(sp, 0.2, 0.15, 1.85, 1.15, level, { wall: '#a5523a', bricks: true, roofCol: '#4a4c55', rise: 8, sign: '#2f6fb5', glass: '#3d5f86' });
    kids(sp, 0.1, 1.25, 1.9, 1.95, 14, level * 7);
    return finish(sp);
  }

  function secondary(level) {
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 34 + level * 7);
    yard(sp, 'paved');
    // Basketplan
    sp.flat(1.0, 1.25, 1.9, 1.9, 0.2, (s, t, lx, ly) => (s < 1 || t < 1 || s > lx - 1 || t > ly - 1 || Math.abs(s - lx / 2) < 0.5 ? Px.col('#f2f2ee') : Px.col('#c0603a')));
    schoolBody(sp, 0.15, 0.15, 1.85, 1.1, level, { wall: '#c07a4a', bricks: true, roofCol: '#5d636b', roof: 'flat', sign: '#d8453a', glass: '#3d5f86' });
    kids(sp, 0.1, 1.25, 0.95, 1.95, 10, level * 11);
    return finish(sp);
  }

  function upper(level) {
    const { mk, yard, finish, bush } = h();
    const sp = mk(2, 2, 36 + level * 7);
    yard(sp, 'paved');
    bush(sp, 0.25, 1.75, 4);
    bush(sp, 1.75, 1.75, 4);
    schoolBody(sp, 0.15, 0.2, 1.85, 1.3, level, { wall: '#dcd5c4', roofCol: '#5d636b', roof: 'flat', sign: '#3aa860', glass: '#4f86b0', ww: 4 });
    // Glasentré
    sp.box(0.75, 1.3, 1.25, 1.5, 0, 7, { left: W({ base: '#4f86b0', glassGrid: '#e0e4e8' }), right: W({ base: '#4f86b0', glassGrid: '#e0e4e8' }), top: Px.solid('#cfd3d6') });
    kids(sp, 0.4, 1.5, 1.6, 1.95, 8, level * 13);
    return finish(sp);
  }

  function university(level) {
    const { mk, yard, finish, bush } = h();
    const sp = mk(3, 3, 64 + level * 8);
    yard(sp, 'grass');
    sp.flat(1.3, 2.4, 1.7, 2.98, 0.2, Px.solid('#d8c9a0'));
    bush(sp, 0.3, 2.6, 4, '#3a8436');
    bush(sp, 2.7, 2.6, 4, '#4c9a40');
    bush(sp, 2.7, 0.3, 4, '#3a8436');
    // Sidobyggnad
    const side = { base: '#e6ddc8', windows: { rows: [], w: 3, h: 4, gap: 3, margin: 2 } };
    for (let f = 0; f < level + 1; f++) side.windows.rows.push(3 + f * 7);
    sp.box(0.2, 0.2, 1.2, 1.3, 0, 5 + (level + 1) * 7, { left: W(side), right: W(side), top: Px.flatRoof('#7a776f', '#c9c3b5') });
    // Huvudbyggnad med kolonner och kupol
    const Hm = 6 + level * 8;
    const rows = [];
    for (let f = 0; f < level; f++) rows.push(3 + f * 8);
    const main = { base: '#ece4d0', windows: { rows: rows, w: 3, h: 5, gap: 3, margin: 2.5 } };
    sp.shadow(0.4, 1.3, 2.7, 2.35, Hm + 20);
    sp.box(0.4, 1.3, 2.7, 2.35, 0, Hm, { left: W(Object.assign({}, main, { door: { at: 'mid', w: 5, h: 7, color: '#4a3424', side: 'L' } })), right: W(main), top: Px.flatRoof('#8a8478', '#d4ccb8') });
    for (let k = 0; k < 7; k++) {
      const x = 1.0 + k * 0.17;
      sp.line3([x, 2.42, 0], [x, 2.42, Hm - 2], Px.col('#fbf7ee'));
    }
    sp.box(0.95, 2.35, 2.1, 2.48, Hm - 2, Hm, { left: Px.solid('#fbf7ee'), right: Px.solid('#fbf7ee', 0.75), top: Px.solid('#fbf7ee') });
    sp.cylinder(1.55, 1.82, 7, Hm, Hm + 5, (t, hh, px, py, top) => (top ? null : Px.shadeD(Px.hex('#ece4d0'), 1.08 - (t + 1) * 0.2, px, py)));
    sp.cone(1.55, 1.82, 7.5, Hm + 5, 8, (dx, dy, k, px, py) => Px.shadeD(Px.hex('#5fa08e'), 1.15 - dx * 0.25 - k * 0.15, px, py));
    return finish(sp);
  }

  function library(level) {
    const { mk, yard, finish, bush } = h();
    const sp = mk(1, 1, 32 + level * 6);
    yard(sp, 'paved');
    bush(sp, 0.88, 0.12, 2.5);
    const Hh = 9 + level * 6;
    sp.shadow(0.15, 0.2, 0.85, 0.82, Hh + 4);
    const tall = (s, t, len, H, px, py, side) => {
      const k = Math.floor((s - 1.5) / 3);
      const ls = s - 1.5 - k * 3;
      if (k >= 0 && ls < 1.8 && t > 2 && t < H - 3 && 1.5 + k * 3 + 1.8 < len - 1) return Px.col(t > H - 4 ? '#6a7e98' : '#3d5f86', L[side]);
      return Px.shadeD(Px.hex('#d8d0bc'), L[side] * (Math.floor(t) % 4 === 0 ? 0.9 : 1), px, py);
    };
    sp.box(0.15, 0.2, 0.85, 0.82, 0, Hh, { left: tall, right: tall, top: Px.flatRoof('#8a8478', '#efe8d8') });
    for (const x of [0.25, 0.4, 0.6, 0.75]) sp.line3([x, 0.88, 0], [x, 0.88, Hh - 1], Px.col('#fbf7ee'));
    sp.box(0.18, 0.82, 0.82, 0.92, Hh - 1, Hh + 1, { left: Px.solid('#fbf7ee'), right: Px.solid('#fbf7ee', 0.75), top: Px.solid('#fbf7ee') });
    return finish(sp);
  }

  /* ======================= KONTOR & HÖGHUS ======================= */
  const OFF = [
    ['#dfe5ea', '#5b8fb8', '#2f6fb5'],
    ['#e6dccb', '#4fa39a', '#2f8a6a']
  ];
  function offL1(v) {
    const { mk, yard, finish, bush } = h();
    const pal = OFF[v % OFF.length];
    const sp = mk(1, 1, 34);
    yard(sp, 'paved');
    bush(sp, 0.88, 0.12, 2.5);
    sp.shadow(0.15, 0.2, 0.85, 0.85, 18);
    const w = W({ base: pal[0], windows: { rows: [3, 9], w: 4, h: 3.5, gap: 1.5, margin: 1.5, glass: pal[1] }, band: { z: 13, h: 1, color: pal[2] } });
    sp.box(0.15, 0.2, 0.85, 0.85, 0, 15, { left: w, right: w, top: Px.flatRoof('#7d828a', '#cfd3d8') });
    return finish(sp);
  }
  function offL2(v) {
    const { mk, yard, finish } = h();
    const pal = OFF[v % OFF.length];
    const sp = mk(1, 1, 50);
    yard(sp, 'paved');
    sp.shadow(0.1, 0.12, 0.9, 0.88, 32);
    const g = W({ base: pal[1], glassGrid: pal[0] });
    sp.box(0.1, 0.12, 0.9, 0.88, 0, 4, { left: W({ base: pal[0], door: { at: 'mid', w: 4, h: 4, color: '#2c3440', side: 'L' } }), right: W({ base: pal[0] }) });
    sp.box(0.1, 0.12, 0.9, 0.88, 4, 32, { left: g, right: g, top: Px.flatRoof('#6b7078', '#c4c8ce') });
    sp.box(0.3, 0.3, 0.55, 0.5, 32, 35, { left: W({ base: '#b9bec4' }), right: W({ base: '#b9bec4' }), top: Px.solid('#d8dce0') });
    return finish(sp);
  }
  function offL3(v) {
    const { mk, yard, finish } = h();
    const pal = OFF[v % OFF.length];
    const sp = mk(1, 1, 84);
    yard(sp, 'paved');
    sp.shadow(0.15, 0.15, 0.85, 0.85, 60);
    const g = W({ base: pal[1], glassGrid: pal[0] });
    sp.box(0.15, 0.15, 0.85, 0.85, 0, 6, { left: W({ base: pal[0], door: { at: 'mid', w: 4, h: 5, color: '#2c3440', side: 'L' } }), right: W({ base: pal[0] }) });
    sp.box(0.15, 0.15, 0.85, 0.85, 6, 62, { left: g, right: g, top: Px.flatRoof('#5d6168', '#b9bcc2') });
    sp.box(0.28, 0.28, 0.72, 0.72, 62, 70, { left: g, right: g, top: Px.flatRoof('#5d6168', '#b9bcc2') });
    sp.line3([0.5, 0.5, 70], [0.5, 0.5, 80], Px.col('#c9ccd2'));
    const tp = sp.p(0.5, 0.5, 80);
    sp.buf.set(tp[0], tp[1], Px.col('#e04436'));
    return finish(sp);
  }

  const RES4 = [
    ['#cfc8bb', '#5d5a58'],
    ['#b8c4cc', '#4b4e56']
  ];
  function resL4(v) {
    const { mk, yard, finish, bush } = h();
    const pal = RES4[v % RES4.length];
    const sp = mk(1, 1, 76);
    yard(sp, 'paved');
    bush(sp, 0.9, 0.1, 2.5);
    sp.shadow(0.1, 0.12, 0.9, 0.88, 56);
    const rows = [];
    for (let z = 3; z < 54; z += 7) rows.push(z);
    const w = W({ base: pal[0], windows: { rows: rows, w: 3, h: 4, gap: 2, margin: 1.5, glass: '#3d5f86', lit: true }, door: { at: 'mid', w: 3, h: 5, color: '#3a2a20', side: 'L' } });
    const wr = W({ base: pal[0], windows: { rows: rows, w: 3, h: 4, gap: 2, margin: 1.5, glass: '#3d5f86', lit: true } });
    sp.box(0.1, 0.12, 0.9, 0.88, 0, 56, { left: w, right: wr, top: Px.flatRoof(pal[1], '#a9a49c') });
    for (let z = 9; z < 54; z += 7) {
      sp.box(0.25, 0.88, 0.75, 0.96, z, z + 0.8, { left: Px.solid('#e8e4da', 0.95), right: Px.solid('#e8e4da', 0.7), top: Px.solid('#f4f1e8') });
      sp.wallL(0.25, 0.75, 0.96, z + 0.8, z + 2.6, (s, t, len, H, px, py, side) => (Math.floor(s) % 2 === 0 || t > 1.4 ? Px.col('#e8e4da', L[side]) : null));
    }
    sp.box(0.55, 0.25, 0.8, 0.45, 56, 61, { left: W({ base: '#9b968e' }), right: W({ base: '#9b968e' }), top: Px.solid(pal[1]) });
    return finish(sp);
  }

  const RADHUS = [
    ['#c9553f', '#e0c070', '#9fb8c8'],
    ['#e7e0cd', '#8fb38a', '#d9b45c']
  ];
  function radhus(v) {
    const { mk, yard, finish, fence, flowers } = h();
    const hexes = RADHUS[v % RADHUS.length];
    const cols = hexes.map(Px.hex);
    const sp = mk(1, 1, 32);
    yard(sp, 'grass');
    flowers(sp, 12, 200 + v);
    sp.shadow(0.08, 0.3, 0.92, 0.75, 16);
    const unit = (s, len) => Math.min(2, Math.floor((s / len) * 3));
    const wl = (s, t, len, H, px, py, side) => {
      const u = unit(s, len);
      const ls = s - (u * len) / 3;
      const uw = len / 3;
      if (ls < 0.6) return Px.col('#fbf7ee', L[side]);
      if (ls > 1 && ls < 2.6 && t < 5.5) return Px.col('#4e3424', L[side]);
      if (ls > uw - 2.6 && ls < uw - 0.8 && t > 2 && t < 6) return Px.col(ls < uw - 2.1 ? '#a9cbe8' : '#3d5f86', L[side]);
      return Px.shadeD(cols[u], L[side] * (Math.floor(t) % 3 === 0 ? 0.88 : 1), px, py);
    };
    const wr = W({ base: hexes[2], planks: true, windows: { rows: [2.5], cols: [3], w: 3, h: 4 } });
    sp.box(0.08, 0.3, 0.92, 0.75, 0, 9, { left: wl, right: wr });
    sp.gableX(0.08, 0.3, 0.92, 0.75, 9, 6, 0.05, R('#3c3e48'), W({ base: '#e7e0cd', planks: true }));
    fence(sp, '#ffffff', false);
    return finish(sp);
  }

  /* ======================= AVANCERADE VERK ======================= */
  /** Vattenkraftverk. u = påbyggnaderna i samma ordning som BM.UPGRADES.hydro: [fler turbiner, högre damm]. */
  function hydro(u) {
    const [turbines, high] = u || [];
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 38);
    yard(sp, 'concrete');
    const D = high ? 9 : 6;
    const dam = (s, t, len, H, px, py, side) => {
      const gate = Math.floor(s / 4) % 2 === 1 && t < 5;
      if (gate) return Px.col((Math.floor(t + s) % 3 === 0 ? '#e8f6ff' : '#5fb2f0'), L[side]);
      return Px.shadeD(Px.hex('#b8b4aa'), L[side] * (Math.floor(t) % 3 === 0 ? 0.9 : 1), px, py);
    };
    sp.box(0.06, 0.06, 1.94, 1.94, 0, D, { left: dam, right: dam, top: Px.flatRoof('#a19d94', '#c9c5bc') });
    const hall = W({ base: '#d8d4c8', windows: { rows: [3], w: 2, h: 6, gap: 3, margin: 2, glass: '#4b6d8e' } });
    sp.box(0.3, 0.3, 1.5, 1.2, D, D + 12, { left: hall, right: hall });
    sp.gableX(0.3, 0.3, 1.5, 1.2, D + 12, 5, 0.04, R('#3f6c9a', { flatMetal: true }), W({ base: '#d8d4c8' }));
    // Fler turbiner: ett turbinhus till och ett tilloppsrör till
    if (turbines) {
      const t2 = W({ base: '#c9d3dc', windows: { rows: [3], w: 2, h: 4, gap: 3, margin: 1.5, glass: '#4b6d8e' } });
      sp.box(1.55, 0.3, 1.9, 1.2, D, D + 9, { left: t2, right: t2, top: Px.flatRoof('#3f6c9a', '#8fb0d0') });
    }
    const pipes = turbines ? [1.3, 1.46, 1.62, 1.78] : [1.35, 1.55, 1.75];
    for (const y of pipes) sp.box(0.4, y, 1.7, y + 0.1, D, D + 2, { left: Px.solid('#2f8ad8'), right: Px.solid('#2f8ad8', 0.7), top: Px.solid('#5fb2f0') });
    return finish(sp);
  }

  /** Kärnkraftverk. u = påbyggnaderna i samma ordning som BM.UPGRADES.nuclear: [andra reaktorn, tredje reaktorn]. */
  function nuclear(u) {
    const [r2, r3] = u || [];
    const { mk, yard, finish } = h();
    const sp = mk(3, 3, 92);
    yard(sp, 'concrete');
    const Ht = 48;
    for (let z = 0; z < Ht; z++) {
      const t = z / Ht;
      const r = 14 - Math.sin(t * Math.PI * 0.85) * 4.5;
      sp.cylinder(0.95, 0.95, r, z, z + 1.2, (dx, hh, px, py, top) => {
        if (top) return z >= Ht - 1 ? Px.col('#4b4d50') : null;
        let f = 1.12 - (dx + 1) * 0.25;
        if (z > Ht - 8 && z < Ht - 5) return Px.shadeD(Px.hex('#d0453a'), f, px, py);
        if (z % 6 === 0) f *= 0.94;
        return Px.shadeD(Px.hex('#e4e2dc'), f, px, py);
      });
    }
    // Reaktorbyggnader med kupol. Andra och tredje reaktorn står bakom och framför den första.
    const reactor = (x, y, r, hgt) => {
      sp.cylinder(x, y, r, 0, hgt, (t, hh, px, py, top) => (top ? null : Px.shadeD(Px.hex('#c9cdd2'), 1.1 - (t + 1) * 0.22, px, py)));
      for (let k = 0; k <= r; k++) {
        const rr = r * Math.sqrt(1 - (k / r) * (k / r));
        const c = sp.p(x, y, hgt + k);
        sp.buf.ellipse(c[0] + 0.5, c[1] + 0.5, Math.max(0.6, rr + 0.5), Math.max(0.4, rr / 2 + 0.5), (dx, dy, px, py) => Px.shadeD(Px.hex('#d9dde1'), 1.12 - dx * 0.25 - dy * 0.1, px, py));
      }
    };
    if (r2) reactor(2.45, 0.35, 7, 20);
    reactor(2.15, 1.05, 8, 22);
    const hall = W({ base: '#b9c2c9', corrugated: true, windows: { rows: [10], w: 3, h: 3, gap: 3, margin: 2 } });
    sp.box(1.3, 1.75, 2.85, 2.85, 0, 16, { left: hall, right: hall, top: Px.flatRoof('#7d858c', '#c9cfd4') });
    if (r3) reactor(0.62, 2.3, 7, 20);
    const mesh = (s, t, len, H, px, py, side) => (Math.floor(s) % 3 === 0 || t > H - 1 ? Px.col('#9aa0a8', L[side]) : null);
    sp.wallL(0.02, 2.98, 2.98, 0, 4, mesh);
    sp.wallR(0.02, 2.98, 2.98, 0, 4, mesh);
    const c = sp.p(0.95, 0.95, Ht + 2);
    return finish(sp, { emit: [[c[0], c[1], 'steam']] });
  }

  /** Reningsverk. u = påbyggnaderna i samma ordning som BM.UPGRADES.sewage: [fler bassänger, biologiskt reningssteg]. */
  function sewage(u) {
    const [basins, bio] = u || [];
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 22);
    yard(sp, 'concrete');
    const basin = (t, hh, px, py, top) => {
      if (!top) return Px.shadeD(Px.hex('#a19d94'), 1.05 - (t + 1) * 0.2, px, py);
      const r2 = t * t + hh * hh;
      if (r2 > 0.78) return Px.col('#c9c5bc');
      if (Math.abs(hh) < 0.06) return Px.col('#e8e4da');
      return Px.shadeD(Px.hex('#3f7f86'), 1 + (H2(px, py, 8) < 0.1 ? 0.25 : 0), px, py);
    };
    sp.cylinder(0.55, 0.6, 10, 0, 3, basin);
    sp.cylinder(1.4, 1.4, 10, 0, 3, basin);
    // Fler bassänger: en tredje bassäng
    if (basins) sp.cylinder(0.5, 1.5, 8, 0, 3, basin);
    // Biologiskt reningssteg: en grön luftningsbassäng med bubblor
    if (bio) {
      sp.box(1.25, 0.72, 1.88, 1.0, 0, 3, {
        left: Px.solid('#a19d94', 0.95),
        right: Px.solid('#a19d94', 0.72),
        top: (s, t, lx, ly, px, py) => (s < 1 || t < 1 || s > lx - 1 || t > ly - 1 ? Px.col('#c9c5bc') : Px.shadeD(Px.hex(H2(px, py, 11) < 0.18 ? '#cfe8c0' : '#5f9a4a'), 1, px, py))
      });
    }
    sp.box(1.25, 0.15, 1.85, 0.6, 0, 8, { left: W({ base: '#eceae4', door: { at: 2, w: 2, h: 5, color: '#2f6fb5', side: 'L' } }), right: W({ base: '#eceae4', windows: { rows: [3], w: 2, h: 3, gap: 2 } }), top: Px.flatRoof('#7d828a', '#c9ccd2') });
    sp.line3([0.9, 0.75, 2], [1.1, 1.15, 2], Px.col('#2f8ad8'));
    sp.line3([0.9, 0.78, 3], [1.1, 1.18, 3], Px.col('#5fb2f0'));
    return finish(sp);
  }

  /* ======================= Emoji & ikoner ======================= */
  function emoji() {
    const rows = ['..kkkkk..', '.kgggggk.', 'kggkgkggk', 'kggkgkggk', 'kgggggggk', 'kgkgggkgk', 'kggkkkggk', '.kgggggk.', '..kkkkk..'];
    const b = new BM.PixelBuffer(9, 9);
    const pal = { k: Px.col('#0d3a12'), g: Px.col('#5be36a') };
    rows.forEach((r, y) => r.split('').forEach((ch, x) => pal[ch] && b.set(x, y, pal[ch])));
    return b.toCanvas();
  }

  BM.ServiceSprites = {
    build(add) {
      add('mayor_1_0', mayor());
      for (let lv = 1; lv <= 3; lv++) {
        add('preschool_' + lv + '_0', preschool(lv));
        add('primary_' + lv + '_0', primary(lv));
        add('secondary_' + lv + '_0', secondary(lv));
        add('upper_' + lv + '_0', upper(lv));
        add('university_' + lv + '_0', university(lv));
      }
      add('library_1_0', library(1));
      add('library_2_0', library(2));
      for (let v = 0; v < 2; v++) {
        add('off_1_' + v, offL1(v));
        add('off_2_' + v, offL2(v));
        add('off_3_' + v, offL3(v));
        add('res_4_' + v, resL4(v));
        add('res_2_r' + v, radhus(v));
      }
      add('hydro_1_0', hydro());
      add('nuclear_1_0', nuclear());
      add('sewage_1_0', sewage());
      add('lot_off', BM.BuildingSprites.lot('off'));
    },
    emoji: emoji,
    parts: { vehicle },
    // Ritas av StationSprites med och utan påbyggnader
    upgradable: { church, cemetery, hydro, nuclear, sewage }
  };
})();
