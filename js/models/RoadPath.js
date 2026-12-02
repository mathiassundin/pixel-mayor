/* Borgmästaren – vägsökning längs vägnätet. Används av både invånarnas bilar och kommunens fordon (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /** Riktningar: 0 = +x, 1 = +y, 2 = -x, 3 = -y. */
  const DIRS = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
  ];

  class RoadPath {
    constructor() {
      this.gen = 0;
    }

    _ensure(n) {
      if (!this.prev || this.prev.length !== n) {
        this.prev = new Int32Array(n);
        this.dist = new Int32Array(n);
        this.seen = new Uint32Array(n);
        this.queue = new Int32Array(n);
        this.gen = 0;
      }
    }

    /**
     * Bredden-först-sökning längs vägnätet.
     * goal(k) -> true när målet nåtts. within(k) -> false stänger av rutan. limit = max väglängd.
     * Returnerar listan med rutindex från start till mål, eller null.
     */
    find(world, starts, goal, limit, within) {
      const S = world.size;
      this._ensure(world.n);
      let gen = ++this.gen;
      if (gen >= 0xfffffff0) {
        this.seen.fill(0);
        gen = this.gen = 1;
      }
      const q = this.queue;
      const prev = this.prev;
      const dist = this.dist;
      const seen = this.seen;
      let head = 0;
      let tail = 0;
      for (const s of starts) {
        if (s < 0 || !world.road[s] || seen[s] === gen) continue;
        seen[s] = gen;
        prev[s] = -1;
        dist[s] = 0;
        q[tail++] = s;
      }
      while (head < tail) {
        const k = q[head++];
        if (goal(k)) {
          const path = [];
          for (let c = k; c >= 0; c = prev[c]) path.push(c);
          path.reverse();
          return path;
        }
        if (limit && dist[k] >= limit) continue;
        const x = k % S;
        const y = (k / S) | 0;
        for (let d = 0; d < 4; d++) {
          const nx = x + DIRS[d][0];
          const ny = y + DIRS[d][1];
          if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
          const nk = ny * S + nx;
          if (!world.road[nk] || seen[nk] === gen) continue;
          if (within && !within(nk)) continue;
          seen[nk] = gen;
          prev[nk] = k;
          dist[nk] = dist[k] + 1;
          q[tail++] = nk;
        }
      }
      return null;
    }

    /** Kortaste vägen från någon av startrutorna till någon av målrutorna, eller null. */
    to(world, starts, targets, limit) {
      if (!starts.length || !targets.length) return null;
      const set = new Set(targets);
      return this.find(world, starts, (k) => set.has(k), limit || 0);
    }

    /**
     * Vägrutor direkt intill en byggnads fotavtryck. Sammanslagna hus nås från vägen vid huvudentrén,
     * och hus i andra raden från vägen framför grannrutan.
     */
    static entrances(world, b) {
      if (b.merged && b.front >= 0) {
        const front = world.roadsOnSide(b.x, b.y, b.w, b.h, b.front);
        if (front.length) return front;
      }
      const out = [];
      const add = (x, y) => {
        if (world.hasRoad(x, y)) out.push(world.idx(x, y));
      };
      for (let i = 0; i < b.w; i++) {
        add(b.x + i, b.y + b.h);
        add(b.x + i, b.y - 1);
      }
      for (let j = 0; j < b.h; j++) {
        add(b.x + b.w, b.y + j);
        add(b.x - 1, b.y + j);
      }
      return out.length || !BM.BUILDINGS[b.type].growable ? out : world.roadsBeyond(b.x, b.y, b.w, b.h);
    }

    /** Åt vilket håll en byggnad ligger sett från en av sina vägrutor. Hus i andra raden ligger bakom grannrutan. */
    static sideOf(world, b, k) {
      const x = k % world.size;
      const y = (k / world.size) | 0;
      const inside = (xx, yy) => xx >= b.x && yy >= b.y && xx < b.x + b.w && yy < b.y + b.h;
      for (let d = 0; d < 4; d++) if (inside(x + DIRS[d][0], y + DIRS[d][1])) return d;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d][0];
        const ny = y + DIRS[d][1];
        if (!world.inB(nx, ny) || world.hasRoad(nx, ny) || world.isWater(nx, ny)) continue;
        if (DIRS.some(([dx, dy]) => inside(nx + dx, ny + dy))) return d;
      }
      return -1;
    }
  }

  /**
   * Linjen genom vägrutorna på höger sida i färdriktningen: körfältet för bilar och trottoaren för fotgängare.
   * first = riktningen in i den första rutan. last = riktningen mot huset vid målet.
   * kerb = true när resan börjar vid ett hus, false när den redan är ute på vägen.
   * lane = avståndet från vägens mitt åt höger. reach = hur långt mot huset resan börjar och slutar.
   */
  RoadPath.line = function (world, path, first, last, kerb, lane, reach) {
    const S = world.size;
    const pts = [];
    const right = (d) => DIRS[(d + 1) % 4];
    const put = (k, dx, dy) => pts.push({ x: (k % S) + 0.5 + dx, y: ((k / S) | 0) + 0.5 + dy, k: k });
    // along = avstånd framåt från rutans mitt, på höger sida
    const side = (k, d, along) => put(k, DIRS[d][0] * along + right(d)[0] * lane, DIRS[d][1] * along + right(d)[1] * lane);
    if (kerb) side(path[0], first, -reach);
    let a = first;
    for (let i = 0; i < path.length; i++) {
      const k = path[i];
      let b = last;
      if (i < path.length - 1) {
        const step = path[i + 1] - k;
        b = step === 1 ? 0 : step === S ? 1 : step === -1 ? 2 : 3;
      }
      if (a === b) side(k, a, 0);
      else if ((a + 2) % 4 === b) {
        // Vändning på stället
        side(k, a, 0);
        side(k, b, 0);
      } else put(k, (right(a)[0] + right(b)[0]) * lane, (right(a)[1] + right(b)[1]) * lane);
      a = b;
    }
    side(path[path.length - 1], last, reach);
    return pts;
  };

  RoadPath.DIRS = DIRS;
  BM.RoadPath = RoadPath;
})();
