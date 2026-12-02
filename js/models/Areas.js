/* Borgmästaren – platsnamn i staden: stadsdelar och väderstreck, t.ex. "Ekhagen" eller "norra Ekbacken" (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  // Väderstreck på skärmen: norr är uppåt på kartan
  const COMPASS = ['östra', 'sydöstra', 'södra', 'sydvästra', 'västra', 'nordvästra', 'norra', 'nordöstra'];

  BM.Areas = {
    /** Stadens mittpunkt: tyngdpunkten av bostäder, butiker och arbetsplatser. Räknas om högst en gång per speldag. */
    center(sim) {
      const c = sim._areaCenter;
      if (c && c.tick === sim.tick - (sim.tick % BM.C.TICKS_PER_DAY)) return c;
      let x = 0;
      let y = 0;
      let n = 0;
      for (const b of sim.world.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (!def.growable || b.level === 0) continue;
        const w = 1 + (b.occ || 0);
        x += (b.x + b.w / 2) * w;
        y += (b.y + b.h / 2) * w;
        n += w;
      }
      const st = sim.world.sectorCenter(sim.world.startSector.sx, sim.world.startSector.sy);
      const out = n ? { x: x / n, y: y / n } : { x: st.x, y: st.y };
      out.tick = sim.tick - (sim.tick % BM.C.TICKS_PER_DAY);
      sim._areaCenter = out;
      return out;
    },

    /**
     * Platsens namn: stadsdelens namn om rutan ligger i en stadsdel, annars väderstreck i staden
     * ("centrala Ekbacken", "norra Ekbacken").
     */
    name(sim, x, y) {
      const d = sim.districtAt(x, y);
      if (d) return d.name;
      const c = this.center(sim);
      const dx = x + 0.5 - c.x;
      const dy = y + 0.5 - c.y;
      if (Math.hypot(dx, dy) < 7) return 'centrala ' + sim.cityName;
      // Skärmens riktningar i den isometriska vyn: höger = +x −y, nedåt = +x +y
      const sx = dx - dy;
      const sy = dx + dy;
      const a = Math.atan2(sy, sx);
      const i = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
      return COMPASS[i] + ' ' + sim.cityName;
    },

    /** "i Ekhagen" / "i norra Ekbacken". */
    inName(sim, x, y) {
      return 'i ' + this.name(sim, x, y);
    },

    /** Namnet med stor bokstav först, till exempel i en rubrik. */
    title(sim, x, y) {
      const n = this.name(sim, x, y);
      return n.charAt(0).toUpperCase() + n.slice(1);
    }
  };
})();
