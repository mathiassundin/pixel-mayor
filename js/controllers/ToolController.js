/* Borgmästaren – verktyg: bygga, dra linjer, måla tomter, riva och köpa mark (Controller) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const C = BM.C;
  const T = C.TERRAIN;

  const MAX_AREA = 40;

  class ToolController {
    constructor(game) {
      this.g = game;
      this.tool = null;
      this.drag = null;
      this.lastHover = null;
      this.pointer = null;
    }

    get sim() {
      return this.g.sim;
    }
    get world() {
      return this.g.sim.world;
    }
    get r() {
      return this.g.renderer;
    }

    /* ======================= Val av verktyg ======================= */
    /** Varför ett verktyg inte kan väljas (låst bakom milstolpe eller unikt redan byggt). */
    lockReason(id) {
      const t = BM.TOOLS[id];
      if (t && t.district && !BM.Milestones.featureUnlocked(this.sim, 'districts')) return BM.Milestones.featureLockText('districts');
      if (!t || !t.building) return null;
      const sim = this.sim;
      if (!BM.Milestones.isUnlocked(sim, t.building)) {
        const m = BM.MILESTONES[BM.Milestones.unlockIndex(t.building) - 1];
        return 'Låses upp vid milstolpen ' + m.name + ' (' + BM.Milestones.reqText(m) + ').';
      }
      if (this.world.uniques[t.building]) return BM.BUILDINGS[t.building].name + ' finns redan. Det får bara finnas en sådan byggnad i staden.';
      return null;
    }

    select(id) {
      if (id && !BM.TOOLS[id]) id = null;
      if (this.tool === id) id = null;
      const locked = id ? this.lockReason(id) : null;
      if (locked) {
        this.g.sound.error();
        this.g.hud.toast(locked);
        this.g.hud.announce(locked, true);
        return;
      }
      if (id === 'district' && !this.sim.districts.length) this.g.createDistrict(true);
      this.tool = id;
      this.drag = null;
      this.r.preview = null;
      this.r.buyMode = id === 'buyland';
      this.r.buyAllowed = this.world.ownedCount() < BM.Milestones.maxSectors(this.sim);
      this.r.showDistricts = !!(id && BM.TOOLS[id].district) || this.g.districtView;
      if (id === 'buyland') this.r.sectorPrice = BM.sectorPrice(this.world.ownedCount(), this.sim);
      const t = id ? BM.TOOLS[id] : null;
      // Ny servicebyggnad: lyft fram befintliga av samma typ och tona ned resten av staden
      this.r.focusService = t && t.mode === 'building' ? BM.serviceFocusKey(t.building) : null;
      if (id) this.g.hud.clearPointer();
      // Vattenrör aktiverar automatiskt den underjordiska vyn
      if (t && t.underground && this.g.viewMode !== 'pipes') this.g.setView('pipes', true);
      // Stadsdelar målas i normal vy, så att färgerna inte hamnar ovanpå el-vyn eller kartvyerna
      else if (t && t.district && this.g.viewMode !== 'normal') this.g.setView('normal');
      else if (t && !t.underground && this.g.viewMode === 'pipes' && this.g.autoPipeView && BM.UNDERGROUND_TOOLS.indexOf(id) < 0) this.g.setView('normal');
      if (t && BM.TOOLS[id].building !== undefined && this.g.hasSelection) this.g.clearSelection();
      this.g.hud.setToolInfo(this.toolInfoHTML());
      this.g.refreshToolbar();
      this.g.hud.announce(t ? t.label + ' valt. ' + this.toolHint(true) + this._focusText() : 'Inget verktyg valt.');
      this.g.hud.hideCursorTip();
      if (this.lastHover) this.hover(this.lastHover, this.pointer);
    }

    /** Hur många byggnader av samma servicetyp som redan finns och är upplysta på kartan. */
    _focusText() {
      const key = this.r.focusService;
      if (!key) return '';
      let n = 0;
      for (const b of this.world.buildings.values()) if (BM.serviceFocusKey(b.type) === key) n++;
      return n ? ' Befintliga byggnader av samma typ är upplysta på kartan: ' + n + '.' : ' Staden har ingen byggnad av den här typen ännu.';
    }

    deselect() {
      if (!this.tool) return false;
      this.select(null);
      return true;
    }

    toolHint(short) {
      const t = BM.TOOLS[this.tool];
      if (!t) return '';
      switch (t.mode) {
        case 'line':
          if (this.tool === 'powerline') return 'Dra för att bygga en ledning. Börja i det gula området, där det finns el. Ledningen når allt inom 2 rutor och kan dras över obebyggda tomter.';
          return short ? 'Dra för att bygga en linje.' : 'Dra med musen för att bygga. Högerklick avmarkerar.';
        case 'area':
          if (this.tool === 'district') return 'Dra över ett område för att måla stadsdelen.';
          if (this.tool === 'district_erase') return 'Dra över ett område för att ta bort stadsdelsindelning.';
          if (this.tool === 'farm') return 'Dra över ett större område (minst ' + BM.FARM.minArea + ' rutor). Det räcker att en ruta ligger intill en väg – gård och åkrar kommer av sig själva.';
          if (t.upgrade) return 'Dra längs en väg eller över ett område. Varje vägruta uppgraderas ett steg: grusväg → asfaltsväg → trädallé. Du betalar bara mellanskillnaden.';
          if (t.downgrade) return 'Dra längs en väg eller över ett område. Varje vägruta nedgraderas ett steg: trädallé → asfaltsväg → grusväg. Du får tillbaka ' + Math.round(BM.REFUND * 100) + ' % av mellanskillnaden.';
          if (t.erase) return { road: 'Dra över ett område för att ta bort vägar och broar. Hus, ledningar och allt annat lämnas kvar.', power: 'Dra över ett område för att ta bort kraftledningar. Vägar, hus och allt annat lämnas kvar.', pipe: 'Dra över ett område för att ta bort vattenrör. Inget ovan jord påverkas.', zone: 'Dra över ett område för att ta bort obebyggda tomter och jordbruksmark. Byggda hus, gårdar och vägar lämnas kvar.' }[t.erase];
          return this.tool === 'bulldozer' ? (this.g.viewMode === 'pipes' ? 'Underjordisk rivning – river endast vattenrör.' : 'Dra över ett område för att riva allt (även zonindelning). Bara vägar, ledningar, rör eller tomter? Använd Ta bort under Vägar, El, Vatten eller Zoner.') : 'Dra över ett område för att måla tomter, upp till två rutor från en väg. ' + (this.tool !== 'res' && this.sim.stats.population <= 0 ? 'Byggs först när de första invånarna har flyttat in.' : 'Det går bra att måla över kraftledningar.');
        case 'building':
          if (BM.BUILDINGS[t.building].noRoad) return 'Klicka för att placera. Behöver ingen väg intill.';
          if (BM.BUILDINGS[t.building].cluster) return 'Klicka för att placera. Bygg flera intill varandra så växer de ihop – det räcker att en når en väg.';
          return BM.BUILDINGS[t.building].service ? 'Klicka för att placera. Cirkeln visar räckvidden. Kräver väg intill – byggnaden vänds mot vägen.' : 'Klicka för att placera. Kräver väg intill.';
        case 'sector':
          return 'Klicka på en angränsande marksektor för att köpa den.';
        default:
          return '';
      }
    }

    toolInfoHTML() {
      const t = BM.TOOLS[this.tool];
      if (!t) return 'Välj ett verktyg i byggmenyn <span class="muted">· Högerklick/Esc avmarkerar</span>';
      const cost = BM.toolCost(this.tool);
      let costTxt = '';
      if (this.tool === 'buyland') costTxt = BM.formatMoney(BM.sectorPrice(this.world.ownedCount(), this.sim)) + ' per sektor';
      else if (t.infra) costTxt = cost + ' kr/ruta' + (t.infra.indexOf('road') === 0 ? ', bro ' + BM.INFRA.bridge.cost + ' kr/ruta' : '');
      else if (this.tool === 'bulldozer' || t.erase || t.downgrade) costTxt = 'återbetalar ' + Math.round(BM.REFUND * 100) + ' %';
      else if (t.upgrade) costTxt = BM.roadUpgradeCost(C.ROAD.GRAVEL) + '–' + BM.roadUpgradeCost(C.ROAD.ASPHALT) + ' kr/ruta';
      else if (t.district) {
        const d = this.sim.districtById(this.sim.activeDistrict);
        costTxt = this.tool === 'district' && d ? d.name + ' · ' + BM.districtPlan(d).name : 'gratis';
      } else costTxt = BM.formatMoney(cost) + (t.farm ? '/ruta' : '');
      const upkeep = t.building ? BM.monthlyUpkeep(t.building, this.sim) : 0;
      let html = '<strong>' + BM.esc(t.label) + '</strong> <span class="gold">(' + BM.esc(costTxt) + ')</span>' + (upkeep > 0 ? ' <span class="tool-run">Drift ' + BM.formatMoney(upkeep) + '/mån</span>' : '') + ' <span class="muted">· ' + this.toolHint() + '</span>';
      // Vägar: hur fort trafiken går jämfört med asfalt
      if (t.infra && BM.INFRA[t.infra].road) {
        const speed = BM.roadSpeed(BM.INFRA[t.infra].road);
        const gravel = BM.roadSpeed(C.ROAD.GRAVEL);
        const facts = [BM.INFRA[t.infra].desc];
        facts.push(speed < 1 ? 'Bilar, bussar och utryckningar kör ' + Math.round((1 - speed) * 100) + ' % långsammare än på asfalt' : 'Bilar, bussar och utryckningar kör ' + Math.round((1 / gravel - 1) * 100) + ' % snabbare än på grus');
        if (this.r._wintry()) facts.push('Snö på marken: befintliga vägar visas i blått medan du bygger');
        html += '<ul class="tool-facts">' + facts.map((f) => '<li>' + BM.esc(f) + '</li>').join('') + '</ul>';
      }
      if (t.upgrade) {
        const R = C.ROAD;
        const facts = [
          'Grusväg → asfaltsväg: ' + BM.roadUpgradeCost(R.GRAVEL) + ' kr/ruta. Husen kan då växa till flerbostadshus, varuhus och höghus',
          'Asfaltsväg → trädallé: ' + BM.roadUpgradeCost(R.ASPHALT) + ' kr/ruta. Hus intill allén byggs ut snabbare och trivs bättre',
          'Broar kan uppgraderas till asfalt, men inte till trädallé'
        ];
        html += '<ul class="tool-facts">' + facts.map((f) => '<li>' + BM.esc(f) + '</li>').join('') + '</ul>';
      }
      if (t.downgrade) {
        const R = C.ROAD;
        const facts = [
          'Trädallé → asfaltsväg: tillbaka ' + BM.formatDec(BM.roadDowngradeRefund(R.AVENUE)) + ' kr/ruta. Billigare drift, men husen intill förlorar allébonusen',
          'Asfaltsväg → grusväg: tillbaka ' + BM.formatDec(BM.roadDowngradeRefund(R.ASPHALT)) + ' kr/ruta. Billigast drift, men trafiken går långsammare och nya hus blir som högst villor och små butiker',
          'Hus som redan har vuxit står kvar'
        ];
        html += '<ul class="tool-facts">' + facts.map((f) => '<li>' + BM.esc(f) + '</li>').join('') + '</ul>';
      }
      if (this.tool === 'buyland') {
        const owned = this.world.ownedCount();
        const max = BM.Milestones.maxSectors(this.sim);
        const nm = BM.Milestones.nextLandMilestone(this.sim);
        const facts = ['Du äger ' + owned + ' av ' + max + ' marksektorer som milstolpen tillåter' + (owned < max ? ' – ' + (max - owned) + ' till kan köpas' : '')];
        if (nm) facts.push((owned >= max ? 'Mer mark' : 'Ännu mer mark') + ' (upp till ' + nm.sectors + ') vid milstolpen ' + nm.name + ': ' + BM.Milestones.reqText(nm));
        html += '<ul class="tool-facts">' + facts.map((f) => '<li>' + BM.esc(f) + '</li>').join('') + '</ul>';
      }
      if (t.farm) {
        const f = this.sim.stats.farm;
        const F = BM.FARM;
        const facts = [
          'En bondgård per cirka ' + F.perStead + ' rutor. Behöver varken el eller vatten och förorenar inte',
          BM.formatDec(1 / F.jobs) + ' åkerrutor ger ett jobb. Skörden på hösten ger mest, vintern minst',
          'En bemannad åkerruta ger mat åt ' + F.feeds + ' invånare. Närodlad mat höjer trivseln med upp till ' + F.happy
        ];
        if (f.area) facts.push('Staden har ' + f.steads + (f.steads === 1 ? ' gård' : ' gårdar') + ' och ' + BM.formatNumber(f.fields) + ' åkerrutor' + (f.idle ? '. ' + BM.formatNumber(f.idle) + ' rutor brukas inte ännu' : ''));
        html += '<ul class="tool-facts">' + facts.map((x) => '<li>' + BM.esc(x) + '</li>').join('') + '</ul>';
      }
      if (t.building) {
        // Produktion, kapacitet och förbrukning visas innan byggnaden placeras
        const facts = BM.buildingFacts(t.building, this.sim);
        const def = BM.BUILDINGS[t.building];
        const s = this.sim.stats;
        if (def.kind === 'power') facts.push('Elnätet nu: ' + BM.formatDec(s.power.demand) + ' av ' + BM.formatDec(s.power.supply) + ' MW används');
        else if (def.kind === 'water') facts.push('Vattennätet nu: ' + BM.formatNumber(s.water.demand) + ' av ' + BM.formatNumber(s.water.supply) + ' m³ används');
        else if (def.kind === 'treatment') facts.push('Renas nu: ' + BM.formatNumber(s.water.treated || 0) + ' av ' + BM.formatNumber(s.water.served || 0) + ' m³');
        if (facts.length) html += '<ul class="tool-facts">' + facts.map((f) => '<li>' + BM.esc(f) + '</li>').join('') + '</ul>';
      }
      return html;
    }

    /* ======================= Validering ======================= */
    checkBuilding(type, x, y, opts) {
      const def = BM.BUILDINGS[type];
      const w = this.world;
      const o = opts || {};
      let replace = null;
      // Obebyggda zontomter som en servicebyggnad (eller annan byggnad) får ersätta
      const lots = [];
      if (!BM.Milestones.isUnlocked(this.sim, type)) return { ok: false, reason: 'Låst – nås vid en senare milstolpe' };
      if (w.uniques[type]) return { ok: false, reason: 'Får bara byggas en gång' };
      for (let j = 0; j < def.h; j++)
        for (let i = 0; i < def.w; i++) {
          const xx = x + i;
          const yy = y + j;
          if (!w.inB(xx, yy)) return { ok: false, reason: 'Utanför kartan' };
          if (!w.isOwned(xx, yy)) return { ok: false, reason: 'Marken är inte köpt' };
          const k = w.idx(xx, yy);
          if (w.terrain[k] === T.WATER) return { ok: false, reason: 'Kan inte byggas på vatten' };
          if (w.terrain[k] === T.MOUNTAIN) return { ok: false, reason: 'Kan inte byggas på berg' };
          if (w.road[k]) return { ok: false, reason: 'Rutan är upptagen av en väg' };
          const here = w.buildingAt(xx, yy);
          // Zoner kan målas över kraftledningar. Det som byggs på tomten ersätter ledningen.
          if (w.powerLine[k] && !def.growable && !(here && this._emptyLot(here))) return { ok: false, reason: 'Riv kraftledningen först' };
          if (w.bldg[k] >= 0) {
            const b = here;
            // Omzonering: en obebyggd tomt kan bytas mot en annan typ
            if (o.allowRezone && b && BM.BUILDINGS[b.type].growable && b.level === 0 && b.type !== type && def.w === 1) replace = b;
            else if (!def.growable && b && BM.BUILDINGS[b.type].growable && b.level === 0 && b.constr === 0) {
              if (lots.indexOf(b) < 0) lots.push(b);
            } else if (b && b.type === 'ruin') return { ok: false, reason: 'Här ligger en ruin – röj den med bulldozern (X)' };
            else return { ok: false, reason: b && b.type === type ? 'Redan byggt här' : 'Upptaget av en byggnad' };
          }
        }
      if (def.cluster) {
        if (!w.clusterRoad(type, x, y, def.w, def.h)) return { ok: false, reason: 'Kräver väg intill eller en ' + def.name.toLowerCase() + ' som når en väg' };
      } else if (def.growable) {
        if (!w.roadDepth(x, y, def.w, def.h)) return { ok: false, reason: 'För långt från vägen. Zoner får vara högst två rutor djupa' };
      } else if (!def.noRoad && !w.roadAdjacent(x, y, def.w, def.h)) return { ok: false, reason: 'Kräver väg intill' };
      if (def.needsShore && !w.waterAdjacent(x, y, def.w, def.h)) return { ok: false, reason: 'Måste placeras intill vatten' };
      return { ok: true, cost: def.cost, replace: replace, lots: lots };
    }

    /** Får rutan målas som jordbruk? Obebyggda tomter kan bytas mot åkermark. */
    checkFarm(x, y) {
      const w = this.world;
      if (!w.inB(x, y)) return { ok: false, reason: 'Utanför kartan' };
      if (!w.isOwned(x, y)) return { ok: false, reason: 'Marken är inte köpt' };
      const k = w.idx(x, y);
      if (w.terrain[k] === T.WATER) return { ok: false, reason: 'Kan inte odlas på vatten' };
      if (w.terrain[k] === T.MOUNTAIN) return { ok: false, reason: 'Kan inte odlas på berg' };
      if (w.road[k]) return { ok: false, reason: 'Rutan är upptagen av en väg' };
      if (w.farm[k]) return { ok: false, reason: 'Här är det redan jordbruk' };
      const b = w.buildingAt(x, y);
      if (b && !this._emptyLot(b)) return { ok: false, reason: b.type === 'ruin' ? 'Här ligger en ruin – röj den med bulldozern (X)' : 'Upptaget av en byggnad' };
      return { ok: true, cost: BM.FARM.cost, lot: b };
    }

    /** Är det en zontomt där inget har byggts ännu? */
    _emptyLot(b) {
      return BM.BUILDINGS[b.type].growable && b.level === 0 && b.constr === 0;
    }

    checkInfra(toolId, x, y) {
      const w = this.world;
      const t = BM.TOOLS[toolId];
      const inf = BM.INFRA[t.infra];
      if (!w.inB(x, y)) return { ok: false, reason: 'Utanför kartan' };
      if (!w.isOwned(x, y)) return { ok: false, reason: 'Marken är inte köpt' };
      const k = w.idx(x, y);
      // Inget går att bygga på berg: dra vägar, ledningar och rör runt berget
      if (w.terrain[k] === T.MOUNTAIN) return { ok: false, reason: 'Kan inte byggas på berg – dra runt berget' };
      if (toolId === 'pipe') {
        if (w.pipe[k]) return { ok: true, skip: true, cost: 0 };
        return { ok: true, cost: inf.cost };
      }
      // Vägar och kraftledningar kan dras över zontomter där inget har byggts ännu.
      // Vägen ersätter tomten, men ledningen delar ruta med den tills huset börjar byggas.
      const b = w.buildingAt(x, y);
      const lot = b && this._emptyLot(b) ? b : null;
      if (b && !lot) return { ok: false, reason: b.type === 'ruin' ? 'Här ligger en ruin – röj den med bulldozern (X)' : 'Upptaget av en byggnad' };
      if (toolId === 'powerline') {
        if (w.powerLine[k]) return { ok: true, skip: true, cost: 0 };
        return { ok: true, cost: inf.cost };
      }
      // Väg
      if (w.road[k] === inf.road) return { ok: true, skip: true, cost: 0 };
      if (w.terrain[k] === T.WATER) return { ok: true, cost: BM.INFRA.bridge.cost, bridge: true };
      return { ok: true, cost: inf.cost, lot: lot };
    }

    /* ======================= Geometri ======================= */
    linePath(a, b) {
      const out = [];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const sx = Math.sign(dx);
      const sy = Math.sign(dy);
      if (Math.abs(dx) >= Math.abs(dy)) {
        let x = a.x;
        let y = a.y;
        out.push({ x: x, y: y });
        while (x !== b.x) {
          x += sx;
          out.push({ x: x, y: y });
        }
        while (y !== b.y) {
          y += sy;
          out.push({ x: x, y: y });
        }
      } else {
        let x = a.x;
        let y = a.y;
        out.push({ x: x, y: y });
        while (y !== b.y) {
          y += sy;
          out.push({ x: x, y: y });
        }
        while (x !== b.x) {
          x += sx;
          out.push({ x: x, y: y });
        }
      }
      return out;
    }

    rectTiles(a, b) {
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.min(Math.max(a.x, b.x), x0 + MAX_AREA - 1);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.min(Math.max(a.y, b.y), y0 + MAX_AREA - 1);
      const out = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push({ x: x, y: y });
      return out;
    }

    anchorFor(type, tile) {
      const def = BM.BUILDINGS[type];
      return { x: tile.x - Math.floor((def.w - 1) / 2), y: tile.y - Math.floor((def.h - 1) / 2) };
    }

    /* ======================= Förhandsvisning ======================= */
    _bulldozeTarget(x, y) {
      const w = this.world;
      if (!w.inB(x, y)) return false;
      const k = w.idx(x, y);
      if (this.g.viewMode === 'pipes') return !!w.pipe[k];
      return w.bldg[k] >= 0 || w.road[k] > 0 || w.powerLine[k] > 0 || (w.trees[k] > 0 && w.isOwned(x, y)) || w.farm[k] > 0 || w.zone[k] > 0;
    }

    /** Antal invånare/byggnader inom en serviceradie (för förhandsvisning och emojis). */
    affectedBy(type, x, y, radius) {
      const def = BM.BUILDINGS[type];
      const cx = x + def.w / 2;
      const cy = y + def.h / 2;
      const r = radius || def.service.radius;
      const list = [];
      let people = 0;
      for (const b of this.world.buildings.values()) {
        const bd = BM.BUILDINGS[b.type];
        if (!bd.growable || b.level === 0) continue;
        const d = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy);
        if (d > r) continue;
        list.push({ b: b, d: d, strength: 1 - d / r, delay: (d / r) * 0.7 });
        if (bd.kind === 'res') people += b.occ;
      }
      return { list: list, people: Math.round(people), cx: cx, cy: cy, r: r };
    }

    /**
     * Vad ett rivningsverktyg tar bort på en ruta, och vad det ger tillbaka. null om det inte finns något att ta bort.
     * power: kraftledning. pipe: vattenrör. zone: obebyggd tomt (även under byggnation) eller jordbruksmark utan gård.
     */
    _eraseAt(kind, x, y) {
      const w = this.world;
      if (!w.inB(x, y)) return null;
      const k = w.idx(x, y);
      if (kind === 'road') return w.road[k] ? { refund: this._roadValue(k) * BM.REFUND } : null;
      if (kind === 'power') return w.powerLine[k] ? { refund: BM.INFRA.powerline.cost * BM.REFUND } : null;
      if (kind === 'pipe') return w.pipe[k] ? { refund: BM.INFRA.pipe.cost * BM.REFUND } : null;
      const b = w.bldg[k] >= 0 ? w.buildings.get(w.bldg[k]) : null;
      if (b) return BM.BUILDINGS[b.type].growable && b.level === 0 ? { b: b, refund: BM.refundOf(b) } : null;
      return w.farm[k] ? { farm: true, refund: BM.FARM.cost * BM.REFUND } : null;
    }

    /** Vad vägen på rutan kostade att bygga (bro över vatten). */
    _roadValue(k) {
      const w = this.world;
      return w.terrain[k] === T.WATER ? BM.INFRA.bridge.cost : BM.INFRA[BM.ROAD_INFO[w.road[k]].key].cost;
    }

    /** Kan vägen på rutan nedgraderas ett steg? { ok, to, refund } eller { ok: false, reason }. */
    _downgradeAt(x, y) {
      const w = this.world;
      if (!w.inB(x, y)) return { ok: false, reason: 'Utanför kartan' };
      const r = w.road[w.idx(x, y)];
      if (!r) return { ok: false, reason: 'Ingen väg här' };
      const to = BM.ROAD_DOWNGRADE[r];
      if (!to) return { ok: false, reason: 'Redan grusväg – använd Ta bort vägar för att riva den' };
      return { ok: true, to: to, refund: BM.roadDowngradeRefund(r) };
    }

    /** Kan vägen på rutan uppgraderas ett steg? { ok, to, cost } eller { ok: false, reason }. */
    _upgradeAt(x, y) {
      const w = this.world;
      if (!w.inB(x, y)) return { ok: false, reason: 'Utanför kartan' };
      const k = w.idx(x, y);
      const r = w.road[k];
      if (!r) return { ok: false, reason: 'Ingen väg här' };
      const to = BM.ROAD_UPGRADE[r];
      if (!to) return { ok: false, reason: 'Redan trädallé – vägen kan inte uppgraderas mer' };
      if (w.terrain[k] === T.WATER && to === C.ROAD.AVENUE) return { ok: false, reason: 'En bro kan inte bli trädallé' };
      return { ok: true, to: to, cost: BM.roadUpgradeCost(r) };
    }

    _previewFor(tiles) {
      const t = BM.TOOLS[this.tool];
      const p = { tiles: [], cost: 0, count: 0, reason: null };
      if (t.upgrade || t.downgrade) {
        const w = this.world;
        // Nedgradering ger pengar tillbaka och ritas som rivning
        if (t.downgrade) p.bulldozer = true;
        for (const tl of tiles) {
          const c = t.upgrade ? this._upgradeAt(tl.x, tl.y) : this._downgradeAt(tl.x, tl.y);
          // Bara vägrutorna markeras, så att det syns vilka vägar som ändras
          if (w.hasRoad(tl.x, tl.y) || tiles.length === 1) p.tiles.push({ x: tl.x, y: tl.y, ok: c.ok });
          if (c.ok) {
            p.cost += t.upgrade ? c.cost : -c.refund;
            p.count++;
          } else if (!p.reason) p.reason = c.reason;
        }
        return p;
      }
      if (t.erase) {
        p.bulldozer = true;
        for (const tl of tiles) {
          const e = this._eraseAt(t.erase, tl.x, tl.y);
          p.tiles.push({ x: tl.x, y: tl.y, ok: !!e });
          if (!e) continue;
          p.cost -= e.refund;
          p.count++;
        }
        if (!p.count) p.reason = { road: 'Ingen väg här', power: 'Ingen kraftledning här', pipe: 'Inget vattenrör här', zone: 'Ingen obebyggd tomt eller åker här' }[t.erase];
        return p;
      }
      if (this.tool === 'bulldozer') {
        p.bulldozer = true;
        const seen = new Set();
        for (const tl of tiles) {
          const ok = this._bulldozeTarget(tl.x, tl.y);
          if (ok && this.g.viewMode !== 'pipes') {
            const b = this.world.buildingAt(tl.x, tl.y);
            if (b && !seen.has(b.id)) {
              seen.add(b.id);
              for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) p.tiles.push({ x: b.x + i, y: b.y + j, ok: true });
              p.cost -= BM.refundOf(b);
              p.count++;
              continue;
            }
          }
          p.tiles.push({ x: tl.x, y: tl.y, ok: ok });
          if (ok) p.count++;
        }
        return p;
      }
      if (t.district) {
        const w = this.world;
        for (const tl of tiles) {
          let ok = w.inB(tl.x, tl.y) && w.isOwned(tl.x, tl.y) && !w.isWater(tl.x, tl.y);
          if (!ok && !p.reason) p.reason = w.inB(tl.x, tl.y) && !w.isOwned(tl.x, tl.y) ? 'Marken är inte köpt' : 'Kan inte zonindelas';
          if (ok && this.tool === 'district_erase') ok = w.zone[w.idx(tl.x, tl.y)] > 0;
          p.tiles.push({ x: tl.x, y: tl.y, ok: ok });
          if (ok) p.count++;
        }
        return p;
      }
      if (t.mode === 'area') {
        for (const tl of tiles) {
          const c = t.farm ? this.checkFarm(tl.x, tl.y) : this.checkBuilding(t.building, tl.x, tl.y, { allowRezone: true });
          p.tiles.push({ x: tl.x, y: tl.y, ok: c.ok });
          if (c.ok) {
            p.cost += c.cost;
            p.count++;
          } else if (!p.reason) p.reason = c.reason;
        }
        return p;
      }
      if (t.mode === 'line') {
        p.pipes = this.tool === 'pipe';
        for (const tl of tiles) {
          const c = this.checkInfra(this.tool, tl.x, tl.y);
          p.tiles.push({ x: tl.x, y: tl.y, ok: c.ok });
          if (c.ok && !c.skip) {
            p.cost += c.cost;
            p.count++;
            if (c.lot) p.lots = (p.lots || 0) + 1;
          } else if (!c.ok && !p.reason) p.reason = c.reason;
        }
        return p;
      }
      return p;
    }

    hover(tile, pointer) {
      this.lastHover = tile;
      this.pointer = pointer || null;
      if (!this.tool || this.drag) return;
      const t = BM.TOOLS[this.tool];
      const w = this.world;
      if (!w.inB(tile.x, tile.y)) {
        this.r.preview = null;
        this.g.hud.hideCursorTip();
        return;
      }
      if (t.mode === 'building') {
        const a = this.anchorFor(t.building, tile);
        const c = this.checkBuilding(t.building, a.x, a.y);
        const def = BM.BUILDINGS[t.building];
        const tiles = [];
        for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) tiles.push({ x: a.x + i, y: a.y + j, ok: c.ok });
        this.r.preview = { tiles: tiles, building: { type: t.building, x: a.x, y: a.y, ok: c.ok } };
        let cover = '';
        if (def.service) {
          const radius = def.service.radius * BM.Services.feeFactor(this.sim, def.service.fee);
          const af = this.affectedBy(t.building, a.x, a.y, radius);
          this.r.preview.service = { cx: af.cx, cy: af.cy, r: af.r };
          cover = def.service.key === 'depot' ? '' : ' · täcker ~' + BM.formatNumber(af.people) + ' invånare';
        }
        if (pointer) {
          const affordable = this.sim.canAfford(def.cost);
          if (!c.ok) this.g.hud.showCursorTip(pointer.x, pointer.y, BM.esc(c.reason), true);
          else if (!affordable) this.g.hud.showCursorTip(pointer.x, pointer.y, 'Inte tillräckligt med pengar', true);
          else this.g.hud.showCursorTip(pointer.x, pointer.y, BM.esc(def.name) + ' · <span class="gold">' + BM.formatMoney(def.cost) + '</span>' + (BM.monthlyUpkeep(t.building, this.sim) > 0 ? ' · drift ' + BM.formatMoney(BM.monthlyUpkeep(t.building, this.sim)) + '/mån' : '') + cover + (c.lots.length ? ' · ersätter ' + (c.lots.length === 1 ? 'en obebyggd tomt' : c.lots.length + ' obebyggda tomter') : ''));
        }
      } else if (t.mode === 'sector') {
        this.r.preview = null;
        if (pointer) {
          const { sx, sy } = this.world.sectorOf(tile.x, tile.y);
          if (w.sectors[sy * w.sps + sx]) this.g.hud.showCursorTip(pointer.x, pointer.y, 'Redan din mark');
          else if (w.isSectorBuyable(sx, sy) && !BM.Milestones.landLeft(this.sim)) {
            const nm = BM.Milestones.nextLandMilestone(this.sim);
            this.g.hud.showCursorTip(pointer.x, pointer.y, 'Låst mark · ' + (nm ? 'kräver milstolpen ' + BM.esc(nm.name) : 'all mark är köpt'), true);
          } else if (w.isSectorBuyable(sx, sy)) this.g.hud.showCursorTip(pointer.x, pointer.y, 'Köp sektor · <span class="gold">' + BM.formatMoney(BM.sectorPrice(w.ownedCount(), this.sim)) + '</span>');
          else this.g.hud.showCursorTip(pointer.x, pointer.y, 'Måste gränsa till din mark', true);
        }
      } else {
        const p = this._previewFor([tile]);
        this.r.preview = p;
        if (pointer) {
          if (p.reason && !p.count) this.g.hud.showCursorTip(pointer.x, pointer.y, BM.esc(p.reason), true);
          else this.g.hud.hideCursorTip();
        }
      }
    }

    /* ======================= Dragning ======================= */
    begin(tile) {
      if (!this.tool) return;
      const t = BM.TOOLS[this.tool];
      if (t.mode === 'building' || t.mode === 'sector') return;
      this.drag = { start: tile, cur: tile };
      this._updateDrag();
    }

    update(tile, pointer) {
      this.lastHover = tile;
      this.pointer = pointer || this.pointer;
      if (!this.drag) return this.hover(tile, pointer);
      if (this.drag.cur.x === tile.x && this.drag.cur.y === tile.y) return;
      this.drag.cur = tile;
      this._updateDrag();
    }

    _dragTiles() {
      const t = BM.TOOLS[this.tool];
      const a = this.drag.start;
      const b = this.drag.cur;
      const w = this.world;
      const clampT = (p) => ({ x: BM.clamp(p.x, 0, w.size - 1), y: BM.clamp(p.y, 0, w.size - 1) });
      const A = clampT(a);
      const B = clampT(b);
      return t.mode === 'line' ? this.linePath(A, B) : this.rectTiles(A, B);
    }

    _updateDrag() {
      const p = this._previewFor(this._dragTiles());
      this.r.preview = p;
      if (this.pointer) {
        let html;
        if (this.tool === 'bulldozer') html = p.count + ' objekt' + (p.cost < 0 ? ' · <span class="ok">+' + BM.formatMoney(-p.cost) + '</span>' : '');
        else if (BM.TOOLS[this.tool].erase) html = p.count ? p.count + ' rutor · <span class="ok">+' + BM.formatMoney(-p.cost) + '</span>' : BM.esc(p.reason);
        else if (BM.TOOLS[this.tool].district) html = p.count ? p.count + ' rutor' : BM.esc(p.reason || 'Inget att ändra');
        else if (BM.TOOLS[this.tool].downgrade) html = p.count ? p.count + ' vägrutor · <span class="ok">+' + BM.formatMoney(-p.cost) + '</span>' : BM.esc(p.reason);
        else if (BM.TOOLS[this.tool].upgrade) {
          html = p.count ? p.count + ' vägrutor · <span class="gold">' + BM.formatMoney(p.cost) + '</span>' : BM.esc(p.reason);
          if (p.count && p.cost > this.sim.cash) html += ' <span class="bad">(för lite pengar)</span>';
        }
        else {
          const t = BM.TOOLS[this.tool];
          html = p.count + (t.mode === 'area' && !t.farm ? ' tomter' : ' rutor') + ' · <span class="gold">' + BM.formatMoney(p.cost) + '</span>' + (p.lots ? ' · ersätter ' + (p.lots === 1 ? 'en obebyggd tomt' : p.lots + ' obebyggda tomter') : '');
          if (p.cost > this.sim.cash) html += ' <span class="bad">(för lite pengar)</span>';
          else if (!p.count && p.reason) html = BM.esc(p.reason);
        }
        this.g.hud.showCursorTip(this.pointer.x, this.pointer.y, html, !p.count && this.tool !== 'bulldozer');
      }
    }

    end(tile) {
      if (!this.tool) return;
      const t = BM.TOOLS[this.tool];
      if (t.mode === 'building') {
        this.placeBuilding(t.building, this.anchorFor(t.building, tile));
        this.hover(tile, this.pointer);
        return;
      }
      if (t.mode === 'sector') {
        this.buySectorAt(tile);
        return;
      }
      if (!this.drag) return;
      this.drag.cur = tile;
      const tiles = this._dragTiles();
      this.drag = null;
      this.applyTiles(tiles);
      this.r.preview = null;
      this.g.hud.hideCursorTip();
      this.hover(tile, this.pointer);
    }

    cancel() {
      this.drag = null;
      this.r.preview = null;
      this.g.hud.hideCursorTip();
    }

    /** Tangentbord: Enter på markören. */
    applyAt(tile) {
      if (!this.tool) return false;
      const t = BM.TOOLS[this.tool];
      if (t.mode === 'building') this.placeBuilding(t.building, this.anchorFor(t.building, tile));
      else if (t.mode === 'sector') this.buySectorAt(tile);
      else this.applyTiles([tile]);
      this.hover(tile, null);
      return true;
    }

    /* ======================= Utförande ======================= */
    applyTiles(tiles) {
      const t = BM.TOOLS[this.tool];
      if (!t) return;
      if (this.tool === 'bulldozer') return this.bulldoze(tiles);
      if (t.erase) return this.erase(tiles, t.erase);
      if (t.upgrade) return this.upgradeRoads(tiles);
      if (t.downgrade) return this.downgradeRoads(tiles);
      if (t.district) return this.paintDistrict(tiles);
      const sim = this.sim;
      const w = this.world;
      let built = 0;
      let spent = 0;
      let lastReason = null;
      let broke = false;
      const undo = this.g.undoStack.begin(sim);
      for (const tl of tiles) {
        if (t.farm) {
          const c = this.checkFarm(tl.x, tl.y);
          if (!c.ok) {
            lastReason = c.reason;
            continue;
          }
          if (!sim.canAfford(c.cost)) {
            broke = true;
            break;
          }
          if (c.lot) w.removeBuilding(c.lot.id);
          w.setFarm(tl.x, tl.y, 1);
          sim.spend(c.cost);
          spent += c.cost;
          built++;
        } else if (t.mode === 'area') {
          const c = this.checkBuilding(t.building, tl.x, tl.y, { allowRezone: true });
          if (!c.ok) {
            lastReason = c.reason;
            continue;
          }
          if (!sim.canAfford(c.cost)) {
            broke = true;
            break;
          }
          if (c.replace) w.removeBuilding(c.replace.id);
          w.addBuilding(t.building, tl.x, tl.y);
          sim.spend(c.cost);
          spent += c.cost;
          built++;
        } else {
          const c = this.checkInfra(this.tool, tl.x, tl.y);
          if (!c.ok) {
            lastReason = c.reason;
            continue;
          }
          if (c.skip) continue;
          if (!sim.canAfford(c.cost)) {
            broke = true;
            break;
          }
          if (this.tool === 'pipe') w.setPipe(tl.x, tl.y, 1);
          else if (this.tool === 'powerline') w.setPowerLine(tl.x, tl.y, 1);
          else {
            // Obebyggda tomter under vägen tas bort (zonen ersätts)
            if (c.lot) w.removeBuilding(c.lot.id);
            w.setRoad(tl.x, tl.y, BM.INFRA[t.infra].road);
          }
          sim.spend(c.cost);
          spent += c.cost;
          built++;
        }
      }
      const unit = t.mode === 'area' && !t.farm ? (built === 1 ? 'tomt' : 'tomter') : built === 1 ? 'ruta' : 'rutor';
      this.g.undoStack.end(sim, undo, t.label + ', ' + built + ' ' + unit);
      if (built > 0) {
        sim.markNetworksDirty();
        this.g.sound.place();
        if (t.farm) this._farmHint(tiles.find((q) => w.inB(q.x, q.y) && w.farm[w.idx(q.x, q.y)]));
        this.g.hud.announce(t.label + ': ' + built + ' ' + unit + ' byggda för ' + BM.formatMoney(spent) + '.');
      }
      if (broke) {
        this.g.sound.error();
        this.g.hud.toast('Inte tillräckligt med pengar i kassan!');
        this.g.hud.announce('Inte tillräckligt med pengar.', true);
      } else if (!built && lastReason) {
        this.g.sound.error();
        this.g.failToast(lastReason);
      }
      this.g.refreshHud();
    }

    /** Berättar direkt om det utmålade jordbruket saknar väg eller är för litet. */
    _farmHint(tile) {
      const a = BM.Farming.areaAt(this.world, tile.x, tile.y);
      const problem = a && BM.Farming.problem(this.world, a);
      if (problem) this.g.hud.toast('Jordbruket kommer inte igång ännu. ' + problem);
      BM.Farming.refresh(this.sim);
    }

    /** Målar eller suddar stadsdelsindelning (zoner). */
    paintDistrict(tiles) {
      const sim = this.sim;
      const w = this.world;
      const erase = this.tool === 'district_erase';
      if (!erase && !sim.districtById(sim.activeDistrict)) this.g.createDistrict(true);
      const id = erase ? 0 : sim.activeDistrict;
      let n = 0;
      for (const tl of tiles) {
        if (!w.inB(tl.x, tl.y) || !w.isOwned(tl.x, tl.y) || w.isWater(tl.x, tl.y)) continue;
        if (w.terrain[w.idx(tl.x, tl.y)] === T.MOUNTAIN) continue;
        if (w.setZone(tl.x, tl.y, id)) n++;
      }
      if (n) {
        this.g.sound.place();
        const d = sim.districtById(id);
        this.g.hud.announce(erase ? n + ' rutor togs bort ur stadsdelar.' : n + ' rutor tillhör nu ' + d.name + ' (' + BM.districtPlan(d).name + ').');
        if (this.g.hud.activeCat === 'zones') this.g.refreshToolbar();
      }
    }

    placeBuilding(type, a) {
      const def = BM.BUILDINGS[type];
      const c = this.checkBuilding(type, a.x, a.y);
      if (!c.ok) {
        this.g.sound.error();
        this.g.failToast(c.reason);
        return false;
      }
      if (!this.sim.canAfford(def.cost)) {
        this.g.sound.error();
        this.g.hud.toast('Inte tillräckligt med pengar i kassan!');
        this.g.hud.announce('Inte tillräckligt med pengar.', true);
        return false;
      }
      const undo = this.g.undoStack.begin(this.sim);
      this.sim.spend(def.cost);
      // Obebyggda tomter under byggnaden tas bort (zonen ersätts)
      for (const lot of c.lots) this.world.removeBuilding(lot.id);
      this.world.addBuilding(type, a.x, a.y);
      this.g.undoStack.end(this.sim, undo, def.name);
      this.sim.markNetworksDirty();
      this.g.sound.build();
      this.r.spawnSparkle(a.x + def.w / 2, a.y + def.h / 2);
      let extra = '';
      if (def.unique) {
        this.sim.notify('milestone', def.name + ' har placerats i ' + this.sim.cityName + '! ' + (type === 'mayor' ? 'Grannarna jublar.' : 'Byggnaden börjar göra nytta när den är färdig.'), a.x, a.y);
      }
      if (def.service) {
        // Glada gröna emojis över byggnaderna inom räckvidden – svagare mot kanten
        const radius = def.service.radius * BM.Services.feeFactor(this.sim, def.service.fee);
        const af = this.affectedBy(type, a.x, a.y, radius);
        this.r.spawnEmojis(af.list.slice(0, 160));
        if (def.service.key !== 'depot') extra = ' Räckvidden omfattar ' + af.list.length + ' byggnader och cirka ' + BM.formatNumber(af.people) + ' invånare.';
      }
      this.g.hud.announce(def.name + ' placerad för ' + BM.formatMoney(def.cost) + '. Byggs under några dagar.' + extra);
      if (def.unique) this.select(null);
      this.g.refreshHud();
      return true;
    }

    bulldoze(tiles) {
      const w = this.world;
      const sim = this.sim;
      const ug = this.g.viewMode === 'pipes';
      let refund = 0;
      let count = 0;
      const removed = new Set();
      for (const tl of tiles) {
        if (!w.inB(tl.x, tl.y)) continue;
        const k = w.idx(tl.x, tl.y);
        if (ug) {
          // Lagerkänslig rivning: endast vattenrör under marken
          if (w.pipe[k]) {
            w.setPipe(tl.x, tl.y, 0);
            refund += BM.INFRA.pipe.cost * BM.REFUND;
            count++;
            this.r.spawnDust(tl.x, tl.y, 1, 1);
          }
          continue;
        }
        if (w.bldg[k] >= 0) {
          const b = w.buildings.get(w.bldg[k]);
          if (b && !removed.has(b.id)) {
            removed.add(b.id);
            refund += BM.refundOf(b);
            BM.Growth.displace(sim, b);
            w.removeBuilding(b.id);
            this.r.spawnDust(b.x, b.y, b.w, b.h);
            if (this.g.selectedId === b.id) this.g.clearSelection();
            count++;
          }
          continue;
        }
        let did = false;
        if (w.road[k]) {
          const cost = w.terrain[k] === T.WATER ? BM.INFRA.bridge.cost : BM.INFRA[BM.ROAD_INFO[w.road[k]].key].cost;
          refund += cost * BM.REFUND;
          w.setRoad(tl.x, tl.y, 0);
          did = true;
        }
        if (w.powerLine[k]) {
          refund += BM.INFRA.powerline.cost * BM.REFUND;
          w.setPowerLine(tl.x, tl.y, 0);
          did = true;
        }
        if (!did && w.trees[k] && w.isOwned(tl.x, tl.y)) {
          w.clearTrees(tl.x, tl.y);
          did = true;
        }
        if (!did && w.farm[k]) {
          refund += BM.FARM.cost * BM.REFUND;
          w.setFarm(tl.x, tl.y, 0);
          did = true;
        }
        // Radera zonindelning när rutan i övrigt är tom
        if (!did && w.zone[k]) {
          w.setZone(tl.x, tl.y, 0);
          count++;
          continue;
        }
        if (did) {
          count++;
          this.r.spawnDust(tl.x, tl.y, 1, 1);
        }
      }
      if (count) {
        refund = Math.round(refund);
        sim.cash += refund;
        sim.markNetworksDirty();
        this.g.sound.demolish();
        this.g.hud.announce((ug ? 'Vattenrör rivna' : 'Rivning klar') + ': ' + count + ' objekt. Återbetalning ' + BM.formatMoney(refund) + '.');
        this.g.refreshHud();
      } else {
        this.g.hud.toast(ug ? 'Inga vattenrör att riva här' : 'Inget att riva här');
      }
    }

    /** Tar bort bara kraftledningar, vattenrör eller obebyggda tomter och åkrar i området. Allt annat lämnas orört. */
    erase(tiles, kind) {
      const w = this.world;
      const sim = this.sim;
      let refund = 0;
      let count = 0;
      let farm = false;
      for (const tl of tiles) {
        const e = this._eraseAt(kind, tl.x, tl.y);
        if (!e) continue;
        refund += e.refund;
        count++;
        if (kind === 'road') w.setRoad(tl.x, tl.y, 0);
        else if (kind === 'power') w.setPowerLine(tl.x, tl.y, 0);
        else if (kind === 'pipe') w.setPipe(tl.x, tl.y, 0);
        else if (e.b) {
          if (this.g.selectedId === e.b.id) this.g.clearSelection();
          w.removeBuilding(e.b.id);
        } else {
          w.setFarm(tl.x, tl.y, 0);
          farm = true;
        }
        this.r.spawnDust(tl.x, tl.y, 1, 1);
      }
      const what = { road: ['vägruta', 'vägrutor'], power: ['kraftledning', 'kraftledningar'], pipe: ['vattenrör', 'vattenrör'], zone: ['tomt eller åker', 'tomter och åkrar'] }[kind];
      if (!count) {
        this.g.hud.toast('Inga ' + what[1] + ' att ta bort här');
        return;
      }
      refund = Math.round(refund);
      sim.cash += refund;
      if (farm) BM.Farming.refresh(sim);
      sim.markNetworksDirty();
      this.g.sound.demolish();
      this.g.hud.announce('Borttaget: ' + count + ' ' + (count === 1 ? what[0] : what[1]) + '. Återbetalning ' + BM.formatMoney(refund) + '.');
      this.g.refreshHud();
    }

    /** Uppgraderar vägarna i området ett steg (grus → asfalt → allé). Kan ångras som ett vanligt bygge. */
    upgradeRoads(tiles) {
      const w = this.world;
      const sim = this.sim;
      let count = 0;
      let spent = 0;
      let lastReason = null;
      let broke = false;
      const undo = this.g.undoStack.begin(sim);
      for (const tl of tiles) {
        const c = this._upgradeAt(tl.x, tl.y);
        if (!c.ok) {
          lastReason = c.reason;
          continue;
        }
        if (!sim.canAfford(c.cost)) {
          broke = true;
          break;
        }
        w.setRoad(tl.x, tl.y, c.to);
        sim.spend(c.cost);
        spent += c.cost;
        count++;
      }
      this.g.undoStack.end(sim, undo, 'Uppgradera väg, ' + count + (count === 1 ? ' ruta' : ' rutor'));
      if (count) {
        sim.markNetworksDirty();
        this.g.sound.place();
        this.g.hud.announce('Vägen uppgraderad: ' + count + (count === 1 ? ' ruta' : ' rutor') + ' för ' + BM.formatMoney(spent) + '.');
      }
      if (broke) {
        this.g.sound.error();
        this.g.hud.toast('Inte tillräckligt med pengar i kassan!');
        this.g.hud.announce('Inte tillräckligt med pengar.', true);
      } else if (!count && lastReason) {
        this.g.sound.error();
        this.g.failToast(lastReason);
      }
      this.g.refreshHud();
    }

    /**
     * Nedgraderar vägarna i området ett steg (allé → asfalt → grus) och ger tillbaka en del av mellanskillnaden.
     * Som de andra rivningsverktygen går det inte att ångra, så att pengarna inte kan tas ut två gånger.
     */
    downgradeRoads(tiles) {
      const w = this.world;
      const sim = this.sim;
      let count = 0;
      let refund = 0;
      let lastReason = null;
      for (const tl of tiles) {
        const c = this._downgradeAt(tl.x, tl.y);
        if (!c.ok) {
          lastReason = c.reason;
          continue;
        }
        w.setRoad(tl.x, tl.y, c.to);
        refund += c.refund;
        count++;
        this.r.spawnDust(tl.x, tl.y, 1, 1);
      }
      if (!count) {
        this.g.sound.error();
        this.g.failToast(lastReason || 'Ingen väg här');
        return;
      }
      refund = Math.round(refund);
      sim.cash += refund;
      sim.markNetworksDirty();
      this.g.sound.demolish();
      this.g.hud.announce('Vägen nedgraderad: ' + count + (count === 1 ? ' ruta' : ' rutor') + '. Återbetalning ' + BM.formatMoney(refund) + '.');
      this.g.refreshHud();
    }

    demolishBuilding(id) {
      const b = this.world.buildings.get(id);
      if (!b) return;
      const refund = BM.refundOf(b);
      const name = BM.buildingName(b);
      BM.Growth.displace(this.sim, b);
      this.world.removeBuilding(id);
      this.sim.cash += refund;
      this.sim.markNetworksDirty();
      this.r.spawnDust(b.x, b.y, b.w, b.h);
      this.g.sound.demolish();
      this.g.clearSelection();
      this.g.hud.announce(b.type === 'ruin' ? 'Ruinen är röjd. Rutan kan bebyggas igen.' : name + ' har rivits. Återbetalning ' + BM.formatMoney(refund) + '.');
      this.g.refreshHud();
    }

    /** Uppdaterar pris, gräns och verktygsrad för Köp mark (t.ex. efter en ny milstolpe). */
    refreshBuyState() {
      this.r.sectorPrice = BM.sectorPrice(this.world.ownedCount(), this.sim);
      this.r.buyAllowed = this.world.ownedCount() < BM.Milestones.maxSectors(this.sim);
      this.g.hud.setToolInfo(this.toolInfoHTML());
      if (this.lastHover) this.hover(this.lastHover, this.pointer);
    }

    buySectorAt(tile) {
      const w = this.world;
      if (!w.inB(tile.x, tile.y)) return;
      const { sx, sy } = w.sectorOf(tile.x, tile.y);
      if (w.sectors[sy * w.sps + sx]) {
        this.g.hud.toast('Den här marken äger du redan.');
        return;
      }
      if (!w.isSectorBuyable(sx, sy)) {
        this.g.sound.error();
        this.g.hud.toast('Endast mark som gränsar till din stad kan köpas.');
        return;
      }
      const maxS = BM.Milestones.maxSectors(this.sim);
      if (w.ownedCount() >= maxS) {
        const next = BM.MILESTONES.find((m) => m.sectors > w.ownedCount());
        const msg = next ? 'Mer mark låses upp vid milstolpen ' + next.name + ' (' + BM.Milestones.reqText(next) + ').' : 'Du äger redan all mark som går att köpa.';
        this.g.sound.error();
        this.g.hud.toast(msg);
        this.g.hud.announce(msg, true);
        return;
      }
      const price = BM.sectorPrice(w.ownedCount(), this.sim);
      if (!this.sim.canAfford(price)) {
        this.g.sound.error();
        this.g.dialog.alert('För lite pengar', 'Sektorn kostar ' + BM.formatMoney(price) + ' men kassan innehåller bara ' + BM.formatMoney(this.sim.cash) + '.');
        return;
      }
      this.g.dialog.confirm('Köp mark', 'Vill du köpa marksektorn (' + w.sec + '×' + w.sec + ' rutor) för ' + BM.formatMoney(price) + '?', 'Köp för ' + BM.formatMoney(price)).then((ok) => {
        if (!ok) return;
        this.sim.spend(price);
        w.buySector(sx, sy);
        this.g.sound.buyLand();
        this.sim.notify('land', 'Ny mark köpt för ' + BM.formatMoney(price) + '. Staden kan nu växa åt nytt håll!', w.sectorCenter(sx, sy).x, w.sectorCenter(sx, sy).y);
        this.r.sectorPrice = BM.sectorPrice(w.ownedCount(), this.sim);
        this.r.buyAllowed = w.ownedCount() < BM.Milestones.maxSectors(this.sim);
        this.g.hud.setToolInfo(this.toolInfoHTML());
        this.g.refreshToolbar();
        this.g.refreshHud();
      });
    }
  }

  BM.ToolController = ToolController;
})();
