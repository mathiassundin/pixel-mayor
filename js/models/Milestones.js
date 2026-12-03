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
    { id: 'byalag', name: 'Byalag', req: { pop: 150 }, sectors: 2, grant: 10000, unlocks: ['mayor', 'preschool', 'primary', 'fire_s', 'police_s', 'clinic', 'garbage', 'pump_l', 'church', 'busdepot', 'busstop', 'park_l', 'koloni', 'skatepark', 'strandbad', 'isbana', 'kungastaty', 'borgstaty'] },
    { id: 'smastad', name: 'Småstad', req: { pop: 500 }, sectors: 4, grant: 20000, unlocks: ['secondary', 'library', 'elderly', 'cemetery', 'off', 'hydro', 'sewage', 'football', 'tennis', 'simhall', 'stadstorg', 'stadshus', 'turistbyra', 'camping', 'hotell', 'konsthall', 'utsiktstorn'], features: ['taxes', 'districts', 'tourism'] },
    { id: 'kopstad', name: 'Köpstad', req: { pop: 1200, edu: 25 }, sectors: 6, grant: 30000, unlocks: ['upper', 'fire_l', 'police_l', 'hospital', 'hockey', 'scen', 'skattekontor', 'observatorium', 'konserthus', 'eventhall', 'sjofart', 'fyr', 'nojesfalt'] },
    { id: 'stad', name: 'Stad', req: { pop: 2500, edu: 40, net: 0 }, sectors: 9, grant: 50000, unlocks: ['university', 'tech', 'nuclear', 'tingsratt', 'forskningslab', 'lyxhotell', 'djurpark', 'teknikmuseum', 'storarena', 'ishall'] },
    { id: 'regionstad', name: 'Regionstad', req: { pop: 5000, edu: 50, happy: 60 }, sectors: 12, grant: 80000, unlocks: ['museum'] },
    { id: 'storstad', name: 'Storstad', req: { pop: 10000, edu: 60, happy: 65 }, sectors: 16, grant: 120000, unlocks: ['palats'] }
  ];

  /** Funktioner (inte byggnader) som låses upp av milstolpar. icon = nyckel i SpriteCache.toolIcon. */
  BM.FEATURES = {
    taxes: { id: 'taxes', name: 'Skattejustering', icon: 'feature_taxes', desc: 'Bestäm stadens skatter, avgifter och taxor under Skatter & avgifter i budgeten.' },
    districts: { id: 'districts', name: 'Stadsdelar', icon: 'feature_districts', desc: 'Dela in staden i stadsdelar med egen planeringsinriktning och egna skatter.' },
    tourism: { id: 'tourism', name: 'Turism', icon: 'feature_tourism', desc: 'Turister kommer till stadens sevärdheter. Bygg hotell så att de kan sova över, och följ turismen i mätaren under toppraden.' }
  };

  /** Vad som börjar hända i staden vid varje milstolpe (visas i popupen). [ikon, text] */
  BM.MILESTONE_SCENARIOS = {
    byalag: [
      ['fire', 'Bränder kan bryta ut i byggnader. Brandstationer skickar brandbilar – hinner ingen fram brinner huset ned till en ruin som måste röjas med bulldozern.'],
      ['crime', 'Inbrott och rån kan inträffa. Polisstationer skickar polisbilar och håller nere brottsligheten.'],
      ['health', 'Invånare kan bli sjuka. Vårdcentraler skickar ambulanser.'],
      ['leak', 'Vattenläckor och el-fel kan uppstå. Driftdepåns servicebilar lagar dem. Utan depå får en dyr entreprenör göra jobbet.'],
      ['trash', 'Soptunnor kan bli överfulla. Sopstationen skickar sopbilar på hämtningsrundor.'],
      ['cat_transit', 'Bussar kan trafikera busshållplatser och minska biltrafiken.'],
      ['cat_leisure', 'Mer fritid: koloniområden, skateparker, strandbad för sommaren och skridskobana för vintern. Statyer förskönar kvarteren.'],
      ['school', 'Barnen behöver förskola och skola – stadens utbildningsnivå börjar stiga. När en skola blir full kan du bygga ut den med fler våningar.'],
      ['cat_civic', 'Borgmästarens hus kan byggas helt gratis under Stadsbyggnader. Varje ny milstolpe låser upp en unik byggnad till.'],
      ['gavel', 'Borgmästarens beslut: ärenden från invånare, företag och föreningar hamnar på ditt bord (F). Svaren påverkar ekonomi, trivsel och ditt förtroende. Val hålls i september vart fjärde år.']
    ],
    smastad: [
      ['coin', 'Skattejustering: du har nu befogenhet att styra stadens skattesatser, avgifter och taxor i budgeten.'],
      ['district', 'Stadsdelar: dela in staden i områden med egen planeringsinriktning och egna skattesatser.'],
      ['cat_service', 'Kontor kan växa fram när invånarna är tillräckligt utbildade.'],
      ['cat_civic', 'Stadshuset gör service och skolor billigare att driva.'],
      ['drop', 'Reningsverk renar avloppet och marken runt omkring.'],
      ['bolt', 'Vattenkraft kan byggas vid strömmande vatten.'],
      ['cat_leisure', 'Fotbollsmatcher, friidrott och en simhall som är öppen året runt.'],
      ['candle', 'Invånare kan avlida. Kyrkogården ger de anhöriga stillhet och äldreboenden ger trygghet.'],
      ['cat_tourism', 'Turism: sevärdheter lockar besökare, och hotell och camping ger dem bäddar. Turismmätaren under toppraden visar hur det går.']
    ],
    kopstad: [
      ['fire', 'Större brand- och polisstationer med fler utryckningsfordon och längre räckvidd.'],
      ['health', 'Sjukhus kan ta hand om hela staden.'],
      ['school', 'Gymnasium höjer kunskapsnivån ytterligare.'],
      ['cat_civic', 'Skattekontoret ger mer skatteintäkter och lugnar invånarna när du höjer skatten.'],
      ['cat_leisure', 'Ishockeymatcher året runt och konserter på friluftsscenen från vår till höst.'],
      ['ticket', 'Evenemang: klicka på arenor, scener, konserthus och evenemangshallar för att boka matcher, konserter, festivaler och mässor.'],
      ['telescope', 'Observatoriet startar projekt som stjärnkvällar och kometjakt.']
    ],
    stad: [
      ['school', 'Universitet lockar studenter från hela regionen.'],
      ['chip', 'Hi-tech-industri ger höga skatteintäkter utan utsläpp. Den kräver gymnasium, universitet och välutbildade invånare.'],
      ['cat_civic', 'Tingsrätten minskar brottsligheten i hela staden.'],
      ['bolt', 'Kärnkraft ger enorma mängder el – men kräver hög utbildningsnivå.'],
      ['flask', 'Forskningslabbet tar fram ny teknik som ger staden bestående fördelar.'],
      ['ticket', 'Storarenor för fotboll och ishockey med plats för finaler och stora konserter.']
    ],
    regionstad: [
      ['people', 'Staden är nu en regionstad, och marken räcker längre.'],
      ['cat_civic', 'Stadsmuseet ger kultur, höjer utbildningsnivån och lockar nya invånare.']
    ],
    storstad: [
      ['star', 'Grattis! Staden är en storstad – den högsta milstolpen.'],
      ['cat_civic', 'Regeringspalatset är stadens pampigaste byggnad. Det höjer trivseln och ökar inflyttningen.']
    ]
  };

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
    /** Nästa milstolpe som ger rätt att äga fler marksektorer än i dag. */
    nextLandMilestone(sim) {
      const max = this.maxSectors(sim);
      return BM.MILESTONES.find((m) => sim.milestones.indexOf(m.id) < 0 && m.sectors > max) || null;
    },
    /** Hur många fler sektorer staden får köpa just nu. */
    landLeft(sim) {
      return Math.max(0, this.maxSectors(sim) - sim.world.ownedCount());
    },
    /** Milstolpen som låser upp en funktion (t.ex. stadsdelar). */
    featureMilestone(f) {
      return BM.MILESTONES.find((m) => m.features && m.features.indexOf(f) >= 0) || null;
    },
    featureUnlocked(sim, f) {
      // Städer från äldre versioner som redan har ändrat sina skatter behåller den rätten
      if (f === 'taxes' && sim.flags.taxesUnlocked) return true;
      const m = this.featureMilestone(f);
      return !m || sim.milestones.indexOf(m.id) >= 0;
    },
    /** Text när en funktion är låst. */
    featureLockText(f) {
      const m = this.featureMilestone(f);
      return BM.FEATURES[f].name + ' låses upp vid milstolpen ' + m.name + ' (' + this.reqText(m) + ').';
    },
    /** Allt en milstolpe låser upp: byggnader och funktioner, med namn och ikonnyckel. */
    unlockItems(m) {
      const out = m.unlocks.map((t) => ({ name: BM.BUILDINGS[t].name, icon: t }));
      for (const f of m.features || []) out.push({ name: BM.FEATURES[f].name, icon: BM.FEATURES[f].icon, feature: true });
      return out;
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
