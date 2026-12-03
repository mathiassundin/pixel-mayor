/* Borgmästaren – invånarnas bilar: varje bil hör till ett hushåll och kör till ett ärende och hem igen (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const DIRS = BM.RoadPath.DIRS;

  /**
   * Ärenden. share = hur vanligt ärendet är när det finns något att åka till.
   * stay = hur länge bilen står parkerad vid målet, i spelsekunder [minst, högst].
   */
  const ERRANDS = {
    work: { title: 'Bil på väg till jobbet', name: 'Till jobbet', icon: 'trip_work', share: 0.5, stay: [14, 26] },
    shop: { title: 'Bil på väg till affären', name: 'Handla', icon: 'trip_shop', share: 0.3, stay: [6, 12] },
    school: { title: 'Bil på väg till skolan', name: 'Skjutsa till skolan', icon: 'trip_school', share: 0.08, stay: [2, 4] },
    leisure: { title: 'Bil på väg till fritid', name: 'Fritid och kultur', icon: 'trip_leisure', share: 0.08, stay: [8, 16] },
    visit: { title: 'Bil på väg till vänner', name: 'Hälsa på vänner', icon: 'trip_visit', share: 0.04, stay: [8, 16] },
    // Turister kör från hotellen till sevärdheterna. Ärendet slumpas inte för invånarna (share saknas).
    tour: { title: 'Turister på väg till en sevärdhet', name: 'Turistbesök', icon: 'trip_tour', stay: [8, 18] },
    home: { title: 'Bil på väg hem', name: 'Hem', icon: 'trip_home' }
  };
  const KINDS = Object.keys(ERRANDS).filter((k) => ERRANDS[k].share);

  const CFG = {
    max: 40, // flest bilar ute samtidigt
    tilesPerCar: 18, // vägrutor per bil
    popFactor: 0.45, // gånger roten ur invånarantalet
    busShare: 0.45, // andel av bilresorna som bussarna kan ersätta
    minTrip: 4, // kortare sträckor går man (vägrutor)
    maxTrip: 90,
    near: 16, // avståndet då intresset för ett mål har sjunkit till ungefär en tredjedel
    shopOnWay: 0.25, // andel som handlar på vägen hem från jobbet
    parked: 2, // parkerade bilar per bil som är ute
    perCar: 5 // invånare per bil i ett hus
  };

  const LANE = 0.14; // körfältets avstånd från vägens mitt
  const KERB = 0.4; // där bilen stannar vid huset, räknat från vägens mitt
  const GAP = 0.6; // minsta avstånd till bilen framför
  const FADE = 0.45; // sekunder att köra in i eller ut från huset
  const STOP = 1.8; // sekunder bilen står synlig när den är framme
  const TAG = 2.4; // sekunder som bubblan med ärendet syns
  const SNOW_SLOW = [1, 0.7, 0.5, 0.36];

  class Traffic {
    constructor() {
      this.cars = [];
      this.homes = [];
      this.places = {};
      this.paths = new BM.RoadPath();
      this.rnd = BM.RNG(99);
      this.nextId = 1;
      this.reset();
    }

    reset() {
      this.cars.length = 0;
      this.roads = 0;
      this._recount = 0;
      this._spawn = 0;
      this._fresh = true; // en laddad stad ska ha bilar på vägarna direkt
    }

    /* ---------------- Hushåll och mål ---------------- */
    /** Listar hushållen och vilka ärenden som går att uträtta i varje byggnad. w = hur många den lockar. */
    _refresh(world) {
      this.roads = world.countRoads();
      this.homes = [];
      this.places = {};
      for (const k of KINDS) this.places[k] = [];
      this.places.tour = [];
      const add = (kind, b, w) => this.places[kind].push({ b: b, w: w });
      for (const b of world.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (def.growable) {
          if (b.level === 0 || b.occ < 1) continue;
          // Invånarna bor kvar medan huset byggs ut
          if (def.kind === 'res') this.homes.push({ b: b, w: b.occ });
          if (b.constr > 0) continue;
          add(def.kind === 'res' ? 'visit' : 'work', b, b.occ);
          if (def.kind === 'com') add('shop', b, b.occ);
          continue;
        }
        if (b.constr > 0 || (b.eff != null && b.eff <= 0)) continue;
        const key = def.service && def.service.key;
        const size = b.w * b.h;
        // Hotell och camping: turisterna som bor där åker ut till sevärdheterna
        if (def.tour && def.tour.beds && b.guests > 0) this.homes.push({ b: b, w: b.guests, tour: true });
        if (def.tour && (def.tour.attract || def.venue)) add('tour', b, size + (def.tour.attract || 0));
        if (def.kind === 'farm') add('work', b, size);
        else if (def.kind === 'edu' && key !== 'library') add('school', b, size);
        else if (key === 'library' || key === 'culture' || b.type === 'museum' || def.cat === 'leisure' || (def.cat === 'tourism' && !(def.tour && def.tour.beds))) add('leisure', b, size);
      }
    }

    _pick(list, weight) {
      let tot = 0;
      for (const it of list) tot += weight(it);
      let r = this.rnd() * tot;
      for (const it of list) {
        r -= weight(it);
        if (r < 0) return it.b;
      }
      return null;
    }

    /** Slumpar ett ärende bland dem som har något mål i staden. */
    _errand() {
      const open = KINDS.filter((k) => this.places[k].length);
      let r = this.rnd() * open.reduce((sum, k) => sum + ERRANDS[k].share, 0);
      for (const k of open) {
        r -= ERRANDS[k].share;
        if (r < 0) return k;
      }
      return null;
    }

    /** Slumpar ett mål för ett ärende. Nära och välbesökta mål är vanligast. */
    _destination(from, errand) {
      return this._pick(this.places[errand], (it) => {
        const d = Math.abs(it.b.x - from.x) + Math.abs(it.b.y - from.y);
        return it.b === from || d > CFG.maxTrip ? 0 : it.w * Math.exp(-d / CFG.near);
      });
    }

    /** Byggnader sparas som plats och typ, så att även hus som har slagits samman hittas. */
    _ref(b) {
      return { x: b.x, y: b.y, type: b.type };
    }

    /** Byggnaden som en bil hör till eller kör till, eller null om den är riven eller nedbrunnen. */
    place(world, ref) {
      const b = world.buildingAt(ref.x, ref.y);
      return b && b.type === ref.type && !(BM.BUILDINGS[b.type].growable && b.level === 0) ? b : null;
    }

    /* ---------------- Resor ---------------- */
    /** Hur många bilar som ska vara ute samtidigt. Utan invånare är vägarna tomma. */
    target(population, transitShare) {
      if (this.roads < 2 || population <= 0) return 0;
      const n = Math.min(CFG.max, this.roads / CFG.tilesPerCar, 1 + CFG.popFactor * Math.sqrt(population));
      // Bussarna ersätter en del av bilresorna
      return Math.max(1, Math.round(n * (1 - CFG.busShare * Math.min(1, transitShare || 0))));
    }

    /** Antal bilar som syns på kartan. De andra står parkerade vid sina mål. */
    get active() {
      let n = 0;
      for (const c of this.cars) if (c.state !== 'inside') n++;
      return n;
    }

    /** Ett hushåll åker hemifrån. Returnerar bilen, eller null om inget mål passade. */
    _newTrip(world) {
      const used = new Map();
      for (const c of this.cars) {
        const k = world.idx(c.home.x, c.home.y);
        used.set(k, (used.get(k) || 0) + 1);
      }
      const home = this._pick(this.homes, (it) => ((used.get(world.idx(it.b.x, it.b.y)) || 0) < Math.ceil(it.w / CFG.perCar) ? it.w : 0));
      // Turister från hotellen åker alltid till en sevärdhet
      const tourist = !!home && !!BM.BUILDINGS[home.type].tour;
      const errand = tourist ? (this.places.tour.length ? 'tour' : null) : this._errand();
      const to = home && errand ? this._destination(home, errand) : null;
      if (!to) return null;
      const c = {
        id: this.nextId++,
        home: this._ref(home),
        // En villa har samma bil varje gång. Stora hus har flera olika.
        color: Math.floor(BM.hash2(home.x, home.y, 40 + Math.floor((this.rnd() * (home.occ || home.guests || 1)) / CFG.perCar)) * 6),
        speed: 1.3 + this.rnd() * 0.4
      };
      if (!this._depart(world, c, home, to, errand)) return null;
      this.cars.push(c);
      return c;
    }

    /** Påbörjar en resa från en byggnad till en annan. */
    _depart(world, c, from, to, errand) {
      const R = BM.RoadPath;
      const path = this.paths.to(world, R.entrances(world, from), R.entrances(world, to), CFG.maxTrip);
      if (!path || (errand !== 'home' && path.length < CFG.minTrip)) return false;
      const start = R.sideOf(world, from, path[0]);
      const end = R.sideOf(world, to, path[path.length - 1]);
      if (start < 0 || end < 0) return false;
      c.from = this._ref(from);
      c.to = this._ref(to);
      c.errand = errand;
      c.dir = (start + 2) % 4;
      c.pts = this._line(world, path, c.dir, end, true);
      c.seg = 1;
      c.fx = c.pts[0].x;
      c.fy = c.pts[0].y;
      c.state = 'out';
      c.timer = FADE;
      c.alpha = 0;
      c.tag = TAG;
      return true;
    }

    /**
     * Körlinjen genom vägrutorna: högertrafik, svängar i rätt körfält och infart mot huset i slutet.
     * first = riktningen in i den första rutan. last = riktningen mot huset vid målet.
     * kerb = true när bilen startar vid ett hus, false när den redan är ute på vägen.
     */
    _line(world, path, first, last, kerb) {
      return BM.RoadPath.line(world, path, first, last, kerb, LANE, KERB);
    }

    /** Ny väg från bilens ruta när vägen är avstängd eller målet är borta. Går det inte kör bilen hem. */
    _reroute(world, c) {
      const R = BM.RoadPath;
      const k = world.idx(Math.floor(c.fx), Math.floor(c.fy));
      const go = (ref, errand) => {
        const b = this.place(world, ref);
        const path = b && this.paths.to(world, [k], R.entrances(world, b), CFG.maxTrip * 2);
        const side = path ? R.sideOf(world, b, path[path.length - 1]) : -1;
        if (side < 0) return false;
        if (errand !== c.errand) c.tag = TAG;
        c.to = this._ref(b);
        c.errand = errand;
        c.pts = this._line(world, path, c.dir, side, false);
        c.seg = 0;
        return true;
      };
      return go(c.to, c.errand) || (c.errand !== 'home' && go(c.home, 'home'));
    }

    /** Bilen lämnar parkeringen. En del handlar på vägen hem från jobbet. */
    _leave(world, c) {
      const here = this.place(world, c.to);
      const home = this.place(world, c.home);
      if (!here || !home) return false;
      if (c.errand === 'work' && this.rnd() < CFG.shopOnWay) {
        const shop = this._destination(here, 'shop');
        if (shop && this._depart(world, c, here, shop, 'shop')) return true;
      }
      return this._depart(world, c, here, home, 'home');
    }

    /* ---------------- Uppdatering ---------------- */
    /**
     * @param {number} dt spelsekunder (0 vid paus)
     * @param {number} realDt verkliga sekunder (för det som ska hinna synas även i hög hastighet)
     */
    update(dt, realDt, world, population, transitShare, activity) {
      this._recount -= realDt;
      if (this._recount <= 0) {
        this._refresh(world);
        this._recount = 1.5;
      }
      // Färre bilar ute på kvällen och natten (activity < 1)
      const base = this.target(population, transitShare);
      const target = activity == null || activity >= 1 || base === 0 ? base : Math.max(1, Math.round(base * activity));
      if (this._fresh) {
        this._fresh = false;
        this._fill(world, Math.round(target * 0.8));
      }
      if (target === 0) for (const c of this.cars) c.done = true;
      else if (dt > 0) {
        this._dispatch(dt, world, target);
        for (const c of this.cars) if (!c.done) this._step(world, c, dt, realDt);
      }
      // Vägen under bilen kan rivas även när spelet är pausat
      for (const c of this.cars) if (c.state !== 'inside' && !world.hasRoad(Math.floor(c.fx), Math.floor(c.fy))) c.done = true;
      if (this.cars.some((c) => c.done)) this.cars = this.cars.filter((c) => !c.done);
    }

    /** Skickar ut bilar i jämn takt. De som har uträttat sitt ärende åker hem först. */
    _dispatch(dt, world, target) {
      this._spawn -= dt;
      const active = this.active;
      if (this._spawn > 0 || active >= target) return;
      this._spawn = 0.4;
      const ready = this.cars.find((c) => c.state === 'inside' && c.timer <= 0);
      if (ready) ready.done = !this._leave(world, ready);
      else if (this.cars.length - active < target * CFG.parked && !this._newTrip(world)) this._spawn = 1;
    }

    /** Fyller vägarna i en stad som just har öppnats. Bilarna är redan en bit på väg, och hälften är på väg hem. */
    _fill(world, n) {
      for (let tries = 0; tries < n * 4 && this.cars.length < n; tries++) {
        const c = this._newTrip(world);
        if (!c) continue;
        if (this.rnd() < 0.5) {
          // Hälften är på väg hem, om både målet och hemmet finns kvar
          const here = this.place(world, c.to);
          const home = this.place(world, c.home);
          if (here && home) this._depart(world, c, here, home, 'home');
        }
        c.state = 'drive';
        c.alpha = 1;
        c.tag = 0;
        this._advance(world, c, this.rnd() * (c.pts.length - 3));
      }
    }

    _step(world, c, dt, realDt) {
      c.tag = Math.max(0, c.tag - realDt);
      // Hur länge bilen står parkerad följer spelets hastighet, men in- och utfarten ska alltid hinna synas
      if (c.state !== 'drive') c.timer -= c.state === 'inside' ? dt : realDt;
      if (c.state === 'drive') {
        const k = world.idx(Math.floor(c.fx), Math.floor(c.fy));
        // Asfalt går fortare än grus, vägar som sköts av en driftdepå ger snabbare trafik, och oplogad snö bromsar
        const v = c.speed * BM.roadSpeed(world.road[k]) * (world.roadMaint[k] ? 1.3 : 1) * SNOW_SLOW[world.roadSnow[k]];
        this._advance(world, c, Math.min(dt * v, this._room(c)));
      } else if (c.state === 'out') {
        c.alpha = BM.clamp(1 - c.timer / FADE, 0, 1);
        if (c.timer <= 0) c.state = 'drive';
      } else if (c.state === 'stop') {
        if (c.timer <= 0) {
          c.state = 'in';
          c.timer = FADE;
        }
      } else if (c.state === 'in') {
        c.alpha = BM.clamp(c.timer / FADE, 0, 1);
        if (c.timer <= 0) this._park(c);
      }
    }

    /** Hur långt bilen kan köra utan att komma för nära bilen framför. */
    _room(c) {
      const [dx, dy] = DIRS[c.dir];
      let room = Infinity;
      for (const o of this.cars) {
        if (o === c || o.state !== 'drive' || o.dir !== c.dir) continue;
        const ox = o.fx - c.fx;
        const oy = o.fy - c.fy;
        const ahead = ox * dx + oy * dy;
        if (ahead > 0 && Math.abs(ox * dy) + Math.abs(oy * dx) < 0.08) room = Math.min(room, Math.max(0, ahead - GAP));
      }
      return room;
    }

    _advance(world, c, dist) {
      let left = dist;
      while (left > 0) {
        const p = c.pts[c.seg];
        const dx = p.x - c.fx;
        const dy = p.y - c.fy;
        const d = Math.abs(dx) + Math.abs(dy);
        if (d > 1e-4) c.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3;
        if (d > left) {
          c.fx += (dx / d) * left;
          c.fy += (dy / d) * left;
          return;
        }
        c.fx = p.x;
        c.fy = p.y;
        left -= d;
        c.seg++;
        if (c.seg >= c.pts.length) {
          this._arrive(c);
          return;
        }
        if ((!world.road[c.pts[c.seg].k] || !this.place(world, c.to)) && !this._reroute(world, c)) {
          c.done = true;
          return;
        }
      }
    }

    _arrive(c) {
      // Står en annan bil redan vid infarten kör den in först
      for (const o of this.cars) if (o.state === 'stop' && Math.abs(o.fx - c.fx) + Math.abs(o.fy - c.fy) < 0.1) o.timer = 0;
      c.state = 'stop';
      c.timer = STOP;
      c.tag = TAG;
    }

    _park(c) {
      if (c.errand === 'home') {
        c.done = true;
        return;
      }
      const [min, max] = ERRANDS[c.errand].stay;
      c.state = 'inside';
      c.timer = min + this.rnd() * (max - min);
    }

    /* ---------------- Uppgifter till kartan och inforutan ---------------- */
    /** Antal vägrutor kvar till målet. */
    tilesLeft(c) {
      return new Set(c.pts.slice(c.seg).map((p) => p.k)).size;
    }

    /** En bil som syns på rutan, till exempel när man väljer den med tangentbordet. */
    carOnTile(x, y) {
      return this.cars.find((c) => c.state !== 'inside' && Math.floor(c.fx) === x && Math.floor(c.fy) === y) || null;
    }
  }

  BM.ERRANDS = ERRANDS;
  BM.Traffic = Traffic;
})();
