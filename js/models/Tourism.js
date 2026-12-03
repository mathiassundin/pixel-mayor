/* Borgmästaren – turism: sevärdheter lockar besökare, hotellen ger dem bäddar och turisterna handlar i staden (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * perAttract: besökare per månad för varje poäng av lockelse.
   * stay: andel av turisterna som vill sova över (bas + mer ju mer staden har att erbjuda, högst max).
   * nights: genomsnittligt antal nätter per turist som sover över. fill: högsta beläggning i hotellen.
   * spendGuest/spendDay: vad en turist som sover över respektive en dagsbesökare handlar för i butikerna (kr).
   * shopShare: andel av turisternas inköp som blir skatteintäkt, gånger butiksskatten i procent.
   * dayBack: andel av dem som inte får någon bädd som kommer över dagen i stället.
   * family: besökare per invånare som hälsar på släkt och vänner (bor hos dem och behöver ingen bädd).
   * stars: besökare per månad för 1–5 stjärnor.
   * same: hur mycket en sevärdhet av samma sort lockar när staden redan har en (andra och tredje). Därefter avtar det mer.
   * season: hur många som reser per årstid. map: naturens lockelse per karttyp.
   * eventStay: andel av evenemangsbesökarna utifrån som vill sova över.
   * comDemand: högsta tillskottet till efterfrågan på butiker. crime: högsta ökningen av brottsligheten.
   */
  BM.TOURISM = {
    perAttract: 20,
    stay: 0.3,
    stayMax: 0.6,
    nights: 2.2,
    fill: 0.92,
    spendGuest: 40,
    spendDay: 10,
    shopShare: 0.5,
    dayBack: 0.4,
    family: 0.03,
    stars: [100, 400, 1000, 2500, 5000],
    same: [1, 0.6, 0.35],
    season: { spring: 1, summer: 1.25, autumn: 0.85, winter: 0.75 },
    map: { river: 5, plains: 2, archipelago: 10, coast: 10 },
    eventStay: 0.4,
    comDemand: 0.25,
    crime: 0.15,
    marketMax: 0.3,
    // Hur fullt campingen är per årstid
    camping: { spring: 0.5, summer: 1, autumn: 0.4, winter: 0.15 }
  };

  const STAR_NAMES = ['Inga turister ännu', 'Lite turism', 'Känt i regionen', 'Populärt resmål', 'Turistmagnet', 'Världsberömt'];

  BM.Tourism = {
    STAR_NAMES: STAR_NAMES,

    create() {
      return { eventV: 0, buzz: { happy: 0, days: 0 }, trade: { com: 0, days: 0 }, hist: [], stars: 0 };
    },

    normalize(d) {
      const t = this.create();
      if (!d || typeof d !== 'object') return t;
      t.eventV = Math.max(0, +d.eventV || 0);
      if (d.buzz) t.buzz = { happy: Math.max(0, +d.buzz.happy || 0), days: Math.max(0, d.buzz.days | 0) };
      if (d.trade) t.trade = { com: Math.max(0, +d.trade.com || 0), days: Math.max(0, d.trade.days | 0) };
      if (Array.isArray(d.hist)) t.hist = d.hist.filter((h) => h && typeof h.v === 'number').slice(-12);
      t.stars = BM.clamp(d.stars | 0, 0, 5);
      return t;
    },

    serialize(t) {
      return JSON.parse(JSON.stringify(t));
    },

    empty() {
      return { on: false, attract: 0, nature: 0, appeal: 0, market: 0, visitors: 0, guests: 0, day: 0, family: 0, nights: 0, beds: 0, bedNights: 0, occupancy: 0, bedsUsed: 0, bedsNeeded: 0, full: false, lost: 0, spend: 0, stars: 0, sources: [], events: 0 };
    },

    /** Är turismen upplåst? */
    on(sim) {
      return BM.Milestones.featureUnlocked(sim, 'tourism');
    },

    /** Hur väl en byggnad fungerar som turistmål just nu (0–1): el, vatten och årstid. */
    eff(sim, b) {
      const def = BM.BUILDINGS[b.type];
      if (b.constr > 0) return 0;
      if (def.service) return Math.min(1, BM.Services.providerEff(sim, b));
      let e = 1;
      if (def.powerUse && !b.powered) e *= 0.3;
      if (def.water && !b.watered) e *= 0.75;
      return e;
    },

    /** Extra lockelse av läget: berg i närheten, vatten intill eller en kustkarta. */
    placeBonus(sim, b) {
      const t = BM.BUILDINGS[b.type].tour || {};
      const w = sim.world;
      let add = 0;
      if (t.mountain && this._near(w, b, 6, (k) => w.terrain[k] === BM.C.TERRAIN.MOUNTAIN)) add += t.mountain;
      if (t.shore && w.waterAdjacent(b.x, b.y, b.w, b.h)) add += t.shore;
      if (t.coast && (sim.mapType === 'coast' || sim.mapType === 'archipelago')) add += t.coast;
      return add;
    },

    /** Finns en ruta inom r rutor från byggnaden som uppfyller test? */
    _near(w, b, r, test) {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(w.size - 1, Math.ceil(cy + r)); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w.size - 1, Math.ceil(cx + r)); x++) {
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r) continue;
          if (test(w.idx(x, y))) return true;
        }
      return false;
    },

    /** Naturens lockelse: karttypen och berg på stadens egen mark. */
    nature(sim) {
      const w = sim.world;
      let mtn = 0;
      for (let i = 0; i < w.n; i++) if (w.terrain[i] === BM.C.TERRAIN.MOUNTAIN && w.isOwned(i % w.size, (i / w.size) | 0)) mtn++;
      return (BM.TOURISM.map[sim.mapType] || 0) + Math.min(8, Math.floor(mtn / 25));
    },

    /** Hur mycket en byggnad lockar just nu, före avtagande för flera av samma sort. */
    attractOf(sim, b) {
      const def = BM.BUILDINGS[b.type];
      const t = def.tour;
      if (!t || !(t.attract || t.mountain || t.shore || t.coast) || b.constr > 0) return 0;
      let a = ((t.attract || 0) + this.placeBonus(sim, b)) * this.eff(sim, b);
      // En arena eller scen med gott rykte lockar mer
      if (def.venue && b.rep) a += (b.rep / 100) * 3;
      // Observatoriet syns bäst långt från stadens ljus
      if (def.research === 'obs' && BM.Research) a *= BM.Research.darkness(sim, b);
      return a;
    },

    /** Andel av vad en bädd används per årstid (campingen är mest full på sommaren). */
    bedFactor(sim, b) {
      const t = BM.BUILDINGS[b.type].tour;
      return t.seasonal ? BM.TOURISM.camping[sim.season.id] : 1;
    },

    /** Räknar ut turismen just nu. Lagras i sim.stats.tourism. */
    compute(sim) {
      const T = BM.TOURISM;
      const s = sim.stats;
      const out = this.empty();
      if (!this.on(sim)) {
        s.tourism = out;
        return out;
      }
      out.on = true;
      const seen = {};
      let A = 0;
      let market = 0;
      let beds = 0;
      const src = {};
      for (const b of sim.world.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        const t = def.tour;
        if (!t || b.constr > 0) continue;
        if (t.beds) beds += t.beds * this.bedFactor(sim, b) * this.eff(sim, b);
        if (t.market) market += t.market * this.eff(sim, b);
        const raw = this.attractOf(sim, b);
        if (raw <= 0) continue;
        const n = seen[b.type] || 0;
        seen[b.type] = n + 1;
        // Flera av samma sort lockar allt mindre: hela 1, sedan 0,6 och 0,35, och därefter 30 % mindre för varje ny
        const a = raw * (n < T.same.length ? T.same[n] : T.same[T.same.length - 1] * Math.pow(0.7, n - T.same.length + 1));
        A += a;
        const e = src[b.type] || (src[b.type] = { type: b.type, name: def.name, n: 0, attract: 0 });
        e.n++;
        e.attract += a;
      }
      const nature = this.nature(sim);
      const science = BM.Research ? BM.Research.fx(sim, 'tourism') : 0;
      A += nature + science;
      market = Math.min(T.marketMax, market);
      // Trivsel, trygghet och ren luft gör staden mer lockande
      const crime = s.crime || 0;
      const air = BM.Newspaper && s.population > 0 ? BM.Newspaper._badAir(sim) : 0;
      const appeal = BM.clamp(0.45 + ((s.population > 0 ? s.happiness : 60) / 100) * 0.55 - crime * 1.5 - air * 0.6, 0.3, 1.2) * (1 + market);
      const fee = BM.FEE_KEYS.find((f) => f.key === 'tourism');
      const p = BM.feePressure(sim.taxes.fees.tourism, fee);
      const feeF = p > 0 ? 1 - 0.35 * p : 1 + 0.08 * Math.min(1, -p);
      const season = T.season[sim.season.id] || 1;
      const ev = sim.tourism.eventV || 0;
      const trips = A * T.perAttract * appeal * season * feeF;
      const family = (s.population || 0) * T.family;
      // Turisterna som vill sova över konkurrerar om bäddarna
      const stay = Math.min(T.stayMax, T.stay + A / 300);
      const want = trips * stay + ev * T.eventStay;
      const bedNights = beds * 30 * T.fill;
      const guests = Math.min(want, bedNights / T.nights);
      const lost = want - guests;
      const day = trips * (1 - stay) + ev * (1 - T.eventStay) + lost * T.dayBack;
      const nights = guests * T.nights;
      // Gästerna fördelas på hotellen efter antal bäddar (turisternas bilar utgår därifrån)
      for (const b of sim.world.buildings.values()) {
        const t = BM.BUILDINGS[b.type].tour;
        if (!t || !t.beds) continue;
        // Öppna bäddar just nu, och hur många av dem som är belagda en vanlig natt
        b.bedsOpen = b.constr === 0 ? Math.round(t.beds * this.bedFactor(sim, b) * this.eff(sim, b)) : 0;
        b.guests = beds > 0 && b.constr === 0 ? Math.round((guests * t.beds * this.bedFactor(sim, b) * this.eff(sim, b)) / beds) : 0;
        b.bedsUsed = Math.min(b.bedsOpen, Math.round((b.guests * T.nights) / 30));
      }
      out.attract = A;
      out.nature = nature;
      out.science = science;
      out.appeal = appeal;
      out.market = market;
      out.guests = Math.round(guests);
      out.day = Math.round(day);
      out.family = Math.round(family);
      out.visitors = Math.round(guests + day + family);
      out.events = Math.round(ev);
      out.nights = Math.round(nights);
      out.beds = Math.round(beds);
      out.bedNights = Math.round(bedNights);
      out.occupancy = bedNights > 0 ? Math.min(1, nights / bedNights) : 0;
      // Belagda bäddar en vanlig natt, och hur många bäddar som skulle behövas för alla som vill sova över
      out.bedsUsed = Math.min(out.beds, Math.round(nights / 30));
      out.bedsNeeded = Math.ceil((want * T.nights) / (30 * T.fill));
      out.full = want > guests + 0.5;
      out.lost = Math.round(lost * (1 - T.dayBack));
      out.spend = Math.round(guests * T.spendGuest + day * T.spendDay);
      out.wantStay = Math.round(want);
      out.stars = this.starsFor(out.visitors);
      out.sources = Object.values(src).sort((a, b) => b.attract - a.attract);
      s.tourism = out;
      return out;
    },

    starsFor(visitors) {
      let n = 0;
      for (const v of BM.TOURISM.stars) if (visitors >= v) n++;
      return n;
    },

    /** Månadens intäkter från turismen: turistskatt på hotellnätterna och skatt på turisternas inköp. */
    income(sim) {
      const t = sim.stats.tourism;
      if (!t || !t.on) return { hotel: 0, shop: 0 };
      return {
        hotel: t.nights * sim.taxes.fees.tourism,
        shop: (t.spend * BM.TOURISM.shopShare * sim.taxes.global.commercial) / 100
      };
    },

    /** Turisterna handlar: efterfrågan på butiker ökar, och mässor ger extra affärer en tid. */
    comDemand(sim) {
      const t = sim.stats.tourism;
      if (!t || !t.on) return 0;
      const pop = sim.stats.population || 0;
      const base = Math.min(BM.TOURISM.comDemand, ((t.guests + t.day * 0.3) / (pop * 0.22 + 50)) * 0.25);
      return base + (sim.tourism.trade.days > 0 ? sim.tourism.trade.com : 0);
    },

    /** Många turister i förhållande till invånarna ger lite mer brottslighet (ficktjuvar och fylla). */
    crimeFactor(sim) {
      const t = sim.stats.tourism;
      if (!t || !t.on) return 1;
      return 1 + Math.min(BM.TOURISM.crime, ((t.guests + t.day) / Math.max(100, sim.stats.population || 0)) * 0.03);
    },

    /** Evenemangens feststämning och stadens rykte som resmål (läggs till stadsbyggnadernas effekter). */
    addCivic(sim, out) {
      const t = sim.tourism;
      if (t.buzz.days > 0) out.happy += t.buzz.happy * Math.min(1, t.buzz.days / 10);
      const st = sim.stats.tourism;
      if (st && st.on) out.move += st.stars * 0.02;
    },

    /** Turister från ett evenemang räknas med i månadens turism. */
    addEventVisitors(sim, n) {
      sim.tourism.eventV += Math.max(0, n);
    },

    /** Feststämning efter ett evenemang. Det största evenemanget den senaste tiden gäller. */
    addBuzz(sim, happy, days) {
      const b = sim.tourism.buzz;
      if (happy >= b.happy * Math.min(1, b.days / 10)) {
        b.happy = happy;
        b.days = days;
      }
    },

    /** Mässor ger affärer åt butikerna en tid. */
    addTrade(sim, com, days) {
      const t = sim.tourism.trade;
      t.com = Math.max(t.days > 0 ? t.com : 0, com);
      t.days = Math.max(t.days, days);
    },

    daily(sim) {
      const t = sim.tourism;
      if (t.buzz.days > 0) t.buzz.days--;
      if (t.trade.days > 0) t.trade.days--;
    },

    /** Månadsskifte: historik, nya stjärnor och nollställning av månadens evenemangsbesökare. */
    monthly(sim) {
      const st = this.compute(sim);
      const t = sim.tourism;
      if (!st.on) return;
      const inc = this.income(sim);
      t.hist.push({ m: sim.date.month, y: sim.date.year, v: st.visitors, g: st.guests, i: Math.round(inc.hotel + inc.shop) });
      while (t.hist.length > 12) t.hist.shift();
      if (st.stars !== t.stars) {
        const up = st.stars > t.stars;
        const text = up
          ? 'Turismen växer! ' + sim.cityName + ' har nu ' + st.stars + (st.stars === 1 ? ' stjärna' : ' stjärnor') + ' som resmål – ' + STAR_NAMES[st.stars].toLowerCase() + '. ' + BM.formatNumber(st.visitors) + ' besökare förra månaden.'
          : 'Turismen minskar: ' + sim.cityName + ' har nu ' + st.stars + (st.stars === 1 ? ' stjärna' : ' stjärnor') + ' som resmål. Fler sevärdheter, högre trivsel och lägre turistskatt lockar fler.';
        sim.notify('tourism', text);
        if (BM.Newspaper) BM.Newspaper.note(sim, { kind: 'tourism', pri: up ? 46 : 30, h: up ? 'Turisterna strömmar till ' + sim.cityName : 'Färre turister i ' + sim.cityName, t: up ? 'Staden har nu ' + st.stars + ' av 5 stjärnor som resmål. ' + (st.guests ? BM.formatNumber(st.guests) + ' turister sov över på stadens hotell och campingar förra månaden.' : 'Men utan hotell åker de flesta hem samma dag.') : 'Besöksnäringen oroar sig. ”Vi behöver fler sevärdheter”, säger turistbyrån.', icon: 'cat_tourism' });
        sim.emit('tourismStars', { stars: st.stars, up: up });
        t.stars = st.stars;
      }
      // Turister som inte fick någon bädd: tips, högst en gång i kvartalet
      if (st.lost > 150 && st.lost > st.guests * 0.5 && sim.cooldowns.tourism === 0) {
        sim.notify('tourism', BM.formatNumber(st.lost) + ' turister ville sova över men hittade ingen ledig bädd och åkte vidare. Bygg hotell eller camping under Turism & evenemang.');
        sim.cooldowns.tourism = 90;
      }
      t.eventV = 0;
    }
  };
})();
