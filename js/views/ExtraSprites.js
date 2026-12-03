/* Borgmästaren – pixel art för kollektivtrafik, parker, sportarenor, utryckningsfordon och händelser (View) */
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
  /** Lövträd som följer årstiden: grönt, höstfärgat eller kalt (med snö på grenarna). */
  function tree(sp, u, v, scale, seed) {
    const M = Px.MODE;
    const b = sp.buf;
    const c = sp.p(u, v, 0);
    const x = Math.round(c[0]);
    const y = Math.round(c[1]);
    const sc = scale || 1;
    const r = 4.5 * sc;
    const trunkH = Math.round(5 * sc);
    b.ellipse(x + 1.5, y, r * 0.9, r * 0.4, Px.pack(10, 20, 30, M.snow ? 30 : 55));
    b.fillRect(x, y - trunkH, 1, trunkH, Px.col('#5d3e24'));
    b.fillRect(x - 1, y - trunkH, 1, trunkH - 1, Px.col('#7a5430'));
    const cy = y - trunkH - r;
    if (M.season === 'winter') {
      const br = Px.col('#5a4130');
      const twigs = [
        [0, 0, 0, -r * 1.5],
        [0, -r * 0.3, -r * 0.9, -r * 1.2],
        [0, -r * 0.2, r * 0.9, -r * 1.25],
        [0, -r * 0.8, -r * 0.6, -r * 1.7],
        [0, -r * 0.7, r * 0.55, -r * 1.75]
      ];
      for (const [x0, y0, x1, y1] of twigs) {
        if (M.snow) b.line(x + x0, y - trunkH + y0 - 1, x + x1, y - trunkH + y1 - 1, Px.col('#f4f8fc'));
        b.line(x + x0, y - trunkH + y0, x + x1, y - trunkH + y1, br);
      }
      return;
    }
    let base = Px.hex('#4c9a3d');
    if (M.season === 'autumn') {
      const k = H2(seed, 3, 9);
      base = Px.hex(k < 0.33 ? '#d9822b' : k < 0.66 ? '#e0b030' : '#c0502a');
    }
    b.ellipse(x + 0.5, cy, r + 0.5, r * 0.92, (dx, dy, px, py) => {
      let f = 1.1 - dx * 0.2 - dy * 0.25;
      const hh = H2(px, py, seed);
      if (hh < 0.18) f *= 0.82;
      if (dx < -0.1 && dy < -0.2 && hh > 0.6) f *= 1.22;
      return Px.shadeD(base, f, px, py);
    });
    b.ellipse(x - r * 0.55, cy + r * 0.3, r * 0.5, r * 0.45, (dx, dy, px, py) => Px.shadeD(base, 0.98 - dy * 0.2, px, py));
    b.ellipse(x + r * 0.6, cy + r * 0.25, r * 0.5, r * 0.45, (dx, dy, px, py) => Px.shadeD(base, 0.8 - dy * 0.15, px, py));
  }

  /** Gång (grus eller sten) som plan yta. */
  function path(sp, x0, y0, x1, y1, hex) {
    const M = Px.MODE;
    const base = Px.hex(hex || '#cdbf9e');
    sp.flat(x0, y0, x1, y1, 0.2, (s, t, lx, ly, px, py) => {
      if (M.snow) return H2(px, py, 23) < 0.25 ? Px.shadeD(base, 0.92, px, py) : Px.snowAt(0.92, px, py);
      const e = s < 0.8 || t < 0.8 || s > lx - 0.8 || t > ly - 0.8;
      return Px.shadeD(base, e ? 0.9 : H2(px, py, 21) < 0.12 ? 0.92 : 1, px, py);
    });
  }

  function bench(sp, x, y, alongX) {
    const wood = '#9a6a3a';
    if (alongX) sp.box(x, y, x + 0.2, y + 0.06, 1.2, 2.2, { left: Px.solid(wood, 0.95), right: Px.solid(wood, 0.7), top: Px.solid(wood, 1.1) });
    else sp.box(x, y, x + 0.06, y + 0.2, 1.2, 2.2, { left: Px.solid(wood, 0.95), right: Px.solid(wood, 0.7), top: Px.solid(wood, 1.1) });
  }

  function lamp(sp, x, y, z) {
    const top = z || 9;
    sp.line3([x, y, 0], [x, y, top], Px.col('#3b3f46'));
    const c = sp.p(x, y, top + 1);
    sp.buf.set(c[0], c[1], Px.col('#fff1b0'));
    sp.buf.set(c[0] - 1, c[1], Px.col('#d9c27a'));
  }

  function flowerBed(sp, x0, y0, x1, y1, seed) {
    const M = Px.MODE;
    const cols = M.season === 'autumn' ? ['#d9822b', '#c0502a', '#e0b030'] : ['#ff7aa8', '#ffd84a', '#ffffff', '#c58bff', '#ff5a4a'];
    sp.flat(x0, y0, x1, y1, 0.6, (s, t, lx, ly, px, py) => {
      if (M.snow) return Px.snowAt(1.02, px, py);
      if (M.season === 'winter') return Px.shadeD(Px.hex('#6e5238'), H2(px, py, 31) < 0.2 ? 0.85 : 1, px, py);
      if (s < 0.6 || t < 0.6 || s > lx - 0.6 || t > ly - 0.6) return Px.col('#8a8378');
      const k = H2(px, py, seed);
      if (k < 0.32) return Px.col(cols[Math.floor(H2(py, px, seed + 1) * cols.length)]);
      return Px.shadeD(Px.hex('#3f7f37'), 1 - (k - 0.5) * 0.2, px, py);
    });
  }

  /* ======================= KOLLEKTIVTRAFIK ======================= */
  function busdepot(u) {
    const { mk, yard, finish } = h();
    const big = u[0];
    const sp = mk(2, 2, 36);
    yard(sp, 'paved');
    // Parkerade bussar på uppställningsplatsen
    if (big) {
      // Större busshall: ett öppet skärmtak med två bussar till bredvid den gamla hallen
      sp.shadow(1.34, 0.14, 1.9, 0.9, 14);
      busBody(sp, 1.42, 0.24, false);
      busBody(sp, 1.68, 0.24, false);
      for (const [x, y] of [[1.36, 0.88], [1.92, 0.88], [1.92, 0.16]]) sp.line3([x, y, 0], [x, y, 10], Px.col('#8f959d'));
      sp.box(1.32, 0.12, 1.95, 0.92, 10, 12, { left: Px.solid('#c8312c', 0.95), right: Px.solid('#c8312c', 0.7), top: Px.flatRoof('#9aa3ad', '#c8312c', 1) });
    }
    busBody(sp, 1.45, 1.12, false);
    busBody(sp, 1.72, 1.12, false);
    sp.shadow(0.12, 0.12, 1.3, 1.5, 20);
    const wl = (s, t, len, H, px, py, side) => {
      // Tre garageportar
      for (let k = 0; k < 3; k++) {
        const a = 2 + k * 6;
        if (s >= a && s < a + 4.5 && t < 9) {
          if (s < a + 0.6 || s > a + 3.9 || t > 8.4) return Px.col('#4a4f56', L[side]);
          return Px.col(Math.floor(t) % 2 ? '#a7adb5' : '#8f959d', L[side]);
        }
      }
      return W({ base: '#d9d4c6', bricks: true })(s, t, len, H, px, py, side);
    };
    const wr = W({ base: '#d9d4c6', bricks: true, windows: { rows: [7], w: 3, h: 3, gap: 2, margin: 2 }, band: { z: 11, h: 2.5, color: '#c8312c', text: true } });
    sp.box(0.12, 0.12, 1.3, 1.5, 0, 14, { left: wl, right: wr });
    // Sågtandstak
    for (let k = 0; k < 3; k++) {
      const y0 = 0.12 + k * 0.46;
      sp.gableX(0.12, y0, 1.3, y0 + 0.46, 14, 4, 0.02, R('#6d737b', { flatMetal: true }), W({ base: '#d9d4c6' }));
    }
    return finish(sp);
  }

  /** Bussilhuett för depån. */
  function busBody(sp, x, y, alongX) {
    const len = 0.6;
    const wid = 0.2;
    const x1 = alongX ? x + len : x + wid;
    const y1 = alongX ? y + wid : y + len;
    const body = W({ base: '#d8402f', windows: { rows: [3.5], w: 3, h: 2.5, gap: 1, margin: 1, glass: '#2f4a66', frame: '#d8402f', lintel: false }, band: { z: 1.5, h: 1, color: '#f2efe6' } });
    sp.box(x, y, x1, y1, 0.6, 7, { left: body, right: body, top: Px.MODE.snow ? Px.solid('#e9eff6') : Px.solid('#e9e5dc') });
  }

  /** Busshållplats. u = påbyggnaderna i samma ordning som BM.UPGRADES.busstop: [större väderskydd, realtidsskylt]. */
  function busstop(u) {
    const [shelter, display] = u || [];
    const { mk, yard, finish } = h();
    const sp = mk(1, 1, 26);
    yard(sp, 'paved');
    sp.shadow(0.25, 0.2, 0.85, 0.45, 12);
    // Väderskydd i glas
    const glass = (s, t, len, H, px, py, side) => {
      if (s < 0.8 || s > len - 0.8 || t > H - 0.8) return Px.col('#5b6168', L[side]);
      return Px.pack(150, 205, 235, 120);
    };
    sp.wallL(0.25, 0.85, 0.2, 0, 10, (s, t, len, H, px, py, side) => (s < 0.8 || s > len - 0.8 || t > H - 0.8 ? Px.col('#5b6168', L[side]) : Px.col('#8fc7e6', L[side] * 0.95)));
    sp.wallR(0.2, 0.45, 0.85, 0, 10, glass);
    sp.box(0.22, 0.17, 0.88, 0.48, 10, 11.2, { left: Px.solid('#3c95e0', 0.95), right: Px.solid('#3c95e0', 0.7), top: Px.MODE.snow ? Px.solid('#eef3f8') : Px.solid('#5ab0f0') });
    bench(sp, 0.35, 0.3, true);
    // Hållplatsskylt
    sp.line3([0.15, 0.75, 0], [0.15, 0.75, 15], Px.col('#4a4f56'));
    sp.box(0.1, 0.72, 0.2, 0.78, 12, 17, { left: Px.solid('#f2c200'), right: Px.solid('#3c8a3c', 0.8), top: Px.solid('#f2c200') });
    const sc = sp.p(0.15, 0.78, 14.5);
    sp.buf.set(sc[0] - 1, sc[1], Px.col('#2a5a2a'));
    sp.buf.set(sc[0], sc[1], Px.col('#2a5a2a'));
    // Större väderskydd: ett tak på två stolpar med en bänk till
    if (shelter) {
      for (const x of [0.42, 0.86]) sp.line3([x, 0.66, 0], [x, 0.66, 8], Px.col('#5b6168'));
      sp.box(0.38, 0.52, 0.9, 0.7, 8, 9, { left: Px.solid('#3c95e0', 0.95), right: Px.solid('#3c95e0', 0.7), top: Px.MODE.snow ? Px.solid('#eef3f8') : Px.solid('#5ab0f0') });
      bench(sp, 0.5, 0.56, true);
    }
    // Realtidsskylt: svart tavla med orange text på en stolpe
    if (display) {
      sp.line3([0.92, 0.3, 0], [0.92, 0.3, 13], Px.col('#4a4f56'));
      // Två rader orange text innanför en mörk ram, på båda sidorna
      const board = (s, t, len, H) => {
        const inside = s > 0.8 && s < len - 0.8 && t > 0.8 && t < H - 0.8;
        const text = inside && (Math.floor(t) === 1 || Math.floor(t) === 3) && Math.floor(s * 1.5) % 3 !== 2;
        return Px.col(text ? '#ffa23a' : '#1c1f24');
      };
      sp.box(0.84, 0.2, 0.98, 0.4, 10, 15, { left: board, right: board, top: Px.solid('#2a2e34') });
    } else {
      // Papperskorg
      sp.box(0.75, 0.75, 0.84, 0.84, 0, 3, { left: Px.solid('#3d8a3a'), right: Px.solid('#3d8a3a', 0.7), top: Px.solid('#2a2a2a') });
    }
    return finish(sp);
  }

  /* ======================= PARKER ======================= */
  function park_s() {
    const { mk, yard, finish, bush, flowers } = h();
    const sp = mk(1, 1, 28);
    yard(sp, 'grass');
    path(sp, 0.42, 0.02, 0.58, 0.98);
    path(sp, 0.02, 0.42, 0.98, 0.58);
    flowerBed(sp, 0.08, 0.62, 0.36, 0.9, 7);
    flowers(sp, 10, 3);
    bush(sp, 0.85, 0.12, 2.2, '#3f8a3a');
    tree(sp, 0.2, 0.22, 0.95, 11);
    bench(sp, 0.65, 0.33, true);
    lamp(sp, 0.62, 0.62, 10);
    tree(sp, 0.8, 0.78, 0.85, 17);
    return finish(sp);
  }

  function park_l() {
    const { mk, yard, finish, bush, flowers } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 36);
    yard(sp, 'grass');
    path(sp, 0.9, 0.02, 1.1, 1.98);
    path(sp, 0.02, 0.9, 1.98, 1.1);
    flowerBed(sp, 0.12, 0.12, 0.7, 0.4, 3);
    flowerBed(sp, 1.3, 1.6, 1.88, 1.88, 5);
    // Lekplats i ena hörnet
    sp.flat(1.3, 0.12, 1.88, 0.7, 0.3, (s, t, lx, ly, px, py) => (M.snow ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#d9c08a'), H2(px, py, 5) < 0.15 ? 0.9 : 1, px, py)));
    sp.line3([1.45, 0.3, 0], [1.45, 0.3, 8], Px.col('#c8312c'));
    sp.line3([1.75, 0.3, 0], [1.75, 0.3, 8], Px.col('#c8312c'));
    sp.line3([1.45, 0.3, 8], [1.75, 0.3, 8], Px.col('#c8312c'));
    sp.line3([1.55, 0.3, 8], [1.55, 0.3, 3], Px.col('#3b3f46'));
    sp.box(1.5, 0.55, 1.62, 0.62, 0, 5, { left: Px.solid('#3c95e0'), right: Px.solid('#3c95e0', 0.7), top: Px.solid('#ffd23f') });
    // Fontän: stenbassäng med vatten (frusen/avstängd på vintern)
    const winter = M.season === 'winter';
    sp.cylinder(1, 1, 11, 0, 3, (t, hh, px, py, top) => {
      if (!top) return Px.shadeD(Px.hex('#b9b2a4'), 1.05 - (t + 1) * 0.18, px, py);
      const r2 = t * t + hh * hh;
      if (r2 > 0.72) return Px.col('#d9d3c6');
      if (M.snow) return Px.snowAt(1.02, px, py);
      if (winter) return Px.shadeD(Px.hex('#b8d2e6'), 1.05 - hh * 0.1, px, py);
      return Px.shadeD(Px.hex('#4aa3e0'), 1 + (H2(px, py, 8) < 0.12 ? 0.25 : 0) - hh * 0.1, px, py);
    });
    sp.cylinder(1, 1, 3, 3, 8, (t, hh, px, py, top) => (top ? (winter ? Px.col('#d9d3c6') : Px.col('#7cc4f2')) : Px.shadeD(Px.hex('#b9b2a4'), 1.05 - (t + 1) * 0.18, px, py)));
    for (const [u, v, s] of [[0.25, 1.35, 1], [0.3, 1.8, 0.9], [1.75, 0.95, 0.85]]) tree(sp, u, v, s, Math.round(u * 50 + v * 13));
    bush(sp, 0.7, 1.75, 2.4, '#3f8a3a');
    bush(sp, 1.85, 1.35, 2.2, '#4c9a40');
    bench(sp, 0.55, 0.78, true);
    bench(sp, 1.3, 1.2, true);
    lamp(sp, 0.8, 0.8, 11);
    lamp(sp, 1.2, 1.2, 11);
    flowers(sp, 18, 9);
    const fc = sp.p(1, 1, 9);
    return finish(sp, { emit: winter ? [] : [[fc[0], fc[1], 'fountain']] });
  }

  /* ======================= SPORTARENOR ======================= */
  function floodlight(sp, x, y, H) {
    sp.line3([x, y, 0], [x, y, H], Px.col('#5b6168'));
    sp.line3([x + 0.02, y, 0], [x + 0.02, y, H], Px.col('#3b3f46'));
    sp.box(x - 0.07, y - 0.03, x + 0.09, y + 0.03, H, H + 3, { left: Px.solid('#f4f1e0'), right: Px.solid('#c9c5b0'), top: Px.solid('#5b6168') });
  }

  /** Läktare: trappstegade bänkrader med publik. */
  function stand(sp, x0, y0, x1, y1, alongX, rows, seed) {
    const M = Px.MODE;
    const crowd = ['#e04436', '#3c95e0', '#ffd23f', '#ffffff', '#3aa860', '#f08cb0'];
    for (let r = 0; r < rows; r++) {
      const z0 = r * 2.2;
      const z1 = z0 + 2.2;
      const off = (rows - 1 - r) * 0.09;
      const seat = (s, t, len, H, px, py, side) => {
        if (t > H - 0.9) return Px.col(H2(px, py, seed + r) < 0.55 ? crowd[Math.floor(H2(py, px, seed) * crowd.length)] : '#f2ead8', L[side]);
        return Px.col('#8a8f99', L[side] * (t < 0.8 ? 0.8 : 1));
      };
      const top = M.snow ? Px.solid('#e9eff6') : Px.solid('#9aa0a8', 1.05);
      if (alongX) sp.box(x0, y0 + off, x1, y1 - off * 0.2, z0, z1, { left: seat, right: Px.solid('#7a7f88', 0.75), top: top });
      else sp.box(x0 + off, y0, x1 - off * 0.2, y1, z0, z1, { left: Px.solid('#7a7f88', 0.9), right: seat, top: top });
    }
  }

  function football() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(3, 3, 44);
    yard(sp, 'paved');
    const P = { x0: 0.55, y0: 0.6, x1: 2.88, y1: 2.88 };
    // Gräsplan med klippmönster och vita linjer
    sp.flat(P.x0, P.y0, P.x1, P.y1, 0.3, (s, t, lx, ly, px, py) => {
      const u = s / lx;
      const v = t / ly;
      const line = (a, b, w) => Math.abs(a - b) < w;
      const lw = 0.012;
      let white = u < lw * 2 || v < lw * 2 || u > 1 - lw * 2 || v > 1 - lw * 2 || line(u, 0.5, lw);
      const dc = Math.hypot((u - 0.5) * lx, (v - 0.5) * ly);
      if (Math.abs(dc - 7) < 0.6) white = true;
      if ((u < 0.17 || u > 0.83) && (line(v, 0.25, lw) || line(v, 0.75, lw)) && true) white = true;
      if ((line(u, 0.17, lw) || line(u, 0.83, lw)) && v > 0.25 && v < 0.75) white = true;
      if (M.snow) return white ? Px.col('#d6dde6') : Px.snowAt(1 - (Math.floor(u * 10) % 2) * 0.04, px, py);
      if (white) return Px.col('#f4f6f0');
      const stripe = Math.floor(u * 10) % 2;
      const g = M.season === 'winter' ? '#6f8f50' : M.season === 'autumn' ? '#5e9a3e' : '#4fa63c';
      return Px.shadeD(Px.hex(g), stripe ? 1.06 : 0.94, px, py);
    });
    // Mål
    for (const u of [P.x0 + 0.05, P.x1 - 0.05]) {
      const cy = (P.y0 + P.y1) / 2;
      sp.line3([u, cy - 0.22, 0], [u, cy - 0.22, 5], Px.col('#ffffff'));
      sp.line3([u, cy + 0.22, 0], [u, cy + 0.22, 5], Px.col('#ffffff'));
      sp.line3([u, cy - 0.22, 5], [u, cy + 0.22, 5], Px.col('#ffffff'));
    }
    stand(sp, 0.45, 0.05, 2.9, 0.5, true, 4, 3);
    stand(sp, 0.05, 0.45, 0.5, 2.9, false, 3, 9);
    floodlight(sp, 0.12, 0.12, 30);
    floodlight(sp, 2.88, 0.12, 30);
    floodlight(sp, 0.12, 2.88, 30);
    return finish(sp, { pitch: P, sport: 'football' });
  }

  function hockey() {
    const { mk, yard, finish } = h();
    const sp = mk(3, 3, 48);
    yard(sp, 'paved');
    // Parkering med några bilar
    const cars = ['#d94a3a', '#3a78d9', '#f2f2ee', '#5a5f6b'];
    cars.forEach((c, i) => sp.box(2.55, 0.3 + i * 0.5, 2.85, 0.48 + i * 0.5, 0.4, 3, { left: Px.solid(c, 0.95), right: Px.solid(c, 0.7), top: Px.solid(c, 1.1) }));
    sp.shadow(0.15, 0.2, 2.4, 2.75, 30);
    const wl = (s, t, len, H, px, py, side) => {
      // Entré i glas mitt på
      if (s > len / 2 - 8 && s < len / 2 + 8 && t < 10) {
        if (Math.floor(s) % 4 === 0 || t > 9.2) return Px.col('#2a3038', L[side]);
        return Px.col('#7fb6d8', L[side] * (t > 5 ? 1.05 : 0.95));
      }
      return W({ base: '#d7dbe0', corrugated: true, band: { z: 13, h: 3, color: '#1f5fa8', text: true } })(s, t, len, H, px, py, side);
    };
    const wr = W({ base: '#c9ced4', corrugated: true, band: { z: 13, h: 3, color: '#1f5fa8' }, windows: { rows: [4], w: 4, h: 3, gap: 4, margin: 3 } });
    sp.box(0.15, 0.2, 2.4, 2.75, 0, 18, { left: wl, right: wr });
    // Välvt tak (lågt sadeltak i plåt)
    sp.gableY(0.15, 0.2, 2.4, 2.75, 18, 9, 0.04, R('#8b97a3', { flatMetal: true }), W({ base: '#d7dbe0', corrugated: true }));
    return finish(sp, { sport: 'hockey' });
  }

  function tennis() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(3, 3, 32);
    yard(sp, 'grass');
    // Löparbana (oval) med grön innerplan
    sp.flat(0.12, 0.12, 2.0, 2.88, 0.25, (s, t, lx, ly, px, py) => {
      const u = (s / lx) * 2 - 1;
      const v = (t / ly) * 2 - 1;
      // Stadionoval: raka sidor i v-led, rundade ändar
      const ry = 0.55;
      const vv = Math.max(0, Math.abs(v) - ry) / (1 - ry);
      const d = Math.hypot(u, vv);
      if (d > 1) return null;
      if (d > 0.62) {
        if (M.snow) return Px.snowAt(0.95, px, py);
        const lane = Math.floor((d - 0.62) / 0.076);
        const edge = ((d - 0.62) / 0.076) % 1 < 0.14;
        return edge ? Px.col('#f4ece0') : Px.shadeD(Px.hex('#c0573a'), lane % 2 ? 0.96 : 1.02, px, py);
      }
      if (M.snow) return Px.snowAt(1.02, px, py);
      const g = M.season === 'winter' ? '#6f8f50' : M.season === 'autumn' ? '#6a9e44' : '#55a840';
      return Px.shadeD(Px.hex(g), Math.floor(v * 6) % 2 ? 1.05 : 0.95, px, py);
    });
    // Hoppgrop
    sp.flat(0.85, 1.25, 1.25, 1.75, 0.35, (s, t, lx, ly, px, py) => (M.snow ? Px.snowAt(1, px, py) : Px.shadeD(Px.hex('#e2cd8e'), H2(px, py, 3) < 0.15 ? 0.9 : 1, px, py)));
    // Tennisbanor
    for (const [y0, y1] of [[0.2, 1.4], [1.6, 2.8]]) {
      sp.flat(2.12, y0, 2.9, y1, 0.3, (s, t, lx, ly, px, py) => {
        const u = s / lx;
        const v = t / ly;
        const lw = 0.03;
        const white = u < lw || u > 1 - lw || v < lw || v > 1 - lw || Math.abs(u - 0.5) < lw * 0.6 || Math.abs(v - 0.25) < lw * 0.5 || Math.abs(v - 0.75) < lw * 0.5;
        if (M.snow) return white ? Px.col('#c9d6e4') : Px.snowAt(1, px, py);
        if (white) return Px.col('#f4f6f0');
        return Px.shadeD(Px.hex('#2f6fb5'), 1, px, py);
      });
      const ym = (y0 + y1) / 2;
      sp.line3([2.12, ym, 0], [2.12, ym, 3], Px.col('#2a2a2a'));
      sp.line3([2.9, ym, 0], [2.9, ym, 3], Px.col('#2a2a2a'));
      sp.line3([2.12, ym, 2.5], [2.9, ym, 2.5], Px.col('#f4f6f0'));
    }
    stand(sp, 0.25, 0.02, 1.9, 0.14, true, 2, 21);
    floodlight(sp, 0.08, 0.08, 24);
    floodlight(sp, 2.05, 2.92, 24);
    return finish(sp, { sport: 'tennis', courts: [[2.12, 0.2, 2.9, 1.4], [2.12, 1.6, 2.9, 2.8]], track: [0.12, 0.12, 2.0, 2.88] });
  }


  /* ======================= FLER FRITIDSBYGGNADER ======================= */
  function lekplats() {
    const { mk, yard, finish, bush } = h();
    const M = Px.MODE;
    const sp = mk(1, 1, 22);
    yard(sp, 'grass');
    // Fallskyddssand
    sp.flat(0.1, 0.1, 0.9, 0.9, 0.2, (s, t, lx, ly, px, py) => {
      if (M.snow) return Px.snowAt(1, px, py);
      const e = s < 0.8 || t < 0.8 || s > lx - 0.8 || t > ly - 0.8;
      return e ? Px.col('#9a7a52') : Px.shadeD(Px.hex('#dcc48c'), H2(px, py, 41) < 0.15 ? 0.9 : 1, px, py);
    });
    // Gungställning
    const red = Px.col('#c8312c');
    const dark = Px.col('#3b3f46');
    sp.line3([0.2, 0.18, 0], [0.2, 0.18, 9], red);
    sp.line3([0.2, 0.62, 0], [0.2, 0.62, 9], red);
    sp.line3([0.2, 0.18, 9], [0.2, 0.62, 9], red);
    for (const y of [0.32, 0.48]) {
      sp.line3([0.2, y, 9], [0.2, y, 3.2], dark);
      sp.box(0.16, y - 0.05, 0.25, y + 0.05, 2.6, 3.2, { left: Px.solid('#3c95e0'), right: Px.solid('#3c95e0', 0.7), top: Px.solid('#5ab0f0') });
    }
    // Sandlåda
    sp.box(0.35, 0.62, 0.62, 0.86, 0, 1.4, { left: Px.solid('#9a6a3a'), right: Px.solid('#9a6a3a', 0.7), top: M.snow ? Px.solid('#eef3f8') : Px.solid('#e8d49a') });
    // Klätterställning med rutschkana
    sp.box(0.6, 0.15, 0.82, 0.37, 0, 6, { left: Px.solid('#3aa860'), right: Px.solid('#3aa860', 0.7), top: M.snow ? Px.solid('#eef3f8') : Px.solid('#ffd23f') });
    sp.cone(0.71, 0.26, 4, 6, 4, () => Px.col(M.snow ? '#eef3f8' : '#e04436'));
    for (let x = 0.64; x <= 0.78; x += 0.02) sp.line3([x, 0.38, 5.5], [x, 0.82, 0.4], Px.col(x < 0.66 || x > 0.76 ? '#c98a10' : '#ffd23f'));
    bush(sp, 0.9, 0.9, 1.6, '#3f8a3a');
    return finish(sp, { fx: 'play', area: [0.15, 0.15, 0.85, 0.85], swings: [[0.2, 0.32], [0.2, 0.48]] });
  }

  function koloni() {
    const { mk, yard, finish, fence, bush } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 26);
    yard(sp, 'grass');
    path(sp, 0.92, 0.04, 1.08, 1.96);
    const plots = [
      [0.1, 0.1, 0.86, 0.86, '#b03a2e'],
      [1.14, 0.1, 1.9, 0.86, '#e3b23c'],
      [0.1, 1.14, 0.86, 1.9, '#5a87b8'],
      [1.14, 1.14, 1.9, 1.9, '#5c8f4e']
    ];
    plots.forEach(([x0, y0, x1, y1, house], i) => {
      // Odlingsbädd: rader med grönsaker som följer årstiden
      sp.flat(x0 + 0.04, y0 + 0.04, x1 - 0.04, y0 + 0.42, 0.3, (s, t, lx, ly, px, py) => {
        if (M.snow) return Px.snowAt(H2(px, py, i) < 0.2 ? 0.92 : 1, px, py);
        const row = Math.floor(t / 2) % 2;
        if (M.season === 'winter') return Px.shadeD(Px.hex('#6e5238'), row ? 0.88 : 1, px, py);
        if (row) return Px.shadeD(Px.hex('#7a5232'), H2(px, py, 77) < 0.2 ? 0.9 : 1, px, py);
        if (M.season === 'autumn') return H2(px, py, i + 5) < 0.2 ? Px.col(['#e07a24', '#c0502a', '#e0b030'][i % 3]) : Px.shadeD(Px.hex('#8a8a3a'), 1, px, py);
        return H2(px, py, i + 7) < 0.12 ? Px.col(['#e04436', '#ffd23f', '#ffffff', '#c58bff'][i]) : Px.shadeD(Px.hex('#3f8f35'), H2(px, py, i + 9) < 0.3 ? 0.88 : 1, px, py);
      });
      // Kolonistuga med vita knutar
      const hx = x0 + 0.12;
      const hy = y0 + 0.5;
      sp.shadow(hx, hy, hx + 0.42, hy + 0.32, 9, 50);
      const walls = W({ base: house, planks: true, trim: '#f4f1e8', windows: { rows: [3], w: 2, h: 3, gap: 2, margin: 1, frame: '#f4f1e8' }, door: { at: 1, w: 2, h: 5, color: '#5a3a24', side: 'R' } });
      sp.box(hx, hy, hx + 0.42, hy + 0.32, 0, 7.5, { left: walls, right: walls });
      sp.gableX(hx, hy, hx + 0.42, hy + 0.32, 7.5, 3, 0.03, R('#3f3f46'), W({ base: house, planks: true }));
      // Bärbuske på tomten
      bush(sp, x1 - 0.15, y1 - 0.15, 1.8, M.season === 'autumn' ? '#7c8a35' : '#3f8a3a');
    });
    fence(sp, '#f4f1e8', true);
    return finish(sp);
  }

  function skatepark() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 22);
    yard(sp, 'concrete');
    // Graffitivägg längs bakkanten
    const graffiti = (s, t, len, H, px, py, side) => {
      if (t > H - 0.8) return Px.col('#8d918e', L[side]);
      const k = Math.floor(s / 5 + Math.sin(t * 0.7 + s * 0.15) * 1.3);
      const cols = ['#e04436', '#3c95e0', '#ffd23f', '#3aa860', '#c06bff', '#ff8a3d'];
      if (H2(Math.floor(s / 2), Math.floor(t / 2), 61) < 0.2) return Px.col('#a5a9a6', L[side]);
      return Px.col(cols[((k % cols.length) + cols.length) % cols.length], L[side] * (Math.floor(t) % 3 === 0 ? 0.9 : 1));
    };
    sp.box(0.1, 0.08, 1.9, 0.16, 0, 7, { left: graffiti, right: Px.solid('#8d918e', 0.7), top: M.snow ? Px.solid('#eef3f8') : Px.solid('#a5a9a6') });
    // Skål (bowl)
    sp.flat(0.25, 0.35, 1.15, 1.25, 0.2, (s, t, lx, ly, px, py) => {
      const u = (s / lx) * 2 - 1;
      const v = (t / ly) * 2 - 1;
      const d = Math.hypot(u, v);
      if (d > 1) return null;
      if (d > 0.88) return Px.col('#d9dcd8');
      if (M.snow) return Px.snowAt(0.92 + d * 0.08, px, py);
      return Px.shadeD(Px.hex('#7e8380'), 0.78 + d * 0.3, px, py);
    });
    // Quarter pipe
    const qp = (s, t, len, H, px, py, side) => Px.col(t > H - 0.8 ? '#e6e6e6' : '#a5a9a6', L[side] * (0.8 + (t / H) * 0.35));
    sp.box(1.35, 0.25, 1.9, 0.6, 0, 6, { left: qp, right: Px.solid('#8d918e', 0.75), top: M.snow ? Px.solid('#eef3f8') : Px.solid('#c3c6c2') });
    // Funbox med rail
    sp.box(0.45, 1.45, 1.05, 1.75, 0, 2.5, { left: Px.solid('#a5a9a6'), right: Px.solid('#a5a9a6', 0.75), top: M.snow ? Px.solid('#eef3f8') : Px.solid('#c3c6c2') });
    const rail = Px.col('#e8e8e8');
    sp.line3([1.35, 1.2, 0], [1.35, 1.2, 3], Px.col('#5b6168'));
    sp.line3([1.35, 1.8, 0], [1.35, 1.8, 3], Px.col('#5b6168'));
    sp.line3([1.35, 1.2, 3], [1.35, 1.8, 3], rail);
    lamp(sp, 1.9, 1.9, 10);
    return finish(sp, { fx: 'skate', bowl: [0.25, 0.35, 1.15, 1.25], box: [0.45, 1.45, 1.05, 1.75] });
  }

  function strandbad() {
    const { mk, finish } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 28);
    // Sandstrand
    sp.flat(0.03, 0.03, 1.97, 1.97, 0, (s, t, lx, ly, px, py) => {
      if (M.snow) return Px.snowAt(H2(px, py, 53) < 0.1 ? 0.94 : 1, px, py);
      const base = Px.hex(M.season === 'winter' ? '#cbb985' : '#ead69c');
      return Px.shadeD(base, H2(px, py, 51) < 0.1 ? 0.92 : H2(px, py, 52) > 0.96 ? 1.08 : 1, px, py);
    });
    // Brygga i trä längs framkanten
    sp.flat(0.6, 1.72, 1.97, 1.95, 0.8, (s, t, lx, ly, px, py) => (M.snow ? Px.snowAt(1, px, py) : Px.col(Math.floor(s) % 3 === 0 ? '#7a5430' : '#a8774a')));
    // Omklädningshytt (randig)
    const stripes = (s, t, len, H, px, py, side) => Px.col(Math.floor(s / 2) % 2 ? '#f4f1e8' : '#3c78c8', L[side]);
    sp.box(0.12, 0.12, 0.7, 0.42, 0, 8, { left: stripes, right: stripes });
    sp.gableX(0.12, 0.12, 0.7, 0.42, 8, 3, 0.04, R('#c8312c'), W({ base: '#f4f1e8' }));
    // Kiosk
    sp.box(1.22, 0.12, 1.72, 0.45, 0, 7, { left: W({ base: '#ffd23f', shop: { z: 2, h: 3, glass: '#6fa8c8', frame: '#7a5430' } }), right: W({ base: '#e3b82c' }), top: M.snow ? Px.solid('#eef3f8') : Px.solid('#e04436') });
    // Livräddartorn
    for (const [x, y] of [[1.7, 0.95], [1.88, 0.95], [1.7, 1.13], [1.88, 1.13]]) sp.line3([x, y, 0], [x, y, 10], Px.col('#f4f1e8'));
    sp.box(1.66, 0.91, 1.92, 1.17, 10, 14, { left: Px.solid('#e04436'), right: Px.solid('#c8312c', 0.8), top: M.snow ? Px.solid('#eef3f8') : Px.solid('#f4f1e8') });
    // Parasoller och badhanddukar på sommaren
    if (M.season === 'summer' && !M.snow) {
      const um = [[0.45, 0.85, '#e04436'], [1.05, 1.15, '#3c95e0'], [1.35, 0.7, '#ffd23f'], [0.55, 1.5, '#3aa860']];
      um.forEach(([u, v, c], i) => {
        sp.flat(u + 0.04, v + 0.06, u + 0.3, v + 0.16, 0.3, () => Px.col(['#ff7aa8', '#ffffff', '#5ab0f0', '#ff8a3d'][i]));
        sp.line3([u, v, 0], [u, v, 8], Px.col('#f4f1e8'));
        sp.cone(u, v, 6, 7, 2.5, (dx, dy) => Px.col(Math.floor((Math.atan2(dy, dx) + Math.PI) / (Math.PI / 3)) % 2 ? c : '#ffffff'));
      });
    }
    return finish(sp, { fx: 'beach', area: [0.25, 0.6, 1.55, 1.65] });
  }

  function simhall() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 34);
    yard(sp, 'paved');
    sp.shadow(0.1, 0.1, 1.55, 1.75, 22);
    // Glasfasad där bassängen syns
    const glassL = (s, t, len, H, px, py, side) => {
      if (t < 1.2 || t > H - 1.2 || Math.floor(s) % 6 === 0 || Math.floor(t) === 7) return Px.col('#e8ecef', L[side]);
      if (t < 4.5) return Px.glass(Px.col(H2(px, py, 61) < 0.18 ? '#bfe6ff' : '#2f9be0', L[side]));
      return Px.glass(Px.col((Math.floor(s + t) % 9 === 0) ? '#e4f4ff' : '#8cc6e6', L[side]));
    };
    const wr = W({ base: '#e8ecef', windows: { rows: [4, 9], w: 4, h: 3, gap: 3, margin: 2 }, band: { z: 12, h: 2.5, color: '#1f8fd0', text: true }, door: { at: 'mid', w: 4, h: 5, color: '#2a5a8a', side: 'R' } });
    sp.box(0.1, 0.1, 1.55, 1.75, 0, 15, { left: glassL, right: wr });
    sp.gableY(0.1, 0.1, 1.55, 1.75, 15, 5, 0.04, R('#9fb3c2', { flatMetal: true }), W({ base: '#e8ecef' }));
    // Vattenrutschbana som slingrar sig ned längs gaveln
    for (let k = 0; k <= 60; k++) {
      const a = (k / 60) * Math.PI * 3.2;
      const z = 16 - k * 0.26;
      const x = 1.76 + 0.13 * Math.cos(a);
      const y = 0.45 + k * 0.019 + 0.13 * Math.sin(a);
      const c = sp.p(x, y, z);
      sp.buf.set(c[0], c[1], Px.col('#ffd23f'));
      sp.buf.set(c[0] + 1, c[1], Px.col('#f0a020'));
      sp.buf.set(c[0], c[1] + 1, Px.col('#c97f10'));
    }
    sp.line3([1.76, 0.45, 0], [1.76, 0.45, 16], Px.col('#8d918e'));
    return finish(sp);
  }

  function scen() {
    const { mk, yard, finish } = h();
    const M = Px.MODE;
    const sp = mk(2, 2, 34);
    yard(sp, 'grass');
    path(sp, 0.9, 0.8, 1.1, 1.97);
    // Scengolv
    sp.box(0.15, 0.12, 1.85, 0.72, 0, 3, { left: W({ base: '#4a3a2c', planks: true }), right: Px.solid('#3a2c20', 0.8), top: M.snow ? Px.solid('#e9eff6') : Px.solid('#6b5644') });
    // Svart fond
    sp.box(0.15, 0.1, 1.85, 0.18, 3, 17, { left: Px.solid('#26262c'), right: Px.solid('#1d1d22') });
    // Pelare och scentak
    for (const x of [0.2, 1.8]) sp.line3([x, 0.7, 3], [x, 0.7, 17], Px.col('#3b3f46'));
    sp.box(0.1, 0.05, 1.9, 0.76, 17, 18.6, { left: W({ base: '#e8e4da', band: { z: 0, h: 1.6, color: '#c8312c' } }), right: Px.solid('#c9c5ba', 0.8), top: M.snow ? Px.solid('#f4f8fc') : Px.solid('#d9d4c6') });
    // Ljusrigg (färgade strålkastare) under taket
    const cols = ['#ff5d8f', '#ffd23f', '#3dc7ff', '#4be08a', '#c06bff'];
    for (let k = 0; k < 9; k++) {
      const c = sp.p(0.3 + k * 0.175, 0.72, 16);
      sp.buf.set(c[0], c[1], Px.col(cols[k % cols.length]));
      sp.buf.set(c[0], c[1] - 1, Px.col('#2a2a2a'));
    }
    // Högtalartorn
    for (const x of [0.22, 1.62]) sp.box(x, 0.58, x + 0.16, 0.7, 3, 10, { left: (s, t, len, H, px, py, side) => Px.col(Math.floor(t) % 3 === 1 && s > 1 && s < len - 1 ? '#555a62' : '#1d1d22', L[side]), right: Px.solid('#1d1d22', 0.8), top: Px.solid('#2a2a30') });
    // Ljudtält bakom publiken
    sp.box(1.4, 1.6, 1.75, 1.85, 0, 4, { left: Px.solid('#3a3a42'), right: Px.solid('#2e2e36', 0.85) });
    sp.gableX(1.4, 1.6, 1.75, 1.85, 4, 2.5, 0.04, R('#f4f1e8'), W({ base: '#f4f1e8' }));
    lamp(sp, 0.12, 1.88, 10);
    lamp(sp, 1.88, 1.2, 10);
    // rig = scenens strålkastare (start, höjd, avstånd, antal). Inte "lights", som är blinkande lampor på master.
    return finish(sp, { fx: 'stage', stage: [0.3, 0.25, 1.7, 0.6], crowd: [0.25, 0.9, 1.75, 1.55], rig: [0.3, 0.72, 0.175, 9] });
  }

  /* ======================= FORDON ======================= */
  const VEH = {
    fire: { len: 0.27, wid: 0.1, h: 5, cab: 6.2, body: '#d8302a', stripe: '#f2efe6', ladder: true, light: 'siren' },
    police: { len: 0.19, wid: 0.09, h: 3, cab: 5, body: '#f4f6f8', stripe: '#1f5fa8', light: 'siren' },
    ambulance: { len: 0.22, wid: 0.1, h: 5, cab: 5.6, body: '#f2d230', stripe: '#3aa860', light: 'siren' },
    garbage: { len: 0.25, wid: 0.1, h: 5.5, cab: 6, body: '#3f8f3f', stripe: '#e6e2d6', rear: '#8a8f96' },
    service: { len: 0.2, wid: 0.09, h: 4.5, cab: 5, body: '#f08a20', stripe: '#ffffff', light: 'amber' },
    plow: { len: 0.24, wid: 0.1, h: 4.5, cab: 6.4, body: '#f0a020', stripe: '#3b3f46', light: 'amber', plow: true },
    bus: { len: 0.34, wid: 0.11, h: 6.5, cab: 6.5, body: '#d8402f', stripe: '#f2efe6', bus: true }
  };

  function vehicleSprite(kind, dir) {
    const o = VEH[kind];
    const sp = new BM.IsoSprite(1, 1, 14, 0, 0);
    const alongX = dir === 0 || dir === 2;
    const fwd = dir === 0 || dir === 1 ? 1 : -1;
    const bx0 = alongX ? 0.5 - o.len : 0.5 - o.wid;
    const bx1 = alongX ? 0.5 + o.len : 0.5 + o.wid;
    const by0 = alongX ? 0.5 - o.wid : 0.5 - o.len;
    const by1 = alongX ? 0.5 + o.wid : 0.5 + o.len;
    sp.shadow(bx0, by0, bx1, by1, 6, 60);
    const side = W({ base: o.body, band: { z: 1.4, h: 1, color: o.stripe }, windows: o.bus ? { rows: [3.6], w: 2, h: 2.2, gap: 1, margin: 1, glass: '#2f4a66', frame: o.body, lintel: false } : null });
    const top = Px.solid(o.body, 1.08);
    // Hytt längst fram
    const cabL = o.bus ? 0 : 0.11;
    let cx0 = bx0;
    let cx1 = bx1;
    let cy0 = by0;
    let cy1 = by1;
    let rx0 = bx0;
    let rx1 = bx1;
    let ry0 = by0;
    let ry1 = by1;
    if (!o.bus) {
      if (alongX) {
        if (fwd > 0) {
          cx0 = bx1 - cabL;
          rx1 = bx1 - cabL;
        } else {
          cx1 = bx0 + cabL;
          rx0 = bx0 + cabL;
        }
      } else if (fwd > 0) {
        cy0 = by1 - cabL;
        ry1 = by1 - cabL;
      } else {
        cy1 = by0 + cabL;
        ry0 = by0 + cabL;
      }
      // Skåp/flak
      const rear = o.rear ? W({ base: o.rear, corrugated: true }) : side;
      sp.box(rx0, ry0, rx1, ry1, 0.6, o.h, { left: rear, right: rear, top: o.rear ? Px.solid(o.rear, 1.1) : top });
      const glass = (s, t, len, H, px, py, sd) => (t > 2.6 ? Px.col('#9fd0ee', L[sd]) : Px.col(o.body, L[sd]));
      sp.box(cx0, cy0, cx1, cy1, 0.6, o.cab, { left: glass, right: glass, top: top });
    } else {
      sp.box(bx0, by0, bx1, by1, 0.6, o.h, { left: side, right: side, top: Px.solid('#e9e5dc') });
    }
    if (o.ladder) {
      const z = o.h + 0.6;
      if (alongX) sp.line3([rx0 + 0.02, 0.5, z], [rx1, 0.5, z], Px.col('#c9ccd2'));
      else sp.line3([0.5, ry0 + 0.02, z], [0.5, ry1, z], Px.col('#c9ccd2'));
    }
    if (o.plow) {
      const bl = Px.solid('#8a8f96');
      if (alongX) {
        const xf = fwd > 0 ? bx1 : bx0 - 0.05;
        sp.box(xf, by0 - 0.04, xf + 0.05, by1 + 0.04, 0.2, 2.6, { left: bl, right: Px.solid('#8a8f96', 0.7), top: Px.solid('#c9ccd2') });
      } else {
        const yf = fwd > 0 ? by1 : by0 - 0.05;
        sp.box(bx0 - 0.04, yf, bx1 + 0.04, yf + 0.05, 0.2, 2.6, { left: bl, right: Px.solid('#8a8f96', 0.7), top: Px.solid('#c9ccd2') });
      }
    }
    // Ljusramp på taket (ritas blinkande av renderaren)
    let light = null;
    if (o.light) {
      const lx = alongX ? (fwd > 0 ? cx0 + 0.05 : cx1 - 0.05) : 0.5;
      const ly = alongX ? 0.5 : fwd > 0 ? cy0 + 0.05 : cy1 - 0.05;
      const p = sp.p(lx, ly, (o.bus ? o.h : o.cab) + 1);
      light = [p[0], p[1], o.light];
      sp.buf.set(p[0], p[1], Px.col(o.light === 'amber' ? '#ffb300' : '#3a7bff'));
    }
    const res = sp.finish(true);
    const c = sp.p(0.5, 0.5, 0);
    res.cx = c[0];
    res.cy = c[1];
    res.light = light;
    delete res.buf;
    return res;
  }

  /* ======================= HÄNDELSER ======================= */
  function flameFrames() {
    const frames = [];
    for (let f = 0; f < 4; f++) {
      const b = new BM.PixelBuffer(12, 16);
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 12; x++) {
          const v = 1 - y / 15;
          const wob = Math.sin(y * 0.9 + f * 1.7) * 1.3;
          const half = (1 - v) * 5.2 * (0.55 + 0.45 * Math.sin(Math.PI * (1 - v))) + 0.6;
          const dx = Math.abs(x + 0.5 - 6 - wob * v);
          if (dx > half) continue;
          if (H2(x, y, 40 + f) < 0.12 && y < 6) continue;
          const core = dx / half;
          let col;
          if (v > 0.68 || core > 0.8) col = '#e0442a';
          else if (v > 0.38 || core > 0.5) col = '#f28a1e';
          else col = '#ffe066';
          b.set(x, y, Px.col(col));
        }
      frames.push(b.toCanvas());
    }
    return frames;
  }

  function trashBags() {
    const b = new BM.PixelBuffer(12, 8);
    const bag = (cx, cy, r, hex) => b.ellipse(cx, cy, r, r * 0.85, (dx, dy, px, py) => Px.shadeD(Px.hex(hex), 1.1 - dy * 0.3 - dx * 0.2, px, py));
    bag(3.5, 4.5, 3, '#2d2f33');
    bag(8, 5, 3.2, '#3f6a3a');
    bag(5.8, 2.8, 2.4, '#2d2f33');
    b.set(5, 0, Px.col('#c9ccd2'));
    b.outline(0.4);
    return b.toCanvas();
  }

  BM.ExtraSprites = {
    build(add) {
      add('busstop_1_0', busstop());
      add('park_s_1_0', park_s());
      add('park_l_1_0', park_l());
      add('football_1_0', football());
      add('hockey_1_0', hockey());
      add('tennis_1_0', tennis());
      add('lekplats_1_0', lekplats());
      add('koloni_1_0', koloni());
      add('skatepark_1_0', skatepark());
      add('strandbad_1_0', strandbad());
      add('simhall_1_0', simhall());
      add('scen_1_0', scen());
    },
    vehicles() {
      const out = {};
      for (const kind in VEH) {
        out[kind] = [];
        for (let d = 0; d < 4; d++) out[kind].push(vehicleSprite(kind, d));
      }
      return out;
    },
    flameFrames: flameFrames,
    trashBags: trashBags,
    tree: tree,
    parts: { tree, path, bench, lamp, flowerBed, stand, floodlight },
    // Ritas av StationSprites med och utan påbyggnader
    upgradable: { busdepot, busstop }
  };
})();
