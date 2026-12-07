/* Borgmästaren – stadens växttakt: inflyttning, byggstarter och byggtider (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Alla värden som styr hur snabbt staden växer. Tider anges i speldagar.
   * moveBase, moveRoot: nyinflyttade per dag = moveBase + moveRoot · √invånare (vid god trivsel och efterfrågan)
   * settlers: nybyggare som väntar på de första husen i en ny stad
   * freeBase, freeShare: hur många lediga bostadsplatser som får finnas innan fler hus byggs
   * startsPer: antal invånare per extra byggstart och dag inom samma zontyp
   * constr: byggtid per nivå för zonbyggnader. site: byggtid för övriga byggnader efter sidans längd
   * schoolFull: så många dagar i rad ska elever sakna plats innan spelaren får en notis
   * levelAge: hur länge ett hus måste ha stått på sin nivå innan det kan byggas ut
   * levelChance: [grund, efterfrågan] – chans per dag att en nivå påbörjas när alla krav är uppfyllda
   * outageDays: så länge bor alla kvar vid ett avbrott. outageMove: chans per dag att någon sedan lämnar ett hus
   * waitLoss: andel per dag som slutar vänta på bostad
   * avenue: hus intill en trädallé byggs ut snabbare (speed), behöver stå kortare tid på sin nivå (age)
   *         och klarar sig med lägre trivsel (happy) innan nästa nivå påbörjas
   */
  BM.GROWTH = {
    moveBase: 0.9,
    moveRoot: 0.02,
    settlers: 24,
    freeBase: 14,
    freeShare: 0.04,
    startsPer: 2000,
    constr: [0, 8, 14, 20, 28],
    merge: 14,
    site: [0, 5, 8, 12],
    schoolFull: 20,
    levelAge: [0, 60, 120, 180],
    levelChance: [
      [0.05, 0.12],
      [0.01, 0.025],
      [0.005, 0.015],
      [0.004, 0.012]
    ],
    eduUp: 0.008,
    eduDown: 0.004,
    outageDays: 20,
    outageMove: 0.3,
    waitLoss: 0.001,
    avenue: { speed: 1.6, age: 0.6, happy: 5 }
  };

  const isHome = (b) => BM.BUILDINGS[b.type].kind === 'res' && b.level > 0;

  BM.Growth = {
    /**
     * waiting: invånare som har förlorat sin bostad (avbrott, brand, rivning) och nybyggare som väntar på de första husen.
     * carry: del av en inflyttad som sparas till nästa dag.
     */
    normalize(data) {
      const num = (v, max) => BM.clamp(+v || 0, 0, max);
      return { waiting: num(data && data.waiting, 1e6), carry: num(data && data.carry, 1) };
    },

    create() {
      return { waiting: BM.GROWTH.settlers, carry: 0 };
    },

    serialize(g) {
      return { waiting: Math.round(g.waiting * 10) / 10, carry: Math.round(g.carry * 1000) / 1000 };
    },

    /** Trivselns inverkan på inflyttningen: 1 vid 65 %, högre i en stad där folk trivs. */
    moodFactor(sim) {
      const s = sim.stats;
      return s.population > 0 ? BM.clamp(1 + (s.happiness - 65) * 0.016, 0.25, 1.4) : 1;
    },

    /** Bostadsefterfrågans inverkan (jobb, skatt och kollektivtrafik): 1 när den är god, 0 när ingen vill flytta hit. */
    demandFactor(sim) {
      return BM.clamp(0.5 + sim.stats.demand.res * 2.5, 0, 1);
    },

    /** Hur många nya invånare som vill flytta in per dag. */
    rate(sim) {
      const G = BM.GROWTH;
      return (G.moveBase + G.moveRoot * Math.sqrt(sim.stats.population)) * this.moodFactor(sim) * this.demandFactor(sim) * (1 + sim.civic.move);
    },

    /** Lediga bostadsplatser, även i hus som byggs, minus dem som redan väntar på bostad. */
    freeHomes(sim) {
      let cap = 0;
      let occ = 0;
      for (const b of sim.world.buildings.values()) {
        if (!isHome(b)) continue;
        cap += BM.levelStats(b).cap;
        occ += b.occ;
      }
      return cap - occ - sim.growth.waiting;
    },

    /** Så många lediga platser får det finnas innan fler bostäder börjar byggas. */
    freeLimit(sim) {
      return BM.GROWTH.freeBase + BM.GROWTH.freeShare * sim.stats.population;
    },

    /** Börjar en ny dag: dagens inflyttning och byggstarter. */
    beginDay(sim) {
      const g = sim.growth;
      const total = g.carry + this.rate(sim);
      g.waiting *= 1 - BM.GROWTH.waitLoss;
      if (g.waiting < 0.5) g.waiting = 0;
      return {
        movers: Math.floor(total),
        carry: total % 1,
        free: this.freeHomes(sim),
        limit: this.freeLimit(sim),
        starts: {},
        maxStarts: 1 + Math.floor(sim.stats.population / BM.GROWTH.startsPer)
      };
    },

    /** Får den här byggnaden påbörja nästa nivå i dag? */
    canStart(day, b) {
      const def = BM.BUILDINGS[b.type];
      if ((day.starts[def.kind] || 0) >= day.maxStarts) return false;
      return def.kind !== 'res' || day.free < day.limit;
    },

    /** Räknar in en påbörjad nivå, så att inte alla tomter byggs samtidigt. */
    started(day, b, capBefore) {
      const kind = BM.BUILDINGS[b.type].kind;
      day.starts[kind] = (day.starts[kind] || 0) + 1;
      if (kind === 'res') day.free += BM.levelStats(b).cap - capBefore;
    },

    /** Flyttar in upp till want personer: först de som väntar på bostad, sedan nya invånare. */
    moveIn(sim, day, want) {
      const g = sim.growth;
      const back = Math.min(want, Math.floor(g.waiting));
      const fresh = Math.min(want - back, day.movers);
      g.waiting -= back;
      day.movers -= fresh;
      return back + fresh;
    },

    /** Dagens slut: platsbrist sparar inte inflyttade på hög, bara den påbörjade delen följer med. */
    endDay(sim, day) {
      sim.growth.carry = day.carry;
    },

    /** De boende i ett hus som rivs eller brinner ned söker en ny bostad i staden. */
    displace(sim, b) {
      if (isHome(b)) sim.growth.waiting += b.occ;
    },

    /**
     * Arbetsplatser eller bostadsplatser som används. När ett hus byggs ut fortsätter den tidigare nivån att användas.
     */
    usableCap(b) {
      if (b.constr === 0) return BM.levelStats(b).cap;
      return b.level > 1 ? BM.levelStats({ type: b.type, level: b.level - 1, merged: b.merged }).cap : 0;
    },

    /** Byggtid för en byggnad som inte är en zontomt. */
    siteDays(def) {
      return BM.GROWTH.site[Math.max(def.w, def.h)] || BM.GROWTH.site[3];
    },

    /** Sammanfattning till invånarpanelen: inflyttning per månad och vad som bromsar den. */
    status(sim) {
      const s = sim.stats;
      const free = Math.max(0, Math.round(this.freeHomes(sim)));
      const perMonth = Math.round(this.rate(sim) * BM.C.DAYS_PER_MONTH);
      let cls = 'good';
      let text = 'Invånarna trivs, det finns jobb och staden lockar många. Planera nya kvarter i god tid.';
      if (s.demand.res < 0.2) {
        cls = this.demandFactor(sim) < 0.4 ? 'bad' : 'mid';
        text = s.unemployment > 0.05 ? 'Det saknas jobb. Fler butiker och industrier lockar fler att flytta hit.' : 'Få söker bostad just nu. Fler jobb, lägre bostadsskatt och bussar lockar fler.';
      } else if (s.happiness < 65 && s.population > 0) {
        cls = s.happiness < 50 ? 'bad' : 'mid';
        text = 'Högre trivsel lockar fler. Se vad invånarna önskar längre ned.';
      }
      if (free <= 0) {
        // Finns det tomter med el påbörjas nya hus av sig själva
        let lots = false;
        for (const b of sim.world.buildings.values()) if (b.type === 'res' && b.level === 0 && b.powered) lots = true;
        cls = lots && s.demand.res > 0 ? 'mid' : 'bad';
        if (lots && s.demand.res > 0) text = 'Bostäderna är fulla, men snart börjar nya hus byggas på de lediga tomterna.';
        else if (s.population <= 0) text = 'Nybyggarna väntar på de första husen. Måla bostadstomter som har väg och el.';
        else if (s.demand.res > 0) text = 'Det finns inga lediga bostäder. Måla fler bostadstomter med väg och el, eller höj trivseln så att husen kan byggas ut.';
      }
      return { perMonth: perMonth, free: free, waiting: Math.round(sim.growth.waiting), cls: cls, text: text };
    }
  };
})();
