/* Borgmästaren – lokaltidningen: ett nytt nummer varje månad om det som har hänt i staden (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const NAMES = ['Posten', 'Kuriren', 'Tidningen', 'Bladet', 'Allehanda', 'Nyheterna'];
  const KEEP = 8; // så många nummer som sparas

  const mi = (sim) => sim.date.year * 12 + sim.date.month;
  const pickOf = (rnd, list) => list[Math.floor(rnd() * list.length) % list.length];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  BM.Newspaper = {
    /** Tidningens namn, till exempel "Ekbacken-Kuriren". */
    title(sim) {
      let h = 0;
      for (const ch of sim.cityName) h = (h * 31 + ch.charCodeAt(0)) | 0;
      return sim.cityName + '-' + NAMES[Math.abs(h) % NAMES.length];
    },

    create() {
      return { no: 0, editions: [], unread: false, notes: [], recent: [], last: null };
    },

    normalize(d) {
      const p = this.create();
      if (!d || typeof d !== 'object') return p;
      p.no = Math.max(0, d.no | 0);
      if (Array.isArray(d.editions)) p.editions = d.editions.filter((e) => e && Array.isArray(e.articles)).slice(0, KEEP);
      p.unread = !!d.unread && p.editions.length > 0;
      if (Array.isArray(d.notes)) p.notes = d.notes.filter((n) => n && n.kind).slice(-40);
      if (Array.isArray(d.recent)) p.recent = d.recent.filter((r) => r && r.k).slice(-60);
      if (d.last && typeof d.last === 'object') p.last = Object.assign({}, d.last);
      return p;
    },

    serialize(p) {
      return JSON.parse(JSON.stringify(p));
    },

    /** Lyssnar på det som händer i staden. Anropas när simuleringen skapas. */
    attach(sim) {
      sim.on('event', (e) => {
        if (e.late) return;
        const ev = e.ev;
        const b = ev.bid ? sim.world.buildings.get(ev.bid) : ev.prod ? sim.world.buildings.get(ev.prod) : null;
        this._event(sim, ev.type, ev.x, ev.y, b, !!e.vehicle);
      });
      sim.on('eventResolved', (e) => {
        const ev = e.ev;
        if (ev.type === 'fire' && !e.timeout) this.note(sim, { kind: 'firesaved', x: ev.x, y: ev.y });
        if ((ev.type === 'leak' || ev.type === 'powerfault') && e.timeout) this.note(sim, { kind: 'contractor', sub: ev.type, x: ev.x, y: ev.y });
      });
      sim.on('burned', (e) => this.note(sim, { kind: 'burned', pri: 75, name: BM.buildingName(e.b), x: e.b.x, y: e.b.y }));
      sim.on('milestone', (m) => this.note(sim, { kind: 'milestone', pri: 90, name: m.name, grant: m.grant, unlocks: m.unlocks.slice(0, 4).map((t) => BM.BUILDINGS[t].name) }));
      sim.on('constructed', (b) => {
        const def = BM.BUILDINGS[b.type];
        if (def.growable || def.kind === 'farm' || def.kind === 'ruin' || def.cat === 'deco') return;
        this.note(sim, { kind: 'opened', pri: 25 + Math.min(30, (def.cost || 0) / 1000), name: def.name, type: b.type, x: b.x, y: b.y });
      });
    },

    /** Antecknar något som tidningen kan skriva om i nästa nummer. */
    note(sim, n) {
      const p = sim.paper;
      if (!p) return;
      n.m = mi(sim);
      p.notes.push(n);
      if (p.notes.length > 40) p.notes.shift();
    },

    _event(sim, type, x, y, b, helped) {
      const area = BM.Areas.name(sim, x, y);
      sim.paper.recent.push({ k: type, a: area, m: mi(sim) });
      this.note(sim, { kind: 'ev', type: type, area: area, x: x, y: y, name: b ? BM.buildingName(b) : '', helped: helped });
    },

    /* ---------------- Ett nytt nummer ---------------- */
    /** Sätter ihop månadens nummer. Anropas när månaden är slut. */
    publish(sim) {
      const p = sim.paper;
      // Tidningen börjar komma ut när de första invånarna har flyttat in
      if (sim.stats.population <= 0 && !p.notes.length) return null;
      const rnd = sim.rnd2;
      const s = sim.stats;
      const now = mi(sim);
      const city = sim.cityName;
      const arts = [];
      // kind: högst en artikel av varje sort per nummer, så att det inte blir två nästan likadana
      let kind = '';
      const add = (pri, h, t, icon, x, y) => arts.push({ pri: pri, h: cap(h), t: t, icon: icon || 'paper', x: x != null ? x : null, y: y != null ? y : null, kind: kind });
      const notes = p.notes;

      // Händelser grupperade per sort och plats
      const groups = {};
      for (const n of notes) {
        if (n.kind !== 'ev') continue;
        const key = n.type + '|' + n.area;
        (groups[key] = groups[key] || []).push(n);
      }
      const before = (type, area) => p.recent.filter((r) => r.k === type && r.a === area && r.m < now && r.m >= now - 3).length;
      const fireSaved = notes.filter((n) => n.kind === 'firesaved');
      let station = false;
      for (const b of sim.world.buildings.values()) if ((b.type === 'fire_s' || b.type === 'fire_l') && b.constr === 0) station = true;
      const noHelp = station ? 'Räddningstjänsten hann inte fram, och huset brann ned till grunden.' : 'Staden har ingen brandstation, så grannarna fick försöka släcka med hinkar. Huset brann ned till grunden.';
      const burned = notes.filter((n) => n.kind === 'burned');
      for (const key in groups) {
        const list = groups[key];
        const n0 = list[0];
        const area = n0.area;
        const inA = 'i ' + area;
        const count = list.length;
        kind = n0.type;
        const again = before(n0.type, area) > 0 || count > 1;
        if (n0.type === 'leak') {
          if (again) add(55 + count * 3, pickOf(rnd, ['Ännu en vattenläcka ' + inA + ' – var är borgmästaren?', 'Läckande rör igen ' + inA, cap(area) + ' tröttnar på vattenläckorna']), 'Det är inte första gången. ”Vi har fått koka vattnet och hämta i dunk”, säger en granne. Driftdepån kallar rören ”till åren komna”.', 'leak', n0.x, n0.y);
          else add(30, 'Vattenläcka ' + inA, n0.helped ? 'En servicebil från driftdepån ryckte ut och grävde upp gatan. Trycket i kranarna var lågt under några timmar.' : 'Ingen driftdepå nådde fram, och en dyr entreprenör fick laga läckan.', 'leak', n0.x, n0.y);
        } else if (n0.type === 'powerfault') {
          if (again) add(52 + count * 3, pickOf(rnd, ['Mörkt igen ' + inA + ' – nytt strömavbrott', 'Strömavbrotten fortsätter ' + inA]), '”Frysen har tinat två gånger den här månaden”, suckar en boende. Elnätet behöver ses över.', 'bolt_warn', n0.x, n0.y);
          else add(28, 'Strömavbrott ' + inA, 'Ett el-fel släckte lamporna en stund. ' + (n0.helped ? 'Driftdepåns servicebil var snabbt på plats.' : 'En entreprenör fick laga felet.'), 'bolt_warn', n0.x, n0.y);
        } else if (n0.type === 'crime') {
          if (count >= 3 || (again && count >= 2)) add(50 + count * 2, pickOf(rnd, ['Inbrottsvåg ' + inA, 'Tjuvarna härjar ' + inA]), count + ' inbrott på kort tid. ”Man vågar inte åka bort längre”, säger en orolig villaägare.', 'crime', n0.x, n0.y);
          else add(18, 'Inbrott ' + inA, n0.helped ? 'Polisen kom snabbt till platsen.' : 'Ingen polis fanns i närheten, och tjuven kom undan.', 'crime', n0.x, n0.y);
        } else if (n0.type === 'garbage') {
          add(again ? 34 : 16, again ? 'Soporna svämmar över ' + inA + ' – igen' : 'Det luktar ' + inA, 'Soptunnorna har inte tömts i tid, och kråkorna har haft fest.', 'trash', n0.x, n0.y);
        } else if (n0.type === 'medical') {
          add(8, 'Ambulansen ryckte ut ' + inA, n0.helped ? 'Den sjuka invånaren fick snabbt hjälp.' : 'Det dröjde innan hjälpen kom, och grannarna är upprörda.', 'health', n0.x, n0.y);
        } else if (n0.type === 'fire') {
          const gone = burned.find((x) => BM.Areas.name(sim, x.x, x.y) === area);
          const saved = fireSaved.find((x) => BM.Areas.name(sim, x.x, x.y) === area);
          if (gone) add(75, 'Brand ödelade ' + gone.name.toLowerCase() + ' ' + inA, noHelp + ' Ruinen står kvar som ett svart sår i kvarteret.', 'fire', gone.x, gone.y);
          else if (saved) add(42, 'Räddningstjänsten släckte branden ' + inA, 'Brandmännen var snabbt på plats och släckte branden i ' + (n0.name || 'huset').toLowerCase() + '. Ingen kom till skada.', 'fire', n0.x, n0.y);
          else add(40, 'Brand ' + inA, 'Det brann i ' + (n0.name || 'ett hus').toLowerCase() + '.', 'fire', n0.x, n0.y);
        }
      }
      kind = 'fire';
      for (const b of burned) if (!arts.some((a) => a.x === b.x && a.y === b.y)) add(70, 'Brand ödelade ' + b.name.toLowerCase() + ' ' + BM.Areas.inName(sim, b.x, b.y), noHelp, 'fire', b.x, b.y);

      // Milstolpar, invigningar, beslut, löften och val
      for (const n of notes) {
        kind = n.kind === 'decision' ? 'decision' + arts.length : n.kind;
        if (n.kind === 'milestone') add(n.pri, pickOf(rnd, [city + ' är nu en ' + n.name.toLowerCase() + '!', 'Historisk dag: ' + city + ' blir ' + n.name.toLowerCase()]), 'Staten delar ut ' + BM.formatMoney(n.grant) + ' i statsbidrag. ' + (n.unlocks.length ? 'Nu kan staden bygga bland annat ' + BM.listText(n.unlocks.map((u) => u.toLowerCase())) + '.' : ''), 'star');
        else if (n.kind === 'decision' || n.kind === 'promise' || n.kind === 'election' || n.kind === 'research' || n.kind === 'tourism') add(n.pri, n.h, n.t, n.icon, n.x, n.y);
        else if (n.kind === 'venue') {
          // Flera evenemang samma månad blir var sin artikel, men bara det största kommer högt upp
          kind = 'venue' + arts.length;
          add(n.pri, n.h, n.t, n.icon, n.x, n.y);
        }
      }
      kind = 'opened';
      const opened = notes.filter((n) => n.kind === 'opened').sort((a, b) => b.pri - a.pri);
      if (opened.length) {
        const o = opened[0];
        const more = opened.slice(1, 4).map((x) => x.name.toLowerCase());
        add(o.pri, pickOf(rnd, ['Ny ' + o.name.toLowerCase() + ' invigd ' + BM.Areas.inName(sim, o.x, o.y), o.name + ' har öppnat ' + BM.Areas.inName(sim, o.x, o.y)]), 'Borgmästaren klippte bandet inför nyfikna invånare.' + (more.length ? ' Under månaden blev också ' + BM.listText(more) + ' klar' + (more.length > 1 ? 'a' : '') + '.' : ''), 'cat_civic', o.x, o.y);
      }

      // Statistik: ekonomi, skatter, trivsel, jobb och befolkning
      kind = '';
      const last = p.last;
      const lm = s.lastMonth || { income: 0, expense: 0 };
      const net = Math.round(lm.income - lm.expense);
      if (s.population > 0) {
        if (net < -300) add(net < -3000 ? 48 : 30, pickOf(rnd, ['Kommunen gick back ' + BM.formatMoney(-net), 'Underskott i kommunkassan', 'Pengarna rinner ut ur kommunkassan']), 'Förra månaden blev intäkterna ' + BM.formatMoney(lm.income) + ' och kostnaderna ' + BM.formatMoney(lm.expense) + '. Kassan är nu ' + BM.formatMoney(sim.cash) + '.', 'coin');
        else if (net > 2000 && rnd() < 0.5) add(14, 'Plus i kommunkassan', 'Staden gick med ' + BM.formatMoney(net) + ' i överskott förra månaden.', 'coin');
      }
      const taxRes = sim.taxes.global.residential;
      if (last && last.taxRes != null && taxRes !== last.taxRes) {
        if (taxRes > last.taxRes) add(50, pickOf(rnd, ['Borgmästaren höjer skatten', 'Dyrare att bo i ' + city]), 'Skatten för bostäder höjs från ' + last.taxRes + ' till ' + taxRes + ' %. ”Det märks i plånboken”, säger en pensionär på torget.', 'money');
        else add(44, pickOf(rnd, ['Skattesänkning i ' + city, 'Nu sänks skatten']), 'Skatten för bostäder sänks från ' + last.taxRes + ' till ' + taxRes + ' %. Invånarna jublar, men ekonomichefen ser bekymrad ut.', 'money');
      }
      if (last && last.happy != null && s.population > 50) {
        const d = Math.round(s.happiness - last.happy);
        if (d >= 4) add(26, pickOf(rnd, ['Trivseln ökar i ' + city, 'Allt fler trivs i ' + city]), 'Trivseln har ökat till ' + Math.round(s.happiness) + ' %.', 'smile');
        else if (d <= -4) add(36, pickOf(rnd, ['Missnöjet växer i ' + city, 'Invånarna allt mer missnöjda']), 'Trivseln har sjunkit till ' + Math.round(s.happiness) + ' %. Läs vad invånarna tycker under Invånare.', 'warn');
      }
      if (s.unemployment > 0.12 && s.population > 100) add(36, pickOf(rnd, ['Var finns jobben?', 'Arbetslösheten biter sig fast']), Math.round(s.unemployment * 100) + ' % av dem som kan arbeta saknar jobb. Fler butiker, kontor och industrier behövs.', 'coin');
      const marks = [100, 250, 500, 1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000];
      const crossed = last ? marks.filter((m) => last.pop < m && s.population >= m).pop() : null;
      if (crossed) add(38, city + ' passerar ' + BM.formatNumber(crossed) + ' invånare', 'Staden fortsätter växa. Nu bor ' + BM.formatNumber(s.population) + ' personer här.', 'people');
      if (s.snow && s.snow.share > 0.45 && s.snow.roads >= 20) add(34, pickOf(rnd, ['Snökaos på vägarna', 'Plogbilarna hinner inte med']), Math.round(s.snow.share * 100) + ' % av vägarna är täckta av snö, och bussarna är försenade.', 'snow');
      const air = this._badAir(sim);
      if (air > 0.25) add(30, pickOf(rnd, ['Smogvarning i ' + city, 'Luften är tung att andas']), Math.round(air * 100) + ' % av invånarna bor där luften är förorenad. Läkarna råder astmatiker att stanna inne.', 'cloud');

      // Fyll ut med vardagsnyheter om det har varit lugnt. Varje nyhet kräver att staden har det den handlar om.
      // Nyheter av samma sort blir en artikel, så det är de olika sorterna som räknas.
      const distinct = () => {
        const seen = new Set();
        let n = 0;
        for (const a of arts) {
          if (a.kind && seen.has(a.kind)) continue;
          if (a.kind) seen.add(a.kind);
          n++;
        }
        return n;
      };
      if (distinct() < 3) {
        const types = {};
        for (const b of sim.world.buildings.values()) if (b.constr === 0) types[b.type] = true;
        const has = (...t) => t.some((x) => types[x]);
        const pop = s.population || 0;
        const calm = [
          [true, city + ' i siffror', BM.formatNumber(pop) + ' invånare, ' + Math.round(s.happiness || 0) + ' % trivsel och ' + Math.round((s.education || 0) * 100) + ' % utbildningsnivå.', 'chart'],
          [true, 'Vädret: ' + BM.Weather.type(sim.weather).name.toLowerCase(), 'Meteorologerna lovar ' + sim.season.name.toLowerCase() + 'väder även nästa vecka.', BM.Weather.type(sim.weather).icon],
          [pop > 0, 'Grannar bjöd på kaffe', 'Ett kvarter ' + (pop > 400 ? 'i ' + city : 'i byn') + ' dukade upp långbord på gatan. ”Det borde vi göra oftare”, tycker arrangörerna.', 'smile'],
          [has('police_s', 'police_l'), 'Lugnt i ' + city, 'Det har varit en stilla månad. Polisen har mest delat ut reflexer.', 'crime'],
          [has('library'), 'Rekordmånga i biblioteket', 'Deckarna är mest utlånade, följda av kokböcker.', 'school'],
          [has('fire_s', 'fire_l'), 'Katt räddad ur träd', 'Brandkåren fick ryckning – för andra gången i år var det samma katt.', 'fire'],
          [has('fire_s', 'fire_l'), 'Öppet hus på brandstationen', 'Barnen fick provsitta brandbilen och spruta vatten på en låtsasbrand.', 'fire'],
          [has('preschool', 'primary', 'secondary'), 'Skolan firar med loppis', 'Eleverna samlade in pengar till en klassresa genom att sälja kakor och gamla leksaker.', 'school'],
          [has('park_s', 'park_l'), 'Picknick i parken', 'Det fina vädret lockade ut både barnfamiljer och pensionärer på gräsmattorna.', 'cat_leisure'],
          [has('football', 'hockey', 'tennis', 'storarena', 'ishall'), 'Hemmalaget vann igen', 'Publiken jublade när laget avgjorde i sista minuten.', 'smile'],
          [has('church'), 'Kyrkokören söker sångare', 'Kören behöver fler tenorer. ”Det räcker att man tycker om att sjunga”, säger körledaren.', 'smile'],
          [has('clinic', 'hospital'), 'Vårdcentralen tipsar', 'Glöm inte att tvätta händerna – förkylningarna går runt i ' + city + '.', 'health'],
          [has('koloni'), 'Rekordskörd i kolonilotterna', 'En odlare visade stolt upp en zucchini på nästan tre kilo.', 'cat_leisure'],
          [has('museum'), 'Ny utställning på museet', 'Stadsmuseet visar gamla vykort från ' + city + 's första år.', 'cat_civic'],
          [has('hotell', 'lyxhotell', 'camping'), 'Fullbokat i helgen', 'Hotellen i ' + city + ' rapporterar att turisterna gärna stannar en natt extra.', 'cat_tourism'],
          [has('djurpark'), 'Björnungar i djurparken', 'Två små björnungar har vaknat ur idet. Köerna ringlar sig långa.', 'cat_tourism'],
          [has('nojesfalt'), 'Ny åkattraktion på nöjesfältet', 'Den nya berg- och dalbanan är ”den snabbaste i regionen”, lovar nöjesfältet.', 'cat_tourism'],
          [has('observatorium'), 'Stjärnklart över ' + city, 'Observatoriet bjöd in till visning av Saturnus ringar. Kön ringlade sig ut på gatan.', 'telescope'],
          [has('forskningslab'), 'Forskare prisas', 'En ung forskare från ' + city + 's forskningslabb har fått ett internationellt pris.', 'flask'],
          [has('elderly'), 'Bingo på äldreboendet', 'De boende spelade bingo hela eftermiddagen. Vinsten blev en tårta.', 'smile']
        ].filter((c) => c[0]);
        while (distinct() < 3 && calm.length) {
          const c = calm.splice(Math.floor(rnd() * calm.length), 1)[0];
          add(1, c[1], c[2], c[3]);
        }
      }

      arts.sort((a, b) => b.pri - a.pri);
      const kinds = new Set();
      const chosen = [];
      for (const a of arts) {
        if (chosen.length >= 5) break;
        if (a.kind && kinds.has(a.kind)) continue;
        if (a.kind) kinds.add(a.kind);
        chosen.push(a);
      }

      // Insändare: invånarnas egna ord
      let letter = null;
      const cz = BM.Citizens.analyze(sim);
      const voices = cz.wishes.length && rnd() < 0.75 ? cz.wishes : cz.praise;
      if (voices.length) {
        const v = pickOf(rnd, voices);
        const home = this._randomHome(sim, rnd);
        letter = { q: v.quote, who: BM.Families.randomName(rnd, rnd() < 0.3 ? 'senior' : 'adult') + (home ? ', ' + BM.Areas.name(sim, home.x, home.y) : ''), good: !cz.wishes.includes(v) };
      }

      const ed = {
        no: ++p.no,
        month: sim.date.month,
        year: sim.date.year,
        articles: chosen.map((a) => ({ h: a.h, t: a.t, icon: a.icon, x: a.x, y: a.y })),
        // Stora nyheter (val, milstolpar, bränder, beslut) visas med en ruta när numret kommer ut
        big: !!chosen[0] && chosen[0].pri >= 40,
        letter: letter,
        weather: BM.Weather.label(sim.weather),
        family: (sim.follow && sim.follow.column) || sim._lastColumn || null
      };
      sim._lastColumn = null;
      p.editions.unshift(ed);
      if (p.editions.length > KEEP) p.editions.length = KEEP;
      p.unread = true;
      p.notes = [];
      p.recent = p.recent.filter((r) => r.m >= now - 3);
      p.last = { taxRes: taxRes, happy: s.happiness, pop: s.population };
      sim.emit('paper', ed);
      return ed;
    },

    /** Andel invånare som bor i förorenad luft. */
    _badAir(sim) {
      const w = sim.world;
      let all = 0;
      let bad = 0;
      for (const b of w.buildings.values()) {
        if (BM.BUILDINGS[b.type].kind !== 'res' || !b.occ) continue;
        all += b.occ;
        if ((w.pollution[w.idx(b.x, b.y)] || 0) > 0.3) bad += b.occ;
      }
      return all ? bad / all : 0;
    },

    _randomHome(sim, rnd) {
      const list = [];
      for (const b of sim.world.buildings.values()) if (BM.BUILDINGS[b.type].kind === 'res' && b.occ > 0) list.push(b);
      return list.length ? list[Math.floor(rnd() * list.length)] : null;
    }
  };
})();
