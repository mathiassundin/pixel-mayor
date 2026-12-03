/* Borgmästaren – evenemang på arenor, scener och i hallar: matcher, konserter, festivaler och mässor (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Evenemangen som spelaren kan boka (byggnadens def.venue.events säger var).
   * cost = vad kommunen betalar när evenemanget bokas. prep = dagar av förberedelser. days = hur många dagar det pågår.
   * pull = hur mycket det lockar folk utifrån. local = andel av invånarna som vill gå.
   * share = kommunens andel av biljettintäkten per besökare (kr). Biljetterna täcker ungefär kostnaden när det är
   *   fullt – vinsten är turisterna som handlar och sover över, feststämningen och arenans rykte. happy = feststämning (trivsel) efteråt.
   * rep = hur mycket arenans rykte ökar när det är fullsatt. rest = dagar innan samma evenemang kan bokas igen.
   * months: månaderna (0 = januari) då evenemanget kan hållas. minRep: rykte som krävs. trade: extra efterfrågan på butiker.
   */
  BM.VENUE_EVENTS = {
    match: { id: 'match', name: 'Hemmamatch', icon: 'ball', cost: 2000, prep: 7, days: 1, pull: 1, local: 0.3, share: 1, happy: 1, rep: 3, rest: 14, desc: 'Hemmalaget tar emot ett lag från grannstaden.' },
    final: { id: 'final', name: 'Slutspel & final', icon: 'star', cost: 8000, prep: 21, days: 2, pull: 3, local: 0.45, share: 2.5, happy: 3, rep: 8, rest: 120, minRep: 40, desc: 'Avgörande matcher inför fulla läktare. Kräver att arenan har ett gott rykte.' },
    konsert: { id: 'konsert', name: 'Konsert', icon: 'note', cost: 4500, prep: 14, days: 1, pull: 2.2, local: 0.22, share: 2.2, happy: 2, rep: 5, rest: 30, desc: 'Ett känt band på turné kommer till staden.' },
    festival: { id: 'festival', name: 'Musikfestival', icon: 'note', cost: 15000, prep: 30, days: 3, pull: 5, local: 0.35, share: 2.5, happy: 4, rep: 10, rest: 300, months: [5, 6, 7], desc: 'Tre dagar med musik från morgon till kväll. Bara på sommaren (juni–augusti).' },
    teater: { id: 'teater', name: 'Teater & opera', icon: 'mask', cost: 3000, prep: 14, days: 2, pull: 1.2, local: 0.18, share: 2, happy: 2, rep: 4, rest: 30, desc: 'En uppsättning som recensenterna redan pratar om.' },
    massa: { id: 'massa', name: 'Mässa', icon: 'ticket', cost: 5000, prep: 21, days: 3, pull: 2.5, local: 0.12, share: 2, happy: 0, rep: 5, rest: 60, trade: 0.15, desc: 'Företag från hela landet ställer ut. Butikerna i staden får extra affärer en månad.' },
    gala: { id: 'gala', name: 'Friidrottsgala', icon: 'star', cost: 3000, prep: 14, days: 1, pull: 1.6, local: 0.25, share: 1.5, happy: 2, rep: 5, rest: 45, desc: 'Landets snabbaste löpare och högsta hoppare tävlar.' },
    simtavling: { id: 'simtavling', name: 'Simtävling', icon: 'drop', cost: 1200, prep: 7, days: 1, pull: 0.8, local: 0.15, share: 1.5, happy: 1, rep: 3, rest: 21, desc: 'Simklubbar från hela regionen tävlar i bassängen.' },
    isshow: { id: 'isshow', name: 'Isshow', icon: 'snow', cost: 3500, prep: 14, days: 2, pull: 1.6, local: 0.25, share: 2, happy: 2, rep: 5, rest: 45, desc: 'Konståkare och ljusshow på isen – populärt hos barnfamiljer.' }
  };

  /**
   * outside: besökare utifrån per poäng av dragningskraft, före rykte och stjärnor.
   * startRep: arenans rykte när den är ny (0–100). rain: andel av publiken som kommer när det regnar eller snöar utomhus.
   * outdoorSeason: hur många som går på evenemang utomhus per årstid. gap: dagar mellan två evenemang i samma byggnad.
   */
  BM.VENUE = {
    outside: 260,
    startRep: 20,
    rain: 0.6,
    outdoorSeason: { spring: 0.9, summer: 1.1, autumn: 0.85, winter: 0.6 },
    gap: 5,
    luck: [0.88, 1.08]
  };

  const WINTER = [11, 0, 1];
  /** Byggnadernas namn i bestämd form ("konserten på konserthuset"). */
  const THE = { football: 'fotbollsarenan', hockey: 'ishockeyarenan', tennis: 'friidrottsarenan', simhall: 'simhallen', scen: 'friluftsscenen', konserthus: 'konserthuset', eventhall: 'evenemangshallen', storarena: 'storarenan', ishall: 'hockeyarenan' };
  const MONTH_RANGE = (ms) => BM.C.MONTHS_LONG[ms[0]] + '–' + BM.C.MONTHS_LONG[ms[ms.length - 1]];

  BM.Venues = {
    /** Evenemangen som kan bokas i en byggnad. */
    list(type) {
      const v = BM.BUILDINGS[type].venue;
      return v ? v.events.map((id) => BM.VENUE_EVENTS[id]) : [];
    },

    /** Byggnadens namn i bestämd form. */
    the(type) {
      return THE[type] || BM.BUILDINGS[type].name.toLowerCase();
    },

    isVenue(b) {
      return !!BM.BUILDINGS[b.type].venue;
    },

    rep(b) {
      return b.rep == null ? BM.VENUE.startRep : b.rep;
    },

    load(b, d) {
      if (!this.isVenue(b)) return;
      b.rep = d.rep != null ? BM.clamp(+d.rep || 0, 0, 100) : BM.VENUE.startRep;
      b.evN = Math.max(0, d.evN | 0);
      b.evWait = {};
      if (d.evWait && typeof d.evWait === 'object') for (const k in d.evWait) if (k === '_' || BM.VENUE_EVENTS[k]) b.evWait[k] = Math.max(0, d.evWait[k] | 0);
      const ev = d.ev;
      b.ev = ev && BM.VENUE_EVENTS[ev.id] && this.list(b.type).some((e) => e.id === ev.id) ? { id: ev.id, phase: ev.phase === 'live' ? 'live' : 'prep', days: Math.max(1, ev.days | 0), visitors: Math.max(0, ev.visitors | 0), rain: !!ev.rain, outside: Math.max(0, ev.outside | 0), want: Math.max(0, ev.want | 0) } : null;
      b.evLast = d.evLast && typeof d.evLast === 'object' ? Object.assign({}, d.evLast) : null;
    },

    save(b) {
      if (!this.isVenue(b)) return {};
      const out = { rep: Math.round(this.rep(b) * 10) / 10, evN: b.evN || 0 };
      if (b.evWait && Object.keys(b.evWait).length) out.evWait = Object.assign({}, b.evWait);
      if (b.ev) out.ev = Object.assign({}, b.ev);
      if (b.evLast) out.evLast = Object.assign({}, b.evLast);
      return out;
    },

    /** Är evenemanget utomhus i den här byggnaden? */
    outdoor(b) {
      return !!BM.BUILDINGS[b.type].venue.outdoor;
    },

    /** Varför ett evenemang inte kan bokas just nu, eller null om det går bra. */
    blocked(sim, b, id) {
      const def = BM.BUILDINGS[b.type];
      const E = BM.VENUE_EVENTS[id];
      if (!E || !def.venue || def.venue.events.indexOf(id) < 0) return 'Evenemanget kan inte hållas här.';
      if (b.constr > 0) return 'Vänta tills byggnaden är färdig.';
      if (b.ev) return b.ev.id === id ? 'Evenemanget är redan bokat.' : 'Ett annat evenemang är redan bokat.';
      if (def.powerUse && !b.powered) return 'Byggnaden saknar el.';
      if (BM.Events.activeAt(sim, b.id)) return 'Vänta tills händelsen i byggnaden är över.';
      const wait = b.evWait || {};
      if (wait[id] > 0) return 'Kan bokas igen om ' + wait[id] + (wait[id] === 1 ? ' dag.' : ' dagar.');
      if (wait._ > 0) return 'Byggnaden behöver vila ' + wait._ + (wait._ === 1 ? ' dag' : ' dagar') + ' mellan evenemangen.';
      if (E.minRep && this.rep(b) < E.minRep) return 'Kräver rykte ' + E.minRep + ' (nu ' + Math.round(this.rep(b)) + '). Håll fler evenemang först.';
      // Förberedelserna räknas in: evenemanget måste kunna hållas när det väl börjar
      const at = this._monthAt(sim, E.prep);
      if (E.months && E.months.indexOf(at) < 0) return 'Hålls bara ' + MONTH_RANGE(E.months) + '. Boka så att det börjar på sommaren.';
      if (def.venue.closedWinter && WINTER.indexOf(at) >= 0) return 'Friluftsscenen är stängd december–februari.';
      if (!sim.canAfford(E.cost)) return 'Inte tillräckligt med pengar i kassan.';
      return null;
    },

    /** Månaden om ett antal dagar. */
    _monthAt(sim, days) {
      const D = BM.C.DAYS_PER_MONTH;
      const d = sim.date.day - 1 + days;
      return (sim.date.month + Math.floor(d / D)) % 12;
    },

    /** Läget för ett evenemang i inforutan: 'busy', 'ready', 'poor' eller 'wait'. */
    state(sim, b, id) {
      if (b.ev && b.ev.id === id) return { id: 'busy', phase: b.ev.phase, days: b.ev.days };
      const reason = this.blocked(sim, b, id);
      if (!reason) return { id: 'ready' };
      const E = BM.VENUE_EVENTS[id];
      if (reason.indexOf('pengar') >= 0) return { id: 'poor', reason: reason, missing: Math.ceil(E.cost - sim.cash) };
      return { id: 'wait', reason: reason };
    },

    /** Hur många som förväntas komma: invånare som vill gå och besökare utifrån, begränsat av platserna. */
    expected(sim, b, id) {
      const E = BM.VENUE_EVENTS[id];
      const def = BM.BUILDINGS[b.type];
      const V = BM.VENUE;
      const st = sim.stats.tourism || {};
      const stars = st.on ? st.stars : 0;
      const appeal = st.on ? st.appeal || 0.8 : 0.8;
      const local = (sim.stats.population || 0) * E.local;
      let outside = V.outside * E.pull * (1 + stars * 0.4) * (0.5 + this.rep(b) / 100) * appeal;
      if (this.outdoor(b)) outside *= V.outdoorSeason[sim.season.id] || 1;
      const seats = def.venue.seats * E.days;
      const want = local + outside;
      const visitors = Math.min(want, seats);
      const outShare = want > 0 ? outside / want : 0;
      return { visitors: Math.round(visitors), seats: seats, want: Math.round(want), outside: Math.round(visitors * outShare), full: visitors >= seats * 0.98 };
    },

    /** Bokar ett evenemang. Kommunen betalar direkt och förberedelserna börjar. */
    start(sim, b, id) {
      if (this.blocked(sim, b, id)) return false;
      const E = BM.VENUE_EVENTS[id];
      sim.spend(E.cost);
      b.ev = { id: id, phase: 'prep', days: E.prep, visitors: 0, rain: false, outside: 0, want: 0 };
      sim.emit('venue', { b: b, phase: 'booked', E: E });
      return true;
    },

    /** Väder som stör ett evenemang utomhus. */
    _rainy(sim) {
      const t = BM.Weather.type(sim.weather);
      return !!t.precip && t.intensity >= 0.5;
    },

    /** En gång per dag: förberedelser, evenemangsdagar och vila mellan evenemangen. */
    daily(sim) {
      for (const b of sim.world.buildings.values()) {
        if (!BM.BUILDINGS[b.type].venue) continue;
        if (b.evWait) for (const k in b.evWait) if (b.evWait[k] > 0 && --b.evWait[k] <= 0) delete b.evWait[k];
        if (b.evGlow > 0) b.evGlow--;
        if (!b.ev) continue;
        if (b.constr > 0) continue;
        if (--b.ev.days > 0) continue;
        if (b.ev.phase === 'prep') this._open(sim, b);
        else this._finish(sim, b);
      }
    },

    /** Första evenemangsdagen: publiken kommer. Regn utomhus och strömavbrott minskar den. */
    _open(sim, b) {
      const E = BM.VENUE_EVENTS[b.ev.id];
      const V = BM.VENUE;
      const def = BM.BUILDINGS[b.type];
      const exp = this.expected(sim, b, E.id);
      const luck = V.luck[0] + sim.rnd2() * (V.luck[1] - V.luck[0]);
      let n = exp.visitors * luck;
      const rain = this.outdoor(b) && this._rainy(sim);
      if (rain) n *= V.rain;
      if (def.powerUse && !b.powered) n *= 0.5;
      n = Math.min(exp.seats, Math.round(n));
      b.ev.phase = 'live';
      b.ev.days = E.days;
      b.ev.visitors = n;
      b.ev.outside = Math.round(n * (exp.want > 0 ? exp.outside / Math.max(1, exp.visitors) : 0));
      b.ev.rain = rain;
      b.ev.want = Math.min(exp.seats, exp.visitors);
      const txt = E.name + ' på ' + this.the(b.type) + ' har börjat! ' + BM.formatNumber(n) + ' besökare' + (E.days > 1 ? ' under ' + E.days + ' dagar' : '') + '.' + (rain ? ' Regnet håller en del av publiken hemma.' : '');
      sim.notify('venue', txt, b.x, b.y);
      sim.emit('venue', { b: b, phase: 'live', E: E });
    },

    /** Evenemanget är slut: biljettintäkter, turister, feststämning och rykte. */
    _finish(sim, b) {
      const ev = b.ev;
      const E = BM.VENUE_EVENTS[ev.id];
      const def = BM.BUILDINGS[b.type];
      const seats = def.venue.seats * E.days;
      const fill = seats > 0 ? ev.visitors / seats : 0;
      const income = Math.round(ev.visitors * E.share);
      sim.cash += income;
      BM.Tourism.addEventVisitors(sim, ev.outside);
      if (E.happy) BM.Tourism.addBuzz(sim, E.happy * Math.min(1, 0.4 + fill), 30);
      if (E.trade) BM.Tourism.addTrade(sim, E.trade, 30);
      const before = this.rep(b);
      // Ryktet växer mest när det är fullt. Det sjunker bara när publiken uteblir (regn eller strömavbrott),
      // inte när arenan är stor för staden.
      const short = ev.want > 0 ? ev.visitors / Math.min(seats, ev.want) : 1;
      let gain = E.rep * Math.min(1, 0.3 + fill) * (ev.rain ? 0.5 : 1);
      if (short < 0.7) gain -= 3;
      b.rep = BM.clamp(before + gain, 0, 100);
      b.evN = (b.evN || 0) + 1;
      b.evWait = Object.assign(b.evWait || {}, { _: BM.VENUE.gap });
      b.evWait[E.id] = E.rest;
      b.evLast = { id: E.id, visitors: ev.visitors, income: income, rain: ev.rain, fill: Math.round(fill * 100), m: sim.date.month, y: sim.date.year };
      b.ev = null;
      // Fyrverkerierna fortsätter ett par dagar efteråt (efterfest), så att evenemanget hinner synas på kartan
      b.evGlow = 2;
      const full = fill >= 0.95;
      const verdict = full ? 'Fullsatt!' : short < 0.7 ? 'Publiken uteblev – ryktet tog skada.' : fill >= 0.6 ? 'Bra uppslutning.' : 'Många platser stod tomma. Fler turister och ett bättre rykte fyller dem.';
      const text = E.name + ' på ' + this.the(b.type) + ' är över. ' + BM.formatNumber(ev.visitors) + ' besökare (' + Math.round(fill * 100) + ' % av platserna). ' + verdict + ' Kommunens andel av biljetterna: ' + BM.formatMoney(income) + '.' + (ev.outside ? ' ' + BM.formatNumber(ev.outside) + ' kom utifrån och handlade i staden.' : '');
      sim.notify('venue', text, b.x, b.y);
      if (BM.Newspaper) {
        const area = BM.Areas.inName(sim, b.x, b.y);
        const head = full ? E.name + ' ' + area + ' blev en succé' : ev.rain ? 'Regnet störde ' + E.name.toLowerCase() + ' ' + area : short < 0.7 ? 'Tomma platser på ' + this.the(b.type) : E.name + ' lockade ' + BM.formatNumber(ev.visitors) + ' besökare';
        const body = (full ? '”Det var en fantastisk stämning”, säger en besökare. ' : '') + BM.formatNumber(ev.visitors) + ' personer kom till ' + this.the(b.type) + '.' + (ev.outside > 200 ? ' Hotellen och restaurangerna fick många gäster utifrån.' : '');
        BM.Newspaper.note(sim, { kind: 'venue', pri: 26 + Math.min(28, ev.visitors / 300) + (full ? 6 : 0), h: head, t: body, icon: E.icon, x: b.x, y: b.y });
      }
      sim.emit('venue', { b: b, phase: 'done', E: E, visitors: ev.visitors, income: income, fill: fill, rain: ev.rain });
    }
  };
})();
