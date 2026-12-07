/* Borgmästaren – simulering i fasta logiska steg: datum, väder, el, vatten, service, händelser, fordon, tillväxt, ekonomi (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const C = BM.C;

  const N4 = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  /** Högsta tillåtna nivå per stadsdelsprofil. */
  const PROFILE_MAX = {
    free: { res: 3, com: 3, off: 3, ind: 3, tech: 3 },
    dense: { res: 4, com: 3, off: 3, ind: 3, tech: 3 },
    suburb: { res: 2, com: 1, off: 1, ind: 1, tech: 1 },
    green: { res: 3, com: 3, off: 3, ind: 1, tech: 3 }
  };

  class Simulation {
    constructor(world, meta) {
      this.world = world;
      this.cityName = meta.name;
      this.mapType = meta.mapType;
      this.cash = meta.cash != null ? meta.cash : C.START_CASH;
      this.date = meta.date || { day: 1, month: 2, year: 1 }; // Start i mars, År 1 (Vår)
      this.speed = 1;
      this.paused = false;

      this.taxes = Simulation.migrateTaxes(meta.taxes);
      // Äldre stadsdelar saknar skatter som har tillkommit senare. De följer då stadens skatt.
      this.districts = Array.isArray(meta.districts) ? meta.districts.map((d) => Simulation.migrateDistrict(Object.assign({ taxOverride: false }, d, { taxes: Object.assign({}, this.taxes.global, d.taxes) }))) : [];
      this.activeDistrict = this.districts.length ? this.districts[0].id : 0;
      this.milestones = (meta.milestones || []).filter((id) => BM.MILESTONES.some((m) => m.id === id));
      this.mayorHouse = { unlocked: !!(meta.mayorHouse && meta.mayorHouse.unlocked) };
      this.civic = BM.Civic.none(); // stadsbyggnadernas effekter just nu
      this.weather = BM.Weather.normalize(meta.weather, this.date.month);
      this.events = BM.Events.normalize(meta.events, world);
      this.fleet = new BM.Fleet(this);
      this.loans = BM.Loans.normalize(meta.loans);
      // Lån som numera låses upp vid en tidigare milstolpe blir tillgängliga i äldre städer
      if (BM.Loans.isOpen(this)) BM.Loans.unlockReached(this);
      this.onboarding = BM.Onboarding.normalize(meta.onboarding);
      this.people = BM.Population.normalize(meta.people) || BM.Population.create();
      // Nya städer börjar med några nybyggare som väntar på de första husen
      this.growth = meta.growth || meta.tick ? BM.Growth.normalize(meta.growth) : BM.Growth.create();
      this.history = meta.history || [];
      this.notifications = new BM.NotificationLog();
      if (meta.notifications) this.notifications.load(meta.notifications);
      this.flags = Object.assign({ popMilestones: [], firstResident: false }, meta.flags || {});

      this.rnd = BM.RNG((world.seed ^ 0x9e3779b9) + (meta.tick || 0));
      // Egen slump för tidningen och besluten, så att de inte ändrar resten av simuleringens förlopp
      this.rnd2 = BM.RNG((world.seed ^ 0x51ed270b) + (meta.tick || 0));
      this.tick = meta.tick || 0;
      // Borgmästarens beslut och förtroende, lokaltidningen och familjen som spelaren följer
      this.mayor = BM.Decisions.normalize(meta.mayor);
      this.paper = BM.Newspaper.normalize(meta.paper);
      this.follow = BM.Families.normalizeFollow(meta.follow);
      // Turismen (evenemangsbesökare, feststämning och historik) och forskningens klara projekt
      this.tourism = BM.Tourism.normalize(meta.tourism);
      this.research = BM.Research.normalize(meta.research);

      this.stats = {
        population: 0,
        happiness: 0,
        education: 0,
        crime: 0,
        jobs: 0,
        otherJobs: 0, // arbetsplatser utanför jordbruket
        workers: 0,
        unemployment: 0,
        workerRatio: 0,
        demand: { res: 1, com: 0.3, off: 0, ind: 1, tech: 0 },
        power: { supply: 0, demand: 0, served: 0, unpowered: 0, shortage: false },
        water: { supply: 0, demand: 0, served: 0, pressure: 0, coverage: 0, unwatered: 0, leaks: 0, treated: 0 },
        coverage: {},
        serviceLoad: {},
        roadMaint: 0,
        lastMonth: { income: 0, expense: 0, breakdown: {} },
        roads: 0,
        snow: { roads: 0, snowy: 0, deep: 0, share: 0 },
        transit: { lines: 0, stops: 0, served: 0, buses: 0, riders: 0 },
        farm: BM.Farming.empty(),
        tourism: BM.Tourism.empty()
      };

      this._listeners = {};
      this.netDirty = true;
      BM.Newspaper.attach(this);
      this.cooldowns = { power: 0, powerShort: 0, water: 0, waterShort: 0, cashLow: 0, health: 0, garbage: 0, crime: 0, school: 0, snow: 0, leak: 0, fault: 0, merge: 0, tourism: 0 };
    }

    /** Äldre stadsdelar hade miljöprofilen som en egen planering. Nu är den ett tillägg till bebyggelsetypen. */
    static migrateDistrict(d) {
      if (d.profile === 'green') {
        d.profile = 'free';
        d.green = true;
      }
      if (BM.HEIGHT_PROFILES.indexOf(d.profile) < 0) d.profile = 'free';
      d.green = !!d.green;
      return d;
    }

    /** Migrerar skattestrukturen från sparformat v1 till v2. */
    static migrateTaxes(t) {
      const def = BM.defaultTaxes();
      if (!t) return def;
      const out = BM.defaultTaxes();
      if (t.global) for (const k of BM.TAX_KEYS) if (typeof t.global[k.key] === 'number') out.global[k.key] = t.global[k.key];
      if (t.fees) for (const k of BM.FEE_KEYS) if (typeof t.fees[k.key] === 'number') out.fees[k.key] = t.fees[k.key];
      if (t.utilities) for (const k of BM.UTILITY_KEYS) if (typeof t.utilities[k.key] === 'number') out.utilities[k.key] = t.utilities[k.key];
      out.zones = t.zones && typeof t.zones === 'object' && !Array.isArray(t.zones) ? t.zones : {};
      return out;
    }

    on(evt, cb) {
      (this._listeners[evt] = this._listeners[evt] || []).push(cb);
    }
    emit(evt, data) {
      const l = this._listeners[evt];
      if (l) for (const cb of l) cb(data);
    }

    get season() {
      return BM.seasonOf(this.date.month);
    }
    /** Kort datum för toppraden, t.ex. "12 mar, År 1 (Vår)". */
    dateLabel() {
      return this.date.day + ' ' + C.MONTHS[this.date.month].toLowerCase() + ', År ' + this.date.year + ' (' + this.season.name + ')';
    }
    /** Utskrivet datum för skärmläsare, t.ex. "12 mars år 1, vår". */
    dateLong() {
      return this.date.day + ' ' + C.MONTHS_LONG[this.date.month] + ' år ' + this.date.year + ', ' + this.season.name.toLowerCase();
    }
    shortDate() {
      return this.date.day + ' ' + C.MONTHS[this.date.month] + ' År ' + this.date.year;
    }

    notify(type, text, x, y) {
      const item = this.notifications.add({ type: type, text: text, x: x, y: y, date: this.shortDate() });
      this.emit('notify', item);
      return item;
    }

    markNetworksDirty() {
      this.netDirty = true;
    }

    /** Första gången något händer i staden: signalerar en förklarande popup, högst en gång per stad. */
    triggerOnboarding(key, info) {
      if (!BM.ONBOARDING[key] || this.onboarding[key]) return false;
      this.onboarding[key] = true;
      this.emit('onboarding', Object.assign({ key: key }, info || {}));
      return true;
    }

    /* ======================= Stadsdelar (zoner) ======================= */
    districtById(id) {
      return this.districts.find((d) => d.id === id) || null;
    }
    districtAt(x, y) {
      const id = this.world.zoneAt(x, y);
      return id ? this.districtById(id) : null;
    }
    /** Bebyggelsetypen där byggnaden står: 'free', 'dense' eller 'suburb'. */
    profileOf(b) {
      const d = this.districtAt(b.x, b.y);
      return d && d.profile !== 'green' ? d.profile : 'free';
    }
    /** Står byggnaden i en stadsdel med miljöprofil? */
    greenZone(b) {
      const d = this.districtAt(b.x, b.y);
      return !!(d && d.green);
    }
    taxFor(b, key) {
      const d = this.districtAt(b.x, b.y);
      return d && d.taxOverride ? d.taxes[key] : this.taxes.global[key];
    }
    /**
     * Högsta nivå huset kan växa till, och vad som sätter gränsen:
     * by = 'profile' (stadsdelens bebyggelsetyp), 'green' (miljöprofilen) eller 'road' (vägen huset når).
     * road: den bästa vägtypen huset når (0–3).
     */
    levelLimit(b) {
      const def = BM.BUILDINGS[b.type];
      let max = PROFILE_MAX[this.profileOf(b)][def.kind] || 3;
      let by = 'profile';
      // Miljöprofilen stoppar tung industri, även ihop med en annan bebyggelsetyp
      if (this.greenZone(b) && (PROFILE_MAX.green[def.kind] || 3) < max) {
        max = PROFILE_MAX.green[def.kind] || 3;
        by = 'green';
      }
      // Vägen sätter också en gräns: vid en grusväg blir det inga flerbostadshus eller höghus
      const road = this.world.bestRoad(b.x, b.y, b.w, b.h);
      const rmax = BM.roadMaxLevel(road, def.kind);
      if (rmax < max) {
        max = rmax;
        by = 'road';
      }
      return { max: max, by: by, road: road };
    }
    maxLevel(b) {
      return this.levelLimit(b).max;
    }
    createDistrict() {
      if (this.districts.length >= C.MAX_DISTRICTS) return null;
      let id = 1;
      while (this.districtById(id)) id++;
      const used = new Set(this.districts.map((d) => d.name));
      const name = C.DISTRICT_NAMES.find((n) => !used.has(n)) || 'Stadsdel ' + id;
      const d = { id: id, name: name, color: C.DISTRICT_COLORS[(id - 1) % C.DISTRICT_COLORS.length], profile: 'free', green: false, taxOverride: false, taxes: Object.assign({}, this.taxes.global) };
      this.districts.push(d);
      this.activeDistrict = id;
      this.syncZoneTaxes();
      return d;
    }
    deleteDistrict(id) {
      const w = this.world;
      for (let y = 0; y < w.size; y++) for (let x = 0; x < w.size; x++) if (w.zone[w.idx(x, y)] === id) w.setZone(x, y, 0);
      this.districts = this.districts.filter((d) => d.id !== id);
      if (this.activeDistrict === id) this.activeDistrict = this.districts.length ? this.districts[0].id : 0;
      this.syncZoneTaxes();
    }
    districtTileCount(id) {
      let c = 0;
      const z = this.world.zone;
      for (let i = 0; i < z.length; i++) if (z[i] === id) c++;
      return c;
    }
    /** Speglar stadsdelarnas egna skattesatser till taxes.zones (sparas i sparfilen). */
    syncZoneTaxes() {
      const zones = {};
      for (const d of this.districts) if (d.taxOverride) zones[d.id] = Object.assign({}, d.taxes);
      this.taxes.zones = zones;
    }

    /* ======================= Fast tidssteg ======================= */
    step() {
      const dt = 1 / C.TICKS_PER_SEC;
      this.tick++;
      if (this.netDirty) {
        this.computePower();
        this.computeWater();
        this.netDirty = false;
        // Elnätet har ändrats: pröva nästa dag om någon kraftledning har blivit överflödig
        this.linesDue = true;
      }
      // Fordon och utryckningar rör sig i samma fasta steg som resten av simuleringen
      this.fleet.step(dt);
      BM.Events.step(this, dt);
      if (this.tick % C.TICKS_PER_DAY === 0) this.daily();
    }

    daily() {
      const d = this.date;
      BM.Weather.daily(this);
      this.computePower();
      this.computeWater();
      if (this.linesDue) {
        this.linesDue = false;
        this.pruneLines();
      }
      BM.Civic.refresh(this);
      if (d.day % 2 === 0) {
        BM.Services.compute(this, 2);
        BM.Tourism.compute(this);
      }
      if (d.day % 10 === 1) this.computePollution();
      this.updateDemand();
      this.updateBuildings();
      BM.Merging.daily(this);
      BM.Upgrades.daily(this);
      BM.Venues.daily(this);
      BM.Research.daily(this);
      BM.Tourism.daily(this);
      BM.Farming.daily(this);
      BM.Population.daily(this);
      BM.Events.daily(this);
      this.fleet.daily();
      BM.Loans.checkCash(this);
      this.checkMilestones();
      this.checkWarnings();
      this.updateForecast();
      for (const k in this.cooldowns) if (this.cooldowns[k] > 0) this.cooldowns[k]--;

      d.day++;
      if (d.day > C.DAYS_PER_MONTH) {
        d.day = 1;
        const prevSeason = this.season.id;
        this.monthly();
        d.month++;
        if (d.month > 11) {
          d.month = 0;
          d.year++;
          BM.Population.yearly(this);
          const last = this.people.last;
          const born = last.births || last.deaths ? ' Förra året föddes ' + BM.formatNumber(last.births) + ' och avled ' + BM.formatNumber(last.deaths) + ' invånare.' : '';
          this.notify('info', 'Ett nytt år har börjat – välkommen till År ' + d.year + '!' + born);
          this.emit('newYear', d.year);
        }
        if (this.season.id !== prevSeason) this.seasonChanged();
        this.emit('month', d);
      }
      this.emit('day', d);
    }

    /** Kör servicetäckning direkt (t.ex. efter att en byggnad placerats eller sparfil laddats). */
    refreshServices() {
      BM.Services.compute(this, 0);
    }

    seasonChanged() {
      const msg = {
        spring: 'Våren har kommit! Vårblommorna slår ut och den sista snön smälter bort.',
        summer: 'Sommaren är här – soliga dagar, djup grönska och enstaka sommarskurar.',
        autumn: 'Hösten har börjat. Löven skiftar i gult och rött och höstregnen kommer.',
        winter: 'Vintern har anlänt. Snöfall kommer i perioder om 1–2 dagar – driftdepåns plogbilar håller vägarna farbara.'
      };
      BM.Weather.seasonChanged(this);
      // Strandbad och skridskobana öppnar och stänger direkt när årstiden byts
      this.refreshServices();
      this.notify('season', msg[this.season.id]);
      this.emit('season', this.season);
    }

    /* ======================= Elnät ======================= */
    producerOutput(b) {
      const def = BM.BUILDINGS[b.type];
      let out = def.produce;
      if (b.type === 'wind') out *= BM.mapTypeById(this.mapType).windBonus * BM.Weather.windFactor(this.weather) * (1 + BM.Research.fx(this, 'wind'));
      if (b.type === 'solar') out *= BM.Weather.solarFactor(this.weather, this.season.id) * (1 + BM.Research.fx(this, 'solar'));
      if (def.eduReq) out *= BM.Services.knowledgeEff(this, def);
      return out * BM.Upgrades.powerFactor(b);
    }

    computePower() {
      const w = this.world;
      const S = w.size;
      const n = w.n;
      w.lineLive.fill(0);
      w.powerCover.fill(0);
      const blds = Array.from(w.buildings.values());
      for (const b of blds) {
        b.powered = false;
        b._pv = 0;
      }
      // Var en ny byggnad skulle få el: inom 2 rutor från en byggnad eller en ledning i nätet (samma regler som grannarna nedan)
      const cover = (x, y, v) => {
        if (x < 0 || y < 0 || x >= S || y >= S) return;
        const k = y * S + x;
        if (w.terrain[k] === C.TERRAIN.WATER || w.terrain[k] === C.TERRAIN.MOUNTAIN) return;
        if (!w.powerCover[k] || v === 1) w.powerCover[k] = v;
      };
      const coverNode = (node, v) => {
        if (node < n) {
          const x = node % S;
          const y = (node / S) | 0;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) cover(x + dx, y + dy, v);
          return;
        }
        const b = w.buildings.get(node - n);
        if (!b) return;
        for (let yy = b.y - 2; yy < b.y + b.h + 2; yy++) for (let xx = b.x - 2; xx < b.x + b.w + 2; xx++) cover(xx, yy, v);
      };
      const lineSeen = new Uint8Array(n);
      let totalSupply = 0;
      let totalDemand = 0;
      let served = 0;
      let unpowered = 0;
      let shortage = false;
      let shortInfo = null;

      const powerFx = 1 + BM.Research.fx(this, 'power');
      // Ett kraftverk med el-fel har löst ut och levererar ingen el
      const isProducer = (b) => BM.BUILDINGS[b.type].kind === 'power' && b.constr === 0 && !b.fault;
      const demandOf = (b) => {
        const def = BM.BUILDINGS[b.type];
        if (b.constr > 0) return 0;
        // Smarta elnät (forskning) minskar förbrukningen i hus och företag
        if (def.growable) return (BM.levelStats(b).power || 0) * powerFx;
        return def.powerUse || 0;
      };

      // Grannar: noder kodas som rutindex (kraftledning) eller n + byggnads-id.
      // Ledningar hänger ihop med ledningar intill (4-grannar). Byggnader och ledningar når varandra inom 2 rutor,
      // precis som byggnader når andra byggnader – så räcker det att ledningen börjar i det gula området i el-vyn.
      const neighbors = (node, out) => {
        out.length = 0;
        if (node < n) {
          const x = node % S;
          const y = (node / S) | 0;
          for (const [dx, dy] of N4) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
            const k = ny * S + nx;
            if (w.powerLine[k] && !w.fault[k]) out.push(k);
          }
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
              const id = w.bldg[ny * S + nx];
              if (id >= 0 && out.indexOf(n + id) < 0) out.push(n + id);
            }
        } else {
          const b = w.buildings.get(node - n);
          if (!b) return out;
          for (let yy = b.y - 2; yy < b.y + b.h + 2; yy++) {
            for (let xx = b.x - 2; xx < b.x + b.w + 2; xx++) {
              if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
              const k = yy * S + xx;
              if (xx >= b.x && xx < b.x + b.w && yy >= b.y && yy < b.y + b.h) {
                // Ledning på samma ruta som en obebyggd tomt
                if (w.powerLine[k] && !w.fault[k]) out.push(k);
                continue;
              }
              const id = w.bldg[k];
              if (id >= 0 && id !== b.id) out.push(n + id);
              if (w.powerLine[k] && !w.fault[k]) out.push(k);
            }
          }
        }
        return out;
      };

      const tmp = [];
      // En trasig kraftledning bryter elnätet: noden ingår inte i grannlistorna
      for (let i = 0; i < n; i++) if (w.fault[i]) lineSeen[i] = 1;
      for (const start of blds) {
        if (start._pv || !isProducer(start)) continue;
        // Fas 1: samla komponenten
        const comp = [];
        const queue = [n + start.id];
        start._pv = 1;
        while (queue.length) {
          const node = queue.pop();
          comp.push(node);
          neighbors(node, tmp);
          for (const nb of tmp) {
            if (nb < n) {
              if (!lineSeen[nb]) {
                lineSeen[nb] = 1;
                queue.push(nb);
              }
            } else {
              const nbB = w.buildings.get(nb - n);
              if (nbB && !nbB._pv) {
                nbB._pv = 1;
                queue.push(nb);
              }
            }
          }
        }
        // Fas 2: multikälls-BFS från producenterna (närmast först)
        let supply = 0;
        const order = [];
        const seen = new Set();
        const q2 = [];
        for (const node of comp) {
          if (node >= n) {
            const b = w.buildings.get(node - n);
            if (isProducer(b)) {
              supply += this.producerOutput(b);
              q2.push(node);
              seen.add(node);
              b.powered = true;
            }
          }
        }
        let head = 0;
        while (head < q2.length) {
          const node = q2[head++];
          order.push(node);
          neighbors(node, tmp);
          for (const nb of tmp) {
            if (!seen.has(nb)) {
              seen.add(nb);
              q2.push(nb);
            }
          }
        }
        totalSupply += supply;
        let remaining = supply;
        let compShort = false;
        let compDemand = 0;
        for (const node of order) {
          if (node < n) {
            if (supply > 0) w.lineLive[node] = 1;
            continue;
          }
          const b = w.buildings.get(node - n);
          if (!b || isProducer(b)) continue;
          const d = demandOf(b);
          totalDemand += d;
          compDemand += d;
          if (d <= remaining + 1e-6 && supply > 0) {
            b.powered = true;
            remaining -= d;
            served += d;
          } else if (supply > 0) {
            compShort = true;
          }
        }
        if (supply > 0) for (const node of order) coverNode(node, compShort ? 2 : 1);
        if (compShort) {
          shortage = true;
          if (!shortInfo || compDemand - supply > shortInfo.demand - shortInfo.supply) shortInfo = { supply: supply, demand: compDemand };
        }
      }
      // Räkna byggnader utan el som behöver el
      for (const b of blds) {
        const def = BM.BUILDINGS[b.type];
        if (b.constr > 0) continue;
        const needs = (def.growable && b.level > 0) || def.needsPower || (!def.growable && def.powerUse > 0);
        if (needs && !b.powered) {
          unpowered++;
          if (!b._pv) totalDemand += demandOf(b);
        }
        b.unpoweredDays = needs && !b.powered ? b.unpoweredDays + 1 : 0;
      }
      this.stats.power = { supply: totalSupply, demand: totalDemand, served: served, unpowered: unpowered, shortage: shortage, short: shortInfo };
    }

    /* ======================= Vattennät ======================= */
    computeWater() {
      const w = this.world;
      const S = w.size;
      const n = w.n;
      w.pipeWet.fill(0);
      w.pipeDist.fill(-1);
      w.waterCover.fill(0);
      const net = new Int32Array(n).fill(-1);
      const blds = Array.from(w.buildings.values());
      for (const b of blds) {
        b.watered = false;
        b._wn = -1;
        b.treating = 0;
      }

      // Märk upp rörnät (4-grannar)
      let netCount = 0;
      for (let i = 0; i < n; i++) {
        if (!w.pipe[i] || net[i] >= 0) continue;
        const id = netCount++;
        const st = [i];
        net[i] = id;
        while (st.length) {
          const k = st.pop();
          const x = k % S;
          const y = (k / S) | 0;
          for (const [dx, dy] of N4) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
            const kk = ny * S + nx;
            if (w.pipe[kk] && net[kk] < 0) {
              net[kk] = id;
              st.push(kk);
            }
          }
        }
      }
      const nets = [];
      for (let i = 0; i < netCount; i++) nets.push({ supply: 0, starts: [], demand: 0, served: 0, treat: 0, leaks: 0 });
      // Vattenläckor sänker trycket i det rörnät där de finns
      for (let i = 0; i < n; i++) if (w.leak[i] && net[i] >= 0) nets[net[i]].leaks++;

      const touchNet = (b) => {
        let found = -1;
        const starts = [];
        for (let yy = b.y - 1; yy <= b.y + b.h; yy++)
          for (let xx = b.x - 1; xx <= b.x + b.w; xx++) {
            if (!w.inB(xx, yy)) continue;
            const k = yy * S + xx;
            if (w.pipe[k]) {
              if (found < 0) found = net[k];
              if (net[k] === found) starts.push(k);
            }
          }
        return { found: found, starts: starts };
      };

      // Vattenkällor kopplas till rör under eller direkt intill fotavtrycket
      for (const b of blds) {
        const def = BM.BUILDINGS[b.type];
        if (def.kind !== 'water' || b.constr > 0) continue;
        if (def.needsPower && !b.powered) continue;
        if (def.needsShore && !w.waterAdjacent(b.x, b.y, b.w, b.h)) continue;
        const t = touchNet(b);
        if (t.found >= 0) {
          nets[t.found].supply += BM.Upgrades.waterOut(b);
          for (const s of t.starts) nets[t.found].starts.push(s);
          b._wn = t.found;
        }
      }

      let totalSupply = 0;
      let totalDemand = 0;
      let served = 0;
      const waterFx = 1 + BM.Research.fx(this, 'water');
      const demandOf = (b) => {
        const def = BM.BUILDINGS[b.type];
        if (b.constr > 0) return 0;
        // Snålspolande teknik (forskning) minskar förbrukningen i hus och företag
        if (def.growable) return (BM.levelStats(b).water || 0) * waterFx;
        return def.water || 0;
      };

      const assigned = new Set();
      for (let id = 0; id < nets.length; id++) {
        const nt = nets[id];
        if (nt.leaks) nt.supply *= Math.max(0.35, 1 - 0.35 * nt.leaks);
        if (nt.supply <= 0) continue;
        totalSupply += nt.supply;
        // BFS i rörnätet från källorna -> ordning och avstånd
        const q = [];
        for (const s of nt.starts) {
          if (w.pipeDist[s] < 0) {
            w.pipeDist[s] = 0;
            q.push(s);
          }
        }
        let head = 0;
        while (head < q.length) {
          const k = q[head++];
          const x = k % S;
          const y = (k / S) | 0;
          for (const [dx, dy] of N4) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
            const kk = ny * S + nx;
            if (net[kk] === id && w.pipeDist[kk] < 0) {
              w.pipeDist[kk] = w.pipeDist[k] + 1;
              q.push(kk);
            }
          }
        }
        // Konsumenter i närmast-först-ordning (radie 2 runt varje rör)
        const consumers = [];
        for (const k of q) {
          w.pipeWet[k] = 1;
          const x = k % S;
          const y = (k / S) | 0;
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
              const kk = ny * S + nx;
              w.waterCover[kk] = 1;
              const bid = w.bldg[kk];
              if (bid >= 0 && !assigned.has(bid)) {
                assigned.add(bid);
                const b = w.buildings.get(bid);
                if (b) consumers.push(b);
              }
            }
        }
        let remaining = nt.supply;
        for (const b of consumers) {
          const d = demandOf(b);
          if (d <= 0) {
            if (BM.BUILDINGS[b.type].growable) b.watered = true;
            continue;
          }
          nt.demand += d;
          totalDemand += d;
          if (d <= remaining) {
            remaining -= d;
            served += d;
            nt.served += d;
            b.watered = true;
          }
        }
      }
      // Reningsverk: kopplas till rörnätet och renar avloppsvattnet
      let treated = 0;
      for (const b of blds) {
        const def = BM.BUILDINGS[b.type];
        if (def.kind !== 'treatment' || b.constr > 0 || !b.powered) continue;
        const t = touchNet(b);
        if (t.found < 0) continue;
        b._wn = t.found;
        const eff = BM.Services.knowledgeEff(this, def);
        const nt = nets[t.found];
        const cap = BM.Upgrades.treat(b) * eff;
        const take = Math.max(0, Math.min(cap, nt.served - nt.treat));
        nt.treat += take;
        treated += take;
        b.treating = take;
        b.treatEff = eff;
      }
      // Byggnader utan rörtäckning
      let needing = 0;
      let wateredCount = 0;
      let unwatered = 0;
      for (const b of blds) {
        const d = demandOf(b);
        if (d <= 0) continue;
        needing++;
        if (b.watered) wateredCount++;
        else {
          unwatered++;
          if (!assigned.has(b.id)) totalDemand += d;
        }
      }
      this.stats.water = {
        supply: totalSupply,
        demand: totalDemand,
        served: served,
        treated: treated,
        pressure: totalDemand > 0 ? Math.min(1, totalSupply / totalDemand) : totalSupply > 0 ? 1 : 0,
        coverage: needing > 0 ? wateredCount / needing : 1,
        unwatered: unwatered,
        leaks: this.events.filter((e) => e.type === 'leak').length
      };
    }

    /* ======================= Föroreningar ======================= */
    computePollution() {
      const w = this.world;
      const S = w.size;
      w.pollution.fill(0);
      const pop = this.stats.population;
      // Beslut om filter, miljökrav eller fabriker ändrar utsläppen från industri och kraftverk
      // Forskning om renare industri minskar dem också
      const polFx = Math.max(0, 1 + BM.Decisions.policy(this).pollution) * Math.max(0, 1 + BM.Research.fx(this, 'pollution'));
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (b.constr > 0) continue;
        let p = 0;
        let r = 0;
        if (def.growable && def.kind === 'ind' && b.level > 0) {
          p = BM.levelStats(b).pollution * polFx;
          r = 5;
        } else if (def.pollution) {
          p = def.pollution * polFx * BM.Upgrades.pollutionFactor(b);
          r = def.pollutionRadius || 6;
        } else if (def.growable && def.kind === 'res' && pop > 300 && b.level > 0 && b.cov && (b.cov.garbage || 0) < 0.5) {
          // Utebliven sophämtning ger lokal nedskräpning
          p = 0.25 * (1 - (b.cov.garbage || 0));
          r = 2;
        }
        // Biltrafik kring täta bostäder och butiker – bussarna minskar utsläppen
        if (def.growable && ((def.kind === 'res' && b.level >= 3) || (def.kind === 'com' && b.level >= 2))) {
          const tp = 0.07 * (b.level - 1) * (1 - 0.6 * ((b.cov && b.cov.transit) || 0));
          if (tp > p) {
            p = tp;
            r = 2;
          }
        }
        if (p <= 0) continue;
        if (this.greenZone(b)) p *= 0.5;
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
          for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
            if (x < 0 || y < 0 || x >= S || y >= S) continue;
            const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
            if (d > r) continue;
            w.pollution[y * S + x] += p * (1 - d / r) * 0.6;
          }
        }
      }
      // Reningsverk renar mark och vatten i sin omgivning
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (def.kind !== 'treatment' || !b.treating) continue;
        const r = BM.Upgrades.cleanRadius(b);
        const k = 0.7 * (b.treatEff || 1);
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
          for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
            if (x < 0 || y < 0 || x >= S || y >= S) continue;
            if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r) continue;
            w.pollution[y * S + x] *= 1 - k;
          }
      }
    }

    /* ======================= Efterfrågan ======================= */
    updateDemand() {
      let pop = 0;
      let comJobs = 0;
      let offJobs = 0;
      let indJobs = 0;
      let techJobs = 0;
      let jobs = 0;
      let happySum = 0;
      let eduSum = 0;
      for (const b of this.world.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (!def.growable || b.level === 0) continue;
        const cap = BM.levelStats(b).cap;
        if (def.kind === 'res') {
          // Invånarna bor kvar medan huset byggs ut eller slås samman
          pop += b.occ;
          happySum += b.happy * b.occ;
          eduSum += (b.edu || 0) * b.occ;
        } else {
          // Efterfrågan räknar även med det som byggs. Jobben finns först när bygget är klart.
          jobs += BM.Growth.usableCap(b);
          if (def.kind === 'com') comJobs += cap;
          else if (def.kind === 'off') offJobs += cap;
          else if (def.kind === 'ind') indJobs += cap;
          else if (def.kind === 'tech') techJobs += cap;
        }
      }
      const workers = pop * 0.6;
      const s = this.stats;
      s.population = pop;
      // Jordbruket sysselsätter främst dem som saknar annat jobb
      BM.Farming.staff(this, workers, jobs);
      const farmJobs = s.farm.jobs;
      const allJobs = jobs + farmJobs;
      s.happiness = pop > 0 ? happySum / pop : 0;
      s.education = pop > 0 ? eduSum / pop : 0;
      s.jobs = allJobs;
      s.otherJobs = jobs;
      s.workers = workers;
      s.unemployment = workers > 0 ? Math.max(0, workers - allJobs) / workers : 0;
      const tax = this.taxes.global;
      const taxAdj = (t) => -BM.Civic.taxOver(this, t) * 0.04;
      // Kollektivtrafik utökar invånarnas räckvidd till jobb – fler vill flytta hit och handla
      const tr = (s.coverage && s.coverage.transit) || 0;
      s.demand.res = BM.clamp((allJobs + 40 - workers) / (workers * 0.5 + 40) + taxAdj(tax.residential) + tr * 0.08, -1, 1);
      s.demand.com = BM.clamp((pop * 0.22 + 10 - comJobs) / (comJobs * 0.5 + 20) + taxAdj(tax.commercial) + tr * 0.05, -1, 1);
      // Kontor och hi-tech efterfrågas först när de är upplåsta, så att spelaren aldrig ser ett behov som inte går att fylla
      s.demand.off = BM.Milestones.isUnlocked(this, 'off') ? BM.clamp((workers * 0.35 * (0.2 + s.education) + 5 - offJobs) / (offJobs * 0.5 + 20) + taxAdj(tax.office), -1, 1) : -1;
      // Jordbruk och hi-tech sysselsätter en del av dem som annars skulle arbeta i den tunga industrin
      s.demand.ind = BM.clamp((pop * 0.38 + 25 - indJobs - farmJobs * BM.FARM.indShare - techJobs * BM.TECH.indShare) / (indJobs * 0.5 + 25) + taxAdj(tax.industry) - s.education * 0.25, -1, 1);
      s.demand.tech = BM.Milestones.isUnlocked(this, 'tech') ? BM.clamp(BM.HighTech.demand(this, workers, techJobs) + taxAdj(tax.tech), -1, 1) : -1;
      s.workerRatio = jobs > 0 ? Math.min(1, workers / jobs) : 0;
      // Turister och mässor ger butikerna fler kunder
      const tourCom = BM.Tourism.comDemand(this);
      if (tourCom > 0) s.demand.com = BM.clamp(s.demand.com + tourCom, -1, 1);
      // Borgmästarens beslut kan tillfälligt öka eller minska efterfrågan
      const pd = BM.Decisions.policy(this).demand;
      for (const k in pd) if (pd[k] && s.demand[k] > -1) s.demand[k] = BM.clamp(s.demand[k] + pd[k], -1, 1);
    }

    /* ======================= Byggnader & tillväxt ======================= */
    feeMood() {
      // Avgifter över standard sänker trivseln, under standard höjer den något
      let m = 0;
      for (const k of BM.UTILITY_KEYS) {
        const p = BM.feePressure(this.taxes.utilities[k.key], k);
        m += p > 0 ? -p * 5 : -p * 1.2;
      }
      for (const k of BM.FEE_KEYS) {
        const p = BM.feePressure(this.taxes.fees[k.key], k);
        m += p > 0 ? -p * 3 : -p * 0.8;
      }
      return m;
    }

    resHappiness(b, pol, feeMood) {
      const s = this.stats;
      const cov = b.cov || {};
      const prof = this.profileOf(b);
      const green = this.greenZone(b);
      let t = 50;
      t += b.powered ? 10 : -25;
      t += b.watered ? 10 : -12;
      t -= pol * 38 * (green ? 1.3 : 1);
      t -= BM.Civic.taxOver(this, this.taxFor(b, 'residential')) * 2.5;
      t += this.civic.happy;
      t += feeMood;
      if (s.unemployment > 0.15) t -= 10;
      if (this.nearAvenue(b)) t += 6;
      t += 3 * (cov.fire || 0) + 3 * (cov.police || 0) + 6 * (cov.health || 0) + 4 * (cov.culture || 0) + 2 * (cov.library || 0) + 3 * (cov.garbage || 0);
      if (s.population > 300) t -= 8 * (1 - (cov.garbage || 0));
      if (s.population > 600) t -= 5 * (1 - (cov.cemetery || 0));
      if (s.population > 300) t += 3 * (cov.elderly || 0) - 2;
      t += 10 * (cov.mayor || 0);
      t += 5 * (cov.park || 0) + 4 * (cov.sport || 0) + 4 * (cov.transit || 0) + 5 * (cov.deco || 0);
      // Närodlad mat
      t += BM.FARM.happy * s.farm.food;
      t -= this.ruinPenalty(b);
      // Oplogad snö utanför dörren besvärar invånarna
      if (s.snow && s.snow.share > 0.3) t -= 6 * s.snow.share;
      t += (b.edu || 0) * 6;
      t -= (b.crime || 0) * 25;
      if (prof === 'dense') t -= 3;
      else if (prof === 'suburb') t += 5;
      if (green && (this.world.greenery(b.x, b.y, 2) >= 3 || (cov.park || 0) > 0.5)) t += 5;
      return BM.clamp(t, 0, 100);
    }

    /**
     * Ska tomten vänta på tomten framför sig? En tomt i andra raden, utan egen väg, börjar byggas
     * först när tomten mellan den och vägen har börjat byggas. Tomter med väg bakom bygger som vanligt.
     */
    frontLotFirst(b) {
      const w = this.world;
      if (w.roadAdjacent(b.x, b.y, b.w, b.h)) return false;
      const waits = (x, y) => {
        if (!w.inB(x, y) || !w.roadAdjacent(x, y, 1, 1)) return false;
        const o = w.buildingAt(x, y);
        return !!o && o !== b && o.type === b.type && o.level === 0 && o.constr === 0 && o.powered;
      };
      for (let i = 0; i < b.w; i++) if (waits(b.x + i, b.y - 1) || waits(b.x + i, b.y + b.h)) return true;
      for (let j = 0; j < b.h; j++) if (waits(b.x - 1, b.y + j) || waits(b.x + b.w, b.y + j)) return true;
      return false;
    }

    /** Hur mycket ruiner i närheten sänker trivseln (avtar med avståndet, högst 25). */
    ruinPenalty(b) {
      let p = 0;
      const r = BM.BUILDINGS.ruin.radius;
      for (const q of this._ruins || []) {
        const d = Math.hypot(q.x + q.w / 2 - (b.x + b.w / 2), q.y + q.h / 2 - (b.y + b.h / 2)) - (Math.max(q.w, q.h) - 1) / 2;
        if (d < r) p += 14 * (1 - Math.max(0, d - 1) / r);
      }
      return Math.min(25, p);
    }

    updateBuildings() {
      const w = this.world;
      const s = this.stats;
      this._ruins = [];
      for (const b of w.buildings.values()) if (b.type === 'ruin') this._ruins.push(b);
      const rnd = this.rnd;
      const feeMood = this.feeMood();
      // Ingen brottslighet innan polisstationer går att bygga
      const crimeOn = BM.Milestones.isUnlocked(this, 'police_s');
      // Många turister ger lite fler ficktjuvar
      const tourCrime = BM.Tourism.crimeFactor(this);
      const G = BM.GROWTH;
      const day = BM.Growth.beginDay(this);
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        b.age++;
        b.levelAge++;
        if (b.constr > 0) {
          b.constr--;
          if (b.constr === 0) {
            this.netDirty = true;
            this.emit('constructed', b);
            if (BM.Upgrades.list(b.type).length && !this.flags.upgradeTip) {
              this.flags.upgradeTip = true;
              this.notify('info', 'Tips: servicebyggnader och skolor kan byggas ut. Klicka på byggnaden och välj under Bygg ut, till exempel antenn, större garage eller fler våningar.', b.x, b.y);
            }
          }
          continue;
        }
        if (!def.growable) continue;

        const pol = Math.min(1, w.pollution[w.idx(b.x, b.y)] || 0);
        const prof = this.profileOf(b);
        const green = this.greenZone(b);
        // Stadsdelens planering styr också husens utseende (se BM.ProfileSprites)
        b.prof = prof;
        b.eco = green;
        const cov = b.cov || {};

        // Utbildning och brottslighet (bostäder)
        if (def.kind === 'res') {
          const target = Math.min(1, BM.Services.eduTarget(b) + this.civic.edu);
          b.edu = b.edu < target ? Math.min(target, b.edu + G.eduUp) : Math.max(target, b.edu - G.eduDown);
          const base = 0.05 + b.level * 0.03 + s.unemployment * 0.3 + (prof === 'dense' ? 0.04 : 0);
          b.crime = crimeOn ? base * (1 - 0.85 * (cov.police || 0)) * (1 - this.civic.crime) * tourCrime : 0;
        }

        // Trivsel
        let target;
        if (b.level === 0) target = 55 + (b.powered ? 5 : -5);
        else if (def.kind === 'res') target = this.resHappiness(b, pol, feeMood);
        else {
          target = 55 + (b.powered ? 10 : -25) + (b.watered ? 10 : -12) - pol * 10 + 4 * (cov.fire || 0) + 4 * (cov.police || 0);
          target -= BM.Civic.taxOver(this, this.taxFor(b, BM.TAX_OF[def.kind])) * 2;
          target = BM.clamp(target, 0, 100);
        }
        b.happy += (target - b.happy) * 0.12;

        const dem = s.demand[def.kind];
        const maxLv = this.maxLevel(b);
        // Hus intill en trädallé byggs ut snabbare och lättare
        const avenue = b.level > 0 && this.nearAvenue(b);
        const AV = G.avenue;
        const speed = (prof === 'dense' ? 1.5 : 1) * (avenue ? AV.speed : 1);
        const happyOk = (v) => b.happy >= v - (avenue ? AV.happy : 0);
        // Utveckling (nivåhöjning) enligt stadsdelens och vägens regler och stadens växttakt
        if (b.level < maxLv && BM.Growth.canStart(day, b)) {
          const chance = G.levelChance[b.level];
          const start = () => {
            if (rnd() >= (chance[0] + dem * chance[1]) * speed) return;
            const capBefore = BM.levelStats(b).cap;
            this.levelUp(b);
            BM.Growth.started(day, b, capBefore);
          };
          const ripe = b.levelAge > G.levelAge[b.level] * (avenue ? AV.age : 1);
          const techOk = () => def.kind !== 'tech' || !BM.HighTech.missing(this, b.level + 1).length;
          if (b.level === 0) {
            const eduOk = def.kind !== 'off' || s.education >= 0.1;
            // Butiker, kontor och industri byggs först när någon har flyttat in i staden
            const popOk = def.kind === 'res' || s.population > 0;
            if (b.powered && dem > 0 && eduOk && popOk && techOk() && !this.frontLotFirst(b)) start();
          } else if (b.level === 1) {
            const popReq = def.kind === 'res' ? 0 : def.kind === 'com' ? 120 : def.kind === 'off' ? 600 : 80;
            if (b.powered && b.watered && happyOk(55) && dem > 0.05 && ripe && s.population >= popReq && techOk()) start();
          } else if (b.level === 2) {
            const popReq = def.kind === 'res' ? 250 : def.kind === 'com' ? 600 : def.kind === 'off' ? 1500 : 450;
            let ok = b.powered && b.watered && happyOk(68) && dem > 0.15 && ripe && s.population >= popReq;
            if (def.kind === 'res') ok = ok && b.edu >= 0.15;
            if (def.kind === 'off') ok = ok && s.education >= 0.35;
            ok = ok && techOk();
            if (green && def.kind === 'res') ok = ok && pol < 0.15 && (w.greenery(b.x, b.y, 3) >= 3 || (cov.park || 0) > 0.5);
            if (ok) start();
          } else if (b.level === 3 && def.kind === 'res') {
            if (b.powered && b.watered && happyOk(74) && dem > 0.1 && ripe && s.population >= 1500 && b.edu >= 0.35) start();
          }
        }

        // Beläggning
        if (b.level > 0) {
          let cap = BM.levelStats(b).cap;
          if (def.kind === 'res') {
            let desired = cap;
            // Vid ett avbrott bor invånarna kvar en tid. De som sedan flyttar ut kommer tillbaka när felet är löst.
            const outage = !b.powered || (!b.watered && b.level >= 2);
            b.outDays = outage ? (b.outDays || 0) + 1 : Math.max(0, Math.min(G.outageDays, b.outDays || 0) - 1);
            if (outage && b.outDays > G.outageDays) {
              if (!b.powered) desired *= 0.25;
              if (!b.watered && b.level >= 2) desired *= 0.7;
            }
            const livable = Math.round(desired);
            // Missnöjet under ett avbrott och strax efter får ingen att flytta för gott
            if (!b.outDays) {
              if (b.happy < 35) desired *= 0.6;
              if (dem < -0.4) desired *= 0.85;
            }
            desired = Math.round(desired);
            if (b.occ < desired && !outage) {
              const before = b.occ;
              b.occ += BM.Growth.moveIn(this, day, Math.min(desired - b.occ, 1 + rnd.int(Math.ceil(cap * 0.15))));
              if (before === 0 && b.occ > 0 && !this.flags.firstResident) {
                this.flags.firstResident = true;
                this.notify('milestone', 'De första invånarna har flyttat in i ' + this.cityName + '!', b.x, b.y);
              }
            } else if (b.occ > desired) {
              if (b.occ > livable) {
                // Avbrott: hushållen lämnar huset ett i taget och väntar på att få komma tillbaka
                if (rnd() < G.outageMove) {
                  const left = Math.min(1, b.occ - livable);
                  this.growth.waiting += left;
                  b.occ -= left;
                }
              } else b.occ = Math.max(desired, b.occ - 1 - rnd.int(Math.ceil(cap * 0.08)));
            }
          } else {
            // Kontor och hi-tech arbetar med lägre kapacitet om staden saknar utbildning
            if (def.eduReq) cap = cap * BM.Services.knowledgeEff(this, def);
            const ratio = b.powered ? s.workerRatio : s.workerRatio * 0.3;
            const desired = Math.round(cap * ratio);
            if (b.occ < desired) b.occ = Math.min(desired, b.occ + 1 + rnd.int(Math.ceil(cap * 0.2)));
            else if (b.occ > desired) b.occ = Math.max(desired, b.occ - 1 - rnd.int(Math.ceil(cap * 0.1)));
          }
        }
      }
      BM.Growth.endDay(this, day);
      this.updateDemand();
      // Befolkningsnotiser
      const marks = [100, 250, 500, 1000, 2000, 3500, 5000, 7500, 10000, 15000, 20000];
      for (const m of marks) {
        if (s.population >= m && this.flags.popMilestones.indexOf(m) < 0) {
          this.flags.popMilestones.push(m);
          this.notify('milestone', this.cityName + ' har nu ' + BM.formatNumber(m) + ' invånare!');
        }
      }
    }

    /**
     * Kraftledningar som inte längre behövs, eftersom husen når elen via varandra, rivs av sig själva.
     * Spelaren får tillbaka samma andel som vid rivning, och en notis första gången.
     */
    pruneLines() {
      const removed = BM.PowerLines.prune(this);
      if (!removed) return;
      const refund = Math.round(removed * BM.INFRA.powerline.cost * BM.REFUND);
      this.cash += refund;
      this.netDirty = true;
      if (!this.flags.linePruneTip) {
        this.flags.linePruneTip = true;
        this.notify('info', 'Husen leder nu elen vidare till varandra, så kraftledningar som inte längre behövs har rivits av sig själva. Du fick tillbaka ' + BM.formatMoney(refund) + '. Ledningar ut till obebyggd mark lämnas kvar.');
      }
    }

    nearAvenue(b) {
      const w = this.world;
      for (let y = b.y - 1; y <= b.y + b.h; y++)
        for (let x = b.x - 1; x <= b.x + b.w; x++) {
          if (w.inB(x, y) && w.road[w.idx(x, y)] === C.ROAD.AVENUE) return true;
        }
      return false;
    }

    levelUp(b) {
      const def = BM.BUILDINGS[b.type];
      if (b.level >= def.levels.length - 1) return;
      b.level++;
      b.levelAge = 0;
      b.constr = BM.GROWTH.constr[b.level];
      if (b.level === 1) this.world.replaceLines(b);
      this.netDirty = true;
      this.emit('levelup', b);
    }

    /* ======================= Milstolpar ======================= */
    checkMilestones() {
      const got = BM.Milestones.check(this);
      for (const m of got) {
        this.cash += m.grant;
        const names = m.unlocks.map((t) => BM.BUILDINGS[t].name);
        let text = 'Milstolpe uppnådd: ' + m.name + '! Statsbidrag ' + BM.formatMoney(m.grant) + '.';
        if (names.length) text += ' Nytt att bygga: ' + names.join(', ') + '.';
        if (m.features) text += ' Nya funktioner: ' + m.features.map((f) => BM.FEATURES[f].name.toLowerCase()).join(' och ') + '.';
        text += ' Du får nu äga ' + m.sectors + ' marksektorer.';
        this.notify('milestone', text);
        if (m.features && m.features.indexOf('taxes') >= 0) {
          this.notify('milestone', 'Skattejusteringen är upplåst! Som borgmästare har du nu befogenhet att styra stadens skattesatser, avgifter och taxor. Öppna Skatter & avgifter i budgeten (B).');
        }
        BM.Loans.onMilestone(this);
        if (m.unlocks.indexOf('mayor') >= 0 && !this.mayorHouse.unlocked) {
          this.mayorHouse.unlocked = true;
          this.notify('milestone', 'Borgmästarens hus är upplåst och kan byggas helt gratis (0 kr) under Stadsbyggnader. Det finns kvar i byggmenyn tills du placerar det.');
        }
        this.emit('milestone', m);
      }
    }

    /* ======================= Ekonomi ======================= */
    monthlyBreakdown() {
      const w = this.world;
      const tx = this.taxes;
      const B = {
        incRes: 0, incCom: 0, incOff: 0, incInd: 0, incTech: 0, incFarm: 0,
        feeSchool: 0, feeHealth: 0, feeRescue: 0, feeDepot: 0, feeCulture: 0, feeSport: 0, incTransit: 0,
        utilPower: 0, utilWater: 0, utilSewage: 0, utilGarbage: 0,
        upBuild: 0, upService: 0, upCivic: 0, upTransit: 0, upLeisure: 0, upRoads: 0, upBridges: 0, upLines: 0, upPipes: 0,
        loanAmort: 0, loanInterest: 0, incDecisions: 0, upDecisions: 0,
        incHotel: 0, incTourShop: 0, upTourism: 0
      };
      // Hur stor del av underlaget som betalar varje månad, per avgift och taxa
      const use = {};
      for (const k of BM.FEE_KEYS.concat(BM.UTILITY_KEYS)) use[k.key] = k.use || 1;
      const taxRow = { res: 'incRes', com: 'incCom', off: 'incOff', ind: 'incInd', tech: 'incTech' };
      const feeMap = { school: 'feeSchool', health: 'feeHealth', rescue: 'feeRescue', depot: 'feeDepot', culture: 'feeCulture', sport: 'feeSport' };
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (def.growable) {
          if (b.level > 0) B[taxRow[def.kind]] += BM.Civic.taxIncome(this, b, this.taxFor(b, BM.TAX_OF[def.kind]));
          continue;
        }
        const extra = BM.Upgrades.upkeep(b);
        if (def.cat === 'civic') B.upCivic += def.upkeep || 0;
        else if (def.kind === 'service' || def.kind === 'edu' || def.kind === 'research') B.upService += BM.Civic.serviceCost(this, (def.upkeep || 0) + extra);
        else if (def.cat === 'tourism') B.upTourism += (def.upkeep || 0) + extra;
        else if (def.kind === 'transit') B.upTransit += (def.upkeep || 0) + extra + (b.line ? b.line.buses * BM.BUS_UPKEEP : 0);
        else if (def.kind === 'leisure') B.upLeisure += def.upkeep || 0;
        else B.upBuild += (def.upkeep || 0) + extra;
        if (def.service && b.constr === 0) {
          const svc = def.service;
          if (svc.key === 'garbage') B.utilGarbage += (b.served || 0) * tx.utilities.garbage * use.garbage;
          else if (svc.key === 'transit') continue;
          else if (svc.fee && feeMap[svc.fee]) B[feeMap[svc.fee]] += (b.served || 0) * tx.fees[svc.fee] * use[svc.fee];
        }
      }
      B.incFarm = BM.Farming.income(this);
      const tour = BM.Tourism.income(this);
      B.incHotel = tour.hotel;
      B.incTourShop = tour.shop;
      B.incTransit = ((this.stats.transit && this.stats.transit.riders) || 0) * tx.fees.transit;
      B.utilPower = (this.stats.power.served || 0) * tx.utilities.power * use.power;
      B.utilWater = (this.stats.water.served || 0) * tx.utilities.water * use.water;
      B.utilSewage = (this.stats.water.treated || 0) * tx.utilities.sewage * use.sewage;
      const I = BM.INFRA;
      let roads = 0;
      for (let i = 0; i < w.n; i++) {
        const r = w.road[i];
        if (r) {
          roads++;
          if (w.terrain[i] === C.TERRAIN.WATER) B.upBridges += I.bridge.upkeep;
          else B.upRoads += I[BM.ROAD_INFO[r].key].upkeep;
        }
        if (w.powerLine[i]) B.upLines += I.powerline.upkeep;
        if (w.pipe[i]) B.upPipes += I.pipe.upkeep;
      }
      this.stats.roads = roads;
      const loans = BM.Loans.monthlyCost(this);
      B.loanAmort = loans.amort;
      B.loanInterest = loans.interest;
      // Avtal och åtaganden från borgmästarens beslut
      const dm = BM.Decisions.policy(this).monthly;
      if (dm > 0) B.incDecisions = dm;
      else B.upDecisions = -dm;
      for (const k in B) B[k] = Math.round(B[k]);
      const income = B.incRes + B.incCom + B.incOff + B.incInd + B.incTech + B.incFarm + B.feeSchool + B.feeHealth + B.feeRescue + B.feeDepot + B.feeCulture + B.feeSport + B.incTransit + B.utilPower + B.utilWater + B.utilSewage + B.utilGarbage + B.incDecisions + B.incHotel + B.incTourShop;
      const expense = B.upBuild + B.upService + B.upCivic + B.upTransit + B.upLeisure + B.upTourism + B.upRoads + B.upBridges + B.upLines + B.upPipes + B.loanAmort + B.loanInterest + B.upDecisions;
      return { income: income, expense: expense, breakdown: B };
    }

    /** Prognos för månadens netto (visas bredvid kassan). */
    updateForecast() {
      const f = this.monthlyBreakdown();
      this.stats.forecast = { income: f.income, expense: f.expense, net: f.income - f.expense };
    }

    monthly() {
      const m = this.monthlyBreakdown();
      const before = this.cash;
      this.cash += m.income - m.expense;
      BM.Loans.settleMonth(this);
      BM.Population.monthly(this);
      BM.Tourism.monthly(this);
      this.stats.lastMonth = m;
      this.history.push({
        month: this.date.month,
        year: this.date.year,
        income: m.income,
        expense: m.expense,
        population: Math.round(this.stats.population),
        happiness: Math.round(this.stats.happiness),
        education: Math.round(this.stats.education * 100),
        cash: Math.round(this.cash)
      });
      while (this.history.length > 12) this.history.shift();
      const net = m.income - m.expense;
      if (net < -50 && this.stats.population > 0) {
        this.notify('economy', 'Underskott i ' + C.MONTHS_LONG[this.date.month] + ': ' + BM.formatMoney(net) + '. Se över skatter, avgifter och driftskostnader i budgeten.');
      }
      if (this.cash < 0 && before >= 0) {
        this.notify('economy', 'Kassan är tom! Du kan inte bygga förrän ekonomin återhämtar sig.');
      } else if (this.cash < 5000 && before >= 5000) {
        this.notify('economy', 'Varning: kassan understiger 5 000 kr.');
      }
      BM.Loans.checkCash(this);
      this.emit('payday', m);
      // Nya ärenden, löften och val, familjen som spelaren följer och månadens tidning
      BM.Decisions.monthly(this);
      BM.Families.followMonthly(this);
      BM.Newspaper.publish(this);
    }

    canAfford(cost) {
      return cost <= 0 || this.cash >= cost;
    }
    spend(cost) {
      this.cash -= cost;
      BM.Loans.checkCash(this);
    }

    /* ======================= Varningar ======================= */
    checkWarnings() {
      const s = this.stats;
      const p = s.power;
      const wt = s.water;
      const w = this.world;
      const findBld = (pred) => {
        for (const b of w.buildings.values()) if (pred(b)) return b;
        return null;
      };
      const isDevRes = (b) => BM.BUILDINGS[b.type].kind === 'res' && b.level > 0 && b.constr === 0;
      if (p.shortage && this.cooldowns.powerShort === 0) {
        const b = findBld((b) => !b.powered && b.constr === 0 && ((BM.BUILDINGS[b.type].growable && b.level > 0) || BM.BUILDINGS[b.type].needsPower));
        const sh = p.short || { supply: p.supply, demand: p.demand };
        this.notify('power', 'Elbrist! Ett elnät producerar ' + sh.supply.toFixed(1) + ' MW men behöver ' + sh.demand.toFixed(1) + ' MW. Bygg fler kraftverk eller koppla ihop elnäten med kraftledningar.', b ? b.x : null, b ? b.y : null);
        this.cooldowns.powerShort = 120;
      } else if (!p.shortage && p.unpowered >= 3 && this.cooldowns.power === 0) {
        const b = findBld((b) => !b.powered && b.constr === 0 && BM.BUILDINGS[b.type].growable && b.level > 0);
        if (b) {
          this.notify('power', p.unpowered + ' byggnader saknar el. Anslut dem till elnätet med kraftledningar.', b.x, b.y);
          this.cooldowns.power = 90;
        }
      }
      const shortWater = wt.supply > 0 && wt.demand > wt.supply;
      if (shortWater && this.cooldowns.waterShort === 0) {
        const b = findBld((b) => !b.watered && b.constr === 0 && BM.BUILDINGS[b.type].growable && b.level > 0);
        this.notify('water', 'Vattenbrist! Trycket i rörnätet är bara ' + Math.round(wt.pressure * 100) + ' %. Bygg fler vattenpumpar eller vattentorn, eller bygg ut de du har (klicka på dem).', b ? b.x : null, b ? b.y : null);
        this.cooldowns.waterShort = 120;
      } else if (!shortWater && wt.unwatered >= 4 && this.cooldowns.water === 0) {
        const b = findBld((b) => !b.watered && b.constr === 0 && BM.BUILDINGS[b.type].growable && b.level > 0);
        if (b) {
          this.notify('water', wt.unwatered + ' byggnader saknar vatten. Dra vattenrör till dem i den underjordiska vyn (V).', b.x, b.y);
          this.cooldowns.water = 90;
        }
      }
      const cov = s.coverage || {};
      if (s.population > 400 && (cov.health || 0) < 0.6 && this.cooldowns.health === 0 && BM.Milestones.isUnlocked(this, 'clinic')) {
        const b = findBld((b) => isDevRes(b) && (!b.cov || (b.cov.health || 0) < 0.5));
        this.notify('info', 'Sjukvården räcker inte till: ' + Math.round((1 - (cov.health || 0)) * 100) + ' % av invånarna saknar vård. Bygg en vårdcentral eller ett sjukhus.', b ? b.x : null, b ? b.y : null);
        this.cooldowns.health = 150;
      }
      if (s.population > 300 && (cov.garbage || 0) < 0.6 && this.cooldowns.garbage === 0 && BM.Milestones.isUnlocked(this, 'garbage')) {
        const b = findBld((b) => isDevRes(b) && (!b.cov || (b.cov.garbage || 0) < 0.5));
        this.notify('garbage', 'Soporna hopar sig: ' + Math.round((1 - (cov.garbage || 0)) * 100) + ' % av hushållen saknar sophämtning. Bygg en sopstation.', b ? b.x : null, b ? b.y : null);
        this.cooldowns.garbage = 150;
      }
      // Oplogade vintervägar
      const sn = s.snow;
      if (sn && sn.roads >= 20 && sn.share > 0.45 && this.cooldowns.snow === 0) {
        let depots = 0;
        for (const b of w.buildings.values()) if (b.type === 'depot' && b.constr === 0) depots++;
        let k = -1;
        for (let i = 0; i < w.n && k < 0; i++) if (w.roadSnow[i] >= 2) k = i;
        const msg =
          'Oplogade vintervägar: ' + Math.round(sn.share * 100) + ' % av vägarna är täckta av snö. Trafiken och utryckningsfordonen går långsammare.' +
          (depots ? ' Plogbilarna arbetar för fullt – vägar utanför driftdepåns radie plogas inte, fler driftdepåer röjer snabbare.' : ' Bygg en kommunal driftdepå (under Service) så att plogbilar kan röja vägarna.');
        this.notify('snow', msg, k >= 0 ? k % w.size : null, k >= 0 ? (k / w.size) | 0 : null);
        this.cooldowns.snow = 40;
      }
      if (s.population > 400 && s.crime > 0.1 && this.cooldowns.crime === 0 && BM.Milestones.isUnlocked(this, 'police_s')) {
        const b = findBld((b) => isDevRes(b) && (b.crime || 0) > 0.1);
        this.notify('crime', 'Brottsligheten ökar i staden. Fler polisstationer och färre arbetslösa hjälper.', b ? b.x : null, b ? b.y : null);
        this.cooldowns.crime = 180;
      }
    }

    /* ======================= Serialisering ======================= */
    serialize(extra) {
      const w = this.world;
      const E = BM.SaveManager;
      this.syncZoneTaxes();
      return Object.assign(
        {
          game: C.GAME_ID,
          saveVersion: C.SAVE_VERSION,
          timestamp: Date.now(),
          city: { name: this.cityName, mapType: this.mapType, size: w.size, seed: w.seed, startSector: w.startSector },
          sectors: Array.from(w.sectors),
          cash: Math.round(this.cash),
          date: Object.assign({}, this.date),
          season: this.season.id,
          weather: Object.assign({}, this.weather),
          milestones: this.milestones.slice(),
          mayorHouse: { unlocked: this.mayorHouse.unlocked, built: !!w.uniques.mayor },
          taxes: JSON.parse(JSON.stringify(this.taxes)),
          districts: JSON.parse(JSON.stringify(this.districts)),
          history: this.history.slice(),
          notifications: this.notifications.serialize(),
          flags: JSON.parse(JSON.stringify(this.flags)),
          onboarding: Object.assign({}, this.onboarding),
          loans: BM.Loans.serialize(this.loans),
          people: BM.Population.serialize(this.people),
          growth: BM.Growth.serialize(this.growth),
          mayor: BM.Decisions.serialize(this.mayor),
          paper: BM.Newspaper.serialize(this.paper),
          follow: this.follow ? JSON.parse(JSON.stringify(this.follow)) : null,
          tourism: BM.Tourism.serialize(this.tourism),
          research: BM.Research.serialize(this.research),
          stats: { population: Math.round(this.stats.population), happiness: Math.round(this.stats.happiness), education: Math.round(this.stats.education * 100) },
          tick: this.tick,
          grid: {
            terrain: E.encodeU8(w.terrain),
            trees: E.encodeU8(w.trees),
            road: E.encodeU8(w.road),
            powerLine: E.encodeU8(w.powerLine),
            pipe: E.encodeU8(w.pipe),
            zone: E.encodeU8(w.zone),
            farm: E.encodeU8(w.farm),
            roadSnow: E.encodeU8(w.roadSnow)
          },
          nextBuildingId: w.nextId,
          buildings: Array.from(w.buildings.values()).map((b) => {
            const def = BM.BUILDINGS[b.type];
            // Påbyggnader, evenemang och forskningsprojekt
            const extra = Object.assign(BM.Upgrades.save(b), BM.Venues.save(b), BM.Research.save(b));
            if (b.merged) Object.assign(extra, { merged: true, front: b.front, w: b.w, h: b.h });
            if (b.type === 'ruin') Object.assign(extra, { was: b.was, w: b.w, h: b.h });
            return Object.assign(extra, {
              id: b.id,
              type: b.type,
              x: b.x,
              y: b.y,
              level: b.level,
              occ: Math.round(b.occ),
              capacity: def.growable ? BM.levelStats(b).cap : def.service ? BM.Upgrades.capacity(b) : 0,
              happy: Math.round(b.happy),
              edu: Math.round((b.edu || 0) * 1000) / 1000,
              constr: b.constr,
              variant: b.variant,
              age: b.age,
              levelAge: b.levelAge,
              pressureDays: b.pressureDays || 0,
              flip: !!b.flip
            });
          }),
          events: BM.Events.serialize(this.events)
        },
        extra || {}
      );
    }

    static fromSave(data) {
      const E = BM.SaveManager;
      const size = data.city.size;
      const world = new BM.World(size, data.city.mapType, data.city.seed);
      world.startSector = data.city.startSector || { sx: 0, sy: 0 };
      const n = size * size;
      world.terrain.set(E.decodeU8(data.grid.terrain, n));
      world.trees.set(E.decodeU8(data.grid.trees, n));
      world.road.set(E.decodeU8(data.grid.road, n));
      world.powerLine.set(E.decodeU8(data.grid.powerLine, n));
      world.pipe.set(E.decodeU8(data.grid.pipe, n));
      if (data.grid.zone) world.zone.set(E.decodeU8(data.grid.zone, n));
      if (data.grid.roadSnow) world.roadSnow.set(E.decodeU8(data.grid.roadSnow, n));
      for (let i = 0; i < n; i++) if (!world.road[i]) world.roadSnow[i] = 0;
      for (let i = 0; i < world.sectors.length; i++) world.sectors[i] = data.sectors[i] ? 1 : 0;
      for (const bd of data.buildings) {
        // Okända byggnader hoppas över, och en unik byggnad kan bara finnas en gång
        if (!BM.BUILDINGS[bd.type] || world.uniques[bd.type]) continue;
        const def = BM.BUILDINGS[bd.type];
        const merged = !!bd.merged && def.growable;
        const level = def.growable ? BM.clamp(bd.level | 0, merged ? BM.MERGE.minLevel : 0, def.levels.length - 1) : def.maxLevel ? BM.clamp(bd.level | 0, 1, def.maxLevel) : 1;
        const b = world.addBuilding(bd.type, bd.x, bd.y, {
          id: bd.id,
          level: level,
          occ: bd.occ || 0,
          happy: bd.happy != null ? bd.happy : 60,
          edu: bd.edu || 0,
          constr: bd.constr || 0,
          variant: bd.variant || 0,
          age: bd.age || 0,
          levelAge: bd.levelAge || 0,
          pressureDays: bd.pressureDays || 0,
          flip: bd.flip,
          merged: merged,
          front: merged ? bd.front : -1,
          was: bd.was,
          w: merged || def.id === 'ruin' ? bd.w : 0,
          h: merged || def.id === 'ruin' ? bd.h : 0
        });
        BM.Upgrades.load(b, bd);
        BM.Venues.load(b, bd);
        BM.Research.load(b, bd);
      }
      // Jordbruksmark (från v5). Okända värden och rutor som är upptagna av annat rensas.
      if (data.grid.farm) {
        const farm = E.decodeU8(data.grid.farm, n);
        for (let i = 0; i < n; i++) world.farm[i] = farm[i] < BM.CROPS.length + 2 && !world.road[i] && world.bldg[i] < 0 && world.terrain[i] !== C.TERRAIN.WATER ? farm[i] : 0;
      }
      // Äldre sparfiler (v1–v3): händelser som redan har inträffat förklaras inte som "första gången",
      // och en borgmästare som redan har ändrat skatterna behåller den rätten
      const flags = Object.assign({}, data.flags);
      if (data.saveVersion < 4) {
        const tx = Simulation.migrateTaxes(data.taxes);
        const std = BM.defaultTaxes();
        if (['global', 'fees', 'utilities'].some((g) => Object.keys(std[g]).some((k) => tx[g][k] !== std[g][k]))) flags.taxesUnlocked = true;
      }
      if (data.nextBuildingId) world.nextId = Math.max(world.nextId, data.nextBuildingId);
      const sim = new Simulation(world, {
        name: data.city.name,
        mapType: data.city.mapType,
        cash: data.cash,
        date: Object.assign({ day: 1, month: 2, year: 1 }, data.date),
        taxes: data.taxes,
        districts: data.districts,
        milestones: data.milestones,
        mayorHouse: data.mayorHouse,
        weather: data.weather,
        events: data.events,
        history: data.history,
        notifications: data.notifications,
        flags: flags,
        onboarding: data.onboarding || BM.Onboarding.inferFromSave(data),
        loans: data.loans,
        people: data.people,
        growth: data.growth || {},
        mayor: data.mayor,
        paper: data.paper,
        follow: data.follow,
        tourism: data.tourism,
        research: data.research,
        tick: data.tick
      });
      // Zoner utan stadsdel (från äldre sparfiler) rensas
      for (let i = 0; i < n; i++) if (world.zone[i] && !sim.districtById(world.zone[i])) world.zone[i] = 0;
      BM.Farming.refresh(sim);
      sim.computePower();
      sim.computeWater();
      sim.updateDemand();
      BM.Civic.refresh(sim);
      sim.refreshServices();
      sim.computePollution();
      sim.updateDemand();
      BM.Weather.updateStats(sim);
      if (BM.Population.normalize(data.people)) BM.Population.reconcile(sim);
      else BM.Population.seed(sim);
      BM.Civic.refresh(sim);
      BM.Tourism.compute(sim);
      sim.updateForecast();
      // Äldre sparfiler (före v8): turism, evenemang, forskning och blåljusfliken är nya
      if (data.saveVersion < 8) {
        const news = Object.keys(BM.BUILDINGS).filter((t) => (BM.BUILDINGS[t].cat === 'tourism' || BM.BUILDINGS[t].research) && BM.Milestones.isUnlocked(sim, t) && BM.BUILDINGS[t].unlock > 0);
        if (news.length) sim.notify('milestone', 'Nytt att bygga: ' + news.map((t) => BM.BUILDINGS[t].name).join(', ') + '. Turism, evenemang och forskning finns under Turism & evenemang och Utbildning. Brand, polis och vård har flyttat till fliken Blåljus.');
      }
      // Äldre sparfiler (före v6): berätta vad som har tillkommit för städer som redan har nått milstolparna
      if (data.saveVersion < 6) {
        const news = Object.keys(BM.BUILDINGS).filter((t) => (BM.BUILDINGS[t].kind === 'civic' || t === 'tech') && BM.Milestones.isUnlocked(sim, t));
        if (news.length) sim.notify('milestone', 'Nytt att bygga för städer som har kommit så här långt: ' + news.map((t) => BM.BUILDINGS[t].name).join(', ') + '. Borgmästarens hus har flyttat till Stadsbyggnader.');
      }
      return sim;
    }
  }

  BM.Simulation = Simulation;
})();
