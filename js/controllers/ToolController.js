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
    select(id) {
      if (id && !BM.TOOLS[id]) id = null;
      if (this.tool === id) id = null;
      this.tool = id;
      this.drag = null;
      this.r.preview = null;
      this.r.buyMode = id === 'buyland';
      if (id === 'buyland') this.r.sectorPrice = BM.sectorPrice(this.world.ownedCount());
      const t = id ? BM.TOOLS[id] : null;
      // Vattenrör aktiverar automatiskt den underjordiska vyn
      if (t && t.underground && this.g.viewMode !== 'pipes') this.g.setView('pipes', true);
      else if (t && !t.underground && this.g.viewMode === 'pipes' && this.g.autoPipeView && BM.UNDERGROUND_TOOLS.indexOf(id) < 0) this.g.setView('normal');
      if (t && BM.TOOLS[id].building !== undefined && this.g.selectedId != null) this.g.clearSelection();
      this.g.hud.setToolInfo(this.toolInfoHTML());
      this.g.refreshToolbar();
      this.g.hud.announce(t ? t.label + ' valt. ' + this.toolHint(true) : 'Inget verktyg valt.');
      this.g.hud.hideCursorTip();
      if (this.lastHover) this.hover(this.lastHover, this.pointer);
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
          return short ? 'Dra för att bygga en linje.' : 'Dra med musen för att bygga. Högerklick avmarkerar.';
        case 'area':
          return this.tool === 'bulldozer' ? (this.g.viewMode === 'pipes' ? 'Underjordisk rivning – river endast vattenrör.' : 'Dra över ett område för att riva.') : 'Dra över ett område för att måla tomter intill väg.';
        case 'building':
          return 'Klicka för att placera. Kräver väg intill.';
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
      if (this.tool === 'buyland') costTxt = BM.formatMoney(BM.sectorPrice(this.world.ownedCount())) + ' per sektor';
      else if (t.infra) costTxt = cost + ' kr/ruta' + (t.infra.indexOf('road') === 0 ? ', bro ' + BM.INFRA.bridge.cost + ' kr/ruta' : '');
      else if (this.tool === 'bulldozer') costTxt = 'återbetalar ' + Math.round(BM.REFUND * 100) + ' %';
      else costTxt = BM.formatMoney(cost);
      return '<strong>' + BM.esc(t.label) + '</strong> <span class="gold">(' + costTxt + ')</span> <span class="muted">· ' + this.toolHint() + '</span>';
    }

    /* ======================= Validering ======================= */
    checkBuilding(type, x, y, opts) {
      const def = BM.BUILDINGS[type];
      const w = this.world;
      const o = opts || {};
      let replace = null;
      for (let j = 0; j < def.h; j++)
        for (let i = 0; i < def.w; i++) {
          const xx = x + i;
          const yy = y + j;
          if (!w.inB(xx, yy)) return { ok: false, reason: 'Utanför kartan' };
          if (!w.isOwned(xx, yy)) return { ok: false, reason: 'Marken är inte köpt' };
          const k = w.idx(xx, yy);
          if (w.terrain[k] === T.WATER) return { ok: false, reason: 'Kan inte byggas på vatten' };
          if (w.road[k]) return { ok: false, reason: 'Rutan är upptagen av en väg' };
          if (w.powerLine[k]) return { ok: false, reason: 'Riv kraftledningen först' };
          if (w.bldg[k] >= 0) {
            const b = w.buildings.get(w.bldg[k]);
            // Omzonering: en obebyggd tomt kan bytas mot en annan typ
            if (o.allowRezone && b && BM.BUILDINGS[b.type].growable && b.level === 0 && b.type !== type && def.w === 1) replace = b;
            else return { ok: false, reason: b && b.type === type ? 'Redan byggt här' : 'Upptaget av en byggnad' };
          }
        }
      if (!w.roadAdjacent(x, y, def.w, def.h)) return { ok: false, reason: 'Kräver väg intill' };
      if (def.needsShore && !w.waterAdjacent(x, y, def.w, def.h)) return { ok: false, reason: 'Måste placeras intill vatten' };
      return { ok: true, cost: def.cost, replace: replace };
    }

    checkInfra(toolId, x, y) {
      const w = this.world;
      const t = BM.TOOLS[toolId];
      const inf = BM.INFRA[t.infra];
      if (!w.inB(x, y)) return { ok: false, reason: 'Utanför kartan' };
      if (!w.isOwned(x, y)) return { ok: false, reason: 'Marken är inte köpt' };
      const k = w.idx(x, y);
      if (toolId === 'pipe') {
        if (w.pipe[k]) return { ok: true, skip: true, cost: 0 };
        return { ok: true, cost: inf.cost };
      }
      if (w.bldg[k] >= 0) return { ok: false, reason: 'Upptaget av en byggnad' };
      if (toolId === 'powerline') {
        if (w.powerLine[k]) return { ok: true, skip: true, cost: 0 };
        return { ok: true, cost: inf.cost };
      }
      // Väg
      if (w.road[k] === inf.road) return { ok: true, skip: true, cost: 0 };
      if (w.terrain[k] === T.WATER) return { ok: true, cost: BM.INFRA.bridge.cost, bridge: true };
      return { ok: true, cost: inf.cost };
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
      return w.bldg[k] >= 0 || w.road[k] > 0 || w.powerLine[k] > 0 || (w.trees[k] > 0 && w.isOwned(x, y));
    }

    _previewFor(tiles) {
      const t = BM.TOOLS[this.tool];
      const p = { tiles: [], cost: 0, count: 0, reason: null };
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
              p.cost -= Math.round(BM.BUILDINGS[b.type].cost * BM.REFUND);
              p.count++;
              continue;
            }
          }
          p.tiles.push({ x: tl.x, y: tl.y, ok: ok });
          if (ok) p.count++;
        }
        return p;
      }
      if (t.mode === 'area') {
        for (const tl of tiles) {
          const c = this.checkBuilding(t.building, tl.x, tl.y, { allowRezone: true });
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
        if (pointer) {
          const affordable = this.sim.canAfford(def.cost);
          if (!c.ok) this.g.hud.showCursorTip(pointer.x, pointer.y, BM.esc(c.reason), true);
          else if (!affordable) this.g.hud.showCursorTip(pointer.x, pointer.y, 'Inte tillräckligt med pengar', true);
          else this.g.hud.showCursorTip(pointer.x, pointer.y, BM.esc(def.name) + ' · <span class="gold">' + BM.formatMoney(def.cost) + '</span>');
        }
      } else if (t.mode === 'sector') {
        this.r.preview = null;
        if (pointer) {
          const sx = Math.floor(tile.x / C.SECTOR);
          const sy = Math.floor(tile.y / C.SECTOR);
          if (w.sectors[sy * w.sps + sx]) this.g.hud.showCursorTip(pointer.x, pointer.y, 'Redan din mark');
          else if (w.isSectorBuyable(sx, sy)) this.g.hud.showCursorTip(pointer.x, pointer.y, 'Köp sektor · <span class="gold">' + BM.formatMoney(BM.sectorPrice(w.ownedCount())) + '</span>');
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
        else {
          html = p.count + (BM.TOOLS[this.tool].mode === 'area' ? ' tomter' : ' rutor') + ' · <span class="gold">' + BM.formatMoney(p.cost) + '</span>';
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
      const sim = this.sim;
      const w = this.world;
      let built = 0;
      let spent = 0;
      let lastReason = null;
      let broke = false;
      for (const tl of tiles) {
        if (t.mode === 'area') {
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
          else w.setRoad(tl.x, tl.y, BM.INFRA[t.infra].road);
          sim.spend(c.cost);
          spent += c.cost;
          built++;
        }
      }
      if (built > 0) {
        sim.markNetworksDirty();
        this.g.sound.place();
        const unit = t.mode === 'area' ? (built === 1 ? 'tomt' : 'tomter') : built === 1 ? 'ruta' : 'rutor';
        this.g.hud.announce(t.label + ': ' + built + ' ' + unit + ' byggda för ' + BM.formatMoney(spent) + '.');
      }
      if (broke) {
        this.g.sound.error();
        this.g.hud.toast('Inte tillräckligt med pengar i kassan!');
        this.g.hud.announce('Inte tillräckligt med pengar.', true);
      } else if (!built && lastReason) {
        this.g.sound.error();
        this.g.hud.toast(lastReason);
        this.g.hud.announce(lastReason, true);
      }
      this.g.refreshHud();
    }

    placeBuilding(type, a) {
      const def = BM.BUILDINGS[type];
      const c = this.checkBuilding(type, a.x, a.y);
      if (!c.ok) {
        this.g.sound.error();
        this.g.hud.toast(c.reason);
        this.g.hud.announce(c.reason, true);
        return false;
      }
      if (!this.sim.canAfford(def.cost)) {
        this.g.sound.error();
        this.g.hud.toast('Inte tillräckligt med pengar i kassan!');
        this.g.hud.announce('Inte tillräckligt med pengar.', true);
        return false;
      }
      this.sim.spend(def.cost);
      this.world.addBuilding(type, a.x, a.y);
      this.sim.markNetworksDirty();
      this.g.sound.build();
      this.r.spawnSparkle(a.x + def.w / 2, a.y + def.h / 2);
      this.g.hud.announce(def.name + ' placerad för ' + BM.formatMoney(def.cost) + '. Byggs under några dagar.');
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
            refund += BM.BUILDINGS[b.type].cost * BM.REFUND;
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

    demolishBuilding(id) {
      const b = this.world.buildings.get(id);
      if (!b) return;
      const refund = Math.round(BM.BUILDINGS[b.type].cost * BM.REFUND);
      this.world.removeBuilding(id);
      this.sim.cash += refund;
      this.sim.markNetworksDirty();
      this.r.spawnDust(b.x, b.y, b.w, b.h);
      this.g.sound.demolish();
      this.g.clearSelection();
      this.g.hud.announce(BM.BUILDINGS[b.type].name + ' riven. Återbetalning ' + BM.formatMoney(refund) + '.');
      this.g.refreshHud();
    }

    buySectorAt(tile) {
      const w = this.world;
      if (!w.inB(tile.x, tile.y)) return;
      const sx = Math.floor(tile.x / C.SECTOR);
      const sy = Math.floor(tile.y / C.SECTOR);
      if (w.sectors[sy * w.sps + sx]) {
        this.g.hud.toast('Den här marken äger du redan.');
        return;
      }
      if (!w.isSectorBuyable(sx, sy)) {
        this.g.sound.error();
        this.g.hud.toast('Endast mark som gränsar till din stad kan köpas.');
        return;
      }
      const price = BM.sectorPrice(w.ownedCount());
      if (!this.sim.canAfford(price)) {
        this.g.sound.error();
        this.g.dialog.alert('För lite pengar', 'Sektorn kostar ' + BM.formatMoney(price) + ' men kassan innehåller bara ' + BM.formatMoney(this.sim.cash) + '.');
        return;
      }
      this.g.dialog.confirm('Köp mark', 'Vill du köpa marksektorn (32×32 rutor) för ' + BM.formatMoney(price) + '?', 'Köp för ' + BM.formatMoney(price)).then((ok) => {
        if (!ok) return;
        this.sim.spend(price);
        w.buySector(sx, sy);
        this.g.sound.buyLand();
        this.sim.notify('land', 'Ny mark köpt för ' + BM.formatMoney(price) + '. Staden kan nu växa åt nytt håll!', sx * C.SECTOR + 16, sy * C.SECTOR + 16);
        this.r.sectorPrice = BM.sectorPrice(w.ownedCount());
        this.g.hud.setToolInfo(this.toolInfoHTML());
        this.g.refreshHud();
      });
    }
  }

  BM.ToolController = ToolController;
})();
