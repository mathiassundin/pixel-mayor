/* Borgmästaren – pixel art för servicebyggnader med påbyggnader: räddningstjänst, polis, vård, drift och avfall (View) */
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
  const car = (sp, x, y, hex, o) => BM.ServiceSprites.parts.vehicle(sp, x, y, false, hex, o);
  const snowTop = (hex, f) => (Px.MODE.snow ? Px.solid('#e9eff6') : Px.solid(hex, f));

  /*
   * Varje byggnad ritas av en funktion som tar emot u, en lista med sant eller falskt
   * för varje påbyggnad i samma ordning som i BM.UPGRADES[typ].
   */

  /* ---------------- Gemensamma delar ---------------- */
  function block(sp, x0, y0, x1, y1, z0, z1, wall, top) {
    const w = typeof wall === 'function' ? wall : W(wall);
    sp.box(x0, y0, x1, y1, z0, z1, { left: w, right: w, top: top });
  }
  function solid(sp, x0, y0, x1, y1, z0, z1, hex) {
    sp.box(x0, y0, x1, y1, z0, z1, { left: Px.solid(hex, L.L), right: Px.solid(hex, L.R), top: snowTop(hex, 1.1) });
  }

  /**
   * Vägg med garageportar på den vänstra fasaden.
   * ports: lista med [start, bredd] i pixlar. col: { frame, a, b } för karm och portens ränder.
   */
  function gates(base, ports, height, col) {
    const w = W(base);
    return (s, t, len, H, px, py, side) => {
      if (side === 'L' && t < height) {
        for (const [s0, width] of ports) {
          if (s < s0 || s >= s0 + width) continue;
          if (s < s0 + 0.8 || s > s0 + width - 0.8 || t > height - 1) return Px.col(col.frame, L.L);
          return Px.col(Math.floor(t) % 2 ? col.a : col.b, L.L);
        }
      }
      return w(s, t, len, H, px, py, side);
    };
  }

  /** Rödvit fackverksmast med parabol. Returnerar lampan i toppen, som blinkar på kartan. */
  function mast(sp, x, y, z0, height, dish) {
    for (let z = 0; z < height; z++) {
      const c = sp.p(x, y, z0 + z);
      const half = z < height * 0.45 ? 2 : z < height * 0.8 ? 1 : 0;
      const col = Px.col(Math.floor(z / 4) % 2 ? '#f4f1ea' : '#d8402f');
      const shade = Px.col(Math.floor(z / 4) % 2 ? '#c2beb4' : '#a02c20');
      sp.buf.set(c[0] - half, c[1], col);
      sp.buf.set(c[0] + half, c[1], half ? shade : col);
      if (half === 2) sp.buf.set(c[0] - 2 + (z % 5), c[1], z % 2 ? col : shade);
      else if (half === 1 && z % 3 === 0) sp.buf.set(c[0], c[1], shade);
    }
    if (dish) {
      const d = sp.p(x, y, z0 + Math.round(height * 0.55));
      sp.buf.ellipse(d[0] - 2.5, d[1] + 0.5, 2.6, 3, (dx, dy) => Px.col(dx * dx + dy * dy < 0.2 ? '#8a9099' : '#eef1f4', 1 - dx * 0.12));
    }
    const top = sp.p(x, y, z0 + height);
    sp.buf.set(top[0], top[1], Px.col('#ff5a4a'));
    return [Math.round(top[0]), Math.round(top[1]), '#ff5a4a'];
  }

  /** Emblem ritat pixel för pixel rakt mot betraktaren, så att det syns tydligt även utzoomat. */
  const PAL = { r: '#d8302a', w: '#ffffff', y: '#ffd23f', b: '#1d3560' };
  // Vårdens röda kors på vit skylt
  const CROSS = ['wwwwwwwww', 'wwwrrrwww', 'wwwrrrwww', 'wrrrrrrrw', 'wrrrrrrrw', 'wrrrrrrrw', 'wwwrrrwww', 'wwwrrrwww', 'wwwwwwwww'];
  const SHIELD_S = ['yyyyyyy', 'ybbybby', 'ybyyyby', 'ybbybby', '.ybbby.', '..yyy..'];
  const SHIELD_L = ['yyyyyyyyy', 'ybbbybbby', 'ybbbybbby', 'ybyyyyyby', 'ybbyyybby', 'ybbybybby', '.ybbbbby.', '..ybbby..', '...yyy...'];
  function emblem(sp, x, y, z, rows) {
    const c = sp.p(x, y, z);
    const x0 = Math.round(c[0] - rows[0].length / 2);
    const y0 = Math.round(c[1] - rows.length / 2);
    rows.forEach((r, j) => r.split('').forEach((ch, i) => PAL[ch] && sp.buf.set(x0 + i, y0 + j, Px.col(PAL[ch]))));
  }

  /** Kors på en vägg eller skylt, cx och cz i pixlar. */
  const cross = (s, t, cx, cz, r, arm) => Math.abs(s - cx) < r && Math.abs(t - cz) < r && (Math.abs(s - cx) < arm || Math.abs(t - cz) < arm);

  /* ======================= BRANDSTATIONER ======================= */
  const FIRE = '#b8372a';
  const FIRE_GATE = { frame: '#f6f2ea', a: '#e9e4da', b: '#c9c3b8' };

  function fireS(u) {
    const { mk, yard, finish } = h();
    const [antenna, garage, floor] = u;
    const sp = mk(1, 1, 72);
    const lights = [];
    yard(sp, 'paved');
    sp.shadow(0.08, 0.14, garage ? 0.94 : 0.62, 0.84, 26);
    // Slangtorn
    const tw = W({ base: '#a3352a', bricks: true, windows: { rows: [8, 18, 25], cols: [1.2], w: 2, h: 3.4 } });
    sp.box(0.1, 0.1, 0.36, 0.36, 0, 31, { left: tw, right: tw });
    sp.gableX(0.1, 0.1, 0.36, 0.36, 31, 4, 0.04, R('#4b3f3a'), tw);
    if (antenna) lights.push(mast(sp, 0.22, 0.24, 34, 24, true));
    const top = floor ? 21 : 13;
    const hall = gates({ base: FIRE, bricks: true, band: { z: 9.5, h: 2, color: '#f6f2ea' }, windows: floor ? { rows: [14], w: 2.4, h: 4, gap: 1.4, margin: 1 } : null }, [[1, 6.4]], 8.5, FIRE_GATE);
    block(sp, 0.1, 0.34, 0.6, 0.84, 0, top, hall, Px.flatRoof('#6b5d55', '#f6f2ea'));
    if (garage) {
      const wing = gates({ base: '#c9493a', bricks: true, band: { z: 7.6, h: 1.2, color: '#f6f2ea' } }, [[0.4, 4.8]], 7, FIRE_GATE);
      block(sp, 0.6, 0.42, 0.95, 0.84, 0, 10, wing, Px.flatRoof('#857468', '#f6f2ea', 1));
    } else car(sp, 0.7, 0.46, '#d8332a', { stripe: '#f6f2ea', light: '#3a7bff' });
    return finish(sp, { lights: lights });
  }

  function fireL(u) {
    const { mk, yard, finish } = h();
    const [antenna, garage, floor] = u;
    const sp = mk(2, 2, 92);
    const lights = [];
    yard(sp, 'paved');
    sp.shadow(0.12, 0.15, 1.85, garage ? 1.85 : 0.8, 34);
    sp.shadow(0.12, 0.7, garage ? 1.88 : 1.2, 1.85, 26);
    const tw = W({ base: '#a3352a', bricks: true, windows: { rows: [8, 18, 28, 36], cols: [2], w: 2.4, h: 4 }, band: { z: 41, h: 1.4, color: '#f6f2ea' } });
    sp.box(0.16, 0.16, 0.56, 0.56, 0, 44, { left: tw, right: tw });
    sp.gableX(0.16, 0.16, 0.56, 0.56, 44, 6, 0.05, R('#4b3f3a'), tw);
    if (antenna) lights.push(mast(sp, 0.36, 0.36, 49, 34, true));
    const office = W({ base: FIRE, bricks: true, windows: { rows: [4, 11], w: 3, h: 4, gap: 2.6, margin: 2 } });
    sp.box(0.56, 0.18, 1.86, 0.72, 0, 18, { left: office, right: office, top: Px.flatRoof('#6b5d55', '#f6f2ea') });
    if (garage) {
      const wing = gates({ base: '#c9493a', bricks: true, band: { z: 9.6, h: 1.4, color: '#f6f2ea' } }, [[0.8, 4.9], [6.1, 4.9]], 9, FIRE_GATE);
      block(sp, 1.2, 0.86, 1.92, 1.85, 0, 12, wing, Px.flatRoof('#857468', '#f6f2ea', 1));
    } else {
      car(sp, 1.34, 1.08, '#d8332a', { stripe: '#f6f2ea', light: '#3a7bff' });
      for (let k = 0; k < 3; k++) sp.line3([1.3 + k * 0.28, 1.62, 0], [1.3 + k * 0.28, 1.9, 0], Px.col('#f2f2ee'));
    }
    const top = floor ? 25 : 16;
    const hall = gates({ base: FIRE, bricks: true, band: { z: 11, h: 2.4, color: '#f6f2ea', text: true }, windows: floor ? { rows: [17], w: 3, h: 4.4, gap: 1.8, margin: 1.4 } : null }, [[1, 7], [9.2, 7]], 10, FIRE_GATE);
    block(sp, 0.12, 0.7, 1.2, 1.85, 0, top, hall, Px.flatRoof('#6b5d55', '#f6f2ea'));
    solid(sp, 0.4, 1.0, 0.62, 1.2, top, top + 3, '#c9c3b8');
    return finish(sp, { lights: lights });
  }

  /* ======================= POLISSTATIONER ======================= */
  const POLICE = '#3767b4';
  const POLICE_GATE = { frame: '#dfe6f0', a: '#22406f', b: '#2d5290' };
  const CAR_OPT = { stripe: '#2f5fb5', light: '#ff4a3d' };

  /** Blåljus på taket. Returnerar lamporna som blinkar på kartan. */
  function beacon(sp, x, y, z) {
    solid(sp, x - 0.1, y - 0.04, x + 0.1, y + 0.04, z, z + 1, '#c9d2de');
    const out = [];
    for (const d of [-0.07, 0.07]) {
      const c = sp.p(x + d, y, z + 2);
      sp.buf.fillRect(Math.round(c[0]) - 1, Math.round(c[1]) - 1, 2, 3, Px.col('#4aa0ff'));
      out.push([Math.round(c[0]), Math.round(c[1]), '#5ab4ff']);
    }
    return out;
  }

  function policeS(u) {
    const { mk, yard, finish } = h();
    const [antenna, garage, floor] = u;
    const sp = mk(1, 1, 66);
    yard(sp, 'paved');
    sp.shadow(0.08, 0.14, garage ? 0.94 : 0.62, 0.84, 24);
    const top = floor ? 24 : 16;
    const rows = floor ? [2.6, 17] : [2.6];
    const wall = W({ base: POLICE, windows: { rows: rows, cols: [5], w: 2.4, h: 4.4, glass: '#a8d4f2', frame: '#f4f7fb' }, door: { at: 1, w: 3, h: 6, color: '#f4f7fb', side: 'L' }, band: { z: 14, h: 1.3, color: '#ffd23f' } });
    block(sp, 0.08, 0.14, 0.6, 0.84, 0, top, wall, Px.flatRoof('#24395e', '#f4f7fb'));
    emblem(sp, 0.36, 0.84, 10.6, SHIELD_S);
    const lights = beacon(sp, 0.36, 0.62, top);
    if (antenna) lights.push(mast(sp, 0.22, 0.26, top, 26, true));
    if (garage) {
      const wing = gates({ base: '#4f7fca', band: { z: 7.4, h: 1.2, color: '#ffd23f' } }, [[0.4, 4.8]], 6.8, POLICE_GATE);
      block(sp, 0.6, 0.4, 0.95, 0.84, 0, 9.6, wing, Px.flatRoof('#31507f', '#f4f7fb', 1));
    } else car(sp, 0.7, 0.46, '#f4f6f8', CAR_OPT);
    return finish(sp, { lights: lights });
  }

  function policeL(u) {
    const { mk, yard, finish } = h();
    const [antenna, garage, floor] = u;
    const sp = mk(2, 2, 92);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.16, garage ? 1.9 : 1.2, 1.85, 34);
    const top = floor ? 34 : 25;
    const rows = floor ? [3, 10, 27] : [3, 10];
    // Bakre flygel i ljus sten
    block(sp, 0.9, 0.16, 1.88, 0.78, 0, 18, { base: '#dfe6f0', windows: { rows: [3.5, 10.5], w: 3, h: 4.4, gap: 2, margin: 1.6, glass: '#4f86b8' }, band: { z: 16, h: 1.2, color: POLICE } }, Px.flatRoof('#24395e', '#f4f7fb'));
    const wall = W({ base: POLICE, windows: { rows: rows, w: 3, h: 4.6, gap: 2.2, margin: 1.8, glass: '#a8d4f2', frame: '#f4f7fb' }, door: { at: 'mid', w: 4, h: 7, color: '#f4f7fb', side: 'L' }, band: { z: 22.4, h: 1.6, color: '#ffd23f' } });
    block(sp, 0.12, 0.3, 1.14, 1.85, 0, top, wall, Px.flatRoof('#24395e', '#f4f7fb'));
    emblem(sp, 0.64, 1.85, 18.6, SHIELD_L);
    const lights = beacon(sp, 0.8, 1.5, top).concat(beacon(sp, 0.8, 0.9, top));
    if (antenna) lights.push(mast(sp, 0.36, 0.6, top, 34, true));
    if (garage) {
      const wing = gates({ base: '#4f7fca', band: { z: 9, h: 1.3, color: '#ffd23f' } }, [[0.6, 5.1], [6.2, 5.1]], 8.4, POLICE_GATE);
      block(sp, 1.14, 0.92, 1.9, 1.85, 0, 12, wing, Px.flatRoof('#31507f', '#f4f7fb', 1));
    } else {
      for (let k = 0; k < 3; k++) sp.line3([1.26 + k * 0.28, 0.96, 0], [1.26 + k * 0.28, 1.6, 0], Px.col('#f2f2ee'));
      car(sp, 1.3, 1.12, '#f4f6f8', CAR_OPT);
      car(sp, 1.58, 1.12, '#f4f6f8', CAR_OPT);
    }
    return finish(sp, { lights: lights });
  }

  /* ======================= VÅRD ======================= */
  const GREEN = '#2f9d68';
  const CARE_GATE = { frame: '#2f9d68', a: '#f4f7f4', b: '#d5e2da' };
  // Vårdcentralen: vitt hus, skiffergrått tak och vårdens röda kors
  const CARE_RED = '#c8352b';
  const CLINIC_GATE = { frame: CARE_RED, a: '#f4f5f6', b: '#d6dade' };
  const AMBULANCE = ['#f2d23a', { stripe: '#2f9d68', light: '#3a7bff' }];

  function clinic(u) {
    const { mk, yard, finish, flowers } = h();
    const [antenna, garage, floor] = u;
    const sp = mk(1, 1, 62);
    const lights = [];
    yard(sp, 'grass');
    flowers(sp, 10, 41);
    X().path(sp, 0.62, 0.42, 0.96, 0.98, '#b5b0a5');
    sp.shadow(0.08, 0.16, garage ? 0.94 : 0.62, 0.84, 22);
    const top = floor ? 17 : 9.5;
    const base = { base: '#fbfaf6', trim: '#e2e5e9' };
    const wall = W(Object.assign({ windows: { rows: floor ? [2.5, 10.5] : [2.5], cols: [4.8], w: 2.4, h: 4.2, glass: '#5fa8b8' }, door: { at: 1.2, w: 2.6, h: 6, color: CARE_RED, side: 'L' } }, base));
    block(sp, 0.1, 0.18, 0.6, 0.84, 0, top, wall);
    if (antenna) lights.push(mast(sp, 0.16, 0.3, top + 2, 26, true));
    sp.gableX(0.1, 0.18, 0.6, 0.84, top, 7, 0.06, R('#56606c'), W(base));
    emblem(sp, 0.35, 0.72, top + 4, CROSS);
    if (garage) {
      const wing = gates(base, [[0.4, 4.8]], 6.6, CLINIC_GATE);
      block(sp, 0.6, 0.42, 0.95, 0.84, 0, 8, wing);
      sp.gableX(0.6, 0.42, 0.95, 0.84, 8, 4, 0.03, R('#6c7783'), W(base));
    } else car(sp, 0.7, 0.48, AMBULANCE[0], AMBULANCE[1]);
    return finish(sp, { lights: lights });
  }

  function hospital(u) {
    const { mk, yard, finish, bush } = h();
    const [antenna, garage, wingUp] = u;
    const sp = mk(3, 3, 92);
    const lights = [];
    yard(sp, 'paved');
    bush(sp, 2.84, 0.16, 4);
    sp.shadow(0.2, 0.2, 2.0, 2.0, 40);
    const win = (rows) => ({ rows: rows, w: 3, h: 4, gap: 2, margin: 2, glass: '#4b7aa3' });
    const wall = { base: '#f4f3ee' };
    // Ny vårdflygel bakom den främre flygeln
    if (wingUp) {
      block(sp, 1.8, 0.16, 2.8, 0.98, 0, 30, { base: '#dcefe4', windows: win([3, 10, 17, 24]), band: { z: 28.6, h: 1.4, color: GREEN } }, Px.flatRoof('#7fae94', '#f4f3ee'));
      solid(sp, 2.1, 0.4, 2.4, 0.66, 30, 33, '#d0d4da');
    } else {
      X().tree(sp, 2.2, 0.5, 1, 31);
      X().tree(sp, 2.6, 0.75, 0.9, 32);
    }
    const left = W(Object.assign({}, wall, { windows: win([3, 9, 15, 21]), door: { at: 'mid', w: 5, h: 6, color: '#3b6fa8', side: 'L' } }));
    const side = W(Object.assign({}, wall, { windows: win([3, 9, 15, 21, 27]) }));
    const sign = (s, t, len, H, px, py, sd) => {
      const cx = len / 2;
      const cz = H - 6;
      if (Math.abs(s - cx) < 5 && Math.abs(t - cz) < 5) return Px.col(cross(s, t, cx, cz, 3.8, 1.5) ? '#d8302a' : '#ffffff', L[sd] + 0.05);
      if (t > H - 12.6 && t < H - 11.4) return Px.col(GREEN, L[sd]);
      return left(s, t, len, H, px, py, sd);
    };
    sp.box(0.2, 0.2, 1.8, 2.0, 0, 38, {
      left: sign,
      right: side,
      top: (s, t, lx, ly, px, py) => {
        const dx = s - lx / 2;
        const dy = t - ly / 2;
        const d = Math.hypot(dx, dy);
        if (s < 1.5 || t < 1.5 || s > lx - 1.5 || t > ly - 1.5) return Px.col('#d5d8dc', 1.1);
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5 && (Math.abs(dx) > 3.2 || Math.abs(dy) < 0.9)) return Px.col('#ffffff');
        if (d > 8.5 && d < 10) return Px.col('#ffd23f');
        return Px.shadeD(Px.hex('#6d7178'), 1, px, py);
      }
    });
    if (antenna) lights.push(mast(sp, 0.34, 0.34, 38, 36, true));
    const front = W({ base: '#f4f3ee', windows: win([3, 9]), band: { z: 15, h: 1.4, color: GREEN } });
    block(sp, 1.8, 1.0, 2.8, 2.8, 0, 17, front, Px.flatRoof(GREEN, '#d5e8dc'));
    if (garage) {
      const hall = gates({ base: '#e6f2ea', band: { z: 8.6, h: 1.6, color: GREEN, text: true } }, [[1.4, 5.4], [8, 5.4], [14.6, 5.4]], 8, CARE_GATE);
      block(sp, 0.24, 2.0, 1.64, 2.6, 0, 12, hall, Px.flatRoof('#7fae94', '#f4f3ee', 1));
    } else {
      solid(sp, 0.6, 2.0, 1.4, 2.4, 7, 8.2, '#d8453a');
      for (const x of [0.64, 1.36]) sp.line3([x, 2.38, 0], [x, 2.38, 7], Px.col('#c9ccd2'));
      car(sp, 0.3, 2.3, AMBULANCE[0], AMBULANCE[1]);
      bush(sp, 0.2, 2.84, 3.4);
    }
    return finish(sp, { lights: lights });
  }

  /* ======================= ÄLDREBOENDE ======================= */
  function elderly(u) {
    const { mk, yard, finish, bush, flowers, fence } = h();
    const [wing, garden] = u;
    const sp = mk(1, 1, 40);
    const wall = { base: '#e7b46e', trim: '#fbf7ee', planks: true };
    yard(sp, 'grass');
    flowers(sp, 14, 77);
    if (garden) X().tree(sp, 0.9, 0.14, 0.6, 14);
    else bush(sp, 0.9, 0.14, 2.6, '#4c9a40');
    sp.shadow(0.1, 0.18, wing ? 0.92 : 0.66, 0.62, 22);
    block(sp, 0.1, 0.18, wing ? 0.92 : 0.66, 0.62, 0, 15, Object.assign({ windows: { rows: [2.5, 9], w: 2.6, h: 4, gap: 2, margin: 1.5 }, door: { at: 3.4, w: 3, h: 6, color: '#5b3a24', side: 'L' } }, wall));
    sp.gableX(0.1, 0.18, wing ? 0.92 : 0.66, 0.62, 15, 7, 0.05, R('#7a3a2a'), W(wall));
    if (wing) {
      block(sp, 0.6, 0.6, 0.9, 0.84, 0, 10, Object.assign({ windows: { rows: [2.5], w: 2.6, h: 4.4, gap: 1, margin: 1, glass: '#7fb4d0' } }, wall));
      sp.gableY(0.6, 0.6, 0.9, 0.84, 10, 5, 0.03, R('#94503c'), W(wall));
    }
    solid(sp, 0.26, 0.62, 0.48, 0.7, 7, 7.8, '#f4f1e8');
    if (garden) {
      X().flowerBed(sp, 0.1, 0.76, 0.26, 0.92, 81);
      X().flowerBed(sp, 0.38, 0.8, 0.56, 0.93, 87);
      X().bench(sp, 0.26, 0.74, true);
    } else X().bench(sp, 0.14, 0.82, true);
    fence(sp, '#ffffff', true);
    return finish(sp);
  }

  /* ======================= DRIFTDEPÅ & SOPSTATION ======================= */
  const DEPOT_GATE = { frame: '#5b5f66', a: '#8b9098', b: '#727780' };

  function depot(u) {
    const { mk, yard, finish } = h();
    const [antenna, garage, barn] = u;
    const sp = mk(2, 2, 62);
    const lights = [];
    yard(sp, 'gravel');
    // Sand- och salthög, med tak när salthuset är byggt
    const hp = sp.p(1.5, 0.45, 0);
    if (barn) {
      sp.shadow(1.16, 0.16, 1.84, 0.76, 16);
      block(sp, 1.14, 0.14, 1.86, 0.78, 0, 6, { base: '#8f6a44', planks: true, door: { at: 2, w: 7, h: 5.6, color: '#efe7d2', side: 'L' } });
      sp.gableX(1.14, 0.14, 1.86, 0.78, 6, 12, 0.04, R('#5f7f9a', { flatMetal: true }), W({ base: '#8f6a44', planks: true }));
    } else sp.buf.ellipse(hp[0], hp[1] - 4, 13, 7, (dx, dy, px, py) => Px.shadeD(Px.hex('#cdbb92'), 1.2 - dy * 0.3 - dx * 0.2 + (H2(px, py, 6) < 0.15 ? -0.1 : 0), px, py));
    if (antenna) {
      solid(sp, 0.3, 0.2, 0.6, 0.5, 0, 6, '#d8d2c4');
      lights.push(mast(sp, 0.45, 0.35, 6, 38, true));
    }
    sp.shadow(0.12, 0.6, garage ? 1.88 : 1.3, 1.88, 22);
    if (garage) {
      const bay = gates({ base: '#f0a84a', corrugated: true }, [[1, 7.4]], 9, DEPOT_GATE);
      block(sp, 1.3, 1.0, 1.9, 1.88, 0, 12, bay, Px.flatRoof('#8d9298', '#f0a84a'));
    } else car(sp, 1.45, 1.15, '#f0a020', { plow: true, light: '#ffb300' });
    const hall = gates({ base: '#e08a2c', corrugated: true, windows: { rows: [9], w: 3, h: 3, gap: 3, margin: 2, side: 'R' } }, [[1.5, 6.5], [10, 6.5]], 11, DEPOT_GATE);
    block(sp, 0.12, 0.6, 1.3, 1.88, 0, 15, hall);
    sp.gableX(0.12, 0.6, 1.3, 1.88, 15, 5, 0.03, R('#7d8288', { flatMetal: true }), W({ base: '#e08a2c', corrugated: true }));
    return finish(sp, { lights: lights });
  }

  function garbage(u) {
    const { mk, yard, finish } = h();
    const [garage, sorting] = u;
    const sp = mk(2, 2, 46);
    yard(sp, 'concrete');
    const top = sorting ? 22 : 14;
    sp.shadow(0.15, 0.15, 1.2, 1.15, top + 4);
    const wall = { base: '#4f8a4a', corrugated: true };
    const hall = gates(Object.assign({ band: { z: 9.8, h: 2.8, color: '#e9e4d4', text: true }, windows: sorting ? { rows: [15.5], w: 4, h: 3.6, gap: 1.6, margin: 1.6, glass: '#9fd0c0' } : null }, wall), [[3, 8]], 9, { frame: '#2f5a30', a: '#4b5058', b: '#3b3f46' });
    block(sp, 0.15, 0.15, 1.2, 1.15, 0, top, hall);
    sp.gableX(0.15, 0.15, 1.2, 1.15, top, 4, 0.03, R('#5b6168', { flatMetal: true }), W(wall));
    if (garage) {
      const bay = gates({ base: '#76ad6c', corrugated: true }, [[0.8, 4.6], [6, 4.6]], 8, DEPOT_GATE);
      block(sp, 1.2, 0.3, 1.92, 1.15, 0, 11, bay, Px.flatRoof('#7d8288', '#76ad6c'));
    } else car(sp, 1.35, 0.4, '#3f8f3f', { stripe: '#e6e2d6' });
    ['#3f9a4a', '#3c78d8', '#e8c33a', '#d84a3a', '#8a8f96'].forEach((c, i) => {
      if (sorting && i === 4) return;
      const x = 0.15 + i * 0.35;
      block(sp, x, 1.45, x + 0.28, 1.78, 0, 5, { base: c, corrugated: true }, Px.solid(c, 0.8));
    });
    // Pressade balar från sorteringshallen
    if (sorting) {
      const bale = (x, y, z, hex) => block(sp, x, y, x + 0.18, y + 0.18, z, z + 3.4, (s, t, len, H, px, py, side) => Px.shadeD(Px.hex(hex), L[side] * (H2(px, py, 7) < 0.3 ? 0.78 : 1.08), px, py), snowTop(hex, 1.1));
      bale(1.56, 1.42, 0, '#8fa8c4');
      bale(1.76, 1.42, 0, '#c9a268');
      bale(1.66, 1.46, 3.4, '#b8c4a0');
      bale(1.6, 1.68, 0, '#d0b48a');
    }
    return finish(sp);
  }

  const DRAW = { fire_s: fireS, fire_l: fireL, police_s: policeS, police_l: policeL, clinic: clinic, hospital: hospital, elderly: elderly, depot: depot, garbage: garbage };

  BM.StationSprites = {
    build(add) {
      // Kyrka, kyrkogård och bussdepå ritas i sina egna filer och får sina påbyggnader där
      // Vattenpumpen, vattentornet och kolkraftverket ritas i BuildingSprites
      const draw = Object.assign({}, DRAW, BM.ServiceSprites.upgradable, BM.ExtraSprites.upgradable, { pump: BM.BuildingSprites.pump, pump_l: BM.BuildingSprites.pumpL, tower: BM.BuildingSprites.tower, coal: BM.BuildingSprites.coal });
      for (const type in BM.UPGRADES) {
        // Skolornas våningar har redan egna bilder, en per nivå
        if (BM.BUILDINGS[type].maxLevel) continue;
        const n = BM.UPGRADES[type].length;
        for (let mask = 0; mask < 1 << n; mask++) {
          const u = [];
          for (let i = 0; i < n; i++) u.push(!!(mask & (1 << i)));
          add(mask ? type + '_u' + mask : type + '_1_0', draw[type](u));
        }
      }
    }
  };
})();
