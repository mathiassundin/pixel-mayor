/* Borgmästaren – procedurell kartgenerering för de fyra karttyperna (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const C = BM.C;
  const T = C.TERRAIN;

  function setForest(world, x, y, rnd) {
    const i = world.idx(x, y);
    if (world.terrain[i] !== T.GRASS) return;
    world.terrain[i] = T.FOREST;
    world.trees[i] = 1 + Math.floor(rnd() * 8);
  }

  function chooseStartSector(world, type) {
    const s = world.sps;
    const mid = Math.floor((s - 1) / 2);
    if (type === 'coast') return { sx: s - 1, sy: mid };
    return { sx: mid, sy: mid };
  }

  function genRiver(world, rnd, noise, st) {
    const N = world.size;
    const cx0 = world.sectorCenter(st.sx, st.sy).x;
    const phase = rnd() * Math.PI * 2;
    const amp = 5 + N * 0.04;
    for (let y = 0; y < N; y++) {
      const cx = cx0 + Math.sin(y * 0.05 + phase) * amp + (noise.value(y * 0.08, 3.3) - 0.5) * 7;
      const w = 2.1 + noise.value(y * 0.11, 9.7) * 1.9;
      for (let x = 0; x < N; x++) {
        const d = Math.abs(x - cx);
        const i = world.idx(x, y);
        if (d < w) world.terrain[i] = T.WATER;
        else if (d < w + 1.2 && noise.value(x * 0.3, y * 0.3) > 0.62) world.terrain[i] = T.SAND;
      }
    }
    // En mindre sjö någonstans utanför startsektorn på större kartor
    if (N > 64) {
      const lx = Math.floor(rnd() * N);
      const ly = Math.floor(rnd() * N);
      pond(world, lx, ly, 3 + rnd() * 3, noise);
    }
    forests(world, rnd, noise, 0.6, (x, y) => true);
  }

  function pond(world, cx, cy, r, noise) {
    const N = world.size;
    const R = Math.ceil(r + 2);
    for (let y = cy - R; y <= cy + R; y++) {
      for (let x = cx - R; x <= cx + R; x++) {
        if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) continue;
        const d = Math.hypot(x - cx, (y - cy) * 1.1);
        const nn = noise.value(x * 0.4 + 50, y * 0.4 + 50) * 1.6;
        if (d + nn < r) world.terrain[world.idx(x, y)] = T.WATER;
        else if (d + nn < r + 0.9 && noise.value(x * 0.7, y * 0.7) > 0.55) {
          const i = world.idx(x, y);
          if (world.terrain[i] === T.GRASS) world.terrain[i] = T.SAND;
        }
      }
    }
  }

  function genPlains(world, rnd, noise, st) {
    const N = world.size;
    const count = Math.max(3, Math.round((N * N) / 1100));
    // En garanterad damm i startsektorn
    const S = world.sec;
    const sx0 = st.sx * S;
    const sy0 = st.sy * S;
    pond(world, sx0 + Math.round(S / 4) + Math.floor(rnd() * Math.round(S / 2)), sy0 + Math.round(S * 0.19) + Math.floor(rnd() * Math.round(S * 0.19)), 2.6 + rnd() * 1.2, noise);
    for (let k = 0; k < count; k++) {
      pond(world, 3 + Math.floor(rnd() * (N - 6)), 3 + Math.floor(rnd() * (N - 6)), 1.8 + rnd() * 2.8, noise);
    }
    forests(world, rnd, noise, 0.63, () => true);
  }

  function genArchipelago(world, rnd, noise, st) {
    const N = world.size;
    const sc = world.sectorCenter(st.sx, st.sy);
    const scx = sc.x;
    const scy = sc.y;
    const island = 15 * (world.sec / 32);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let f = noise.fbm(x * 0.055, y * 0.055, 5);
        const edge = Math.min(x, y, N - 1 - x, N - 1 - y) / (N * 0.12);
        f -= (1 - Math.min(1, edge)) * 0.28;
        const ds = Math.hypot(x - scx, y - scy);
        f += Math.max(0, 1 - ds / island) * 0.34;
        // Kanaler som skär genom öarna
        const ch = Math.abs(noise.value(x * 0.045 + 31, y * 0.045 + 17) - 0.5);
        if (ch < 0.035 && ds > 9) f -= 0.25;
        world.terrain[world.idx(x, y)] = f > 0.47 ? T.GRASS : T.WATER;
      }
    }
    beaches(world, rnd, 0.55);
    forests(world, rnd, noise, 0.58, () => true);
  }

  function genCoast(world, rnd, noise, st) {
    const N = world.size;
    const base = st.sx * world.sec + Math.round(world.sec * 0.66);
    for (let y = 0; y < N; y++) {
      const coastX = base + (noise.value(y * 0.06, 7.7) - 0.5) * 9 + Math.sin(y * 0.11) * 2;
      for (let x = 0; x < N; x++) {
        const i = world.idx(x, y);
        if (x > coastX) world.terrain[i] = T.WATER;
        else if (x > coastX - 2.2) world.terrain[i] = T.SAND;
      }
    }
    // Små skär utanför kusten
    for (let k = 0; k < Math.round(N / 20); k++) {
      const y = Math.floor(rnd() * N);
      const x = base + 5 + Math.floor(rnd() * Math.max(1, N - base - 7));
      if (x < N - 2) {
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (rnd() < 0.7 && world.inB(x + dx, y + dy)) world.terrain[world.idx(x + dx, y + dy)] = T.SAND;
          }
      }
    }
    // Inlandssjö på större kartor
    if (N > 64) pond(world, Math.floor(N * 0.25), Math.floor(N * 0.6), 3 + rnd() * 2, noise);
    forests(world, rnd, noise, 0.62, (x) => x < base - 5);
  }

  function beaches(world, rnd, p) {
    const N = world.size;
    const mark = [];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = world.idx(x, y);
        if (world.terrain[i] !== T.GRASS) continue;
        if (world.isWater(x + 1, y) || world.isWater(x - 1, y) || world.isWater(x, y + 1) || world.isWater(x, y - 1)) {
          if (rnd() < p) mark.push(i);
        }
      }
    }
    for (const i of mark) world.terrain[i] = T.SAND;
  }

  function forests(world, rnd, noise, threshold, allow) {
    const N = world.size;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!allow(x, y)) continue;
        const f = noise.fbm(x * 0.07 + 100, y * 0.07 + 100, 4);
        if (f > threshold || (f > threshold - 0.06 && rnd() < 0.18) || rnd() < 0.006) setForest(world, x, y, rnd);
      }
    }
  }

  /**
   * Berg: en del av ett stort berg på startmarken, vid kanten mot en grannsektor, och fler berg på resten av kartan.
   * Bergen läggs bara på gräs och skog, aldrig på vatten, stränder eller vid kartans kant. Ingen sektor blir mer
   * än ungefär en fjärdedel berg, och startmarkens mitt hålls fri.
   */
  function mountains(world, rnd, noise, st) {
    const N = world.size;
    const S = world.sec;
    const sc = world.sectorCenter(st.sx, st.sy);
    const keep = Math.round(S * 0.16) + 5; // fri radie runt startsektorns mitt
    const MARGIN = 3;
    const land = (k) => world.terrain[k] === T.GRASS || world.terrain[k] === T.FOREST;
    const inStart = (x, y, pad) => x >= st.sx * S - pad && x < (st.sx + 1) * S + pad && y >= st.sy * S - pad && y < (st.sy + 1) * S + pad;
    const perSector = new Int32Array(world.sps * world.sps);
    // Rutorna som ett berg skulle täcka: en ojämn ellips med brus i kanten
    const blob = (cx, cy, r, ratio, ang, skip) => {
      const out = [];
      const co = Math.cos(ang);
      const si = Math.sin(ang);
      const off = rnd() * 100;
      const R = Math.ceil(r + 3);
      for (let y = Math.round(cy) - R; y <= Math.round(cy) + R; y++)
        for (let x = Math.round(cx) - R; x <= Math.round(cx) + R; x++) {
          if (x < MARGIN || y < MARGIN || x >= N - MARGIN || y >= N - MARGIN) continue;
          const dx = x - cx;
          const dy = y - cy;
          const a = dx * co + dy * si;
          const b = (-dx * si + dy * co) / ratio;
          const d = Math.hypot(a, b) / r + (noise.value(x * 0.21 + off, y * 0.21 + off) - 0.5) * 0.55;
          if (d >= 1 || skip(x, y)) continue;
          out.push(world.idx(x, y));
        }
      return out;
    };
    const landShare = (tiles) => {
      let n = 0;
      for (const k of tiles) if (land(k)) n++;
      return tiles.length ? n / tiles.length : 0;
    };
    const raise = (tiles) => {
      for (const k of tiles) {
        if (!land(k)) continue;
        world.terrain[k] = T.MOUNTAIN;
        world.trees[k] = 0;
        perSector[world.sectorIndex(k % N, (k / N) | 0)]++;
      }
    };

    // 1) Det stora berget vid startmarkens kant. Sidan med mest land väljs, och berget ligger mest utanför startsektorn.
    //    Berget tar högst ungefär 12 % av startsektorns land, så att små startöar i skärgården inte blir för trånga.
    const nearStart = (x, y) => Math.hypot(x - sc.x, y - sc.y) < keep;
    let startLand = 0;
    for (let y = st.sy * S; y < (st.sy + 1) * S; y++) for (let x = st.sx * S; x < (st.sx + 1) * S; x++) if (land(world.idx(x, y))) startLand++;
    const insideStart = (tiles) => {
      let n = 0;
      for (const k of tiles) if (land(k) && inStart(k % N, (k / N) | 0, 0)) n++;
      return n;
    };
    const sides = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ].filter(([dx, dy]) => {
      const nx = st.sx + dx;
      const ny = st.sy + dy;
      return nx >= 0 && ny >= 0 && nx < world.sps && ny < world.sps;
    });
    let best = null;
    for (const [dx, dy] of sides) {
      const along = (rnd() - 0.5) * S * 0.4;
      const ratio = 0.75 + rnd() * 0.2;
      const ang = rnd() * Math.PI;
      // Mindre berg tills det får plats
      let tiles = null;
      for (const f of [0.27, 0.23, 0.19, 0.15]) {
        const R = S * f;
        const cx = sc.x + dx * (S / 2 + R * 0.2) + (dy ? along : 0);
        const cy = sc.y + dy * (S / 2 + R * 0.2) + (dx ? along : 0);
        tiles = blob(cx, cy, R, ratio, ang, nearStart);
        if (insideStart(tiles) <= startLand * 0.12) break;
      }
      const score = landShare(tiles) + rnd() * 0.05;
      if (!best || score > best.score) best = { tiles: tiles, score: score };
    }
    if (best && best.score > 0.5) raise(best.tiles);

    // 2) Fler, mindre berg på resten av kartan
    const count = Math.max(1, Math.round(world.sps * world.sps * 0.75) - 1);
    const cap = S * S * 0.25;
    for (let m = 0, tries = 0; m < count && tries < count * 40; tries++) {
      const r = 3.5 + rnd() * 4;
      const cx = MARGIN + r + rnd() * (N - 2 * (MARGIN + r));
      const cy = MARGIN + r + rnd() * (N - 2 * (MARGIN + r));
      if (inStart(cx, cy, r + 2)) continue;
      const tiles = blob(cx, cy, r, 0.55 + rnd() * 0.45, rnd() * Math.PI, (x, y) => inStart(x, y, 2));
      if (tiles.length < 12 || landShare(tiles) < 0.7) continue;
      const sec = world.sectorIndex(Math.round(cx), Math.round(cy));
      if (perSector[sec] + tiles.length > cap) continue;
      raise(tiles);
      m++;
    }
  }

  /** Rensa kantrutor runt startsektorns mitt så spelaren får en bra början. */
  function clearStartArea(world, st) {
    const c = world.sectorCenter(st.sx, st.sy);
    const r = Math.round(world.sec * 0.16);
    for (let y = c.y - r; y <= c.y + r; y++) {
      for (let x = c.x - r; x <= c.x + r; x++) {
        if (!world.inB(x, y)) continue;
        const i = world.idx(x, y);
        if (world.terrain[i] === T.FOREST) {
          world.terrain[i] = T.GRASS;
          world.trees[i] = 0;
        }
      }
    }
  }

  BM.MapGenerator = {
    /** Berg finns på karttyper med mountains: true (se BM.C.MAP_TYPES). opts.mountains: false tar bort dem (menyns bakgrundsstad). */
    generate(type, size, seed, opts) {
      const world = new BM.World(size, type, seed);
      const rnd = BM.RNG(seed);
      const noise = new BM.Noise(seed ^ 0x5bd1e995);
      const st = chooseStartSector(world, type);
      world.startSector = st;
      switch (type) {
        case 'plains':
          genPlains(world, rnd, noise, st);
          break;
        case 'archipelago':
          genArchipelago(world, rnd, noise, st);
          break;
        case 'coast':
          genCoast(world, rnd, noise, st);
          break;
        default:
          genRiver(world, rnd, noise, st);
      }
      if (BM.mapTypeById(type).mountains && (!opts || opts.mountains !== false)) mountains(world, rnd, noise, st);
      clearStartArea(world, st);
      world.sectors[st.sy * world.sps + st.sx] = 1;
      return world;
    },

    /** Bygger en levande demostad för huvudmenyns bakgrund. */
    buildDemoTown(world) {
      const rnd = BM.RNG(4242);
      world.sectors.fill(1);
      const N = world.size;
      const st = world.startSector;
      const ox = st.sx * world.sec;
      const oy = st.sy * world.sec;
      const rows = [8, 15, 22, 29, 36].map((v) => oy + v);
      const cols = [3, 10, 25, 32, 39, 46].map((v) => ox + v);
      const roadType = (k) => (k === 2 ? 3 : 2);
      rows.forEach((y, k) => {
        if (y >= N) return;
        for (let x = ox + 2; x < Math.min(N - 2, ox + 50); x++) world.setRoad(x, y, roadType(k));
      });
      cols.forEach((x) => {
        if (x >= N) return;
        for (let y = oy + 4; y < Math.min(N - 2, oy + 42); y++) {
          if (!world.road[world.idx(x, y)]) world.setRoad(x, y, x > ox + 40 ? 1 : 2);
        }
      });
      const free = (x, y, w, h) => {
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const xx = x + i;
            const yy = y + j;
            if (!world.inB(xx, yy)) return false;
            const k = world.idx(xx, yy);
            if (world.terrain[k] === T.WATER || world.terrain[k] === T.MOUNTAIN || world.road[k] || world.bldg[k] >= 0) return false;
          }
        return true;
      };
      const place = (type, x, y, level) => {
        const def = BM.BUILDINGS[type];
        if (!free(x, y, def.w, def.h)) return null;
        const b = world.addBuilding(type, x, y, { level: level, constr: 0 });
        b.powered = true;
        b.watered = true;
        b.occ = def.growable ? def.levels[level].cap : 0;
        return b;
      };
      // Specialbyggnader
      place('coal', ox + 41, oy + 23, 1);
      place('tower', ox + 4, oy + 21, 1);
      place('tower', ox + 26, oy + 30, 1);
      for (let k = 0; k < 4; k++) place('wind', ox + 47, oy + 9 + k * 3, 1);
      place('solar', ox + 33, oy + 30, 1);
      // Vattenpump vid floden
      for (let y = oy + 9; y < oy + 30; y++) {
        let done = false;
        for (let x = ox + 4; x < ox + 30; x++) {
          if (free(x, y, 1, 1) && world.waterAdjacent(x, y, 1, 1)) {
            place('pump', x, y, 1);
            done = true;
            break;
          }
        }
        if (done) break;
      }
      // Tomter längs vägarna
      for (let y = oy + 4; y < Math.min(N - 1, oy + 42); y++) {
        for (let x = ox + 1; x < Math.min(N - 1, ox + 50); x++) {
          if (!free(x, y, 1, 1) || !world.roadAdjacent(x, y, 1, 1)) continue;
          if (rnd() < 0.12) continue;
          let kind = 'res';
          if (x > ox + 38) kind = 'ind';
          else if (Math.abs(y - (oy + 22)) <= 1 && rnd() < 0.7) kind = 'com';
          else if (rnd() < 0.08) kind = 'com';
          const r = rnd();
          let level = r < 0.45 ? 1 : r < 0.8 ? 2 : 3;
          if (rnd() < 0.05) level = 0;
          place(kind, x, y, level);
        }
      }
      // Kraftledning längs södra kanten
      for (let x = ox + 2; x < Math.min(N - 2, ox + 50); x++) {
        const y = oy + 43;
        if (world.inB(x, y) && free(x, y, 1, 1)) world.setPowerLine(x, y, 1);
      }
    }
  };
})();
