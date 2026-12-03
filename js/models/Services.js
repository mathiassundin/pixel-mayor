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
      if (def.kind === 'tech') return BM.HighTech.eff(sim);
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

    /** Byggnadens effektivitet, räckvidd och kapacitet just nu. */
    setup(sim, p) {
      const svc = BM.BUILDINGS[p.type].service;
      p.eff = p.constr > 0 ? 0 : this.providerEff(sim, p);
      p.radiusEff = BM.Upgrades.radius(p) * this.feeFactor(sim, svc.fee);
      // Nytt vaccin (forskning) ger vården fler platser
      const fx = svc.key === 'health' && BM.Research ? 1 + BM.Research.fx(sim, 'health') : 1;
      p.capacity = svc.key === 'mayor' ? Infinity : BM.Upgrades.capacity(p) * p.eff * fx;
      p.served = 0;
      p.demand = 0;
    },

    /**
     * Fördelar en byggnads platser på husen inom räckvidd, närmast först.
     * get(hus) ger husets täckning hittills (0–1) och set(hus, täckning) sparar den nya. Returnerar husen inom räckvidd.
     */
    serve(p, consumers, get, set) {
      const key = BM.BUILDINGS[p.type].service.key;
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      const r = p.radiusEff;
      const cand = [];
      for (const c of consumers) {
        let d = Math.hypot(c.x + c.w / 2 - cx, c.y + c.h / 2 - cy);
        // Bussen tar eleverna längre: täckta hushåll räknas som närmare skolan
        if (EDU_KEYS[key] && c.cov.transit) d *= 1 - 0.3 * Math.min(1, c.cov.transit);
        if (d <= r) cand.push([d, c]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      for (const [, c] of cand) {
        const need = this.units(c, key);
        if (need <= 0) continue;
        p.demand += need;
        const have = get(c);
        if (have >= 0.999) continue;
        const take = Math.min(need * (1 - have), p.capacity - p.served);
        if (take <= 0) continue;
        set(c, have + take / need);
        p.served += take;
      }
      return cand;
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
        const key = BM.BUILDINGS[p.type].service.key;
        this.setup(sim, p);
        if (p.constr > 0 || key === 'depot') continue;
        const near = this.serve(p, consumers, (c) => c.cov[key] || 0, (c, v) => (c.cov[key] = v));
        p.near = EDU_KEYS[key] ? near : null;
      }
      this.computeDepots(sim, providers);
      this.checkSchools(sim, providers, dayStep);
      this.computeStats(sim, consumers, providers);
      if (BM.Transit) BM.Transit.ridership(sim);
    },

    /** En driftdepå underhåller vägrutorna i done, närmast först. Returnerar hur många nya rutor den tar hand om. */
    maintain(w, p, done) {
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
        if (done[k] || p.served >= p.capacity) continue;
        done[k] = 1;
        p.served++;
      }
      return p.served;
    },

    computeDepots(sim, providers) {
      const w = sim.world;
      w.roadMaint.fill(0);
      let maintained = 0;
      for (const p of providers) {
        if (BM.BUILDINGS[p.type].service.key === 'depot' && p.constr === 0) maintained += this.maintain(w, p, w.roadMaint);
      }
      const roads = sim.stats.roads || w.countRoads();
      sim.stats.roadMaint = roads > 0 ? maintained / roads : 0;
    },

    /**
     * Hur många i närheten av varje skola som saknar plats, när alla skolor av samma slag är inräknade.
     * Är skolan full en längre tid får spelaren en notis, eftersom skolor bara byggs ut av spelaren.
     */
    checkSchools(sim, providers, dayStep) {
      const G = BM.GROWTH;
      for (const p of providers) {
        const def = BM.BUILDINGS[p.type];
        if (def.kind !== 'edu') continue;
        const key = def.service.key;
        let unmet = 0;
        for (const [, c] of p.near || []) unmet += this.units(c, key) * (1 - (c.cov[key] || 0));
        p.near = null;
        p.unmet = Math.round(unmet);
        const cap = BM.Upgrades.capacity(p);
        const full = p.constr === 0 && !p.upg && p.served >= cap * 0.98 && p.unmet >= Math.max(3, cap * 0.1);
        p.pressureDays = full ? Math.min(G.schoolFull, (p.pressureDays || 0) + dayStep) : 0;
        if (p.pressureDays < G.schoolFull || sim.cooldowns.school > 0) continue;
        p.pressureDays = 0;
        sim.cooldowns.school = 60;
        sim.notify('school', def.name + ': alla platser är upptagna, och ' + BM.formatNumber(p.unmet) + ' ' + def.service.unit + ' i närheten får inte plats. ' + (BM.Upgrades.nextFloor(p) ? 'Klicka på byggnaden och bygg ut den, eller bygg en till.' : 'Bygg en till i närheten.'), p.x, p.y);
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
