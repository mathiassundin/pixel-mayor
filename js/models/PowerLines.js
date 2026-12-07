/* Borgmästaren – kraftledningar som inte längre behövs rivs av sig själva (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const N4 = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];
  // Så många ledningsändar prövas högst per dag, så att en stor stad inte blir långsam
  const MAX_TESTS = 60;

  BM.PowerLines = {
    /**
     * När husen når elen via varandra behövs inte längre ledningen som först försörjde dem. Ledningen kortas då
     * från änden, en ruta i taget, så länge inget i elnätet tappar kontakten med något det hänger ihop med i dag.
     *
     * Bara ändar av strömförande ledningar som ligger inom 2 rutor från ett färdigt hus prövas. En ledning som
     * spelaren har dragit ut till mark där inget är byggt än lämnas alltså orörd. Grannarna räknas med samma regler
     * som elnätet (se Simulation.computePower): ledningar hänger ihop med ledningar intill, och byggnader och
     * ledningar når varandra inom 2 rutor. En ledning med el-fel räknas inte som en förbindelse.
     *
     * Returnerar antalet borttagna ledningsrutor.
     */
    prune(sim) {
      const w = sim.world;
      const S = w.size;
      const n = w.n;
      const live = (k) => w.powerLine[k] && !w.fault[k];

      // Grannar till en nod: rutindex (ledning) eller n + byggnads-id. skip = ledningsrutan som prövas.
      const neighbors = (node, skip, out) => {
        out.length = 0;
        if (node < n) {
          const x = node % S;
          const y = (node / S) | 0;
          for (const [dx, dy] of N4) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
            const k = ny * S + nx;
            if (k !== skip && live(k)) out.push(k);
          }
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
              const id = w.bldg[ny * S + nx];
              if (id >= 0 && out.indexOf(n + id) < 0) out.push(n + id);
            }
          return out;
        }
        const b = w.buildings.get(node - n);
        if (!b) return out;
        for (let yy = b.y - 2; yy < b.y + b.h + 2; yy++)
          for (let xx = b.x - 2; xx < b.x + b.w + 2; xx++) {
            if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
            const k = yy * S + xx;
            const inside = xx >= b.x && xx < b.x + b.w && yy >= b.y && yy < b.y + b.h;
            if (!inside) {
              const id = w.bldg[k];
              if (id >= 0 && id !== b.id) out.push(n + id);
            }
            if (k !== skip && live(k)) out.push(k);
          }
        return out;
      };

      /** Hänger alla grannar till ledningsrutan k fortfarande ihop utan den? */
      const redundant = (k) => {
        const nbs = neighbors(k, -1, []).slice();
        if (nbs.length <= 1) return true;
        const want = new Set(nbs);
        const seen = new Set([nbs[0]]);
        const queue = [nbs[0]];
        want.delete(nbs[0]);
        const tmp = [];
        while (queue.length && want.size) {
          const node = queue.pop();
          for (const nb of neighbors(node, k, tmp)) {
            if (seen.has(nb)) continue;
            seen.add(nb);
            want.delete(nb);
            queue.push(nb);
          }
        }
        return want.size === 0;
      };

      // Ett färdigt hus eller en färdig byggnad (inte en obebyggd tomt, ett bygge eller en ruin)
      const built = (id) => {
        const b = id >= 0 ? w.buildings.get(id) : null;
        if (!b || b.constr > 0 || b.type === 'ruin') return false;
        return !(BM.BUILDINGS[b.type].growable && b.level === 0);
      };
      const nearBuilt = (x, y) => {
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < S && ny < S && built(w.bldg[ny * S + nx])) return true;
          }
        return false;
      };
      // En ände: en strömförande ledning med högst en ledning intill, som inte delar ruta med en tomt
      const candidate = (k) => {
        if (!live(k) || !w.lineLive[k] || w.bldg[k] >= 0) return false;
        const x = k % S;
        const y = (k / S) | 0;
        let deg = 0;
        for (const [dx, dy] of N4) if (w.hasLine(x + dx, y + dy)) deg++;
        return deg <= 1 && nearBuilt(x, y);
      };

      const queue = [];
      for (let k = 0; k < n; k++) if (candidate(k)) queue.push(k);
      let removed = 0;
      let tests = 0;
      while (queue.length && tests < MAX_TESTS) {
        const k = queue.pop();
        if (!candidate(k)) continue;
        tests++;
        if (!redundant(k)) continue;
        const x = k % S;
        const y = (k / S) | 0;
        w.setPowerLine(x, y, 0);
        removed++;
        // Rutan bredvid kan nu ha blivit ledningens nya ände
        for (const [dx, dy] of N4) if (w.inB(x + dx, y + dy) && w.powerLine[w.idx(x + dx, y + dy)]) queue.push(w.idx(x + dx, y + dy));
      }
      return removed;
    }
  };
})();
