/* Borgmästaren – hi-tech-industri: kräver en välutbildad stad med gymnasium och universitet (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Värden per nivå står på platserna 1–3.
   * edu: utbildningsnivå som krävs för att nivån ska byggas. schools: skolor som måste vara igång.
   * pop: invånare som krävs.
   * seats: när så stor andel av eleverna har plats räknas en skolform som fullt utbyggd.
   * base: så stor del av kapaciteten används även utan gymnasium och universitet.
   * jobShare: andel av arbetskraften som vill ha hi-tech-jobb i en välutbildad stad.
   * eduFrom, eduSpan: från vilken utbildningsnivå intresset börjar, och hur mycket den ska stiga tills det är fullt.
   * indShare: hur stor del av hi-tech-jobben som minskar behovet av tung industri.
   */
  BM.TECH = {
    edu: [0, 0.5, 0.6, 0.7],
    schools: [[], ['upper'], ['upper', 'university'], ['upper', 'university']],
    pop: [0, 0, 2500, 4000],
    seats: 0.5,
    base: 0.5,
    jobShare: 0.28,
    eduFrom: 0.35,
    eduSpan: 0.4,
    indShare: 0.6
  };

  BM.HighTech = {
    /** Hur väl en skolform (gymnasium eller universitet) är utbyggd, 0–1. */
    school(sim, key) {
      return Math.min(1, ((sim.stats.coverage || {})[key] || 0) / BM.TECH.seats);
    },

    /** Andel av kapaciteten som används: utbildningsnivån gånger tillgången till gymnasium och universitet. */
    eff(sim) {
      const T = BM.TECH;
      const schools = (this.school(sim, 'upper') + this.school(sim, 'university')) / 2;
      const edu = Math.min(1, (sim.stats.education || 0) / BM.BUILDINGS.tech.eduReq);
      return BM.clamp(edu * (T.base + (1 - T.base) * schools), 0.2, 1);
    },

    /** Vad som saknas för att en viss nivå ska byggas, som korta texter. Tom lista när allt är uppfyllt. */
    missing(sim, level) {
      const T = BM.TECH;
      const out = [];
      for (const key of T.schools[level]) if (!this.school(sim, key)) out.push(BM.BUILDINGS[key].name.toLowerCase());
      if ((sim.stats.education || 0) < T.edu[level]) out.push('utbildningsnivå ' + Math.round(T.edu[level] * 100) + ' %');
      if (sim.stats.population < T.pop[level]) out.push(BM.formatNumber(T.pop[level]) + ' invånare');
      return out;
    },

    /** Efterfrågan på hi-tech före skattens inverkan. */
    demand(sim, workers, jobs) {
      const T = BM.TECH;
      const skill = BM.clamp(((sim.stats.education || 0) - T.eduFrom) / T.eduSpan, 0, 1);
      return (workers * T.jobShare * skill + 5 - jobs) / (jobs * 0.5 + 20);
    }
  };
})();
