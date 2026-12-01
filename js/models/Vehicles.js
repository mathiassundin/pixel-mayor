/* Borgmästaren – kommunala fordon: utryckning, sopbilar, servicebilar, plogbilar och bussar (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const DIRS = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
  ];

  /** speed i rutor per spelsekund vid 1x. */
  const KINDS = {
    fire: { name: 'Brandbil', speed: 3.2, siren: true, fee: 'rescue' },
    police: { name: 'Polisbil', speed: 3.6, siren: true, fee: 'rescue' },
    ambulance: { name: 'Ambulans', speed: 3.4, siren: true, fee: 'health' },
    garbage: { name: 'Sopbil', speed: 1.8, fee: null },
    service: { name: 'Servicebil', speed: 2.6, beacon: true, fee: 'depot' },
    plow: { name: 'Plogbil', speed: 1.9, beacon: true, fee: 'depot' },
    bus: { name: 'Buss', speed: 2.1, fee: null }
  };
  /** Oplogad snö (nivå 0–3) sänker hastigheten. */
  const SNOW_SLOW = [1, 0.72, 0.52, 0.38];

  class Fleet {
    constructor(sim) {
      this.sim = sim;
      this.list = [];
      this.nextId = 1;
      this.gen = 0;
    }

    reset() {
      this.list.length = 0;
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
     * Vägrutor direkt intill en byggnads fotavtryck. Sammanslagna hus nås från vägen vid huvudentrén,
     * och hus i andra raden från vägen framför grannrutan.
     */
    entrances(b) {
      const w = this.sim.world;
      if (b.merged && b.front >= 0) {
        const front = w.roadsOnSide(b.x, b.y, b.w, b.h, b.front);
        if (front.length) return front;
      }
      const out = [];
      const add = (x, y) => {
        if (w.hasRoad(x, y)) out.push(w.idx(x, y));
      };
      for (let i = 0; i < b.w; i++) {
        add(b.x + i, b.y + b.h);
        add(b.x + i, b.y - 1);
      }
      for (let j = 0; j < b.h; j++) {
        add(b.x + b.w, b.y + j);
        add(b.x - 1, b.y + j);
      }
      return out.length || !BM.BUILDINGS[b.type].growable ? out : w.roadsBeyond(b.x, b.y, b.w, b.h);
    }

    /** Vägrutor inom r rutor från en ruta (för läckor och el-fel som inte ligger vid en byggnad). */
    roadsNear(k, r) {
      const w = this.sim.world;
      const x0 = k % w.size;
      const y0 = (k / w.size) | 0;
      const out = [];
      for (let d = 0; d <= r && !out.length; d++)
        for (let y = y0 - d; y <= y0 + d; y++)
          for (let x = x0 - d; x <= x0 + d; x++) {
            if (Math.max(Math.abs(x - x0), Math.abs(y - y0)) !== d) continue;
            if (w.hasRoad(x, y)) out.push(w.idx(x, y));
          }
      return out;
    }

    /**
     * Bredden-först-sökning längs vägnätet.
     * goal(k) -> true när målet nåtts. within(k) -> false stänger av rutan. limit = max väglängd.
     * Returnerar listan med rutindex från start till mål, eller null.
     */
    findPath(starts, goal, limit, within) {
      const w = this.sim.world;
      const S = w.size;
      this._ensure(w.n);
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
        if (s < 0 || !w.road[s] || seen[s] === gen) continue;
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
          if (!w.road[nk] || seen[nk] === gen) continue;
          if (within && !within(nk)) continue;
          seen[nk] = gen;
          prev[nk] = k;
          dist[nk] = dist[k] + 1;
          q[tail++] = nk;
        }
      }
      return null;
    }

    pathTo(starts, targets, limit) {
      if (!starts.length || !targets.length) return null;
      const set = new Set(targets);
      return this.findPath(starts, (k) => set.has(k), limit || 0);
    }

    activeCount(homeId, kind) {
      let c = 0;
      for (const v of this.list) if (v.home === homeId && v.kind === kind && !v.dead) c++;
      return c;
    }

    /** Antal fordon av en typ som en byggnad har, med garage och andra påbyggnader inräknade. */
    capacity(b, kind) {
      if (kind === 'bus') return BM.Upgrades.buses(b);
      for (const v of BM.Upgrades.vehicles(b)) if (BM.VEHICLE_LABELS[v.label] === kind) return v.count;
      return 0;
    }

    spawn(kind, home, path, job) {
      if (!path || !path.length) return null;
      const v = { id: this.nextId++, kind: kind, home: home ? home.id : 0, path: path, seg: 0, t: 0, state: 'go', job: job || null, wait: 0, fx: 0, fy: 0, pfx: 0, pfy: 0, dir: 0, dead: false };
      this._place(v);
      v.pfx = v.fx;
      v.pfy = v.fy;
      this.list.push(v);
      if (path.length === 1) this._arrive(v);
      return v;
    }

    /** Hemfärd till hemmabyggnaden. Saknas väg parkeras fordonet direkt. */
    goHome(v) {
      const w = this.sim.world;
      const home = w.buildings.get(v.home);
      const cur = v.path[Math.min(v.seg, v.path.length - 1)];
      v.job = null;
      if (!home || !w.road[cur]) {
        v.dead = true;
        return;
      }
      const p = this.pathTo([cur], this.entrances(home), 260);
      if (!p) {
        v.dead = true;
        return;
      }
      v.path = p;
      v.seg = 0;
      v.t = 0;
      v.state = 'back';
      if (p.length === 1) v.dead = true;
    }

    /** Ny resa från fordonets nuvarande ruta. */
    retarget(v, targets, limit, state) {
      const cur = v.path[Math.min(v.seg, v.path.length - 1)];
      const p = this.pathTo([cur], targets, limit || 200);
      if (!p) return false;
      v.path = p;
      v.seg = 0;
      v.t = 0;
      v.state = state || 'go';
      if (p.length === 1) this._arrive(v);
      return true;
    }

    tileOf(v) {
      return v.path[Math.min(v.seg, v.path.length - 1)];
    }

    _speed(v) {
      const sim = this.sim;
      const w = sim.world;
      const k = this.tileOf(v);
      const kd = KINDS[v.kind];
      let s = kd.speed;
      const snow = w.roadSnow[k] || 0;
      // Plogbilar klarar snön bättre – övriga fordon fördröjs på oplogade vägar
      s *= v.kind === 'plow' ? Math.max(0.75, SNOW_SLOW[snow]) : SNOW_SLOW[snow];
      if (w.roadMaint[k]) s *= 1.12;
      // Larmantenn eller radiomast på stationen ger snabbare utryckning
      const home = w.buildings.get(v.home);
      if (home && home.ups) s *= BM.Upgrades.speed(home);
      if (kd.fee) s *= BM.clamp(BM.Services.feeFactor(sim, kd.fee), 0.6, 1.06);
      return s;
    }

    _place(v) {
      const w = this.sim.world;
      const S = w.size;
      const p = v.path;
      const a = p[Math.min(v.seg, p.length - 1)];
      const b = p[Math.min(v.seg + 1, p.length - 1)];
      const ax = a % S;
      const ay = (a / S) | 0;
      const bx = b % S;
      const by = (b / S) | 0;
      let dx = bx - ax;
      let dy = by - ay;
      if (dx === 0 && dy === 0) {
        dx = DIRS[v.dir][0];
        dy = DIRS[v.dir][1];
      } else v.dir = dx === 1 ? 0 : dy === 1 ? 1 : dx === -1 ? 2 : 3;
      const off = 0.15;
      const t = a === b ? 0 : v.t;
      v.fx = ax + 0.5 + (bx - ax) * t - dy * off;
      v.fy = ay + 0.5 + (by - ay) * t + dx * off;
    }

    /** Ett fast logiskt tidssteg (dt i spelsekunder). */
    step(dt) {
      const sim = this.sim;
      const w = sim.world;
      for (const v of this.list) {
        if (v.dead) continue;
        v.pfx = v.fx;
        v.pfy = v.fy;
        if (v.wait > 0) {
          v.wait -= dt;
          if (v.wait <= 0) this._afterWait(v);
          continue;
        }
        if (v.seg >= v.path.length - 1) {
          this._arrive(v);
          continue;
        }
        v.t += dt * this._speed(v);
        while (v.t >= 1 && !v.dead) {
          v.t -= 1;
          v.seg++;
          const k = v.path[v.seg];
          if (!w.road[k]) {
            // Vägen revs under färden
            v.dead = true;
            break;
          }
          if (v.kind === 'plow' && w.roadSnow[k]) w.setRoadSnow(k, 0);
          if (v.seg >= v.path.length - 1) {
            v.t = 0;
            this._arrive(v);
            break;
          }
        }
        if (!v.dead) this._place(v);
      }
      if (this.list.some((v) => v.dead)) this.list = this.list.filter((v) => !v.dead);
    }

    _arrive(v) {
      const sim = this.sim;
      if (v.state === 'back') {
        v.dead = true;
        return;
      }
      const job = v.job;
      if (!job) {
        this.goHome(v);
        return;
      }
      if (job.type === 'event') {
        const ev = sim.events.find((e) => e.id === job.eid);
        if (!ev) {
          this.goHome(v);
          return;
        }
        v.state = 'work';
        v.wait = BM.EVENT_TYPES[ev.type].work;
        BM.Events.onArrive(sim, ev, v);
      } else if (job.type === 'route') {
        v.state = 'work';
        v.wait = 0.9;
      } else if (job.type === 'plow') {
        if (!this._nextPlow(v)) this.goHome(v);
      } else if (job.type === 'bus') {
        v.state = 'work';
        v.wait = 1.3;
      } else this.goHome(v);
    }

    _afterWait(v) {
      const sim = this.sim;
      const job = v.job;
      if (!job) {
        this.goHome(v);
        return;
      }
      if (job.type === 'event') {
        const ev = sim.events.find((e) => e.id === job.eid);
        if (ev) BM.Events.resolve(sim, ev, v);
        this.goHome(v);
      } else if (job.type === 'route') {
        job.i++;
        while (job.i < job.targets.length) {
          if (this.retarget(v, job.targets[job.i], 120)) return;
          job.i++;
        }
        this.goHome(v);
      } else if (job.type === 'bus') {
        this._nextBusStop(v);
      } else this.goHome(v);
    }

    /* ---------------- Plogbilar ---------------- */
    _depotWithin(depot) {
      const w = this.sim.world;
      const S = w.size;
      const r = depot.radiusEff || BM.BUILDINGS[depot.type].service.radius;
      const cx = depot.x + depot.w / 2;
      const cy = depot.y + depot.h / 2;
      return (k) => {
        const x = k % S;
        const y = (k / S) | 0;
        return Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
      };
    }

    _nextPlow(v) {
      const sim = this.sim;
      const w = sim.world;
      const depot = w.buildings.get(v.home);
      if (!depot) return false;
      const within = this._depotWithin(depot);
      const cur = this.tileOf(v);
      const p = this.findPath([cur], (k) => w.roadSnow[k] > 0, 90, within);
      if (!p) return false;
      v.path = p;
      v.seg = 0;
      v.t = 0;
      v.state = 'go';
      if (p.length === 1) {
        w.setRoadSnow(p[0], 0);
        return this._nextPlow(v);
      }
      return true;
    }

    /** Daglig plogning: varje plogbil röjer också vägrutorna närmast sig (bladet hinner mer än det syns). */
    _plowDaily(depot, plows) {
      const sim = this.sim;
      const w = sim.world;
      const within = this._depotWithin(depot);
      const eff = (depot.eff == null ? 1 : depot.eff) * BM.clamp(BM.Services.feeFactor(sim, 'depot'), 0.6, 1.06);
      const K = Math.round(40 * eff);
      for (const v of plows) {
        let cleared = 0;
        this.findPath(
          [this.tileOf(v)],
          (k) => {
            if (w.roadSnow[k]) {
              w.setRoadSnow(k, 0);
              cleared++;
            }
            return cleared >= K;
          },
          40,
          within
        );
      }
    }

    /* ---------------- Bussar ---------------- */
    _stopTargets(stopId) {
      const b = this.sim.world.buildings.get(stopId);
      return b ? this.entrances(b) : [];
    }

    _nextBusStop(v) {
      const sim = this.sim;
      const depot = sim.world.buildings.get(v.home);
      const line = depot && depot.line;
      if (!line || line.stops.length < 2 || v.job.slot >= line.buses) {
        this.goHome(v);
        return;
      }
      for (let tries = 0; tries < line.stops.length; tries++) {
        v.job.i = (v.job.i + 1) % line.stops.length;
        if (this.retarget(v, this._stopTargets(line.stops[v.job.i]), 220)) return;
      }
      this.goHome(v);
    }

    /* ---------------- Dagliga utskick ---------------- */
    daily() {
      const sim = this.sim;
      const w = sim.world;
      const rnd = sim.rnd;
      const snowy = sim.stats.snow && sim.stats.snow.snowy > 0;
      const plowsByDepot = {};
      for (const v of this.list) if (v.kind === 'plow' && !v.dead) (plowsByDepot[v.home] = plowsByDepot[v.home] || []).push(v);
      for (const b of w.buildings.values()) {
        if (b.constr > 0) continue;
        const def = BM.BUILDINGS[b.type];
        // Sophämtning: sopbilar kör runt och tömmer soptunnor hos hushållen i radien
        if (def.service && def.service.key === 'garbage' && (b.eff == null || b.eff > 0.3)) {
          const cap = this.capacity(b, 'garbage');
          if (this.activeCount(b.id, 'garbage') < cap && rnd() < 0.4) this._garbageRound(b);
        }
        // Snöröjning: plogbilar rycker ut när det snöar eller ligger snö på vägarna
        if (def.service && def.service.key === 'depot') {
          const plows = plowsByDepot[b.id] || [];
          if (snowy) {
            const cap = this.capacity(b, 'plow');
            for (let i = plows.length; i < cap; i++) {
              const within = this._depotWithin(b);
              const p = this.findPath(this.entrances(b), (k) => w.roadSnow[k] > 0, 90, within);
              if (!p) break;
              const v = this.spawn('plow', b, p, { type: 'plow' });
              if (v) plows.push(v);
            }
            this._plowDaily(b, plows);
          }
        }
        // Bussar: en buss per två hållplatser upp till depåns antal bussar
        if (b.type === 'busdepot') this._syncBuses(b);
      }
    }

    _garbageRound(st) {
      const sim = this.sim;
      const w = sim.world;
      const r = st.radiusEff || BM.BUILDINGS[st.type].service.radius;
      const cx = st.x + st.w / 2;
      const cy = st.y + st.h / 2;
      const cand = [];
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (def.kind !== 'res' || b.level === 0 || b.constr > 0 || !b.cov || !b.cov.garbage) continue;
        if (Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy) <= r) cand.push(b);
      }
      if (!cand.length) return;
      const targets = [];
      for (let i = 0; i < 4 && cand.length; i++) {
        const b = cand.splice(Math.floor(sim.rnd() * cand.length), 1)[0];
        const e = this.entrances(b);
        if (e.length) targets.push(e);
      }
      if (!targets.length) return;
      const path = this.pathTo(this.entrances(st), targets[0], 120);
      if (!path) return;
      this.spawn('garbage', st, path, { type: 'route', targets: targets, i: 0 });
    }

    _syncBuses(depot) {
      const line = depot.line;
      const want = line ? line.buses : 0;
      const mine = this.list.filter((v) => v.kind === 'bus' && v.home === depot.id && !v.dead && v.state !== 'back');
      for (const v of mine) if (v.job && v.job.slot >= want) this.goHome(v);
      if (!line) return;
      const used = new Set(mine.map((v) => v.job && v.job.slot));
      for (let s = 0; s < want; s++) {
        if (used.has(s)) continue;
        const i = Math.floor((s * line.stops.length) / Math.max(1, want)) % line.stops.length;
        const path = this.pathTo(this.entrances(depot), this._stopTargets(line.stops[i]), 220);
        if (path) this.spawn('bus', depot, path, { type: 'bus', slot: s, i: i });
      }
    }

    /** Fordon på väg för en händelse. */
    forEvent(eid) {
      return this.list.find((v) => !v.dead && v.job && v.job.type === 'event' && v.job.eid === eid) || null;
    }

    /** Interpolerad position mellan två logiska steg (alpha 0–1) för mjuk rendering. */
    position(v, alpha) {
      const a = alpha == null ? 1 : alpha;
      return { fx: v.pfx + (v.fx - v.pfx) * a, fy: v.pfy + (v.fy - v.pfy) * a };
    }
  }

  Fleet.KINDS = KINDS;
  BM.VEHICLE_KINDS = KINDS;
  BM.Fleet = Fleet;
})();
