/* Borgmästaren – kollektivtrafik: busslinjer mellan bussdepå och busshållplatser (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const N4 = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  BM.Transit = {
    /** Märker upp sammanhängande vägnät (4-grannar). */
    roadComponents(world) {
      const n = world.n;
      const S = world.size;
      const comp = new Int32Array(n).fill(-1);
      let id = 0;
      const st = [];
      for (let i = 0; i < n; i++) {
        if (!world.road[i] || comp[i] >= 0) continue;
        comp[i] = id;
        st.push(i);
        while (st.length) {
          const k = st.pop();
          const x = k % S;
          const y = (k / S) | 0;
          for (const [dx, dy] of N4) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
            const kk = ny * S + nx;
            if (world.road[kk] && comp[kk] < 0) {
              comp[kk] = id;
              st.push(kk);
            }
          }
        }
        id++;
      }
      return comp;
    },

    _entrance(world, b) {
      for (let i = 0; i < b.w; i++) {
        if (world.hasRoad(b.x + i, b.y + b.h)) return world.idx(b.x + i, b.y + b.h);
        if (world.hasRoad(b.x + i, b.y - 1)) return world.idx(b.x + i, b.y - 1);
      }
      for (let j = 0; j < b.h; j++) {
        if (world.hasRoad(b.x + b.w, b.y + j)) return world.idx(b.x + b.w, b.y + j);
        if (world.hasRoad(b.x - 1, b.y + j)) return world.idx(b.x - 1, b.y + j);
      }
      return -1;
    },

    /**
     * Bygger linjer: varje hållplats knyts till närmaste bussdepå som når den via vägnätet.
     * En linje kräver minst två hållplatser. Hållplatserna besöks i en rundslinga (närmaste granne).
     */
    compute(sim) {
      const w = sim.world;
      const depots = [];
      const stops = [];
      for (const b of w.buildings.values()) {
        if (b.type === 'busdepot') {
          b.line = null;
          if (b.constr === 0) depots.push(b);
        } else if (b.type === 'busstop') {
          b.lineOk = false;
          b.lineId = 0;
          b.lineEff = 0;
          if (b.constr === 0) stops.push(b);
        }
      }
      const st = { lines: 0, stops: stops.length, served: 0, buses: 0, riders: sim.stats.transit ? sim.stats.transit.riders : 0 };
      sim.stats.transit = st;
      if (!depots.length || stops.length < 2) return;
      const comp = this.roadComponents(w);
      const assign = new Map();
      for (const s of stops) {
        const e = this._entrance(w, s);
        if (e < 0) continue;
        let best = null;
        let bd = Infinity;
        for (const d of depots) {
          const de = this._entrance(w, d);
          if (de < 0 || comp[de] !== comp[e]) continue;
          const dist = Math.hypot(s.x - d.x, s.y - d.y);
          if (dist <= BM.BUILDINGS.busdepot.lineRadius && dist < bd) {
            bd = dist;
            best = d;
          }
        }
        if (best) {
          if (!assign.has(best.id)) assign.set(best.id, []);
          assign.get(best.id).push(s);
        }
      }
      for (const d of depots) {
        const list = assign.get(d.id) || [];
        if (list.length < 2) continue;
        // Rundslinga: närmaste granne från depån
        const order = [];
        let cx = d.x;
        let cy = d.y;
        const rest = list.slice();
        while (rest.length) {
          let bi = 0;
          let bdist = Infinity;
          for (let i = 0; i < rest.length; i++) {
            const dd = Math.hypot(rest[i].x - cx, rest[i].y - cy);
            if (dd < bdist) {
              bdist = dd;
              bi = i;
            }
          }
          const s = rest.splice(bi, 1)[0];
          order.push(s.id);
          cx = s.x;
          cy = s.y;
        }
        const def = BM.BUILDINGS.busdepot;
        const eff = d.powered ? 1 : 0.4;
        const buses = Math.max(1, Math.min(def.buses, Math.round(Math.ceil(order.length / 2) * (d.powered ? 1 : 0.5))));
        d.line = { stops: order, buses: buses, eff: eff };
        for (const s of list) {
          s.lineOk = true;
          s.lineId = d.id;
          s.lineEff = eff;
        }
        st.lines++;
        st.served += list.length;
        st.buses += buses;
      }
    },

    /** Resenärer per månad och biljettintäkt efter att täckningen räknats ut. */
    ridership(sim) {
      const st = sim.stats.transit;
      if (!st) return;
      let units = 0;
      for (const b of sim.world.buildings.values()) if (b.type === 'busstop') units += b.served || 0;
      const fee = BM.FEE_KEYS.find((f) => f.key === 'transit');
      const p = BM.feePressure(sim.taxes.fees.transit, fee);
      // Dyr biljett minskar resandet, billig ökar det något
      const fare = p > 0 ? 1 - 0.55 * p : 1 + 0.15 * Math.min(1, -p);
      st.riders = Math.round(units * 0.35 * fare);
    }
  };
})();
