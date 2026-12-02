/* Borgmästaren – ångra de senaste byggena: vägar, ledningar, rör, tomter, åkrar och byggnader (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const MAX = 10; // så många byggen som går att ångra i rad
  const DAYS = 30; // ett bygge går att ångra så här många speldagar efteråt

  /**
   * Varje bygge sparas som en ändringslogg: hur rutorna såg ut före och efter, vilka byggnader som tillkom
   * och vilka (obebyggda tomter) som togs bort. Loggen förs av världen medan bygget pågår.
   */
  class UndoStack {
    constructor() {
      this.list = [];
    }

    clear() {
      this.list.length = 0;
    }

    /** Börjar logga ett bygge. */
    begin(sim) {
      sim.world.journal = { tiles: new Map(), added: [], removed: [] };
      return { cash: sim.cash };
    }

    /**
     * Avslutar loggen. Har något byggts sparas bygget så att det kan ångras.
     * label: vad som byggdes, t.ex. "Asfaltsväg, 12 rutor".
     */
    end(sim, start, label) {
      const w = sim.world;
      const j = w.journal;
      w.journal = null;
      if (!j || (!j.tiles.size && !j.added.length)) return null;
      const tiles = [];
      for (const [k, before] of j.tiles) tiles.push({ k: k, before: before, after: w.tileState(k) });
      const entry = { label: label, spent: Math.max(0, Math.round(start.cash - sim.cash)), tiles: tiles, added: j.added.slice(), removed: j.removed, tick: sim.tick };
      this.list.push(entry);
      if (this.list.length > MAX) this.list.shift();
      return entry;
    }

    /** Bygget som står på tur att ångras, eller null. Byggen som är för gamla tas bort. */
    top(sim) {
      const limit = DAYS * BM.C.TICKS_PER_DAY;
      while (this.list.length && sim.tick - this.list[0].tick > limit) this.list.shift();
      return this.list.length ? this.list[this.list.length - 1] : null;
    }

    /** Varför bygget inte längre går att ångra, eller null om det går. */
    blocked(sim, e) {
      const w = sim.world;
      for (const id of e.added) {
        const b = w.buildings.get(id);
        if (!b) return 'Något av det som byggdes har redan rivits eller slagits samman.';
        if (b.ups || b.upg) return BM.buildingName(b) + ' har byggts ut sedan dess.';
      }
      const added = new Set(e.added);
      for (const t of e.tiles) {
        const a = t.after;
        const k = t.k;
        if (w.road[k] !== a.road || w.pipe[k] !== a.pipe) return 'Vägar eller rör har ändrats där sedan bygget.';
        const id = w.bldg[k];
        // En tomt som har bebyggts har tagit över kraftledningen på rutan
        if (w.powerLine[k] !== a.powerLine && !added.has(id)) return 'Kraftledningarna har ändrats där sedan bygget.';
        if (id === a.bldg) continue;
        // På nyodlad mark kan det ha kommit en bondgård
        const b = id >= 0 ? w.buildings.get(id) : null;
        if (a.farm > 0 && (id < 0 || (b && BM.BUILDINGS[b.type].kind === 'farm'))) continue;
        return 'Något annat har byggts där sedan dess.';
      }
      return null;
    }

    /** Ångrar bygget. Returnerar { ok, entry, refund } eller { ok: false, reason }. */
    undo(sim) {
      const e = this.top(sim);
      if (!e) return { ok: false, reason: 'Det finns inget bygge att ångra.' };
      const reason = this.blocked(sim, e);
      if (reason) {
        // Bygget går inte att ångra, men de tidigare kan fortfarande gå
        this.list.pop();
        return { ok: false, reason: 'Det går inte att ångra ' + e.label.toLowerCase() + '. ' + reason };
      }
      const w = sim.world;
      for (const id of e.added) {
        const b = w.buildings.get(id);
        if (!b) continue;
        BM.Growth.displace(sim, b);
        w.removeBuilding(id);
      }
      // Bondgårdar som har kommit till på den nya åkermarken
      for (const t of e.tiles) {
        if (t.before.farm || !t.after.farm) continue;
        const b = w.buildingAt(t.k % w.size, (t.k / w.size) | 0);
        if (b && BM.BUILDINGS[b.type].kind === 'farm') {
          BM.Growth.displace(sim, b);
          w.removeBuilding(b.id);
        }
      }
      // Obebyggda tomter som bygget ersatte
      for (const r of e.removed) {
        if (w.buildings.get(r.id)) continue;
        const nb = w.addBuilding(r.type, r.x, r.y, { id: r.id, level: r.level, occ: r.occ, happy: r.happy, constr: r.constr, variant: r.variant, age: r.age, levelAge: r.levelAge, flip: r.flip, merged: r.merged, front: r.front, was: r.was, w: r.w, h: r.h });
        nb.edu = r.edu || 0;
      }
      for (const t of e.tiles) {
        const k = t.k;
        const s = t.before;
        w.terrain[k] = s.terrain;
        w.trees[k] = s.trees;
        w.road[k] = s.road;
        w.roadSnow[k] = s.road ? s.roadSnow : 0;
        w.powerLine[k] = s.powerLine;
        if (!s.powerLine) w.fault[k] = 0;
        w.pipe[k] = s.pipe;
        if (!s.pipe) w.leak[k] = 0;
        w.farm[k] = s.farm;
        w.zone[k] = s.zone;
        w._changed(k % w.size, (k / w.size) | 0, 'terrain');
      }
      sim.cash += e.spent;
      this.list.pop();
      sim.markNetworksDirty();
      BM.Farming.refresh(sim);
      sim.refreshServices();
      sim.updateForecast();
      return { ok: true, entry: e, refund: e.spent };
    }
  }

  BM.UndoStack = UndoStack;
  BM.UNDO_DAYS = DAYS;
})();
