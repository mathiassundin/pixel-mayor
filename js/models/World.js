/* Borgmästaren – världsmodell: rutnät, lager, sektorer och byggnader (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const C = BM.C;
  const T = C.TERRAIN;

  class World {
    constructor(size, mapType, seed) {
      this.size = size;
      this.n = size * size;
      this.mapType = mapType;
      this.seed = seed >>> 0;

      this.terrain = new Uint8Array(this.n);
      this.trees = new Uint8Array(this.n); // 0 = inga träd, annars variant 1..8
      this.road = new Uint8Array(this.n); // 0 = ingen, 1 grus, 2 asfalt, 3 allé
      this.powerLine = new Uint8Array(this.n);
      this.pipe = new Uint8Array(this.n);
      this.zone = new Uint8Array(this.n); // Reserverat för zonverktyget (stadsdelar)
      this.farm = new Uint8Array(this.n); // jordbruk: 0 = inget, 1 = utmålat, 2 och uppåt = gröda (se BM.CROPS)
      this.bldg = new Int32Array(this.n).fill(-1);

      // Sektorer per kartsida och sektorns sida i rutor. Kartor från äldre versioner har sektorer på 32 rutor.
      this.sps = Math.max(1, Math.round(size / C.SECTOR));
      this.sec = size / this.sps;
      this.sectors = new Uint8Array(this.sps * this.sps);
      this.startSector = { sx: 0, sy: 0 };

      this.buildings = new Map();
      this.uniques = {}; // unika byggnader som finns i staden: typ -> byggnadens id
      this.nextId = 1;

      // Härledda simuleringslager
      this.lineLive = new Uint8Array(this.n); // strömförande kraftledning
      this.pipeWet = new Uint8Array(this.n); // trycksatt rör
      this.pipeDist = new Int32Array(this.n).fill(-1); // avstånd från vattenkälla (flödesriktning)
      this.waterCover = new Uint8Array(this.n); // ruta inom räckvidd för trycksatt rör
      this.powerCover = new Uint8Array(this.n); // ruta som når ett elnät med el: 1 = el räcker, 2 = nätet har för lite el
      this.pollution = new Float32Array(this.n);
      this.roadMaint = new Uint8Array(this.n); // väg som underhålls av en driftdepå
      this.roadSnow = new Uint8Array(this.n); // snö på vägen: 0 = plogad/barmark, 1–3 = allt djupare snö
      this.leak = new Uint8Array(this.n); // vattenläcka i röret på rutan
      this.fault = new Uint8Array(this.n); // el-fel på kraftledningen på rutan

      this._listeners = [];
      // Ändringslogg medan ett bygge pågår (se BM.Undo). null när ingen logg förs.
      this.journal = null;
    }

    idx(x, y) {
      return y * this.size + x;
    }
    inB(x, y) {
      return x >= 0 && y >= 0 && x < this.size && y < this.size;
    }

    onChange(cb) {
      this._listeners.push(cb);
    }
    clearListeners() {
      this._listeners.length = 0;
    }
    _changed(x, y, layer) {
      for (let i = 0; i < this._listeners.length; i++) this._listeners[i](x, y, layer);
    }

    /* ---------- Ändringslogg för ångra ---------- */
    /** Allt som ett bygge kan ändra på en ruta. */
    tileState(k) {
      return { terrain: this.terrain[k], trees: this.trees[k], road: this.road[k], powerLine: this.powerLine[k], pipe: this.pipe[k], farm: this.farm[k], zone: this.zone[k], roadSnow: this.roadSnow[k], bldg: this.bldg[k] };
    }
    /** Sparar hur rutan såg ut innan bygget ändrade den första gången. */
    _j(k) {
      const j = this.journal;
      if (j && !j.tiles.has(k)) j.tiles.set(k, this.tileState(k));
    }

    /* ---------- Sektorer ---------- */
    sectorIndex(x, y) {
      const sx = Math.min(this.sps - 1, Math.floor(x / this.sec));
      const sy = Math.min(this.sps - 1, Math.floor(y / this.sec));
      return sy * this.sps + sx;
    }
    isOwned(x, y) {
      if (!this.inB(x, y)) return false;
      return this.sectors[this.sectorIndex(x, y)] === 1;
    }
    ownedCount() {
      let c = 0;
      for (let i = 0; i < this.sectors.length; i++) c += this.sectors[i];
      return c;
    }
    isSectorBuyable(sx, sy) {
      if (sx < 0 || sy < 0 || sx >= this.sps || sy >= this.sps) return false;
      if (this.sectors[sy * this.sps + sx]) return false;
      const nb = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ];
      for (const [dx, dy] of nb) {
        const nx = sx + dx;
        const ny = sy + dy;
        if (nx >= 0 && ny >= 0 && nx < this.sps && ny < this.sps && this.sectors[ny * this.sps + nx]) return true;
      }
      return false;
    }
    buySector(sx, sy) {
      this.sectors[sy * this.sps + sx] = 1;
      this._changed(sx * this.sec, sy * this.sec, 'sector');
    }

    /** Sektorn som en ruta ligger i. */
    sectorOf(x, y) {
      return { sx: Math.min(this.sps - 1, Math.floor(x / this.sec)), sy: Math.min(this.sps - 1, Math.floor(y / this.sec)) };
    }
    /** Mittrutan i en sektor. */
    sectorCenter(sx, sy) {
      return { x: sx * this.sec + Math.floor(this.sec / 2), y: sy * this.sec + Math.floor(this.sec / 2) };
    }

    /* ---------- Terräng och lager ---------- */
    isWater(x, y) {
      return this.inB(x, y) && this.terrain[this.idx(x, y)] === T.WATER;
    }
    isMountain(x, y) {
      return this.inB(x, y) && this.terrain[this.idx(x, y)] === T.MOUNTAIN;
    }

    /**
     * Bergens höjd per ruta: 0 = inget berg, 1 = bergsfot ... World.MOUNTAIN_MAX = topp. Höjden växer med avståndet
     * till närmaste ruta utan berg, med lite variation inne i berget så att topparna blir taggiga.
     * Bergen ändras aldrig under spelet, så höjderna räknas ut en gång.
     */
    mountainLevels() {
      if (this._mtn) return this._mtn;
      const S = this.size;
      const lv = new Uint8Array(this.n);
      const q = [];
      for (let i = 0; i < this.n; i++) {
        if (this.terrain[i] !== T.MOUNTAIN) continue;
        const x = i % S;
        const y = (i / S) | 0;
        let edge = false;
        for (let dy = -1; dy <= 1 && !edge; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= S || ny >= S || this.terrain[ny * S + nx] !== T.MOUNTAIN) {
              edge = true;
              break;
            }
          }
        if (edge) {
          lv[i] = 1;
          q.push(i);
        }
      }
      for (let h = 0; h < q.length; h++) {
        const i = q[h];
        const x = i % S;
        const y = (i / S) | 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
            const k = ny * S + nx;
            if (this.terrain[k] === T.MOUNTAIN && !lv[k]) {
              lv[k] = lv[i] + 1;
              q.push(k);
            }
          }
      }
      for (let i = 0; i < this.n; i++) {
        if (!lv[i]) continue;
        let h = Math.min(World.MOUNTAIN_MAX, lv[i]);
        if (lv[i] >= 3 && BM.hash2(i % S, (i / S) | 0, 911) < 0.3) h--;
        lv[i] = h;
      }
      this._mtn = lv;
      return lv;
    }
    hasRoad(x, y) {
      return this.inB(x, y) && this.road[this.idx(x, y)] > 0;
    }
    hasLine(x, y) {
      return this.inB(x, y) && this.powerLine[this.idx(x, y)] > 0;
    }
    hasPipe(x, y) {
      return this.inB(x, y) && this.pipe[this.idx(x, y)] > 0;
    }
    setRoad(x, y, v) {
      const i = this.idx(x, y);
      this._j(i);
      this.road[i] = v;
      if (!v) this.roadSnow[i] = 0;
      if (v) {
        this.trees[i] = 0;
        this.farm[i] = 0;
      }
      this._changed(x, y, 'road');
    }
    setPowerLine(x, y, v) {
      const i = this.idx(x, y);
      this._j(i);
      this.powerLine[i] = v;
      if (!v) this.fault[i] = 0;
      if (v) this.trees[i] = 0;
      this._changed(x, y, 'power');
    }
    setPipe(x, y, v) {
      this._j(this.idx(x, y));
      this.pipe[this.idx(x, y)] = v;
      if (!v) this.leak[this.idx(x, y)] = 0;
      this._changed(x, y, 'pipe');
    }
    /** Jordbruk på en ruta: 0 = inget, 1 = utmålat, 2 och uppåt = gröda. Träd röjs. */
    setFarm(x, y, v) {
      const i = this.idx(x, y);
      if (this.farm[i] === v) return false;
      this._j(i);
      this.farm[i] = v;
      if (v) {
        this.trees[i] = 0;
        if (this.terrain[i] === T.FOREST) this.terrain[i] = T.GRASS;
      }
      this._changed(x, y, 'farm');
      return true;
    }
    /** Stadsdel (zon) för en ruta: 0 = ingen. */
    setZone(x, y, v) {
      const i = this.idx(x, y);
      if (this.zone[i] === v) return false;
      this._j(i);
      this.zone[i] = v;
      this._changed(x, y, 'zone');
      return true;
    }
    zoneAt(x, y) {
      return this.inB(x, y) ? this.zone[this.idx(x, y)] : 0;
    }
    /** Snö på en vägruta (0 = plogad). Signalerar ändring så att marken ritas om. */
    setRoadSnow(k, v) {
      if (this.roadSnow[k] === v) return;
      this.roadSnow[k] = v;
      this._changed(k % this.size, (k / this.size) | 0, 'snow');
    }
    /** Hela kartans snötäcke har ändrats (snöfall, töväder). */
    snowChangedAll() {
      this._changed(-1, -1, 'snowall');
    }

    /** Antal träd-, allé- och parkrutor inom radie r – används som "grönska". */
    greenery(x, y, r) {
      let g = 0;
      for (let yy = y - r; yy <= y + r; yy++)
        for (let xx = x - r; xx <= x + r; xx++) {
          if (!this.inB(xx, yy)) continue;
          const k = this.idx(xx, yy);
          if (this.trees[k] || this.road[k] === 3) g++;
          else if (this.bldg[k] >= 0) {
            const b = this.buildings.get(this.bldg[k]);
            if (b && BM.BUILDINGS[b.type].green) g += 2;
          }
        }
      return g;
    }

    clearTrees(x, y) {
      const i = this.idx(x, y);
      if (this.trees[i]) {
        this._j(i);
        this.trees[i] = 0;
        if (this.terrain[i] === T.FOREST) this.terrain[i] = T.GRASS;
        this._changed(x, y, 'terrain');
      }
    }

    /* ---------- Byggnader ---------- */
    buildingAt(x, y) {
      if (!this.inB(x, y)) return null;
      const id = this.bldg[this.idx(x, y)];
      return id >= 0 ? this.buildings.get(id) || null : null;
    }

    addBuilding(type, x, y, opts) {
      const def = BM.BUILDINGS[type];
      const o = opts || {};
      const b = {
        id: o.id || this.nextId++,
        type: type,
        x: x,
        y: y,
        // Sammanslagna hus och ruiner har ett eget fotavtryck
        w: o.w || def.w,
        h: o.h || def.h,
        level: o.level != null ? o.level : def.growable ? 0 : 1,
        occ: o.occ || 0,
        happy: o.happy != null ? o.happy : 60,
        constr: o.constr != null ? o.constr : def.growable ? 0 : BM.Growth.siteDays(def),
        variant: o.variant != null ? o.variant : Math.floor(BM.hash2(x, y, 77) * (def.variants || 1)),
        age: o.age || 0,
        levelAge: o.levelAge || 0,
        powered: false,
        watered: false,
        unpoweredDays: 0,
        edu: o.edu || 0,
        crime: 0,
        cov: {},
        pressureDays: o.pressureDays || 0,
        fault: false,
        flip: false,
        cmask: 0,
        merged: !!o.merged,
        front: o.front != null ? o.front : -1, // sammanslagen byggnad: sidan med huvudentrén (0 = +x, 1 = +y, 2 = -x, 3 = -y)
        was: o.was || '', // ruin: vad som stod här före branden
        ups: 0, // färdiga påbyggnader, en bit per påbyggnad (se BM.UPGRADES)
        upg: null // påbyggnad som byggs just nu: { id, days }
      };
      // Bilderna av avlånga byggnader är ritade längs x-axeln och speglas när de ligger längs y-axeln
      if (b.w !== b.h) b.flip = b.h > b.w;
      else b.flip = o.flip != null ? !!o.flip : this.facingFlip(def, x, y);
      if (b.id >= this.nextId) this.nextId = b.id + 1;
      if (this.journal) {
        for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) this._j(this.idx(x + i, y + j));
        this.journal.added.push(b.id);
      }
      this.buildings.set(b.id, b);
      if (def.unique) this.uniques[type] = b.id;
      for (let j = 0; j < b.h; j++) {
        for (let i = 0; i < b.w; i++) {
          const k = this.idx(x + i, y + j);
          this.bldg[k] = b.id;
          this.farm[k] = 0;
          this.trees[k] = 0;
          if (this.terrain[k] === T.FOREST) this.terrain[k] = T.GRASS;
          this._changed(x + i, y + j, 'building');
        }
      }
      if (!def.growable || b.level > 0) this.replaceLines(b);
      if (def.cluster) this._refreshClusters(x, y, b.w, b.h);
      return b;
    }

    /**
     * Byggnaden ersätter kraftledningarna under sig. Elen sprids sedan via byggnaden.
     * En obebyggd tomt får dela ruta med en ledning tills huset börjar byggas.
     */
    replaceLines(b) {
      for (let j = 0; j < b.h; j++)
        for (let i = 0; i < b.w; i++) if (this.hasLine(b.x + i, b.y + j)) this.setPowerLine(b.x + i, b.y + j, 0);
    }

    removeBuilding(id) {
      const b = this.buildings.get(id);
      if (!b) return null;
      const j = this.journal;
      if (j) {
        for (let yy = 0; yy < b.h; yy++) for (let xx = 0; xx < b.w; xx++) this._j(this.idx(b.x + xx, b.y + yy));
        // En byggnad som bygget både har lagt till och tagit bort behöver inte återställas
        const a = j.added.indexOf(id);
        if (a >= 0) j.added.splice(a, 1);
        else j.removed.push(Object.assign({}, b));
      }
      for (let j = 0; j < b.h; j++) {
        for (let i = 0; i < b.w; i++) {
          const k = this.idx(b.x + i, b.y + j);
          if (this.bldg[k] === id) this.bldg[k] = -1;
          this._changed(b.x + i, b.y + j, 'building');
        }
      }
      this.buildings.delete(id);
      if (this.uniques[b.type] === id) delete this.uniques[b.type];
      if (BM.BUILDINGS[b.type].cluster) this._refreshClusters(b.x, b.y, b.w, b.h);
      return b;
    }

    /**
     * Sammanväxande byggnader (solcellsparker): bit 1 = samma typ längs +y-sidan,
     * bit 2 = samma typ längs +x-sidan. Staketet mot grannen ritas då inte.
     */
    clusterMask(b) {
      let m = 0;
      for (let i = 0; i < b.w; i++) {
        const o = this.buildingAt(b.x + i, b.y + b.h);
        if (o && o.type === b.type) {
          m |= 1;
          break;
        }
      }
      for (let j = 0; j < b.h; j++) {
        const o = this.buildingAt(b.x + b.w, b.y + j);
        if (o && o.type === b.type) {
          m |= 2;
          break;
        }
      }
      return m;
    }

    _refreshClusters(x, y, w, h) {
      const seen = new Set();
      for (let yy = y - 1; yy <= y + h; yy++)
        for (let xx = x - 1; xx <= x + w; xx++) {
          const o = this.buildingAt(xx, yy);
          if (!o || seen.has(o.id) || !BM.BUILDINGS[o.type].cluster) continue;
          seen.add(o.id);
          const m = this.clusterMask(o);
          if (m !== o.cmask) {
            o.cmask = m;
            this._changed(o.x, o.y, 'building');
          }
        }
    }

    /** Byggnader av samma sammanväxande typ som delar kant med fotavtrycket. */
    _clusterNeighbors(type, x, y, w, h) {
      const out = [];
      const add = (xx, yy) => {
        const o = this.buildingAt(xx, yy);
        if (o && o.type === type && out.indexOf(o) < 0) out.push(o);
      };
      for (let i = 0; i < w; i++) {
        add(x + i, y - 1);
        add(x + i, y + h);
      }
      for (let j = 0; j < h; j++) {
        add(x - 1, y + j);
        add(x + w, y + j);
      }
      return out;
    }

    /** Når fotavtrycket en väg direkt eller via sammanhängande byggnader av samma typ? */
    clusterRoad(type, x, y, w, h) {
      if (this.roadAdjacent(x, y, w, h)) return true;
      const seen = new Set();
      const queue = this._clusterNeighbors(type, x, y, w, h);
      while (queue.length) {
        const o = queue.pop();
        if (seen.has(o.id)) continue;
        seen.add(o.id);
        if (this.roadAdjacent(o.x, o.y, o.w, o.h)) return true;
        for (const nb of this._clusterNeighbors(type, o.x, o.y, o.w, o.h)) if (!seen.has(nb.id)) queue.push(nb);
      }
      return false;
    }

    /**
     * Ska byggnaden speglas så att entrén (vänstra fasaden, mot +y) i stället vetter mot +x?
     * Gäller kvadratiska icke-växande byggnader. Vägar på +y eller -x behåller standardriktningen,
     * vägar på +x eller -y ger speglad byggnad.
     */
    facingFlip(def, x, y) {
      if (!def || def.growable || def.w !== def.h || def.noFlip) return false;
      const w = def.w;
      const h = def.h;
      const side = (dx0, dy0, n, sx, sy) => {
        for (let i = 0; i < n; i++) if (this.hasRoad(dx0 + sx * i, dy0 + sy * i)) return true;
        return false;
      };
      if (side(x, y + h, w, 1, 0)) return false; // +y (fram vänster)
      if (side(x + w, y, h, 0, 1)) return true; // +x (fram höger)
      if (side(x, y - 1, w, 1, 0)) return true; // -y (bak höger)
      return false;
    }

    /** Vägrutor längs en sida av ett fotavtryck. dir: 0 = +x, 1 = +y, 2 = -x, 3 = -y. */
    roadsOnSide(x, y, w, h, dir) {
      const out = [];
      const n = dir === 0 || dir === 2 ? h : w;
      for (let i = 0; i < n; i++) {
        const rx = dir === 0 ? x + w : dir === 2 ? x - 1 : x + i;
        const ry = dir === 1 ? y + h : dir === 3 ? y - 1 : y + i;
        if (this.hasRoad(rx, ry)) out.push(this.idx(rx, ry));
      }
      return out;
    }

    /** Ligger rutan på eller direkt intill (4-grannar) en väg? */
    onOrByRoad(k) {
      const x = k % this.size;
      const y = (k / this.size) | 0;
      return this.road[k] > 0 || this.roadAdjacent(x, y, 1, 1);
    }

    /** Finns det väg direkt intill (4-grannar) byggnadens fotavtryck? */
    roadAdjacent(x, y, w, h) {
      for (let i = 0; i < w; i++) {
        if (this.hasRoad(x + i, y - 1) || this.hasRoad(x + i, y + h)) return true;
      }
      for (let j = 0; j < h; j++) {
        if (this.hasRoad(x - 1, y + j) || this.hasRoad(x + w, y + j)) return true;
      }
      return false;
    }

    /**
     * Vägar som nås via en markruta intill fotavtrycket. Så når husen i andra raden sin väg.
     * Vatten mellan huset och vägen räknas inte.
     */
    roadsBeyond(x, y, w, h) {
      const out = [];
      const via = (xx, yy) => {
        if (!this.inB(xx, yy) || this.isWater(xx, yy)) return;
        for (let d = 0; d < 4; d++) for (const k of this.roadsOnSide(xx, yy, 1, 1, d)) if (out.indexOf(k) < 0) out.push(k);
      };
      for (let i = 0; i < w; i++) {
        via(x + i, y - 1);
        via(x + i, y + h);
      }
      for (let j = 0; j < h; j++) {
        via(x - 1, y + j);
        via(x + w, y + j);
      }
      return out;
    }

    /**
     * Den bästa vägtypen som fotavtrycket når: vägar direkt intill, annars (andra raden) vägarna via rutan framför.
     * 0 = ingen väg, 1 = grus, 2 = asfalt, 3 = allé.
     */
    bestRoad(x, y, w, h) {
      let best = 0;
      const look = (xx, yy) => {
        if (this.inB(xx, yy) && this.road[this.idx(xx, yy)] > best) best = this.road[this.idx(xx, yy)];
      };
      for (let i = 0; i < w; i++) {
        look(x + i, y - 1);
        look(x + i, y + h);
      }
      for (let j = 0; j < h; j++) {
        look(x - 1, y + j);
        look(x + w, y + j);
      }
      if (best) return best;
      for (const k of this.roadsBeyond(x, y, w, h)) if (this.road[k] > best) best = this.road[k];
      return best;
    }

    /** Hur långt från en väg en tomt eller ett hus ligger: 1 = intill, 2 = i andra raden, 0 = längre bort. */
    roadDepth(x, y, w, h) {
      if (this.roadAdjacent(x, y, w, h)) return 1;
      return this.roadsBeyond(x, y, w, h).length ? 2 : 0;
    }

    /** Finns det vatten inom 1 ruta (8-grannar) runt fotavtrycket? */
    waterAdjacent(x, y, w, h) {
      for (let j = -1; j <= h; j++) {
        for (let i = -1; i <= w; i++) {
          if (i >= 0 && j >= 0 && i < w && j < h) continue;
          if (this.isWater(x + i, y + j)) return true;
        }
      }
      return false;
    }

    countRoads() {
      let c = 0;
      for (let i = 0; i < this.n; i++) if (this.road[i]) c++;
      return c;
    }
  }

  /** Högsta bergshöjden (antal avsatser). */
  World.MOUNTAIN_MAX = 8;
  BM.World = World;
})();
