/* Borgmästaren – jordbruk: åkermark som spelaren målar ut, bondgårdar och åkrar som växer fram av sig själva (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * cost: pris per ruta. minArea: minsta sammanhängande yta för en gård. perStead: rutor per bondgård.
   * plough: nya åkerrutor per gård och dag. jobs: arbetstillfällen per åkerruta.
   * income: intäkt per bemannad åkerruta och månad, gånger årstidens faktor (i snitt 1 över året).
   * family: så stor del av arbetet klarar gårdens familj utan att anställa någon.
   * feeds: hur många invånare en bemannad åkerruta ger mat åt. happy: trivsel när maten räcker till alla.
   * indShare: hur stor del av jordbruksjobben som minskar behovet av industri.
   */
  BM.FARM = {
    cost: 20,
    minArea: 9,
    perStead: 48,
    plough: 2,
    jobs: 0.4,
    income: 1.4,
    season: { spring: 0.8, summer: 1.1, autumn: 1.7, winter: 0.4 },
    family: 0.3,
    feeds: 4,
    happy: 4,
    indShare: 0.6
  };

  /** Grödor. world.farm: 0 = ingen åkermark, 1 = utmålad men inte odlad, 2 och uppåt = gröda (index + 2). */
  BM.CROPS = [
    { id: 'wheat', name: 'Vete', share: 0.3 },
    { id: 'rape', name: 'Raps', share: 0.18 },
    { id: 'potato', name: 'Potatis', share: 0.17 },
    { id: 'corn', name: 'Majs', share: 0.13 },
    { id: 'pasture', name: 'Betesmark', share: 0.22 }
  ];

  const N4 = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  BM.Farming = {
    /** Läget när staden inte har något jordbruk. */
    empty() {
      return { area: 0, fields: 0, steads: 0, jobs: 0, workers: 0, staff: 0, food: 0, idle: 0 };
    },

    cropAt(world, k) {
      return world.farm[k] >= 2 ? BM.CROPS[world.farm[k] - 2] : null;
    },

    /** Grödan bestäms i sammanhängande fält på några rutor, förskjutna som tegel så att de ser naturliga ut. */
    _cropFor(x, y) {
      const row = Math.floor(y / 4);
      const col = Math.floor((x + (row % 2) * 2) / 5);
      let r = BM.hash2(col, row, 509);
      for (let i = 0; i < BM.CROPS.length; i++) {
        if (r < BM.CROPS[i].share) return i + 2;
        r -= BM.CROPS[i].share;
      }
      return 2;
    },

    /**
     * Sammanhängande jordbruksområden (4-grannar). Gårdarna räknas in i området de hör till.
     * connected: någon ruta eller gård ligger vid en väg.
     */
    areas(world) {
      const S = world.size;
      const seen = new Uint8Array(world.n);
      const steadAt = (k) => {
        const b = world.bldg[k] >= 0 ? world.buildings.get(world.bldg[k]) : null;
        return b && b.type === 'gard' ? b : null;
      };
      const out = [];
      for (let start = 0; start < world.n; start++) {
        if (seen[start] || !(world.farm[start] || steadAt(start))) continue;
        const a = { tiles: [], steads: [], connected: false };
        const stack = [start];
        seen[start] = 1;
        while (stack.length) {
          const k = stack.pop();
          const b = world.farm[k] ? null : steadAt(k);
          if (!b) a.tiles.push(k);
          else if (a.steads.indexOf(b) < 0) a.steads.push(b);
          const x = k % S;
          const y = (k / S) | 0;
          for (const [dx, dy] of N4) {
            const nx = x + dx;
            const ny = y + dy;
            if (!world.inB(nx, ny)) continue;
            const nk = ny * S + nx;
            if (world.road[nk]) a.connected = true;
            if (seen[nk] || !(world.farm[nk] || steadAt(nk))) continue;
            seen[nk] = 1;
            stack.push(nk);
          }
        }
        a.size = a.tiles.length + a.steads.length * 4;
        out.push(a);
      }
      return out;
    },

    /** Området som en ruta eller gård hör till. */
    areaAt(world, x, y) {
      const k = world.idx(x, y);
      const b = world.buildingAt(x, y);
      return this.areas(world).find((a) => (b ? a.steads.indexOf(b) >= 0 : a.tiles.indexOf(k) >= 0)) || null;
    },

    /** Varför ett område inte brukas, eller null när allt är som det ska. */
    problem(world, a) {
      if (!a.connected) return 'Saknar väg. Minst en ruta i området måste ligga intill en väg.';
      if (a.size < BM.FARM.minArea) return 'För litet. Måla minst ' + BM.FARM.minArea + ' rutor som hänger ihop.';
      if (!a.steads.length && !this._site(world, a)) return 'Bondgården får inte plats. Den behöver 2×2 rutor.';
      return null;
    },

    /** Bästa platsen för en bondgård: helst vid en väg, utan kraftledning och långt från områdets andra gårdar. */
    _site(world, a) {
      const S = world.size;
      const set = new Set(a.tiles);
      let best = null;
      let bestScore = -Infinity;
      let mx = 0;
      let my = 0;
      for (const k of a.tiles) {
        mx += k % S;
        my += (k / S) | 0;
      }
      mx /= a.tiles.length || 1;
      my /= a.tiles.length || 1;
      for (const k of a.tiles) {
        const x = k % S;
        const y = (k / S) | 0;
        if (x + 1 >= S || y + 1 >= S) continue;
        const four = [k, k + 1, k + S, k + S + 1];
        if (!four.every((q) => set.has(q))) continue;
        let score = world.roadAdjacent(x, y, 2, 2) ? 100 : 0;
        // Måste gården byggas på en ledning ersätter den ledningen
        score -= four.filter((q) => world.powerLine[q]).length * 12;
        if (a.steads.length) score += Math.min(...a.steads.map((b) => Math.hypot(b.x - x, b.y - y))) * 4;
        else score -= Math.hypot(x - mx, y - my);
        if (score > bestScore) {
          bestScore = score;
          best = { x: x, y: y };
        }
      }
      return best;
    },

    /** En gång per dag: bygger gårdar, plöjer upp nya åkrar och räknar om läget. */
    daily(sim) {
      const w = sim.world;
      const F = BM.FARM;
      const S = w.size;
      const areas = this.areas(w);
      for (const a of areas) {
        if (!a.connected || a.size < F.minArea) continue;
        const want = Math.max(1, Math.round(a.size / F.perStead));
        if (a.steads.length < want && !a.steads.some((b) => b.constr > 0)) {
          const site = this._site(w, a);
          if (site) {
            // Gårdarna i samma område får olika utseende i tur och ordning
            const first = a.steads.length ? a.steads[a.steads.length - 1].variant + 1 : Math.floor(BM.hash2(site.x, site.y, 97) * 3);
            const b = w.addBuilding('gard', site.x, site.y, { variant: first % 3 });
            sim.markNetworksDirty();
            a.steads.push(b);
            a.tiles = a.tiles.filter((k) => w.farm[k]);
            if (!sim.flags.firstFarm) {
              sim.flags.firstFarm = true;
              sim.notify('farm', 'Den första bondgården byggs! När den är klar plöjs åkrarna upp runt omkring. Skörden på hösten ger störst inkomst.', b.x, b.y);
            }
          }
        }
        const ready = a.steads.filter((b) => b.constr === 0);
        if (!ready.length) continue;
        const dist = (k) => Math.min(...ready.map((b) => Math.hypot((k % S) + 0.5 - b.x - 1, ((k / S) | 0) + 0.5 - b.y - 1)));
        const todo = a.tiles.filter((k) => w.farm[k] === 1);
        if (!todo.length) continue;
        const next = todo.map((k) => [dist(k), k]).sort((p, q) => p[0] - q[0]);
        for (const [, k] of next.slice(0, ready.length * F.plough)) w.setFarm(k % S, (k / S) | 0, this._cropFor(k % S, (k / S) | 0));
      }
      this.refresh(sim, areas);
    },

    /** Räknar om åkrar, gårdar och arbetstillfällen. Bara områden med väg och en färdig gård brukas. */
    refresh(sim, known) {
      const w = sim.world;
      const out = this.empty();
      for (const a of known || this.areas(w)) {
        const fields = a.tiles.reduce((n, k) => n + (w.farm[k] >= 2 ? 1 : 0), 0);
        const active = a.connected && a.steads.some((b) => b.constr === 0);
        out.area += a.size;
        out.steads += a.steads.length;
        if (active) out.fields += fields;
        else out.idle += a.tiles.length;
      }
      out.jobs = Math.round(out.fields * BM.FARM.jobs);
      sim.stats.farm = out;
      this.staff(sim, sim.stats.workers, sim.stats.otherJobs);
    },

    /** Fördelar arbetskraft: familjen sköter en del själv och resten anställs bland dem som saknar annat jobb. */
    staff(sim, workers, otherJobs) {
      const f = sim.stats.farm;
      const family = Math.min(workers, f.jobs * BM.FARM.family);
      f.workers = BM.clamp(Math.max(family, workers - otherJobs), 0, f.jobs);
      f.staff = f.jobs > 0 ? f.workers / f.jobs : 0;
      const pop = sim.stats.population;
      f.food = pop > 0 ? Math.min(1, (f.fields * f.staff * BM.FARM.feeds) / pop) : 0;
    },

    /** Månadens intäkt från jordbruket. */
    income(sim) {
      const f = sim.stats.farm;
      return f.fields * f.staff * BM.FARM.income * BM.FARM.season[sim.season.id];
    }
  };
})();
