/* Borgmästaren – pixel art för hi-tech-industri: glasfasader, solpaneler och gröna innergårdar (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const Px = BM.Px;
  const L = Px.LIGHT;
  const W = Px.wall;
  const H2 = BM.hash2;

  const h = () => BM.BuildingSprites.helpers;
  const X = () => BM.ExtraSprites.parts;
  const { block, solid, shrub, rail, snowTop } = BM.ZoneSprites.parts;
  const { doorOpt, walkway, canopy } = BM.CitySprites.parts;

  const WHITE = '#f2f5f7';
  const TEAL = '#2fb8ae';
  const DOOR = { at: 'mid', w: 4, h: 5, color: '#24414c', side: 'L' };
  const glass = (hex, grid) => W({ base: hex || '#62b4cc', glassGrid: grid || WHITE });
  const roof = (hex) => Px.flatRoof(hex || '#8d959d', WHITE, 1);

  /* ---------------- Gemensamma delar ---------------- */
  /** Gräs på tak och innergårdar som följer årstiden. */
  function lawn() {
    const s = Px.MODE.season;
    return s === 'winter' ? '#879660' : s === 'autumn' ? '#95a94b' : '#6fb04e';
  }
  const greenRoof = () => Px.flatRoof(lawn(), WHITE, 1);

  /** Lutande solpaneler i n rader på höjden z. */
  function solar(sp, x0, y0, x1, y1, z, n) {
    const step = (y1 - y0) / n;
    for (let k = 0; k < n; k++) {
      const y = y0 + k * step;
      const P = sp.p(x0, y, z + 3);
      sp.buf.face(P, sp.sub(sp.p(x1, y, z + 3), P), sp.sub(sp.p(x0, y + step * 0.78, z + 0.4), P), (u, v, px, py) => {
        if (Px.MODE.snow && H2(px, py, 2) < 0.45) return Px.col('#e9eff6');
        if (u < 0.03 || u > 0.97 || v > 0.9) return Px.col('#c9d2da');
        return Px.col(Math.floor(u * (x1 - x0) * 10) % 2 ? '#26467e' : '#3d68ad');
      });
    }
  }

  /** Halvklot, till exempel kupoler och observatorier. col(dx, dy, k, px, py) ger färgen och k går från 0 (botten) till 1. */
  function dome(sp, x, y, r, z, col) {
    for (let k = 0; k <= r; k++) {
      const rr = r * Math.sqrt(1 - (k / r) * (k / r));
      const c = sp.p(x, y, z + k);
      sp.buf.ellipse(c[0] + 0.5, c[1] + 0.5, Math.max(0.6, rr + 0.5), Math.max(0.4, rr / 2 + 0.5), (dx, dy, px, py) => col(dx, dy, k / r, px, py));
    }
  }
  /** Glaskupol med ljusa spröjsar. */
  const glassDome = (hex) => (dx, dy, k, px, py) => {
    if (Px.MODE.snow && k > 0.6) return Px.snowAt(1 - dx * 0.2, px, py);
    const lon = (Math.asin(BM.clamp(dx, -1, 1)) + 1.6) * 2.2;
    if (Math.abs(lon - Math.round(lon)) < 0.12 || Math.abs(k * 3 - Math.round(k * 3)) < 0.1) return Px.col('#f4fbfc', 1.02 - dx * 0.12);
    return Px.glass(Px.shadeD(Px.hex(hex), 1.2 - dx * 0.3, px, py));
  };
  const whiteDome = (dx, dy, k, px, py) => (Px.MODE.snow && k > 0.4 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex('#e8edf1'), 1.12 - dx * 0.25 - dy * 0.1, px, py));

  /** Parabol på ett kort stativ. */
  function dish(sp, x, y, z) {
    sp.line3([x, y, z], [x, y, z + 3], Px.col('#7c858e'));
    const c = sp.p(x, y, z + 5);
    sp.buf.ellipse(c[0] - 0.5, c[1], 3.2, 3.4, (dx, dy) => Px.col(dx * dx + dy * dy < 0.12 ? '#6b747d' : '#f4f7f9', 1.02 - dx * 0.16 - dy * 0.06));
  }

  /** Fasad med fönsterband mellan vita bjälklag. */
  function bands(o) {
    const g = Px.hex(o.glass || '#5aa9c4');
    const hi = Px.hex('#b4e6f0');
    const f = o.floor || 6;
    return (s, t, len, H, px, py, side) => {
      if (o.door && side === 'L' && t < 5 && Math.abs(s - len / 2) < 2.2) return Px.col(Math.abs(s - len / 2) < 0.5 ? '#9fd8e4' : '#24414c', L[side]);
      const k = Math.floor(t) % f;
      if (k < 2 || t > H - 1) return Px.col(o.base || WHITE, L[side] * (k === 0 ? 0.94 : 1));
      if (Math.floor(s) % 5 === 0) return Px.col('#dfe7ec', L[side]);
      return Px.glass(Px.col((Math.floor(s) + Math.floor(t)) % 11 < 2 ? hi : g, L[side] * (k === f - 1 ? 0.86 : 1.02)));
    };
  }

  /* ======================= NIVÅ 1: UTVECKLINGSLABB ======================= */
  /** Glaskub på vit sockel med solpaneler. */
  function glaskub() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 34);
    yard(sp, 'grass');
    X().path(sp, 0.42, 0.8, 0.6, 0.98, '#d5dade');
    sp.shadow(0.14, 0.16, 0.86, 0.82, 20);
    block(sp, 0.14, 0.16, 0.86, 0.82, 0, 5, { base: WHITE, door: DOOR });
    block(sp, 0.14, 0.16, 0.86, 0.82, 5, 17, glass('#58b6c6'), roof());
    solar(sp, 0.22, 0.24, 0.78, 0.74, 17, 2);
    for (const x of [0.16, 0.3, 0.76, 0.9]) shrub(sp, x, 0.93, 0, 1.8);
    return finish(sp);
  }

  /** Runt labb med glasband och vit kupol. */
  function rundlabb() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 34);
    yard(sp, 'grass');
    X().path(sp, 0.42, 0.74, 0.58, 0.98, '#d5dade');
    sp.shadow(0.2, 0.2, 0.8, 0.8, 16);
    shrub(sp, 0.14, 0.2, 0, 2.6);
    const top = 12;
    sp.cylinder(0.5, 0.48, 11, 0, top, (t, hh, px, py, tp) => {
      if (tp) return Px.MODE.snow ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#dfe5e9'), 1, px, py);
      const z = hh * top;
      const f = 1.1 - (t + 1) * 0.2;
      if (z < 5 && Math.abs(t + 0.15) < 0.16) return Px.col('#24414c');
      if (z > 5 && z < 9) return Px.col(Math.floor((Math.asin(BM.clamp(t, -1, 1)) + 1.6) * 7) % 3 === 0 ? WHITE : '#5fc0cc', f);
      return Px.col(z > 11 ? TEAL : WHITE, f);
    });
    dome(sp, 0.5, 0.48, 8, top, glassDome('#4fb8c4'));
    shrub(sp, 0.9, 0.62, 0, 2);
    return finish(sp);
  }

  /** Labb i trä och glas med sedumtak. */
  function tralabb() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 30);
    yard(sp, 'grass');
    sp.shadow(0.1, 0.18, 0.9, 0.82, 18);
    const g = glass('#6cbccb', '#f5ead6');
    const slats = (s, t, len, H, px, py, side) => (s < len * 0.42 ? Px.shadeD(Px.hex('#c08a58'), L[side] * (Math.floor(s) % 2 ? 1.06 : 0.84), px, py) : g(s, t, len, H, px, py, side));
    block(sp, 0.1, 0.18, 0.9, 0.82, 0, 12, slats);
    solid(sp, 0.07, 0.15, 0.93, 0.86, 12, 13.2, '#e9dfcd');
    sp.flat(0.12, 0.2, 0.88, 0.81, 13.2, greenRoof());
    block(sp, 0.52, 0.34, 0.76, 0.6, 13.2, 16, glass('#9fe0ea'), snowTop('#c4eef2'));
    for (const [x, y] of [[0.22, 0.34], [0.3, 0.66]]) shrub(sp, x, y, 13, 1.6);
    X().tree(sp, 0.94, 0.95, 0.5, 21);
    return finish(sp);
  }

  /** Staplade moduler med terrass. */
  function modullabb() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 36);
    yard(sp, 'paved');
    sp.shadow(0.1, 0.14, 0.9, 0.82, 22);
    block(sp, 0.1, 0.14, 0.9, 0.82, 0, 9, { base: WHITE, windows: { rows: [2], w: 4, h: 5, gap: 1.2, margin: 1.2, glass: '#4fa6bd', frame: '#cfe9ec' }, door: { at: 9, w: 3, h: 6, color: TEAL, side: 'L' } }, Px.flatRoof('#c49a6a', WHITE, 1));
    rail(sp, 0.1, 0.14, 0.9, 0.82, 9, '#bfe4e2');
    block(sp, 0.1, 0.14, 0.58, 0.66, 9, 18, { base: TEAL, corrugated: true, windows: { rows: [2], w: 5, h: 4.6, gap: 1, margin: 1, glass: '#d4f4f2', frame: WHITE } }, roof('#7f8890'));
    solar(sp, 0.14, 0.2, 0.54, 0.6, 18, 2);
    shrub(sp, 0.74, 0.34, 9, 1.9);
    shrub(sp, 0.8, 0.66, 9, 1.6);
    return finish(sp);
  }

  /** Vitt labb med växthus för odlingsförsök. */
  function vaxthuslabb() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 30);
    yard(sp, 'grass');
    sp.shadow(0.08, 0.14, 0.92, 0.5, 16);
    block(sp, 0.1, 0.12, 0.9, 0.46, 0, 14, { base: WHITE, windows: { rows: [8], w: 4, h: 3.6, gap: 1.2, margin: 1.2, glass: '#4fa6bd' }, band: { z: 12, h: 1, color: TEAL } }, roof());
    dish(sp, 0.26, 0.3, 14);
    const pane = (s, t, len, H, px, py, side) => {
      if (Math.floor(s) % 4 === 0 || t > H - 1) return Px.col('#f4fafa', L[side]);
      return t < 3.4 && H2(Math.floor(s), Math.floor(t), 7) < 0.6 ? Px.col('#58a64a', L[side] + 0.1) : Px.col('#a9e2dd', L[side] + 0.06);
    };
    block(sp, 0.16, 0.5, 0.86, 0.86, 0, 6, pane);
    sp.gableX(0.16, 0.5, 0.86, 0.86, 6, 5, 0.01, Px.MODE.snow ? Px.roof('#d5ece8', { flatMetal: true }) : (u, v, len, px, py) => Px.col((px + py) % 4 === 0 ? '#f4fafa' : v > 0.55 && H2(px, py, 4) < 0.35 ? '#8fcf86' : '#b9eae6'), pane);
    return finish(sp);
  }

  /* ======================= NIVÅ 2: TEKNIKCENTER ======================= */
  /** Två glasvolymer i olika höjd. */
  function dubbelvolym() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 52);
    yard(sp, 'grass');
    sp.shadow(0.08, 0.1, 0.92, 0.9, 32);
    block(sp, 0.08, 0.1, 0.6, 0.7, 0, 34, glass('#4e9fc0'), roof());
    solar(sp, 0.13, 0.16, 0.55, 0.64, 34, 3);
    block(sp, 0.42, 0.36, 0.92, 0.88, 0, 20, bands({ door: true }), greenRoof());
    for (const [x, y] of [[0.56, 0.5], [0.78, 0.6], [0.6, 0.78]]) shrub(sp, x, y, 20, 1.8);
    rail(sp, 0.42, 0.36, 0.92, 0.88, 20, '#d4ecee');
    shrub(sp, 0.16, 0.84, 0, 2.4);
    X().tree(sp, 0.24, 0.94, 0.5, 23);
    return finish(sp);
  }

  /** Vinkelhus kring en innergård med träd. */
  function innergard() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 44);
    yard(sp, 'grass');
    sp.shadow(0.06, 0.06, 0.92, 0.5, 26);
    const w = bands({ glass: '#57b5b8' });
    block(sp, 0.06, 0.06, 0.94, 0.42, 0, 26, w, roof());
    solar(sp, 0.12, 0.1, 0.88, 0.38, 26, 2);
    block(sp, 0.06, 0.42, 0.4, 0.94, 0, 20, w, greenRoof());
    shrub(sp, 0.22, 0.56, 20, 1.7);
    shrub(sp, 0.24, 0.8, 20, 1.7);
    // Innergården
    sp.flat(0.44, 0.46, 0.94, 0.94, 0.2, (s, t, lx, ly, px, py) => (Px.MODE.snow ? Px.snowAt(0.97, px, py) : Math.abs(s - t) < 1.4 ? Px.col('#dde2e5') : Px.shadeD(Px.hex(lawn()), H2(px, py, 5) < 0.12 ? 0.9 : 1.06, px, py)));
    X().tree(sp, 0.82, 0.56, 0.6, 25);
    X().bench(sp, 0.5, 0.82, true);
    return finish(sp);
  }

  /** Runt glastorn med låg flygel och parabol. */
  function cylindercenter() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 54);
    yard(sp, 'paved');
    sp.shadow(0.1, 0.1, 0.9, 0.86, 30);
    block(sp, 0.38, 0.1, 0.94, 0.6, 0, 15, { base: WHITE, windows: { rows: [2, 8.5], w: 5, h: 4, gap: 1, margin: 1.2, glass: '#4fa6bd' } }, roof());
    dish(sp, 0.76, 0.3, 15);
    const top = 36;
    sp.cylinder(0.38, 0.62, 8.6, 0, top, (t, hh, px, py, tp) => {
      if (tp) return Px.MODE.snow ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex(lawn()), t * t + hh * hh > 0.7 ? 1.9 : 1, px, py);
      const z = Math.floor(hh * top);
      const f = 1.16 - (t + 1) * 0.25;
      if (z < 5) return Math.abs(t) < 0.25 ? Px.col('#24414c') : Px.col(WHITE, f);
      if ((z - 5) % 6 === 0) return Px.col(WHITE, f);
      return Px.shadeD(Px.hex((px + z) % 8 < 2 ? '#a6e6ea' : '#4fb0bf'), f, px, py);
    });
    shrub(sp, 0.34, 0.56, top, 1.6);
    shrub(sp, 0.46, 0.66, top, 1.6);
    shrub(sp, 0.84, 0.86, 0, 2.2);
    return finish(sp);
  }

  /** Vitt hus med snedställda lameller och grön vägg. */
  function lamellcenter() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 48);
    yard(sp, 'grass');
    sp.shadow(0.1, 0.12, 0.9, 0.86, 30);
    const fins = (s, t, len, H, px, py, side) => {
      if (t < 5) return Math.abs(s - len / 2) < 2 ? Px.col('#24414c', L[side]) : Px.col('#cfd8dd', L[side]);
      if (t > H - 1.2) return Px.col(WHITE, L[side]);
      return Px.col((Math.floor(s + t * 0.5) % 4 < 2) ? WHITE : '#3f9fb0', L[side] * ((Math.floor(s + t * 0.5) % 4) === 1 ? 0.9 : 1));
    };
    const leaf = Px.MODE.season === 'winter' ? '#7d8a52' : Px.MODE.season === 'autumn' ? '#b08a3c' : '#57a447';
    const green = (s, t, len, H, px, py, side) => {
      if (s < 1.2 || s > len - 1.2 || t < 3 || t > H - 2) return Px.col(WHITE, L[side]);
      return Px.shadeD(Px.hex(leaf), L[side] * (H2(px, py, 12) < 0.3 ? 0.85 : 1.25), px, py);
    };
    sp.box(0.1, 0.12, 0.9, 0.86, 0, 30, { left: fins, right: green, top: roof() });
    solar(sp, 0.18, 0.2, 0.82, 0.78, 30, 3);
    shrub(sp, 0.2, 0.95, 0, 1.8);
    shrub(sp, 0.8, 0.95, 0, 1.8);
    return finish(sp);
  }

  /** Datacenter med ljusslingor i fasaden och kylare på taket. */
  function datacenter() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 44);
    yard(sp, 'paved');
    sp.shadow(0.06, 0.1, 0.94, 0.88, 26);
    const lights = [];
    const wall = (s, t, len, H, px, py, side) => {
      if (t < 5 && side === 'L' && Math.abs(s - len / 2) < 2.2) return Px.col('#9fe8ea', L[side]);
      if (t > H - 2) return Px.col('#e6ecf0', L[side]);
      const k = Math.floor(s) % 6;
      if (k === 3 && t > 4) {
        const on = H2(Math.floor(s / 6), Math.floor(t / 2), side === 'L' ? 3 : 5) < 0.75;
        return Px.col(on ? '#5ff0e0' : '#2a7f86', side === 'L' ? 1 : 0.85);
      }
      return Px.shadeD(Px.hex('#3a4954'), L[side] * (k === 0 ? 0.8 : 1.12), px, py);
    };
    block(sp, 0.06, 0.1, 0.94, 0.88, 0, 24, wall, roof('#9aa5ad'));
    for (const x of [0.16, 0.42, 0.68]) {
      solid(sp, x, 0.2, x + 0.18, 0.42, 24, 27, '#dfe6ea');
      const c = sp.p(x + 0.09, 0.31, 27);
      sp.buf.ellipse(c[0] + 0.5, c[1] + 0.5, 2.6, 1.4, (dx, dy) => Px.col(dx * dx + dy * dy < 0.25 ? '#8b959d' : '#4d5963'));
    }
    solar(sp, 0.14, 0.52, 0.86, 0.82, 24, 2);
    const led = sp.p(0.94, 0.88, 22);
    lights.push([Math.round(led[0]), Math.round(led[1]), '#5ff0e0']);
    return finish(sp, { lights: lights });
  }

  /* ======================= NIVÅ 3: FORSKNINGSCAMPUS ======================= */
  /** Två glastorn med gångbro. */
  function brotorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 84);
    yard(sp, 'grass');
    sp.shadow(0.06, 0.08, 0.94, 0.92, 56);
    X().tree(sp, 0.2, 0.22, 0.6, 31);
    block(sp, 0.54, 0.06, 0.94, 0.46, 0, 60, glass('#4f9ec6'), roof());
    solar(sp, 0.58, 0.1, 0.9, 0.42, 60, 2);
    block(sp, 0.06, 0.52, 0.44, 0.94, 0, 46, bands({ glass: '#4fb3ac', door: true }), greenRoof());
    shrub(sp, 0.18, 0.64, 46, 1.9);
    shrub(sp, 0.34, 0.8, 46, 1.9);
    rail(sp, 0.06, 0.52, 0.44, 0.94, 46, '#d4ecee');
    // Gångbro mellan tornen, högt över gården
    block(sp, 0.44, 0.46, 0.72, 0.64, 29, 36, { base: WHITE, windows: { rows: [1.6], w: 2, h: 3.6, gap: 0.6, margin: 0.6, glass: TEAL } }, snowTop(WHITE));
    X().tree(sp, 0.78, 0.76, 0.6, 33);
    shrub(sp, 0.94, 0.6, 0, 1.8);
    return finish(sp);
  }

  /** Torn i terrasser med trädgård på varje avsats. */
  function terrasstorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 84);
    yard(sp, 'paved');
    sp.shadow(0.06, 0.08, 0.94, 0.94, 56);
    const tiers = [
      [0.94, 0.94, 0, 17],
      [0.8, 0.79, 17, 33],
      [0.66, 0.64, 33, 48],
      [0.5, 0.48, 48, 62]
    ];
    tiers.forEach(([x1, y1, z0, z1], i) => {
      block(sp, 0.06, 0.08, x1, y1, z0, z1, bands({ glass: i % 2 ? '#58b7c9' : '#4aa5ba', door: i === 0 }), i === 3 ? roof() : greenRoof());
      if (i === 3) return;
      for (const t of [0.2, 0.5, 0.86]) {
        shrub(sp, 0.06 + (x1 - 0.1) * t, y1 - 0.06, z1, 1.7);
        if (t < 0.8) shrub(sp, x1 - 0.06, 0.1 + (y1 - 0.14) * t, z1, 1.5);
      }
    });
    solar(sp, 0.1, 0.12, 0.46, 0.44, 62, 2);
    return finish(sp);
  }

  /** Vitt forskningstorn med observatorium på taket. */
  function observatorium() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 84);
    yard(sp, 'grass');
    sp.shadow(0.1, 0.12, 0.88, 0.88, 56);
    block(sp, 0.08, 0.1, 0.92, 0.9, 0, 10, { base: '#dfe6ea', windows: { rows: [2.5], w: 5, h: 5, gap: 1, margin: 1.4, glass: '#4fa6bd' }, door: DOOR }, greenRoof());
    for (const [x, y] of [[0.14, 0.86], [0.88, 0.84], [0.88, 0.2]]) shrub(sp, x, y, 10, 1.6);
    const strip = (s, t, len, H, px, py, side) => {
      const m = Math.abs(s - len / 2);
      if (m < 2.6) return Px.col(Math.floor(t) % 5 === 0 ? WHITE : (Math.floor(s) + Math.floor(t)) % 7 < 2 ? '#b4ecee' : '#43a9b4', L[side]);
      return Px.shadeD(Px.hex(WHITE), L[side] * (Math.floor(t) % 10 === 0 ? 0.9 : 1), px, py);
    };
    block(sp, 0.18, 0.2, 0.82, 0.8, 10, 54, strip, roof());
    sp.cylinder(0.5, 0.5, 7, 54, 58, (t, hh, px, py, tp) => (tp ? null : Px.col(TEAL, 1.1 - (t + 1) * 0.2)));
    dome(sp, 0.5, 0.5, 7, 58, (dx, dy, k, px, py) => (Math.abs(dx + 0.15) < 0.16 && dy > -0.4 ? Px.col('#24343f') : whiteDome(dx, dy, k, px, py)));
    return finish(sp);
  }

  /** Torn vars fasad är klädd med solceller. */
  function solcellstorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 88);
    yard(sp, 'grass');
    sp.shadow(0.12, 0.12, 0.88, 0.88, 58);
    const pv = (s, t, len, H, px, py, side) => {
      if (t < 6) return Math.abs(s - len / 2) < 2.2 ? Px.col('#24414c', L[side]) : Px.col(WHITE, L[side]);
      const a = Math.floor(s) % 4;
      const b = Math.floor(t) % 6;
      if (a === 0 || b === 0) return Px.col('#b8c8d8', L[side]);
      return Px.col((Math.floor(s / 4) + Math.floor(t / 6)) % 3 === 0 ? '#4a7ac4' : b > 3 ? '#35609f' : '#274c86', L[side] * 1.06);
    };
    sp.box(0.12, 0.12, 0.88, 0.88, 0, 58, { left: pv, right: bands({ glass: '#57b5c9' }), top: greenRoof() });
    shrub(sp, 0.26, 0.76, 58, 1.8);
    shrub(sp, 0.78, 0.3, 58, 1.8);
    // Litet vindkraftverk med lodräta blad
    sp.line3([0.5, 0.46, 58], [0.5, 0.46, 78], Px.col('#e4eaee'));
    for (let t = 0; t < 12; t++) {
      const c = sp.p(0.5, 0.46, 64 + t);
      const r = Math.round(3.4 * Math.sin(((t + 0.5) / 12) * Math.PI));
      sp.buf.set(c[0] - r, c[1], Px.col(WHITE));
      sp.buf.set(c[0] + r, c[1], Px.col('#a9b8c2'));
    }
    shrub(sp, 0.14, 0.95, 0, 2);
    shrub(sp, 0.95, 0.5, 0, 2);
    return finish(sp);
  }

  /** Ringformat campus med en grön innergård och ett smalt glastorn i mitten. */
  function ringcampus() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 76);
    yard(sp, 'grass');
    sp.shadow(0.12, 0.14, 0.88, 0.88, 36);
    const top = 24;
    sp.cylinder(0.5, 0.5, 14, 0, top, (t, hh, px, py, tp) => {
      if (tp) {
        const d = t * t + hh * hh;
        if (d > 0.42) return Px.MODE.snow ? Px.snowAt(1, px, py) : d > 0.86 || d < 0.5 ? Px.col(WHITE) : Px.col((px * 2 + py) % 5 === 0 ? '#c9d6e0' : '#34599a');
        // Insidan av ringen: glasvägg på den bortre sidan och gräs nedanför
        if (hh < -0.12 || d > 0.34) return Px.col(px % 3 === 0 ? '#d5eef0' : '#3f94a4', 0.9);
        return Px.MODE.snow ? Px.snowAt(0.94, px, py) : Px.shadeD(Px.hex(lawn()), 0.86, px, py);
      }
      const z = Math.floor(hh * top);
      const f = 1.14 - (t + 1) * 0.24;
      if (z < 5 && Math.abs(t + 0.1) < 0.14) return Px.col('#24414c');
      if (z % 6 < 2) return Px.col(WHITE, f);
      return Px.shadeD(Px.hex((px * 2 + z) % 9 < 2 ? '#b0eaee' : '#4aa9bd'), f, px, py);
    });
    const th = 56;
    sp.cylinder(0.5, 0.52, 4.2, 14, th, (t, hh, px, py, tp) => {
      if (tp) return Px.col(TEAL, 1.1);
      const z = Math.floor(hh * th);
      return z % 5 === 0 ? Px.col(WHITE, 1.1 - (t + 1) * 0.2) : Px.shadeD(Px.hex('#62c4cc'), 1.2 - (t + 1) * 0.28, px, py);
    });
    sp.line3([0.5, 0.52, th], [0.5, 0.52, th + 11], Px.col('#dfe6ea'));
    const tip = sp.p(0.5, 0.52, th + 11);
    sp.buf.set(tip[0], tip[1], Px.col('#5ff0e0'));
    return finish(sp, { lights: [[Math.round(tip[0]), Math.round(tip[1]), '#5ff0e0']] });
  }

  /* ======================= SAMMANSLAGNA (2×1 rutor) ======================= */
  const PAL = [
    ['#4fa9c4', TEAL, '#f2f5f7'],
    ['#4fb39c', '#3f78c4', '#eef4ee'],
    ['#6f93d4', '#e0902c', '#f4f3ef'],
    ['#5b7f92', '#7bc043', '#e9eef2']
  ];

  /** Teknikpark: två labbflyglar med solceller, en glasad ljusgård och trädgård emellan. */
  function techM2(door, v) {
    const { mk, yard, finish } = h();
    const [g, accent, base] = PAL[v];
    const sp = mk(2, 1, 60);
    yard(sp, 'grass');
    walkway(sp, door, 1.94, 0.86);
    sp.shadow(0.06, 0.1, 1.94, 0.86, 34);
    const floors = bands({ glass: g, base: base, floor: 7 });
    const entry = W({ base: base, door: doorOpt('R', { w: 6, h: 7, color: '#24414c' }) });
    const wing = (x0, x1, top) => {
      const wall = (s, t, len, H, px, py, side) => {
        if (t > H - 3) return Px.col(t > H - 1.2 ? base : accent, L[side]);
        if (door === 'R' && side === 'R' && x1 > 1.5 && t < 7 && Math.abs(s - len / 2) < 3) return entry(s, t, len, H, px, py, side);
        return floors(s, t, len, H, px, py, side);
      };
      sp.box(x0, 0.1, x1, 0.82, 0, top, { left: wall, right: wall, top: roof() });
      solar(sp, x0 + 0.07, 0.16, x1 - 0.07, 0.76, top, 3);
    };
    wing(0.06, 0.74, 30);
    // Ljusgård med välvt glastak
    const atrium = W({ base: g, glassGrid: base, door: door === 'L' ? doorOpt('L', { w: 6, h: 7, color: '#24414c' }) : null });
    sp.box(0.74, 0.16, 1.26, 0.74, 0, 20, { left: atrium });
    sp.gableX(0.74, 0.16, 1.26, 0.74, 20, 6, 0.01, Px.MODE.snow ? Px.roof('#bfe6ea', { flatMetal: true }) : (a, b, len, px, py) => Px.col((px + py) % 5 === 0 ? '#f4fbfb' : '#9fe0e6'));
    wing(1.26, 1.94, 25);
    // Trädgård framför ljusgården
    for (const x of door === 'L' ? [0.78, 1.22] : [0.78, 0.92, 1.08, 1.22]) shrub(sp, x, 0.92, 0, 1.9);
    canopy(sp, door, door === 'R' ? 1.94 : 0, door === 'R' ? 0.1 : 0.64, door === 'R' ? 0.82 : 0.74, 7.5, accent);
    X().flowerBed(sp, 0.12, 0.88, 0.62, 0.96, 140 + v);
    X().flowerBed(sp, 1.36, 0.88, 1.86, 0.96, 150 + v);
    return finish(sp);
  }

  /** Innovationscentrum: högt glastorn, lång labbdel med takträdgård och en kupol. */
  function techM3(door, v) {
    const { mk, yard, finish } = h();
    const [g, accent, base] = PAL[v];
    const sp = mk(2, 1, 104);
    yard(sp, 'paved');
    walkway(sp, door, 1.94, 0.9);
    sp.shadow(0.06, 0.08, 1.94, 0.9, 66);
    const pod = W({ base: base, windows: { rows: [2], w: 6, h: 4.6, gap: 1, margin: 1.6, glass: g }, door: doorOpt(door, { w: 7, h: 6, color: '#24414c' }) });
    sp.box(0.06, 0.08, 1.94, 0.9, 0, 9, { left: pod, right: pod, top: greenRoof() });
    // Tornet
    const tower = W({ base: g, glassGrid: base });
    sp.box(0.12, 0.14, 0.8, 0.8, 9, 72, { left: tower, right: tower, top: roof() });
    sp.box(0.12, 0.8, 0.22, 0.84, 9, 72, { left: Px.solid(accent, 0.98), right: Px.solid(accent, 0.72), top: snowTop(accent) });
    solar(sp, 0.18, 0.2, 0.74, 0.74, 72, 2);
    sp.line3([0.2, 0.2, 75], [0.2, 0.2, 92], Px.col('#dfe6ea'));
    const tip = sp.p(0.2, 0.2, 92);
    sp.buf.set(tip[0], tip[1], Px.col('#5ff0e0'));
    // Gångbro och labbdel med terrasser
    sp.box(0.8, 0.36, 0.94, 0.54, 26, 32, { left: Px.solid('#cdeef0', 0.95), top: snowTop(WHITE) });
    const lab = bands({ glass: g, base: base });
    sp.box(0.94, 0.14, 1.88, 0.82, 9, 36, { left: lab, right: lab, top: greenRoof() });
    for (const [x, y] of [[1.06, 0.72], [1.06, 0.3], [1.78, 0.3]]) shrub(sp, x, y, 36, 1.9);
    sp.cylinder(1.44, 0.48, 8, 36, 40, (t, hh, px, py, tp) => (tp ? null : Px.col(base, 1.08 - (t + 1) * 0.2)));
    dome(sp, 1.44, 0.48, 8, 40, glassDome(g));
    rail(sp, 0.94, 0.14, 1.88, 0.82, 36, '#d4ecee');
    canopy(sp, door, 1.94, 0.08, 0.9, 7.5, accent);
    return finish(sp, { lights: [[Math.round(tip[0]), Math.round(tip[1]), '#5ff0e0']] });
  }

  const LOOKS = {
    1: [glaskub, rundlabb, tralabb, modullabb, vaxthuslabb],
    2: [dubbelvolym, innergard, cylindercenter, lamellcenter, datacenter],
    3: [brotorn, terrasstorn, observatorium, solcellstorn, ringcampus]
  };
  const MERGED = { 2: techM2, 3: techM3 };

  BM.TechSprites = {
    build(add) {
      for (const level in LOOKS) LOOKS[level].forEach((fn, i) => add('tech_' + level + '_' + i, fn()));
      for (const level in MERGED) for (const door of ['L', 'R', 'N']) for (let v = 0; v < BM.CitySprites.MERGED_LOOKS; v++) add('tech_m' + level + door + '_' + v, MERGED[level](door, v));
    },

    /** Antal olika utseenden för en nivå. */
    count(level) {
      return LOOKS[level].length;
    },
    parts: { dome, glassDome }
  };
})();
