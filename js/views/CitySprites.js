/* Borgmästaren – pixel art för sammanslagna hus, ruiner, dekorationer och skridskobana (View) */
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

  /* ======================= SAMMANSLAGNA HUS (2×1 rutor) =======================
   * Alla ritas med långsidan längs x-axeln och speglas av kartvyn när de ligger längs y-axeln.
   * door: 'L' = entré på långsidan (+y), 'R' = entré på kortsidan (+x),
   *       'N' = entrén vetter bort från betraktaren.
   */

  /** Dörr på rätt sida. Läggs in i väggens inställningar. */
  const doorOpt = (door, o) => (door === 'N' ? null : Object.assign({ at: 'mid', w: 4, h: 6, color: '#3a2a20', side: door }, o));

  /** Gång från gatan fram till huvudentrén, ritas före huset. */
  function walkway(sp, door, x1, y1) {
    if (door === 'L') X().path(sp, 0.88, y1, 1.12, 0.98);
    else if (door === 'R') X().path(sp, x1, (y1 + 0.1) / 2 - 0.12, 1.98, (y1 + 0.1) / 2 + 0.12);
  }

  /** Skärmtak över huvudentrén, ritas efter huset. */
  function canopy(sp, door, x1, y0, y1, z, hex) {
    const c = { left: Px.solid(hex, 0.95), right: Px.solid(hex, 0.7), top: snowTop(hex, 1.1) };
    const ym = (y0 + y1) / 2;
    if (door === 'L') sp.box(0.82, y1, 1.18, y1 + 0.1, z, z + 1.2, c);
    else if (door === 'R') sp.box(x1, ym - 0.18, x1 + 0.1, ym + 0.18, z, z + 1.2, c);
  }

  function balconies(sp, y1, rows, spans) {
    for (const z of rows)
      for (const [a, b] of spans) {
        sp.box(a, y1, b, y1 + 0.08, z, z + 0.8, { left: Px.solid('#e8e4da', 0.95), right: Px.solid('#e8e4da', 0.7), top: Px.solid('#f4f1e8') });
        sp.wallL(a, b, y1 + 0.08, z + 0.8, z + 2.6, (s, t, len, H, px, py, side) => (Math.floor(s) % 2 === 0 || t > 1.4 ? Px.col('#e8e4da', L[side]) : null));
      }
  }

  const ROW_COLS = [
    ['#c9553f', '#e0c070', '#9fb8c8', '#e7e0cd', '#8fb38a'],
    ['#e7e0cd', '#b9d1a8', '#d9925c', '#9fc0d8', '#d9b45c'],
    ['#f0dfae', '#c97a6a', '#f0dfae', '#c97a6a', '#f0dfae'],
    ['#6f8fa8', '#e9e4d8', '#b5674a', '#e9e4d8', '#6f8fa8']
  ];
  const ROW_ROOFS = ['#3c3e48', '#5a4038', '#9c4632', '#4b5a6e'];
  /** Radhuslänga: fem sammanbyggda hus i olika färger. */
  function resM2(door, v) {
    const { mk, yard, finish, fence, bush, flowers, chimney } = h();
    const hexes = ROW_COLS[v];
    const cols = hexes.map(Px.hex);
    const n = cols.length;
    const sp = mk(2, 1, 40);
    yard(sp, 'grass');
    flowers(sp, 16, 300 + v);
    walkway(sp, door, 1.9, 0.78);
    sp.shadow(0.08, 0.24, 1.9, 0.78, 22);
    const wl = (s, t, len, H, px, py, side) => {
      const uw = len / n;
      const u = Math.min(n - 1, Math.floor(s / uw));
      const ls = s - u * uw;
      if (ls < 0.7) return Px.col('#fbf7ee', L[side]);
      const main = door === 'L' && u === 2;
      // Varje hus har egen dörr mot gatan, huvudentrén i mitten är bredare och blå
      if (door === 'L' && ls > 1 && ls < (main ? 3.6 : 2.6) && t < 5.5) return Px.col(main ? '#2f5f9a' : '#4e3424', L[side]);
      const win = (ls > uw - 2.8 && ls < uw - 0.8) || (door !== 'L' && ls > 1 && ls < 3);
      if (win && ((t > 2 && t < 6) || (t > 8 && t < 11.5))) return Px.col(Math.floor(ls) % 2 ? '#a9cbe8' : '#3d5f86', L[side]);
      if (door === 'L' && ls > 1 && ls < 3 && t > 8 && t < 11.5) return Px.col('#3d5f86', L[side]);
      return Px.shadeD(cols[u], L[side] * (Math.floor(t) % 3 === 0 ? 0.88 : 1), px, py);
    };
    const wr = W({ base: hexes[n - 1], planks: true, trim: '#fbf7ee', windows: { rows: [8], cols: [1, 6], w: 2, h: 3.5 }, door: doorOpt(door === 'R' ? 'R' : 'N', { w: 3, color: '#2f5f9a' }) });
    sp.box(0.08, 0.24, 1.9, 0.78, 0, 13, { left: wl, right: wr });
    canopy(sp, door, 1.9, 0.24, 0.78, 6.5, '#f4f1e8');
    for (const cx of [0.4, 1.1, 1.7]) chimney(sp, cx, 0.34, 16, 23, '#7d4334');
    sp.gableX(0.08, 0.24, 1.9, 0.78, 13, 7, 0.05, R(ROW_ROOFS[v]), W({ base: hexes[n - 1], planks: true, windows: { rows: [1], cols: [3.5], w: 2, h: 3 } }));
    bush(sp, 1.92, 0.12, 2.4, '#3d8a3a');
    fence(sp, '#ffffff', door === 'L');
    return finish(sp);
  }

  const BLOCK = [
    ['#a24e34', '#4a4b55', '#e8e4da'],
    ['#d7bd86', '#6d6a66', '#8a4636'],
    ['#8fa89a', '#8a3b2e', '#f0eade'],
    ['#e6c9b4', '#4f7f6e', '#b5a58c']
  ];
  /** Stort kvartershus: fem våningar tegel med balkonger och ljus bottenvåning. */
  function resM3(door, v) {
    const { mk, yard, finish, bush, chimney } = h();
    const pal = BLOCK[v];
    const sp = mk(2, 1, 66);
    yard(sp, 'paved');
    walkway(sp, door, 1.92, 0.88);
    sp.shadow(0.08, 0.1, 1.92, 0.88, 46);
    const rows = [9.5, 16, 22.5, 29];
    const base = { base: pal[2], windows: { rows: [2.5], w: 3, h: 4, gap: 3, margin: 2, glass: '#36597e' }, door: doorOpt(door, { w: 5, h: 7 }) };
    sp.box(0.08, 0.1, 1.92, 0.88, 0, 8, { left: W(base), right: W(base) });
    const wall = { base: pal[0], bricks: true, windows: { rows: rows.map((z) => z - 8), w: 3, h: 4, gap: 2, margin: 1.5, glass: '#36597e' } };
    sp.box(0.08, 0.1, 1.92, 0.88, 8, 36, { left: W(wall), right: W(wall), top: Px.flatRoof(pal[1], '#8f8a84') });
    balconies(sp, 0.88, [15, 21.5, 28], [[0.3, 0.7], [1.3, 1.7]]);
    canopy(sp, door, 1.92, 0.1, 0.88, 8, v % 2 ? '#8a4636' : '#4a4b55');
    sp.gableX(0.08, 0.1, 1.92, 0.88, 36, 8, 0.04, R(pal[1]), W({ base: pal[0], bricks: true, windows: { rows: [1.5], cols: [5], w: 3, h: 3 } }));
    chimney(sp, 0.35, 0.3, 40, 49, '#7d4334');
    chimney(sp, 1.5, 0.3, 40, 49, '#7d4334');
    if (door !== 'R') bush(sp, 1.95, 0.5, 2, '#3f8a3a');
    return finish(sp);
  }

  const TWIN = [
    ['#cfc8bb', '#5d5a58', '#b5563c'],
    ['#b8c4cc', '#4b4e56', '#3f7f8f'],
    ['#e8dcc4', '#6b4a3c', '#5f8f6a'],
    ['#9c6a54', '#3c3e48', '#d9d2c2']
  ];
  /** Dubbelhöghus: två torn som förenas av en gemensam bottenvåning. */
  function resM4(door, v) {
    const { mk, yard, finish } = h();
    const pal = TWIN[v];
    const sp = mk(2, 1, 92);
    yard(sp, 'paved');
    walkway(sp, door, 1.94, 0.9);
    sp.shadow(0.06, 0.1, 1.94, 0.9, 60);
    const pod = { base: pal[2], windows: { rows: [2.5], w: 5, h: 4, gap: 1.5, margin: 2, glass: '#6fa8c8' }, door: doorOpt(door, { w: 6, h: 7, color: '#2c3440' }) };
    sp.box(0.06, 0.1, 1.94, 0.9, 0, 9, { left: W(pod), right: W(pod), top: Px.flatRoof('#7f8a6c', '#b9b5ac') });
    const tower = (x0, x1, top) => {
      const rows = [];
      for (let z = 2; z < top - 14; z += 7) rows.push(z);
      const w = W({ base: pal[0], windows: { rows: rows, w: 3, h: 4, gap: 2, margin: 1.5, glass: '#3d5f86', lit: true } });
      sp.box(x0, 0.14, x1, 0.82, 9, top, { left: w, right: w, top: Px.flatRoof(pal[1], '#a9a49c') });
      const bz = [];
      for (let z = 17; z < top - 5; z += 7) bz.push(z);
      balconies(sp, 0.82, bz, [[x0 + 0.16, x1 - 0.16]]);
      sp.box(x0 + 0.35, 0.28, x0 + 0.6, 0.48, top, top + 5, { left: W({ base: '#9b968e' }), right: W({ base: '#9b968e' }), top: snowTop(pal[1]) });
    };
    tower(0.1, 0.86, 68);
    tower(1.14, 1.9, 58);
    canopy(sp, door, 1.94, 0.1, 0.9, 8, '#f4f1e8');
    return finish(sp);
  }

  const SHOP = [
    ['#a65a3c', '#2f8f6a', true],
    ['#e9e4d8', '#3b6fc4', false],
    ['#d9a85c', '#8a3b6a', true],
    ['#4b5a66', '#e0902c', false]
  ];
  /** Handelshus: långt skyltfönster med markiser och kontor ovanpå. */
  function comM2(door, v) {
    const { mk, yard, finish, awningL, awningR, signBox } = h();
    const pal = SHOP[v];
    const sp = mk(2, 1, 50);
    yard(sp, 'paved');
    sp.shadow(0.1, 0.14, 1.9, 0.84, 26);
    const o = { base: pal[0], bricks: pal[2], band: { z: 8, h: 2.5, color: pal[1], text: true }, windows: { rows: [12.5], w: 4, h: 5, gap: 2, margin: 2 } };
    const shop = { z: 1, h: 6, glass: '#7fbcd8', frame: '#3b302c' };
    const face = (side) => W(Object.assign({}, o, door === side ? { shop: shop, door: doorOpt(side, { w: 6, h: 7, color: '#f2c14a' }) } : { shop: shop }));
    sp.box(0.1, 0.14, 1.9, 0.84, 0, 21, { left: face('L'), right: face('R'), top: Px.flatRoof('#77706a', '#c9c1b5') });
    if (door !== 'R') {
      awningL(sp, 0.16, 0.8, 0.84, 7.5, pal[1]);
      awningL(sp, 1.2, 1.84, 0.84, 7.5, v % 2 ? '#d23a32' : '#e39b2a');
    } else awningR(sp, 0.2, 0.78, 1.9, 7.5, pal[1]);
    signBox(sp, 0.55, 1.45, 0.6, 21, 28, pal[1]);
    sp.box(0.2, 0.24, 0.45, 0.44, 21, 25, { left: W({ base: '#c8cbd0' }), right: W({ base: '#c8cbd0' }), top: snowTop('#e4e6ea') });
    return finish(sp);
  }

  const MALL = [
    ['#5d9fc0', '#d23a32'],
    ['#6aaea0', '#8a4fc0'],
    ['#c08a5a', '#2f8f6a'],
    ['#7f88c4', '#e0902c']
  ];
  /** Galleria: glasad shoppinghall med välvt glastak. */
  function comM3(door, v) {
    const { mk, yard, finish, signBox } = h();
    const pal = MALL[v];
    const sp = mk(2, 1, 66);
    yard(sp, 'paved');
    walkway(sp, door, 1.94, 0.92);
    sp.shadow(0.06, 0.08, 1.94, 0.92, 40);
    const base = W({ base: '#e3e0d8', shop: { z: 1, h: 5, glass: '#86c2dd', frame: '#4a3c36' }, door: doorOpt(door, { w: 7, h: 6, color: '#2c3440' }) });
    const g = W({ base: pal[0], glassGrid: '#dfe3e8' });
    sp.box(0.06, 0.08, 1.94, 0.92, 0, 7, { left: base, right: base });
    sp.box(0.06, 0.08, 1.94, 0.92, 7, 32, { left: g, right: g, top: Px.flatRoof('#5d6168', '#b9bcc2') });
    sp.gableX(0.3, 0.26, 1.7, 0.74, 32, 8, 0.02, Px.MODE.snow ? R('#8fc7e6', { flatMetal: true }) : (a, b, len, px, py) => Px.shadeD(Px.hex((px + py) % 5 === 0 ? '#eef6fb' : '#8fc7e6'), 1, px, py), g);
    signBox(sp, 0.35, 1.65, 0.86, 24, 31, pal[1]);
    canopy(sp, door, 1.94, 0.08, 0.92, 7, pal[1]);
    return finish(sp);
  }

  const OFFC = [
    ['#dfe5ea', '#5b8fb8', '#2f6fb5'],
    ['#e6dccb', '#4fa39a', '#2f8a6a'],
    ['#f0dca8', '#b5854a', '#6b4a24'],
    ['#eef1f4', '#56657a', '#c2413a']
  ];
  /** Kontorskomplex: två glasflyglar kring en ljus mittdel. */
  function offM2(door, v) {
    const { mk, yard, finish, bush } = h();
    const pal = OFFC[v];
    const sp = mk(2, 1, 64);
    yard(sp, 'paved');
    walkway(sp, door, 1.92, 0.88);
    sp.shadow(0.08, 0.12, 1.92, 0.88, 40);
    const base = W({ base: pal[0], door: doorOpt(door, { w: 7, h: 5, color: '#2c3440' }), windows: { rows: [1.5], w: 4, h: 3, gap: 2, margin: 2, glass: pal[1] } });
    const g = W({ base: pal[1], glassGrid: pal[0] });
    sp.box(0.08, 0.12, 1.92, 0.88, 0, 6, { left: base, right: base });
    sp.box(0.08, 0.12, 0.84, 0.88, 6, 40, { left: g, right: g, top: Px.flatRoof('#6b7078', '#c4c8ce') });
    sp.box(0.84, 0.2, 1.16, 0.8, 6, 32, { left: W({ base: pal[0], windows: { rows: [2, 9, 16], w: 3, h: 5, gap: 1, margin: 1, glass: pal[2] } }), top: snowTop('#c4c8ce') });
    sp.box(1.16, 0.12, 1.92, 0.88, 6, 36, { left: g, right: g, top: Px.flatRoof('#6b7078', '#c4c8ce') });
    sp.box(0.3, 0.3, 0.55, 0.5, 40, 44, { left: W({ base: '#b9bec4' }), right: W({ base: '#b9bec4' }), top: snowTop('#d8dce0') });
    canopy(sp, door, 1.92, 0.12, 0.88, 5.5, pal[2]);
    if (door !== 'R') bush(sp, 1.96, 0.3, 2.2, '#3f8a3a');
    return finish(sp);
  }

  /** Tvillingtorn: två glastorn med en gångbro högt upp. */
  function offM3(door, v) {
    const { mk, yard, finish } = h();
    const pal = OFFC[v];
    const sp = mk(2, 1, 108);
    yard(sp, 'paved');
    walkway(sp, door, 1.92, 0.88);
    sp.shadow(0.1, 0.12, 1.9, 0.88, 70);
    const base = W({ base: pal[0], door: doorOpt(door, { w: 7, h: 6, color: '#2c3440' }), windows: { rows: [1.5], w: 4, h: 4, gap: 2, margin: 2, glass: pal[1] } });
    const g = W({ base: pal[1], glassGrid: pal[0] });
    sp.box(0.08, 0.12, 1.92, 0.88, 0, 8, { left: base, right: base, top: Px.flatRoof('#7b8088', '#c4c8ce') });
    const tower = (x0, x1, top) => {
      sp.box(x0, 0.18, x1, 0.82, 8, top, { left: g, right: g, top: Px.flatRoof('#5d6168', '#b9bcc2') });
      sp.box(x0 + 0.14, 0.3, x1 - 0.14, 0.7, top, top + 7, { left: g, right: g, top: Px.flatRoof('#5d6168', '#b9bcc2') });
      sp.line3([(x0 + x1) / 2, 0.5, top + 7], [(x0 + x1) / 2, 0.5, top + 17], Px.col('#c9ccd2'));
      const tp = sp.p((x0 + x1) / 2, 0.5, top + 17);
      sp.buf.set(tp[0], tp[1], Px.col('#e04436'));
    };
    tower(0.14, 0.8, 76);
    sp.box(0.8, 0.4, 1.2, 0.6, 50, 56, { left: W({ base: pal[2], windows: { rows: [1.5], w: 2, h: 3, gap: 1, margin: 1 } }), top: snowTop('#d8dce0') });
    tower(1.2, 1.86, 68);
    canopy(sp, door, 1.92, 0.12, 0.88, 7, pal[2]);
    return finish(sp);
  }

  const FAC = [
    ['#9c5638', '#5d636b'],
    ['#8ea0b0', '#6e7a86'],
    ['#b5854a', '#4f5a52'],
    ['#7fa58c', '#5d6f66']
  ];
  function stack(sp, x, y, r, z1) {
    sp.cylinder(x, y, r, 0, z1, (t, hh, px, py, top) => {
      if (top) return Px.col('#2a2220');
      const band = hh > 0.84 && hh < 0.92;
      return Px.shadeD(Px.hex(band ? '#f2eee6' : '#a0583c'), 1.05 - (t + 1) * 0.2 - (Math.floor(py) % 2 ? 0 : 0.04), px, py);
    });
    const c = sp.p(x, y, z1 + 3);
    return [c[0], c[1], 'smoke'];
  }

  /** Fabrikskomplex: lång verkstadshall med sågtandstak och två skorstenar. */
  function indM2(door, v) {
    const { mk, yard, finish, crate } = h();
    const pal = FAC[v];
    const sp = mk(2, 1, 60);
    yard(sp, 'concrete');
    sp.shadow(0.06, 0.3, 1.9, 0.9, 24);
    const emit = [stack(sp, 0.35, 0.18, 2.6, 42), stack(sp, 0.75, 0.18, 2.6, 36)];
    const o = { base: pal[0], bricks: v % 2 === 0, corrugated: v % 2 === 1, windows: { rows: [6], w: 4, h: 5, gap: 2, margin: 2, glass: '#4f7192' } };
    const face = (side) => W(Object.assign({}, o, { door: doorOpt(door === side ? side : 'N', { w: 8, h: 9, color: '#e0b02a' }) }));
    sp.box(0.06, 0.34, 1.9, 0.9, 0, 16, { left: face('L'), right: face('R') });
    for (let k = 0; k < 2; k++) {
      const y0 = 0.34 + k * 0.28;
      sp.gableX(0.06, y0, 1.9, y0 + 0.28, 16, 5, 0.02, R(pal[1], { flatMetal: true }), W({ base: pal[0], bricks: v % 2 === 0 }));
    }
    crate(sp, 1.8, 0.1);
    crate(sp, 1.62, 0.14);
    return finish(sp, { emit: emit });
  }

  /** Industrianläggning: silor, rör och en hög fabriksdel. */
  function indM3(door, v) {
    const { mk, yard, finish } = h();
    const pal = FAC[(v + 1) % FAC.length];
    const sp = mk(2, 1, 76);
    yard(sp, 'concrete');
    sp.shadow(0.05, 0.08, 1.95, 0.95, 34);
    const emit = [stack(sp, 0.22, 0.2, 2.4, 56), stack(sp, 0.55, 0.2, 2.4, 48)];
    const o = { base: pal[0], corrugated: true, windows: { rows: [15], w: 4, h: 3, gap: 2, margin: 2 } };
    const face = (side) => W(Object.assign({}, o, { door: doorOpt(door === side ? side : 'N', { w: 8, h: 10, color: '#e0b02a' }) }));
    const silo = (t, hh, px, py, top) => (top ? Px.shadeD(Px.hex(Px.MODE.snow ? '#eef3f8' : '#d9dcdf'), 1.05, px, py) : Px.shadeD(Px.hex('#cfd3d6'), (1.08 - (t + 1) * 0.22) * (Math.floor(hh * 24) % 6 === 0 ? 0.85 : 1), px, py));
    for (const sx of [1.1, 1.42, 1.74]) sp.cylinder(sx, 0.24, 4, 0, 32, silo);
    sp.line3([0.9, 0.28, 24], [1.74, 0.28, 34], Px.col('#5b6168'));
    sp.line3([0.9, 0.3, 23], [1.74, 0.3, 33], Px.col('#8a9096'));
    sp.box(0.05, 0.42, 1.0, 0.95, 0, 26, { left: door === 'L' ? W(o) : face('L'), right: W(o), top: Px.flatRoof('#6f7880', '#aab3bb') });
    sp.box(1.0, 0.5, 1.95, 0.95, 0, 15, { left: face('L'), right: face('R'), top: Px.flatRoof('#7f8890', '#b3bcc4') });
    sp.box(1.2, 0.6, 1.45, 0.78, 15, 19, { left: W({ base: '#c8cbd0' }), right: W({ base: '#c8cbd0' }), top: snowTop('#e4e6ea') });
    return finish(sp, { emit: emit });
  }

  const MERGED = {
    res: { 2: resM2, 3: resM3, 4: resM4 },
    com: { 2: comM2, 3: comM3 },
    off: { 2: offM2, 3: offM3 },
    ind: { 2: indM2, 3: indM3 }
  };

  /* ======================= RUINER ======================= */
  /** Förkolnad ruin i valfritt fotavtryck: svart mark, söndriga väggar, brända bjälkar och glöd. */
  function ruin(w, hh, v) {
    const { mk, finish } = h();
    const M = Px.MODE;
    const big = Math.max(w, hh);
    const top = 14 + big * 5;
    const sp = mk(w, hh, top + 14);
    sp.flat(0.04, 0.04, w - 0.04, hh - 0.04, 0, (s, t, lx, ly, px, py) => {
      const k = H2(px, py, 70 + v);
      if (M.snow && k > 0.42) return Px.snowAt(0.94, px, py);
      if (k < 0.05 && !M.snow) return Px.col('#ff8a3d');
      return Px.shadeD(Px.hex(k < 0.35 ? '#4a423c' : '#2c2725'), k > 0.9 ? 1.35 : 1, px, py);
    });
    // Förkolnade väggrester med ojämn överkant
    const wall = (seed, max) => (s, t, len, H, px, py, side) => {
      const jag = max * (0.35 + 0.65 * H2(Math.floor(s / 2.5), seed, 5)) - H2(Math.floor(s), seed, 6) * 2.5;
      if (t > jag) return null;
      const hole = H2(Math.floor(s / 4), Math.floor(t / 5), seed) < 0.16 && t > 3;
      if (hole) return Px.col('#120f0e', L[side]);
      const brick = Math.floor(t) % 3 === 0 || (Math.floor(s) + (Math.floor(t / 3) % 2) * 2) % 4 === 0;
      if (M.snow && t > jag - 1.1) return Px.col('#eef3f8', L[side]);
      return Px.shadeD(Px.hex(t < max * 0.3 ? '#6a4a3c' : '#3b322e'), L[side] * (brick ? 0.82 : 1.1), px, py);
    };
    const a = 0.16;
    const x1 = w - 0.16;
    const y1 = hh - 0.16;
    // Bakre väggar (insidan syns)
    sp.wallL(a, x1, a, 0, top, wall(11 + v, top));
    sp.wallR(a, y1, a, 0, top * 0.8, wall(23 + v, top * 0.8));
    // Nedfallna bjälkar
    const beam = (p, q) => {
      sp.line3(p, q, Px.col('#171312'));
      sp.line3([p[0], p[1], p[2] + 1], [q[0], q[1], q[2] + 1], Px.col(M.snow ? '#dfe7ef' : '#4d3a2e'));
    };
    for (let k = 0; k < 2 + big; k++) {
      const u = a + H2(k, v, 31) * (x1 - a);
      const q = a + H2(v, k, 32) * (y1 - a);
      beam([u, q, 0], [BM.clamp(u + 0.35, a, x1), BM.clamp(q - 0.3, a, y1), 5 + H2(k, 3, v) * top * 0.45]);
    }
    // Rasmassor
    for (let k = 0; k < 5 * w * hh; k++) {
      const u = 0.2 + H2(k, 41, v) * (w - 0.45);
      const q = 0.2 + H2(41, k, v) * (hh - 0.45);
      const z = 1 + H2(k, k, v) * 2.4;
      const c = ['#544a44', '#6a4a3c', '#37302c'][k % 3];
      sp.box(u, q, u + 0.1, q + 0.1, 0, z, { left: Px.solid(c, 0.95), right: Px.solid(c, 0.65), top: snowTop(c, 1.15) });
    }
    // Låga rester av de främre väggarna
    sp.wallL(a, x1, y1, 0, top * 0.36, wall(37 + v, top * 0.36));
    sp.wallR(a, y1, x1, 0, top * 0.3, wall(53 + v, top * 0.3));
    const c = sp.p(w / 2, hh / 2, 6);
    return finish(sp, { emit: [[c[0], c[1], 'smoke']] });
  }

  /* ======================= DEKORATIONER & STATYER ======================= */
  function pedestal(sp, x, y, r, z) {
    const st = (f) => ({ left: W({ base: '#b9b2a4' }), right: W({ base: '#b9b2a4' }), top: snowTop('#d9d3c6', f) });
    sp.box(x - r - 0.06, y - r - 0.06, x + r + 0.06, y + r + 0.06, 0, 2, st(1));
    sp.box(x - r, y - r, x + r, y + r, 2, z, st(1.05));
    // Mässingsplatta
    const p = sp.p(x - r / 2, y + r, z / 2 + 1);
    for (let k = 0; k < 3; k++) sp.buf.set(p[0] + k, p[1] + Math.floor(k / 2), Px.col('#e0b030'));
  }

  /** Staty i pixlar på höjden z. kind: 'king' (krona och spira), 'mayor' (hatt och ämbetskedja). */
  function figure(sp, x, y, z, kind) {
    const c = sp.p(x, y, z);
    const X0 = Math.round(c[0]);
    const Y0 = Math.round(c[1]);
    const king = kind === 'king';
    const mid = Px.col(king ? '#4f9a84' : '#e8b93a');
    const lit = Px.col(king ? '#86c9b2' : '#ffe58a');
    const dark = Px.col(king ? '#2f6658' : '#a87a18');
    const set = (dx, dy, col) => sp.buf.set(X0 + dx, Y0 - dy, col);
    const row = (t, wd) => {
      for (let dx = -wd; dx <= wd; dx++) set(dx, t, dx < 0 ? lit : dx > 0 ? dark : mid);
    };
    if (king) {
      // Fotsid mantel, smal midja och breda axlar
      [3, 3, 3, 2, 2, 2, 1, 1, 2, 2, 2].forEach((wd, t) => row(t, wd));
      for (let t = 1; t < 7; t++) set(0, t, dark);
    } else {
      // Två ben, rock och breda axlar
      for (let t = 0; t < 4; t++) {
        set(-1, t, lit);
        set(1, t, dark);
      }
      [2, 2, 1, 1, 2, 2, 2].forEach((wd, k) => row(4 + k, wd));
    }
    // Hals och huvud
    set(0, 11, dark);
    for (let t = 12; t < 15; t++) row(t, 1);
    if (king) {
      for (const [dx, t] of [[-1, 15], [0, 15], [1, 15], [-1, 16], [1, 16], [0, 17]]) set(dx, t, Px.col('#ffd23f'));
      // Arm och spira
      set(3, 8, mid);
      for (let t = 0; t < 14; t++) set(4, t, Px.col('#caa23a'));
      set(4, 14, Px.col('#ffe58a'));
      set(4, 15, Px.col('#c8312c'));
    } else {
      row(15, 2);
      row(16, 1);
      row(17, 1);
      // Ämbetskedja och utsträckt arm
      for (const [dx, t] of [[-1, 9], [0, 8], [1, 9]]) set(dx, t, Px.col('#c8312c'));
      for (const [dx, t] of [[3, 10], [4, 11], [5, 12]]) set(dx, t, mid);
    }
    if (Px.MODE.snow) for (let dx = -1; dx <= 1; dx++) set(dx, 18, Px.col('#f4f8fc'));
  }

  function statue(kind) {
    const { mk, yard, finish, bush } = h();
    const sp = mk(1, 1, 46);
    yard(sp, 'paved');
    X().flowerBed(sp, 0.1, 0.1, 0.9, 0.24, kind === 'king' ? 61 : 67);
    pedestal(sp, 0.5, 0.5, 0.17, 12);
    figure(sp, 0.5, 0.5, 12, kind);
    X().flowerBed(sp, 0.1, 0.78, 0.9, 0.92, kind === 'king' ? 63 : 69);
    bush(sp, 0.12, 0.5, 1.8, '#3f8a3a');
    bush(sp, 0.88, 0.5, 1.8, '#3f8a3a');
    return finish(sp);
  }

  function blomster() {
    const { mk, yard, finish, bush } = h();
    const sp = mk(1, 1, 20);
    yard(sp, 'grass');
    X().path(sp, 0.44, 0.03, 0.56, 0.97);
    X().flowerBed(sp, 0.08, 0.08, 0.4, 0.46, 71);
    X().flowerBed(sp, 0.6, 0.08, 0.92, 0.46, 73);
    X().flowerBed(sp, 0.08, 0.54, 0.4, 0.92, 79);
    X().flowerBed(sp, 0.6, 0.54, 0.92, 0.92, 83);
    bush(sp, 0.24, 0.27, 2, '#4c9a40');
    bush(sp, 0.76, 0.73, 2, '#4c9a40');
    return finish(sp);
  }

  function bankhorna() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 32);
    yard(sp, 'grass');
    X().path(sp, 0.03, 0.4, 0.97, 0.66);
    X().tree(sp, 0.22, 0.2, 0.9, 91);
    X().tree(sp, 0.74, 0.2, 0.9, 93);
    X().bench(sp, 0.18, 0.44, true);
    X().bench(sp, 0.6, 0.44, true);
    X().lamp(sp, 0.5, 0.36, 12);
    X().flowerBed(sp, 0.12, 0.76, 0.88, 0.92, 95);
    return finish(sp);
  }

  function stadstorg() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 52);
    yard(sp, 'paved');
    // Stenläggning i cirkelmönster runt statyn
    sp.flat(0.3, 0.3, 1.7, 1.7, 0.2, (s, t, lx, ly, px, py) => {
      const d = Math.hypot(s - lx / 2, t - ly / 2);
      if (d > lx / 2) return null;
      if (M.snow && H2(px, py, 97) > 0.3) return Px.snowAt(0.95, px, py);
      return Px.shadeD(Px.hex(Math.floor(d / 2.2) % 2 ? '#a8604a' : '#d9cfba'), H2(px, py, 99) < 0.12 ? 0.9 : 1, px, py);
    });
    X().tree(sp, 1.8, 0.2, 0.95, 103);
    X().flowerBed(sp, 0.6, 0.1, 1.4, 0.26, 107);
    X().bench(sp, 0.35, 0.62, false);
    X().lamp(sp, 0.35, 1.4, 12);
    pedestal(sp, 1, 1, 0.2, 14);
    figure(sp, 1, 1, 14, 'king');
    X().lamp(sp, 1.65, 0.62, 12);
    X().bench(sp, 1.62, 1.1, false);
    X().bench(sp, 0.9, 1.66, true);
    X().tree(sp, 0.22, 1.8, 0.9, 109);
    X().flowerBed(sp, 1.4, 1.74, 1.86, 1.9, 113);
    return finish(sp);
  }

  /* ======================= SKRIDSKOBANA ======================= */
  /** open = true: spolad is med belysning (vinter). open = false: tömd grusplan med stängd grind. */
  function isbana(open) {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 34);
    yard(sp, open ? 'paved' : 'gravel');
    const a = 0.2;
    const x1 = 1.8;
    const y0 = 0.5;
    const y1 = 1.8;
    const boards = (gate) => (s, t, len, H, px, py, side) => {
      const mid = Math.abs(s - len / 2);
      if (gate && mid < 3.2) {
        // Grind: öppen på vintern, annars stängd med kedja och hänglås
        if (open) return null;
        if (mid < 0.8 && t > 1 && t < 3) return Px.col('#ffd23f');
        if (Math.abs(t - 2) < 0.6) return Px.col('#2a2a2a');
        return Px.col(Math.floor(s) % 2 ? '#c8312c' : '#8f2a22', L[side]);
      }
      if (t > H - 1) return Px.col(M.snow ? '#eef3f8' : '#8a5a34', L[side]);
      if (t < 1.2) return Px.col(open ? '#e8c33a' : '#7a5a3c', L[side]);
      return Px.col(open ? (Math.floor(s) % 5 === 0 ? '#cfd6dc' : '#f4f6f8') : Math.floor(s) % 3 === 0 ? '#7a5230' : '#a3713f', L[side]);
    };
    // Värmestuga
    const hut = W({ base: '#a63a2c', planks: true, trim: '#f3efe4', windows: { rows: [2.5], w: 3, h: 3, gap: 3, margin: 3, glass: open ? '#ffd978' : '#3a4450' }, door: { at: 2, w: 3, h: 6, color: open ? '#f3efe4' : '#4a3424', side: 'L' } });
    sp.box(0.5, 0.06, 1.3, 0.36, 0, 8, { left: hut, right: hut });
    sp.gableX(0.5, 0.06, 1.3, 0.36, 8, 4, 0.04, R('#3c3e48'), W({ base: '#a63a2c', planks: true }));
    // Bakre sarg, sedan isen eller gruset
    sp.wallL(a, x1, y0, 0, 4, boards(false));
    sp.wallR(y0, y1, a, 0, 4, boards(false));
    sp.flat(a, y0, x1, y1, 0.3, (s, t, lx, ly, px, py) => {
      // Rundade hörn
      const cx = Math.max(0, Math.abs(s - lx / 2) - (lx / 2 - 5));
      const cy = Math.max(0, Math.abs(t - ly / 2) - (ly / 2 - 5));
      if (Math.hypot(cx, cy) > 5) return null;
      if (open) {
        const gloss = (px * 2 + py * 3) % 17 < 2 ? 1.12 : 1;
        if (Math.abs(s - lx / 2) < 0.5) return Px.col('#e0685e');
        if (H2(Math.floor(px / 3), py, 121) < 0.07) return Px.col('#ffffff');
        return Px.shadeD(Px.hex('#b5dcf2'), gloss, px, py);
      }
      if (M.snow && H2(px, py, 123) > 0.3) return Px.snowAt(0.95, px, py);
      return Px.shadeD(Px.hex('#8d8a84'), H2(px, py, 125) < 0.18 ? 0.86 : H2(px, py, 126) > 0.93 ? 1.14 : 1, px, py);
    });
    // Främre sarg med grind mot gatan
    sp.wallL(a, x1, y1, 0, 4, boards(true));
    sp.wallR(y0, y1, x1, 0, 4, boards(false));
    // Belysning: stolpar med ljusslinga, tänd bara när banan är öppen
    const posts = [
      [a, y0],
      [x1, y0],
      [x1, y1],
      [a, y1]
    ];
    for (const [u, v] of posts) {
      sp.line3([u, v, 0], [u, v, 16], Px.col('#4a4f56'));
      const c = sp.p(u, v, 17);
      for (const dx of [-1, 0, 1]) sp.buf.set(c[0] + dx, c[1], Px.col(open ? '#fff1b0' : '#6b7078'));
    }
    if (open) {
      const bulbs = ['#ffd23f', '#ff7aa8', '#8fe0ff'];
      posts.forEach(([u, v], i) => {
        const [u2, v2] = posts[(i + 1) % 4];
        for (let k = 1; k < 9; k++) {
          const f = k / 9;
          const c = sp.p(u + (u2 - u) * f, v + (v2 - v) * f, 16 - Math.sin(f * Math.PI) * 3);
          sp.buf.set(c[0], c[1], Px.col(k % 2 ? bulbs[(k + i) % 3] : '#4a4f56'));
        }
      });
    }
    return finish(sp, open ? { fx: 'ice', area: [a + 0.14, y0 + 0.14, x1 - 0.14, y1 - 0.14] } : {});
  }

  BM.CitySprites = {
    /** Antal utseenden för varje sammanslagen byggnad. */
    MERGED_LOOKS: 4,
    parts: { doorOpt, walkway, canopy },
    build(add) {
      for (const type in MERGED)
        for (const level in MERGED[type]) for (const door of ['L', 'R', 'N']) for (let v = 0; v < this.MERGED_LOOKS; v++) add(type + '_m' + level + door + '_' + v, MERGED[type][level](door, v));
      for (let v = 0; v < 2; v++) {
        add('ruin_1x1_' + v, ruin(1, 1, v));
        add('ruin_2x1_' + v, ruin(2, 1, v));
        add('ruin_2x2_' + v, ruin(2, 2, v));
        add('ruin_3x3_' + v, ruin(3, 3, v));
        // Storarenan och hockeyarenan (4×4) kan också brinna ned
        add('ruin_4x4_' + v, ruin(4, 4, v));
      }
      add('constr_2x1', BM.BuildingSprites.construction(2, 1));
      add('kungastaty_1_0', statue('king'));
      add('borgstaty_1_0', statue('mayor'));
      add('blomster_1_0', blomster());
      add('bankhorna_1_0', bankhorna());
      add('stadstorg_1_0', stadstorg());
      add('isbana_1_0', isbana(true));
      add('isbana_closed', isbana(false));
    }
  };
})();
