/* Borgmästaren – pixel art för turism, evenemang och forskning: hotell, sevärdheter, arenor och observatorium (View) */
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
  const T = () => BM.TechSprites.parts;
  const block = (...a) => Z().block(...a);
  const solid = (...a) => Z().solid(...a);
  const snowTop = (hex, f) => Z().snowTop(hex, f);

  /* ---------------- Gemensamma delar ---------------- */
  /** Gräsmatta som följer årstiden (en del av gården). */
  function lawn(sp, x0, y0, x1, y1) {
    const M = Px.MODE;
    const g = M.season === 'winter' ? '#879660' : M.season === 'autumn' ? '#95a94b' : '#73b34d';
    sp.flat(x0, y0, x1, y1, 0.1, (s, t, lx, ly, px, py) => (M.snow ? Px.snowAt(0.98, px, py) : Px.shadeD(Px.hex(g), H2(px, py, 7) < 0.12 ? 0.9 : 1, px, py)));
  }

  /** Vatten i en bassäng eller damm med kant. På vintern ligger isen. */
  function pool(sp, x0, y0, x1, y1, z, rim) {
    const ice = Px.MODE.season === 'winter';
    solid(sp, x0, y0, x1, y1, z || 0, (z || 0) + 1.2, rim || '#cfc6b4');
    sp.flat(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, (z || 0) + 1, (s, t, lx, ly, px, py) => (ice ? Px.shadeD(Px.hex('#cfe4f2'), 1, px, py) : Px.col((px * 2 + py * 3) % 11 < 2 ? '#bfe6fa' : '#3fa5e0')));
  }

  /** Flaggstång med vimpel i en färg. */
  function pennant(sp, x, y, z0, z1, hex) {
    sp.line3([x, y, z0], [x, y, z1], Px.col('#e8e8e2'));
    const p = sp.p(x, y, z1);
    for (let j = 0; j < 4; j++) for (let i = 1; i < 7 - j; i++) sp.buf.set(p[0] + i, p[1] + j, Px.col(hex, j === 0 ? 1.1 : 1));
  }

  /** Parasoll på en uteservering. */
  function parasol(sp, x, y, hex, z) {
    const z0 = z || 0;
    sp.line3([x, y, z0], [x, y, z0 + 6], Px.col('#f2efe6'));
    sp.cone(x, y, 3, z0 + 5, 2.4, (dx, dy, k, px) => Px.col(px % 2 ? hex : '#fff7e6', 1.05 - dx * 0.2));
  }

  /** Skylt med bokstäver rakt mot betraktaren. rows: tecken per rad, pal: färg per tecken. */
  function emblem(sp, x, y, z, rows, pal) {
    const c = sp.p(x, y, z);
    const x0 = Math.round(c[0] - rows[0].length / 2);
    const y0 = Math.round(c[1] - rows.length / 2);
    rows.forEach((r, j) => r.split('').forEach((ch, i) => pal[ch] && sp.buf.set(x0 + i, y0 + j, Px.col(pal[ch]))));
  }

  /** Lövträd eller gran. */
  const tree = (sp, u, v, s, seed) => X().tree(sp, u, v, s, seed);

  /** Liten bil på en parkering. */
  function car(sp, x, y, hex, alongY) {
    if (alongY) sp.box(x, y, x + 0.18, y + 0.3, 0.4, 3, { left: Px.solid(hex, 0.95), right: Px.solid(hex, 0.7), top: Px.solid(hex, 1.1) });
    else sp.box(x, y, x + 0.3, y + 0.18, 0.4, 3, { left: Px.solid(hex, 0.95), right: Px.solid(hex, 0.7), top: Px.solid(hex, 1.1) });
  }

  /** Parkering med målade rutor. */
  function parking(sp, x0, y0, x1, y1) {
    const M = Px.MODE;
    sp.flat(x0, y0, x1, y1, 0.15, (s, t, lx, ly, px, py) => {
      if (M.snow) return H2(px, py, 41) < 0.3 ? Px.col('#8d8f92') : Px.snowAt(0.94, px, py);
      if (Math.floor(s) % 6 === 0 && t > 1 && t < ly - 1) return Px.col('#e8e6de');
      return Px.shadeD(Px.hex('#6d7075'), H2(px, py, 43) < 0.1 ? 0.92 : 1, px, py);
    });
  }

  /* ======================= TURISTBYRÅ (1×1) ======================= */
  const INFO = ['ggggg', 'ggwgg', 'ggggg', 'ggwgg', 'ggwgg', 'ggwgg', 'ggggg'];
  function turistbyra() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 40);
    yard(sp, 'paved');
    sp.shadow(0.2, 0.18, 0.78, 0.72, 18);
    block(sp, 0.2, 0.18, 0.78, 0.72, 0, 11, { base: '#f3e4b4', trim: '#ffffff', windows: { rows: [3.5], w: 3, h: 4, gap: 3, margin: 2 }, door: { at: 'mid', w: 3, h: 6, color: '#2f7d32', side: 'L' } });
    sp.gableX(0.2, 0.18, 0.78, 0.72, 11, 7, 0.06, R('#2f7d32'), W({ base: '#f3e4b4', windows: { rows: [1], cols: [3], w: 2, h: 3 } }));
    // Markis över dörren
    sp.box(0.32, 0.72, 0.66, 0.82, 6.5, 7.5, { left: (s, t, len, H, px, py, side) => Px.col(Math.floor(s / 2) % 2 ? '#ffffff' : '#2f7d32', L[side]), right: Px.solid('#2f7d32', 0.7), top: snowTop('#3a9a3e') });
    // Grön skylt med vitt i på en stolpe
    sp.line3([0.88, 0.9, 0], [0.88, 0.9, 16], Px.col('#5b6168'));
    emblem(sp, 0.88, 0.9, 20, INFO, { g: '#2f9a3c', w: '#ffffff' });
    // Ställ med broschyrer
    solid(sp, 0.08, 0.78, 0.16, 0.92, 0, 4, '#c8403a');
    X().flowerBed(sp, 0.66, 0.78, 0.8, 0.94, 301);
    return finish(sp);
  }

  /* ======================= CAMPING & STUGBY (2×2) ======================= */
  function tent(sp, x0, y0, x1, y1, hex) {
    const M = Px.MODE;
    sp.gableX(x0, y0, x1, y1, 0, 7, 0, M.snow ? R(hex) : (u, v, lenB, px, py, part) => Px.shadeD(Px.hex(hex), part === 'back' ? 1.08 : 0.92, px, py), (s, t, len, H, px, py, side) => (Math.abs(s - len / 2) < 1.2 && t < 4 ? Px.col('#2a2a30') : Px.col(hex, 0.78)));
  }
  function cabin(sp, x0, y0, x1, y1, hex) {
    block(sp, x0, y0, x1, y1, 0, 7, { base: hex, planks: true, trim: '#f4f1e8', windows: { rows: [2.5], w: 2, h: 3, gap: 3, margin: 2 }, door: { at: 1.5, w: 2, h: 5, color: '#4e3424', side: 'L' } });
    sp.gableX(x0, y0, x1, y1, 7, 4.5, 0.05, R('#3c3e48'), W({ base: hex, planks: true }));
  }
  function camping() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 30);
    yard(sp, 'grass');
    X().path(sp, 0.9, 0.05, 1.12, 1.95);
    X().path(sp, 0.1, 0.9, 1.95, 1.08);
    // Stugor längs bakkanten
    cabin(sp, 0.12, 0.12, 0.55, 0.45, '#a63a2c');
    cabin(sp, 1.25, 0.12, 1.68, 0.45, '#c8a24a');
    // Tält och husvagn – på vintern står bara stugorna kvar
    if (M.season !== 'winter') {
      tent(sp, 0.15, 1.3, 0.55, 1.62, '#e8772e');
      tent(sp, 0.25, 0.55, 0.62, 0.82, '#3c95e0');
      tent(sp, 1.3, 1.25, 1.66, 1.55, '#5bc04a');
      // Husvagn med bil
      sp.box(1.28, 0.58, 1.78, 0.82, 0.5, 6, { left: W({ base: '#f2f0ea', band: { z: 3, h: 1, color: '#3c95e0' }, windows: { rows: [3.6], w: 2, h: 1.5, gap: 4, margin: 2 } }), right: Px.solid('#d8d6cf', 0.75), top: snowTop('#ffffff') });
      car(sp, 1.8, 0.56, '#5a5f6b', true);
      // Lägereld med stockar
      const c = sp.p(0.62, 1.46, 0);
      sp.buf.set(c[0], c[1] - 1, Px.col('#ffb020'));
      sp.buf.set(c[0] + 1, c[1] - 2, Px.col('#ff6a20'));
      sp.buf.set(c[0] - 1, c[1], Px.col('#5d3e24'));
      sp.buf.set(c[0] + 2, c[1], Px.col('#5d3e24'));
      X().bench(sp, 0.72, 1.62, true);
    }
    // Servicehus med dusch
    cabin(sp, 1.3, 1.62, 1.72, 1.9, '#7e97ad');
    tree(sp, 1.9, 0.2, 0.85, 71);
    tree(sp, 0.08, 1.9, 0.8, 73);
    pennant(sp, 1.02, 1.9, 0, 18, '#e04436');
    return finish(sp);
  }

  /* ======================= HOTELL (2×2) ======================= */
  function hotell() {
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 86);
    yard(sp, 'paved');
    sp.shadow(0.25, 0.15, 1.75, 1.45, 60);
    const wall = { base: '#e9dcc4', trim: '#bfa98a', windows: { rows: [12, 19, 26, 33, 40, 47, 54], w: 3, h: 4, gap: 3, margin: 3, lit: true } };
    block(sp, 0.25, 0.15, 1.75, 1.45, 0, 9, { base: '#7a5c48', shop: { z: 1, h: 6, glass: '#9fc6dc', frame: '#3a2a22' } });
    block(sp, 0.25, 0.15, 1.75, 1.45, 9, 60, wall);
    solid(sp, 0.22, 0.12, 1.78, 1.48, 60, 62, '#bfa98a');
    sp.flat(0.28, 0.18, 1.72, 1.42, 62, Px.flatRoof('#8a8f99', '#bfa98a', 1));
    // Skylt på taket
    sp.box(0.55, 0.7, 1.45, 0.78, 62, 70, { left: (s, t, len, H, px, py, side) => (t > 1.5 && t < H - 1.5 && s > 2 && s < len - 2 && (Math.floor(s) % 4 !== 3) ? Px.col('#ffd23f') : Px.col('#b8322a', L[side])), right: Px.solid('#8a241e', 0.75), top: Px.solid('#8a241e') });
    // Entré med baldakin, dörrvakt och flaggor
    sp.box(0.7, 1.45, 1.3, 1.85, 7.5, 8.5, { left: Px.solid('#b8322a', 0.95), right: Px.solid('#8a241e', 0.75), top: snowTop('#c8403a') });
    for (const x of [0.72, 1.28]) sp.line3([x, 1.83, 0], [x, 1.83, 7.5], Px.col('#d8c070'));
    for (const [x, c] of [[0.35, '#006aa7'], [0.5, '#e04436'], [1.55, '#2f7d32']]) pennant(sp, x, 1.9, 0, 22, c);
    car(sp, 1.4, 1.62, '#1b1a24');
    return finish(sp);
  }

  /* ======================= LYXHOTELL & SPA (3×3) ======================= */
  function lyxhotell() {
    const { mk, yard, finish } = h();
    const sp = mk(3, 3, 116);
    yard(sp, 'paved');
    lawn(sp, 1.7, 1.6, 2.95, 2.95);
    sp.shadow(0.2, 0.2, 1.6, 1.4, 90);
    // Höghuset i glas med guldfärgade band
    const tower = { base: '#4f7f9e', glassGrid: '#e8edf1' };
    block(sp, 0.2, 0.2, 1.6, 1.4, 0, 10, { base: '#d8c070', shop: { z: 1, h: 7, glass: '#bfe0f0', frame: '#6b5a2a' } });
    block(sp, 0.2, 0.2, 1.6, 1.4, 10, 92, tower);
    solid(sp, 0.18, 0.18, 1.62, 1.42, 92, 94, '#d8c070');
    // Takterrass med pool och parasoll
    sp.flat(0.24, 0.24, 1.56, 1.36, 94, Px.flatRoof('#c9b994', '#d8c070', 1));
    pool(sp, 0.4, 0.42, 1.1, 0.95, 94, '#f2ead2');
    parasol(sp, 1.3, 1.1, '#e04436', 94);
    // Låg spaflygel med glastak
    block(sp, 1.7, 0.2, 2.8, 1.35, 0, 12, { base: '#f2ead2', trim: '#d8c070', windows: { rows: [3], w: 5, h: 6, gap: 2, margin: 2, glass: '#5aa4c8' } });
    sp.gableX(1.7, 0.2, 2.8, 1.35, 12, 5, 0.04, Px.MODE.snow ? R('#bcd8e6', { flatMetal: true }) : (u, v, lenB, px, py) => Px.col((px + py) % 4 === 0 ? '#eef6fb' : '#86bedc'), Px.solid('#f2ead2', 0.8));
    // Utomhuspool, solstolar och parasoll i trädgården
    pool(sp, 1.9, 1.75, 2.75, 2.45);
    for (const [x, y, c] of [[1.8, 2.6, '#ffd23f'], [2.4, 2.7, '#3c95e0']]) parasol(sp, x, y, c);
    for (let i = 0; i < 3; i++) solid(sp, 2.0 + i * 0.25, 2.52, 2.18 + i * 0.25, 2.6, 0, 1.2, '#ffffff');
    // Uppfart med fontän
    pool(sp, 0.55, 1.75, 1.15, 2.25, 0, '#e6dcc4');
    sp.line3([0.85, 2.0, 1], [0.85, 2.0, 6], Px.col('#bfe6fa'));
    car(sp, 0.3, 2.55, '#1b1a24');
    car(sp, 0.8, 2.6, '#f2f2ee');
    for (const x of [0.25, 1.45]) X().lamp(sp, x, 2.9, 10);
    tree(sp, 2.88, 2.2, 0.8, 81);
    tree(sp, 1.75, 2.9, 0.7, 83);
    return finish(sp);
  }

  /* ======================= KONSTHALL (2×2) ======================= */
  function konsthall() {
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 40);
    yard(sp, 'paved');
    lawn(sp, 0.05, 1.3, 1.95, 1.95);
    sp.shadow(0.2, 0.15, 1.8, 1.25, 20);
    // Vit kub med stort glasparti och skylt
    const front = (s, t, len, H, px, py, side) => {
      if (side === 'L' && s > len * 0.42 && s < len - 2 && t > 1 && t < 11) {
        if (Math.floor(s) % 5 === 0 || Math.floor(t) === 6) return Px.col('#2a2a30', L[side]);
        return Px.glass(Px.col(t > 6 ? '#bfe0f0' : '#5d8fb0', L[side]));
      }
      if (t > 15 && t < 18 && s > 3 && s < len * 0.38) return Px.col(Math.floor(s) % 3 === 0 ? '#ffffff' : '#e04436', L[side]);
      return Px.shadeD(Px.hex('#f4f4f0'), L[side] * (t < 1 ? 0.85 : 1), px, py);
    };
    sp.box(0.2, 0.15, 1.8, 1.25, 0, 20, { left: front, right: W({ base: '#f4f4f0', windows: { rows: [12], w: 8, h: 3, gap: 4, margin: 3 } }), top: Px.flatRoof('#dcdcd6', '#ffffff', 1) });
    // Takljus
    for (const x of [0.45, 1.0]) sp.gableX(x, 0.35, x + 0.4, 0.95, 20, 3, 0, Px.MODE.snow ? R('#e9eff6') : (u, v, l, px, py) => Px.col('#9fd8ff', 0.95), Px.solid('#e4e4de'));
    // Skulpturer: röd båge och blå kub
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * Math.PI;
      const c = sp.p(0.4 + 0.4 * (1 - Math.cos(a)) / 2 * 1.4, 1.6, Math.sin(a) * 12);
      sp.buf.set(c[0], c[1], Px.col('#e04436'));
      sp.buf.set(c[0] + 1, c[1], Px.col('#b02a20'));
    }
    solid(sp, 1.4, 1.5, 1.62, 1.72, 0, 5, '#3c95e0');
    solid(sp, 1.46, 1.56, 1.56, 1.66, 5, 9, '#ffd23f');
    X().bench(sp, 0.95, 1.8, true);
    tree(sp, 1.85, 1.85, 0.7, 91);
    return finish(sp);
  }

  /* ======================= UTSIKTSTORN (1×1) ======================= */
  function utsiktstorn() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 76);
    yard(sp, 'grass');
    const wood = Px.col('#8a5a35');
    const woodD = Px.col('#5b3a22');
    const H = 52;
    // Fyra ben som lutar inåt, med kryssförband
    const legs = [[0.22, 0.22], [0.78, 0.22], [0.22, 0.78], [0.78, 0.78]];
    const top = (x, y) => [0.5 + (x - 0.5) * 0.55, 0.5 + (y - 0.5) * 0.55];
    for (const [x, y] of legs) {
      const t = top(x, y);
      sp.line3([x, y, 0], [t[0], t[1], H], x + y > 1.2 ? wood : woodD);
    }
    for (let k = 0; k < 4; k++) {
      const z0 = k * 13;
      const z1 = z0 + 13;
      const f0 = 1 - (z0 / H) * 0.45;
      const f1 = 1 - (z1 / H) * 0.45;
      const at = (x, y, f) => [0.5 + (x - 0.5) * f, 0.5 + (y - 0.5) * f];
      for (const [a, b] of [[legs[2], legs[3]], [legs[1], legs[3]]]) {
        const p0 = at(a[0], a[1], f0);
        const p1 = at(b[0], b[1], f1);
        const q0 = at(b[0], b[1], f0);
        const q1 = at(a[0], a[1], f1);
        sp.line3([p0[0], p0[1], z0], [p1[0], p1[1], z1], woodD);
        sp.line3([q0[0], q0[1], z0], [q1[0], q1[1], z1], woodD);
      }
    }
    // Trappa i mitten och plattform med räcke och tak
    sp.line3([0.5, 0.5, 0], [0.5, 0.5, H], Px.col('#a8784a'));
    solid(sp, 0.3, 0.3, 0.7, 0.7, H, H + 1.5, '#a8784a');
    Z().rail(sp, 0.3, 0.3, 0.7, 0.7, H + 1.5, '#8a5a35');
    for (const [x, y] of [[0.32, 0.32], [0.68, 0.32], [0.32, 0.68], [0.68, 0.68]]) sp.line3([x, y, H + 1.5], [x, y, H + 8], woodD);
    sp.cone(0.5, 0.5, 10, H + 8, 8, (dx, dy, k, px, py) => (Px.MODE.snow && k > 0.2 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.shadeD(Px.hex('#3c3e48'), 1.1 - dx * 0.25, px, py)));
    pennant(sp, 0.5, 0.5, H + 16, H + 21, '#006aa7');
    return finish(sp);
  }

  /* ======================= SJÖFARTSMUSEUM (2×2) ======================= */
  function sjofart() {
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 70);
    yard(sp, 'paved');
    sp.shadow(0.12, 0.1, 1.1, 1.85, 30);
    // Gammalt packhus i rött tegel med lastlucka i gaveln
    const brick = { base: '#9b3b2c', bricks: true, trim: '#e6d3ae', windows: { rows: [4, 12], w: 3, h: 4, gap: 4, margin: 3 }, door: { at: 'mid', w: 5, h: 8, color: '#4e3424', side: 'L' } };
    block(sp, 0.12, 0.1, 1.1, 1.85, 0, 20, brick);
    sp.gableY(0.12, 0.1, 1.1, 1.85, 20, 12, 0.05, R('#3c3e48'), (s, t, len, Hh, px, py, side) => (Math.abs(s - len / 2) < 2 && t < 6 ? Px.col('#4e3424', L[side]) : W({ base: '#9b3b2c', bricks: true })(s, t, len, Hh, px, py, side)));
    // Ankare på fasaden
    emblem(sp, 0.62, 1.85, 16, ['..w..', '.www.', '..w..', '..w..', 'w.w.w', '.www.'], { w: '#f2e6c8' });
    // Segelfartyg på stöttor i hamnen
    const hull = (s, t, len, Hh, px, py, side) => (t > Hh - 1.2 ? Px.col('#f2e6c8', L[side]) : Px.col(t < 2 ? '#2a2a30' : '#3a5478', L[side]));
    solid(sp, 1.35, 0.35, 1.45, 1.65, 0, 3, '#5b3a22');
    sp.box(1.25, 0.3, 1.75, 1.7, 3, 10, { left: hull, right: hull, top: Px.MODE.snow ? Px.solid('#e9eff6') : Px.solid('#a8784a') });
    sp.cone(1.5, 1.72, 4, 4, 6, () => Px.col('#3a5478', 0.8));
    for (const [y, H] of [[0.65, 44], [1.15, 50]]) {
      sp.line3([1.5, y, 10], [1.5, y, H], Px.col('#5b3a22'));
      // Segel (ihoprullade på rårna)
      for (const z of [H - 22, H - 12, H - 3]) sp.line3([1.5, y - 0.25, z], [1.5, y + 0.25, z], Px.col('#f2ead8'));
      pennant(sp, 1.5, y, H, H + 1, '#006aa7');
    }
    // Rigg
    sp.line3([1.5, 0.3, 11], [1.5, 0.65, 44], Px.col('#2a2a30'));
    sp.line3([1.5, 1.7, 11], [1.5, 1.15, 50], Px.col('#2a2a30'));
    for (const x of [0.2, 1.0]) X().lamp(sp, x, 1.95, 11);
    return finish(sp);
  }

  /* ======================= FYR (1×1) ======================= */
  function fyr() {
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 96);
    yard(sp, 'gravel');
    // Klippor runt foten
    for (const [x, y, r] of [[0.2, 0.75, 3], [0.8, 0.3, 2.5], [0.75, 0.8, 3.5]]) {
      const c = sp.p(x, y, 0);
      sp.buf.ellipse(c[0], c[1] - 1, r, r * 0.6, (dx, dy, px, py) => (Px.MODE.snow && dy < 0 ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#8f8a80'), 1.1 - dx * 0.2 - dy * 0.2, px, py)));
    }
    // Vitt fyrvaktarhus
    block(sp, 0.1, 0.12, 0.45, 0.5, 0, 7, { base: '#f4f1e8', windows: { rows: [2.5], w: 2, h: 3, gap: 3, margin: 2 } });
    sp.gableX(0.1, 0.12, 0.45, 0.5, 7, 4, 0.04, R('#a63a2c'), W({ base: '#f4f1e8' }));
    // Tornet: röda och vita band som smalnar uppåt
    const H = 62;
    for (let k = 0; k < 8; k++) {
      const z0 = (k * H) / 8;
      const z1 = ((k + 1) * H) / 8;
      const r = 6 - k * 0.35;
      sp.cylinder(0.6, 0.6, r, z0, z1, (t, hh, px, py, top) => (top ? Px.col('#3c3e48') : Px.shadeD(Px.hex(k % 2 ? '#f4f1e8' : '#c8312c'), 1.1 - (t + 1) * 0.22, px, py)));
    }
    // Galleri, lanternin med ljus och kupol
    sp.cylinder(0.6, 0.6, 5.5, H, H + 1.5, (t, hh, px, py, top) => Px.col('#2a2a30', top ? 1.2 : 1));
    sp.cylinder(0.6, 0.6, 3.5, H + 1.5, H + 8, (t, hh, px, py, top) => (top ? null : Math.abs(t) > 0.8 ? Px.col('#2a2a30') : Px.col(t < 0 ? '#fff4b0' : '#ffd23f')));
    T().dome(sp, 0.6, 0.6, 3.5, H + 8, (dx, dy, k, px, py) => (Px.MODE.snow && k > 0.5 ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#c8312c'), 1.1 - dx * 0.3, px, py)));
    const lamp = sp.p(0.6, 0.6, H + 5);
    return finish(sp, { lights: [[Math.round(lamp[0]) - 2, Math.round(lamp[1]), '#fff4b0'], [Math.round(lamp[0]) + 2, Math.round(lamp[1]), '#fff4b0']] });
  }

  /* ======================= NÖJESFÄLT (3×3) ======================= */
  function nojesfalt() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(3, 3, 100);
    yard(sp, 'paved');
    lawn(sp, 0.05, 2.3, 1.2, 2.95);
    // Berg- och dalbana längs bakkanten
    const track = [];
    for (let k = 0; k <= 80; k++) {
      const u = k / 80;
      const x = 0.15 + u * 2.7;
      const y = 0.2 + 0.12 * Math.sin(u * 9);
      const z = 6 + 26 * Math.abs(Math.sin(u * Math.PI * 2.2)) * (1 - u * 0.35);
      track.push([x, y, z]);
    }
    for (let k = 0; k < track.length; k += 6) sp.line3([track[k][0], track[k][1], 0], track[k], Px.col('#8a8f99'));
    for (let k = 1; k < track.length; k++) {
      sp.line3(track[k - 1], track[k], Px.col('#e04436'));
      sp.line3([track[k - 1][0], track[k - 1][1] + 0.04, track[k - 1][2]], [track[k][0], track[k][1] + 0.04, track[k][2]], Px.col('#b02a20'));
    }
    // Pariserhjul: ett hjul rakt mot betraktaren
    const c = sp.p(2.3, 1.3, 46);
    const r = 30;
    const ring = (rr, col) => {
      for (let a = 0; a < Math.PI * 2; a += 0.02) sp.buf.set(Math.round(c[0] + Math.cos(a) * rr), Math.round(c[1] + Math.sin(a) * rr), col);
    };
    ring(r, Px.col('#f4f1e8'));
    ring(r - 1, Px.col('#c9c5ba'));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      sp.buf.line(c[0], c[1], c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, Px.col('#d8d4ca'));
    }
    const cabs = ['#e04436', '#3c95e0', '#ffd23f', '#5bc04a', '#c06bff', '#ff7aa8'];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const x = Math.round(c[0] + Math.cos(a) * r);
      const y = Math.round(c[1] + Math.sin(a) * r);
      sp.buf.fillRect(x - 2, y + 1, 4, 3, Px.col(cabs[k % cabs.length]));
      sp.buf.set(x - 1, y + 2, Px.col('#fff4d8'));
    }
    // Ben till hjulet
    const g = sp.p(2.3, 1.3, 0);
    sp.buf.line(c[0], c[1], g[0] - 10, g[1], Px.col('#8a8f99'));
    sp.buf.line(c[0], c[1], g[0] + 10, g[1], Px.col('#8a8f99'));
    sp.buf.line(c[0] + 1, c[1], g[0] - 9, g[1], Px.col('#5b6168'));
    // Karusell med randigt tält
    sp.cylinder(0.75, 1.55, 11, 0, 2, (t, hh, px, py, top) => Px.col(top ? (M.snow ? '#e9eff6' : '#d9b45c') : '#8a5a35', 1.05 - (t + 1) * 0.15));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const p = sp.p(0.75 + Math.cos(a) * 0.45, 1.55 + Math.sin(a) * 0.45, 2);
      sp.buf.line(p[0], p[1], p[0], p[1] - 9, Px.col('#d8c070'));
      sp.buf.fillRect(p[0] - 1, p[1] - 4, 3, 2, Px.col(cabs[k % cabs.length]));
    }
    sp.cone(0.75, 1.55, 12, 11, 9, (dx, dy, k, px, py) => (M.snow && k > 0.2 ? Px.snowAt(1 - dx * 0.2, px, py) : Px.col(Math.floor((Math.atan2(dy, dx) + Math.PI) * 2.5) % 2 ? '#e04436' : '#fff4d8', 1.08 - dx * 0.25)));
    pennant(sp, 0.75, 1.55, 20, 25, '#ffd23f');
    // Biljettkiosk och godisstånd
    block(sp, 1.4, 2.4, 1.75, 2.7, 0, 7, { base: '#ff7aa8', shop: { z: 2, h: 3, glass: '#fff4d8', frame: '#ffffff' } });
    sp.gableX(1.4, 2.4, 1.75, 2.7, 7, 3, 0.05, R('#ffffff'), Px.solid('#ffffff'));
    block(sp, 2.1, 2.45, 2.45, 2.75, 0, 7, { base: '#3c95e0', shop: { z: 2, h: 3, glass: '#fff4d8', frame: '#ffffff' } });
    sp.gableX(2.1, 2.45, 2.45, 2.75, 7, 3, 0.05, R('#ffd23f'), Px.solid('#ffd23f'));
    // Ingångsbåge
    for (const x of [0.2, 0.9]) solid(sp, x, 2.85, x + 0.08, 2.93, 0, 16, '#c06bff');
    sp.box(0.18, 2.84, 1.0, 2.94, 16, 20, { left: (s, t, len, Hh, px, py, side) => (t > 1 && t < 3 && Math.floor(s) % 3 !== 0 ? Px.col('#ffd23f') : Px.col('#c06bff', L[side])), right: Px.solid('#8e4fc0', 0.7), top: snowTop('#c06bff') });
    tree(sp, 2.85, 2.85, 0.7, 101);
    tree(sp, 0.12, 0.95, 0.8, 103);
    const lights = [];
    for (let k = 0; k < 12; k += 2) {
      const a = (k / 12) * Math.PI * 2;
      lights.push([Math.round(c[0] + Math.cos(a) * (r - 6)), Math.round(c[1] + Math.sin(a) * (r - 6)), cabs[k % cabs.length]]);
    }
    return finish(sp, { lights: lights });
  }

  /* ======================= DJURPARK (3×3) ======================= */
  /** Ett djur som pixlar: kropp, huvud och ben. */
  function animal(sp, x, y, kind) {
    const c = sp.p(x, y, 0);
    const X0 = Math.round(c[0]);
    const Y0 = Math.round(c[1]);
    const b = sp.buf;
    if (kind === 'elk') {
      const brown = Px.col('#5b3a22');
      b.fillRect(X0 - 3, Y0 - 6, 6, 3, brown);
      b.fillRect(X0 - 3, Y0 - 3, 1, 3, brown);
      b.fillRect(X0 + 2, Y0 - 3, 1, 3, brown);
      b.fillRect(X0 + 3, Y0 - 8, 2, 3, brown);
      b.set(X0 + 2, Y0 - 10, Px.col('#d8c8a4'));
      b.set(X0 + 3, Y0 - 9, Px.col('#d8c8a4'));
      b.set(X0 + 5, Y0 - 10, Px.col('#d8c8a4'));
      b.set(X0 + 5, Y0 - 9, Px.col('#d8c8a4'));
    } else if (kind === 'bear') {
      const br = Px.col('#6e4a2c');
      b.fillRect(X0 - 3, Y0 - 5, 6, 4, br);
      b.fillRect(X0 + 2, Y0 - 6, 3, 3, br);
      b.set(X0 + 2, Y0 - 7, br);
      b.fillRect(X0 - 3, Y0 - 1, 2, 1, br);
      b.fillRect(X0 + 1, Y0 - 1, 2, 1, br);
      b.set(X0 + 4, Y0 - 5, Px.col('#1b1a24'));
    } else if (kind === 'seal') {
      b.fillRect(X0 - 2, Y0 - 2, 5, 2, Px.col('#5f6670'));
      b.fillRect(X0 + 2, Y0 - 3, 2, 1, Px.col('#5f6670'));
    } else if (kind === 'flamingo') {
      const p = Px.col('#f08cb0');
      b.fillRect(X0 - 1, Y0 - 6, 3, 2, p);
      b.set(X0 + 1, Y0 - 8, p);
      b.set(X0 + 1, Y0 - 7, p);
      b.set(X0 + 2, Y0 - 8, p);
      b.set(X0, Y0 - 4, Px.col('#c86a8a'));
      b.set(X0, Y0 - 3, Px.col('#c86a8a'));
      b.set(X0, Y0 - 2, Px.col('#c86a8a'));
    }
  }
  function fenceArea(sp, x0, y0, x1, y1) {
    const sh = (s, t, len, H, px, py, side) => (Math.floor(s) % 3 === 0 || t > H - 0.8 ? Px.col('#8a5a35', L[side]) : null);
    sp.wallL(x0, x1, y1, 0, 3, sh);
    sp.wallR(y0, y1, x1, 0, 3, sh);
  }
  function djurpark() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(3, 3, 56);
    yard(sp, 'grass');
    X().path(sp, 1.35, 0.05, 1.6, 2.95);
    X().path(sp, 0.05, 1.4, 2.95, 1.62);
    // Älghage med granar
    fenceArea(sp, 0.08, 0.08, 1.25, 1.3);
    tree(sp, 0.25, 0.3, 0.9, 111);
    tree(sp, 0.95, 0.25, 0.8, 113);
    animal(sp, 0.55, 0.85, 'elk');
    animal(sp, 0.95, 1.05, 'elk');
    // Björnberget
    fenceArea(sp, 1.72, 0.08, 2.92, 1.3);
    const rock = sp.p(2.4, 0.55, 0);
    sp.buf.ellipse(rock[0], rock[1] - 5, 14, 8, (dx, dy, px, py) => (M.snow && dy < 0 ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#8f8a80'), 1.1 - dx * 0.2 - dy * 0.25, px, py)));
    if (M.season !== 'winter') {
      animal(sp, 2.1, 1.0, 'bear');
      animal(sp, 2.6, 1.1, 'bear');
    }
    // Sälbassäng
    pool(sp, 0.15, 1.8, 1.15, 2.8);
    if (M.season !== 'winter') {
      animal(sp, 0.5, 2.2, 'seal');
      animal(sp, 0.8, 2.5, 'seal');
    }
    // Fågelvoljär under nätkupol
    lawn(sp, 1.8, 1.8, 2.85, 2.85);
    if (M.season !== 'winter') {
      animal(sp, 2.2, 2.4, 'flamingo');
      animal(sp, 2.45, 2.2, 'flamingo');
    }
    T().dome(sp, 2.32, 2.32, 15, 0, (dx, dy, k, px, py) => ((px + py) % 5 === 0 || (px - py + 100) % 5 === 0 ? Px.col('#e8ecef', 1.05 - dx * 0.2) : null));
    // Entré med skylt
    for (const x of [1.3, 1.65]) solid(sp, x, 2.85, x + 0.06, 2.91, 0, 14, '#5b3a22');
    sp.box(1.28, 2.84, 1.73, 2.92, 14, 18, { left: (s, t, len, Hh, px, py, side) => (t > 1 && t < 3 && Math.floor(s) % 3 !== 0 ? Px.col('#f4f1e8') : Px.col('#2f7d32', L[side])), right: Px.solid('#205a24', 0.7), top: snowTop('#2f7d32') });
    return finish(sp);
  }

  /* ======================= TEKNIKMUSEUM (3×3) ======================= */
  function teknikmuseum() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(3, 3, 120);
    yard(sp, 'paved');
    sp.shadow(0.15, 0.15, 2.1, 1.9, 36);
    // Gammal verkstadshall i tegel med sågtandstak
    block(sp, 0.15, 0.15, 2.1, 1.9, 0, 22, { base: '#a6503a', bricks: true, trim: '#e6d3ae', windows: { rows: [5, 13], w: 4, h: 5, gap: 3, margin: 3 }, door: { at: 'mid', w: 6, h: 10, color: '#3a5478', side: 'L' } });
    for (let k = 0; k < 4; k++) {
      const y0 = 0.15 + k * 0.4375;
      sp.gableX(0.15, y0, 2.1, y0 + 0.4375, 22, 7, 0, (u, v, lenB, px, py, part) => (part === 'front' ? (M.snow ? Px.snowAt(0.95, px, py) : Px.shadeD(Px.hex('#5a5f6b'), 0.95, px, py)) : Px.glass(Px.col('#9fd8ff', 0.95))), null);
    }
    // Skylt
    sp.box(0.5, 1.9, 1.75, 1.95, 16, 20, { left: (s, t, len, H, px, py, side) => (t > 1 && t < 3 && Math.floor(s) % 3 !== 0 ? Px.col('#ffd23f') : Px.col('#1f5fa8', L[side])), right: Px.solid('#1f5fa8', 0.7) });
    // Rymdraket på gården
    const rx = 2.55;
    const ry = 0.7;
    sp.cylinder(rx, ry, 4, 4, 82, (t, hh, px, py, top) => (top ? null : Px.shadeD(Px.hex(hh > 0.4 && hh < 0.47 ? '#1b1a24' : hh > 0.85 ? '#c8312c' : '#f4f4f0'), 1.1 - (t + 1) * 0.22, px, py)));
    sp.cone(rx, ry, 4, 82, 14, (dx, dy, k, px, py) => Px.shadeD(Px.hex('#c8312c'), 1.1 - dx * 0.3, px, py));
    for (const [dx, dy] of [[-0.18, 0], [0.18, 0], [0, 0.18]]) solid(sp, rx + dx - 0.04, ry + dy - 0.04, rx + dx + 0.04, ry + dy + 0.04, 0, 14, '#c8312c');
    solid(sp, rx - 0.3, ry - 0.3, rx + 0.3, ry + 0.3, 0, 4, '#8a8f99');
    // Ånglok på ett stycke räls
    sp.flat(0.3, 2.35, 2.3, 2.55, 0.3, (s, t, lx, ly, px, py) => (Math.floor(s) % 3 === 0 ? Px.col('#8a5a35') : Math.abs(t - ly / 2) > 1.2 && Math.abs(t - ly / 2) < 2 ? Px.col('#c9ccd2') : M.snow ? Px.snowAt(0.95, px, py) : Px.col('#a8a294')));
    sp.box(0.5, 2.32, 1.5, 2.58, 1.5, 9, { left: W({ base: '#1b1a24', band: { z: 6, h: 1, color: '#c8312c' } }), right: Px.solid('#1b1a24', 0.8), top: snowTop('#2a2a30') });
    sp.box(1.5, 2.3, 1.9, 2.6, 1.5, 13, { left: W({ base: '#1b1a24', windows: { rows: [7], w: 3, h: 3, gap: 3, margin: 3 } }), right: Px.solid('#1b1a24', 0.8), top: snowTop('#c8312c') });
    sp.cylinder(0.65, 2.45, 2, 9, 14, (t, hh, px, py, top) => Px.col(top ? '#2a2a30' : '#1b1a24', 1.05 - (t + 1) * 0.15));
    for (const x of [0.65, 1.0, 1.35, 1.7]) {
      const p = sp.p(x, 2.58, 2);
      sp.buf.ellipse(p[0], p[1], 2.2, 2.2, (dx, dy) => Px.col(Math.hypot(dx, dy) > 0.6 ? '#c8312c' : '#2a2a30'));
    }
    // Propellerflygplan på taket
    const pc = sp.p(1.1, 1.0, 30);
    sp.buf.fillRect(pc[0] - 12, pc[1] - 1, 24, 2, Px.col('#d8c070'));
    sp.buf.fillRect(pc[0] - 3, pc[1] - 3, 9, 4, Px.col('#e8e4da'));
    sp.buf.fillRect(pc[0] + 6, pc[1] - 2, 1, 4, Px.col('#2a2a30'));
    sp.buf.fillRect(pc[0] - 6, pc[1] - 4, 2, 2, Px.col('#d8c070'));
    sp.line3([1.1, 1.0, 22], [1.1, 1.0, 29], Px.col('#5b6168'));
    return finish(sp);
  }

  /* ======================= KONSERTHUS (3×3) ======================= */
  function konserthus() {
    const { mk, yard, finish } = h();
    const sp = mk(3, 3, 84);
    yard(sp, 'paved');
    sp.shadow(0.2, 0.2, 2.6, 2.1, 50);
    // Scentorn i ljus kalksten längst bak, med ett fönsterband högt upp
    block(sp, 0.35, 0.25, 1.6, 1.0, 0, 42, { base: '#cfc3a6', trim: '#e6dcc4', windows: { rows: [34], w: 6, h: 3, gap: 3, margin: 3 } });
    solid(sp, 0.33, 0.23, 1.62, 1.02, 42, 44, '#5fa58c');
    // Salongen med kopparfärgat vågtak
    block(sp, 0.2, 0.9, 2.6, 2.1, 0, 26, { base: '#e6dcc4', trim: '#b8a988', windows: { rows: [16], w: 4, h: 5, gap: 2, margin: 3 } });
    for (let k = 0; k < 3; k++) {
      const x0 = 0.2 + k * 0.8;
      sp.gableY(x0, 0.9, x0 + 0.8, 2.1, 26, 10, 0.03, R('#5fa58c', { flatMetal: true }), Px.solid('#d8cdb4', 0.95));
    }
    // Foajé i glas mot torget
    const foy = (s, t, len, H, px, py, side) => {
      if (t < 1 || t > H - 1 || Math.floor(s) % 5 === 0) return Px.col('#2a2a30', L[side]);
      return Px.glass(Px.col(t > H * 0.55 ? '#d8ecf8' : (Math.floor(s / 5) + Math.floor(t / 4)) % 4 === 0 ? '#f6d77a' : '#6f9fc0', L[side]));
    };
    sp.box(0.5, 2.1, 2.3, 2.5, 0, 16, { left: foy, right: foy, top: Px.flatRoof('#cfc6b4', '#e6dcc4', 1) });
    // Trappa och torg med fontän och lyktor
    for (let k = 0; k < 3; k++) solid(sp, 0.6, 2.5 + k * 0.08, 2.2, 2.58 + k * 0.08, 0, 2.4 - k * 0.8, '#d9d2c2');
    pool(sp, 2.45, 2.55, 2.9, 2.9, 0, '#e6dcc4');
    for (const x of [0.3, 1.4, 2.35]) X().lamp(sp, x, 2.85, 12);
    // Affischpelare
    sp.cylinder(0.25, 2.55, 2.5, 0, 12, (t, hh, px, py, top) => Px.col(top ? '#2f7d32' : Math.floor(hh * 6) % 2 ? '#ffd23f' : '#e04436', 1.05 - (t + 1) * 0.15));
    return finish(sp);
  }

  /* ======================= EVENEMANGSHALL (3×3) ======================= */
  function eventhall() {
    const { mk, yard, finish } = h();
    const sp = mk(3, 3, 60);
    yard(sp, 'paved');
    parking(sp, 0.1, 2.3, 2.9, 2.9);
    sp.shadow(0.15, 0.2, 2.75, 2.1, 30);
    // Stor hall i plåt med färgade band och välvt tak
    const wl = (s, t, len, H, px, py, side) => {
      if (s > len / 2 - 10 && s < len / 2 + 10 && t < 9) {
        if (Math.floor(s) % 4 === 0 || t > 8.2) return Px.col('#2a3038', L[side]);
        return Px.glass(Px.col('#7fb6d8', L[side] * (t > 5 ? 1.05 : 0.95)));
      }
      if (t > 12 && t < 16) {
        const k = Math.floor(s / 10) % 3;
        return Px.col(['#e04436', '#ffd23f', '#3c95e0'][k], L[side]);
      }
      return W({ base: '#d7dbe0', corrugated: true })(s, t, len, H, px, py, side);
    };
    sp.box(0.15, 0.2, 2.75, 2.1, 0, 22, { left: wl, right: W({ base: '#c9ced4', corrugated: true, band: { z: 12, h: 4, color: '#3c95e0' }, windows: { rows: [4], w: 5, h: 3, gap: 5, margin: 4 } }) });
    for (let k = 0; k < 5; k++) {
      const x0 = 0.15 + k * 0.52;
      sp.gableY(x0, 0.2, x0 + 0.52, 2.1, 22, 5, 0.02, R('#8b97a3', { flatMetal: true }), W({ base: '#d7dbe0', corrugated: true }));
    }
    // Flaggor framför entrén
    ['#e04436', '#ffd23f', '#3c95e0', '#5bc04a', '#c06bff'].forEach((c, i) => pennant(sp, 0.5 + i * 0.45, 2.2, 0, 24, c));
    car(sp, 0.4, 2.55, '#d94a3a');
    car(sp, 1.3, 2.6, '#3a78d9');
    car(sp, 2.2, 2.55, '#f2f2ee');
    return finish(sp);
  }

  /* ======================= STORARENA (4×4) ======================= */
  function storarena() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(4, 4, 72);
    yard(sp, 'paved');
    const P = { x0: 0.95, y0: 0.95, x1: 3.3, y1: 3.3 };
    // Gräsplan med linjer
    sp.flat(P.x0, P.y0, P.x1, P.y1, 0.3, (s, t, lx, ly, px, py) => {
      const u = s / lx;
      const v = t / ly;
      const lw = 0.012;
      let white = u < lw * 2 || v < lw * 2 || u > 1 - lw * 2 || v > 1 - lw * 2 || Math.abs(u - 0.5) < lw;
      if (Math.abs(Math.hypot((u - 0.5) * lx, (v - 0.5) * ly) - 7) < 0.6) white = true;
      if ((u < 0.16 || u > 0.84) && (Math.abs(v - 0.27) < lw || Math.abs(v - 0.73) < lw)) white = true;
      if ((Math.abs(u - 0.16) < lw || Math.abs(u - 0.84) < lw) && v > 0.27 && v < 0.73) white = true;
      if (M.snow) return white ? Px.col('#d6dde6') : Px.snowAt(1 - (Math.floor(u * 10) % 2) * 0.04, px, py);
      if (white) return Px.col('#f4f6f0');
      return Px.shadeD(Px.hex(M.season === 'winter' ? '#6f8f50' : '#4fa63c'), Math.floor(u * 12) % 2 ? 1.06 : 0.94, px, py);
    });
    for (const u of [P.x0 + 0.05, P.x1 - 0.05]) {
      const cy = (P.y0 + P.y1) / 2;
      sp.line3([u, cy - 0.24, 0], [u, cy - 0.24, 5], Px.col('#ffffff'));
      sp.line3([u, cy + 0.24, 0], [u, cy + 0.24, 5], Px.col('#ffffff'));
      sp.line3([u, cy - 0.24, 5], [u, cy + 0.24, 5], Px.col('#ffffff'));
    }
    // Höga läktare bak och till vänster, låga läktare fram så att planen syns
    const stand = X().stand;
    stand(sp, 0.85, 0.08, 3.9, 0.9, true, 9, 21);
    stand(sp, 0.08, 0.85, 0.9, 3.9, false, 9, 23);
    stand(sp, 0.08, 0.08, 0.85, 0.85, true, 9, 25);
    stand(sp, 0.95, 3.4, 3.4, 3.88, true, 2, 27);
    stand(sp, 3.4, 0.95, 3.88, 3.4, false, 2, 29);
    // Tak över de höga läktarna
    const roofTop = M.snow ? Px.solid('#eef3f8') : Px.solid('#d6dade');
    sp.box(0.02, 0.02, 3.95, 0.5, 34, 36, { left: Px.solid('#b8bec6', 0.9), right: Px.solid('#9aa0a8', 0.75), top: roofTop });
    sp.box(0.02, 0.5, 0.5, 3.95, 34, 36, { left: Px.solid('#b8bec6', 0.9), right: Px.solid('#9aa0a8', 0.75), top: roofTop });
    for (const [x, y] of [[0.5, 0.5], [3.9, 0.5], [0.5, 3.9]]) sp.line3([x, y, 20], [x, y, 34], Px.col('#8a8f99'));
    // Strålkastare och storbildsskärm
    const flood = X().floodlight;
    flood(sp, 3.92, 0.08, 52);
    flood(sp, 0.08, 3.92, 52);
    flood(sp, 3.92, 3.92, 30);
    sp.box(1.9, 0.5, 2.6, 0.56, 36, 44, { left: (s, t, len, H, px, py, side) => (t < 1 || t > H - 1 || s < 1 || s > len - 1 ? Px.col('#1b1a24') : Px.col(Math.floor(s / 3) % 2 ? '#3c95e0' : '#5bc04a', 0.9)), right: Px.solid('#1b1a24') });
    return finish(sp, { pitch: P, sport: 'football' });
  }

  /* ======================= HOCKEYARENA (4×4) ======================= */
  function ishall() {
    const { mk, yard, finish } = h();
    const sp = mk(4, 4, 66);
    yard(sp, 'paved');
    parking(sp, 3.2, 0.1, 3.9, 3.9);
    ['#d94a3a', '#3a78d9', '#f2f2ee', '#5a5f6b', '#ffd23f'].forEach((c, i) => car(sp, 3.35, 0.4 + i * 0.7, c, true));
    sp.shadow(0.15, 0.15, 3.05, 3.3, 40);
    // Arenan: glasentré mitt på, LED-band och skylt
    const wl = (s, t, len, H, px, py, side) => {
      if (s > len / 2 - 12 && s < len / 2 + 12 && t < 12) {
        if (Math.floor(s) % 4 === 0 || t > 11.2) return Px.col('#2a3038', L[side]);
        return Px.glass(Px.col((Math.floor(s / 4) + Math.floor(t / 4)) % 5 === 0 ? '#f6d77a' : '#7fb6d8', L[side] * (t > 6 ? 1.05 : 0.95)));
      }
      if (t > 16 && t < 20) return (Math.floor(s) % 2 && t > 17 && t < 19 && s > len / 2 - 14 && s < len / 2 + 14) ? Px.col('#ffffff') : Px.col('#1f5fa8', L[side]);
      return W({ base: '#d7dbe0', corrugated: true })(s, t, len, H, px, py, side);
    };
    const wr = W({ base: '#c9ced4', corrugated: true, band: { z: 16, h: 4, color: '#1f5fa8' }, windows: { rows: [5], w: 4, h: 3, gap: 4, margin: 4 } });
    sp.box(0.15, 0.15, 3.05, 3.3, 0, 26, { left: wl, right: wr });
    // Välvt tak i flera fall
    for (let k = 0; k < 4; k++) {
      const y0 = 0.15 + k * 0.7875;
      sp.gableX(0.15, y0, 3.05, y0 + 0.7875, 26, 8, 0.02, R('#8b97a3', { flatMetal: true }), W({ base: '#d7dbe0', corrugated: true }));
    }
    // Torg med staty (hockeyspelare) och flaggor
    solid(sp, 0.5, 3.45, 0.75, 3.7, 0, 3, '#b9b2a4');
    emblem(sp, 0.62, 3.58, 10, ['.kk.', '.kk.', 'bbbb', '.bb.', '.bb.', 'k..k'], { k: '#2a2a30', b: '#1f5fa8' });
    ['#1f5fa8', '#e04436', '#ffd23f'].forEach((c, i) => pennant(sp, 1.4 + i * 0.5, 3.6, 0, 22, c));
    return finish(sp, { sport: 'hockey' });
  }

  /* ======================= OBSERVATORIUM (2×2) ======================= */
  function observatorium() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 64);
    yard(sp, 'grass');
    X().path(sp, 0.9, 1.4, 1.12, 1.95);
    sp.shadow(0.3, 0.2, 1.7, 1.45, 30);
    // Lågt kontorshus
    block(sp, 0.15, 0.95, 0.85, 1.5, 0, 10, { base: '#efe9da', windows: { rows: [3.5], w: 3, h: 4, gap: 3, margin: 2 }, door: { at: 'mid', w: 3, h: 6, color: '#3a5478', side: 'L' } });
    solid(sp, 0.13, 0.93, 0.87, 1.52, 10, 11, '#d8d2c2');
    // Rund byggnad med kupol och öppen lucka
    sp.cylinder(1.1, 0.8, 15, 0, 22, (t, hh, px, py, top) => (top ? Px.col('#d8d2c2') : Px.shadeD(Px.hex(hh > 0.88 ? '#d8d2c2' : '#f4f1e8'), 1.12 - (t + 1) * 0.22, px, py)));
    for (let k = 0; k < 3; k++) {
      const a = -0.6 + k * 0.6;
      const p = sp.p(1.1 + Math.cos(a + 0.8) * 0.68, 0.8 + Math.sin(a + 0.8) * 0.68, 9);
      sp.buf.fillRect(Math.round(p[0]), Math.round(p[1]), 2, 4, Px.col('#3a5478'));
    }
    T().dome(sp, 1.1, 0.8, 15, 22, (dx, dy, k, px, py) => {
      if (Math.abs(dx - 0.15) < 0.12 && dy < 0.2) return Px.col('#1b1a24');
      if (M.snow && k > 0.5) return Px.snowAt(1 - dx * 0.2, px, py);
      return Px.shadeD(Px.hex('#e8edf1'), 1.12 - dx * 0.25 - dy * 0.1, px, py);
    });
    // Teleskopet sticker ut ur luckan
    const tp = sp.p(1.1, 0.8, 34);
    sp.buf.line(tp[0] + 2, tp[1], tp[0] + 7, tp[1] - 7, Px.col('#5b6168'));
    sp.buf.line(tp[0] + 3, tp[1], tp[0] + 8, tp[1] - 7, Px.col('#8a8f99'));
    tree(sp, 1.85, 1.8, 0.75, 121);
    tree(sp, 0.15, 0.2, 0.8, 123);
    X().bench(sp, 1.3, 1.75, true);
    return finish(sp);
  }

  /* ======================= FORSKNINGSLABB (2×2) ======================= */
  function forskningslab() {
    const { mk, yard, finish } = h();
    const sp = mk(2, 2, 60);
    yard(sp, 'paved');
    lawn(sp, 0.05, 1.55, 1.95, 1.95);
    sp.shadow(0.15, 0.15, 1.85, 1.45, 34);
    // Vit byggnad med glasband
    const wall = (s, t, len, H, px, py, side) => {
      if ((t > 4 && t < 9) || (t > 14 && t < 19) || (t > 24 && t < 29)) {
        if (Math.floor(s) % 6 === 0) return Px.col('#e8ecef', L[side]);
        return Px.glass(Px.col((Math.floor(s / 6) + Math.floor(t)) % 7 === 0 ? '#f6d77a' : '#4f8fb8', L[side]));
      }
      return Px.shadeD(Px.hex('#f4f6f8'), L[side] * (t < 1 ? 0.85 : 1), px, py);
    };
    sp.box(0.15, 0.15, 1.85, 1.45, 0, 32, { left: wall, right: wall, top: Px.flatRoof('#b9bec4', '#f4f6f8', 1) });
    // Ventilationshuvar, rör och parabol på taket
    solid(sp, 0.3, 0.3, 0.7, 0.6, 32, 37, '#9aa0a8');
    solid(sp, 0.85, 0.35, 1.05, 0.55, 32, 40, '#c9ced4');
    sp.cylinder(1.4, 0.5, 3, 32, 38, (t, hh, px, py, top) => Px.col(top ? '#5b6168' : '#c9ced4', 1.05 - (t + 1) * 0.2));
    const d = sp.p(1.4, 1.1, 40);
    sp.line3([1.4, 1.1, 32], [1.4, 1.1, 38], Px.col('#5b6168'));
    sp.buf.ellipse(d[0], d[1], 5, 3, (dx, dy) => Px.col(dx < 0 ? '#f4f6f8' : '#c9ced4'));
    sp.buf.set(d[0] - 1, d[1] - 4, Px.col('#5b6168'));
    // Entré med skärmtak och DNA-skulptur
    sp.box(0.6, 1.45, 1.3, 1.7, 9, 10, { left: Px.solid('#5bc04a', 0.95), right: Px.solid('#3a8a30', 0.75), top: snowTop('#6ad05a') });
    for (let k = 0; k < 18; k++) {
      const z = k * 1.2;
      const a = k * 0.7;
      const p1 = sp.p(1.7 + Math.cos(a) * 0.08, 1.75 + Math.sin(a) * 0.08, z);
      const p2 = sp.p(1.7 - Math.cos(a) * 0.08, 1.75 - Math.sin(a) * 0.08, z);
      sp.buf.set(Math.round(p1[0]), Math.round(p1[1]), Px.col('#3c95e0'));
      sp.buf.set(Math.round(p2[0]), Math.round(p2[1]), Px.col('#e04436'));
      if (k % 3 === 0) sp.buf.line(p1[0], p1[1], p2[0], p2[1], Px.col('#c9ccd2'));
    }
    return finish(sp);
  }

  BM.TourismSprites = {
    build(add) {
      add('turistbyra_1_0', turistbyra());
      add('camping_1_0', camping());
      add('hotell_1_0', hotell());
      add('lyxhotell_1_0', lyxhotell());
      add('konsthall_1_0', konsthall());
      add('utsiktstorn_1_0', utsiktstorn());
      add('sjofart_1_0', sjofart());
      add('fyr_1_0', fyr());
      add('nojesfalt_1_0', nojesfalt());
      add('djurpark_1_0', djurpark());
      add('teknikmuseum_1_0', teknikmuseum());
      add('konserthus_1_0', konserthus());
      add('eventhall_1_0', eventhall());
      add('storarena_1_0', storarena());
      add('ishall_1_0', ishall());
      add('observatorium_1_0', observatorium());
      add('forskningslab_1_0', forskningslab());
    }
  };
})();
