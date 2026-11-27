/* Borgmästaren – milstolpar som låser upp byggnader och markköp (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * req: pop = invånare, edu = utbildningsnivå i %, cash = minsta kassa, net = minsta netto förra månaden,
   *      happy = minsta genomsnittliga trivsel i %.
   * sectors: hur många marksektorer staden får äga totalt efter milstolpen.
   * grant: statsbidrag som betalas ut när milstolpen nås.
   */
  BM.MILESTONES = [
    { id: 'byalag', name: 'Byalag', req: { pop: 150 }, sectors: 2, grant: 10000, unlocks: ['mayor', 'preschool', 'primary', 'fire_s', 'police_s', 'clinic', 'garbage', 'church', 'busdepot', 'busstop', 'park_l'] },
    { id: 'smastad', name: 'Småstad', req: { pop: 500, cash: 0 }, sectors: 4, grant: 20000, unlocks: ['secondary', 'library', 'elderly', 'cemetery', 'off', 'hydro', 'sewage', 'football', 'tennis'] },
    { id: 'kopstad', name: 'Köpstad', req: { pop: 1200, edu: 25 }, sectors: 6, grant: 30000, unlocks: ['upper', 'fire_l', 'police_l', 'hospital', 'hockey'] },
    { id: 'stad', name: 'Stad', req: { pop: 2500, edu: 40, net: 0 }, sectors: 9, grant: 50000, unlocks: ['university', 'nuclear'] },
    { id: 'regionstad', name: 'Regionstad', req: { pop: 5000, edu: 50, happy: 60 }, sectors: 12, grant: 80000, unlocks: [] },
    { id: 'storstad', name: 'Storstad', req: { pop: 10000, edu: 60, happy: 65 }, sectors: 16, grant: 120000, unlocks: [] }
  ];

  const REQ_LABEL = {
    pop: (v) => BM.formatNumber(v) + ' invånare',
    edu: (v) => 'utbildningsnivå ' + v + ' %',
    cash: (v) => (v > 0 ? 'minst ' + BM.formatMoney(v) + ' i kassan' : 'ingen skuld i kassan'),
    net: () => 'positivt månadsresultat',
    happy: (v) => 'trivsel ' + v + ' %'
  };

  BM.Milestones = {
    reachedCount(sim) {
      return sim.milestones.length;
    },
    /** Värde för ett krav just nu. */
    current(sim, key) {
      const s = sim.stats;
      switch (key) {
        case 'pop':
          return s.population;
        case 'edu':
          return Math.round((s.education || 0) * 100);
        case 'cash':
          return sim.cash;
        case 'net':
          return s.lastMonth ? s.lastMonth.income - s.lastMonth.expense : 0;
        case 'happy':
          return Math.round(s.happiness);
        default:
          return 0;
      }
    },
    met(sim, m) {
      for (const k in m.req) {
        const need = m.req[k];
        const have = this.current(sim, k);
        if (k === 'net' || k === 'cash' ? have < need : have < need) return false;
      }
      return true;
    },
    progress(sim, m) {
      return Object.keys(m.req).map((k) => {
        const need = m.req[k];
        const have = this.current(sim, k);
        let frac;
        if (k === 'net' || k === 'cash') frac = have >= need ? 1 : 0;
        else frac = Math.max(0, Math.min(1, have / need));
        return { key: k, label: REQ_LABEL[k](need), have: have, need: need, frac: frac, ok: have >= need };
      });
    },
    /**
     * Sammanlagt förlopp 0–1: medel av de mätbara kraven (invånare, utbildning, trivsel).
     * Ja/nej-krav (kassa, netto) håller tillbaka till 95 % tills de är uppfyllda.
     */
    overall(sim, m) {
      const prog = this.progress(sim, m);
      const num = prog.filter((p) => p.key === 'pop' || p.key === 'edu' || p.key === 'happy');
      const flags = prog.filter((p) => !(p.key === 'pop' || p.key === 'edu' || p.key === 'happy'));
      let f = num.length ? num.reduce((a, p) => a + p.frac, 0) / num.length : flags.filter((p) => p.ok).length / Math.max(1, flags.length);
      if (num.length && flags.some((p) => !p.ok)) f = Math.min(f, 0.95);
      return f;
    },
    reqText(m) {
      return Object.keys(m.req)
        .map((k) => REQ_LABEL[k](m.req[k]))
        .join(', ');
    },
    /** Milstolpe (index 1-baserat) som låser upp en byggnadstyp. */
    unlockIndex(type) {
      const def = BM.BUILDINGS[type];
      return def ? def.unlock || 0 : 0;
    },
    isUnlocked(sim, type) {
      const idx = this.unlockIndex(type);
      return idx === 0 || sim.milestones.length >= idx;
    },
    maxSectors(sim) {
      const n = sim.milestones.length;
      return n === 0 ? 1 : BM.MILESTONES[n - 1].sectors;
    },
    next(sim) {
      return BM.MILESTONES[sim.milestones.length] || null;
    },
    /** Kontrollerar och delar ut milstolpar i tur och ordning. Returnerar nyligen uppnådda. */
    check(sim) {
      const out = [];
      for (let guard = 0; guard < BM.MILESTONES.length; guard++) {
        const m = this.next(sim);
        if (!m || !this.met(sim, m)) break;
        sim.milestones.push(m.id);
        out.push(m);
      }
      return out;
    }
  };
})();
