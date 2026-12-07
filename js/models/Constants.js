/* Borgmästaren – globala konstanter (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  BM.C = {
    GAME_ID: 'borgmastaren',
    SAVE_VERSION: 8,
    SAVE_KEY: 'borgmastaren_saves_v1',
    SETTINGS_KEY: 'borgmastaren_settings_v1',
    MAX_SLOTS: 3,

    // Isometrisk rutstorlek i "konstpixlar"
    TW: 32,
    TH: 16,
    HW: 16,
    HH: 8,
    ORIGIN_Y: 64,

    // Marksektorns sida i rutor för nya kartor. Äldre kartor (64, 96 och 128 rutor) har sektorer på 32 rutor.
    SECTOR: 36,

    // Simulering
    TICKS_PER_SEC: 10,
    TICKS_PER_DAY: 20, // 2 s per speldag vid 1x, alltså en minut per månad
    DAYS_PER_MONTH: 30,
    START_CASH: 50000, // räcker till vägar, el, vatten och de första kvarteren – sedan får skatterna bära staden
    AUTOSAVE_MS: 60000,

    // MOUNTAIN: berg, där inget går att bygga
    TERRAIN: { GRASS: 0, WATER: 1, SAND: 2, FOREST: 3, MOUNTAIN: 4 },
    ROAD: { NONE: 0, GRAVEL: 1, ASPHALT: 2, AVENUE: 3 },

    MONTHS: ['Jan', 'Feb', 'Mar', 'Apr', 'Maj', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'],
    MONTHS_LONG: ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'],

    // mountains: om kartan har berg (där inget går att bygga)
    MAP_TYPES: [
      {
        id: 'river',
        name: 'Floddalen',
        desc: 'En bred flod slingrar sig genom en dal med berg – idealisk för broar, vattenpumpar och vattenkraftverk.',
        windBonus: 1.0,
        mountains: true
      },
      {
        id: 'plains',
        name: 'Gröna slätter',
        desc: 'Öppet, lättbyggt landskap med mindre dammar och skogsdungar, utan berg. Nybörjarvänlig.',
        windBonus: 1.0,
        mountains: false
      },
      {
        id: 'archipelago',
        name: 'Skärgård & Öar',
        desc: 'Flera öar åtskilda av vatten som kräver broar och underjordiska vattenrör mellan öarna. Inga berg.',
        windBonus: 1.1,
        mountains: false
      },
      {
        id: 'coast',
        name: 'Kust & Blåst',
        desc: 'Kuststad med strandlinje, berg i inlandet och extra hög verkningsgrad (+50 %) för vindkraftverk.',
        windBonus: 1.5,
        mountains: true
      }
    ],

    MAP_SIZES: [
      { size: 72, label: 'Liten (72×72)', sectors: 2 },
      { size: 108, label: 'Mellan (108×108)', sectors: 3 },
      { size: 144, label: 'Stor (144×144)', sectors: 4 }
    ],
    // Kartstorlekar från tidigare versioner, som fortfarande går att ladda
    LEGACY_SIZES: [64, 96, 128],

    // Stadsdelar (zoner)
    MAX_DISTRICTS: 8,
    DISTRICT_NAMES: ['Centrum', 'Norrmalm', 'Söderby', 'Östermalm', 'Västerstad', 'Sjöstaden', 'Ekhagen', 'Björkdalen', 'Hamnområdet', 'Gamla stan', 'Kvarnbacken', 'Solberga', 'Lindhöjden', 'Strandängen'],
    DISTRICT_COLORS: ['#ff8a3d', '#3dc7ff', '#c06bff', '#ffd23f', '#ff5d8f', '#4be08a', '#8f9bff', '#ffb3a0'],
    PROFILES: [
      { id: 'free', name: 'Fri utveckling', desc: 'Husen utvecklas fritt efter omgivning och skatt, upp till flerbostadshus.' },
      { id: 'dense', name: 'Tät stadsbebyggelse', desc: 'Tillåter höghus och flerbostadshus – med stenstadshus, skyskrapor och gallerior. Snabbare tillväxt men något trängre. Höghusen kräver asfalt eller allé.' },
      { id: 'suburb', name: 'Småhus & villaförort', desc: 'Begränsar höjden till stugor, villor och radhus – med poolvillor, kedjehus och närbutiker. Lugnt och trivsamt.' },
      { id: 'green', name: 'Miljöprofil / grön zon', desc: 'Halverade utsläpp och högre krav på ren luft och grönska. Ingen tung industri. Husen byggs i trä med solceller och gröna tak.' }
    ],

    NAME_PREFIX: ['Ek', 'Björk', 'Gran', 'Lind', 'Sjö', 'Älv', 'Berg', 'Hag', 'Asp', 'Rönn', 'Tall', 'Ström', 'Sol', 'Vik', 'Dal', 'Kvarn', 'Hassel', 'Al', 'Sten', 'Lönn', 'Ljung', 'Mo', 'Ås', 'Bäck', 'Hjort', 'Örn', 'Svan', 'Fur'],
    NAME_SUFFIX: ['backen', 'vik', 'åsen', 'holm', 'stad', 'by', 'berga', 'hamn', 'sund', 'torp', 'köping', 'näs', 'dal', 'fors', 'lunda', 'ryd', 'hult', 'vall', 'ängen', 'tuna', 'sjö', 'måla', 'boda', 'mark']
  };

  BM.mapTypeById = function (id) {
    return BM.C.MAP_TYPES.find((m) => m.id === id) || BM.C.MAP_TYPES[0];
  };

  BM.profileById = function (id) {
    return BM.C.PROFILES.find((p) => p.id === id) || BM.C.PROFILES[0];
  };

  /**
   * En stadsdels planering: en bebyggelsetyp (d.profile: fri, tät eller småhus, som utesluter varandra)
   * och en miljöprofil (d.green) som går att kombinera med vilken bebyggelsetyp som helst.
   */
  BM.HEIGHT_PROFILES = ['free', 'dense', 'suburb'];
  BM.districtPlan = function (d) {
    const base = BM.profileById(BM.HEIGHT_PROFILES.indexOf(d.profile) >= 0 ? d.profile : 'free');
    const green = BM.profileById('green');
    if (!d.green) return { name: base.name, short: base.name, desc: base.desc };
    if (base.id === 'free') return { name: green.name, short: 'Miljöprofil', desc: green.desc };
    return { name: base.name + ' + miljöprofil', short: base.name + ' + miljö', desc: base.desc + ' ' + green.desc };
  };

  BM.SEASONS = {
    spring: { id: 'spring', name: 'Vår' },
    summer: { id: 'summer', name: 'Sommar' },
    autumn: { id: 'autumn', name: 'Höst' },
    winter: { id: 'winter', name: 'Vinter' }
  };

  BM.seasonOf = function (month) {
    if (month >= 2 && month <= 4) return BM.SEASONS.spring;
    if (month >= 5 && month <= 7) return BM.SEASONS.summer;
    if (month >= 8 && month <= 10) return BM.SEASONS.autumn;
    return BM.SEASONS.winter;
  };

  BM.randomCityName = function (rnd) {
    const r = rnd || Math.random;
    const C = BM.C;
    let name = C.NAME_PREFIX[Math.floor(r() * C.NAME_PREFIX.length)] + C.NAME_SUFFIX[Math.floor(r() * C.NAME_SUFFIX.length)];
    // Undvik dubbla bokstäver som "Sjösjö"
    name = name.replace(/sjösjö/i, 'Sjövik');
    return name.charAt(0).toUpperCase() + name.slice(1);
  };

  BM.formatMoney = function (n) {
    const neg = n < 0;
    const s = Math.round(Math.abs(n))
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '−' : '') + s + ' kr';
  };

  BM.formatNumber = function (n) {
    return Math.round(n)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  };

  /** Lista i löpande text, t.ex. "gymnasium, universitet och 2 500 invånare". */
  BM.listText = function (items) {
    return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' och ' + items[items.length - 1];
  };

  BM.clamp = function (v, a, b) {
    return v < a ? a : v > b ? b : v;
  };
})();
