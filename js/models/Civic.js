/* Borgmästaren – stadsbyggnader: unika byggnader som påverkar hela staden (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Stadsbyggnadernas effekter anges i byggnadens definition (def.civic):
   * upkeep: så mycket billigare blir driften av service och skolor
   * tax: så mycket mer ger skatterna från hus och företag
   * calm: så mycket mindre ogillas skatter över standardnivån
   * crime: så mycket sjunker brottsligheten
   * edu: höjer bostädernas utbildningsnivå (0–1)
   * move: så mycket ökar inflyttningen
   * happy: höjer trivseln i alla bostäder (poäng)
   */
  const TEXT = {
    upkeep: (v) => 'Driften av service och skolor kostar ' + v + ' % mindre',
    tax: (v) => 'Skatterna ger ' + v + ' % mer i intäkt',
    calm: (v) => 'Missnöjet med skatter över ' + BM.TAX_STD + ' % minskar med ' + v + ' %',
    crime: (v) => 'Brottsligheten i hela staden minskar med ' + v + ' %',
    edu: (v) => 'Utbildningsnivån höjs med upp till ' + v + ' procentenheter',
    move: (v) => 'Inflyttningen ökar med ' + v + ' %',
    happy: (v) => '+' + v + ' trivsel i alla bostäder'
  };
  const KEYS = Object.keys(TEXT);

  BM.Civic = {
    /** Inga effekter alls. */
    none() {
      const out = {};
      for (const k of KEYS) out[k] = 0;
      return out;
    },

    /** Räknar ut vad stadsbyggnaderna ger just nu. De ger mindre om de saknar el eller vatten. */
    refresh(sim) {
      const out = this.none();
      for (const type in sim.world.uniques) {
        const b = sim.world.buildings.get(sim.world.uniques[type]);
        const def = BM.BUILDINGS[type];
        if (!b || !def.civic || b.constr > 0) continue;
        const eff = BM.Services.providerEff(sim, b);
        for (const k in def.civic) out[k] += def.civic[k] * eff;
      }
      // Stadsbyggnadernas egna effekter, utan besluten (visas i byggnadernas inforuta)
      sim.civicBase = Object.assign({}, out);
      if (BM.Decisions) BM.Decisions.addCivic(sim, out);
      // Forskningens klara projekt, evenemangens feststämning och stadens rykte som resmål
      if (BM.Research && sim.research) BM.Research.addCivic(sim, out);
      if (BM.Tourism && sim.tourism) BM.Tourism.addCivic(sim, out);
      sim.civic = out;
    },

    /** Effekterna av en byggnadstyp som korta meningar. eff = hur bra byggnaden fungerar just nu (0–1). */
    effects(type, eff) {
      const civic = BM.BUILDINGS[type].civic || {};
      const f = eff == null ? 1 : eff;
      return KEYS.filter((k) => civic[k]).map((k) => TEXT[k](BM.formatDec(civic[k] * f * (k === 'happy' ? 1 : 100))));
    },

    /** Driftskostnad för service och skolor, med stadshusets rabatt. */
    serviceCost(sim, amount) {
      return amount * (1 - sim.civic.upkeep);
    },

    /** Hur mycket skatten ligger över standardnivån, så som invånarna upplever det. Negativt när skatten är lägre. */
    taxOver(sim, rate) {
      const over = rate - BM.TAX_STD;
      return over > 0 ? over * (1 - sim.civic.calm) : over;
    },

    /** Månadens skatteintäkt från ett hus, med skattekontorets bonus. */
    taxIncome(sim, b, rate) {
      return BM.taxYield(b, rate) * (1 + sim.civic.tax);
    }
  };
})();
