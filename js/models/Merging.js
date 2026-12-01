/* Borgmästaren – sammanslagning av två likadana zonbyggnader till en större byggnad på två rutor (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  // Riktningar: 0 = +x, 1 = +y, 2 = -x, 3 = -y. +x och +y vetter mot betraktaren.
  const DIRS = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
  ];

  BM.Merging = {
    DIRS: DIRS,

    /**
     * Avgör om två intilliggande rutor får slås samman och åt vilket håll huvudentrén ska vetta.
     * (ax, ay) är rutan med lägst koordinat och grannen ligger på +x eller +y.
     *  - 'side':    båda rutorna gränsar till samma väg. Entrén vetter mot den vägen.
     *  - 'through': den främre rutan gränsar till en väg och rutan bakom till en annan väg.
     *  - 'depth':   den främre rutan gränsar till en väg och rutan bakom ligger i andra raden.
     * På djupet vetter entrén alltid mot vägen vid den främre rutan.
     * Går det att välja väljs en sida som syns på kartan. Returnerar { kind, front } eller null.
     */
    layout(world, ax, ay, bx, by) {
      const alongX = bx !== ax;
      const A = [ax, ay];
      const B = [bx, by];
      const road = (t, d) => world.hasRoad(t[0] + DIRS[d][0], t[1] + DIRS[d][1]);
      const perp = alongX ? [1, 3] : [0, 2];
      const ends = alongX ? [0, 2] : [1, 3];
      const side = (d) => (road(A, d) && road(B, d) ? { kind: 'side', front: d } : null);
      const depth = (d) => (road(d < 2 ? B : A, d) ? { kind: 'depth', front: d } : null);
      const through = (d) => {
        const front = d < 2 ? B : A;
        const rear = d < 2 ? A : B;
        // Den bakre rutan har en egen väg, i bortre änden eller längs en sida där den främre saknar väg
        const own = road(rear, (d + 2) % 4) || perp.some((p) => road(rear, p) && !road(front, p));
        return own && road(front, d) ? { kind: 'through', front: d } : null;
      };
      return side(perp[0]) || through(ends[0]) || side(perp[1]) || through(ends[1]) || depth(ends[0]) || depth(ends[1]);
    },

    /** Har huset den trivsel och utvecklingspotential som krävs? */
    ready(sim, b) {
      const def = BM.BUILDINGS[b.type];
      const M = BM.MERGE;
      if (!def.growable || b.merged || b.level < M.minLevel || b.constr > 0) return false;
      if (!b.powered || !b.watered || b.happy < M.minHappy || b.levelAge < M.minAge) return false;
      if (sim.stats.demand[def.kind] <= 0) return false;
      if (b.occ < BM.levelStats(b).cap * 0.6) return false;
      return !BM.Events.activeAt(sim, b.id);
    },

    /** En gång per dag: slår ihop par som är redo. */
    daily(sim) {
      const w = sim.world;
      const used = new Set();
      for (const a of Array.from(w.buildings.values())) {
        if (a.merged) {
          this._keepFront(w, a);
          continue;
        }
        if (used.has(a.id) || !this.ready(sim, a)) continue;
        // Grannarna prövas i slumpad ordning, så att hus slås samman lika ofta längs vägen som på djupet
        const first = sim.rnd() < 0.5 ? 0 : 1;
        for (const d of [first, 1 - first]) {
          const b = w.buildingAt(a.x + DIRS[d][0], a.y + DIRS[d][1]);
          if (!b || b.type !== a.type || b.level !== a.level || used.has(b.id) || !this.ready(sim, b)) continue;
          if (w.zoneAt(a.x, a.y) !== w.zoneAt(b.x, b.y)) continue;
          const lay = this.layout(w, a.x, a.y, b.x, b.y);
          if (!lay || sim.rnd() >= BM.MERGE.chance) continue;
          used.add(a.id);
          used.add(b.id);
          this.merge(sim, a, b, lay);
          break;
        }
      }
    },

    /** Slår samman a och b (a har lägst koordinat). Invånare och anställda följer med. */
    merge(sim, a, b, lay) {
      const w = sim.world;
      const before = BM.buildingName(a).toLowerCase();
      const occ = a.occ + b.occ;
      const mix = (k) => (occ > 0 ? (a[k] * a.occ + b[k] * b.occ) / occ : (a[k] + b[k]) / 2);
      const o = {
        id: a.id,
        merged: true,
        front: lay.front,
        w: b.x !== a.x ? 2 : 1,
        h: b.y !== a.y ? 2 : 1,
        level: a.level,
        occ: occ,
        happy: mix('happy'),
        edu: mix('edu'),
        constr: BM.GROWTH.merge,
        variant: a.variant,
        age: Math.max(a.age, b.age)
      };
      w.removeBuilding(a.id);
      w.removeBuilding(b.id);
      const m = w.addBuilding(a.type, a.x, a.y, o);
      m.cov = a.cov;
      sim.netDirty = true;
      if (!sim.flags.firstMerge || !sim.cooldowns.merge) {
        const name = BM.buildingName(m).toLowerCase();
        const why = {
          side: 'De låg bredvid varandra längs samma väg.',
          through: 'Huset går genom kvarteret och har entrén mot den främre vägen.',
          depth: 'De låg bakom varandra. Entrén vetter mot vägen vid den främre rutan.'
        }[lay.kind];
        sim.notify('merge', 'Två hus (' + before + ') har slagits samman till ' + name + ' med plats för fler. ' + (sim.flags.firstMerge ? '' : why), m.x, m.y);
        sim.flags.firstMerge = true;
        sim.cooldowns.merge = 30;
      }
      sim.emit('merged', m);
      return m;
    },

    /** Om vägen vid entrén har rivits flyttas entrén till en annan sida som har väg. */
    _keepFront(w, b) {
      if (b.front >= 0 && w.roadsOnSide(b.x, b.y, b.w, b.h, b.front).length) return;
      const d = [1, 0, 3, 2].find((s) => w.roadsOnSide(b.x, b.y, b.w, b.h, s).length);
      if (d != null) b.front = d;
    }
  };
})();
