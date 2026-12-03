/* Borgmästaren – fotgängare: invånare som promenerar på trottoaren till affären, parken, skolan, bussen eller grannarna (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /** Ärenden till fots. share = hur vanligt ärendet är. stay = sekunder vid målet [minst, högst]. */
  const ERRANDS = {
    shop: { share: 0.26, stay: [4, 9] },
    leisure: { share: 0.3, stay: [6, 14] },
    bus: { share: 0.12, stay: [3, 6] },
    school: { share: 0.12, stay: [5, 10] },
    visit: { share: 0.2, stay: [6, 12] }
  };
  const KINDS = Object.keys(ERRANDS);

  const CFG = {
    max: 44, // flest fotgängare ute samtidigt
    tilesPer: 10, // vägrutor per fotgängare
    popFactor: 0.5, // gånger roten ur invånarantalet
    maxTrip: 12, // längsta promenaden i vägrutor (längre än så tar man bilen)
    near: 5 // avståndet då intresset för ett mål har sjunkit till ungefär en tredjedel
  };

  // Trottoaren ligger längre ut från vägens mitt än körfältet (0,14), så att fotgängare och bilar inte går i varandra
  const SIDE = 0.39;
  const DOOR = 0.5; // promenaden börjar och slutar vid tomtgränsen
  const FADE = 0.4;
  const SNOW_SLOW = [1, 0.85, 0.7, 0.55];

  class Pedestrians {
    constructor() {
      this.list = [];
      this.paths = new BM.RoadPath();
      this.rnd = BM.RNG(7);
      this.nextId = 1;
      this.reset();
    }

    reset() {
      this.list.length = 0;
      this.roads = 0;
      this.homes = [];
      this.places = {};
      this._recount = 0;
      this._spawn = 0;
      this._fresh = true;
    }

    _refresh(world) {
      this.roads = world.countRoads();
      this.homes = [];
      this.places = {};
      for (const k of KINDS) this.places[k] = [];
      const add = (kind, b, w) => this.places[kind].push({ b: b, w: w });
      for (const b of world.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (def.growable) {
          if (b.level === 0 || b.occ < 1) continue;
          if (def.kind === 'res') this.homes.push({ b: b, w: b.occ });
          if (b.constr > 0) continue;
          if (def.kind === 'res') add('visit', b, b.occ);
          else if (def.kind === 'com') add('shop', b, b.occ + 4);
          continue;
        }
        if (b.constr > 0 || (b.eff != null && b.eff <= 0)) continue;
        const key = def.service && def.service.key;
        const size = b.w * b.h;
        if (key === 'transit' && def.kind === 'transit') add('bus', b, 3);
        else if (def.kind === 'edu' && key !== 'library') add('school', b, size);
        else if (key === 'library' || key === 'culture' || b.type === 'museum' || def.cat === 'leisure' || def.cat === 'deco' || def.cat === 'tourism') add('leisure', b, size + 1);
      }
    }

    _pick(list, weight) {
      let tot = 0;
      for (const it of list) tot += weight(it);
      if (tot <= 0) return null;
      let r = this.rnd() * tot;
      for (const it of list) {
        r -= weight(it);
        if (r < 0) return it.b;
      }
      return null;
    }

    _ref(b) {
      return { x: b.x, y: b.y, type: b.type };
    }

    place(world, ref) {
      const b = world.buildingAt(ref.x, ref.y);
      return b && b.type === ref.type && !(BM.BUILDINGS[b.type].growable && b.level === 0) ? b : null;
    }

    /** Hur många som promenerar samtidigt. activity < 1 på kvällen och natten. */
    target(population, activity) {
      if (this.roads < 2 || population <= 0) return 0;
      const n = Math.min(CFG.max, this.roads / CFG.tilesPer, 1.5 + CFG.popFactor * Math.sqrt(population));
      return Math.max(1, Math.round(n * (activity == null ? 1 : activity)));
    }

    get active() {
      let n = 0;
      for (const p of this.list) if (p.state !== 'inside') n++;
      return n;
    }

    /** Hur en invånare ser ut: tröja, byxor, hår, barn och ibland en hund. */
    _look(home, n) {
      const h = (s) => BM.hash2(home.x * 7 + n, home.y * 3 + n, s);
      return { shirt: Math.floor(h(1) * 8), pants: Math.floor(h(2) * 3), hair: Math.floor(h(3) * 4), kid: h(4) < 0.18, dog: h(5) < 0.1 };
    }

    _newWalk(world) {
      const home = this._pick(this.homes, (it) => it.w);
      if (!home) return null;
      const open = KINDS.filter((k) => this.places[k].length);
      let r = this.rnd() * open.reduce((s, k) => s + ERRANDS[k].share, 0);
      let errand = null;
      for (const k of open) {
        r -= ERRANDS[k].share;
        if (r < 0) {
          errand = k;
          break;
        }
      }
      if (!errand) return null;
      const to = this._pick(this.places[errand], (it) => {
        const d = Math.abs(it.b.x - home.x) + Math.abs(it.b.y - home.y);
        return it.b === home || d > CFG.maxTrip + 2 ? 0 : it.w * Math.exp(-d / CFG.near);
      });
      if (!to) return null;
      const look = this._look(home, Math.floor(this.rnd() * 6));
      // Barn går till skolan och lekplatsen, inte till bussen med hund
      if (errand === 'bus' || errand === 'school') look.dog = false;
      const p = { id: this.nextId++, home: this._ref(home), look: look, speed: (look.kid ? 0.5 : 0.42) + this.rnd() * 0.12, step: this.rnd() * 2 };
      if (!this._depart(world, p, home, to, errand)) return null;
      this.list.push(p);
      return p;
    }

    _depart(world, p, from, to, errand) {
      const R = BM.RoadPath;
      const path = this.paths.to(world, R.entrances(world, from), R.entrances(world, to), CFG.maxTrip);
      if (!path) return false;
      const start = R.sideOf(world, from, path[0]);
      const end = R.sideOf(world, to, path[path.length - 1]);
      if (start < 0 || end < 0) return false;
      // Fotgängare går inte exakt i samma spår
      const lane = SIDE + ((p.id % 3) - 1) * 0.035;
      p.from = this._ref(from);
      p.to = this._ref(to);
      p.errand = errand;
      p.dir = (start + 2) % 4;
      p.pts = R.line(world, path, p.dir, end, true, lane, DOOR);
      p.seg = 1;
      p.fx = p.pts[0].x;
      p.fy = p.pts[0].y;
      p.state = 'out';
      p.timer = FADE;
      p.alpha = 0;
      return true;
    }

    /**
     * @param {number} dt spelsekunder (0 vid paus)
     * @param {number} realDt verkliga sekunder
     * @param {number} activity 1 på dagen, lägre på kvällen och natten
     */
    update(dt, realDt, world, population, activity) {
      this._recount -= realDt;
      if (this._recount <= 0) {
        this._refresh(world);
        this._recount = 2;
      }
      const target = this.target(population, activity);
      if (this._fresh) {
        this._fresh = false;
        this._fill(world, Math.round(target * 0.8));
      }
      if (target === 0) for (const p of this.list) p.done = true;
      else if (dt > 0) {
        this._dispatch(dt, world, target);
        for (const p of this.list) if (!p.done) this._step(world, p, dt);
      }
      for (const p of this.list) if (p.state !== 'inside' && !world.hasRoad(Math.floor(p.fx), Math.floor(p.fy))) p.done = true;
      if (this.list.some((p) => p.done)) this.list = this.list.filter((p) => !p.done);
    }

    _dispatch(dt, world, target) {
      this._spawn -= dt;
      const active = this.active;
      if (this._spawn > 0) return;
      this._spawn = 0.5;
      // Fler ute än det ska vara (till exempel när det blir natt): de som är framme går inte ut igen
      if (active >= target) return;
      const ready = this.list.find((p) => p.state === 'inside' && p.timer <= 0);
      if (ready) {
        const here = this.place(world, ready.to);
        const home = this.place(world, ready.home);
        ready.done = !(here && home && this._depart(world, ready, here, home, 'home'));
      } else if (this.list.length - active < target && !this._newWalk(world)) this._spawn = 1.5;
    }

    _fill(world, n) {
      for (let tries = 0; tries < n * 4 && this.list.length < n; tries++) {
        const p = this._newWalk(world);
        if (!p) continue;
        if (this.rnd() < 0.5) {
          const to = this.place(world, p.to);
          const home = this.place(world, p.home);
          if (to && home) this._depart(world, p, to, home, 'home');
        }
        p.state = 'walk';
        p.alpha = 1;
        this._advance(world, p, this.rnd() * Math.max(0, p.pts.length - 2));
      }
    }

    _step(world, p, dt) {
      if (p.state === 'walk') {
        const k = world.idx(Math.floor(p.fx), Math.floor(p.fy));
        const d = dt * p.speed * SNOW_SLOW[world.roadSnow[k]];
        p.step += d * 5;
        this._advance(world, p, d);
      } else if (p.state === 'out') {
        p.timer -= dt;
        p.alpha = BM.clamp(1 - p.timer / FADE, 0, 1);
        if (p.timer <= 0) p.state = 'walk';
      } else if (p.state === 'in') {
        p.timer -= dt;
        p.alpha = BM.clamp(p.timer / FADE, 0, 1);
        if (p.timer <= 0) {
          if (p.errand === 'home') p.done = true;
          else {
            const [min, max] = ERRANDS[p.errand].stay;
            p.state = 'inside';
            p.timer = min + this.rnd() * (max - min);
          }
        }
      } else if (p.state === 'inside') p.timer -= dt;
    }

    _advance(world, p, dist) {
      let left = dist;
      while (left > 0) {
        const q = p.pts[p.seg];
        const dx = q.x - p.fx;
        const dy = q.y - p.fy;
        const d = Math.abs(dx) + Math.abs(dy);
        if (d > 1e-4) p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3;
        if (d > left) {
          p.fx += (dx / d) * left;
          p.fy += (dy / d) * left;
          return;
        }
        p.fx = q.x;
        p.fy = q.y;
        left -= d;
        p.seg++;
        if (p.seg >= p.pts.length) {
          p.state = 'in';
          p.timer = FADE;
          return;
        }
        // Vägen framför har rivits eller målet är borta: gå hem i stället, eller försvinn
        if (!world.road[p.pts[p.seg].k] || !this.place(world, p.to)) {
          p.done = true;
          return;
        }
      }
    }
  }

  BM.Pedestrians = Pedestrians;
})();
