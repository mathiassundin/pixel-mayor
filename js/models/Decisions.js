/* Borgmästaren – borgmästarens beslut: ärenden, förtroende, vallöften och val vart fjärde år (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const START_TRUST = 60;
  const EXPIRE = 4; // månader innan ett obesvarat ärende avgörs av sig självt
  const ELECTION_MONTH = 8; // september
  const ELECTION_EVERY = 4; // år

  /**
   * Effekter som läggs ihop med stadsbyggnadernas (se BM.Civic): happy = trivsel (poäng), crime = minskad brottslighet (andel),
   * edu = utbildning (0–1), move = inflyttning (andel), tax = skatteintäkter (andel), upkeep = billigare drift av service och skolor (andel).
   */
  const CIVIC_KEYS = ['happy', 'crime', 'edu', 'move', 'tax', 'upkeep'];
  const ZONE_KEYS = ['res', 'com', 'off', 'ind', 'tech'];
  const ZONE_NAMES = { res: 'bostäder', com: 'butiker', off: 'kontor', ind: 'industri', tech: 'hi-tech' };
  const TIMED = CIVIC_KEYS.concat(['pollution', 'fire', 'monthly'], ZONE_KEYS);

  const mi = (sim) => sim.date.year * 12 + sim.date.month;

  /** Tar bort 0 och onödiga decimaler: 0,05 -> "5". */
  const pct = (v) => BM.formatDec(Math.abs(v) * 100);

  function months(m) {
    if (m >= 24 && m % 12 === 0) return 'i ' + m / 12 + ' år';
    if (m === 12) return 'i ett år';
    return 'i ' + m + (m === 1 ? ' månad' : ' mån');
  }

  BM.Decisions = {
    EXPIRE: EXPIRE,
    CIVIC_KEYS: CIVIC_KEYS,

    create() {
      // introDone: det första ärendet har visats i ett eget fönster
      return { trust: START_TRUST, unlockedAt: -1, pending: null, next: -1, seen: {}, log: [], queue: [], mods: [], promises: [], term: 1, elections: [], flags: {}, introDone: false };
    },

    normalize(d) {
      const s = this.create();
      if (!d || typeof d !== 'object') return s;
      const num = (v, def) => (typeof v === 'number' && isFinite(v) ? v : def);
      s.trust = BM.clamp(num(d.trust, START_TRUST), 0, 100);
      s.unlockedAt = num(d.unlockedAt, -1);
      s.next = num(d.next, -1);
      s.term = Math.max(1, num(d.term, 1));
      s.seen = d.seen && typeof d.seen === 'object' ? Object.assign({}, d.seen) : {};
      s.flags = d.flags && typeof d.flags === 'object' ? Object.assign({}, d.flags) : {};
      // Städer som redan har svarat på ärenden behöver ingen introduktion
      s.introDone = !!d.introDone || (Array.isArray(d.log) && d.log.length > 0);
      const known = (id) => !!BM.DECISIONS[id];
      if (d.pending && known(d.pending.id)) s.pending = { id: d.pending.id, ctx: Object.assign({}, d.pending.ctx), at: num(d.pending.at, 0), expires: num(d.pending.expires, 0) };
      if (Array.isArray(d.log)) s.log = d.log.filter((e) => e && known(e.id)).slice(0, 30);
      if (Array.isArray(d.queue)) s.queue = d.queue.filter((q) => q && known(q.id)).map((q) => ({ id: q.id, at: num(q.at, 0), ctx: Object.assign({}, q.ctx) }));
      if (Array.isArray(d.mods)) s.mods = d.mods.filter((m) => m && TIMED.indexOf(m.k) >= 0 && m.left > 0).map((m) => ({ k: m.k, v: num(m.v, 0), left: Math.round(num(m.left, 0)), src: m.src || '', name: String(m.name || '') }));
      if (Array.isArray(d.promises)) s.promises = d.promises.filter((p) => p && Array.isArray(p.types)).map((p) => ({ types: p.types.filter((t) => BM.BUILDINGS[t]), had: num(p.had, 0), due: num(p.due, 0), good: num(p.good, 3), bad: num(p.bad, -5), what: String(p.what || ''), src: p.src || '' }));
      if (Array.isArray(d.elections)) s.elections = d.elections.slice(-6);
      return s;
    },

    serialize(s) {
      return JSON.parse(JSON.stringify(s));
    },

    /** Besluten kommer när staden har nått milstolpen Byalag. */
    unlocked(sim) {
      return sim.milestones.indexOf('byalag') >= 0;
    },

    /** Hur stora belopp ärendena gäller: växer med staden. */
    scale(sim) {
      return BM.clamp(Math.sqrt(Math.max(1, sim.stats.population) / 300), 1, 7);
    },

    money(sim, v) {
      const a = Math.abs(v) * this.scale(sim);
      const r = a >= 5000 ? 500 : 100;
      return Math.sign(v) * Math.max(r, Math.round(a / r) * r);
    },

    /** Frågor som ärendenas villkor kan ställa om staden. */
    query(sim) {
      const s = sim.stats;
      const w = sim.world;
      const types = {};
      const kinds = {};
      for (const b of w.buildings.values()) {
        if (b.constr > 0) continue;
        types[b.type] = (types[b.type] || 0) + 1;
        const def = BM.BUILDINGS[b.type];
        if (def.growable && b.level > 0) {
          kinds[def.kind] = (kinds[def.kind] || 0) + 1;
          if (def.kind === 'res' && b.level >= 3) kinds.tall = (kinds.tall || 0) + 1;
        }
      }
      const cov = s.coverage || {};
      const last = s.lastMonth || { income: 0, expense: 0 };
      return {
        pop: s.population,
        year: sim.date.year,
        month: sim.date.month,
        season: sim.season.id,
        cash: sim.cash,
        net: last.income - last.expense,
        happy: s.happiness,
        edu: (s.education || 0) * 100,
        unemp: s.unemployment || 0,
        crime: s.crime || 0,
        roads: s.roads || 0,
        mapType: sim.mapType,
        trust: sim.mayor.trust,
        cov: (k) => cov[k] || 0,
        has: (t) => (types[t] || 0) > 0,
        count: (t) => types[t] || 0,
        any: (list) => list.some((t) => (types[t] || 0) > 0),
        kind: (k) => kinds[k] || 0,
        unlocked: (t) => BM.Milestones.isUnlocked(sim, t),
        flag: (k) => !!sim.mayor.flags[k]
      };
    },

    /* ---------------- Månadens gång ---------------- */
    /** Anropas när en ny månad börjar. */
    monthly(sim) {
      const st = sim.mayor;
      const now = mi(sim);
      // Tidsbegränsade effekter löper ut
      for (const m of st.mods) m.left--;
      st.mods = st.mods.filter((m) => m.left > 0);
      if (!this.unlocked(sim)) return;
      if (st.unlockedAt < 0) {
        st.unlockedAt = now;
        st.next = now + 1;
        sim.notify('decision', 'Borgmästarens beslut är upplåst! Ärenden från invånare, företag och föreningar hamnar nu på ditt bord. Dina svar påverkar stadens ekonomi, trivsel och ditt förtroende. Öppna Beslut (F).');
      }
      // Förtroendet närmar sig långsamt invånarnas trivsel
      const target = sim.stats.population > 0 ? sim.stats.happiness : st.trust;
      st.trust = BM.clamp(st.trust + (target - st.trust) * 0.08, 2, 98);
      this._checkPromises(sim, now);
      // Ett obesvarat ärende avgörs av sig självt
      if (st.pending && now >= st.pending.expires) {
        const def = BM.DECISIONS[st.pending.id];
        const i = Math.max(0, def.options.findIndex((o) => o.def));
        this.choose(sim, i, true);
      }
      if (!st.pending) {
        const due = st.queue.findIndex((q) => q.at <= now);
        if (due >= 0) {
          const q = st.queue.splice(due, 1)[0];
          this._open(sim, q.id, q.ctx);
        } else if (now >= st.next) {
          const id = this._pickNext(sim);
          if (id) this._open(sim, id, null);
          // Under valåret kommer ärendena tätare: var eller varannan månad i stället för var 2–4:e
          st.next = now + (this.electionYear(sim) ? 1 + Math.floor(sim.rnd2() * 2) : 2 + Math.floor(sim.rnd2() * 3));
        }
      }
      if (sim.date.month === ELECTION_MONTH && sim.date.year % ELECTION_EVERY === 0 && now - st.unlockedAt >= 10) this._election(sim);
    },

    /** Väljer nästa ärende bland dem som passar staden just nu. Ärenden man inte har sett på länge är vanligast. */
    _pickNext(sim) {
      const q = this.query(sim);
      const st = sim.mayor;
      const now = mi(sim);
      const list = [];
      let tot = 0;
      for (const id in BM.DECISIONS) {
        const d = BM.DECISIONS[id];
        if (d.followOnly) continue;
        const last = st.seen[id];
        if (last != null && now - last < (d.cooldown || 60)) continue;
        let ok = false;
        try {
          ok = !d.when || !!d.when(q);
        } catch (e) {
          ok = false;
        }
        if (!ok) continue;
        const w = (d.weight || 1) * (last == null ? 2.5 : 1);
        list.push([id, w]);
        tot += w;
      }
      let r = sim.rnd2() * tot;
      for (const [id, w] of list) {
        r -= w;
        if (r < 0) return id;
      }
      return list.length ? list[list.length - 1][0] : null;
    },

    /** Lägger ett ärende på bordet. */
    _open(sim, id, ctx) {
      const st = sim.mayor;
      const def = BM.DECISIONS[id];
      const now = mi(sim);
      st.pending = { id: id, ctx: ctx || this._context(sim, def), at: now, expires: now + EXPIRE };
      st.seen[id] = now;
      const c = st.pending.ctx;
      sim.notify('decision', 'Nytt ärende på borgmästarens bord: ' + this.fill(def.title, c) + '. Öppna Beslut (F) för att svara.', c.x != null ? c.x : null, c.y != null ? c.y : null);
      // first: stadens allra första ärende, som visas med en förklaring i ett eget fönster
      const first = !st.introDone;
      st.introDone = true;
      sim.emit('decision', { pending: st.pending, first: first });
    },

    /** Namn och siffror som ärendets text använder. Sparas med ärendet. */
    _context(sim, def) {
      const rnd = sim.rnd2;
      const P = BM.C.NAME_PREFIX;
      const pre = P[Math.floor(rnd() * P.length)];
      const firm = ['{p}verken AB', '{p}bergs Mekaniska', 'Nya {p}gruppen', '{p}dals Industri', 'AB {p}stål', '{p}tech AB', '{p}ö Logistik'];
      const ctx = {
        city: sim.cityName,
        paper: BM.Newspaper.title(sim),
        company: firm[Math.floor(rnd() * firm.length)].replace('{p}', pre),
        shop: ['Café ' + pre + 'en', pre + 's Bageri', pre + 'livs', 'Konditori ' + pre + 'hjärtat'][Math.floor(rnd() * 4)],
        person: BM.Families.randomName(rnd, 'adult'),
        elder: BM.Families.randomName(rnd, 'senior'),
        year: sim.date.year
      };
      // Ett bostadsområde som ärendet gäller
      const homes = [];
      for (const b of sim.world.buildings.values()) if (BM.BUILDINGS[b.type].kind === 'res' && b.level > 0) homes.push(b);
      if (homes.length) {
        const b = homes[Math.floor(rnd() * homes.length)];
        ctx.area = BM.Areas.name(sim, b.x, b.y);
        ctx.inArea = 'i ' + ctx.area;
        ctx.x = b.x;
        ctx.y = b.y;
      } else {
        ctx.area = sim.cityName;
        ctx.inArea = 'i ' + sim.cityName;
      }
      if (def.ctx) Object.assign(ctx, def.ctx(this.query(sim), rnd, sim));
      return ctx;
    },

    /** Fyller i {namn} i en text. */
    fill(text, ctx) {
      const s = String(typeof text === 'function' ? text(ctx) : text).replace(/\{(\w+)\}/g, (m, k) => (ctx && ctx[k] != null ? ctx[k] : m));
      return s.charAt(0).toUpperCase() + s.slice(1);
    },

    /** Ärendet som väntar på svar, med ifylld text. */
    pendingView(sim) {
      const p = sim.mayor.pending;
      if (!p) return null;
      const def = BM.DECISIONS[p.id];
      return {
        id: p.id,
        icon: def.icon || 'gavel',
        title: this.fill(def.title, p.ctx),
        text: this.fill(def.text, p.ctx),
        from: def.from ? this.fill(def.from, p.ctx) : '',
        left: Math.max(1, p.expires - mi(sim)),
        x: p.ctx.x,
        y: p.ctx.y,
        options: def.options.map((o, i) => ({ i: i, label: this.fill(o.label, p.ctx), effects: this.effects(sim, o), def: !!o.def }))
      };
    },

    /** Svarar på ärendet. auto = ingen svarade i tid. */
    choose(sim, i, auto) {
      const st = sim.mayor;
      const p = st.pending;
      if (!p) return null;
      const def = BM.DECISIONS[p.id];
      const o = def.options[i] || def.options[0];
      const fx = o.fx || {};
      const now = mi(sim);
      const scaleMoney = (v) => this.money(sim, v);
      if (fx.cash) sim.cash += scaleMoney(fx.cash);
      let trust = fx.trust || 0;
      if (auto) trust -= 3;
      st.trust = BM.clamp(st.trust + trust, 0, 100);
      const title = this.fill(def.title, p.ctx);
      for (const k of TIMED) {
        if (!fx[k]) continue;
        const [v, m] = fx[k];
        st.mods.push({ k: k, v: k === 'monthly' ? scaleMoney(v) : v, left: m, src: p.id, name: title });
      }
      if (fx.promise) {
        const pr = fx.promise;
        const q = this.query(sim);
        st.promises.push({ types: pr.types, had: pr.types.reduce((n, t) => n + q.count(t), 0), due: now + pr.months, good: pr.good || 4, bad: pr.bad || -6, what: this.fill(pr.what, p.ctx).toLowerCase(), src: p.id });
      }
      if (fx.flag) st.flags[fx.flag] = true;
      if (o.follow) st.queue.push({ id: o.follow[0], at: now + o.follow[1], ctx: Object.assign({}, p.ctx) });
      const label = this.fill(o.label, p.ctx);
      st.log.unshift({ id: p.id, title: title, label: label, date: sim.shortDate(), auto: !!auto });
      if (st.log.length > 30) st.log.length = 30;
      st.pending = null;
      const headline = o.news ? this.fill(o.news, p.ctx) : title + ': ' + label.toLowerCase();
      BM.Newspaper.note(sim, { kind: 'decision', pri: 80, h: headline, t: auto ? 'Ärendet blev liggande på borgmästarens bord, och till slut fick det bli som det alltid har varit. Kritikerna kallar det handlingsförlamning.' : 'Borgmästaren har fattat beslut i ärendet ”' + title + '”. Svaret blev: ' + label.toLowerCase() + '.', icon: def.icon || 'gavel', x: p.ctx.x, y: p.ctx.y });
      if (auto) sim.notify('decision', 'Ärendet ”' + title + '” blev obesvarat. Det blev ' + label.toLowerCase() + ', och förtroendet sjönk.');
      BM.Civic.refresh(sim);
      sim.updateDemand();
      sim.updateForecast();
      sim.emit('decided', { id: p.id, option: i, auto: !!auto });
      return { title: title, label: label, headline: headline };
    },

    /** Vallöften: har det byggts det som borgmästaren lovade? */
    _checkPromises(sim, now) {
      const st = sim.mayor;
      if (!st.promises.length) return;
      const q = this.query(sim);
      st.promises = st.promises.filter((p) => {
        const have = p.types.reduce((n, t) => n + q.count(t), 0);
        if (have > p.had) {
          st.trust = BM.clamp(st.trust + p.good, 0, 100);
          sim.notify('decision', 'Löftet är uppfyllt: ' + p.what + '. Invånarna ser att borgmästaren håller vad den lovar. Förtroende +' + p.good + '.');
          BM.Newspaper.note(sim, { kind: 'promise', pri: 60, h: 'Borgmästaren höll sitt löfte', t: 'Det blev som utlovat: ' + p.what + '. ”Det är inte varje dag en politiker gör det den säger”, säger en nöjd invånare.', icon: 'check' });
          return false;
        }
        if (now >= p.due) {
          st.trust = BM.clamp(st.trust + p.bad, 0, 100);
          sim.notify('decision', 'Ett vallöfte har brutits: ' + p.what + '. Förtroende ' + p.bad + '.');
          BM.Newspaper.note(sim, { kind: 'promise', pri: 70, h: 'Brutet löfte – borgmästaren svek ' + sim.cityName, t: 'Borgmästaren lovade att ' + p.what + ', men ingenting har hänt. ”Typiskt”, muttrar invånarna.', icon: 'warn' });
          return false;
        }
        return true;
      });
    },

    /* ---------------- Val ---------------- */
    /** Nästa val: år och hur många månader det är kvar. */
    nextElection(sim) {
      const st = sim.mayor;
      const now = mi(sim);
      let year = Math.ceil(sim.date.year / ELECTION_EVERY) * ELECTION_EVERY;
      if (year === sim.date.year && sim.date.month > ELECTION_MONTH) year += ELECTION_EVERY;
      let at = year * 12 + ELECTION_MONTH;
      // Det första valet hålls tidigast tio månader efter att besluten låstes upp
      while (st.unlockedAt >= 0 && at - st.unlockedAt < 10) at += ELECTION_EVERY * 12;
      return { year: Math.floor(at / 12), months: Math.max(0, at - now) };
    },

    /** Är det valår? Från januari fram till valet i september, det år valet hålls. */
    electionYear(sim) {
      if (!this.unlocked(sim) || sim.mayor.unlockedAt < 0) return false;
      const el = this.nextElection(sim);
      return el.year === sim.date.year && el.months > 0;
    },

    _election(sim) {
      const st = sim.mayor;
      // Röstandelen följer förtroendet men blir sällan en jordskredsseger: 50 % förtroende ger ungefär 50 % av rösterna
      const share = Math.round(BM.clamp(50 + (st.trust - 50) * 0.6 + (sim.rnd2() - 0.5) * 6, 15, 82));
      const won = share >= 50;
      const res = { year: sim.date.year, share: share, won: won, term: st.term };
      st.elections.push(res);
      if (st.elections.length > 6) st.elections.shift();
      if (won) {
        const grant = this.money(sim, 4000);
        sim.cash += grant;
        st.term++;
        st.trust = BM.clamp(st.trust + 4, 0, 100);
        st.mods.push({ k: 'happy', v: 2, left: 4, src: 'val', name: 'Valvaka efter segern' });
        res.grant = grant;
        sim.notify('milestone', 'Valet är avgjort: du blev omvald som borgmästare med ' + share + ' % av rösterna! Statsbidrag ' + BM.formatMoney(grant) + ' och en valvaka som höjer trivseln.');
        BM.Newspaper.note(sim, { kind: 'election', pri: 100, h: 'Borgmästaren omvald med ' + share + ' %', t: 'Valvakan på torget pågick långt in på natten. ”' + sim.cityName + ' har sagt sitt, och vi fortsätter bygga”, sa borgmästaren i sitt segertal. Det blir mandatperiod nummer ' + st.term + '.', icon: 'ballot' });
      } else {
        st.mods.push({ k: 'tax', v: -0.06, left: 12, src: 'val', name: 'Oppositionen vann valet' });
        st.trust = 50;
        sim.notify('economy', 'Valet är avgjort: oppositionen fick flest röster och du fick bara ' + share + ' %. Du sitter kvar som borgmästare, men i minoritet. Oppositionen sänker skatteuttaget, så skatteintäkterna minskar med 6 % i ett år.');
        BM.Newspaper.note(sim, { kind: 'election', pri: 100, h: 'Valskräll – oppositionen vann', t: 'Borgmästaren fick bara ' + share + ' % av rösterna. ”Vi har inte lyssnat tillräckligt”, medgav en dämpad borgmästare, som nu får styra i minoritet.', icon: 'ballot' });
      }
      BM.Civic.refresh(sim);
      sim.emit('election', res);
    },

    /* ---------------- Effekter ---------------- */
    /** Lägger beslutens effekter till stadsbyggnadernas. Anropas av BM.Civic.refresh. */
    addCivic(sim, out) {
      const st = sim.mayor;
      if (!st) return;
      for (const m of st.mods) if (CIVIC_KEYS.indexOf(m.k) >= 0) out[m.k] += m.v;
    },

    /** Effekter som inte finns hos stadsbyggnaderna: utsläpp, brandrisk, efterfrågan och månadsbelopp. */
    policy(sim) {
      const out = { pollution: 0, fire: 0, monthly: 0, demand: { res: 0, com: 0, off: 0, ind: 0, tech: 0 } };
      const st = sim.mayor;
      if (!st) return out;
      for (const m of st.mods) {
        if (m.k === 'pollution' || m.k === 'fire' || m.k === 'monthly') out[m.k] += m.v;
        else if (ZONE_KEYS.indexOf(m.k) >= 0) out.demand[m.k] += m.v;
      }
      return out;
    },

    /** Ett svarsalternativs effekter som korta texter. good = bra för staden. */
    effects(sim, o) {
      const fx = o.fx || {};
      const out = [];
      const add = (text, good) => out.push({ text: text, good: good });
      if (fx.cash) {
        const v = this.money(sim, fx.cash);
        add(v < 0 ? 'Kostar ' + BM.formatMoney(-v) : '+' + BM.formatMoney(v) + ' till kassan', v > 0);
      }
      if (fx.monthly) {
        const v = this.money(sim, fx.monthly[0]);
        add((v > 0 ? '+' : '−') + BM.formatMoney(Math.abs(v)) + '/mån ' + months(fx.monthly[1]), v > 0);
      }
      const t = (k, f) => {
        if (!fx[k]) return;
        const [v, m] = fx[k];
        f(v, months(m));
      };
      t('happy', (v, m) => add((v > 0 ? '+' : '−') + BM.formatDec(Math.abs(v)) + ' trivsel ' + m, v > 0));
      t('crime', (v, m) => add('Brottsligheten ' + (v > 0 ? '−' : '+') + pct(v) + ' % ' + m, v > 0));
      t('edu', (v, m) => add('Utbildningsnivån ' + (v > 0 ? '+' : '−') + pct(v) + ' procentenheter ' + m, v > 0));
      t('move', (v, m) => add('Inflyttningen ' + (v > 0 ? '+' : '−') + pct(v) + ' % ' + m, v > 0));
      t('tax', (v, m) => add('Skatteintäkterna ' + (v > 0 ? '+' : '−') + pct(v) + ' % ' + m, v > 0));
      t('upkeep', (v, m) => add('Driften av service och skolor ' + (v > 0 ? '−' : '+') + pct(v) + ' % ' + m, v > 0));
      t('pollution', (v, m) => add('Utsläppen ' + (v > 0 ? '+' : '−') + pct(v) + ' % ' + m, v < 0));
      t('fire', (v, m) => add('Brandrisken ' + (v > 0 ? '+' : '−') + pct(v) + ' % ' + m, v < 0));
      for (const k of ZONE_KEYS) {
        if (!fx[k] || (k !== 'res' && !BM.Milestones.isUnlocked(sim, k))) continue;
        t(k, (v, m) => add('Efterfrågan på ' + ZONE_NAMES[k] + (v > 0 ? ' ökar ' : ' minskar ') + m, v > 0));
      }
      if (fx.promise) add('Löfte: ' + fx.promise.months + ' mån att bygga. Förtroende +' + (fx.promise.good || 4) + ' om du håller det, ' + (fx.promise.bad || -6) + ' om inte', true);
      if (fx.trust) add('Förtroende ' + (fx.trust > 0 ? '+' : '−') + Math.abs(fx.trust), fx.trust > 0);
      if (o.follow) add('Kan få följder längre fram', null);
      if (!out.length) add('Inget ändras', null);
      return out;
    },

    /** Pågående effekter av tidigare beslut, för beslutsfönstret. */
    activeEffects(sim) {
      const by = new Map();
      for (const m of sim.mayor.mods) {
        const key = m.src + '|' + m.name;
        if (!by.has(key)) by.set(key, []);
        by.get(key).push(m);
      }
      const out = [];
      for (const list of by.values()) {
        const fx = {};
        let left = 0;
        let mon = null;
        for (const m of list) {
          if (m.k === 'monthly') mon = m;
          else fx[m.k] = [m.v, m.left];
          left = Math.max(left, m.left);
        }
        const rows = Object.keys(fx).length ? this.effects(sim, { fx: fx }) : [];
        // Månadsbeloppet är redan uträknat i kronor
        if (mon) rows.unshift({ text: (mon.v > 0 ? '+' : '−') + BM.formatMoney(Math.abs(mon.v)) + '/mån ' + months(mon.left), good: mon.v > 0 });
        out.push({ name: list[0].name || 'Tidigare beslut', left: left, list: rows });
      }
      return out.sort((a, b) => a.left - b.left);
    },

    trustWord(v) {
      if (v >= 75) return { word: 'Mycket högt', cls: 'good' };
      if (v >= 58) return { word: 'Högt', cls: 'good' };
      if (v >= 45) return { word: 'Osäkert', cls: 'mid' };
      return { word: 'Lågt', cls: 'bad' };
    }
  };
})();
