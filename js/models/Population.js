/* Borgmästaren – befolkningen: åldrar, födslar, dödsfall, flyttar och avklarade skolnivåer (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const AGES = 101; // 0–99 år samt 100 år och äldre

  /**
   * Skolnivåer som en invånare kan ha läst i stadens skolor.
   * from–to är den vanliga åldern. after = nivå som måste vara klar först.
   * max = andel av en årskull som högst läser nivån. Vuxna kan läsa in alla nivåer utom förskolan.
   */
  const LEVELS = [
    { key: 'preschool', label: 'Förskola', from: 1, to: 6, max: 1, kidsOnly: true },
    { key: 'primary', label: 'Låg- och mellanstadium', from: 7, to: 12, max: 1 },
    { key: 'secondary', label: 'Högstadium', from: 13, to: 15, max: 1, after: 'primary' },
    { key: 'upper', label: 'Gymnasium', from: 16, to: 18, max: 0.95, after: 'secondary' },
    { key: 'university', label: 'Universitet', from: 19, to: 26, max: 0.6, after: 'upper' }
  ];
  const CHAIN = ['primary', 'secondary', 'upper', 'university'];

  const GROUPS = [
    { id: 'small', label: 'Småbarn & förskolebarn', range: '0–5 år', from: 0, to: 5 },
    { id: 'young', label: 'Skolbarn & ungdomar', range: '6–18 år', from: 6, to: 18 },
    { id: 'adult', label: 'Vuxna i arbetsför ålder', range: '19–64 år', from: 19, to: 64 },
    { id: 'senior', label: 'Seniorer & pensionärer', range: '65 år och äldre', from: 65, to: 100 }
  ];

  /** Åldersfördelning bland inflyttade: [från, till, andel]. Mest unga vuxna och barnfamiljer. */
  const MOVERS = [
    [0, 5, 0.08],
    [6, 18, 0.16],
    [19, 29, 0.24],
    [30, 44, 0.28],
    [45, 64, 0.15],
    [65, 86, 0.09]
  ];

  /** Sannolikhet att avlida under ett år vid en viss ålder. */
  const MORTALITY = [];
  for (let a = 0; a < AGES; a++) MORTALITY.push(Math.min(0.9, 0.0002 + 0.00004 * Math.exp(0.1 * a)));

  const zeros = () => new Array(AGES).fill(0);
  const sumOf = (arr) => arr.reduce((s, v) => s + v, 0);

  BM.Population = {
    LEVELS: LEVELS,
    GROUPS: GROUPS,

    create() {
      const p = { ages: zeros(), edu: {}, pending: 0, births: 0, deaths: 0, last: { births: 0, deaths: 0 } };
      for (const l of LEVELS) p.edu[l.key] = zeros();
      return p;
    },

    /** Läser befolkningen från en sparfil. Saknas den (äldre sparfiler) returneras null. */
    normalize(data) {
      if (!data || !Array.isArray(data.ages)) return null;
      const p = this.create();
      const num = (v) => Math.max(0, Math.round(+v || 0));
      for (let a = 0; a < AGES; a++) p.ages[a] = num(data.ages[a]);
      for (const l of LEVELS) {
        const src = (data.edu && data.edu[l.key]) || [];
        const pre = l.after ? p.edu[l.after] : p.ages;
        for (let a = 0; a < AGES; a++) p.edu[l.key][a] = Math.min(pre[a], num(src[a]));
      }
      p.pending = Math.max(0, +data.pending || 0);
      p.births = num(data.births);
      p.deaths = num(data.deaths);
      if (data.last) p.last = { births: num(data.last.births), deaths: num(data.last.deaths) };
      return p;
    },

    serialize(p) {
      return JSON.parse(JSON.stringify(p));
    },

    /** Äldre sparfiler: skapar en befolkning utifrån invånarantalet och skolornas täckning. */
    seed(sim) {
      const p = (sim.people = this.create());
      this.reconcile(sim);
      const cov = sim.stats.coverage || {};
      for (const l of LEVELS) {
        const pre = l.after ? p.edu[l.after] : p.ages;
        const share = (cov[l.key] || 0) * 0.75 * l.max;
        for (let a = l.from; a < AGES; a++) {
          if (l.kidsOnly && a > 20) break;
          p.edu[l.key][a] = Math.round(pre[a] * share);
        }
      }
    },

    total(p) {
      return sumOf(p.ages);
    },

    /* ---------------- Enskilda invånare ---------------- */
    _moverAge(rnd) {
      let r = rnd();
      for (const [from, to, share] of MOVERS) {
        if (r < share) return from + Math.floor(rnd() * (to - from + 1));
        r -= share;
      }
      return 30;
    },

    _pickAge(rnd, weight) {
      let tot = 0;
      for (let a = 0; a < AGES; a++) tot += weight(a);
      if (tot <= 0) return -1;
      let r = rnd() * tot;
      let last = -1;
      for (let a = 0; a < AGES; a++) {
        const v = weight(a);
        if (v <= 0) continue;
        last = a;
        r -= v;
        if (r < 0) return a;
      }
      return last;
    },

    /** Ny invånare: väntande födslar först, annars någon som flyttar in. */
    _add(p, rnd) {
      if (p.pending >= 1) {
        p.pending -= 1;
        p.births++;
        p.ages[0]++;
      } else p.ages[this._moverAge(rnd)]++;
    },

    /** Tar bort en invånare i en viss ålder, med den utbildning personen har. */
    _remove(p, a, rnd) {
      const n = p.ages[a];
      if (n <= 0) return;
      const r = rnd() * n;
      for (const k of CHAIN) if (r < p.edu[k][a]) p.edu[k][a]--;
      if (rnd() * n < p.edu.preschool[a]) p.edu.preschool[a]--;
      p.ages[a] = n - 1;
      // Ingen nivå får ha fler personer än årskullen eller nivån före
      for (const l of LEVELS) {
        const cap = l.after ? p.edu[l.after][a] : p.ages[a];
        if (p.edu[l.key][a] > cap) p.edu[l.key][a] = cap;
      }
    },

    /** Ser till att befolkningen stämmer exakt med antalet invånare i husen. */
    reconcile(sim) {
      const p = sim.people;
      const want = Math.max(0, Math.round(sim.stats.population));
      let have = this.total(p);
      for (; have < want; have++) this._add(p, sim.rnd);
      for (; have > want; have--) this._remove(p, this._pickAge(sim.rnd, (a) => p.ages[a]), sim.rnd);
    },

    /* ---------------- Tidens gång ---------------- */
    /** Dödsfall inträffar först när kyrkogården går att bygga. */
    deathsOn(sim) {
      return BM.Milestones.isUnlocked(sim, 'cemetery');
    },

    _chance(x, rnd) {
      const n = Math.floor(x);
      return n + (rnd() < x - n ? 1 : 0);
    },

    daily(sim) {
      const p = sim.people;
      this.reconcile(sim);
      if (!this.deathsOn(sim)) return;
      const cov = sim.stats.coverage || {};
      // God vård och äldreomsorg förlänger livet
      const care = 1.15 - 0.25 * (cov.health || 0) - 0.1 * (cov.elderly || 0);
      let risk = 0;
      for (let a = 0; a < AGES; a++) risk += p.ages[a] * MORTALITY[a];
      const n = this._chance((risk * care) / (12 * BM.C.DAYS_PER_MONTH), sim.rnd);
      for (let i = 0; i < n; i++) this._death(sim);
    },

    _death(sim) {
      const p = sim.people;
      const a = this._pickAge(sim.rnd, (k) => p.ages[k] * MORTALITY[k]);
      const homes = [];
      let tot = 0;
      for (const b of sim.world.buildings.values()) {
        if (BM.BUILDINGS[b.type].kind !== 'res' || b.occ < 1) continue;
        homes.push(b);
        tot += b.occ;
      }
      if (a < 0 || !homes.length) return;
      let r = sim.rnd() * tot;
      const home = homes.find((b) => (r -= b.occ) < 0) || homes[homes.length - 1];
      home.occ -= 1;
      sim.stats.population -= 1;
      this._remove(p, a, sim.rnd);
      p.deaths++;
      if (!sim.onboarding.death) {
        sim.notify('death', 'Stadens första dödsfall: en invånare har gått bort i en ålder av ' + a + ' år. Kyrkogården ger de anhöriga en plats för stillhet.', home.x, home.y);
        sim.triggerOnboarding('death', { x: home.x, y: home.y });
      }
    },

    monthly(sim) {
      const p = sim.people;
      const rnd = sim.rnd;
      const total = this.total(p);
      if (!total) return;
      // Födslar väntar på plats i bostäderna
      let fertile = 0;
      for (let a = 20; a <= 40; a++) fertile += p.ages[a];
      const mood = 0.7 + 0.6 * BM.clamp((sim.stats.happiness || 0) / 100, 0, 1);
      p.pending = Math.min(Math.max(2, total * 0.03), p.pending + (fertile * 0.045 * mood) / 12);
      // Några flyttar varje månad och lämnar plats åt barn och nya invånare
      const moves = this._chance(total * 0.0035, rnd);
      for (let i = 0; i < moves; i++) {
        this._remove(p, this._pickAge(rnd, (a) => p.ages[a]), rnd);
        this._add(p, rnd);
      }
      this._study(sim);
    },

    /** Elever i rätt ålder läser in sin skolnivå. Vuxna läser in den i långsammare takt. */
    _study(sim) {
      const p = sim.people;
      const cov = sim.stats.coverage || {};
      for (const l of LEVELS) {
        const c = cov[l.key] || 0;
        if (c <= 0) continue;
        const done = p.edu[l.key];
        const pre = l.after ? p.edu[l.after] : p.ages;
        for (let a = l.from; a < AGES; a++) {
          if (l.kidsOnly && a > l.to) break;
          const left = Math.min(pre[a], Math.round(p.ages[a] * l.max)) - done[a];
          if (left <= 0) continue;
          const rate = a <= l.to ? 0.14 : a < 65 ? 0.025 : 0.004;
          done[a] += Math.min(left, this._chance(left * rate * c, sim.rnd));
        }
      }
    },

    /** Nyår: alla fyller år. */
    yearly(sim) {
      const p = sim.people;
      const shift = (arr) => {
        const oldest = arr[AGES - 1];
        arr.pop();
        arr.unshift(0);
        arr[AGES - 1] += oldest;
      };
      shift(p.ages);
      for (const l of LEVELS) shift(p.edu[l.key]);
      p.last = { births: p.births, deaths: p.deaths };
      p.births = 0;
      p.deaths = 0;
    },

    /* ---------------- Sammanställning till invånarpanelen ---------------- */
    summary(sim) {
      const p = sim.people;
      this.reconcile(sim);
      const total = this.total(p);
      let years = 0;
      for (let a = 0; a < AGES; a++) years += a * p.ages[a];
      const cov = sim.stats.coverage || {};
      return {
        total: total,
        avgAge: total ? years / total : 0,
        groups: GROUPS.map((g) => {
          const n = sumOf(p.ages.slice(g.from, g.to + 1));
          return { label: g.label, range: g.range, n: n, share: total ? n / total : 0 };
        }),
        levels: LEVELS.map((l) => {
          const n = sumOf(p.edu[l.key]);
          return { key: l.key, label: l.label, n: n, share: total ? n / total : 0, unlocked: BM.Milestones.isUnlocked(sim, l.key) };
        }),
        library: { n: Math.round(total * (cov.library || 0)), share: cov.library || 0, unlocked: BM.Milestones.isUnlocked(sim, 'library') },
        births: p.births,
        deaths: p.deaths,
        last: p.last,
        deathsOn: this.deathsOn(sim)
      };
    }
  };
})();
