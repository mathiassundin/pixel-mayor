/* Borgmästaren – servicebyggnader: täckning, kapacitet, närmast-först, utbildning och brottslighet (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const COVER_KEYS = ['fire', 'police', 'health', 'elderly', 'garbage', 'culture', 'cemetery', 'mayor', 'preschool', 'primary', 'secondary', 'upper', 'university', 'library', 'park', 'sport', 'transit', 'deco'];
  const EDU_KEYS = { preschool: 1, primary: 1, secondary: 1, upper: 1, university: 1, library: 1 };

  BM.Services = {
    COVER_KEYS: COVER_KEYS,

    /** Kunskapseffektivitet: avancerade byggnader arbetar sämre om staden saknar utbildning. */
    knowledgeEff(sim, def) {
      if (!def.eduReq) return 1;
      return BM.clamp((sim.stats.education || 0) / def.eduReq, 0.35, 1);
    },

    /** Hög serviceavgift minskar effektiv radie och åtgärdshastighet. */
    feeFactor(sim, feeKey) {
      if (!feeKey) return 1;
      const def = BM.FEE_KEYS.find((f) => f.key === feeKey);
      const v = sim.taxes.fees[feeKey];
      const p = BM.feePressure(v, def);
      return p > 0 ? 1 - 0.38 * p : 1 + 0.06 * Math.min(1, -p);
    },

    /** Hur mycket ett säsongsberoende fritidsområde används just nu (strandbad respektive skridskobana). */
    seasonFactor(sim, def) {
      if (def.seasonal === 'winter') return sim.season.id === 'winter' ? 1 : 0;
      return { summer: 1, spring: 0.45, autumn: 0.3, winter: 0.1 }[sim.season.id];
    },

    providerEff(sim, b) {
      const def = BM.BUILDINGS[b.type];
      // Busshållplatser fungerar bara när en buss från en bussdepå trafikerar dem
      if (def.service && def.service.key === 'transit') return b.lineOk ? b.lineEff || 1 : 0;
      let e = this.knowledgeEff(sim, def);
      if (def.powerUse && !b.powered) e *= 0.25;
      if (def.water && !b.watered) e *= 0.75;
      if (def.seasonal) e *= this.seasonFactor(sim, def);
      return e;
    },

    /** Hur många "enheter" en byggnad behöver av en viss tjänst. */
    units(b, key) {
      const def = BM.BUILDINGS[b.type];
      if (!def.growable || b.level === 0 || b.constr > 0) return 0;
      const occ = b.occ;
      const res = def.kind === 'res';
      switch (key) {
        case 'fire':
        case 'police':
        case 'garbage':
          return res ? occ : occ * 0.5;
        case 'health':
        case 'culture':
        case 'cemetery':
        case 'park':
        case 'sport':
        case 'deco':
          return res ? occ : 0;
        case 'transit':
          return res ? occ : occ * 0.5;
        case 'elderly':
          return res ? occ * 0.12 : 0;
        case 'mayor':
          return res ? 1 : 0;
        default: {
          if (!res) return 0;
          const src = SHARES[key];
          return src ? occ * src : 0;
        }
      }
    },

    /** Beräknar täckning för alla tjänster. dayStep = antal dagar sedan förra beräkningen. */
    compute(sim, dayStep) {
      const w = sim.world;
      // Busslinjer först – kollektivtrafiken förlänger räckvidden till skolor
      if (BM.Transit) BM.Transit.compute(sim);
      const blds = Array.from(w.buildings.values());
      const consumers = [];
      for (const b of blds) {
        const def = BM.BUILDINGS[b.type];
        if (def.growable) {
          b.cov = {};
          if (b.level > 0 && b.constr === 0) consumers.push(b);
        }
      }
      const providers = blds.filter((b) => BM.BUILDINGS[b.type].service);
      providers.sort((a, b) => (BM.BUILDINGS[a.type].service.key === 'transit' ? 0 : 1) - (BM.BUILDINGS[b.type].service.key === 'transit' ? 0 : 1));
      for (const p of providers) {
        const def = BM.BUILDINGS[p.type];
        const svc = def.service;
        p.eff = p.constr > 0 ? 0 : this.providerEff(sim, p);
        p.radiusEff = svc.radius * this.feeFactor(sim, svc.fee);
        p.capacity = svc.key === 'mayor' ? Infinity : BM.serviceCapacity(def, p.level) * p.eff;
        p.served = 0;
        p.demand = 0;
        if (p.constr > 0 || svc.key === 'depot') continue;
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        const r = p.radiusEff;
        const cand = [];
        const edu = EDU_KEYS[svc.key];
        for (const c of consumers) {
          let d = Math.hypot(c.x + c.w / 2 - cx, c.y + c.h / 2 - cy);
          // Bussen tar eleverna längre: täckta hushåll räknas som närmare skolan
          if (edu && c.cov.transit) d *= 1 - 0.3 * Math.min(1, c.cov.transit);
          if (d <= r) cand.push([d, c]);
        }
        // Närmast först
        cand.sort((a, b) => a[0] - b[0]);
        p.happySum = 0;
        p.happyN = 0;
        for (const [, c] of cand) {
          const need = this.units(c, svc.key);
          if (need <= 0) continue;
          p.demand += need;
          p.happySum += c.happy * need;
          p.happyN += need;
          const have = c.cov[svc.key] || 0;
          if (have >= 0.999) continue;
          const take = Math.min(need * (1 - have), p.capacity - p.served);
          if (take <= 0) continue;
          c.cov[svc.key] = have + take / need;
          p.served += take;
        }
      }
      this.computeDepots(sim, providers);
      this.growSchools(sim, providers, dayStep || 1);
      this.computeStats(sim, consumers, providers);
      if (BM.Transit) BM.Transit.ridership(sim);
    },

    /** Kommunal driftdepå: underhåller vägrutor närmast först. */
    computeDepots(sim, providers) {
      const w = sim.world;
      w.roadMaint.fill(0);
      let maintained = 0;
      for (const p of providers) {
        const def = BM.BUILDINGS[p.type];
        if (def.service.key !== 'depot' || p.constr > 0) continue;
        const r = p.radiusEff;
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        const list = [];
        for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(w.size - 1, Math.ceil(cy + r)); y++) {
          for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w.size - 1, Math.ceil(cx + r)); x++) {
            const k = w.idx(x, y);
            if (!w.road[k]) continue;
            const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
            if (d <= r) list.push([d, k]);
          }
        }
        list.sort((a, b) => a[0] - b[0]);
        for (const [, k] of list) {
          p.demand++;
          if (w.roadMaint[k]) continue;
          if (p.served >= p.capacity) continue;
          w.roadMaint[k] = 1;
          p.served++;
          maintained++;
        }
      }
      const roads = sim.stats.roads || w.countRoads();
      sim.stats.roadMaint = roads > 0 ? maintained / roads : 0;
    },

    /** Skolor byggs ut med fler våningar när elevunderlaget och trivseln ökar. */
    growSchools(sim, providers, dayStep) {
      for (const p of providers) {
        const def = BM.BUILDINGS[p.type];
        if (def.kind !== 'edu' || p.constr > 0) continue;
        const fullCap = BM.serviceCapacity(def, p.level);
        // Trivseln bland elevernas hushåll avgör om kommunen bygger ut
        const localHappy = p.happyN ? p.happySum / p.happyN : 0;
        if (p.demand >= fullCap * 0.85 && p.level < def.maxLevel) p.pressureDays = Math.min(BM.GROWTH.schoolPressure, (p.pressureDays || 0) + dayStep);
        else p.pressureDays = Math.max(0, (p.pressureDays || 0) - dayStep);
        if ((p.pressureDays || 0) >= BM.GROWTH.schoolPressure && localHappy >= 45 && sim.cash >= 0) {
          p.level++;
          p.constr = BM.GROWTH.schoolFloor;
          p.pressureDays = 0;
          sim.netDirty = true;
          sim.notify('school', def.name + ' har byggts ut till ' + p.level + ' våningar och tar nu emot ' + BM.formatNumber(BM.serviceCapacity(def, p.level)) + ' ' + def.service.unit + '.', p.x, p.y);
          sim.emit('levelup', p);
        }
      }
    },

    computeStats(sim, consumers, providers) {
      const sum = {};
      const den = {};
      for (const k of COVER_KEYS) {
        sum[k] = 0;
        den[k] = 0;
      }
      let crimeSum = 0;
      let resPop = 0;
      for (const c of consumers) {
        const def = BM.BUILDINGS[c.type];
        for (const k of COVER_KEYS) {
          const u = this.units(c, k);
          if (u <= 0) continue;
          den[k] += u;
          sum[k] += u * (c.cov[k] || 0);
        }
        if (def.kind === 'res') {
          resPop += c.occ;
          crimeSum += (c.crime || 0) * c.occ;
        }
      }
      const cov = {};
      for (const k of COVER_KEYS) cov[k] = den[k] > 0 ? sum[k] / den[k] : 0;
      sim.stats.coverage = cov;
      sim.stats.crime = resPop > 0 ? crimeSum / resPop : 0;
      // Elever per skolform (efterfrågan vs kapacitet)
      const schools = {};
      for (const p of providers) {
        const def = BM.BUILDINGS[p.type];
        const key = def.service.key;
        if (!schools[key]) schools[key] = { capacity: 0, served: 0, demand: den[key] || 0 };
        if (key !== 'mayor' && key !== 'depot') {
          schools[key].capacity += p.capacity;
          schools[key].served += p.served;
        }
      }
      sim.stats.serviceLoad = schools;
    },

    /** Utbildningsmål för en bostad utifrån täckta skolformer. */
    eduTarget(b) {
      const cov = b.cov || {};
      let t = 0;
      for (const k in BM.EDU_WEIGHTS) t += BM.EDU_WEIGHTS[k] * (cov[k] || 0);
      return Math.min(1, t);
    }
  };

  const SHARES = {};
  for (const id in BM.BUILDINGS) {
    const def = BM.BUILDINGS[id];
    if (def.service && def.service.share) SHARES[def.service.key] = def.service.share;
  }
})();
