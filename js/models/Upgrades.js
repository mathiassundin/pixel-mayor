/* Borgmästaren – påbyggnader på servicebyggnader och skolor: antenn, större garage, fler våningar med mera (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Påbyggnader per byggnadstyp. Ordningen styr vilken bild som visas (se StationSprites), så nya läggs till sist.
   * cost = pris, upkeep = extra driftskostnad per månad.
   * radius, capacity, speed, water, power, pollution, treat, clean = faktor mot grundbyggnaden
   * (water = vattenproduktion, power = elproduktion, treat = renat avloppsvatten, clean = området där marken renas).
   * vehicles = extra fordon per rubrik. buses = extra bussar. needs = påbyggnaden som måste vara byggd först.
   * level = våningen som byggs på en skola. Våningarna byggs i ordning och sparas i byggnadens nivå (b.level).
   */
  const antenna = (name, cost, upkeep) => ({ id: 'antenna', name: name, icon: 'up_antenna', cost: cost, upkeep: upkeep, radius: 1.25, speed: 1.25 });
  const garage = (name, cost, upkeep, vehicles) => ({ id: 'garage', name: name, icon: 'up_garage', cost: cost, upkeep: upkeep, vehicles: vehicles });
  const extend = (name, cost, upkeep) => ({ id: 'extend', name: name, icon: 'up_floor', cost: cost, upkeep: upkeep, capacity: 1.5 });
  const reach = (name, cost, upkeep) => ({ id: 'reach', name: name, icon: 'up_reach', cost: cost, upkeep: upkeep, radius: 1.25 });
  const water = (id, name, icon, cost, upkeep, factor) => ({ id: id, name: name, icon: icon, cost: cost, upkeep: upkeep, water: factor });
  const power = (id, name, icon, cost, upkeep, factor, more) => Object.assign({ id: id, name: name, icon: icon, cost: cost, upkeep: upkeep, power: factor }, more);

  /** Våningar på en skola. Varje våning ger lika många platser som bottenvåningen för halva driftskostnaden. */
  const floors = (type, costs) => {
    const def = BM.BUILDINGS[type];
    return costs.map((cost, i) => ({
      id: 'floor' + (i + 2),
      name: ['Andra våningen', 'Tredje våningen'][i],
      icon: 'up_floor',
      cost: cost,
      upkeep: def.upkeep / 2,
      level: i + 2,
      seats: def.service.capacity[i + 1] - def.service.capacity[i],
      unit: def.service.unit
    }));
  };

  BM.UPGRADES = {
    fire_s: [antenna('Larmantenn', 1800, 40), garage('Större garage', 3000, 90, { Brandbilar: 1 }), extend('Extra våning', 2500, 70)],
    fire_l: [antenna('Hög larmmast', 4500, 110), garage('Större vagnhall', 9000, 280, { Brandbilar: 2 }), extend('Extra våning', 7500, 220)],
    police_s: [antenna('Radiomast', 1800, 40), garage('Garage', 3000, 90, { Polisbilar: 1 }), extend('Extra våning', 2500, 70)],
    police_l: [antenna('Hög radiomast', 4500, 110), garage('Stort garage', 9000, 280, { Polisbilar: 2 }), extend('Extra våning', 7500, 220)],
    clinic: [antenna('Larmantenn', 2000, 45), garage('Ambulansgarage', 3400, 100, { Ambulanser: 1 }), extend('Övervåning med mottagning', 3000, 110)],
    hospital: [antenna('Larmcentral med mast', 7000, 180), garage('Ambulanshall', 13000, 400, { Ambulanser: 2 }), extend('Ny vårdflygel', 16000, 520)],
    elderly: [extend('Ny flygel', 3500, 190), reach('Trädgård', 1200, 30)],
    depot: [antenna('Radiomast', 2400, 50), garage('Större fordonshall', 5000, 150, { Servicebilar: 1, Plogbilar: 1 }), extend('Salt- och materiallada', 3000, 70)],
    garbage: [garage('Garage för sopbilar', 4000, 120, { Sopbilar: 2 }), extend('Sorteringshall', 4500, 130)],
    church: [reach('Klockspel', 2200, 25)],
    cemetery: [extend('Minneslund', 1800, 25)],
    busdepot: [{ id: 'garage', name: 'Större busshall', icon: 'up_garage', cost: 7000, upkeep: 120, buses: 2 }],
    // Busshållplats: fler resenärer får plats och fler hushåll når hållplatsen
    busstop: [extend('Större väderskydd', 450, 12), reach('Realtidsskylt', 350, 8)],
    // Vatten: båda påbyggnaderna tillsammans dubblar pumpen (240 → 540 m³) och ger tornet 75 % mer (420 → 735 m³)
    pump: [water('motor', 'Starkare pumpmotor', 'bolt', 900, 40, 1.5), water('extra', 'Extra pumpaggregat', 'drop', 1400, 55, 1.5)],
    tower: [water('tank', 'Större tank', 'cat_water', 1800, 70, 1.4), water('booster', 'Tryckstegringsstation', 'up_reach', 1500, 60, 1.25)],
    // Stor vattenpump 1 400 → 2 548 m³ med båda
    pump_l: [water('pumps', 'Fler pumpaggregat', 'drop', 4500, 150, 1.4), water('intake', 'Nytt vattenintag', 'cat_water', 3500, 110, 1.3)],
    // Reningsverk: 900 → 1 350 m³ renat vatten, och marken renas inom 15 rutor i stället för 10
    sewage: [{ id: 'basins', name: 'Fler bassänger', icon: 'cat_water', cost: 5000, upkeep: 200, treat: 1.5 }, { id: 'bio', name: 'Biologiskt reningssteg', icon: 'leaf', cost: 4000, upkeep: 140, clean: 1.5 }],
    // El (inte vind och sol): kol 60 → 117 MW, vattenkraft 32 → 62 MW, kärnkraft 170 → 510 MW med alla påbyggnader
    coal: [power('boiler', 'Andra pannan', 'fire', 6000, 240, 1.5, { pollution: 1.3 }), power('turbine', 'Ny turbinhall', 'bolt', 5000, 160, 1.3)],
    hydro: [power('turbines', 'Fler turbiner', 'bolt', 6000, 160, 1.5), power('dam', 'Högre damm', 'cat_water', 5000, 120, 1.3)],
    nuclear: [power('reactor2', 'Andra reaktorn', 'bolt', 55000, 1400, 2), power('reactor3', 'Tredje reaktorn', 'bolt', 55000, 1400, 1.5, { needs: 'reactor2' })],
    preschool: floors('preschool', [1200, 1500]),
    primary: floors('primary', [3000, 3600]),
    secondary: floors('secondary', [4800, 5800]),
    upper: floors('upper', [7200, 8600]),
    university: floors('university', [24000, 28000]),
    library: floors('library', [1900])
  };

  const NO_MONEY = 'Inte tillräckligt med pengar i kassan.';
  const pct = (f) => '+' + Math.round((f - 1) * 100) + ' %';

  BM.Upgrades = {
    /** Alla påbyggnader för en byggnadstyp. */
    list(type) {
      return BM.UPGRADES[type] || [];
    },

    /** Färdiga påbyggnader på en byggnad. Skolvåningar sparas i b.level och övriga som en bit var i b.ups. */
    owned(b) {
      return this.list(b.type).filter((u, i) => (u.level ? b.level >= u.level : (b.ups || 0) & (1 << i)));
    },
    has(b, id) {
      return this.owned(b).some((u) => u.id === id);
    },

    /** Läser in påbyggnader från en sparfil. Äldre sparfiler saknar dem. */
    load(b, data) {
      const list = this.list(b.type);
      b.ups = (data.ups | 0) & list.reduce((mask, u, i) => (u.level ? mask : mask | (1 << i)), 0);
      const now = data.upg;
      b.upg = now && list.some((u) => u.id === now.id && !this._missing(b, u)) && !this.has(b, now.id) ? { id: now.id, days: BM.clamp(now.days | 0, 1, 30) } : null;
    },
    save(b) {
      const out = {};
      if (b.ups) out.ups = b.ups;
      if (b.upg) out.upg = { id: b.upg.id, days: b.upg.days };
      return out;
    },

    /** Våningen eller påbyggnaden som måste byggas före den här, eller null. */
    _missing(b, u) {
      if (u.needs) return this.has(b, u.needs) ? null : this.list(b.type).find((x) => x.id === u.needs) || null;
      return u.level > b.level + 1 ? this.list(b.type).find((x) => x.level === u.level - 1) : null;
    },
    /** Nästa våning som kan byggas på en skola, eller null när alla är byggda. */
    nextFloor(b) {
      return this.list(b.type).find((u) => u.level === b.level + 1) || null;
    },

    _factor(b, key) {
      return this.owned(b).reduce((f, u) => f * (u[key] || 1), 1);
    },
    /** Elproduktionens faktor från påbyggnader på ett kraftverk (1 utan påbyggnader). */
    powerFactor(b) {
      return this._factor(b, 'power');
    },
    /** Utsläppens faktor från påbyggnader (1 utan påbyggnader). */
    pollutionFactor(b) {
      return this._factor(b, 'pollution');
    },
    /** Hur mycket avloppsvatten ett reningsverk kan rena, med påbyggnader och före utbildningens inverkan (m³/mån). */
    treat(b) {
      return Math.round((BM.BUILDINGS[b.type].treat || 0) * this._factor(b, 'treat'));
    },
    /** Hur långt ut ett reningsverk renar marken, med påbyggnader (rutor). */
    cleanRadius(b) {
      return (BM.BUILDINGS[b.type].cleanRadius || 0) * this._factor(b, 'clean');
    },
    /** Hur mycket vatten en vattenpump eller ett vattentorn ger, med påbyggnader (m³/mån). */
    waterOut(b) {
      return Math.round((BM.BUILDINGS[b.type].waterOut || 0) * this._factor(b, 'water'));
    },
    /** Räckvidd före avgifternas inverkan. */
    radius(b) {
      return BM.BUILDINGS[b.type].service.radius * this._factor(b, 'radius');
    },
    capacity(b) {
      return Math.round(BM.serviceCapacity(BM.BUILDINGS[b.type], b.level) * this._factor(b, 'capacity'));
    },
    /** Hur mycket snabbare byggnadens fordon kör. */
    speed(b) {
      return this._factor(b, 'speed');
    },
    /** Byggnadens fordon: [{ label, count }]. */
    vehicles(b) {
      const svc = BM.BUILDINGS[b.type].service;
      const own = this.owned(b);
      return ((svc && svc.vehicles) || []).map((v) => ({ label: v.label, count: own.reduce((n, u) => n + ((u.vehicles && u.vehicles[v.label]) || 0), v.count) }));
    },
    buses(b) {
      return this.owned(b).reduce((n, u) => n + (u.buses || 0), BM.BUILDINGS[b.type].buses || 0);
    },
    /** Extra driftskostnad per månad för färdiga påbyggnader. */
    upkeep(b) {
      return this.owned(b).reduce((s, u) => s + u.upkeep, 0);
    },
    /** Vad färdiga och påbörjade påbyggnader har kostat (för återbetalning vid rivning). */
    spent(b) {
      return this.list(b.type).reduce((s, u) => s + (this.has(b, u.id) || (b.upg && b.upg.id === u.id) ? u.cost : 0), 0);
    },

    /** Kort beskrivning av vad en påbyggnad ger. */
    effects(u) {
      const out = [];
      if (u.speed) out.push('fordonen kör ' + Math.round((u.speed - 1) * 100) + ' % snabbare');
      if (u.radius) out.push('räckvidd ' + pct(u.radius));
      if (u.capacity) out.push('kapacitet ' + pct(u.capacity));
      if (u.water) out.push('vattenproduktion ' + pct(u.water));
      if (u.treat) out.push('renar ' + pct(u.treat).replace('+', '') + ' mer avloppsvatten');
      if (u.clean) out.push('renar marken i ett ' + pct(u.clean).replace('+', '') + ' större område');
      if (u.power) out.push('elproduktion ' + pct(u.power));
      if (u.pollution) out.push('utsläpp ' + pct(u.pollution));
      for (const label in u.vehicles || {}) {
        const n = u.vehicles[label];
        out.push('+' + n + ' ' + (n === 1 ? BM.VEHICLE_KINDS[BM.VEHICLE_LABELS[label]].name : label).toLowerCase());
      }
      if (u.buses) out.push('plats för ' + u.buses + ' bussar till');
      if (u.seats) out.push('plats för ' + BM.formatNumber(u.seats) + ' ' + u.unit + ' till');
      const text = out.join(', ');
      return text.charAt(0).toUpperCase() + text.slice(1);
    },

    /** Byggnaden så som den blir med en påbyggnad till, som en kopia som inte påverkar staden. */
    _with(b, u) {
      const copy = Object.assign({}, b);
      if (u.level) copy.level = u.level;
      else copy.ups = (b.ups || 0) | (1 << this.list(b.type).indexOf(u));
      return copy;
    },

    /**
     * Stadens täckning för en tjänst om byggnaden b ersätts av as. Räknas ut på samma sätt som i spelet
     * (BM.Services), men utan att något i staden ändras.
     */
    _coverage(sim, b, as) {
      const w = sim.world;
      const key = BM.BUILDINGS[b.type].service.key;
      const out = { cov: new Map(), roads: null, people: 0, served: 0, unmet: 0 };
      const consumers = [];
      const providers = [];
      for (const q of w.buildings.values()) {
        const def = BM.BUILDINGS[q.type];
        if (def.growable && q.level > 0 && q.constr === 0) consumers.push(q);
        else if (def.service && def.service.key === key && (q === b || q.constr === 0)) providers.push(q);
      }
      if (key === 'depot') out.roads = new Uint8Array(w.n);
      let mine = null;
      for (const q of providers) {
        const p = Object.assign({}, q === b ? as : q, { constr: 0 });
        BM.Services.setup(sim, p);
        let near = null;
        if (out.roads) BM.Services.maintain(w, p, out.roads);
        else near = BM.Services.serve(p, consumers, (c) => out.cov.get(c) || 0, (c, v) => out.cov.set(c, v));
        out.served += p.served;
        if (q === b) {
          out.radius = p.radiusEff;
          out.full = p.served >= p.capacity - 0.5; // alla platser är upptagna
          mine = near;
        }
      }
      // Hus i närheten av byggnaden som saknar plats när alla byggnader av samma slag är inräknade
      for (const [, c] of mine || []) out.unmet += BM.Services.units(c, key) * (1 - (out.cov.get(c) || 0));
      for (const [c, v] of out.cov) if (BM.BUILDINGS[c.type].kind === 'res') out.people += c.occ * v;
      return out;
    },

    /**
     * Vad en påbyggnad skulle ge just nu, innan den byggs.
     * Returnerar { radius: [före, efter] eller null, homes: hus som får bättre täckning, tiles: nya underhållna vägrutor,
     * rows: [{ label, text, gain }] } där gain är sant när värdet blir bättre.
     */
    preview(sim, b, id) {
      const u = this.list(b.type).find((x) => x.id === id);
      if (!u || this.has(b, id)) return null;
      const svc = BM.BUILDINGS[b.type].service;
      // En våning jämförs med våningen under, även om den inte är byggd ännu
      const missing = this._missing(b, u);
      const now = missing ? (u.needs ? this._with(b, missing) : Object.assign({}, b, { level: u.level - 1 })) : b;
      const as = this._with(now, u);
      const num = BM.formatNumber;
      const rows = [];
      const row = (label, text, gain) => rows.push({ label: label, text: text, gain: gain !== false });
      const out = { id: id, name: u.name, radius: null, homes: [], tiles: [], rows: rows };
      const plus = (n, unit, from, to) => '+' + num(n) + (unit ? ' ' + unit : '') + ' (' + num(from) + ' → ' + num(to) + ')';
      if (missing) row('Kräver först', missing.name, false);
      if (u.power) {
        const def = BM.BUILDINGS[b.type];
        const from = def.produce * this.powerFactor(now);
        const to = def.produce * this.powerFactor(as);
        row('Elproduktion', '+' + BM.formatDec(to - from) + ' MW (' + BM.formatDec(from) + ' → ' + BM.formatDec(to) + ')');
        if (def.eduReq) row('Utbildning', 'Full effekt kräver ' + Math.round(def.eduReq * 100) + ' % utbildningsnivå, precis som verket i övrigt', sim.stats.education >= def.eduReq);
        if (u.pollution) row('Utsläpp', '+' + Math.round((u.pollution - 1) * 100) + ' % runt kraftverket', false);
        const p = sim.stats.power;
        row('Elnätet nu', BM.formatDec(p.demand) + ' av ' + BM.formatDec(p.supply) + ' MW används', p.demand >= p.supply * 0.8);
        return out;
      }
      if (u.treat || u.clean) {
        if (u.treat) {
          const eff = BM.Services.knowledgeEff(sim, BM.BUILDINGS[b.type]);
          const from = Math.round(this.treat(now) * eff);
          const to = Math.round(this.treat(as) * eff);
          row('Renat vatten', plus(to - from, 'm³/mån', from, to));
          const wt = sim.stats.water;
          row('Renas nu', num(wt.treated || 0) + ' av ' + num(wt.served || 0) + ' m³ avloppsvatten', (wt.treated || 0) < (wt.served || 0));
        }
        if (u.clean) row('Renar mark', 'inom ' + BM.formatDec(this.cleanRadius(now)) + ' → ' + BM.formatDec(this.cleanRadius(as)) + ' rutor');
        return out;
      }
      if (u.water) {
        const from = this.waterOut(now);
        const to = this.waterOut(as);
        row('Vattenproduktion', plus(to - from, 'm³/mån', from, to));
        const wt = sim.stats.water;
        row('Vattennätet nu', num(wt.demand) + ' av ' + num(wt.supply) + ' m³ används', wt.demand >= wt.supply * 0.8);
        return out;
      }
      if (u.buses) {
        const from = this.buses(b);
        row('Bussar', plus(u.buses, '', from, from + u.buses));
        // Linjen använder högst en buss per två hållplatser
        const stops = b.line ? b.line.stops.length : 0;
        const use = Math.max(0, Math.min(from + u.buses, Math.ceil(stops / 2)) - Math.min(from, Math.ceil(stops / 2)));
        row('Linjen i dag', use ? num(use) + (use === 1 ? ' buss till' : ' bussar till') + ' i trafik direkt' : 'Kräver fler än ' + from * 2 + ' hållplatser (nu ' + stops + ')', use > 0);
        return out;
      }
      const before = this._coverage(sim, b, now);
      const after = this._coverage(sim, b, as);
      // Varför ingen fler får hjälp: platserna är slut, eller så är alla redan täckta
      const none = (all) => 'Inga fler just nu. ' + (after.full && (after.unmet >= 1 || after.roads) ? 'Kapaciteten är redan full' : all);
      const people = Math.round(after.people) - Math.round(before.people);
      const served = Math.round(after.served) - Math.round(before.served);
      if (u.radius) {
        out.radius = [before.radius, after.radius];
        row('Räckvidd', BM.formatDec(before.radius) + ' → ' + BM.formatDec(after.radius) + ' rutor');
      }
      if (u.speed) row('Fordon', Math.round((u.speed - 1) * 100) + ' % snabbare');
      for (const label in u.vehicles || {}) {
        const from = this.vehicles(b).find((v) => v.label === label).count;
        row(label, plus(u.vehicles[label], '', from, from + u.vehicles[label]));
      }
      if (u.seats || u.capacity) {
        const from = this.capacity(now);
        const to = this.capacity(as);
        const seats = BM.BUILDINGS[b.type].kind === 'edu' && svc.key !== 'library' ? { barn: 'barnplatser', elever: 'elevplatser', studenter: 'studieplatser' }[svc.unit] : 'platser';
        row('Kapacitet', plus(to - from, svc.key === 'depot' ? 'vägrutor' : seats, from, to));
      }
      if (u.radius || u.seats || u.capacity) {
        if (svc.key === 'depot') {
          row('Underhållna vägar', served > 0 ? plus(served, 'rutor', before.served, after.served) : none('Alla vägar inom räckvidd underhålls redan'), served > 0);
          for (let k = 0; k < after.roads.length; k++) if (after.roads[k] && !before.roads[k]) out.tiles.push(k);
        } else {
          for (const [c, v] of after.cov) if (v > (before.cov.get(c) || 0) + 0.02) out.homes.push(c);
          if (u.seats) {
            // Skolor räknar elever och bibliotek räknar besökare
            const who = svc.unit.charAt(0).toUpperCase() + svc.unit.slice(1);
            row(who + ' som får plats', served > 0 ? plus(served, '', before.served, after.served) : none('Alla i närheten har redan plats'), served > 0);
            if (before.unmet >= 0.5) row('Saknar plats', num(before.unmet) + ' → ' + num(after.unmet) + ' ' + svc.unit, after.unmet < before.unmet - 0.5);
          } else if (svc.key === 'elderly') row('Äldre som får plats', served > 0 ? plus(served, '', before.served, after.served) : none('Alla inom räckvidd har redan plats'), served > 0);
          else row('Täckta invånare', people > 0 ? plus(people, '', before.people, after.people) : none('Alla inom räckvidd är redan täckta'), people > 0);
        }
      } else if (u.vehicles) {
        // Fler fordon ändrar inte täckningen, men hjälper alla som bor inom räckvidd
        let near = 0;
        for (const q of sim.world.buildings.values()) {
          if (BM.BUILDINGS[q.type].kind === 'res' && Math.hypot(q.x + q.w / 2 - b.x - b.w / 2, q.y + q.h / 2 - b.y - b.h / 2) <= before.radius) near += q.occ;
        }
        row('Inom räckvidd', num(near) + ' invånare. Fler uppdrag kan köras samtidigt', near >= 1);
      }
      return out;
    },

    /** Påbyggnadens läge: 'done' (byggd), 'busy' (byggs), 'ready' (går att bygga), 'poor' (för lite pengar) eller 'wait' (något annat krävs först). */
    state(sim, b, id) {
      if (this.has(b, id)) return { id: 'done' };
      if (b.upg && b.upg.id === id) return { id: 'busy', days: b.upg.days };
      const reason = this.blocked(sim, b, id);
      if (!reason) return { id: 'ready' };
      const u = this.list(b.type).find((x) => x.id === id);
      if (reason !== NO_MONEY) return { id: 'wait', reason: reason };
      return { id: 'poor', reason: reason, missing: Math.ceil(u.cost - sim.cash) };
    },

    buildDays(b) {
      return BM.Growth.siteDays(BM.BUILDINGS[b.type]);
    },

    /** Varför en påbyggnad inte kan påbörjas just nu, eller null om det går bra. */
    blocked(sim, b, id) {
      const u = this.list(b.type).find((x) => x.id === id);
      if (!u || this.has(b, id)) return 'Påbyggnaden finns redan.';
      if (b.constr > 0) return 'Vänta tills byggnaden är färdig.';
      const first = this._missing(b, u);
      if (first) return 'Bygg ' + first.name.toLowerCase() + ' först.';
      if (b.upg) return 'En annan påbyggnad byggs just nu.';
      if (BM.Events.activeAt(sim, b.id)) return 'Vänta tills händelsen i byggnaden är över.';
      if (!sim.canAfford(u.cost)) return NO_MONEY;
      return null;
    },

    /** Påbörjar en påbyggnad. Byggnaden är öppen som vanligt under tiden. */
    start(sim, b, id) {
      if (this.blocked(sim, b, id)) return false;
      const u = this.list(b.type).find((x) => x.id === id);
      sim.spend(u.cost);
      b.upg = { id: id, days: this.buildDays(b) };
      return true;
    },

    /** En gång per dag: bygget går framåt och påbyggnaden börjar gälla när det är klart. */
    daily(sim) {
      let done = false;
      for (const b of sim.world.buildings.values()) {
        if (!b.upg || --b.upg.days > 0) continue;
        const i = this.list(b.type).findIndex((u) => u.id === b.upg.id);
        const u = this.list(b.type)[i];
        if (u.level) b.level = u.level;
        else b.ups = (b.ups || 0) | (1 << i);
        b.upg = null;
        done = true;
        sim.notify('upgrade', BM.BUILDINGS[b.type].name + ' har byggts ut: ' + u.name.toLowerCase() + '. ' + this.effects(u) + '.', b.x, b.y);
        sim.emit('upgraded', { b: b, upgrade: u });
      }
      if (done) {
        sim.markNetworksDirty();
        sim.refreshServices();
      }
    }
  };
})();
