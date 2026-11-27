/* Borgmästaren – årstidsbundet väder, snötäcke, töväder och snö på vägarna (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Vädertyper. precip: null | 'rain' | 'snow'. cloud/wind 0–1 påverkar solceller, vindkraft och grafik.
   * Snöfall finns ENDAST i vintersäsongens tabell – det kan aldrig snöa vår, sommar eller höst.
   */
  const TYPES = {
    klart: { name: 'Klart', icon: 'sun', precip: null, intensity: 0, cloud: 0.1, wind: 0.2 },
    sol: { name: 'Soligt', icon: 'sun', precip: null, intensity: 0, cloud: 0, wind: 0.1 },
    molnigt: { name: 'Molnigt', icon: 'cloud', precip: null, intensity: 0, cloud: 0.7, wind: 0.3 },
    lattregn: { name: 'Lätt vårregn', icon: 'rain', precip: 'rain', intensity: 0.35, cloud: 0.7, wind: 0.2 },
    skurar: { name: 'Sommarskurar', icon: 'rain', precip: 'rain', intensity: 0.7, cloud: 0.6, wind: 0.3 },
    blasigt: { name: 'Blåsigt', icon: 'wind', precip: null, intensity: 0, cloud: 0.5, wind: 1 },
    hostregn: { name: 'Höstregn', icon: 'rain', precip: 'rain', intensity: 0.85, cloud: 0.9, wind: 0.6 },
    kallt: { name: 'Kallt och klart', icon: 'sun', precip: null, intensity: 0, cloud: 0.05, wind: 0.2 },
    snofall: { name: 'Snöfall', icon: 'snow', precip: 'snow', intensity: 0.8, cloud: 0.9, wind: 0.4 },
    tovader: { name: 'Töväder', icon: 'cloud', precip: null, intensity: 0, cloud: 0.8, wind: 0.3 }
  };

  /** Text när vädret slår om till en viss typ. Andra fältet används efter nederbörd. */
  const CHANGE_TEXT = {
    klart: ['Klart väder', 'Uppehåll – solen tittar fram'],
    sol: ['Strålande sol', 'Uppehåll – solen tittar fram'],
    molnigt: ['Molnen drar in', 'Uppehåll, men fortsatt mulet'],
    lattregn: ['Det börjar regna'],
    skurar: ['Regnskurar drar in – det kan åska'],
    hostregn: ['Höstregnet öser ner'],
    blasigt: ['Det blåser upp ordentligt'],
    kallt: ['Kallt och klart', 'Snöfallet har upphört – kallt och klart'],
    snofall: ['Det börjar snöa!'],
    tovader: ['Töväder – snön börjar smälta']
  };

  /** Väderperioder per årstid: [typ, sannolikhet, min dagar, max dagar]. */
  const SPELLS = {
    spring: [
      ['klart', 0.62, 2, 5],
      ['lattregn', 0.22, 1, 1],
      ['molnigt', 0.16, 1, 2]
    ],
    summer: [
      ['sol', 0.68, 2, 6],
      ['skurar', 0.2, 1, 1],
      ['molnigt', 0.12, 1, 2]
    ],
    autumn: [
      ['blasigt', 0.3, 1, 3],
      ['hostregn', 0.32, 1, 2],
      ['molnigt', 0.2, 1, 3],
      ['klart', 0.18, 1, 2]
    ],
    winter: [
      ['kallt', 0.42, 2, 5],
      ['snofall', 0.28, 1, 2], // snöfall varar 1–2 speldagar i taget
      ['tovader', 0.2, 1, 3],
      ['molnigt', 0.1, 1, 2]
    ]
  };

  const TEMP = {
    klart: { spring: [4, 13], summer: [17, 24], autumn: [5, 12], winter: [-6, -1] },
    sol: { spring: [8, 15], summer: [19, 27], autumn: [8, 14], winter: [-5, -1] },
    molnigt: { spring: [3, 10], summer: [15, 20], autumn: [4, 10], winter: [-4, 0] },
    lattregn: { spring: [4, 10] },
    skurar: { summer: [15, 21] },
    blasigt: { autumn: [3, 9] },
    hostregn: { autumn: [4, 10] },
    kallt: { winter: [-14, -4] },
    snofall: { winter: [-6, -1] },
    tovader: { winter: [1, 5] }
  };

  /** Snödjup (cm) -> visuellt snöstadium 0–3. */
  function stage(depth) {
    if (depth <= 0.5) return 0;
    if (depth < 4) return 1;
    if (depth < 10) return 2;
    return 3;
  }

  BM.Weather = {
    /** Kort text om vad som händer när vädret slår om från prev till cur. */
    changeText(prev, cur) {
      const t = CHANGE_TEXT[cur];
      if (!t) return '';
      const wasWet = prev && TYPES[prev] && TYPES[prev].precip;
      return wasWet && t[1] ? t[1] : t[0];
    },

    TYPES: TYPES,
    SPELLS: SPELLS,
    stage: stage,

    /** Skapar/kompletterar väderobjektet (även från äldre sparfiler). */
    normalize(w, month) {
      const o = Object.assign({ current: 'klart', daysLeft: 0, snowDepth: 0, snowCover: 0, precipitationDaysLeft: 0, temp: 8, flags: {} }, w || {});
      if (!TYPES[o.current]) o.current = 'klart';
      const season = BM.seasonOf(month == null ? 2 : month).id;
      // Strikt regel: inget snöfall utanför vintern
      if (season !== 'winter' && TYPES[o.current].precip === 'snow') {
        o.current = SPELLS[season][0][0];
        o.daysLeft = 0;
        o.precipitationDaysLeft = 0;
      }
      if (season === 'summer' || season === 'autumn') o.snowDepth = 0;
      o.snowDepth = Math.max(0, +o.snowDepth || 0);
      o.snowCover = Math.min(1, o.snowDepth / 10);
      o.flags = Object.assign({}, o.flags || {});
      return o;
    },

    canSnow(month) {
      return BM.seasonOf(month).id === 'winter';
    },

    type(w) {
      return TYPES[w.current] || TYPES.klart;
    },

    label(w) {
      const t = this.type(w);
      const tr = Math.round(w.temp);
      let s = t.name + ', ' + (tr > 0 ? '+' : tr < 0 ? '−' : '') + Math.abs(tr) + ' °C';
      if (w.snowDepth > 0.5) s += ', snödjup ' + Math.round(w.snowDepth) + ' cm';
      return s;
    },

    _roll(sim, season) {
      const list = SPELLS[season];
      const rnd = sim.rnd;
      const w = sim.weather;
      let r = rnd();
      let pick = list[list.length - 1];
      for (const e of list) {
        if (r < e[1]) {
          pick = e;
          break;
        }
        r -= e[1];
      }
      // Undvik två snöfall direkt efter varandra – vintervädret växlar mellan uppehåll och snö
      if (pick[0] === 'snofall' && w.current === 'snofall') pick = list[0];
      w.current = pick[0];
      w.daysLeft = pick[2] + Math.floor(rnd() * (pick[3] - pick[2] + 1));
      const tr = (TEMP[pick[0]] && TEMP[pick[0]][season]) || [2, 8];
      w.baseTemp = tr[0] + rnd() * (tr[1] - tr[0]);
    },

    /** Körs en gång per speldag. Returnerar händelser för notiser. */
    daily(sim) {
      const w = sim.weather;
      const season = sim.season.id;
      const rnd = sim.rnd;
      const prevType = w.current;
      const prevDepth = w.snowDepth;
      w.daysLeft--;
      const allowed = SPELLS[season].some((e) => e[0] === w.current);
      if (w.daysLeft <= 0 || !allowed) this._roll(sim, season);
      if (season !== 'winter' && TYPES[w.current].precip === 'snow') this._roll(sim, season);
      const t = TYPES[w.current];
      w.temp = (w.baseTemp != null ? w.baseTemp : 6) + (rnd() - 0.5) * 2;
      // Snö faller bara i minusgrader, töväder innebär plusgrader
      if (t.precip === 'snow') w.temp = Math.min(w.temp, -0.6);
      else if (w.current === 'tovader') w.temp = Math.max(w.temp, 0.6);

      if (t.precip === 'snow') {
        w.snowDepth = Math.min(30, w.snowDepth + 3 + rnd() * 5);
        w.precipitationDaysLeft = w.daysLeft;
      } else {
        w.precipitationDaysLeft = 0;
        if (season === 'winter') {
          if (w.current === 'tovader') w.snowDepth -= 6 + rnd() * 6;
          else w.snowDepth -= 0.5; // snön ligger kvar i kylan och sjunker bara ihop långsamt
        } else if (season === 'spring') {
          // Våren: all kvarvarande snö smälter bort helt under de första dagarna i mars
          w.snowDepth -= 9 + rnd() * 4;
          if (sim.date.month > 2 || sim.date.day >= 4) w.snowDepth = 0;
        } else w.snowDepth = 0;
      }
      if (w.snowDepth < 0.5) w.snowDepth = 0;
      w.snowCover = Math.min(1, w.snowDepth / 10);

      this._roadSnow(sim, t, season, prevDepth);
      this._notify(sim, prevType, prevDepth, season);
    },

    /** Snö på vägarna: byggs upp under snöfall, töar bort vid mildväder och plogas av driftdepåns plogbilar. */
    _roadSnow(sim, t, season, prevDepth) {
      const world = sim.world;
      const n = world.n;
      const rs = world.roadSnow;
      const depth = sim.weather.snowDepth;
      let changed = false;
      if (t.precip === 'snow') {
        for (let i = 0; i < n; i++) {
          if (!world.road[i]) continue;
          if (rs[i] < 3) {
            rs[i]++;
            changed = true;
          }
        }
      } else if (season === 'winter' && depth > 0 && sim.weather.current !== 'tovader') {
        // Kalla uppehållsdagar: trafiken packar ihop det djupaste snölagret
        for (let i = 0; i < n; i++) {
          if (rs[i] === 3 && (i * 7 + sim.date.day) % 3 === 0) {
            rs[i] = 2;
            changed = true;
          }
        }
      } else if (depth <= 0 || season !== 'winter' || sim.weather.current === 'tovader') {
        const drop = depth <= 0 || season !== 'winter' ? 3 : 1;
        for (let i = 0; i < n; i++) {
          if (!rs[i]) continue;
          rs[i] = Math.max(0, rs[i] - drop);
          changed = true;
        }
      }
      if (changed || stage(prevDepth) !== stage(depth)) world.snowChangedAll();
      this.updateStats(sim);
    },

    updateStats(sim) {
      const world = sim.world;
      let roads = 0;
      let snowy = 0;
      let deep = 0;
      for (let i = 0; i < world.n; i++) {
        if (!world.road[i]) continue;
        roads++;
        if (world.roadSnow[i]) snowy++;
        if (world.roadSnow[i] >= 2) deep++;
      }
      sim.stats.snow = { roads: roads, snowy: snowy, deep: deep, share: roads ? snowy / roads : 0 };
    },

    _notify(sim, prevType, prevDepth, season) {
      const w = sim.weather;
      const f = w.flags;
      const cur = w.current;
      if (cur === 'snofall' && prevType !== 'snofall') {
        if (!f.firstSnow) {
          f.firstSnow = true;
          sim.notify('weather', 'Vinterns första snö faller över ' + sim.cityName + '! Snön lägger sig på mark, tak och vägar.');
        } else if (prevDepth < 1) {
          sim.notify('weather', 'Det har börjat snöa igen. Snötäcket växer under ' + (w.daysLeft > 1 ? 'ett par dagar' : 'dagen') + '.');
        }
        sim.emit('weather', w);
      } else if (cur === 'tovader' && prevType !== 'tovader' && w.snowDepth > 0) {
        sim.notify('weather', 'Töväder – milda vindar får snön att smälta.');
        sim.emit('weather', w);
      } else if (cur === 'blasigt' && prevType !== 'blasigt' && !f.storm) {
        f.storm = true;
        sim.notify('weather', 'Höststormarna drar in – blåsigt väder ger extra fart åt vindkraftverken.');
        sim.emit('weather', w);
      } else if (prevType !== cur) sim.emit('weather', w);
      if (prevDepth > 0 && w.snowDepth === 0) {
        if (season === 'spring') sim.notify('weather', 'Vårsolen har smält bort den sista snön. Barmark i hela ' + sim.cityName + '!');
        else if (season === 'winter') sim.notify('weather', 'Snön har töat bort – barmark igen, åtminstone till nästa snöfall.');
      }
    },

    /** Ny årstid: nollställ säsongsflaggor och välj ett väder som hör till årstiden. */
    seasonChanged(sim) {
      sim.weather.flags = {};
      this._roll(sim, sim.season.id);
    },

    /* ---------------- Effekter ---------------- */
    solarFactor(w, season) {
      const t = TYPES[w.current] || TYPES.klart;
      let f = 1 - 0.55 * t.cloud;
      if (season === 'winter') f *= 0.55;
      else if (season === 'autumn') f *= 0.85;
      else if (season === 'summer') f *= 1.1;
      if (w.snowDepth > 4) f *= 0.6; // snö på panelerna
      return f;
    },
    windFactor(w) {
      const t = TYPES[w.current] || TYPES.klart;
      return 0.85 + 0.45 * t.wind;
    },
    fireFactor(w, season) {
      const t = TYPES[w.current] || TYPES.klart;
      if (t.precip) return 0.5;
      if (w.current === 'sol' && season === 'summer') return 1.6;
      return season === 'winter' ? 0.9 : 1;
    },

    /** Visuellt tillstånd för marken, träden och byggnaderna. */
    visual(sim) {
      if (!sim) return { ground: 'summer', foliage: 'summer', bmode: null, snowStage: 0 };
      const season = sim.season.id;
      const st = stage(sim.weather.snowDepth);
      if (st > 0) return { ground: 'snow' + st, foliage: st >= 2 ? 'snow' : 'winter', bmode: st >= 2 ? 'snow' : 'winter', snowStage: st };
      if (season === 'winter') return { ground: 'winter', foliage: 'winter', bmode: 'winter', snowStage: 0 };
      if (season === 'autumn') return { ground: 'autumn', foliage: 'autumn', bmode: 'autumn', snowStage: 0 };
      if (season === 'spring') return { ground: 'spring', foliage: 'spring', bmode: null, snowStage: 0 };
      return { ground: 'summer', foliage: 'summer', bmode: null, snowStage: 0 };
    }
  };
})();
