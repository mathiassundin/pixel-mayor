/* Borgmästaren – pixel art för stadsbyggnaderna: stadshus, skattekontor, tingsrätt, museum och regeringspalats (View) */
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
  const { block, solid, shrub, snowTop } = BM.ZoneSprites.parts;
  const { dome, glassDome } = BM.TechSprites.parts;

  const COPPER = '#5fa58c';
  const GOLD = '#f0c23c';
  const STONE = '#e6dcc4';

  /* ---------------- Gemensamma delar ---------------- */
  /** Svensk flagga på stång. */
  function flag(sp, x, y, z0, z1) {
    sp.line3([x, y, z0], [x, y, z1], Px.col('#f2f2ee'));
    const p = sp.p(x, y, z1);
    for (let j = 0; j < 6; j++)
      for (let i = 1; i < 10; i++) {
        const cross = j === 2 || j === 3 || i === 4 || i === 5;
        sp.buf.set(p[0] + i, p[1] + j + Math.round(Math.sin(i * 0.7) * 0.6), Px.col(cross ? '#ffcd00' : '#006aa7'));
      }
    sp.buf.set(p[0], p[1] - 1, Px.col(GOLD));
  }

  /** Två pixlar bred pelare med ljus och skugga, bas och kapitäl. */
  function column(sp, x, y, z0, z1, hex) {
    const c = hex || '#fbf7ee';
    sp.line3([x, y, z0], [x, y, z1], Px.col(c));
    const a = sp.p(x, y, z0);
    const b = sp.p(x, y, z1);
    for (let py = Math.round(b[1]); py <= Math.round(a[1]); py++) sp.buf.set(Math.round(a[0]) + 1, py, Px.col(c, 0.76));
    for (const q of [a, b]) for (let i = -1; i < 3; i++) sp.buf.set(Math.round(q[0]) + i, Math.round(q[1]), Px.col(c, i > 0 ? 0.82 : 1));
  }

  /** Emblem ritat rakt mot betraktaren. */
  function emblem(sp, x, y, z, rows, pal) {
    const c = sp.p(x, y, z);
    const x0 = Math.round(c[0] - rows[0].length / 2);
    const y0 = Math.round(c[1] - rows.length / 2);
    rows.forEach((r, j) => r.split('').forEach((ch, i) => pal[ch] && sp.buf.set(x0 + i, y0 + j, Px.col(pal[ch]))));
  }

  /** Bågfasad: rundade valv eller fönster mellan murade pelare. */
  function arches(o) {
    const base = W(o.wall);
    const per = o.per || 5;
    const wd = o.w || 3;
    return (s, t, len, H, px, py, side) => {
      const n = Math.floor((len - 1) / per);
      const off = (len - n * per) / 2;
      const k = (s - off) / per;
      if (k >= 0 && k < n) {
        const m = Math.abs((s - off) % per - per / 2);
        const top = o.z1 - (m > wd / 2 - 1 ? 1.4 : 0);
        if (m < wd / 2 && t >= o.z0 && t < top) return Px.col(t > top - 1 ? o.hi || '#8fb4d4' : o.dark || '#3a5478', L[side] * (m < 0.5 && o.bar ? 1.5 : 1));
        if (m < wd / 2 + 0.8 && t >= o.z0 && t < o.z1 + 1) return Px.col(o.frame || '#f4ecd8', L[side]);
      }
      return base(s, t, len, H, px, py, side);
    };
  }

  /** Tornur på en fasad. */
  function clock(s, t, len, zc, side) {
    const dx = s - len / 2;
    const dy = t - zc;
    const d = Math.hypot(dx, dy);
    if (d > 2.9) return null;
    if (d > 2.1) return Px.col(GOLD, side === 'L' ? 1 : 0.8);
    if ((Math.abs(dx) < 0.5 && dy > -0.4) || (Math.abs(dy) < 0.5 && dx > -0.4)) return Px.col('#24242c');
    return Px.col('#fdfaf0', side === 'L' ? 1 : 0.86);
  }

  const copperCone = (dx, dy, k, px, py) => (Px.MODE.snow && dy < 0 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex(COPPER), 1.18 - dx * 0.3, px, py));
  const copperDome = (dx, dy, k, px, py) => (Px.MODE.snow && k > 0.45 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex(COPPER), (1.2 - dx * 0.3 - dy * 0.1) * (Math.abs((dx * 5) % 1) < 0.22 ? 0.86 : 1), px, py));
  function goldTip(sp, x, y, z, n) {
    const c = sp.p(x, y, z);
    for (let k = 0; k < n; k++) sp.buf.set(c[0], c[1] - k, Px.col(k === n - 2 ? '#fff0a8' : GOLD));
  }

  /** Breda trappsteg upp till en entré mot +y. */
  function stairs(sp, x0, x1, y0, y1, n, z) {
    for (let k = n - 1; k >= 0; k--) {
      const f = (n - k) / n;
      solid(sp, x0, y0, x1, y0 + (y1 - y0) * f, 0, (z * (k + 1)) / n, '#d9d2c2');
    }
  }

  /** Damm eller fontänbassäng med stenkant. Isen ligger på vintern. */
  function pool(sp, x0, y0, x1, y1) {
    solid(sp, x0, y0, x1, y1, 0, 1.4, '#cfc6b4');
    const ice = Px.MODE.season === 'winter';
    sp.flat(x0 + 0.06, y0 + 0.06, x1 - 0.06, y1 - 0.06, 1.2, (s, t, lx, ly, px, py) => (ice ? Px.shadeD(Px.hex('#cfe4f2'), 1, px, py) : Px.col((px * 2 + py * 3) % 11 < 2 ? '#bfe6fa' : '#4f9fdc')));
  }

  /* ======================= STADSHUS (2×2) ======================= */
  function stadshus() {
    const { mk, yard, finish, chimney } = h();
    const sp = mk(2, 2, 84);
    yard(sp, 'paved');
    X().flowerBed(sp, 0.1, 1.74, 0.72, 1.9, 201);
    X().flowerBed(sp, 1.28, 1.74, 1.9, 1.9, 203);
    X().tree(sp, 0.16, 0.3, 0.8, 45);
    sp.shadow(0.18, 0.4, 1.86, 1.5, 34);
    // Bottenvåning i sandsten med valv, två våningar i rött tegel
    block(sp, 0.2, 0.42, 1.86, 1.5, 0, 9, arches({ wall: { base: '#d8c8a4', bricks: true }, z0: 0, z1: 7, per: 5, w: 3.2, dark: '#3b2f2a', hi: '#5a4a40', frame: '#efe2c2' }));
    solid(sp, 0.18, 0.4, 1.88, 1.52, 9, 10, '#efe6d0');
    const brick = { base: '#a6503a', bricks: true, trim: '#e6d3ae' };
    block(sp, 0.2, 0.42, 1.86, 1.5, 10, 26, arches({ wall: brick, z0: 3, z1: 12, per: 4.6, w: 2.6, bar: true }));
    solid(sp, 0.18, 0.4, 1.88, 1.52, 26, 27.4, '#efe6d0');
    chimney(sp, 0.5, 0.7, 30, 39, '#8a4636');
    chimney(sp, 1.5, 0.7, 30, 39, '#8a4636');
    sp.gableX(0.2, 0.42, 1.86, 1.5, 27, 11, 0.04, R(COPPER, { flatMetal: true }), arches({ wall: brick, z0: 2, z1: 6.5, per: 5, w: 2.4 }));
    // Takkupor
    for (const x of [0.42, 1.48]) block(sp, x, 1.28, x + 0.16, 1.44, 28, 33, { base: '#efe6d0', windows: { rows: [1], cols: [0.4], w: 2, h: 3 } }, snowTop(COPPER));
    // Klocktorn mitt på framsidan
    const H = 52;
    const body = W(brick);
    const tower = (s, t, len, Hh, px, py, side) => {
      const ur = clock(s, t, len, 43, side);
      if (ur != null) return ur;
      if (t > Hh - 2 || (t > 35.5 && t < 37)) return Px.col('#efe6d0', L[side]);
      if (side === 'L' && t < 9) {
        const m = Math.abs(s - len / 2);
        if (m < 2 && t < 8 - (m > 1.2 ? 1 : 0)) return Px.col(m < 0.4 ? '#8a5a35' : '#5c3a22', L[side]);
        return Px.col(m < 3 ? '#f4ecd8' : '#d8c8a4', L[side]);
      }
      if (((t > 13 && t < 20) || (t > 25 && t < 32)) && Math.abs(s - len / 2) < 1.3) return Px.col(t > 31 || (t > 19 && t < 20) ? '#8fb4d4' : '#3a5478', L[side]);
      return body(s, t, len, Hh, px, py, side);
    };
    solid(sp, 0.76, 1.48, 1.26, 1.76, 0, 1.4, '#d9d2c2');
    block(sp, 0.82, 1.2, 1.22, 1.62, 0, H, tower, snowTop('#efe6d0'));
    // Lanternin och kopparspira
    sp.cylinder(1.02, 1.41, 4.4, H, H + 6, (t, hh, px, py, top) => (top ? null : Math.abs((t * 3) % 1) < 0.4 ? Px.col('#efe6d0', 1.05 - (t + 1) * 0.15) : Px.col('#3a4a5c')));
    sp.cone(1.02, 1.41, 6, H + 6, 17, copperCone);
    goldTip(sp, 1.02, 1.41, H + 24, 4);
    flag(sp, 1.78, 1.82, 0, 32);
    X().lamp(sp, 0.62, 1.66, 11);
    X().lamp(sp, 1.42, 1.66, 11);
    return finish(sp);
  }

  /* ======================= SKATTEKONTOR (2×2) ======================= */
  const COIN = ['...yyyyy...', '.yyYYYYYyy.', '.yYywywyYy.', 'yYywwwwwyYy', 'yYyyyyyyyYy', 'yYywwwwwyYy', 'yYyyyyyyyYy', '.yYyyyyyYy.', '.yyYYYYYyy.', '...yyyyy...'];
  function skattekontor() {
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 60);
    yard(sp, 'paved');
    sp.shadow(0.14, 0.2, 1.86, 1.5, 36);
    X().tree(sp, 1.88, 0.2, 0.8, 47);
    // Bakre kontorslänga
    const office = { base: '#c9b994', windows: { rows: [12, 19, 26], w: 2.4, h: 5, gap: 1.8, margin: 2, glass: '#36587c', frame: '#efe6d0' } };
    block(sp, 0.14, 0.2, 1.86, 1.46, 0, 9, { base: '#6f6a66', bricks: true, windows: { rows: [2.5], w: 3, h: 4.4, gap: 3, margin: 2, glass: '#22344a', frame: '#8f8a84' } });
    sp.box(0.14, 0.2, 1.86, 1.46, 9, 34, { left: W(Object.assign({}, office, { windows: Object.assign({}, office.windows, { rows: [3, 10, 17] }) })), right: W(Object.assign({}, office, { windows: Object.assign({}, office.windows, { rows: [3, 10, 17] }) })), top: Px.flatRoof('#6b6660', '#efe6d0') });
    solid(sp, 0.12, 0.18, 1.88, 1.48, 33, 35, '#efe6d0');
    sp.flat(0.2, 0.26, 1.8, 1.4, 35, Px.flatRoof('#6b6660', '#d8cba8', 0.8));
    // Ljusgård av glas på taket och ventilation
    block(sp, 0.7, 0.5, 1.36, 1.0, 35, 37, { base: '#b9ad90' });
    sp.gableX(0.7, 0.5, 1.36, 1.0, 37, 5, 0.01, Px.MODE.snow ? R('#bcd8e6', { flatMetal: true }) : (u, v, len, px, py) => Px.col((px + py) % 4 === 0 ? '#eef6fb' : '#86bedc'), Px.solid('#86bedc', 0.8));
    solid(sp, 0.3, 0.5, 0.5, 0.72, 35, 39, '#a9a294');
    solid(sp, 1.54, 0.8, 1.68, 1.0, 35, 38, '#a9a294');
    // Mittparti med valvport i brons och guldmynt
    const portal = (s, t, len, Hh, px, py, side) => {
      if (t > Hh - 2.4) return Px.col('#efe6d0', L[side]);
      if (side === 'L') {
        const m = Math.abs(s - len / 2);
        const d = Math.hypot(m, Math.max(0, t - 8));
        if (d < 3.6 && t >= 0) {
          if (d > 2.8) return Px.col('#efe0b4', L[side]);
          return Px.col(m < 0.5 ? '#4d3418' : Math.floor(t) % 4 === 0 ? '#7d5a2a' : '#b5853c', 1.02);
        }
      }
      return Px.shadeD(Px.hex('#dccfa8'), L[side] * (Math.floor(t) % 4 === 0 ? 0.88 : 1), px, py);
    };
    stairs(sp, 0.68, 1.32, 1.6, 1.8, 2, 2);
    block(sp, 0.72, 1.36, 1.28, 1.62, 0, 40, portal, snowTop('#efe6d0'));
    for (const x of [0.75, 1.25]) column(sp, x, 1.65, 1, 26);
    solid(sp, 0.68, 1.6, 1.32, 1.7, 26, 28, '#f4ecd8');
    emblem(sp, 1.0, 1.62, 33.5, COIN, { y: '#e0a82a', Y: '#fff0a8', w: '#8a5a12' });
    for (const x of [0.2, 0.36, 0.52]) shrub(sp, x, 1.62, 0, 2.2);
    for (const x of [1.5, 1.66, 1.82]) shrub(sp, x, 1.62, 0, 2.2);
    X().lamp(sp, 0.6, 1.84, 11);
    X().bench(sp, 1.4, 1.8, true);
    flag(sp, 0.16, 1.84, 0, 30);
    return finish(sp);
  }

  /* ======================= TINGSRÄTT (2×2) ======================= */
  const SCALES = ['......y......', '.yyyyyyyyyyy.', '.y....y....y.', 'y.y...y...y.y', 'yyy...y...yyy', '.y....y....y.', '......y......', '....yyyyy....'];
  function tingsratt() {
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 60);
    yard(sp, 'paved');
    sp.shadow(0.16, 0.16, 1.84, 1.5, 36);
    // Sidoflyglar
    const wing = arches({ wall: { base: '#ddd3bd', trim: '#f6f0e0' }, z0: 4, z1: 13, per: 5, w: 2.6, bar: true });
    block(sp, 0.12, 0.2, 1.88, 1.2, 0, 20, wing, Px.flatRoof('#837c72', '#f6f0e0'));
    solid(sp, 0.1, 0.18, 1.9, 1.22, 18, 20.4, '#f6f0e0');
    sp.flat(0.18, 0.26, 1.82, 1.14, 20.4, Px.flatRoof('#837c72', '#d8cdb4', 0.8));
    // Rund sal med kopparkupol bakom tempelfasaden
    sp.cylinder(1.0, 0.68, 11, 20, 29, (t, hh, px, py, top) => {
      if (top) return null;
      const z = hh * 9;
      if (z > 7) return Px.col('#f6f0e0', 1.08 - (t + 1) * 0.18);
      return Math.floor((Math.asin(BM.clamp(t, -1, 1)) + 1.6) * 6) % 3 === 0 && z > 1.5 ? Px.col('#3a5478') : Px.col('#e6dcc4', 1.08 - (t + 1) * 0.2);
    });
    dome(sp, 1.0, 0.68, 11, 29, copperDome);
    goldTip(sp, 1.0, 0.68, 41, 4);
    // Tempelfasad: trappa, pelare och gavelfält med vågskål
    stairs(sp, 0.4, 1.6, 1.5, 1.86, 4, 5);
    block(sp, 0.46, 1.1, 1.54, 1.42, 0, 22, { base: '#e9dfc8', door: { at: 'mid', w: 4, h: 13, color: '#6b4426', side: 'L' }, windows: { rows: [8], cols: [1.6, 13], w: 2.4, h: 7, side: 'L', glass: '#3a5478' } });
    solid(sp, 0.44, 1.1, 1.56, 1.62, 0, 5, '#d9d2c2');
    for (let k = 0; k < 6; k++) column(sp, 0.5 + k * 0.196, 1.58, 5, 21);
    solid(sp, 0.42, 1.1, 1.58, 1.64, 21, 24, '#f6f0e0');
    sp.gableY(0.42, 1.1, 1.58, 1.64, 24, 11, 0.03, R(COPPER, { flatMetal: true }), (s, t, len, Hh, px, py, side) => Px.col(t < 1 ? '#f6f0e0' : '#d9cdb0', L[side]));
    emblem(sp, 1.0, 1.64, 28.4, SCALES, { y: '#c8901c' });
    for (const x of [0.16, 0.3]) for (const y of [1.4, 1.7]) shrub(sp, x, y, 0, 2.4);
    for (const x of [1.72, 1.86]) for (const y of [1.4, 1.7]) shrub(sp, x, y, 0, 2.4);
    X().lamp(sp, 0.34, 1.88, 11);
    X().lamp(sp, 1.68, 1.88, 11);
    return finish(sp);
  }

  /* ======================= STADSMUSEUM (3×3) ======================= */
  const DINO = [
    '..........ggg.',
    '.........gwggg',
    '.........ggggg',
    '.........ggg..',
    '........ggg...',
    'g......ggg....',
    'gg...ggggg....',
    '.ggggggggg....',
    '..gggggggg....',
    '...gg..gg.....',
    '...gg..gg.....'
  ];
  function museum() {
    const { mk, yard, finish } = h();
    const sp = mk(3, 3, 80);
    yard(sp, 'paved');
    sp.flat(0.1, 1.95, 1.2, 2.9, 0.1, (s, t, lx, ly, px, py) => (Px.MODE.snow ? Px.snowAt(0.97, px, py) : Px.shadeD(Px.hex(Px.MODE.season === 'winter' ? '#879660' : Px.MODE.season === 'autumn' ? '#95a94b' : '#73b34d'), H2(px, py, 5) < 0.12 ? 0.9 : 1, px, py)));
    X().tree(sp, 0.22, 0.22, 0.9, 51);
    X().tree(sp, 2.8, 0.2, 0.9, 53);
    sp.shadow(0.2, 0.3, 2.8, 1.9, 40);
    // Huvudbyggnad i sandsten med höga bågfönster
    const wall = { base: STONE, trim: '#f8f1de' };
    block(sp, 0.2, 0.3, 2.8, 1.8, 0, 7, { base: '#b8a988', bricks: true });
    block(sp, 0.2, 0.3, 2.8, 1.8, 7, 28, arches({ wall: wall, z0: 4, z1: 17, per: 6, w: 3.4, bar: true, dark: '#34506f' }));
    solid(sp, 0.16, 0.26, 2.84, 1.84, 27, 30, '#f8f1de');
    sp.flat(0.28, 0.38, 2.72, 1.72, 30, Px.flatRoof('#7c8490', '#d8cdb4', 1));
    // Takfönster på flyglarna
    for (const x of [0.4, 2.1]) {
      sp.gableX(x, 0.6, x + 0.5, 1.4, 30, 5, 0, Px.MODE.snow ? R('#bcd8e6', { flatMetal: true }) : (u, v, len, px, py) => Px.col((px + py) % 4 === 0 ? '#eef6fb' : '#86bedc'), Px.solid('#86bedc', 0.8));
    }
    // Glaskupol på en rund trumma
    sp.cylinder(1.5, 1.0, 16, 30, 38, (t, hh, px, py, top) => {
      if (top) return null;
      const z = hh * 8;
      const f = 1.1 - (t + 1) * 0.2;
      if (z > 6 || z < 1) return Px.col('#f8f1de', f);
      return Math.floor((Math.asin(BM.clamp(t, -1, 1)) + 1.6) * 7) % 2 ? Px.col('#34506f') : Px.col(STONE, f);
    });
    dome(sp, 1.5, 1.0, 16, 38, glassDome('#58a9d4'));
    sp.cylinder(1.5, 1.0, 2.4, 54, 57, (t, hh, px, py, top) => Px.col(top ? '#fff0a8' : GOLD, 1.1 - (t + 1) * 0.2));
    goldTip(sp, 1.5, 1.0, 59, 5);
    // Entré med pelare, fanor och trappa
    block(sp, 0.95, 1.7, 2.05, 1.98, 0, 30, { base: '#efe6ce', door: { at: 'mid', w: 5, h: 13, color: '#5c3a22', side: 'L' } });
    stairs(sp, 0.9, 2.1, 2.16, 2.46, 4, 5);
    solid(sp, 0.94, 1.94, 2.06, 2.2, 0, 5, '#d9d2c2');
    const fan = ['#c8403a', '#2f7fb8', '#e0a02c', '#3f9a5c'];
    fan.forEach((c, i) => {
      const x = 1.0 + i * 0.16 + (i > 1 ? 0.36 : 0);
      sp.wallL(x, x + 0.14, 1.99, 10, 23, (s, t) => (t < 1.4 && Math.abs(s - 1.1) < 0.7 ? null : Px.col(Math.floor(t) === 8 || Math.floor(t) === 9 ? '#fff4d8' : c)));
    });
    for (let k = 0; k < 6; k++) column(sp, 0.99 + k * 0.204, 2.16, 5, 26);
    solid(sp, 0.92, 1.94, 2.08, 2.22, 26, 30, '#f8f1de');
    sp.gableY(0.92, 1.94, 2.08, 2.22, 30, 9, 0.02, R('#7c8490', { flatMetal: true }), (s, t, len, Hh, px, py, side) => (Math.hypot(s - len / 2, t - 3) < 2 ? Px.col(GOLD) : Px.col(t < 1 ? '#f8f1de' : '#cdbf9e', L[side])));
    // Skulpturpark med dinosaurie, damm och träd
    shrub(sp, 0.18, 2.5, 0, 2.4);
    shrub(sp, 1.06, 2.2, 0, 2.2);
    solid(sp, 0.42, 2.32, 0.86, 2.56, 0, 2, '#b9b2a4');
    emblem(sp, 0.64, 2.44, 7.6, DINO, { g: '#d9822e', w: '#2a2a30' });
    X().flowerBed(sp, 0.2, 2.72, 1.1, 2.86, 211);
    pool(sp, 2.24, 2.14, 2.88, 2.6);
    X().bench(sp, 2.3, 2.76, true);
    X().tree(sp, 2.84, 2.84, 0.7, 57);
    X().lamp(sp, 1.28, 2.6, 12);
    X().lamp(sp, 1.76, 2.6, 12);
    flag(sp, 0.1, 2.0, 0, 34);
    return finish(sp);
  }

  /* ======================= REGERINGSPALATS (3×3) ======================= */
  const CROWN = ['y...y...y', 'yy.yyy.yy', 'yyyyyyyyy', '.yryyyry.', '.yyyyyyy.'];
  function palats() {
    const { mk, yard, finish, chimney } = h();
    const sp = mk(3, 3, 110);
    yard(sp, 'grass');
    // Grusad borggård och gång
    const gravel = (s, t, lx, ly, px, py) => (Px.MODE.snow && H2(px, py, 8) > 0.25 ? Px.snowAt(0.96, px, py) : Px.shadeD(Px.hex('#e0cfa4'), H2(px, py, 9) < 0.14 ? 0.92 : 1, px, py));
    sp.flat(0.95, 1.5, 2.1, 2.97, 0.1, gravel);
    sp.shadow(0.12, 0.2, 2.9, 1.5, 44);
    const ochre = { base: '#f0d48c', trim: '#fffaf0' };
    const floorA = (o) => arches(Object.assign({ wall: ochre, z0: 3, z1: 11, per: 5, w: 2.8, bar: true, frame: '#fffaf0', dark: '#37557c' }, o));
    /** Två våningar på stensockel med brutet koppartak. */
    const mass = (x0, y0, x1, y1, top) => {
      block(sp, x0, y0, x1, y1, 0, 5, { base: '#b9b0a0', bricks: true });
      block(sp, x0, y0, x1, y1, 5, 18, floorA());
      solid(sp, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, 18, 19, '#fffaf0');
      block(sp, x0, y0, x1, y1, 19, top - 1.6, floorA({ z0: 2, z1: Math.min(9, top - 22) }));
      solid(sp, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, top - 1.6, top, '#fffaf0');
    };
    const tin = (s, t, len, Hh, px, py, side) => (Px.MODE.snow ? Px.snowAt(side === 'L' ? 1 : 0.82, px, py) : Px.shadeD(Px.hex(COPPER), L[side] * (Math.floor(s) % 3 === 0 ? 0.86 : 1.08), px, py));
    const dorm = (x0, x1, y, z, n) => {
      for (let k = 0; k < n; k++) {
        const x = x0 + ((k + 0.5) * (x1 - x0)) / n - 0.07;
        sp.box(x, y - 0.1, x + 0.15, y + 0.02, z, z + 4.4, { left: W({ base: '#fffaf0', windows: { rows: [0.6], cols: [0.4], w: 2, h: 3 } }), right: Px.solid('#fffaf0', L.R), top: snowTop(COPPER) });
      }
    };
    // Huvudlängan
    mass(0.14, 0.2, 2.86, 1.3, 32);
    block(sp, 0.16, 0.24, 2.84, 1.28, 32, 39, tin);
    sp.gableX(0.16, 0.24, 2.84, 1.28, 39, 5, 0, R(COPPER, { flatMetal: true }), tin);
    dorm(0.2, 1.0, 1.28, 32.6, 3);
    dorm(2.0, 2.8, 1.28, 32.6, 3);
    for (const x of [0.4, 0.9, 2.0, 2.5]) chimney(sp, x, 0.7, 42, 50, '#e8d6a8');
    // Vänster flygel mot borggården
    mass(0.14, 1.3, 0.86, 2.4, 27);
    block(sp, 0.16, 1.3, 0.84, 2.38, 27, 32, tin);
    sp.gableY(0.16, 1.3, 0.84, 2.38, 32, 5, 0, R(COPPER, { flatMetal: true }), tin);
    dorm(0.16, 0.84, 2.38, 27.4, 2);
    // Mittparti med pelare och gavelfält
    const mid = 40;
    block(sp, 1.06, 1.1, 1.96, 1.5, 0, 6, { base: '#b9b0a0', bricks: true });
    block(sp, 1.06, 1.1, 1.96, 1.5, 6, mid, arches({ wall: ochre, z0: 2, z1: 12, per: 4.6, w: 2.8, bar: true, frame: '#fffaf0', dark: '#37557c' }), snowTop('#fffaf0'));
    block(sp, 1.4, 1.48, 1.62, 1.52, 0, 13, { base: '#fffaf0', door: { at: 'mid', w: 2, h: 10, color: '#23486e', side: 'L' } });
    stairs(sp, 1.14, 1.88, 1.62, 1.86, 3, 5);
    solid(sp, 1.1, 1.5, 1.92, 1.66, 0, 5, '#d9d2c2');
    for (let k = 0; k < 5; k++) column(sp, 1.15 + k * 0.178, 1.63, 5, 34);
    solid(sp, 1.06, 1.46, 1.96, 1.68, 34, 37, '#fffaf0');
    sp.gableY(1.06, 1.1, 1.96, 1.68, 37, 10, 0.02, R(COPPER, { flatMetal: true }), (s, t, len, Hh, px, py, side) => Px.col(t < 1 ? '#fffaf0' : '#3f6f9a', L[side]));
    emblem(sp, 1.51, 1.68, 41.4, CROWN, { y: '#ffd84a', r: '#d8403a' });
    // Central kupol med lanternin
    sp.cylinder(1.5, 0.8, 12, 42, 54, (t, hh, px, py, top) => {
      if (top) return null;
      const z = hh * 12;
      const f = 1.1 - (t + 1) * 0.2;
      if (z > 10 || z < 1.4) return Px.col('#fffaf0', f);
      return Math.floor((Math.asin(BM.clamp(t, -1, 1)) + 1.6) * 6) % 2 ? Px.col(z > 8.6 ? '#8fb4d4' : '#37557c') : Px.col('#f0d48c', f);
    });
    dome(sp, 1.5, 0.8, 12, 54, (dx, dy, k, px, py) => (Math.abs(k - 0.06) < 0.05 ? Px.col(GOLD, 1.05 - dx * 0.2) : copperDome(dx, dy, k, px, py)));
    sp.cylinder(1.5, 0.8, 3, 66, 72, (t, hh, px, py, top) => (top ? null : Math.abs((t * 2.5) % 1) < 0.45 ? Px.col('#fffaf0', 1.05 - (t + 1) * 0.15) : Px.col('#37557c')));
    sp.cone(1.5, 0.8, 4, 72, 6, (dx, dy, k, px, py) => Px.shadeD(Px.hex(GOLD), 1.2 - dx * 0.3, px, py));
    flag(sp, 1.5, 0.8, 78, 92);
    // Höger flygel
    mass(2.16, 1.3, 2.86, 2.4, 27);
    block(sp, 2.18, 1.3, 2.84, 2.38, 27, 32, tin);
    sp.gableY(2.18, 1.3, 2.84, 2.38, 32, 5, 0, R(COPPER, { flatMetal: true }), tin);
    dorm(2.18, 2.84, 2.38, 27.4, 2);
    // Fontän på borggården
    pool(sp, 1.3, 2.14, 1.76, 2.54);
    solid(sp, 1.49, 2.3, 1.57, 2.38, 1.4, 6, '#e6dcc4');
    if (Px.MODE.season !== 'winter') {
      const c = sp.p(1.53, 2.34, 6);
      for (const [dx, dy] of [[0, -1], [0, -2], [0, -3], [-1, -3], [1, -3], [-2, -2], [2, -2], [-3, 0], [3, 0], [-3, 1], [3, 1]]) sp.buf.set(c[0] + dx, c[1] + dy, Px.col(dy < -2 ? '#ffffff' : '#bfe6fa'));
    }
    // Klippta häckar, blommor och grind med förgyllda spetsar
    for (const x of [0.2, 0.4, 0.6, 0.8, 2.24, 2.44, 2.64, 2.84]) shrub(sp, x, 2.56, 0, 2.2);
    X().flowerBed(sp, 0.14, 2.66, 0.9, 2.82, 221);
    X().flowerBed(sp, 2.18, 2.66, 2.88, 2.82, 223);
    const fence = (s, t, len, Hh, px, py, side) => {
      if (side === 'L' && Math.abs(s - len / 2) < 4) return null;
      const post = Math.floor(s) % 8 === 0;
      if (post) return Px.col(t > Hh - 1 ? GOLD : '#e6dcc4', L[side] + 0.05);
      if (t > Hh - 2 || Math.floor(s) % 2) return t > Hh - 1 ? null : Px.col(t > Hh - 2 ? GOLD : '#2c3a4c', L[side] + 0.05);
      return null;
    };
    sp.wallL(0.04, 2.96, 2.95, 0, 6, fence);
    sp.wallR(0.04, 2.95, 2.96, 0, 6, fence);
    for (const x of [1.24, 1.76]) {
      solid(sp, x - 0.04, 2.9, x + 0.05, 2.98, 0, 9, '#efe6d0');
      goldTip(sp, x, 2.94, 10, 2);
    }
    return finish(sp);
  }

  BM.CivicSprites = {
    build(add) {
      add('stadshus_1_0', stadshus());
      add('skattekontor_1_0', skattekontor());
      add('tingsratt_1_0', tingsratt());
      add('museum_1_0', museum());
      add('palats_1_0', palats());
    }
  };
})();
