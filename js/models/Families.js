/* Borgmästaren – familjerna i husen: vilka de är, var de jobbar och går i skolan och vad de tycker (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const H = (a, b, s) => BM.hash2(a, b, s);

  const SURNAMES = ['Andersson', 'Johansson', 'Karlsson', 'Nilsson', 'Eriksson', 'Larsson', 'Olsson', 'Persson', 'Svensson', 'Gustafsson', 'Pettersson', 'Jonsson', 'Jansson', 'Hansson', 'Bengtsson', 'Jönsson', 'Lindberg', 'Jakobsson', 'Magnusson', 'Lindström', 'Olofsson', 'Lindqvist', 'Lindgren', 'Berg', 'Axelsson', 'Bergström', 'Lundberg', 'Lundgren', 'Lundqvist', 'Mattsson', 'Berglund', 'Fredriksson', 'Sandberg', 'Henriksson', 'Forsberg', 'Sjöberg', 'Wallin', 'Engström', 'Eklund', 'Danielsson', 'Lundin', 'Håkansson', 'Björk', 'Bergman', 'Gunnarsson', 'Holm', 'Wikström', 'Samuelsson', 'Isaksson', 'Fransson', 'Bergqvist', 'Nyström', 'Holmberg', 'Arvidsson', 'Löfgren', 'Söderberg', 'Nyberg', 'Blomqvist', 'Claesson', 'Nordström', 'Mårtensson', 'Ahmed', 'Hassan', 'Ali', 'Mohamed', 'Haddad', 'Nguyen', 'Kowalski', 'Virtanen', 'Novak', 'Rossi', 'Öberg', 'Ek', 'Falk', 'Strand', 'Åberg', 'Hedlund', 'Sjögren', 'Ekström', 'Holmgren'];
  // Förnamn efter generation: barn och unga, vuxna, äldre
  const NAMES = {
    kid: { f: ['Alice', 'Maja', 'Elsa', 'Astrid', 'Wilma', 'Ebba', 'Saga', 'Alma', 'Freja', 'Agnes', 'Signe', 'Ella', 'Olivia', 'Nora', 'Selma', 'Vera', 'Leah', 'Amira', 'Yasmin', 'Stella', 'Juni', 'Tyra', 'Lova', 'Iris'], m: ['William', 'Liam', 'Hugo', 'Noah', 'Lucas', 'Elias', 'Adam', 'Oliver', 'Alexander', 'Viktor', 'Axel', 'Ludvig', 'Arvid', 'Leo', 'Melvin', 'Theo', 'Omar', 'Yusuf', 'Sixten', 'Malte', 'Ture', 'Ivar', 'Love', 'Nils'] },
    adult: { f: ['Anna', 'Sara', 'Emma', 'Elin', 'Ida', 'Johanna', 'Hanna', 'Linnea', 'Sofia', 'Jenny', 'Malin', 'Frida', 'Karin', 'Maria', 'Lina', 'Amanda', 'Camilla', 'Therese', 'Leila', 'Fatima', 'Nadia', 'Petra', 'Mikaela', 'Josefin'], m: ['Johan', 'Erik', 'Daniel', 'Fredrik', 'Andreas', 'Martin', 'Niklas', 'Oskar', 'Jonas', 'Marcus', 'Henrik', 'Peter', 'Simon', 'David', 'Anton', 'Joel', 'Ahmed', 'Karim', 'Mikael', 'Tobias', 'Robin', 'Patrik', 'Viktor', 'Emil'] },
    senior: { f: ['Birgitta', 'Margareta', 'Kerstin', 'Ingrid', 'Gunilla', 'Ulla', 'Britt', 'Elisabeth', 'Inger', 'Marianne', 'Gun', 'Barbro', 'Monica', 'Siv', 'Agneta', 'Lena'], m: ['Lars', 'Anders', 'Per', 'Bengt', 'Göran', 'Sven', 'Rolf', 'Lennart', 'Kjell', 'Bo', 'Leif', 'Gunnar', 'Stig', 'Ulf', 'Hans', 'Bertil'] }
  };

  const SCHOOL_BY_AGE = [
    { from: 1, to: 5, type: 'preschool', verb: 'Går på' },
    { from: 6, to: 12, type: 'primary', verb: 'Går i' },
    { from: 13, to: 15, type: 'secondary', verb: 'Går på' },
    { from: 16, to: 18, type: 'upper', verb: 'Går på' }
  ];

  /** Yrken efter arbetsplats. */
  const JOBS = {
    com: ['butiksbiträde', 'kassör', 'butikschef', 'bagare', 'frisör', 'kock', 'servitör', 'florist'],
    off: ['ekonom', 'projektledare', 'säljare', 'jurist', 'IT-tekniker', 'redovisningskonsult', 'kommunikatör', 'HR-ansvarig'],
    ind: ['svetsare', 'maskinoperatör', 'lagerarbetare', 'truckförare', 'elektriker', 'snickare', 'industritekniker', 'montör'],
    tech: ['programmerare', 'ingenjör', 'forskare', 'designer', 'dataanalytiker', 'systemutvecklare'],
    farm: ['lantbrukare', 'djurskötare', 'traktorförare'],
    fire: ['brandman'],
    police: ['polis', 'utredare'],
    health: ['sjuksköterska', 'undersköterska', 'läkare'],
    elderly: ['undersköterska', 'vårdbiträde'],
    garbage: ['renhållningsarbetare', 'chaufför'],
    depot: ['drifttekniker', 'vägarbetare'],
    cemetery: ['kyrkogårdsarbetare'],
    culture: ['kantor', 'präst', 'scentekniker'],
    library: ['bibliotekarie'],
    tourism: ['receptionist', 'hotellstädare', 'guide', 'kock', 'evenemangsvärd', 'servitör'],
    research: ['forskare', 'laboratorieassistent', 'astronom'],
    edu: ['lärare', 'fritidspedagog', 'skolkurator'],
    preschool: ['förskollärare', 'barnskötare'],
    university: ['universitetslektor', 'forskare'],
    civic: ['handläggare', 'kommunsekreterare', 'controller'],
    transit: ['busschaufför', 'mekaniker'],
    leisure: ['badvakt', 'tränare', 'vaktmästare'],
    power: ['drifttekniker', 'elingenjör'],
    water: ['VA-tekniker'],
    other: ['vaktmästare', 'tekniker']
  };

  /** Fritid för pensionärer, efter vad som finns i staden. */
  const HOBBIES = [
    ['park_s', 'spelar boule i parken'],
    ['park_l', 'matar änderna vid fontänen'],
    ['koloni', 'odlar potatis på kolonilotten'],
    ['library', 'lånar deckare på biblioteket'],
    ['church', 'sjunger i kyrkokören'],
    ['museum', 'guidar på stadsmuseet'],
    ['simhall', 'simmar längder i simhallen'],
    ['strandbad', 'tar morgondopp vid stranden']
  ];

  function pick(list, r) {
    return list[Math.floor(r * list.length) % list.length];
  }

  function placeOf(sim, b) {
    return BM.Areas.name(sim, b.x, b.y);
  }

  BM.Families = {
    /** Antal hushåll i ett bostadshus. */
    count(b) {
      if (!b || BM.BUILDINGS[b.type].kind !== 'res' || b.level === 0 || b.occ < 1) return 0;
      return Math.max(1, Math.round(b.occ / 2.4));
    },

    /** Arbetsplatser i staden, med hur många som arbetar där. Sorterade så att valet blir stabilt. */
    _workplaces(sim) {
      const out = [];
      for (const b of sim.world.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (b.constr > 0) continue;
        if (def.growable) {
          if (def.kind !== 'res' && b.level > 0 && b.occ > 0) out.push({ b: b, w: b.occ });
        } else if (def.kind === 'farm') out.push({ b: b, w: 6 });
        else if (def.kind !== 'ruin' && def.cat !== 'deco' && def.kind !== 'road') out.push({ b: b, w: 2 + b.w * b.h * 2 });
      }
      return out;
    },

    _jobTitle(b, r) {
      const def = BM.BUILDINGS[b.type];
      const key = def.service && def.service.key;
      let list;
      if (def.growable) list = JOBS[def.kind];
      else if (def.kind === 'farm') list = JOBS.farm;
      else if (b.type === 'preschool') list = JOBS.preschool;
      else if (b.type === 'university') list = JOBS.university;
      else if (def.kind === 'research') list = JOBS.research;
      else if (def.cat === 'tourism' && !def.venue && def.kind === 'tourism') list = JOBS.tourism;
      else if (def.kind === 'edu') list = key === 'library' ? JOBS.library : JOBS.edu;
      else if (def.cat === 'civic' || def.kind === 'civic') list = JOBS.civic;
      else if (def.kind === 'transit') list = JOBS.transit;
      else if (def.kind === 'leisure' || def.cat === 'leisure') list = JOBS.leisure;
      else if (def.kind === 'power') list = JOBS.power;
      else if (def.kind === 'water' || def.kind === 'treatment') list = JOBS.water;
      else list = JOBS[key] || JOBS.other;
      return pick(list, r);
    },

    /** Hur man tar sig till jobbet eller skolan. */
    _commute(b, place, cov) {
      const d = Math.abs(place.x - b.x) + Math.abs(place.y - b.y);
      if (d <= 5) return 'går dit';
      if (d <= 12) return 'cyklar dit';
      if ((cov.transit || 0) > 0.5) return 'tar bussen';
      return 'tar bilen';
    },

    /**
     * Familj nummer i (0 …) i ett bostadshus. Allt räknas fram ur husets läge och datumet, så samma familj
     * syns varje gång. Efter några år flyttar familjen och en ny flyttar in.
     */
    get(sim, b, i, cache) {
      const n = this.count(b);
      if (!n) return null;
      const idx = ((i % n) + n) % n;
      const x = b.x;
      const y = b.y;
      const yearNow = sim.date.year + sim.date.month / 12 + (sim.date.day - 1) / 360;
      const period = 8 + Math.floor(H(x * 31 + idx, y, 101) * 9);
      const offset = H(x, y * 17 + idx, 102) * period;
      const gen = Math.floor((yearNow + offset) / period);
      const years = yearNow + offset - gen * period; // år sedan familjen flyttade in
      const seed = (s) => H(x * 131 + idx * 7 + s, y * 97 + gen * 13, 103 + s);
      const level = b.level;
      // Hushållets sort. Höghus har fler ensamhushåll, villor fler barnfamiljer.
      const r = seed(1);
      const tall = level >= 3;
      let kind;
      if (r < (tall ? 0.3 : 0.15)) kind = 'single';
      else if (r < (tall ? 0.5 : 0.33)) kind = 'couple';
      else if (r < (tall ? 0.72 : 0.78)) kind = 'family';
      else if (r < (tall ? 0.84 : 0.87)) kind = 'parent';
      else kind = 'seniors';
      const surname = pick(SURNAMES, seed(2));
      const members = [];
      const person = (k, baseAge, group) => {
        const g = seed(10 + k) < 0.5 ? 'f' : 'm';
        const age = Math.floor(baseAge + years);
        return { first: pick(NAMES[group][g], seed(20 + k)), g: g, age: age, k: k };
      };
      const adultAge = kind === 'single' ? 20 + seed(3) * 22 : kind === 'seniors' ? 64 + seed(3) * 14 : 25 + seed(3) * 18;
      members.push(person(0, adultAge, kind === 'seniors' ? 'senior' : 'adult'));
      if (kind === 'couple' || kind === 'family' || (kind === 'seniors' && seed(4) < 0.7)) {
        const p = person(1, adultAge + (seed(5) - 0.5) * 6, kind === 'seniors' ? 'senior' : 'adult');
        // Ett par har oftast olika kön, men inte alltid
        if (seed(6) < 0.88 && p.g === members[0].g) {
          p.g = p.g === 'f' ? 'm' : 'f';
          p.first = pick(NAMES[kind === 'seniors' ? 'senior' : 'adult'][p.g], seed(21));
        }
        members.push(p);
      }
      if (kind === 'family' || kind === 'parent') {
        const kids = 1 + Math.floor(seed(7) * (kind === 'family' ? 3 : 2));
        for (let c = 0; c < kids; c++) {
          // Det yngsta barnet kan födas efter inflyttningen
          const base = c === kids - 1 && seed(8) < 0.35 ? -(1 + seed(9) * 4) : Math.min(adultAge - 20, seed(30 + c) * 13);
          members.push(person(2 + c, base, 'kid'));
        }
      }
      return this._describe(sim, b, { surname: surname, kind: kind, gen: gen, index: idx, count: n, members: members, years: years }, cache || {});
    },

    /** Lägger till sysselsättning, skola och åsikter för varje familjemedlem. */
    _describe(sim, b, fam, cache) {
      const s = sim.stats;
      const cov = b.cov || {};
      const work = cache.work || (cache.work = this._workplaces(sim));
      const out = [];
      const home = { x: b.x, y: b.y };
      const seedOf = (m, s2) => H(b.x * 13 + m.k * 5 + fam.index, b.y * 7 + fam.gen, 140 + s2);
      const jobFor = (m) => {
        // Arbetslösheten i staden avgör hur många som söker jobb
        if (seedOf(m, 1) < (s.unemployment || 0)) return { kind: 'jobless', text: 'Söker jobb', bad: true };
        // Viktad lottning där varje arbetsplats har sin egen lott. Nya arbetsplatser ändrar då bara valet
        // för dem som just den platsen passar bäst, så familjerna byter inte jobb varje gång staden växer.
        const me = seedOf(m, 2) * 9973;
        let place = null;
        let best = Infinity;
        for (const it of work) {
          const d = Math.abs(it.b.x - b.x) + Math.abs(it.b.y - b.y);
          const w = it.w * Math.exp(-d / 22);
          if (w <= 0) continue;
          const score = -Math.log(Math.max(1e-9, H(me, it.b.id, 141))) / w;
          if (score < best) {
            best = score;
            place = it.b;
          }
        }
        if (!place) return { kind: 'jobless', text: 'Pendlar till ett jobb i grannkommunen' };
        const title = this._jobTitle(place, seedOf(m, 3));
        return { kind: 'work', title: title, place: place, text: title.charAt(0).toUpperCase() + title.slice(1) + ' på ' + BM.buildingName(place).toLowerCase(), where: placeOf(sim, place), how: this._commute(b, place, cov) };
      };
      const schoolFor = (m, sc) => {
        if (!BM.Milestones.isUnlocked(sim, sc.type)) {
          return sc.type === 'preschool' ? { kind: 'home', text: 'Är hemma med familjen' } : { kind: 'school', text: 'Pendlar till skolan i grannkommunen', bad: true };
        }
        let best = null;
        let bd = Infinity;
        for (const q of sim.world.buildings.values()) {
          if (q.type !== sc.type || q.constr > 0) continue;
          const r = q.radiusEff || BM.BUILDINGS[q.type].service.radius;
          const d = Math.hypot(q.x + q.w / 2 - (b.x + b.w / 2), q.y + q.h / 2 - (b.y + b.h / 2));
          if (d <= r && d < bd) {
            bd = d;
            best = q;
          }
        }
        const name = BM.BUILDINGS[sc.type].name.toLowerCase();
        if (!best) return { kind: 'school', text: 'Har ingen plats på ' + name + ' i närheten', bad: true };
        if ((cov[sc.key || sc.type] || 0) < 0.35) return { kind: 'school', text: 'Står i kö till ' + name, bad: true, place: best, where: placeOf(sim, best) };
        return { kind: 'school', text: sc.verb + ' ' + name, place: best, where: placeOf(sim, best), how: this._commute(b, best, cov) };
      };
      const hasType = (t) => !!this._typeCount(sim, t, cache);
      for (const m of fam.members) {
        if (m.age < 0) continue;
        const o = { first: m.first, age: m.age, g: m.g, k: m.k };
        if (m.k >= 2 && m.age >= 19) {
          o.kind = 'moved';
          o.text = 'Har flyttat hemifrån';
        } else if (m.age === 0) {
          o.kind = 'baby';
          o.text = 'Bebis';
        } else if (m.age < 19) {
          const sc = SCHOOL_BY_AGE.find((x) => m.age >= x.from && m.age <= x.to);
          Object.assign(o, schoolFor(m, sc));
        } else if (m.age >= 66) {
          o.kind = 'retired';
          const hob = HOBBIES.filter((h) => hasType(h[0]));
          o.text = 'Pensionär' + (hob.length ? ', ' + pick(hob, seedOf(m, 4))[1] : '');
        } else if (m.age <= 25 && hasType('university') && seedOf(m, 5) < 0.45) {
          const uni = this._firstOf(sim, 'university');
          Object.assign(o, { kind: 'study', text: 'Studerar på universitetet', place: uni, where: uni ? placeOf(sim, uni) : '' });
        } else if (fam.members.some((x) => x.age === 0) && m.k === (fam.members[0].g === 'f' ? 0 : 1) && m.age >= 19) {
          o.kind = 'leave';
          o.text = 'Föräldraledig';
        } else Object.assign(o, jobFor(m));
        out.push(o);
      }
      fam.people = out;
      fam.name = 'Familjen ' + fam.surname;
      if (out.length === 1 || out.filter((p) => p.kind !== 'moved').length === 1) fam.name = out[0].first + ' ' + fam.surname;
      fam.opinions = this._opinions(sim, b, fam);
      fam.home = home;
      fam.happy = b.happy;
      return fam;
    },

    _typeCount(sim, t, cache) {
      const c = cache.types || (cache.types = {});
      if (!c.done) {
        for (const b of sim.world.buildings.values()) if (b.constr === 0) c[b.type] = (c[b.type] || 0) + 1;
        c.done = true;
      }
      return c[t] || 0;
    },

    _firstOf(sim, type) {
      for (const b of sim.world.buildings.values()) if (b.type === type && b.constr === 0) return b;
      return null;
    },

    /** Vad familjen tycker: det bästa och det sämsta med att bo här, med invånarnas egna ord. */
    _opinions(sim, b, fam) {
      const s = sim.stats;
      const cov = b.cov || {};
      const w = sim.world;
      const pol = Math.min(1, w.pollution[w.idx(b.x, b.y)] || 0);
      const kids = fam.people.some((p) => p.age < 19 && p.kind !== 'moved');
      const old = fam.people.some((p) => p.kind === 'retired');
      const school = ['preschool', 'primary', 'secondary', 'upper'].filter((k) => BM.Milestones.isUnlocked(sim, k)).map((k) => cov[k] || 0);
      const value = {
        power: b.powered ? 1 : 0,
        water: b.watered ? 1 : 0,
        jobs: 1 - (s.unemployment || 0),
        taxes: BM.clamp(0.6 - BM.Civic.taxOver(sim, sim.taxFor(b, 'residential')) * 0.08, 0, 1),
        air: BM.clamp(1 - pol * 2.2, 0, 1),
        health: cov.health || 0,
        police: BM.clamp((cov.police || 0) * 0.7 + (1 - Math.min(1, (b.crime || 0) * 4)) * 0.3, 0, 1),
        fire: cov.fire || 0,
        garbage: cov.garbage || 0,
        school: kids && school.length ? school.reduce((a, v) => a + v, 0) / school.length : null,
        culture: Math.min(1, (cov.culture || 0) + 0.5 * (cov.library || 0)),
        park: cov.park || 0,
        sport: cov.sport || 0,
        deco: cov.deco || 0,
        transit: cov.transit || 0,
        elderly: old ? cov.elderly || 0 : null
      };
      const prio = { power: 0.4, water: 0.35, jobs: 0.2, health: 0.15, school: 0.15, police: 0.1 };
      const areas = BM.Citizens.AREAS.filter((a) => value[a.id] != null && !a.farmsOnly && !a.winterOnly && (!a.unlock || BM.Milestones.isUnlocked(sim, a.unlock)));
      const speaker = (k) => {
        const adults = fam.people.filter((p) => p.kind !== 'moved' && p.age >= 13);
        return (adults.length ? adults[Math.floor(H(b.x + k, b.y + fam.gen, 160) * adults.length) % adults.length] : fam.people[0]).first;
      };
      const bad = areas.filter((a) => value[a.id] < 0.5).sort((a, c) => value[a.id] - (prio[a.id] || 0) - (value[c.id] - (prio[c.id] || 0)))[0];
      const good = areas.filter((a) => value[a.id] >= 0.8).sort((a, c) => value[c.id] - value[a.id])[Math.floor(H(b.x, b.y + fam.index, 161) * 2)];
      const out = [];
      if (good) out.push({ good: true, icon: good.icon, text: good.praise, who: speaker(1) });
      if (bad) out.push({ good: false, icon: bad.icon, text: bad.wish[0], who: speaker(2) });
      return out;
    },

    /** Ett slumpat namn, till exempel till tidningens insändare. group = 'adult' | 'senior' | 'kid'. */
    randomName(rnd, group) {
      const g = NAMES[group] || NAMES.adult;
      return pick(rnd() < 0.5 ? g.f : g.m, rnd()) + ' ' + pick(SURNAMES, rnd());
    },

    /* ---------------- Följ en familj ---------------- */
    normalizeFollow(f) {
      if (!f || typeof f !== 'object' || !(f.x >= 0) || !(f.y >= 0) || !BM.BUILDINGS[f.type]) return null;
      return { x: f.x | 0, y: f.y | 0, type: f.type, i: Math.max(0, f.i | 0), name: String(f.name || ''), last: f.last || null, column: f.column || null };
    },

    /** Börjar följa familj nummer i i ett hus. Familjens nyheter hamnar i notiserna och i tidningen. */
    follow(sim, b, i) {
      const fam = this.get(sim, b, i);
      if (!fam) return null;
      sim.follow = { x: b.x, y: b.y, type: b.type, i: fam.index, name: fam.name, last: this.digest(fam), column: this._column(fam, []) };
      return fam;
    },

    unfollow(sim) {
      sim.follow = null;
    },

    /** Är det den här familjen som spelaren följer? */
    isFollowed(sim, b, i) {
      const f = sim.follow;
      return !!f && f.x === b.x && f.y === b.y && f.i === i;
    },

    /** Varje månad: vad har hänt i familjen som spelaren följer? */
    followMonthly(sim) {
      const f = sim.follow;
      if (!f) return;
      const b = sim.world.buildingAt(f.x, f.y);
      const fam = b && b.type === f.type ? this.get(sim, b, f.i) : null;
      if (!fam) {
        sim.notify('family', f.name + ' har flyttat från ' + sim.cityName + ', eftersom huset är borta eller står tomt. Klicka på ett annat hus för att följa en ny familj.');
        BM.Newspaper.note(sim, { kind: 'decision', pri: 20, h: f.name + ' har lämnat ' + sim.cityName, t: 'Huset där familjen bodde finns inte längre kvar. ”Vi kommer att sakna grannarna”, säger de.', icon: 'people' });
        sim.follow = null;
        return;
      }
      const changes = this.changes(f.last, fam);
      for (const c of changes) sim.notify('family', c.text, b.x, b.y);
      if (changes.some((c) => c.moved)) {
        // Familjen har flyttat ut och en ny har flyttat in: spelaren följer inte längre någon
        sim._lastColumn = { name: f.name, lines: [changes[0].text] };
        sim.follow = null;
        return;
      }
      f.name = fam.name;
      f.last = this.digest(fam);
      f.column = this._column(fam, changes);
    },

    /** Tidningens spalt om familjen: det som har hänt, annars hur de har det just nu. */
    _column(fam, changes) {
      const lines = changes.length ? changes.map((c) => c.text) : fam.people.filter((p) => p.kind !== 'moved').slice(0, 4).map((p) => p.first + ' (' + p.age + '): ' + p.text.charAt(0).toLowerCase() + p.text.slice(1) + '.');
      const op = fam.opinions[0];
      if (op) lines.push('”' + op.text + '” säger ' + op.who + '.');
      return { name: fam.name, lines: lines };
    },

    /** Kort sammanfattning av en familj, för att jämföra månad för månad när man följer den. */
    digest(fam) {
      return { gen: fam.gen, name: fam.name, people: fam.people.map((p) => ({ first: p.first, age: p.age, kind: p.kind, text: p.text, k: p.k })) };
    },

    /** Vad som har hänt i familjen sedan förra sammanfattningen, som korta meningar. */
    changes(prev, fam) {
      if (!prev) return [];
      if (prev.gen !== fam.gen) return [{ moved: true, text: prev.name + ' har flyttat. ' + fam.name + ' har flyttat in i stället.' }];
      const out = [];
      for (const p of fam.people) {
        const q = prev.people.find((x) => x.k === p.k);
        if (!q) {
          if (p.kind === 'baby') out.push({ text: fam.name + ' har fått tillökning: lilla ' + p.first + ' är född!' });
          continue;
        }
        if (q.kind === p.kind && q.text === p.text) continue;
        if (p.kind === 'moved') out.push({ text: p.first + ' (' + p.age + ') har flyttat hemifrån.' });
        else if (p.kind === 'school' && p.text !== q.text && !/kö|plats|pendlar/i.test(p.text)) out.push({ text: p.first + ' (' + p.age + ') har börjat: ' + p.text.toLowerCase() + '.' });
        else if (p.kind === 'retired' && q.kind !== 'retired') out.push({ text: p.first + ' har gått i pension.' });
        else if (p.kind === 'work' && q.kind === 'jobless') out.push({ text: p.first + ' har fått jobb som ' + p.title + '.' });
        else if (p.kind === 'jobless' && q.kind === 'work') out.push({ text: p.first + ' har förlorat jobbet och söker nytt.' });
        else if (p.kind === 'work' && q.kind === 'work') out.push({ text: p.first + ' har bytt jobb och är nu ' + p.title + '.' });
        else if (p.kind === 'study' && q.kind !== 'study') out.push({ text: p.first + ' har börjat plugga på universitetet.' });
      }
      return out;
    }
  };
})();
