/* Borgmästaren – invånarnas nöjdhet per område, utbildning och önskemål (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Områden som invånarna har åsikter om.
   * unlock: byggnad som måste vara upplåst för att området ska räknas.
   * wish: [citat, råd] när nöjdheten är låg. praise: citat när den är hög.
   */
  const AREAS = [
    { id: 'power', label: 'El', icon: 'bolt', wish: ['Lamporna slocknar hela tiden!', 'Bygg fler kraftverk eller dra kraftledningar till alla kvarter.'], praise: 'Strömmen fungerar alltid.' },
    { id: 'water', label: 'Vatten', icon: 'drop', wish: ['Kranen hostar bara luft.', 'Dra vattenrör till bostäderna och bygg fler vattenpumpar.'], praise: 'Friskt vatten ur kranen!' },
    { id: 'jobs', label: 'Jobb', icon: 'coin', wish: ['Jag hittar inget jobb här.', 'Zona fler butiker och industrier.'], praise: 'Det finns jobb åt alla.' },
    { id: 'taxes', label: 'Skattenivå', icon: 'money', wish: ['Skatten är alldeles för hög!', 'Sänk bostadsskatten under Budget → Skatter & avgifter.'], praise: 'Rimliga skatter, tycker vi.' },
    { id: 'air', label: 'Luftkvalitet', icon: 'cloud', wish: ['Man kan knappt andas för röken.', 'Håll industrin och kolkraften längre bort från bostäderna.'], praise: 'Härligt frisk luft.' },
    { id: 'health', label: 'Sjukvård', icon: 'health', unlock: 'clinic', wish: ['Det är så långt till vårdcentralen.', 'Bygg en vårdcentral nära bostäderna.'], praise: 'Vården finns nära.' },
    { id: 'police', label: 'Trygghet', icon: 'crime', unlock: 'police_s', wish: ['Grannen hade inbrott igen…', 'Bygg en polisstation.'], praise: 'Vi känner oss trygga på kvällarna.' },
    { id: 'fire', label: 'Brandskydd', icon: 'fire', unlock: 'fire_s', wish: ['Vem släcker om det börjar brinna?', 'Bygg en brandstation.'], praise: 'Brandkåren är snabbt på plats.' },
    { id: 'garbage', label: 'Sophämtning', icon: 'trash', unlock: 'garbage', wish: ['Soporna luktar i hela kvarteret.', 'Bygg en sopstation & återvinning.'], praise: 'Sopbilen kommer som en klocka.' },
    { id: 'school', label: 'Skolor', icon: 'school', unlock: 'preschool', wish: ['Barnen har ingen skola att gå till.', 'Bygg förskolor och skolor nära bostäderna, eller bygg ut dem som är fulla.'], praise: 'Bra skolor för barnen!' },
    { id: 'culture', label: 'Kultur', icon: 'star', unlock: 'church', wish: ['Det händer aldrig något här på kvällarna.', 'Bygg en kyrka, ett bibliotek eller en friluftsscen.'], praise: 'Mycket kultur i stan.' },
    { id: 'park', label: 'Parker & grönska', icon: 'leaf', wish: ['Vi saknar gröna platser att promenera i.', 'Bygg parker, lekplatser, ett koloniområde eller en skridskobana nära bostäderna.'], praise: 'Så skönt med parken runt hörnet!' },
    { id: 'deco', label: 'Vackra kvarter', icon: 'cat_deco', wish: ['Det är så grått här i kvarteret.', 'Pryd kvarteren med planteringar, bänkar och statyer under Dekor & statyer.'], praise: 'Vilka fina statyer och planteringar!' },
    { id: 'food', label: 'Närodlad mat', icon: 'farm', farmsOnly: true, wish: ['Maten kommer så långt bortifrån.', 'Måla mer jordbruksmark under Zoner, eller locka fler som kan arbeta på gårdarna.'], praise: 'Potatis från gården runt hörnet!' },
    { id: 'sport', label: 'Sport & evenemang', icon: 'cat_leisure', unlock: 'football', wish: ['Vi vill se på fotboll!', 'Satsa på en skatepark, en fotbollsarena eller en simhall.'], praise: 'Matcherna på arenan är höjdpunkten i veckan!' },
    { id: 'transit', label: 'Kollektivtrafik', icon: 'cat_transit', unlock: 'busstop', wish: ['En buss skulle spara mig så mycket tid.', 'Bygg en bussdepå och busshållplatser längs vägarna.'], praise: 'Bussarna går precis när man behöver dem.' },
    { id: 'elderly', label: 'Äldreomsorg', icon: 'people', unlock: 'elderly', minPop: 300, wish: ['Mormor behöver någonstans att bo.', 'Bygg ett äldreboende.'], praise: 'Våra äldre har det bra.' },
    { id: 'snow', label: 'Snöröjning', icon: 'snow', winterOnly: true, wish: ['Bilen sitter fast i snön!', 'Bygg en kommunal driftdepå så att plogbilarna kan röja vägarna.'], praise: 'Vägarna är plogade i tid.' }
  ];

  const PRIO = { power: 0.35, water: 0.3, jobs: 0.25, health: 0.12, police: 0.1, fire: 0.1, snow: 0.1, garbage: 0.05 };

  const SCHOOLS = [
    { key: 'preschool', type: 'preschool', label: 'Förskola' },
    { key: 'primary', type: 'primary', label: 'Låg- & mellanstadium' },
    { key: 'secondary', type: 'secondary', label: 'Högstadium' },
    { key: 'upper', type: 'upper', label: 'Gymnasium' },
    { key: 'university', type: 'university', label: 'Universitet' },
    { key: 'library', type: 'library', label: 'Bibliotek' }
  ];

  const ZONES = [
    { kind: 'res', label: 'Bostäder' },
    { kind: 'com', label: 'Butiker' },
    { kind: 'off', label: 'Kontor' },
    { kind: 'ind', label: 'Industri' },
    { kind: 'tech', label: 'Hi-tech' }
  ];

  BM.Citizens = {
    AREAS: AREAS,

    /** Beskrivande ord för en nöjdhet 0–1 (färgen är aldrig ensam bärare av betydelsen). */
    mood(v) {
      if (v >= 0.75) return { word: 'Nöjda', cls: 'good' };
      if (v >= 0.45) return { word: 'Okej', cls: 'mid' };
      return { word: 'Missnöjda', cls: 'bad' };
    },

    /** Samlar allt invånarpanelen visar. */
    analyze(sim) {
      const s = sim.stats;
      const cov = s.coverage || {};
      const w = sim.world;
      let pop = 0;
      let powered = 0;
      let watered = 0;
      let pol = 0;
      const zone = {};
      for (const z of ZONES) zone[z.kind] = { sum: 0, n: 0 };
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (!def.growable || b.level === 0) continue;
        const z = zone[def.kind];
        if (z) {
          z.sum += b.happy;
          z.n++;
        }
        if (def.kind !== 'res' || !b.occ) continue;
        pop += b.occ;
        if (b.powered) powered += b.occ;
        if (b.watered) watered += b.occ;
        pol += Math.min(1, w.pollution[w.idx(b.x, b.y)] || 0) * b.occ;
      }

      // Skolor: viktat snitt över de skolformer som är upplåsta
      let ew = 0;
      let es = 0;
      for (const k in BM.EDU_WEIGHTS) {
        if (!BM.Milestones.isUnlocked(sim, k)) continue;
        ew += BM.EDU_WEIGHTS[k];
        es += BM.EDU_WEIGHTS[k] * (cov[k] || 0);
      }
      const resTax = sim.taxes.global.residential;
      const value = {
        power: pop ? powered / pop : 0,
        water: pop ? watered / pop : 0,
        jobs: 1 - (s.unemployment || 0),
        taxes: BM.clamp(0.6 - BM.Civic.taxOver(sim, resTax) * 0.08, 0, 1),
        air: pop ? BM.clamp(1 - (pol / pop) * 2.2, 0, 1) : 1,
        health: cov.health || 0,
        police: BM.clamp((cov.police || 0) * 0.7 + (1 - Math.min(1, (s.crime || 0) * 4)) * 0.3, 0, 1),
        fire: cov.fire || 0,
        garbage: cov.garbage || 0,
        school: ew > 0 ? es / ew : 0,
        culture: Math.min(1, (cov.culture || 0) + 0.5 * (cov.library || 0)),
        park: cov.park || 0,
        sport: cov.sport || 0,
        deco: cov.deco || 0,
        food: s.farm.food,
        transit: cov.transit || 0,
        elderly: cov.elderly || 0,
        snow: s.snow ? 1 - (s.snow.share || 0) : 1
      };

      const areas = [];
      const locked = [];
      for (const a of AREAS) {
        if (a.farmsOnly && !s.farm.fields) continue;
        if (a.winterOnly && !(sim.season.id === 'winter' && s.snow && s.snow.snowy > 0)) continue;
        if (a.unlock && !BM.Milestones.isUnlocked(sim, a.unlock)) {
          const idx = BM.Milestones.unlockIndex(a.unlock);
          locked.push({ id: a.id, label: a.label, icon: a.icon, milestone: BM.MILESTONES[idx - 1] ? BM.MILESTONES[idx - 1].name : '' });
          continue;
        }
        if (a.minPop && s.population < a.minPop) continue;
        const v = value[a.id];
        areas.push({ id: a.id, label: a.label, icon: a.icon, value: v, mood: this.mood(v), wish: a.wish, praise: a.praise });
      }

      // Önskemål: de mest eftersatta områdena först
      const wishes = pop
        ? areas
            .filter((a) => a.value < 0.6)
            // Grundbehov (el, vatten, jobb) väger tyngst, sedan trygghet och vård
            .sort((a, b) => a.value - (PRIO[a.id] || 0) - (b.value - (PRIO[b.id] || 0)))
            .slice(0, 4)
            .map((a) => ({ icon: a.icon, label: a.label, quote: a.wish[0], advice: a.wish[1] }))
        : [];
      const praise = pop
        ? areas
            .filter((a) => a.value >= 0.85)
            .sort((a, b) => b.value - a.value)
            .slice(0, 3)
            .map((a) => ({ icon: a.icon, label: a.label, quote: a.praise }))
        : [];

      // Utbildning
      const load = s.serviceLoad || {};
      const schools = SCHOOLS.filter((sc) => BM.Milestones.isUnlocked(sim, sc.type)).map((sc) => {
        const l = load[sc.key];
        return { label: sc.label, value: cov[sc.key] || 0, seats: l ? Math.round(l.capacity) : 0, need: l ? Math.round(l.demand) : 0 };
      });
      const next = BM.Milestones.next(sim);
      const eduTarget = next && next.req.edu ? { pct: next.req.edu, name: next.name } : null;

      const zones = ZONES.filter((z) => zone[z.kind].n > 0).map((z) => {
        const v = zone[z.kind].sum / zone[z.kind].n / 100;
        return { label: z.label, value: v, mood: this.mood(v), count: zone[z.kind].n };
      });

      return {
        people: BM.Population.summary(sim),
        moving: BM.Growth.status(sim),
        population: s.population,
        happiness: s.population ? s.happiness / 100 : 0,
        education: s.education || 0,
        unemployment: s.unemployment || 0,
        crime: s.crime || 0,
        areas: areas,
        locked: locked,
        wishes: wishes,
        praise: praise,
        schools: schools,
        eduTarget: eduTarget,
        zones: zones
      };
    }
  };
})();
