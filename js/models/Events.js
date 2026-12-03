/* Borgmästaren – realtidshändelser med utryckning: bränder, brott, sopor, sjukdom, vattenläckor och el-fel (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * vehicle: fordonstyp som rycker ut. service: tjänstnyckel för byggnaden som skickar fordonet.
   * work: sekunder på plats. timeout: spelsekunder innan händelsen avgörs utan hjälp.
   */
  BM.EVENT_TYPES = {
    fire: { name: 'Brand', notif: 'fire', vehicle: 'fire', service: 'fire', work: 4, timeout: 150 },
    crime: { name: 'Brott', notif: 'crime', vehicle: 'police', service: 'police', work: 2.5, timeout: 100 },
    garbage: { name: 'Överfulla soptunnor', notif: 'garbage', vehicle: 'garbage', service: 'garbage', work: 1.6, timeout: 140 },
    medical: { name: 'Sjukdomsfall', notif: 'health', vehicle: 'ambulance', service: 'health', work: 2, timeout: 90 },
    leak: { name: 'Vattenläcka', notif: 'leak', vehicle: 'service', service: 'depot', work: 3.5, timeout: 320 },
    powerfault: { name: 'El-fel', notif: 'power', vehicle: 'service', service: 'depot', work: 3.5, timeout: 320 }
  };

  const MAX_EVENTS = 7;

  function bname(b) {
    return BM.buildingName(b).toLowerCase();
  }

  BM.Events = {
    MAX: MAX_EVENTS,

    /** Rensar och återställer händelser från en sparfil. */
    normalize(list, world) {
      const out = [];
      if (!Array.isArray(list)) return out;
      let id = 1;
      for (const e of list) {
        if (!e || !BM.EVENT_TYPES[e.type] || !world.inB(e.x, e.y)) continue;
        // Äldre sparfiler kan ha läckor och el-fel ute i terrängen dit ingen servicebil når
        if ((e.type === 'leak' || e.type === 'powerfault') && !this._reachable(world, e)) continue;
        const ev = { id: e.id || id, type: e.type, x: e.x | 0, y: e.y | 0, bid: e.bid || 0, k: e.k != null ? e.k : world.idx(e.x, e.y), age: +e.age || 0, state: 'waiting', retry: 0, prod: e.prod || 0 };
        id = Math.max(id, ev.id + 1);
        if (ev.type === 'leak') world.leak[ev.k] = 1;
        if (ev.type === 'powerfault') {
          if (ev.prod) {
            const b = world.buildings.get(ev.prod);
            if (b) b.fault = true;
          } else world.fault[ev.k] = 1;
        }
        out.push(ev);
      }
      return out;
    },

    serialize(list) {
      return list.map((e) => ({ id: e.id, type: e.type, x: e.x, y: e.y, bid: e.bid, k: e.k, age: Math.round(e.age * 10) / 10, prod: e.prod || 0 }));
    },

    _nextId(sim) {
      let m = 0;
      for (const e of sim.events) m = Math.max(m, e.id);
      sim.flags.eventSeq = Math.max(sim.flags.eventSeq || 0, m) + 1;
      return sim.flags.eventSeq;
    },

    activeAt(sim, bid) {
      return sim.events.find((e) => e.bid === bid) || null;
    },

    /** Ligger läckan eller el-felet (ruta eller kraftverk) på eller intill en väg? */
    _reachable(world, e) {
      if (e.prod) {
        const b = world.buildings.get(e.prod);
        return !!b && world.roadAdjacent(b.x, b.y, b.w, b.h);
      }
      return world.onOrByRoad(e.k != null ? e.k : world.idx(e.x, e.y));
    },

    /* ======================= Generering (en gång per dag) ======================= */
    daily(sim) {
      const w = sim.world;
      const s = sim.stats;
      const rnd = sim.rnd;
      const pop = s.population;
      const cov = s.coverage || {};
      const season = sim.season.id;
      if (sim.events.length >= MAX_EVENTS) return;
      const cd = sim.cooldowns;
      // Bränder, brott, soptunnor och sjukdom inträffar först när staden kan bygga
      // brandstation, polis, sopstation och vårdcentral (milstolpen Byalag)
      const can = (type) => BM.Milestones.isUnlocked(sim, type);

      const dev = [];
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (b.constr > 0 || this.activeAt(sim, b.id)) continue;
        if (def.noFire) continue;
        if (def.growable ? b.level > 0 : def.service || def.kind === 'power' || def.kind === 'transit') dev.push(b);
      }
      const pick = (list, weight) => {
        let tot = 0;
        for (const b of list) tot += weight(b);
        if (tot <= 0) return null;
        let r = rnd() * tot;
        for (const b of list) {
          r -= weight(b);
          if (r <= 0) return b;
        }
        return list[list.length - 1];
      };

      // Brand – vanligare under torra sommardagar, mindre vanligt i regn och snö
      if (dev.length >= 6 && pop >= 60 && can('fire_s')) {
        // Beslut om räddningstjänsten eller valborgsbrasor ändrar brandrisken
        const fx = Math.max(0, 1 + BM.Decisions.policy(sim).fire);
        const p = Math.min(0.12, (dev.length * 0.00011 * BM.Weather.fireFactor(sim.weather, season) * (1 - 0.55 * (cov.fire || 0)) + 0.002) * fx);
        if (rnd() < p) {
          const b = pick(dev, (b) => (BM.BUILDINGS[b.type].growable ? 1 + b.level * 0.4 : 0.5) * (1.2 - ((b.cov && b.cov.fire) || 0)));
          if (b) this.create(sim, 'fire', b.x, b.y, b);
        }
      }
      const homes = dev.filter((b) => BM.BUILDINGS[b.type].kind === 'res');
      // Brott
      if (homes.length && pop >= 150 && can('police_s')) {
        const p = Math.min(0.12, (pop / 1000) * 0.028 * (0.45 + (s.crime || 0) * 6));
        if (rnd() < p) {
          const b = pick(homes.concat(dev.filter((b) => BM.BUILDINGS[b.type].kind === 'com')), (b) => 0.02 + (b.crime || 0.04));
          if (b) this.create(sim, 'crime', b.x, b.y, b);
        }
      }
      // Överfulla soptunnor
      if (homes.length && pop >= 200 && can('garbage')) {
        const p = Math.min(0.1, (pop / 1000) * 0.02 * (1.3 - (cov.garbage || 0)));
        if (rnd() < p) {
          const b = pick(homes, (b) => 0.2 + (1 - ((b.cov && b.cov.garbage) || 0)) + b.level * 0.2);
          if (b) this.create(sim, 'garbage', b.x, b.y, b);
        }
      }
      // Sjukdomsfall – ambulans från närmaste vårdcentral/sjukhus
      if (homes.length && pop >= 250 && can('clinic')) {
        const p = Math.min(0.08, (pop / 1000) * 0.016);
        if (rnd() < p) {
          const b = pick(homes, (b) => b.occ);
          if (b) this.create(sim, 'medical', b.x, b.y, b);
        }
      }
      // Läckor och el-fel väntar också tills staden har nått sin första milstolpe
      if (!BM.Milestones.reachedCount(sim)) return;
      // Vattenläcka – sällsynt, något vanligare när det är tjäle på vintern
      if (!cd.leak && !sim.events.some((e) => e.type === 'leak')) {
        let wet = 0;
        for (let i = 0; i < w.n; i++) if (w.pipeWet[i]) wet++;
        if (wet >= 25) {
          const p = Math.min(0.012, wet * 0.000014 * (season === 'winter' ? 1.5 : 1));
          if (rnd() < p) {
            const k = this._serviceTile(sim, (i) => w.pipeWet[i]);
            if (k >= 0) {
              cd.leak = 20;
              this.create(sim, 'leak', k % w.size, (k / w.size) | 0, null, k);
            }
          }
        }
      }
      // El-fel – sällsynt, något vanligare vid storm och snöfall
      if (!cd.fault && !sim.events.some((e) => e.type === 'powerfault')) {
        let live = 0;
        for (let i = 0; i < w.n; i++) if (w.lineLive[i]) live++;
        // Kraftverk utan väg intill kan inte nås av servicebilen och får därför inga el-fel
        const prods = dev.filter((b) => BM.BUILDINGS[b.type].kind === 'power' && b.powered && w.roadAdjacent(b.x, b.y, b.w, b.h));
        if (live + prods.length * 6 >= 20) {
          const t = BM.Weather.type(sim.weather);
          // Varning för solstormar (observatoriets projekt) gör el-felen ovanligare
          const p = Math.min(0.01, (live * 0.000028 + prods.length * 0.0011) * (t.wind >= 0.9 || t.precip === 'snow' ? 2 : 1)) * Math.max(0, 1 + BM.Research.fx(sim, 'faults'));
          if (rnd() < p) {
            cd.fault = 25;
            const k = live > 0 && (rnd() < 0.7 || !prods.length) ? this._serviceTile(sim, (i) => w.lineLive[i]) : -1;
            if (k >= 0) this.create(sim, 'powerfault', k % w.size, (k / w.size) | 0, null, k);
            else if (prods.length) {
              const b = prods[Math.floor(rnd() * prods.length)];
              this.create(sim, 'powerfault', b.x, b.y, b, null, b.id);
            }
          }
        }
      }
    },

    /**
     * Slumpar en ledningsruta som servicebilen kan köra fram till: på en väg eller direkt intill en.
     * Finns det en driftdepå väljs i första hand rutor vid vägar som hänger ihop med den.
     */
    _serviceTile(sim, pred) {
      const w = sim.world;
      const byRoad = [];
      for (let i = 0; i < w.n; i++) if (pred(i) && w.onOrByRoad(i)) byRoad.push(i);
      if (!byRoad.length) return -1;
      const comp = BM.Transit.roadComponents(w);
      const nets = new Set();
      for (const b of w.buildings.values()) if (b.type === 'depot' && b.constr === 0) for (const k of sim.fleet.entrances(b)) nets.add(comp[k]);
      const linked = nets.size ? byRoad.filter((i) => this._roadsBy(w, i).some((k) => nets.has(comp[k]))) : [];
      const list = linked.length ? linked : byRoad;
      return list[Math.floor(sim.rnd() * list.length)];
    },

    /** Vägrutan på platsen samt vägrutorna direkt intill. */
    _roadsBy(w, k) {
      const x = k % w.size;
      const y = (k / w.size) | 0;
      const out = w.road[k] ? [k] : [];
      for (let d = 0; d < 4; d++) out.push(...w.roadsOnSide(x, y, 1, 1, d));
      return out;
    },

    /** Skapar en händelse, försöker skicka fordon och loggar en notis. */
    create(sim, type, x, y, b, k, prodId) {
      const w = sim.world;
      const T = BM.EVENT_TYPES[type];
      const ev = { id: this._nextId(sim), type: type, x: x, y: y, bid: b && !prodId ? b.id : 0, k: k != null ? k : w.idx(x, y), age: 0, state: 'waiting', retry: 0, prod: prodId || 0 };
      if (type === 'leak') {
        w.leak[ev.k] = 1;
        sim.netDirty = true;
      }
      if (type === 'powerfault') {
        if (prodId) {
          const pb = w.buildings.get(prodId);
          if (pb) pb.fault = true;
        } else w.fault[ev.k] = 1;
        sim.netDirty = true;
      }
      sim.events.push(ev);
      const v = this.dispatch(sim, ev);
      sim.notify(T.notif, this.describe(sim, ev, b, v), x, y);
      sim.emit('event', { ev: ev, vehicle: v });
      // Första gången den här sortens händelse inträffar förklaras den för spelaren
      const ob = BM.ONBOARDING_EVENT[type];
      if (ob) sim.triggerOnboarding(ob, { x: x, y: y });
      return ev;
    },

    describe(sim, ev, b, v) {
      const from = v ? sim.world.buildings.get(v.home) : null;
      const fromTxt = from ? ' från ' + BM.BUILDINGS[from.type].name.toLowerCase() : '';
      const kind = v ? BM.VEHICLE_KINDS[v.kind].name : '';
      switch (ev.type) {
        case 'fire':
          return 'Brand i ' + bname(b) + '! ' + (v ? kind + ' på väg' + fromTxt + '.' : 'Ingen brandstation når platsen – bygg en brandstation i närheten innan byggnaden brinner ned till en ruin.');
        case 'crime':
          return 'Inbrott anmält vid ' + bname(b) + '. ' + (v ? kind + ' på väg' + fromTxt + '.' : 'Ingen polis i närheten – brottslingen kan komma undan.');
        case 'garbage':
          return 'Soptunnorna är överfulla vid ' + bname(b) + '. ' + (v ? kind + ' på väg' + fromTxt + '.' : 'Ingen sopstation når området – det börjar lukta illa.');
        case 'medical':
          return 'Sjukdomsfall i ' + bname(b) + '. ' + (v ? kind + ' på väg' + fromTxt + '.' : 'Ingen vårdcentral eller sjukhus når platsen.');
        case 'leak':
          return 'Vattenläcka i rörnätet! Vattentrycket sjunker. ' + (v ? kind + ' från kommunala driftdepån är på väg.' : 'Ingen kommunal driftdepå når läckan – en dyr entreprenör får laga den om ett tag.');
        case 'powerfault':
          return (ev.prod ? 'El-fel i ' + bname(b) + ' – kraftverket har löst ut' : 'El-fel på en kraftledning – strömavbrott i delar av staden') + '. ' + (v ? kind + ' från kommunala driftdepån är på väg.' : 'Ingen kommunal driftdepå når platsen – en entreprenör lagar felet om ett tag.');
        default:
          return BM.EVENT_TYPES[ev.type].name;
      }
    },

    /** Målrutor (vägrutor) för en händelse. */
    targets(sim, ev) {
      const w = sim.world;
      const fleet = sim.fleet;
      const id = ev.bid || ev.prod;
      if (id) {
        const b = w.buildings.get(id);
        if (!b) return [];
        const e = fleet.entrances(b);
        // Byggnader utan väg intill (t.ex. vindkraftverk) nås från närmaste väg
        return e.length ? e : fleet.roadsNear(w.idx(b.x, b.y), 10);
      }
      // Läckor och el-fel ligger på eller intill en väg (har vägen rivits söks den närmaste)
      const by = this._roadsBy(w, ev.k);
      return by.length ? by : fleet.roadsNear(ev.k, 3);
    },

    /** Närmaste lediga fordon från en byggnad vars radie täcker platsen. */
    dispatch(sim, ev) {
      const T = BM.EVENT_TYPES[ev.type];
      const w = sim.world;
      const fleet = sim.fleet;
      const targets = this.targets(sim, ev);
      if (!targets.length) return null;
      const list = [];
      for (const p of w.buildings.values()) {
        const def = BM.BUILDINGS[p.type];
        if (!def.service || def.service.key !== T.service || p.constr > 0) continue;
        if (p.eff != null && p.eff <= 0) continue;
        const cap = fleet.capacity(p, T.vehicle);
        if (!cap || fleet.activeCount(p.id, T.vehicle) >= cap) continue;
        const r = (p.radiusEff || def.service.radius) * (T.service === 'depot' ? 1.6 : 1);
        const d = Math.hypot(ev.x + 0.5 - (p.x + p.w / 2), ev.y + 0.5 - (p.y + p.h / 2));
        if (d <= r) list.push([d, p]);
      }
      list.sort((a, b) => a[0] - b[0]);
      for (const [, p] of list) {
        const path = fleet.pathTo(fleet.entrances(p), targets, 160);
        if (!path) continue;
        const v = fleet.spawn(T.vehicle, p, path, { type: 'event', eid: ev.id });
        if (v) {
          ev.state = 'enroute';
          ev.vid = v.id;
          return v;
        }
      }
      return null;
    },

    onArrive(sim, ev) {
      ev.state = 'onsite';
    },

    /** Fordonet har åtgärdat händelsen på plats. */
    resolve(sim, ev, v) {
      const w = sim.world;
      const b = ev.bid ? w.buildings.get(ev.bid) : null;
      const kind = v ? BM.VEHICLE_KINDS[v.kind].name : '';
      let text = null;
      switch (ev.type) {
        case 'fire':
          text = 'Branden i ' + (b ? bname(b) : 'byggnaden') + ' är släckt. Bra jobbat, räddningstjänsten!';
          break;
        case 'crime':
          if (b) b.crime = Math.max(0, (b.crime || 0) * 0.5);
          break;
        case 'garbage':
          if (b) b.happy = Math.min(100, b.happy + 3);
          break;
        case 'medical':
          if (b) b.happy = Math.min(100, b.happy + 2);
          break;
        case 'leak':
          text = 'Vattenläckan är lagad av ' + kind.toLowerCase() + 'en från driftdepån. Trycket i rörnätet är normalt igen.';
          break;
        case 'powerfault':
          text = 'El-felet är åtgärdat av ' + kind.toLowerCase() + 'en. Strömmen är tillbaka.';
          break;
      }
      this.remove(sim, ev);
      if (text) sim.notify('resolved', text, ev.x, ev.y);
      sim.emit('eventResolved', { ev: ev, vehicle: v });
    },

    remove(sim, ev) {
      const w = sim.world;
      const i = sim.events.indexOf(ev);
      if (i >= 0) sim.events.splice(i, 1);
      if (ev.type === 'leak') {
        w.leak[ev.k] = 0;
        sim.netDirty = true;
      }
      if (ev.type === 'powerfault') {
        if (ev.prod) {
          const b = w.buildings.get(ev.prod);
          if (b) b.fault = false;
        } else w.fault[ev.k] = 0;
        sim.netDirty = true;
      }
    },

    /** Varje logiskt steg: ålder, nya utskick och följder när ingen hjälp kommer. */
    step(sim, dt) {
      if (!sim.events.length) return;
      const w = sim.world;
      for (const ev of sim.events.slice()) {
        const T = BM.EVENT_TYPES[ev.type];
        ev.age += dt;
        // Händelsen försvinner om byggnaden, röret eller ledningen har rivits
        if ((ev.bid && !w.buildings.get(ev.bid)) || (ev.prod && !w.buildings.get(ev.prod)) || (ev.type === 'leak' && !w.pipe[ev.k]) || (ev.type === 'powerfault' && !ev.prod && !w.powerLine[ev.k])) {
          this.remove(sim, ev);
          continue;
        }
        if (ev.state === 'enroute' && !sim.fleet.forEvent(ev.id)) ev.state = 'waiting';
        if (ev.state === 'waiting') {
          ev.retry -= dt;
          if (ev.retry <= 0) {
            ev.retry = 3;
            const v = this.dispatch(sim, ev);
            if (v) sim.emit('event', { ev: ev, vehicle: v, late: true });
          }
        }
        if (ev.state !== 'onsite' && ev.age >= T.timeout) this.timeout(sim, ev);
        else if (ev.type === 'fire' && ev.state !== 'onsite' && !ev.spread && ev.age > T.timeout * 0.6) this._spread(sim, ev);
      }
    },

    _spread(sim, ev) {
      ev.spread = true;
      if (sim.rnd() > 0.3 || sim.events.length >= MAX_EVENTS) return;
      const w = sim.world;
      const b = w.buildings.get(ev.bid);
      if (!b) return;
      for (let y = b.y - 1; y <= b.y + b.h; y++)
        for (let x = b.x - 1; x <= b.x + b.w; x++) {
          const nb = w.buildingAt(x, y);
          if (!nb || nb.id === b.id || nb.constr > 0 || this.activeAt(sim, nb.id)) continue;
          const def = BM.BUILDINGS[nb.type];
          if (!def.growable || nb.level === 0) continue;
          this.create(sim, 'fire', nb.x, nb.y, nb);
          return;
        }
    },

    /** Byggnaden brinner ned helt och blir en förkolnad ruin med samma fotavtryck. */
    burnDown(sim, b) {
      const w = sim.world;
      const name = BM.buildingName(b);
      // Andra händelser i byggnaden upphör
      for (const e of sim.events.filter((x) => x.bid === b.id || x.prod === b.id)) this.remove(sim, e);
      BM.Growth.displace(sim, b);
      w.removeBuilding(b.id);
      const ruin = w.addBuilding('ruin', b.x, b.y, { w: b.w, h: b.h, constr: 0, was: name });
      sim.netDirty = true;
      sim.notify('fire', name + ' brann ned till grunden. Ruinen sänker trivseln i närheten tills du röjer den med bulldozern (X).', b.x, b.y);
      sim.emit('burned', { b: b, ruin: ruin });
      return ruin;
    },

    /** Ingen hjälp kom i tid. */
    timeout(sim, ev) {
      const w = sim.world;
      const b = ev.bid ? w.buildings.get(ev.bid) : null;
      this.remove(sim, ev);
      switch (ev.type) {
        case 'fire':
          if (b) this.burnDown(sim, b);
          break;
        case 'crime':
          for (const nb of w.buildings.values()) if (BM.BUILDINGS[nb.type].kind === 'res' && Math.abs(nb.x - ev.x) <= 3 && Math.abs(nb.y - ev.y) <= 3) nb.happy = Math.max(0, nb.happy - 8);
          break;
        case 'garbage':
          if (b) b.happy = Math.max(0, b.happy - 6);
          w.pollution[ev.k] = Math.min(1, (w.pollution[ev.k] || 0) + 0.3);
          break;
        case 'medical':
          if (b) b.happy = Math.max(0, b.happy - 10);
          break;
        case 'leak':
          sim.cash -= 1500;
          sim.notify('economy', 'En entreprenör har lagat vattenläckan för 1 500 kr. Med en kommunal driftdepå hade det gått snabbare och billigare.', ev.x, ev.y);
          break;
        case 'powerfault':
          sim.cash -= 2000;
          sim.notify('economy', 'En entreprenör har åtgärdat el-felet för 2 000 kr. Med en kommunal driftdepå hade det gått snabbare och billigare.', ev.x, ev.y);
          break;
      }
      sim.emit('eventResolved', { ev: ev, vehicle: null, timeout: true });
    }
  };
})();
