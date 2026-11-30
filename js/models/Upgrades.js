/* Borgmästaren – påbyggnader på servicebyggnader och skolor: antenn, större garage, fler våningar med mera (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Påbyggnader per byggnadstyp. Ordningen styr vilken bild som visas (se StationSprites), så nya läggs till sist.
   * cost = pris, upkeep = extra driftskostnad per månad.
   * radius, capacity, speed = faktor mot grundbyggnaden. vehicles = extra fordon per rubrik. buses = extra bussar.
   * level = våningen som byggs på en skola. Våningarna byggs i ordning och sparas i byggnadens nivå (b.level).
   */
  const antenna = (name, cost, upkeep) => ({ id: 'antenna', name: name, icon: 'up_antenna', cost: cost, upkeep: upkeep, radius: 1.25, speed: 1.25 });
  const garage = (name, cost, upkeep, vehicles) => ({ id: 'garage', name: name, icon: 'up_garage', cost: cost, upkeep: upkeep, vehicles: vehicles });
  const extend = (name, cost, upkeep) => ({ id: 'extend', name: name, icon: 'up_floor', cost: cost, upkeep: upkeep, capacity: 1.5 });
  const reach = (name, cost, upkeep) => ({ id: 'reach', name: name, icon: 'up_reach', cost: cost, upkeep: upkeep, radius: 1.25 });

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
    preschool: floors('preschool', [1200, 1500]),
    primary: floors('primary', [3000, 3600]),
    secondary: floors('secondary', [4800, 5800]),
    upper: floors('upper', [7200, 8600]),
    university: floors('university', [24000, 28000]),
    library: floors('library', [1900])
  };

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

    /** Våningen som måste byggas före den här, eller null. */
    _missing(b, u) {
      return u.level > b.level + 1 ? this.list(b.type).find((x) => x.level === u.level - 1) : null;
    },
    /** Nästa våning som kan byggas på en skola, eller null när alla är byggda. */
    nextFloor(b) {
      return this.list(b.type).find((u) => u.level === b.level + 1) || null;
    },

    _factor(b, key) {
      return this.owned(b).reduce((f, u) => f * (u[key] || 1), 1);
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
      for (const label in u.vehicles || {}) {
        const n = u.vehicles[label];
        out.push('+' + n + ' ' + (n === 1 ? BM.VEHICLE_KINDS[BM.VEHICLE_LABELS[label]].name : label).toLowerCase());
      }
      if (u.buses) out.push('plats för ' + u.buses + ' bussar till');
      if (u.seats) out.push('plats för ' + BM.formatNumber(u.seats) + ' ' + u.unit + ' till');
      const text = out.join(', ');
      return text.charAt(0).toUpperCase() + text.slice(1);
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
      if (!sim.canAfford(u.cost)) return 'Inte tillräckligt med pengar i kassan.';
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
      if (done) sim.refreshServices();
    }
  };
})();
