/* Borgmästaren – simulering i fasta logiska steg: datum, el, vatten, tillväxt, ekonomi (Model) */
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

  class Simulation {
    constructor(world, meta) {
      this.world = world;
      this.cityName = meta.name;
      this.mapType = meta.mapType;
      this.cash = meta.cash != null ? meta.cash : C.START_CASH;
      this.date = meta.date || { day: 1, month: 2, year: 1 }; // Start i mars, År 1 (Vår)
      this.tick = 0;
      this.speed = 1;
      this.paused = false;

      this.taxes = meta.taxes || {
        global: { residential: 9, commercial: 9, office: 9, industry: 9, service: 0, power: 0, water: 0, sewage: 0, garbage: 0 },
        zones: {}
      };
      this.milestones = meta.milestones || [];
      this.mayorHouse = meta.mayorHouse || { unlocked: false, built: false };
      this.weather = meta.weather || { current: 'klart', snowDepth: 0, snowCover: 0, precipitationDaysLeft: 0 };
      this.events = meta.events || [];
      this.history = meta.history || [];
      this.notifications = new BM.NotificationLog();
      if (meta.notifications) this.notifications.load(meta.notifications);
      this.flags = meta.flags || { popMilestones: [], firstResident: false };

      this.rnd = BM.RNG((world.seed ^ 0x9e3779b9) + (meta.tick || 0));
      this.tick = meta.tick || 0;

      this.stats = {
        population: 0,
        happiness: 0,
        jobs: 0,
        workers: 0,
        unemployment: 0,
        demand: { res: 1, com: 0.3, ind: 1 },
        power: { supply: 0, demand: 0, served: 0, unpowered: 0, shortage: false },
        water: { supply: 0, demand: 0, served: 0, pressure: 0, coverage: 0, unwatered: 0, leaks: 0 },
        lastMonth: { income: 0, expense: 0, breakdown: {} },
        roads: 0
      };

      this._listeners = {};
      this.netDirty = true;
      this.cooldowns = { power: 0, powerShort: 0, water: 0, waterShort: 0, cashLow: 0 };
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
    dateLabel() {
      return C.MONTHS[this.date.month] + ', År ' + this.date.year + ' (' + this.season.name + ')';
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

    /* ======================= Fast tidssteg ======================= */
    step() {
      this.tick++;
      if (this.netDirty) {
        this.computePower();
        this.computeWater();
        this.netDirty = false;
      }
      if (this.tick % C.TICKS_PER_DAY === 0) this.daily();
    }

    daily() {
      const d = this.date;
      this.computePower();
      this.computeWater();
      if (d.day % 10 === 1) this.computePollution();
      this.updateDemand();
      this.updateBuildings();
      this.checkWarnings();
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
          this.notify('info', 'Ett nytt år har börjat – välkommen till År ' + d.year + '!');
          this.emit('newYear', d.year);
        }
        if (this.season.id !== prevSeason) this.seasonChanged();
        this.emit('month', d);
      }
      this.emit('day', d);
    }

    seasonChanged() {
      const msg = {
        spring: 'Våren har kommit! Marken grönskar och dagarna blir längre.',
        summer: 'Sommaren är här – soliga dagar och djup grönska.',
        autumn: 'Hösten har börjat. Löven skiftar i gult och rött.',
        winter: 'Vintern har anlänt. Kalla dagar väntar invånarna.'
      };
      this.notify('season', msg[this.season.id]);
      this.emit('season', this.season);
    }

    /* ======================= Elnät ======================= */
    computePower() {
      const w = this.world;
      const S = w.size;
      const n = w.n;
      w.lineLive.fill(0);
      const blds = Array.from(w.buildings.values());
      for (const b of blds) {
        b.powered = false;
        b._pv = 0;
      }
      const lineSeen = new Uint8Array(n);
      const windBonus = BM.mapTypeById(this.mapType).windBonus;
      let totalSupply = 0;
      let totalDemand = 0;
      let served = 0;
      let unpowered = 0;
      let shortage = false;
      let shortInfo = null;

      const isProducer = (b) => BM.BUILDINGS[b.type].kind === 'power' && b.constr === 0;
      const produce = (b) => {
        const def = BM.BUILDINGS[b.type];
        return b.type === 'wind' ? def.produce * windBonus : def.produce;
      };
      const demandOf = (b) => {
        const def = BM.BUILDINGS[b.type];
        if (b.constr > 0) return 0;
        if (def.growable) return def.levels[b.level].power || 0;
        if (def.powerUse) return def.powerUse;
        return 0;
      };

      // Grannar: noder kodas som rutindex (kraftledning) eller n + byggnads-id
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
            if (w.powerLine[k]) out.push(k);
          }
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
              const id = w.bldg[ny * S + nx];
              if (id >= 0) out.push(n + id);
            }
        } else {
          const b = w.buildings.get(node - n);
          if (!b) return out;
          for (let yy = b.y - 2; yy < b.y + b.h + 2; yy++) {
            for (let xx = b.x - 2; xx < b.x + b.w + 2; xx++) {
              if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
              if (xx >= b.x && xx < b.x + b.w && yy >= b.y && yy < b.y + b.h) continue;
              const k = yy * S + xx;
              const id = w.bldg[k];
              if (id >= 0 && id !== b.id) out.push(n + id);
              const near = xx >= b.x - 1 && xx <= b.x + b.w && yy >= b.y - 1 && yy <= b.y + b.h;
              if (near && w.powerLine[k]) out.push(k);
            }
          }
        }
        return out;
      };

      const tmp = [];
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
              supply += produce(b);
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
        if (compShort) {
          shortage = true;
          if (!shortInfo || compDemand - supply > shortInfo.demand - shortInfo.supply) shortInfo = { supply: supply, demand: compDemand };
        }
      }
      // Räkna byggnader utan el som behöver el
      for (const b of blds) {
        const def = BM.BUILDINGS[b.type];
        if (b.constr > 0) continue;
        const needs = (def.growable && b.level > 0) || def.needsPower;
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
      for (let i = 0; i < netCount; i++) nets.push({ supply: 0, starts: [], demand: 0 });

      // Vattenkällor kopplas till rör under eller direkt intill fotavtrycket
      for (const b of blds) {
        const def = BM.BUILDINGS[b.type];
        if (def.kind !== 'water' || b.constr > 0) continue;
        if (def.needsPower && !b.powered) continue;
        if (def.needsShore && !w.waterAdjacent(b.x, b.y, b.w, b.h)) continue;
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
        if (found >= 0) {
          nets[found].supply += def.waterOut;
          for (const s of starts) nets[found].starts.push(s);
          b._wn = found;
        }
      }

      let totalSupply = 0;
      let totalDemand = 0;
      let served = 0;
      const demandOf = (b) => {
        const def = BM.BUILDINGS[b.type];
        if (!def.growable || b.constr > 0) return 0;
        return def.levels[b.level].water || 0;
      };

      const assigned = new Set();
      for (let id = 0; id < nets.length; id++) {
        const nt = nets[id];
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
            b.watered = true;
          }
        }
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
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (b.constr > 0) continue;
        let p = 0;
        let r = 0;
        if (def.growable && def.kind === 'ind' && b.level > 0) {
          p = def.levels[b.level].pollution;
          r = 5;
        } else if (def.pollution) {
          p = def.pollution;
          r = def.pollutionRadius || 6;
        }
        if (p <= 0) continue;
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
    }

    /* ======================= Efterfrågan ======================= */
    updateDemand() {
      let pop = 0;
      let comJobs = 0;
      let indJobs = 0;
      let happySum = 0;
      for (const b of this.world.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (!def.growable || b.level === 0 || b.constr > 0) continue;
        const cap = def.levels[b.level].cap;
        if (def.kind === 'res') {
          pop += b.occ;
          happySum += b.happy * b.occ;
        } else if (def.kind === 'com') comJobs += cap;
        else if (def.kind === 'ind') indJobs += cap;
      }
      const jobs = comJobs + indJobs;
      const workers = pop * 0.6;
      const s = this.stats;
      s.population = pop;
      s.happiness = pop > 0 ? happySum / pop : 0;
      s.jobs = jobs;
      s.workers = workers;
      s.unemployment = workers > 0 ? Math.max(0, workers - jobs) / workers : 0;
      const tax = this.taxes.global;
      const taxAdj = (t) => (9 - t) * 0.04;
      s.demand.res = BM.clamp((jobs + 40 - workers) / (workers * 0.5 + 40) + taxAdj(tax.residential), -1, 1);
      s.demand.com = BM.clamp((pop * 0.22 + 10 - comJobs) / (comJobs * 0.5 + 20) + taxAdj(tax.commercial), -1, 1);
      s.demand.ind = BM.clamp((pop * 0.38 + 25 - indJobs) / (indJobs * 0.5 + 25) + taxAdj(tax.industry), -1, 1);
      s.workerRatio = jobs > 0 ? Math.min(1, workers / jobs) : 0;
    }

    /* ======================= Byggnader & tillväxt ======================= */
    updateBuildings() {
      const w = this.world;
      const s = this.stats;
      const rnd = this.rnd;
      const tax = this.taxes.global;
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        b.age++;
        b.levelAge++;
        if (b.constr > 0) {
          b.constr--;
          if (b.constr === 0) {
            this.netDirty = true;
            this.emit('constructed', b);
          }
          continue;
        }
        if (!def.growable) continue;

        // Trivsel
        const pol = Math.min(1, w.pollution[w.idx(b.x, b.y)] || 0);
        let target = 55;
        if (b.level > 0) {
          target += b.powered ? 10 : -25;
          target += b.watered ? 10 : -12;
        } else {
          target += b.powered ? 5 : -5;
        }
        if (def.kind === 'res') {
          target -= pol * 38;
          target -= (tax.residential - 9) * 2.5;
          if (s.unemployment > 0.15) target -= 10;
          if (this.nearAvenue(b)) target += 6;
        } else {
          target -= pol * 10;
          target -= ((def.kind === 'com' ? tax.commercial : tax.industry) - 9) * 2;
        }
        target = BM.clamp(target, 0, 100);
        b.happy += (target - b.happy) * 0.12;

        const dem = s.demand[def.kind];
        // Utveckling (nivåhöjning)
        if (b.level === 0) {
          if (b.powered && dem > 0 && rnd() < 0.05 + dem * 0.12) this.levelUp(b);
        } else if (b.level === 1) {
          const popReq = def.kind === 'res' ? 0 : def.kind === 'com' ? 120 : 80;
          if (b.powered && b.watered && b.happy >= 55 && dem > 0.05 && b.levelAge > 25 && s.population >= popReq && rnd() < 0.015 + dem * 0.04) this.levelUp(b);
        } else if (b.level === 2) {
          const popReq = def.kind === 'res' ? 250 : def.kind === 'com' ? 600 : 450;
          if (b.powered && b.watered && b.happy >= 68 && dem > 0.15 && b.levelAge > 45 && s.population >= popReq && rnd() < 0.008 + dem * 0.025) this.levelUp(b);
        }

        // Beläggning
        if (b.level > 0) {
          const cap = def.levels[b.level].cap;
          if (def.kind === 'res') {
            let desired = cap;
            if (!b.powered) desired *= 0.25;
            if (!b.watered && b.level >= 2) desired *= 0.7;
            if (b.happy < 35) desired *= 0.6;
            if (dem < -0.4) desired *= 0.85;
            desired = Math.round(desired);
            if (b.occ < desired) {
              const before = b.occ;
              b.occ = Math.min(desired, b.occ + 1 + rnd.int(Math.ceil(cap * 0.15)));
              if (before === 0 && b.occ > 0 && !this.flags.firstResident) {
                this.flags.firstResident = true;
                this.notify('milestone', 'De första invånarna har flyttat in i ' + this.cityName + '!', b.x, b.y);
              }
            } else if (b.occ > desired) {
              b.occ = Math.max(desired, b.occ - 1 - rnd.int(Math.ceil(cap * 0.08)));
            }
          } else {
            const ratio = b.powered ? s.workerRatio : s.workerRatio * 0.3;
            const desired = Math.round(cap * ratio);
            if (b.occ < desired) b.occ = Math.min(desired, b.occ + 1 + rnd.int(Math.ceil(cap * 0.2)));
            else if (b.occ > desired) b.occ = Math.max(desired, b.occ - 1 - rnd.int(Math.ceil(cap * 0.1)));
          }
        }
      }
      this.updateDemand();
      // Befolkningsmilstolpar (notiser)
      const marks = [100, 250, 500, 1000, 2000, 3500, 5000, 7500, 10000, 15000, 20000];
      for (const m of marks) {
        if (s.population >= m && this.flags.popMilestones.indexOf(m) < 0) {
          this.flags.popMilestones.push(m);
          this.notify('milestone', this.cityName + ' har nu ' + BM.formatNumber(m) + ' invånare!');
        }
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
      b.constr = b.level === 1 ? 3 : 5;
      this.netDirty = true;
      this.emit('levelup', b);
    }

    /* ======================= Ekonomi ======================= */
    monthlyBreakdown() {
      const w = this.world;
      const tax = this.taxes.global;
      let incRes = 0;
      let incCom = 0;
      let incInd = 0;
      let upBuild = 0;
      let upRoads = 0;
      let upBridges = 0;
      let upLines = 0;
      let upPipes = 0;
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (def.growable) {
          if (b.constr > 0 || b.level === 0) continue;
          if (def.kind === 'res') incRes += b.occ * tax.residential * 0.6;
          else if (def.kind === 'com') incCom += b.occ * tax.commercial * 0.75;
          else incInd += b.occ * tax.industry * 0.85;
        } else {
          upBuild += def.upkeep || 0;
        }
      }
      const I = BM.INFRA;
      let roads = 0;
      for (let i = 0; i < w.n; i++) {
        const r = w.road[i];
        if (r) {
          roads++;
          if (w.terrain[i] === C.TERRAIN.WATER) upBridges += I.bridge.upkeep;
          else upRoads += I[BM.ROAD_INFO[r].key].upkeep;
        }
        if (w.powerLine[i]) upLines += I.powerline.upkeep;
        if (w.pipe[i]) upPipes += I.pipe.upkeep;
      }
      this.stats.roads = roads;
      const income = incRes + incCom + incInd;
      const expense = upBuild + upRoads + upBridges + upLines + upPipes;
      return {
        income: Math.round(income),
        expense: Math.round(expense),
        breakdown: {
          incRes: Math.round(incRes),
          incCom: Math.round(incCom),
          incInd: Math.round(incInd),
          upBuild: Math.round(upBuild),
          upRoads: Math.round(upRoads),
          upBridges: Math.round(upBridges),
          upLines: Math.round(upLines),
          upPipes: Math.round(upPipes)
        }
      };
    }

    monthly() {
      const m = this.monthlyBreakdown();
      const before = this.cash;
      this.cash += m.income - m.expense;
      this.stats.lastMonth = m;
      this.history.push({
        month: this.date.month,
        year: this.date.year,
        income: m.income,
        expense: m.expense,
        population: Math.round(this.stats.population),
        happiness: Math.round(this.stats.happiness),
        cash: Math.round(this.cash)
      });
      while (this.history.length > 12) this.history.shift();
      const net = m.income - m.expense;
      if (net < -50 && this.stats.population > 0) {
        this.notify('economy', 'Underskott i ' + C.MONTHS_LONG[this.date.month] + ': ' + BM.formatMoney(net) + '. Se över driftskostnaderna.');
      }
      if (this.cash < 0 && before >= 0) {
        this.notify('economy', 'Kassan är tom! Du kan inte bygga förrän ekonomin återhämtar sig.');
      } else if (this.cash < 5000 && before >= 5000) {
        this.notify('economy', 'Varning: kassan understiger 5 000 kr.');
      }
      this.emit('payday', m);
    }

    canAfford(cost) {
      return cost <= 0 || this.cash >= cost;
    }
    spend(cost) {
      this.cash -= cost;
    }

    /* ======================= Varningar ======================= */
    checkWarnings() {
      const p = this.stats.power;
      const wt = this.stats.water;
      const w = this.world;
      const findBld = (pred) => {
        for (const b of w.buildings.values()) if (pred(b)) return b;
        return null;
      };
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
        this.notify('water', 'Vattenbrist! Trycket i rörnätet är bara ' + Math.round(wt.pressure * 100) + ' %. Bygg fler vattenpumpar eller vattentorn.', b ? b.x : null, b ? b.y : null);
        this.cooldowns.waterShort = 120;
      } else if (!shortWater && wt.unwatered >= 4 && this.cooldowns.water === 0) {
        const b = findBld((b) => !b.watered && b.constr === 0 && BM.BUILDINGS[b.type].growable && b.level > 0);
        if (b) {
          this.notify('water', wt.unwatered + ' byggnader saknar vatten. Dra vattenrör till dem i den underjordiska vyn (V).', b.x, b.y);
          this.cooldowns.water = 90;
        }
      }
    }

    /* ======================= Serialisering ======================= */
    serialize(extra) {
      const w = this.world;
      const E = BM.SaveManager;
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
          mayorHouse: Object.assign({}, this.mayorHouse),
          taxes: JSON.parse(JSON.stringify(this.taxes)),
          history: this.history.slice(),
          notifications: this.notifications.serialize(),
          flags: JSON.parse(JSON.stringify(this.flags)),
          stats: { population: Math.round(this.stats.population), happiness: Math.round(this.stats.happiness) },
          tick: this.tick,
          grid: {
            terrain: E.encodeU8(w.terrain),
            trees: E.encodeU8(w.trees),
            road: E.encodeU8(w.road),
            powerLine: E.encodeU8(w.powerLine),
            pipe: E.encodeU8(w.pipe),
            zone: E.encodeU8(w.zone)
          },
          nextBuildingId: w.nextId,
          buildings: Array.from(w.buildings.values()).map((b) => ({
            id: b.id,
            type: b.type,
            x: b.x,
            y: b.y,
            level: b.level,
            occ: Math.round(b.occ),
            capacity: BM.BUILDINGS[b.type].growable ? BM.BUILDINGS[b.type].levels[b.level].cap : 0,
            happy: Math.round(b.happy),
            constr: b.constr,
            variant: b.variant,
            age: b.age,
            levelAge: b.levelAge
          })),
          events: this.events.slice()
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
      for (let i = 0; i < world.sectors.length; i++) world.sectors[i] = data.sectors[i] ? 1 : 0;
      for (const bd of data.buildings) {
        if (!BM.BUILDINGS[bd.type]) continue;
        const def = BM.BUILDINGS[bd.type];
        const level = def.growable ? BM.clamp(bd.level | 0, 0, def.levels.length - 1) : 1;
        world.addBuilding(bd.type, bd.x, bd.y, {
          id: bd.id,
          level: level,
          occ: bd.occ || 0,
          happy: bd.happy != null ? bd.happy : 60,
          constr: bd.constr || 0,
          variant: bd.variant || 0,
          age: bd.age || 0,
          levelAge: bd.levelAge || 0
        });
      }
      if (data.nextBuildingId) world.nextId = Math.max(world.nextId, data.nextBuildingId);
      const sim = new Simulation(world, {
        name: data.city.name,
        mapType: data.city.mapType,
        cash: data.cash,
        date: Object.assign({ day: 1, month: 2, year: 1 }, data.date),
        taxes: data.taxes,
        milestones: data.milestones,
        mayorHouse: data.mayorHouse,
        weather: data.weather,
        events: data.events,
        history: data.history,
        notifications: data.notifications,
        flags: data.flags,
        tick: data.tick
      });
      sim.computePower();
      sim.computeWater();
      sim.computePollution();
      sim.updateDemand();
      return sim;
    }
  }

  BM.Simulation = Simulation;
})();
