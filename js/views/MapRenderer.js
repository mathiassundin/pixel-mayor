/* Borgmästaren – isometrisk kartrenderare med chunk-cache och djupsortering (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const C = BM.C;
  const T = C.TERRAIN;

  const CH = 16; // rutor per chunk-sida
  const PADX = 10;
  const PADT = 64; // plats ovanför rutorna för träd och de högsta bergstopparna (se SpriteCache.MTN_H)
  const PADB = 6;
  const POLE_SPAN = 2; // längsta spannet i rutor mellan två elstolpar på en rak sträcka
  const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5];

  /** Ljus och färgton över kartan per vädertyp: [r, g, b, alfa]. */
  const WX_TINT = {
    klart: [255, 240, 210, 0],
    sol: [255, 214, 140, 0.05],
    molnigt: [30, 40, 62, 0.13],
    lattregn: [36, 50, 78, 0.16],
    skurar: [28, 40, 70, 0.22],
    hostregn: [22, 30, 50, 0.28],
    blasigt: [40, 48, 62, 0.1],
    kallt: [190, 220, 255, 0.07],
    snofall: [215, 225, 242, 0.16],
    tovader: [60, 68, 80, 0.15]
  };

  // Värdet i world.farm för betesmark, där djuren går
  const PASTURE = BM.CROPS.findIndex((c) => c.id === 'pasture') + 2;

  /** Färgskala för kartvyerna, från dåligt (rött) till bra (grönt). */
  const SCALE = ['#d83a2e', '#e8702e', '#f0a531', '#e9d23c', '#a9d046', '#5cbf4a', '#2fa84f'];
  /** Smog i utsläppsvyn, från lätt till tät. */
  const SMOG = ['rgba(214,190,96,0.22)', 'rgba(204,160,70,0.3)', 'rgba(190,120,50,0.38)', 'rgba(170,80,40,0.46)', 'rgba(140,50,40,0.54)', 'rgba(110,30,40,0.62)'];
  /**
   * Kartvyer som färgar husen. value(b) = 0 (dåligt) till 1 (bra), eller null för byggnader som tonas ned.
   * focus(def) = byggnader som visas fullt upplysta, till exempel polisstationer i brottsvyn.
   */
  const OVERLAYS = {
    happy: { value: (b, def) => (def.growable && b.level > 0 && b.constr === 0 ? b.happy / 100 : null) },
    crime: { value: (b, def) => (def.kind === 'res' && b.level > 0 ? 1 - Math.min(1, (b.crime || 0) / 0.15) : null), focus: (def) => !!def.service && def.service.key === 'police' },
    pollution: { value: (b, def, w) => (def.growable && b.level > 0 ? 1 - Math.min(1, (w.pollution[w.idx(b.x, b.y)] || 0) / 0.6) : null), focus: (def) => !!def.pollution }
  };

  /** Genomsiktens radie i världspixlar (ungefär fyra rutor åt varje håll). */
  const XRAY_RADIUS = 70;

  class MapRenderer {
    constructor(canvas, sprites) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.sp = sprites;
      this.cam = { x: 0, y: 0, zoom: 2, tx: null, ty: null, tz: 2, anchor: null };
      this.selectedCar = null; // bil vars resa visas på kartan
      // Dygnsrytm: mörker 0–0,6, gatlyktor 0–1 och hur många fönster som har släckts sent på natten
      this.nightA = 0;
      this.nightLv = 0;
      this.lampA = 0;
      this.lateA = 0;
      this.world = null;
      this.mode = 'normal';
      this.hover = null;
      this.cursor = null;
      this.showCursor = false;
      this.preview = null;
      this.selectedId = null;
      this.particles = [];
      this.time = 0;
      this.dpr = 1;
      this.reducedMotion = false;
      this.highContrast = false;
      this.showGrid = false;
      this.buyMode = false;
      this.sectorPrice = 0;
      this.menuMode = false;
      this._emitTimer = 0;
      // Årstid och väder (styrs av spelkontrollern)
      this.gstate = 'summer';
      this.fstate = 'summer';
      this.bmode = null;
      this.snowStage = 0;
      // Servicetyp som lyfts fram när en ny servicebyggnad ska placeras (övriga byggnader tonas ned)
      this.focusService = null;
      // Utbyggnad som förhandsvisas: { cx, cy, radius: [före, efter] eller null, homes, tiles }
      this.upgradePreview = null;
      this.weather = null;
      this.showWeather = true;
      this.wp = [];
      this._wpKey = '';
      this.fleet = null;
      this.events = null;
      this.alpha = 1;
      this.resize();
    }

    /** Byter visuellt årstidsläge (mark, träd, byggnader). Ritar om markcachen vid ändring. */
    /** Kalenderns årstid styr vilka säsongsanläggningar som är öppna. */
    setCalendarSeason(id) {
      this.sp.seasonId = id;
    }

    setSeasonState(vis) {
      const v = vis || { ground: 'summer', foliage: 'summer', bmode: null, snowStage: 0 };
      if (v.ground === this.gstate && v.foliage === this.fstate && v.bmode === this.bmode) return;
      this.gstate = v.ground;
      this.fstate = v.foliage;
      this.bmode = v.bmode;
      this.snowStage = v.snowStage || 0;
      this.invalidateAll();
    }

    /* ======================= Värld & chunks ======================= */
    setWorld(world) {
      this.world = world;
      this.ox = world.size * 16;
      this.oy = C.ORIGIN_Y;
      this.nc = Math.ceil(world.size / CH);
      this.chunks = new Array(this.nc * this.nc).fill(null);
      this.noise = new BM.Noise(world.seed ^ 0x1234);
      this.particles.length = 0;
      this.selectedId = null;
      this.preview = null;
      this.upgradePreview = null;
      this._poleMap = null;
      world.onChange((x, y, layer) => {
        // Stolparnas placering beror på hur ledningarna hänger ihop (ångra skriver om rutor som 'terrain')
        if (layer !== 'pipe' && layer !== 'sector') this._poleMap = null;
        if (layer === 'pipe' || layer === 'power' || layer === 'sector') return;
        if (layer === 'snowall') {
          this.invalidateAll();
          return;
        }
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (!world.inB(nx, ny)) continue;
            const c = this.chunks[Math.floor(ny / CH) * this.nc + Math.floor(nx / CH)];
            if (c) c.dirty = true;
          }
      });
    }

    tileTop(x, y) {
      return [this.ox + (x - y) * 16, this.oy + (x + y) * 8];
    }
    tileCenter(fx, fy) {
      return [this.ox + (fx - fy) * 16, this.oy + (fx + fy) * 8];
    }

    _chunk(cx, cy) {
      const k = cy * this.nc + cx;
      let c = this.chunks[k];
      if (!c) {
        const cv = document.createElement('canvas');
        cv.width = CH * 32 + PADX * 2;
        cv.height = CH * 16 + PADT + PADB;
        c = {
          cx: cx,
          cy: cy,
          canvas: cv,
          dirty: true,
          left: this.ox + (cx * CH - cy * CH - CH) * 16 - PADX,
          top: this.oy + (cx * CH + cy * CH) * 8 - PADT
        };
        this.chunks[k] = c;
      }
      return c;
    }

    _grassTone(x, y) {
      const n = this.noise.value(x * 0.16, y * 0.16) + (BM.hash2(x, y, 5) - 0.5) * 0.18;
      return n < 0.36 ? 2 : n > 0.62 ? 1 : 0;
    }

    _roadMask(x, y) {
      const w = this.world;
      return (w.hasRoad(x - 1, y) ? 1 : 0) | (w.hasRoad(x, y - 1) ? 2 : 0) | (w.hasRoad(x + 1, y) ? 4 : 0) | (w.hasRoad(x, y + 1) ? 8 : 0);
    }
    _pipeMask(x, y) {
      const w = this.world;
      return (w.hasPipe(x - 1, y) ? 1 : 0) | (w.hasPipe(x, y - 1) ? 2 : 0) | (w.hasPipe(x + 1, y) ? 4 : 0) | (w.hasPipe(x, y + 1) ? 8 : 0);
    }
    _waterMask(x, y) {
      const w = this.world;
      const land = (xx, yy) => w.inB(xx, yy) && w.terrain[w.idx(xx, yy)] !== T.WATER;
      return (land(x - 1, y) ? 1 : 0) | (land(x, y - 1) ? 2 : 0) | (land(x + 1, y) ? 4 : 0) | (land(x, y + 1) ? 8 : 0);
    }
    _shallow(x, y) {
      const w = this.world;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (w.inB(xx, yy) && w.terrain[w.idx(xx, yy)] !== T.WATER) return 1;
        }
      return 0;
    }

    _renderChunk(c) {
      const w = this.world;
      const s = this.sp.s;
      const hc = this.highContrast;
      const ctx = c.canvas.getContext('2d');
      ctx.clearRect(0, 0, c.canvas.width, c.canvas.height);
      const x0 = c.cx * CH;
      const y0 = c.cy * CH;
      const x1 = Math.min(w.size, x0 + CH);
      const y1 = Math.min(w.size, y0 + CH);
      const order = [];
      for (let d = 0; d <= x1 - x0 + y1 - y0 - 2; d++) {
        for (let x = x0; x < x1; x++) {
          const y = y0 + d - (x - x0);
          if (y < y0 || y >= y1) continue;
          order.push(x, y);
        }
      }
      // Pass 1: mark, vatten, vägar
      for (let k = 0; k < order.length; k += 2) {
        const x = order[k];
        const y = order[k + 1];
        const i = w.idx(x, y);
        const tt = this.tileTop(x, y);
        const lx = tt[0] - c.left - 16;
        const ly = tt[1] - c.top;
        const ter = w.terrain[i];
        const hv = Math.floor(BM.hash2(x, y, 1) * 4);
        const g = this.gstate;
        if (ter === T.WATER) ctx.drawImage(hc ? s.water_hc : s['water_' + this._shallow(x, y) + '_' + this._waterMask(x, y)], lx, ly);
        else if (ter === T.SAND) ctx.drawImage(s['sand_' + g + '_' + (hv % 3)], lx, ly);
        else if (ter === T.FOREST) ctx.drawImage(s['forestfloor_' + g + '_' + (hv % 2)], lx, ly);
        else ctx.drawImage(s['grass_' + g + '_' + this._grassTone(x, y) + '_' + hv], lx, ly);
        if (w.farm[i]) this._drawField(ctx, x, y, lx, ly);
        const r = w.road[i];
        if (r && ter !== T.WATER) {
          const m = this._roadMask(x, y);
          ctx.drawImage(s[(hc ? 'roadhc_' : 'road_') + r + '_' + m], lx, ly);
          // Snö på vägen: oplogad (nivå 1–3) eller plogad med snövallar
          const sn = w.roadSnow[i];
          if (sn) ctx.drawImage(s['rsnow_' + sn + '_' + m], lx, ly);
          else if (this.snowStage >= 2) ctx.drawImage(s['rbank_' + m], lx, ly);
        }
      }
      // Pass 2: höga dekorationer (träd, allé, broar)
      for (let k = 0; k < order.length; k += 2) {
        const x = order[k];
        const y = order[k + 1];
        this._drawDecor(ctx, x, y, -c.left, -c.top);
      }
      c.dirty = false;
      c.lampsDirty = true;
    }

    /** Åker eller utmålad jordbruksmark. Gräsrenar och stängsel ritas mot rutor med en annan gröda. */
    _drawField(ctx, x, y, lx, ly) {
      const w = this.world;
      const s = this.sp.s;
      const F = BM.FarmSprites;
      const me = w.farm[w.idx(x, y)];
      if (me === 1) {
        ctx.drawImage(s.farm_marked, lx, ly);
        return;
      }
      const crop = BM.CROPS[me - 2].id;
      const g = this.gstate;
      ctx.drawImage(s['farm_' + crop + '_' + g + '_' + (Math.floor(BM.hash2(x, y, 43) * F.VARIANTS) % F.VARIANTS)], lx, ly - F.TOP);
      const other = (nx, ny) => !w.inB(nx, ny) || w.farm[w.idx(nx, ny)] !== me;
      const sides = [other(x - 1, y), other(x, y - 1), other(x + 1, y), other(x, y + 1)];
      for (let k = 0; k < 4; k++) {
        if (!sides[k]) continue;
        ctx.drawImage(s['farm_edge_' + g + '_' + k], lx, ly);
        if (crop === 'pasture') ctx.drawImage(s['farm_fence_' + k], lx, ly - 5);
      }
      const r = BM.hash2(x, y, 47);
      if (crop === 'wheat' && this.fstate === 'autumn' && r < 0.2) ctx.drawImage(s.farm_bale, lx + 11, ly + 1);
      else if (crop === 'potato' && (this.fstate === 'summer' || this.fstate === 'spring') && r < 0.1) ctx.drawImage(s.farm_scarecrow, lx + 11, ly - 5);
    }

    _drawDecor(ctx, x, y, offX, offY, shade) {
      const w = this.world;
      const s = this.sp.s;
      const i = w.idx(x, y);
      // I objektlagret (framför byggnader) får dekoren samma nattmörker som allt annat
      const draw = (img, X, Y) => ctx.drawImage(shade ? this._n(img) : img, X, Y);
      const tt = this.tileTop(x, y);
      const ter = w.terrain[i];
      const r = w.road[i];
      if (r && ter === T.WATER) {
        const m = this._roadMask(x, y);
        // Landfästen: anslutna riktningar där grannrutan är land
        const land = (xx, yy) => w.inB(xx, yy) && w.terrain[w.idx(xx, yy)] !== T.WATER;
        const ends = (m & 1 && land(x - 1, y) ? 1 : 0) | (m & 2 && land(x, y - 1) ? 2 : 0) | (m & 4 && land(x + 1, y) ? 4 : 0) | (m & 8 && land(x, y + 1) ? 8 : 0);
        const key = 'bridge_' + (r === C.ROAD.GRAVEL ? 'w' : 'c') + '_' + m + '_' + ends + '_' + ((x + y) % 2) + '_';
        const bx = tt[0] + offX - 16;
        const by = tt[1] + offY - this.sp.BRIDGE_TOP;
        draw(s[key + 'd'], bx, by);
        // Snö på brobanan (samma lager som på vägarna)
        const sn = w.roadSnow[i];
        if (sn) draw(s['rsnow_' + sn + '_' + m], tt[0] + offX - 16, tt[1] + offY);
        draw(s[key + 'r'], bx, by);
      } else if (r === C.ROAD.AVENUE) {
        draw(s['avenue_' + this.fstate + '_' + this._roadMask(x, y)], tt[0] + offX - 18, tt[1] + offY - this.sp.AVENUE_TOP);
      } else if (ter === T.MOUNTAIN) {
        // Berget ritas som ett block som är högre ju längre in i berget rutan ligger
        const h = w.mountainLevels()[i] || 1;
        draw(s['mtn_' + this.gstate + '_' + h + '_' + (BM.hash2(x, y, 3) < 0.5 ? 0 : 1)], tt[0] + offX - 16, tt[1] + offY - BM.SpriteCache.MTN_H[h]);
      } else if (ter === T.FOREST && w.trees[i]) {
        draw(s['forest_' + this.fstate + '_' + ((w.trees[i] - 1) % 8)], tt[0] + offX - 18, tt[1] + offY - this.sp.FOREST_TOP);
      }
    }

    invalidateAll() {
      if (!this.chunks) return;
      for (const c of this.chunks) if (c) c.dirty = true;
    }

    /* ======================= Kamera ======================= */
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    get scale() {
      return this.cam.zoom * this.dpr;
    }

    _offsets() {
      const sc = this.scale;
      return [Math.round(this.canvas.width / 2 - this.cam.x * sc), Math.round(this.canvas.height / 2 - this.cam.y * sc)];
    }

    /** CSS-pixlar relativt canvas -> världskoordinater. */
    screenToWorld(sx, sy) {
      const [tx, ty] = this._offsets();
      return [(sx * this.dpr - tx) / this.scale, (sy * this.dpr - ty) / this.scale];
    }
    worldToScreen(wx, wy) {
      const [tx, ty] = this._offsets();
      return [(wx * this.scale + tx) / this.dpr, (wy * this.scale + ty) / this.dpr];
    }
    worldToTileF(wx, wy) {
      const rx = wx - this.ox;
      const ry = wy - this.oy;
      return [(rx / 16 + ry / 8) / 2, (ry / 8 - rx / 16) / 2];
    }
    screenToTile(sx, sy) {
      const [wx, wy] = this.screenToWorld(sx, sy);
      const [fx, fy] = this.worldToTileF(wx, wy);
      return { x: Math.floor(fx), y: Math.floor(fy) };
    }

    centerOnTile(x, y, smooth) {
      const c = this.tileCenter(x + 0.5, y + 0.5);
      if (smooth && !this.reducedMotion) {
        this.cam.tx = c[0];
        this.cam.ty = c[1];
      } else {
        this.cam.x = c[0];
        this.cam.y = c[1];
        this.cam.tx = this.cam.ty = null;
      }
    }

    pan(dxCss, dyCss) {
      this.cam.x -= dxCss / this.cam.zoom;
      this.cam.y -= dyCss / this.cam.zoom;
      this.cam.tx = this.cam.ty = null;
      if (this.cam.anchor) {
        this.cam.anchor.w[0] -= dxCss / this.cam.zoom;
        this.cam.anchor.w[1] -= dyCss / this.cam.zoom;
      }
      this._clamp();
    }

    /** Zooma stegvis runt en skärmpunkt (CSS-pixlar). */
    zoomStep(dir, sx, sy) {
      const cur = this.cam.tz;
      let z;
      if (dir > 0) z = ZOOMS.find((v) => v > cur + 0.001) || ZOOMS[ZOOMS.length - 1];
      else {
        z = ZOOMS[0];
        for (const v of ZOOMS) if (v < cur - 0.001) z = v;
      }
      this.setZoom(z, sx, sy, !this.reducedMotion);
    }

    setZoom(z, sx, sy, smooth) {
      const zz = BM.clamp(z, ZOOMS[0], ZOOMS[ZOOMS.length - 1]);
      const ax = sx == null ? this.canvas.clientWidth / 2 : sx;
      const ay = sy == null ? this.canvas.clientHeight / 2 : sy;
      this.cam.anchor = { sx: ax, sy: ay, w: this.screenToWorld(ax, ay) };
      this.cam.tz = zz;
      if (!smooth) this._applyZoom(zz);
    }

    _applyZoom(z) {
      const a = this.cam.anchor;
      this.cam.zoom = z;
      if (a) {
        this.cam.x = a.w[0] - (a.sx - this.canvas.clientWidth / 2) / z;
        this.cam.y = a.w[1] - (a.sy - this.canvas.clientHeight / 2) / z;
      }
      this._clamp();
    }

    _clamp() {
      if (!this.world) return;
      const S = this.world.size;
      this.cam.x = BM.clamp(this.cam.x, 0, S * 32);
      this.cam.y = BM.clamp(this.cam.y, this.oy - 40, this.oy + S * 16 + 40);
    }

    updateCamera(dt) {
      const c = this.cam;
      if (Math.abs(c.zoom - c.tz) > 0.0005) {
        const k = Math.min(1, dt * 12);
        this._applyZoom(Math.abs(c.tz - c.zoom) < 0.01 ? c.tz : c.zoom + (c.tz - c.zoom) * k);
      }
      if (c.tx != null) {
        const k = Math.min(1, dt * 6);
        c.x += (c.tx - c.x) * k;
        c.y += (c.ty - c.y) * k;
        if (Math.abs(c.tx - c.x) < 0.3 && Math.abs(c.ty - c.y) < 0.3) {
          c.x = c.tx;
          c.y = c.ty;
          c.tx = c.ty = null;
        }
      }
    }

    /* ======================= Partiklar ======================= */
    spawnDust(x, y, w, h) {
      const n = this.reducedMotion ? 6 : 26;
      for (let k = 0; k < n; k++) {
        const fx = x + Math.random() * w;
        const fy = y + Math.random() * h;
        const p = this.tileCenter(fx, fy);
        this.particles.push({
          x: p[0],
          y: p[1] - Math.random() * 6,
          vx: (Math.random() - 0.5) * 30,
          vy: -10 - Math.random() * 18,
          g: 22,
          life: 0,
          max: 0.6 + Math.random() * 0.6,
          size: 2 + Math.random() * 2.5,
          grow: 3,
          rgb: Math.random() < 0.5 ? [150, 120, 90] : [175, 168, 155],
          a: 0.85
        });
      }
    }

    spawnSparkle(fx, fy) {
      const p = this.tileCenter(fx, fy);
      for (let k = 0; k < 6; k++) {
        this.particles.push({
          x: p[0] + (Math.random() - 0.5) * 8,
          y: p[1] - 6 - Math.random() * 10,
          vx: (Math.random() - 0.5) * 20,
          vy: -12 - Math.random() * 10,
          g: 30,
          life: 0,
          max: 0.5,
          size: 1,
          grow: 0,
          rgb: [255, 236, 140],
          a: 1
        });
      }
    }

    _emit(x, y, kind) {
      if (kind === 'fountain') {
        for (let k = 0; k < 3; k++)
          this.particles.push({ x: x + (Math.random() - 0.5) * 2, y: y, vx: (Math.random() - 0.5) * 14, vy: -(18 + Math.random() * 10), g: 60, life: 0, max: 0.75, size: 1, grow: 0, rgb: Math.random() < 0.5 ? [190, 230, 255] : [120, 190, 245], a: 0.95 });
        return;
      }
      if (kind === 'spray') {
        for (let k = 0; k < 3; k++)
          this.particles.push({ x: x + (Math.random() - 0.5) * 3, y: y, vx: (Math.random() - 0.5) * 22, vy: -(16 + Math.random() * 16), g: 70, life: 0, max: 0.7, size: 1.2, grow: 0, rgb: [150, 210, 255], a: 0.95 });
        return;
      }
      if (kind === 'spark') {
        for (let k = 0; k < 3; k++)
          this.particles.push({ x: x, y: y, vx: (Math.random() - 0.5) * 30, vy: -(8 + Math.random() * 14), g: 50, life: 0, max: 0.4, size: 1, grow: 0, rgb: [255, 235, 120], a: 1 });
        return;
      }
      if (kind === 'firesmoke') {
        this.particles.push({ x: x + (Math.random() - 0.5) * 8, y: y, vx: 4 + Math.random() * 4, vy: -(10 + Math.random() * 6), g: 0, life: 0, max: 2.4, size: 2.5, grow: 3.5, rgb: [58, 52, 52], a: 0.8 });
        return;
      }
      const steam = kind === 'steam';
      this.particles.push({
        x: x + (Math.random() - 0.5) * (steam ? 10 : 2),
        y: y,
        vx: 3 + Math.random() * 3,
        vy: -(7 + Math.random() * 5),
        g: 0,
        life: 0,
        max: steam ? 3.2 : 2.6,
        size: steam ? 3 : 1.6,
        grow: steam ? 3.2 : 2.4,
        rgb: steam ? [240, 244, 248] : [96, 96, 100],
        a: steam ? 0.7 : 0.75
      });
    }

    _updateParticles(dt) {
      const ps = this.particles;
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.life += dt;
        if (p.life >= p.max) {
          ps.splice(i, 1);
          continue;
        }
        if (p.life < 0) continue;
        p.vy += (p.g || 0) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.size += p.grow * dt;
      }
      if (ps.length > 900) ps.splice(0, ps.length - 900);
    }

    /* ======================= Rendering ======================= */
    render(dt, opts) {
      const o = opts || {};
      this.fleet = o.fleet || null;
      this.events = o.events || null;
      // Dygnsrytm: bara i den vanliga vyn, så att kartvyerna alltid är tydliga
      const L = o.light && this.mode === 'normal' ? o.light : null;
      this.nightA = L && L.dark > 0.004 ? L.dark : 0;
      this.nightLv = BM.NightFx.level(this.nightA);
      this.lampA = this.nightA ? L.lamps : 0;
      this.lateA = L ? L.late || 0 : 0;
      this.alpha = o.alpha == null ? 1 : o.alpha;
      this.time += dt;
      this.updateCamera(dt);
      this._updateParticles(dt);
      const ctx = this.ctx;
      const W = this.canvas.width;
      const H = this.canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = this.mode === 'pipes' ? '#070d18' : '#141c22';
      ctx.fillRect(0, 0, W, H);
      if (!this.world) return;
      ctx.imageSmoothingEnabled = false;
      const sc = this.scale;
      const [tx, ty] = this._offsets();
      ctx.setTransform(sc, 0, 0, sc, tx, ty);

      const vx0 = -tx / sc;
      const vy0 = -ty / sc;
      const vx1 = (W - tx) / sc;
      const vy1 = (H - ty) / sc;
      this.view = { x0: vx0, y0: vy0, x1: vx1, y1: vy1 };

      const w = this.world;
      const S = w.size;
      // Synligt rutintervall (med marginal för höga objekt)
      const corners = [this.worldToTileF(vx0, vy0), this.worldToTileF(vx1, vy0), this.worldToTileF(vx0, vy1), this.worldToTileF(vx1, vy1)];
      const rx0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0]))) - 2);
      const rx1 = Math.min(S - 1, Math.ceil(Math.max(...corners.map((c) => c[0]))) + 10);
      const ry0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1]))) - 2);
      const ry1 = Math.min(S - 1, Math.ceil(Math.max(...corners.map((c) => c[1]))) + 10);
      const range = { x0: rx0, x1: rx1, y0: ry0, y1: ry1 };
      const inView = (wx, wy, mx, myTop, myBot) => wx > vx0 - mx && wx < vx1 + mx && wy > vy0 - myBot && wy < vy1 + myTop;

      // Klippkanter
      this._drawCliffs(ctx, inView);

      // Mark-chunks
      for (let cy = 0; cy < this.nc; cy++) {
        for (let cx = 0; cx < this.nc; cx++) {
          const left = this.ox + (cx * CH - cy * CH - CH) * 16 - PADX;
          const top = this.oy + (cx * CH + cy * CH) * 8 - PADT;
          const cw = CH * 32 + PADX * 2;
          const chh = CH * 16 + PADT + PADB;
          if (left > vx1 || left + cw < vx0 || top > vy1 || top + chh < vy0) continue;
          const c = this._chunk(cx, cy);
          if (c.dirty) this._renderChunk(c);
          ctx.drawImage(c.canvas, c.left, c.top);
        }
      }
      // Kväll och natt: mörker över marken och sken från gatlyktorna
      if (this.nightA) {
        ctx.globalAlpha = this.nightA;
        ctx.fillStyle = BM.NightFx.NIGHT;
        ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
        ctx.globalAlpha = 1;
        if (this.lampA > 0.01) this._drawLamps(ctx, range, inView);
      }

      if (this.mode === 'pipes') {
        this._renderUnderground(ctx, range, inView, o);
      } else {
        if (this.mode === 'normal') this._drawWaterSparkles(ctx, range, inView);
        if (this.showGrid || this.highContrast) this._drawGridLines(ctx, 'rgba(255,255,255,0.16)');
        if (this.mode === 'power') this._renderPowerOverlay(ctx, range, inView);
        else if (OVERLAYS[this.mode]) this._renderHeatOverlay(ctx, range, inView);
        else if (this.focusService) this._renderFocusVeil(ctx, inView);
        // Kraftledning eller kraftverk valt, eller El-fliken öppen: visa var elen når
        if (this.powerFocus && this.mode === 'normal') this._renderPowerCover(ctx, range, inView, 0.85);
        // Vägverktyg valt i snö eller vinter: befintliga vägar markeras, så att de syns även när de är oplogade
        if (this.roadFocus && this.mode === 'normal' && this._wintry()) this._renderRoadHighlight(ctx, range, inView);
        this._drawSectors(ctx);
        if (this.showDistricts) this._drawDistricts(ctx, range, inView);
        this._drawPreviewTints(ctx);
        this._drawSelection(ctx);
        this._drawCoverage(ctx);
        this._drawUpgradeTiles(ctx);
        this._drawRouteTiles(ctx, o);
        this._drawObjects(ctx, range, inView, o);
        if (this.focusService && this.mode === 'normal') this._drawFocusMarkers(ctx, inView);
        this._drawParticles(ctx);
        this._drawRoute(ctx, o);
        this._drawStatusIcons(ctx, inView);
        this._drawUpgradeIcons(ctx, inView);
        this._drawEventIcons(ctx, inView);
        this._drawPreviewGhost(ctx);
      }
      this._drawUpgradePreview(ctx);
      this._drawCursor(ctx);
      if (o.emit !== false) this._tickEmitters(dt, inView, o);

      // Skärmrymd: solnedgång, väder och etiketter
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (L && L.sunset > 0.01) {
        ctx.fillStyle = 'rgba(255,128,56,' + (L.sunset * 0.12).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (this.mode !== 'pipes' && !this.menuMode) this._drawWeather(ctx, o.paused ? 0 : dt);
      if (this.buyMode) this._drawSectorLabels(ctx);
      if (this.showDistricts && this.mode !== 'pipes') this._drawDistrictLabels(ctx, range);
    }

    /* ---------------- Stadsdelar (zoner) ---------------- */
    _districtList() {
      return this.districtSource ? this.districtSource.districts : [];
    }

    _drawDistricts(ctx, r, inView) {
      const w = this.world;
      const S = w.size;
      const list = this._districtList();
      if (!list.length) return;
      const tints = {};
      const colors = {};
      for (const d of list) {
        tints[d.id] = this.sp.districtTint(d.color);
        colors[d.id] = d.color;
      }
      // Marken utanför stadsdelarna mörkas lite, så att färgerna sticker ut även på snö
      ctx.fillStyle = this.highContrast ? 'rgba(0,0,0,0.45)' : 'rgba(12,16,30,0.28)';
      this._mapPolygon(ctx, 34);
      ctx.fill();
      for (let y = r.y0; y <= r.y1; y++)
        for (let x = r.x0; x <= r.x1; x++) {
          const k = w.idx(x, y);
          const z = w.zone[k];
          if (!z || !tints[z] || w.terrain[k] === T.MOUNTAIN) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 20, 20, 20)) continue;
          ctx.drawImage(tints[z], tt[0] - 16, tt[1]);
        }
      // Gränsen runt varje stadsdel: en mörk linje under en linje i stadsdelens färg
      const zoneAt = (x, y) => (x < 0 || y < 0 || x >= S || y >= S ? 0 : w.zone[w.idx(x, y)]);
      const edges = {};
      for (let y = r.y0; y <= r.y1; y++)
        for (let x = r.x0; x <= r.x1; x++) {
          const z = zoneAt(x, y);
          if (!z || !colors[z]) continue;
          const a = this.tileTop(x, y);
          if (!inView(a[0], a[1], 20, 20, 20)) continue;
          const b = this.tileTop(x + 1, y);
          const c = this.tileTop(x + 1, y + 1);
          const d = this.tileTop(x, y + 1);
          const segs = edges[z] || (edges[z] = []);
          if (zoneAt(x, y - 1) !== z) segs.push(a, b);
          if (zoneAt(x + 1, y) !== z) segs.push(b, c);
          if (zoneAt(x, y + 1) !== z) segs.push(c, d);
          if (zoneAt(x - 1, y) !== z) segs.push(d, a);
        }
      const lw = Math.max(1.5, 3 / this.cam.zoom);
      ctx.lineCap = 'round';
      for (const pass of [0, 1]) {
        for (const z in edges) {
          const segs = edges[z];
          ctx.beginPath();
          for (let i = 0; i < segs.length; i += 2) {
            ctx.moveTo(segs[i][0], segs[i][1]);
            ctx.lineTo(segs[i + 1][0], segs[i + 1][1]);
          }
          ctx.lineWidth = pass ? lw : lw + Math.max(1.5, 3 / this.cam.zoom);
          ctx.strokeStyle = pass ? colors[z] : 'rgba(10,8,6,0.85)';
          ctx.stroke();
        }
      }
      ctx.lineCap = 'butt';
    }

    _drawDistrictLabels(ctx, r) {
      const w = this.world;
      const list = this._districtList();
      if (!list.length) return;
      const acc = {};
      for (let y = r.y0; y <= r.y1; y++)
        for (let x = r.x0; x <= r.x1; x++) {
          const z = w.zone[w.idx(x, y)];
          if (!z) continue;
          const a = acc[z] || (acc[z] = { x: 0, y: 0, n: 0 });
          a.x += x + 0.5;
          a.y += y + 0.5;
          a.n++;
        }
      ctx.font = '700 ' + Math.round(13 * this.dpr) + 'px system-ui, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const d of list) {
        const a = acc[d.id];
        if (!a || a.n < 3) continue;
        const c = this.tileCenter(a.x / a.n, a.y / a.n);
        const s = this.worldToScreen(c[0], c[1]);
        const X = s[0] * this.dpr;
        const Y = s[1] * this.dpr;
        // Skylt med stadsdelens namn och planering på två rader, inramad i stadsdelens färg
        const k = this.dpr;
        const name = d.name;
        const sub = BM.districtPlan(d).name + (d.taxOverride ? ' · egna skatter' : '');
        ctx.font = '800 ' + Math.round(16 * k) + 'px system-ui, "Segoe UI", sans-serif';
        const w1 = ctx.measureText(name).width;
        ctx.font = '600 ' + Math.round(12 * k) + 'px system-ui, "Segoe UI", sans-serif';
        const w2 = ctx.measureText(sub).width;
        const wd = Math.max(w1, w2) + 30 * k;
        const ht = 42 * k;
        const L = Math.round(X - wd / 2);
        const T = Math.round(Y - ht / 2);
        ctx.fillStyle = '#000';
        ctx.fillRect(L, T + 3 * k, wd, ht);
        ctx.fillStyle = 'rgba(20,16,13,0.94)';
        ctx.fillRect(L, T, wd, ht);
        ctx.lineWidth = 2 * k;
        ctx.strokeStyle = d.color;
        ctx.strokeRect(L + k, T + k, wd - 2 * k, ht - 2 * k);
        ctx.fillStyle = d.color;
        ctx.fillRect(L + 6 * k, T + 8 * k, 8 * k, ht - 16 * k);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#fff3d0';
        ctx.font = '800 ' + Math.round(16 * k) + 'px system-ui, "Segoe UI", sans-serif';
        ctx.fillText(name, L + 20 * k, T + 14 * k);
        ctx.fillStyle = '#e6d8b8';
        ctx.font = '600 ' + Math.round(12 * k) + 'px system-ui, "Segoe UI", sans-serif';
        ctx.fillText(sub, L + 20 * k, T + 30 * k);
        ctx.textAlign = 'center';
      }
    }

    /* ---------------- Täckningscirkel ---------------- */
    _circle(ctx, cx, cy, r, strong) {
      const c = this.tileCenter(cx, cy);
      ctx.beginPath();
      ctx.ellipse(c[0], c[1], r * 16 * Math.SQRT2, r * 8 * Math.SQRT2, 0, 0, Math.PI * 2);
      ctx.fillStyle = strong ? 'rgba(120,220,255,0.08)' : 'rgba(120,220,255,0.05)';
      ctx.fill();
      ctx.lineWidth = 1.4 / this.cam.zoom;
      ctx.strokeStyle = this.highContrast ? 'rgba(255,230,0,0.95)' : 'rgba(255,255,255,0.6)';
      ctx.stroke();
    }

    _drawCoverage(ctx) {
      if (this.preview && this.preview.service) {
        const s = this.preview.service;
        this._circle(ctx, s.cx, s.cy, s.r, true);
      }
      // Befintlig täckning när en ny servicebyggnad ska placeras
      if (this.focusService) {
        for (const b of this.world.buildings.values()) {
          const svc = BM.BUILDINGS[b.type].service;
          if (svc && BM.serviceFocusKey(b.type) === this.focusService) this._circle(ctx, b.x + b.w / 2, b.y + b.h / 2, b.radiusEff || svc.radius, true);
        }
      }
      if (this.selectedId != null) {
        const b = this.world.buildings.get(this.selectedId);
        const def = b && BM.BUILDINGS[b.type];
        if (def && def.service) this._circle(ctx, b.x + b.w / 2, b.y + b.h / 2, b.radiusEff || def.service.radius, false);
      }
    }

    /** Rutor som får bättre service av utbyggnaden som förhandsvisas. Ritas under husen. */
    _drawUpgradeTiles(ctx) {
      const u = this.upgradePreview;
      if (!u) return;
      const img = this.sp.s.tint_green;
      const S = this.world.size;
      const tile = (x, y) => {
        const tt = this.tileTop(x, y);
        ctx.drawImage(img, tt[0] - 16, tt[1]);
      };
      for (const b of u.homes) for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) tile(b.x + i, b.y + j);
      for (const k of u.tiles) tile(k % S, (k / S) | 0);
    }

    /** Streckad guldcirkel med den nya räckvidden och glada gubbar över husen som får bättre service. */
    _drawUpgradePreview(ctx) {
      const u = this.upgradePreview;
      if (!u) return;
      if (u.radius) {
        const c = this.tileCenter(u.cx, u.cy);
        const k = Math.SQRT2 * 16;
        const ring = (r) => {
          ctx.moveTo(c[0] + r * k, c[1]);
          ctx.ellipse(c[0], c[1], r * k, (r * k) / 2, 0, 0, Math.PI * 2);
        };
        const px = 1 / this.cam.zoom;
        // Området som tillkommer mellan den gamla och den nya cirkeln
        ctx.beginPath();
        ring(u.radius[0]);
        ring(u.radius[1]);
        ctx.fillStyle = 'rgba(255,210,63,0.2)';
        ctx.fill('evenodd');
        // Mörk kant under strecken, så att cirkeln syns även på snö
        ctx.beginPath();
        ring(u.radius[1]);
        ctx.lineWidth = 5 * px;
        ctx.strokeStyle = 'rgba(27,20,12,0.85)';
        ctx.stroke();
        ctx.setLineDash([12 * px, 7 * px]);
        ctx.lineDashOffset = this.reducedMotion ? 0 : -this.time * 16 * px;
        ctx.lineWidth = 3 * px;
        ctx.strokeStyle = this.highContrast ? '#ffe600' : '#ffd23f';
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
      }
      if (this.mode === 'pipes') return;
      const e = this.sp.s.emoji;
      for (const b of u.homes) {
        if (BM.BUILDINGS[b.type].kind !== 'res') continue;
        const spr = this.sp.buildingSprite(b);
        const tt = this.tileTop(b.x, b.y);
        const c = this.tileCenter(b.x + b.w / 2, b.y + b.h / 2);
        ctx.drawImage(e, Math.round(c[0] - e.width / 2), Math.round(tt[1] + (spr ? spr.topY : -16) - e.height - 1));
      }
    }

    /** Gröna emojis ovanför påverkade byggnader; svagare ju längre ut i radien. */
    spawnEmojis(list) {
      for (const it of list) {
        const spr = this.sp.buildingSprite(it.b);
        const tt = this.tileTop(it.b.x, it.b.y);
        const c = this.tileCenter(it.b.x + it.b.w / 2, it.b.y + it.b.h / 2);
        this.particles.push({
          emoji: true,
          x: c[0],
          y: tt[1] + (spr ? spr.topY : -16) - 6,
          vx: 0,
          vy: this.reducedMotion ? 0 : -9,
          g: 0,
          life: -it.delay,
          max: 1.7,
          size: 0,
          grow: 0,
          strength: it.strength
        });
      }
    }

    /** Kartans romb. lift höjer bakkanterna så att höga träd längs kanten också täcks. */
    _mapPolygon(ctx, lift) {
      const S = this.world.size;
      const L = lift || 0;
      const a = this.tileTop(0, 0);
      const b = this.tileTop(S, 0);
      const c = this.tileTop(S, S);
      const d = this.tileTop(0, S);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1] - L);
      ctx.lineTo(b[0] + 2, b[1] - L);
      ctx.lineTo(b[0] + 2, b[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(d[0] - 2, d[1]);
      ctx.lineTo(d[0] - 2, d[1] - L);
      ctx.closePath();
    }

    _drawCliffs(ctx, inView) {
      const w = this.world;
      const S = w.size;
      const s = this.sp.s;
      for (let x = 0; x < S; x++) {
        const tt = this.tileTop(x, S - 1);
        if (!inView(tt[0], tt[1], 40, 40, 10)) continue;
        ctx.drawImage(s['cliffL_' + (w.isWater(x, S - 1) ? 1 : 0)], tt[0] - 16, tt[1]);
      }
      for (let y = 0; y < S; y++) {
        const tt = this.tileTop(S - 1, y);
        if (!inView(tt[0], tt[1], 40, 40, 10)) continue;
        ctx.drawImage(s['cliffR_' + (w.isWater(S - 1, y) ? 1 : 0)], tt[0] - 16, tt[1]);
      }
    }

    _drawGridLines(ctx, color) {
      const S = this.world.size;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1 / this.cam.zoom;
      ctx.beginPath();
      for (let i = 0; i <= S; i++) {
        let a = this.tileTop(i, 0);
        let b = this.tileTop(i, S);
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        a = this.tileTop(0, i);
        b = this.tileTop(S, i);
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
      }
      ctx.stroke();
    }

    _drawWaterSparkles(ctx, r, inView) {
      const w = this.world;
      const t = this.reducedMotion ? 0 : this.time;
      ctx.fillStyle = 'rgba(235,248,255,' + (0.85 * (1 - this.nightA * 1.1)).toFixed(3) + ')';
      for (let y = r.y0; y <= r.y1; y++) {
        for (let x = r.x0; x <= r.x1; x++) {
          const i = w.idx(x, y);
          if (w.terrain[i] !== T.WATER || w.road[i]) continue;
          const h = BM.hash2(x, y, 44);
          if (h > 0.3) continue;
          const ph = (t * 0.7 + h * 17) % 2.4;
          if (ph > 0.9) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 20, 20, 20)) continue;
          const ox = Math.round((BM.hash2(x, y, 45) - 0.5) * 14);
          const oy = 5 + Math.round(BM.hash2(x, y, 46) * 6);
          const len = ph < 0.3 || ph > 0.6 ? 1 : 3;
          ctx.fillRect(tt[0] + ox, tt[1] + oy, len, 1);
        }
      }
    }

    _drawSectors(ctx) {
      const w = this.world;
      const n = w.sps;
      const SZ = w.sec;
      ctx.lineWidth = 1.5 / this.cam.zoom;
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          if (w.sectors[sy * n + sx]) continue;
          const a = this.tileTop(sx * SZ, sy * SZ);
          const b = this.tileTop(sx * SZ + SZ, sy * SZ);
          const c = this.tileTop(sx * SZ + SZ, sy * SZ + SZ);
          const d = this.tileTop(sx * SZ, sy * SZ + SZ);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.lineTo(c[0], c[1]);
          ctx.lineTo(d[0], d[1]);
          ctx.closePath();
          const buyable = this.buyMode && this.buyAllowed !== false && w.isSectorBuyable(sx, sy);
          ctx.fillStyle = buyable ? 'rgba(255,214,60,0.16)' : 'rgba(10,22,16,0.36)';
          ctx.fill();
          ctx.setLineDash(buyable ? [] : [5, 4]);
          ctx.strokeStyle = buyable ? 'rgba(255,214,60,0.95)' : 'rgba(255,255,255,0.5)';
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    _drawSectorLabels(ctx) {
      const w = this.world;
      const n = w.sps;
      const SZ = w.sec;
      ctx.font = '700 ' + Math.round(13 * this.dpr) + 'px system-ui, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let sy = 0; sy < n; sy++)
        for (let sx = 0; sx < n; sx++) {
          if (!w.isSectorBuyable(sx, sy)) continue;
          const c = this.tileCenter(sx * SZ + SZ / 2, sy * SZ + SZ / 2);
          const s = this.worldToScreen(c[0], c[1]);
          const X = s[0] * this.dpr;
          const Y = s[1] * this.dpr;
          const locked = this.buyAllowed === false;
          const txt1 = locked ? 'Låst mark' : 'Köp mark';
          const txt2 = locked ? 'Kräver nästa milstolpe' : BM.formatMoney(this.sectorPrice);
          const wd = Math.max(ctx.measureText(txt1).width, ctx.measureText(txt2).width) + 20 * this.dpr;
          const hh = 40 * this.dpr;
          ctx.fillStyle = 'rgba(40,24,12,0.88)';
          ctx.strokeStyle = '#ffd23f';
          ctx.lineWidth = 2 * this.dpr;
          ctx.beginPath();
          ctx.rect(X - wd / 2, Y - hh / 2, wd, hh);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fff3d0';
          ctx.fillText(txt1, X, Y - 8 * this.dpr);
          ctx.fillStyle = '#ffd23f';
          ctx.fillText(txt2, X, Y + 9 * this.dpr);
        }
    }

    _drawPreviewTints(ctx) {
      const p = this.preview;
      if (!p) return;
      const s = this.sp.s;
      for (const t of p.tiles) {
        if (!this.world.inB(t.x, t.y)) continue;
        const tt = this.tileTop(t.x, t.y);
        let key = t.ok ? 'tint_green' : 'tint_red';
        if (p.bulldozer) key = t.ok ? 'tint_red' : 'tint_redsoft';
        ctx.drawImage(s[key], tt[0] - 16, tt[1]);
        if (p.bulldozer && t.ok) ctx.drawImage(s.outline_red, tt[0] - 16, tt[1]);
      }
    }

    _drawPreviewGhost(ctx) {
      const p = this.preview;
      if (!p || !p.building) return;
      const b = p.building;
      const def = BM.BUILDINGS[b.type];
      const spr = this.sp.buildingSprite({ type: b.type, w: def.w, h: def.h, level: 1, constr: 0, variant: 0 });
      if (!spr) return;
      const tt = this.tileTop(b.x, b.y);
      ctx.globalAlpha = b.ok ? 0.78 : 0.45;
      // Förhandsvisningen visar åt vilket håll byggnaden kommer att vändas
      this._blit(ctx, spr.canvas, spr, tt, this.world.facingFlip(def, b.x, b.y));
      ctx.globalAlpha = 1;
    }

    /** Ritar en byggnadsbild, eventuellt speglad så att entrén vetter mot vägen. */
    _blit(ctx, img, spr, tt, flip) {
      if (!flip) {
        ctx.drawImage(img, tt[0] - spr.ax, tt[1] - spr.ay);
        return;
      }
      ctx.save();
      ctx.translate(tt[0] + spr.ax, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, tt[1] - spr.ay);
      ctx.restore();
    }

    _drawSelection(ctx) {
      if (this.selectedId == null) return;
      const b = this.world.buildings.get(this.selectedId);
      if (!b) {
        this.selectedId = null;
        return;
      }
      const s = this.sp.s;
      const pulse = this.reducedMotion ? 1 : 0.6 + Math.sin(this.time * 5) * 0.4;
      ctx.globalAlpha = pulse;
      for (let j = 0; j < b.h; j++)
        for (let i = 0; i < b.w; i++) {
          const tt = this.tileTop(b.x + i, b.y + j);
          ctx.drawImage(s.tint_yellow, tt[0] - 16, tt[1]);
        }
      ctx.globalAlpha = 1;
    }

    _drawCursor(ctx) {
      const s = this.sp.s;
      const w = this.world;
      if (this.hover && !this.preview && w.inB(this.hover.x, this.hover.y) && !this.menuMode) {
        const tt = this.tileTop(this.hover.x, this.hover.y);
        ctx.drawImage(this.highContrast ? s.outline_yellow : s.outline_white, tt[0] - 16, tt[1]);
      }
      if (this.showCursor && this.cursor && w.inB(this.cursor.x, this.cursor.y)) {
        const tt = this.tileTop(this.cursor.x, this.cursor.y);
        ctx.drawImage(s.outline_yellow, tt[0] - 16, tt[1]);
        ctx.drawImage(s.outline_yellow, tt[0] - 16, tt[1] - 1);
        // Liten pil ovanför markören
        const bob = this.reducedMotion ? 0 : Math.round(Math.sin(this.time * 4) * 1.5);
        ctx.fillStyle = '#ffd23f';
        ctx.strokeStyle = '#1b1a24';
        ctx.lineWidth = 1 / this.cam.zoom;
        ctx.beginPath();
        ctx.moveTo(tt[0] - 4, tt[1] - 10 + bob);
        ctx.lineTo(tt[0] + 4, tt[1] - 10 + bob);
        ctx.lineTo(tt[0], tt[1] - 4 + bob);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    /* ---------------- Objekt (djupsorterade) ---------------- */
    _collectObjects(range, inView, o) {
      const w = this.world;
      const list = [];
      const poles = this._poles();
      for (const b of w.buildings.values()) {
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 120, 140, 120)) continue;
        // En obebyggd tomt med kraftledning ritas före stolpen på samma ruta
        const under = b.level === 0 && w.hasLine(b.x, b.y);
        list.push({ k: under ? b.x + b.y + 0.2 : b.x + b.w / 2 + b.y + b.h / 2, t: 0, b: b });
      }
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          const i = w.idx(x, y);
          if (w.farm[i] === PASTURE && this.gstate !== 'winter' && this.gstate.indexOf('snow') !== 0 && BM.hash2(x, y, 53) < 0.3) {
            // Betande kor och får strövar sakta inom sin ruta
            const ph = BM.hash2(x, y, 54) * 6.28;
            const tm = this.reducedMotion ? 0 : this.time * 0.22;
            const fx = x + 0.5 + Math.sin(tm + ph) * 0.24;
            const fy = y + 0.5 + Math.sin(tm * 0.7 + ph * 2) * 0.2;
            const c = this.tileCenter(fx, fy);
            if (inView(c[0], c[1], 20, 20, 20)) list.push({ k: fx + fy, t: 4, x: x, y: y, c: c, left: Math.cos(tm + ph) < 0, graze: Math.floor(tm * 3 + ph) % 3 > 0 });
          }
          // Bara rutor med stolpe ritas. Ledningen spänns mellan stolparna över rutorna däremellan.
          if (!w.powerLine[i] || !poles[i]) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 80, 60, 80)) continue;
          list.push({ k: x + y + 0.3, t: 1, x: x, y: y });
        }
      if (o.traffic) {
        for (const car of o.traffic.cars) {
          if (car.state === 'inside') continue;
          const c = this.tileCenter(car.fx, car.fy);
          if (!inView(c[0], c[1], 20, 20, 20)) continue;
          list.push({ k: car.fx + car.fy, t: 2, car: car, c: c });
        }
      }
      // Fotgängare syns från normal zoom och närmare. Längre ut blir de bara prickar.
      if (o.walkers && this.cam.zoom >= 1) {
        for (const p of o.walkers.list) {
          if (p.state === 'inside') continue;
          const c = this.tileCenter(p.fx, p.fy);
          if (!inView(c[0], c[1], 12, 12, 12)) continue;
          list.push({ k: p.fx + p.fy, t: 5, p: p, c: c });
        }
      }
      if (this.fleet) {
        for (const v of this.fleet.list) {
          if (v.dead) continue;
          const p = this.fleet.position(v, this.alpha);
          const c = this.tileCenter(p.fx, p.fy);
          if (!inView(c[0], c[1], 24, 24, 24)) continue;
          list.push({ k: p.fx + p.fy, t: 3, v: v, fx: p.fx, fy: p.fy });
        }
      }
      list.sort((a, b) => a.k - b.k);
      return list;
    }

    /**
     * Genomsikt när en väg eller ledning byggs: husen runt muspekaren (och längs linjen som dras) tonas ned,
     * så att vägar och ledningar bakom höga hus syns innan man pekar på dem. Punkterna är världskoordinater.
     */
    _xrayPoints() {
      if (!this.xray || this.mode !== 'normal' || this.menuMode) return null;
      const out = [];
      if (this.pointerScreen) out.push(this.screenToWorld(this.pointerScreen.x, this.pointerScreen.y));
      else if (this.hover) out.push(this.tileCenter(this.hover.x + 0.5, this.hover.y + 0.5));
      else if (this.showCursor && this.cursor) out.push(this.tileCenter(this.cursor.x + 0.5, this.cursor.y + 0.5));
      // Under dragning: hela linjen, med några rutors mellanrum
      const p = this.preview;
      if (p && p.tiles && p.tiles.length > 1) {
        const step = Math.max(2, Math.ceil(p.tiles.length / 120));
        for (let i = 0; i < p.tiles.length; i += step) out.push(this.tileCenter(p.tiles[i].x + 0.5, p.tiles[i].y + 0.5));
        const last = p.tiles[p.tiles.length - 1];
        out.push(this.tileCenter(last.x + 0.5, last.y + 0.5));
      }
      return out.length ? out : null;
    }

    /**
     * Hur synlig en byggnad ska vara under genomsikten (1 = som vanligt). Byggnadens siluett räknas som en rektangel
     * från fotavtryckets vänstra till högra hörn och från taket ned till det främre hörnet. Nära en punkt blir huset
     * nästan genomskinligt, och längre bort tonas det mjukt tillbaka.
     */
    _xrayAlpha(b, pts) {
      const spr = this.sp.buildingSprite(b);
      if (!spr) return 1;
      const L = this.tileCenter(b.x, b.y + b.h);
      const R = this.tileCenter(b.x + b.w, b.y);
      const B = this.tileCenter(b.x + b.w, b.y + b.h);
      const top = this.tileTop(b.x, b.y)[1] + (spr.topY != null ? spr.topY : -spr.ay);
      const RAD = XRAY_RADIUS;
      let d = Infinity;
      for (const [px, py] of pts) {
        const dx = px < L[0] ? L[0] - px : px > R[0] ? px - R[0] : 0;
        const dy = py < top ? top - py : py > B[1] ? py - B[1] : 0;
        d = Math.min(d, Math.hypot(dx, dy * 1.4));
        if (d === 0) break;
      }
      if (d >= RAD) return 1;
      const k = d / RAD;
      const min = this.highContrast ? 0.15 : 0.22;
      return min + (1 - min) * k * k;
    }

    _drawObjects(ctx, range, inView, o) {
      const list = this._collectObjects(range, inView, o);
      this._xray = this._xrayPoints();
      const w = this.world;
      const s = this.sp;
      const powerMode = this.mode === 'power';
      const ov = OVERLAYS[this.mode];
      for (const it of list) {
        // Ett objekt som inte går att rita hoppas över, så att resten av staden ändå ritas och spelet fortsätter
        try {
          this._drawObject(ctx, it, w, s, powerMode, ov);
        } catch (e) {
          ctx.globalAlpha = 1;
          this._objectError(e, it);
        }
      }
    }

    /** Ritar ett objekt på kartan: byggnad, stolpe, fordon, djur, fotgängare eller bil. */
    /** Tunn ljus kontur runt en genomskinlig byggnad, så att man ser var huset står. */
    _outlineGhost(ctx, b) {
      const spr = this.sp.buildingSprite(b);
      if (!spr) return;
      const L = this.tileCenter(b.x, b.y + b.h);
      const R = this.tileCenter(b.x + b.w, b.y);
      const B = this.tileCenter(b.x + b.w, b.y + b.h);
      const T = this.tileTop(b.x, b.y);
      const top = spr.topY != null ? T[1] + spr.topY : T[1] - spr.ay;
      // Lådan räcker upp till spritens högsta punkt ovanför fotavtryckets bakre hörn
      const h = Math.max(4, T[1] - top);
      ctx.save();
      ctx.strokeStyle = this.highContrast ? '#ffffff' : 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      // Fotavtryckets främre kanter och lodräta hörn upp till taket
      ctx.moveTo(L[0] + 0.5, L[1] + 0.5);
      ctx.lineTo(B[0] + 0.5, B[1] + 0.5);
      ctx.lineTo(R[0] + 0.5, R[1] + 0.5);
      for (const c of [L, B, R]) {
        ctx.moveTo(c[0] + 0.5, c[1] + 0.5);
        ctx.lineTo(c[0] + 0.5, c[1] - h + 0.5);
      }
      ctx.moveTo(L[0] + 0.5, L[1] - h + 0.5);
      ctx.lineTo(B[0] + 0.5, B[1] - h + 0.5);
      ctx.lineTo(R[0] + 0.5, R[1] - h + 0.5);
      ctx.stroke();
      ctx.restore();
    }

    _drawObject(ctx, it, w, s, powerMode, ov) {
      if (it.t === 0) {
        let tint = null;
        let dim = false;
        const fade = this._xray && !ov && !powerMode ? this._xrayAlpha(it.b, this._xray) : 1;
        if (ov) {
          // Kartvyer: husen färgas efter trivsel, brottslighet eller luft. Övriga byggnader tonas ned.
          const def = BM.BUILDINGS[it.b.type];
          const v = ov.value(it.b, def, w);
          if (v == null) ctx.globalAlpha = ov.focus && ov.focus(def) ? 1 : 0.42;
          else tint = SCALE[Math.round(BM.clamp(v, 0, 1) * (SCALE.length - 1))];
        }
        // I el-vyn tonas byggnaderna ned så att gul/röd elmarkering syns igenom
        else if (powerMode && BM.BUILDINGS[it.b.type].kind !== 'power') ctx.globalAlpha = 0.5;
        // Väg eller ledning byggs: husen runt muspekaren blir genomskinliga så att det bakom dem syns
        else if (fade < 0.98) {
          ctx.globalAlpha = fade;
          this._drawBuilding(ctx, it.b, false);
          ctx.globalAlpha = 1;
          if (fade < 0.45) this._outlineGhost(ctx, it.b);
          return;
        }
        // Ny servicebyggnad på gång: bara byggnader av samma servicetyp är fullt upplysta
        else if (this.focusService) {
          if (BM.serviceFocusKey(it.b.type) === this.focusService) this._outlineBuilding(ctx, it.b);
          else {
            // Övriga byggnader tonas ned och mörkas, så att snötäckta tak inte lyser lika starkt som de framhävda
            ctx.globalAlpha = this.highContrast ? 0.25 : 0.45;
            dim = true;
          }
        }
        // Med stadsdelar synliga färgas byggnaderna i stadsdelens färg. De ritas hela, så att inget lyser igenom.
        else if (this.showDistricts) {
          const z = w.zone[w.idx(it.b.x, it.b.y)];
          const d = z && this.districtSource && this.districtSource.districtById(z);
          if (d) tint = d.color;
          else dim = true;
        }
        this._drawBuilding(ctx, it.b, false);
        if (tint) this._tintBuilding(ctx, it.b, tint, ov ? 0.6 : 0.38);
        if (dim) this._tintBuilding(ctx, it.b, 'rgb(12,16,30)', 0.3);
        ctx.globalAlpha = 1;
      } else if (it.t === 1) {
        if (this.focusService) ctx.globalAlpha = 0.3;
        this._drawPole(ctx, it.x, it.y);
        ctx.globalAlpha = 1;
      }
      else if (it.t === 3) this._drawVehicle(ctx, it);
      else if (it.t === 4) this._drawAnimal(ctx, it);
      else if (it.t === 5) this._drawWalker(ctx, it);
      else {
        const spr = s.cars[it.car.dir][it.car.color];
        const X = Math.round(it.c[0] - spr.cx);
        const Y = Math.round(it.c[1] - spr.cy);
        ctx.globalAlpha = it.car.alpha;
        ctx.drawImage(this._n(spr.canvas), X, Y);
        if (this.lampA > 0.01) this._headlights(ctx, it.car.fx, it.car.fy, it.car.dir, 0.42, 'car');
        ctx.globalAlpha = 1;
        this._drawTripBubble(ctx, it.car, it.c);
      }
    }

    /** Rapporterar ett objekt som inte gick att rita, med vad det var och var det står. */
    _objectError(e, it) {
      let what = 'objekt';
      if (it.t === 0 && it.b) what = 'byggnad ' + it.b.type + ' (id ' + it.b.id + ', nivå ' + it.b.level + ', utbyggnader ' + (it.b.ups || 0) + ') vid ' + it.b.x + ',' + it.b.y;
      else if (it.t === 1) what = 'kraftledningsstolpe vid ' + it.x + ',' + it.y;
      else if (it.t === 3 && it.v) what = 'fordon ' + it.v.kind + ' (riktning ' + it.v.dir + ')';
      else if (it.t === 4) what = 'djur';
      else if (it.t === 5) what = 'fotgängare';
      else if (it.car) what = 'bil (riktning ' + it.car.dir + ', färg ' + it.car.color + ')';
      if (BM.reportError) BM.reportError(e, 'ritning av ' + what);
    }

    /* ---------------- Invånarnas bilar ---------------- */
    /** Bilen närmast en punkt i fönstret, eller null. Bilar som är parkerade i ett hus går inte att klicka på. */
    carAt(sx, sy, traffic) {
      const [wx, wy] = this.screenToWorld(sx, sy);
      const tile = this.screenToTile(sx, sy);
      // Intill ett hus krävs en träff mitt på bilen, så att det går att klicka på huset
      const onHouse = this.world.inB(tile.x, tile.y) && this.world.buildingAt(tile.x, tile.y);
      let best = null;
      let bd = onHouse ? 4 : Math.max(7, 14 / this.cam.zoom);
      for (const car of traffic.cars) {
        if (car.state === 'inside') continue;
        const c = this.tileCenter(car.fx, car.fy);
        const d = Math.hypot(c[0] - wx, c[1] - 2 - wy);
        if (d < bd) {
          bd = d;
          best = car;
        }
      }
      return best;
    }

    /** Bubbla ovanför en bil som visar dess ärende när den startar och när den är framme. */
    _drawTripBubble(ctx, car, c) {
      if (car.tag <= 0 || car === this.selectedCar || this.cam.zoom < 1 || this.menuMode || this.focusService || this.mode !== 'normal') return;
      const img = this.sp.s[BM.ERRANDS[car.errand].icon];
      ctx.globalAlpha = Math.min(1, car.tag * 2.5, car.state === 'out' ? car.alpha * 2 : 1);
      ctx.drawImage(img, Math.round(c[0] - img.width / 2), Math.round(c[1] - 7 - img.height));
      ctx.globalAlpha = 1;
    }

    /** Den valda bilens start och mål får gula rutor under husen. */
    _drawRouteTiles(ctx, o) {
      const car = this.selectedCar;
      if (!car || !o.traffic) return;
      const img = this.sp.s.tint_yellow;
      for (const ref of car.state === 'inside' ? [car.to] : [car.from, car.to]) {
        const b = o.traffic.place(this.world, ref);
        if (!b) continue;
        for (let j = 0; j < b.h; j++)
          for (let i = 0; i < b.w; i++) {
            const tt = this.tileTop(b.x + i, b.y + j);
            ctx.drawImage(img, tt[0] - 16, tt[1]);
          }
      }
    }

    /** Den valda bilens väg: streckad linje till målet, ring runt bilen och bubbla över målets tak. Syns även bakom hus. */
    _drawRoute(ctx, o) {
      const car = this.selectedCar;
      if (!car || !o.traffic || this.mode !== 'normal') return;
      const px = 1 / this.cam.zoom;
      const gold = this.highContrast ? '#ffe600' : '#ffd23f';
      if (car.state !== 'inside') {
        const at = this.tileCenter(car.fx, car.fy);
        ctx.beginPath();
        ctx.moveTo(at[0], at[1]);
        for (let i = car.seg; i < car.pts.length; i++) ctx.lineTo(...this.tileCenter(car.pts[i].x, car.pts[i].y));
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5 * px;
        ctx.strokeStyle = 'rgba(27,20,12,0.75)';
        ctx.stroke();
        ctx.setLineDash([9 * px, 6 * px]);
        ctx.lineWidth = 3 * px;
        ctx.strokeStyle = gold;
        ctx.stroke();
        ctx.setLineDash([]);
        for (const [w, col] of [[5, 'rgba(27,20,12,0.75)'], [2.5, gold]]) {
          ctx.beginPath();
          ctx.ellipse(at[0], at[1], 11, 5.5, 0, 0, Math.PI * 2);
          ctx.lineWidth = w * px;
          ctx.strokeStyle = col;
          ctx.stroke();
        }
        const spr = this.sp.cars[car.dir][car.color];
        ctx.globalAlpha = car.alpha;
        ctx.drawImage(spr.canvas, Math.round(at[0] - spr.cx), Math.round(at[1] - spr.cy));
        ctx.globalAlpha = 1;
      }
      const b = o.traffic.place(this.world, car.to);
      if (!b) return;
      const spr = this.sp.buildingSprite(b);
      const tt = this.tileTop(b.x, b.y);
      const c = this.tileCenter(b.x + b.w / 2, b.y + b.h / 2);
      const img = this.sp.s[BM.ERRANDS[car.errand].icon];
      const bob = this.reducedMotion ? 0 : Math.round(Math.sin(this.time * 4) * 1.5);
      // Dubbel storlek, så att målet är lätt att hitta
      ctx.drawImage(img, Math.round(c[0]) - img.width, Math.round(tt[1] + (spr ? spr.topY : -16)) - img.height * 2 - 1 + bob, img.width * 2, img.height * 2);
    }

    /** Ko eller får. Djuren i samma hage är av samma sort. */
    _drawAnimal(ctx, it) {
      const kind = BM.hash2(Math.floor(it.x / 5), Math.floor(it.y / 4), 59) < 0.55 ? 'cow' : 'sheep';
      const img = this.sp.s[kind][it.graze ? 1 : 0];
      const X = Math.round(it.c[0] - img.width / 2);
      const Y = Math.round(it.c[1] - img.height + 2);
      if (this.focusService) ctx.globalAlpha = 0.38;
      ctx.fillStyle = 'rgba(10,20,30,0.22)';
      ctx.fillRect(X + 1, Y + img.height - 2, img.width - 1, 2);
      if (it.left) {
        ctx.save();
        ctx.translate(X + img.width, Y);
        ctx.scale(-1, 1);
        ctx.drawImage(this._n(img), 0, 0);
        ctx.restore();
      } else ctx.drawImage(this._n(img), X, Y);
      ctx.globalAlpha = 1;
    }

    /* ---------------- Fotgängare ---------------- */
    _drawWalker(ctx, it) {
      const p = it.p;
      const walking = p.state === 'walk' && !this.reducedMotion;
      const frame = walking ? 1 + (Math.floor(p.step) % 2) : 0;
      const back = p.dir === 2 || p.dir === 3;
      const img = this.sp.walker(p.look, frame, back);
      const X = Math.round(it.c[0]) - 1;
      const Y = Math.round(it.c[1]) - img.height + 1;
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = 'rgba(10,20,30,0.28)';
      ctx.fillRect(X, Y + img.height - 1, img.width + 1, 1);
      // Hunden går en bit bakom
      if (p.look.dog) {
        const D = BM.RoadPath.DIRS[p.dir];
        const c = this.tileCenter(p.fx - D[0] * 0.14, p.fy - D[1] * 0.14);
        const dog = this.sp.dog(walking ? Math.floor(p.step * 1.5) % 2 : 0);
        const dx = Math.round(c[0]) - 1;
        const dy = Math.round(c[1]) - dog.height + 1;
        if (D[0] - D[1] < 0) {
          ctx.save();
          ctx.translate(dx + dog.width, dy);
          ctx.scale(-1, 1);
          ctx.drawImage(this._n(dog), 0, 0);
          ctx.restore();
        } else ctx.drawImage(this._n(dog), dx, dy);
      }
      ctx.drawImage(this._n(img), X, Y);
      ctx.globalAlpha = 1;
    }

    /* ---------------- Ljus och mörker ---------------- */
    /** Bilden i nattens mörker: en färdigmörkad kopia, så att små saker bara behöver ritas en gång. */
    _n(img) {
      return this.nightLv ? BM.NightFx.darkened(img, this.nightLv) : img;
    }

    /** Sken från gatlyktorna längs vägarna. Skenet ritas en gång per kartbit och sparas. */
    _drawLamps(ctx, r, inView) {
      const vx0 = this.view.x0;
      const vy0 = this.view.y0;
      const vx1 = this.view.x1;
      const vy1 = this.view.y1;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.lampA;
      for (const c of this.chunks) {
        if (!c) continue;
        const cw = c.canvas.width;
        const chh = c.canvas.height;
        if (c.left > vx1 || c.left + cw < vx0 || c.top > vy1 || c.top + chh < vy0) continue;
        if (!c.lamps || c.lampsDirty) this._renderLamps(c);
        if (c.lamps.any) ctx.drawImage(c.lamps, c.left, c.top);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    _renderLamps(c) {
      const w = this.world;
      const cv = c.lamps || document.createElement('canvas');
      cv.width = c.canvas.width;
      cv.height = c.canvas.height;
      const g = cv.getContext('2d');
      g.clearRect(0, 0, cv.width, cv.height);
      const img = BM.NightFx.glow('lamp', 30, 15, [255, 206, 120, 0.5]);
      let any = false;
      const x0 = c.cx * CH;
      const y0 = c.cy * CH;
      for (let y = y0; y < Math.min(w.size, y0 + CH); y++)
        for (let x = x0; x < Math.min(w.size, x0 + CH); x++) {
          if (!w.road[w.idx(x, y)] || BM.hash2(x, y, 61) > 0.42) continue;
          const p = this.tileCenter(x + 0.5, y + 0.5);
          g.drawImage(img, Math.round(p[0] - 15 - c.left), Math.round(p[1] - 7.5 - c.top));
          any = true;
        }
      cv.any = any;
      c.lamps = cv;
      c.lampsDirty = false;
    }

    /** Strålkastarnas sken framför ett fordon. ahead = hur långt fram (i rutor). */
    _headlights(ctx, fx, fy, dir, ahead, kind) {
      const D = BM.RoadPath.DIRS[dir];
      const c = this.tileCenter(fx + D[0] * ahead, fy + D[1] * ahead);
      const img = kind === 'big' ? BM.NightFx.glow('head2', 18, 9, [255, 244, 200, 0.75]) : BM.NightFx.glow('head', 14, 7, [255, 244, 200, 0.75]);
      const a = ctx.globalAlpha;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * this.lampA;
      ctx.drawImage(img, Math.round(c[0] - img.width / 2), Math.round(c[1] - img.height / 2 - 1));
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a;
    }

    /** Lyser fönstren i byggnaden? Tomma hus och byggnader utan el är mörka. */
    _lightsOn(b) {
      if (b.constr > 0 || b.type === 'ruin') return false;
      const def = BM.BUILDINGS[b.type];
      if (def.growable) return b.level > 0 && b.occ > 0 && b.powered;
      if (def.needsPower || def.powerUse) return !!b.powered;
      return true;
    }

    /** Färgar en byggnad i kartvyerna. */
    _tintBuilding(ctx, b, color, a) {
      const spr = this.sp.buildingSprite(b);
      if (!spr) return;
      const img = (this.bmode && spr.v && spr.v[this.bmode]) || spr.canvas;
      const g = ctx.globalAlpha;
      ctx.globalAlpha = a;
      this._blit(ctx, BM.NightFx.tinted(img, color), spr, this.tileTop(b.x, b.y), b.flip);
      ctx.globalAlpha = g;
    }

    /**
     * En ny servicebyggnad ska placeras: marken mörkas, så att byggnaderna av samma slag syns även på snö,
     * och var och en får en guldmarkering under sig.
     */
    _renderFocusVeil(ctx, inView) {
      ctx.fillStyle = this.highContrast ? 'rgba(0,0,0,0.55)' : 'rgba(12,16,30,0.42)';
      this._mapPolygon(ctx, 34);
      ctx.fill();
      const col = this.highContrast ? '255,230,0' : '255,210,63';
      ctx.lineWidth = Math.max(1, 1.5 / this.cam.zoom);
      for (const b of this.world.buildings.values()) {
        if (BM.serviceFocusKey(b.type) !== this.focusService) continue;
        const a = this.tileTop(b.x, b.y);
        if (!inView(a[0], a[1], 120, 120, 120)) continue;
        const r = this.tileTop(b.x + b.w, b.y);
        const c = this.tileTop(b.x + b.w, b.y + b.h);
        const l = this.tileTop(b.x, b.y + b.h);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(r[0], r[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.lineTo(l[0], l[1]);
        ctx.closePath();
        ctx.fillStyle = 'rgba(' + col + ',0.38)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(' + col + ',0.95)';
        ctx.stroke();
      }
    }

    /** En guldpil ovanför varje byggnad av samma slag som den som ska placeras. Lika stor på skärmen vid alla zoomnivåer. */
    _drawFocusMarkers(ctx, inView) {
      const k = 1 / this.cam.zoom;
      const fill = this.highContrast ? '#ffe600' : '#ffd23f';
      ctx.lineWidth = 1.5 * k;
      ctx.strokeStyle = '#1a1208';
      ctx.fillStyle = fill;
      for (const b of this.world.buildings.values()) {
        if (BM.serviceFocusKey(b.type) !== this.focusService) continue;
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 120, 160, 120)) continue;
        const spr = this.sp.buildingSprite(b);
        const c = this.tileCenter(b.x + b.w / 2, b.y + b.h / 2);
        const y = tt[1] + (spr ? spr.topY : -20) - 4 * k;
        ctx.beginPath();
        ctx.moveTo(c[0], y);
        ctx.lineTo(c[0] - 6 * k, y - 9 * k);
        ctx.lineTo(c[0] + 6 * k, y - 9 * k);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    /** Guldkontur runt en byggnad, så att den syns mot snö och ljusa tak. Ritas före byggnaden. */
    _outlineBuilding(ctx, b) {
      const spr = this.sp.buildingSprite(b);
      if (!spr) return;
      const img = (this.bmode && spr.v && spr.v[this.bmode]) || spr.canvas;
      const sil = BM.NightFx.tinted(img, this.highContrast ? '#ffe600' : '#ffd23f');
      const tt = this.tileTop(b.x, b.y);
      const d = Math.max(1, 1.5 / this.cam.zoom);
      for (const [dx, dy] of [[-d, 0], [d, 0], [0, -d], [0, d]]) this._blit(ctx, sil, spr, [tt[0] + dx, tt[1] + dy], b.flip);
    }

    /** Kartvyerna trivsel, utsläpp och brottslighet: mörkare mark, smog och polisens räckvidd. */
    _renderHeatOverlay(ctx, r, inView) {
      ctx.fillStyle = 'rgba(10,12,30,0.42)';
      this._mapPolygon(ctx, 34);
      ctx.fill();
      const w = this.world;
      if (this.mode === 'pollution') {
        const paths = SMOG.map(() => new Path2D());
        const used = new Array(SMOG.length).fill(false);
        for (let y = r.y0; y <= r.y1; y++)
          for (let x = r.x0; x <= r.x1; x++) {
            const p = w.pollution[w.idx(x, y)];
            if (!(p >= 0.04)) continue;
            const tt = this.tileTop(x, y);
            if (!inView(tt[0], tt[1], 20, 20, 20)) continue;
            const lv = Math.min(SMOG.length - 1, Math.floor(p / 0.1));
            const P = paths[lv];
            P.moveTo(tt[0], tt[1]);
            P.lineTo(tt[0] + 16, tt[1] + 8);
            P.lineTo(tt[0], tt[1] + 16);
            P.lineTo(tt[0] - 16, tt[1] + 8);
            P.closePath();
            used[lv] = true;
          }
        for (let i = 0; i < SMOG.length; i++) {
          if (!used[i]) continue;
          ctx.fillStyle = SMOG[i];
          ctx.fill(paths[i]);
        }
      } else if (this.mode === 'crime') {
        for (const b of w.buildings.values()) {
          const svc = BM.BUILDINGS[b.type].service;
          if (svc && svc.key === 'police' && b.constr === 0) this._circle(ctx, b.x + b.w / 2, b.y + b.h / 2, b.radiusEff || svc.radius, true);
        }
      }
    }

    /** Blinkande lampor på master och blåljus på polisstationer. */
    _drawLights(ctx, b, spr, tt) {
      const beat = this.reducedMotion ? 0 : Math.floor(this.time * 2 + b.id * 0.37);
      spr.lights.forEach(([x, y, col], i) => {
        if (!this.reducedMotion && (beat + i) % 2) return;
        const X = b.flip ? tt[0] + spr.ax - x - 1 : tt[0] - spr.ax + x;
        const Y = tt[1] - spr.ay + y;
        const a = ctx.globalAlpha;
        ctx.fillStyle = col;
        ctx.globalAlpha = a * 0.4;
        ctx.fillRect(X - 1, Y - 1, 3, 3);
        ctx.globalAlpha = a;
        ctx.fillRect(X, Y, 1, 1);
      });
    }

    /** Skiftnyckel och förloppsmätare över byggnader som byggs ut. */
    _drawUpgradeIcons(ctx, inView) {
      if (this.menuMode) return;
      this._drawActivityIcons(ctx, inView);
      const icon = this.sp.s.icon_build;
      for (const b of this.world.buildings.values()) {
        if (!b.upg) continue;
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 40, 100, 40)) continue;
        const spr = this.sp.buildingSprite(b);
        const c = this.tileCenter(b.x + b.w / 2, b.y + b.h / 2);
        const bob = this.reducedMotion ? 0 : Math.round(Math.sin(this.time * 3) * 1.2);
        const X = Math.round(c[0] - icon.width / 2);
        const Y = Math.round(tt[1] + (spr ? spr.topY : -20) - icon.height - 6 + bob);
        ctx.fillStyle = 'rgba(20,16,13,0.8)';
        ctx.fillRect(X - 1, Y - 1, icon.width + 2, icon.height + 5);
        ctx.drawImage(icon, X, Y);
        const total = BM.Upgrades.buildDays(b);
        ctx.fillStyle = '#5a5148';
        ctx.fillRect(X, Y + icon.height + 1, icon.width, 2);
        ctx.fillStyle = '#ffd23f';
        ctx.fillRect(X, Y + icon.height + 1, Math.max(1, Math.round((icon.width * (total - b.upg.days)) / total)), 2);
      }
    }

    /**
     * Ikoner över byggnader där något är på gång: en biljett när ett evenemang är bokat (med dagarna kvar som mätare)
     * och en kolv eller ett teleskop när ett forskningsprojekt pågår.
     */
    _drawActivityIcons(ctx, inView) {
      for (const b of this.world.buildings.values()) {
        if (b.upg || (!b.proj && !(b.ev && b.ev.phase === 'prep'))) continue;
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 40, 120, 40)) continue;
        let icon;
        let frac;
        if (b.proj) {
          const p = BM.Research.byId(b.proj.id);
          icon = this.sp.s[BM.BUILDINGS[b.type].research === 'obs' ? 'icon_telescope' : 'icon_flask'];
          frac = 1 - b.proj.left / p.days;
        } else {
          const E = BM.VENUE_EVENTS[b.ev.id];
          icon = this.sp.s.icon_ticket;
          frac = 1 - b.ev.days / E.prep;
        }
        if (!icon) continue;
        const spr = this.sp.buildingSprite(b);
        const c = this.tileCenter(b.x + b.w / 2, b.y + b.h / 2);
        const bob = this.reducedMotion ? 0 : Math.round(Math.sin(this.time * 3 + b.id) * 1.2);
        const X = Math.round(c[0] - icon.width / 2);
        const Y = Math.round(tt[1] + (spr ? spr.topY : -20) - icon.height - 6 + bob);
        ctx.fillStyle = 'rgba(20,16,13,0.8)';
        ctx.fillRect(X - 1, Y - 1, icon.width + 2, icon.height + 5);
        ctx.drawImage(icon, X, Y);
        ctx.fillStyle = '#5a5148';
        ctx.fillRect(X, Y + icon.height + 1, icon.width, 2);
        ctx.fillStyle = b.proj ? '#5bc04a' : '#ffd23f';
        ctx.fillRect(X, Y + icon.height + 1, Math.max(1, Math.round(icon.width * BM.clamp(frac, 0, 1))), 2);
      }
    }

    /** Ett evenemang pågår: fyrverkerier över byggnaden och publik som köar runt den. */
    _drawVenueFx(ctx, b, spr, tt) {
      if (this.menuMode) return;
      const t = this.reducedMotion ? 0 : this.time;
      const c = this.tileCenter(b.x + b.w / 2, b.y + b.h / 2);
      const top = tt[1] + (spr.topY || -30);
      const cols = ['#ff5d8f', '#ffd23f', '#3dc7ff', '#4be08a', '#c06bff', '#ffffff'];
      // Publik i kö längs framsidorna
      const crowd = Math.min(18, 6 + b.w * 3);
      for (let i = 0; i < crowd; i++) {
        const side = i % 2;
        const u = (BM.hash2(b.id, i, 51) + (this.reducedMotion ? 0 : t * 0.04 * (i % 3 === 0 ? 1 : 0))) % 1;
        const p = side ? this.tileCenter(b.x + b.w + 0.15, b.y + u * b.h) : this.tileCenter(b.x + u * b.w, b.y + b.h + 0.15);
        const X = Math.round(p[0]);
        const Y = Math.round(p[1]);
        ctx.fillStyle = '#f1c9a0';
        ctx.fillRect(X, Y - 3, 1, 1);
        ctx.fillStyle = cols[i % 5];
        ctx.fillRect(X, Y - 2, 1, 2);
      }
      // Fyrverkerier: tre smällar i otakt
      const n = this.reducedMotion ? 1 : 3;
      for (let k = 0; k < n; k++) {
        const ph = this.reducedMotion ? 0.5 : (t * 0.55 + k / 3 + BM.hash2(b.id, k, 3)) % 1;
        const cycle = Math.floor(t * 0.55 + k / 3 + BM.hash2(b.id, k, 3));
        const ox = (BM.hash2(b.id + cycle, k, 61) - 0.5) * b.w * 22;
        const oy = top - 14 - BM.hash2(cycle, b.id + k, 67) * 16;
        const col = cols[(cycle + k) % cols.length];
        if (ph < 0.25) {
          // Raketen stiger
          const y = top + (oy - top) * (ph / 0.25);
          ctx.fillStyle = '#fff4b0';
          ctx.fillRect(Math.round(c[0] + ox), Math.round(y), 1, 2);
          continue;
        }
        const q = (ph - 0.25) / 0.75;
        const r = 2 + q * 12;
        const a = ctx.globalAlpha;
        ctx.globalAlpha = a * (1 - q * q);
        ctx.fillStyle = col;
        for (let j = 0; j < 12; j++) {
          const ang = (j / 12) * Math.PI * 2;
          ctx.fillRect(Math.round(c[0] + ox + Math.cos(ang) * r), Math.round(oy + Math.sin(ang) * r * 0.8 + q * q * 4), 1, 1);
        }
        ctx.globalAlpha = a;
      }
    }

    _drawBuilding(ctx, b, ghost) {
      const spr = this.sp.buildingSprite(b);
      if (!spr) return;
      const tt = this.tileTop(b.x, b.y);
      const def = BM.BUILDINGS[b.type];
      // Årstidsvariant (höstgräs, kala buskar, snö på taken)
      let img = (this.bmode && spr.v && spr.v[this.bmode]) || spr.canvas;
      if (ghost) img = def.growable && b.level > 0 && b.constr === 0 && !b.watered ? spr.ghostRed || spr.ghost : spr.ghost;
      if (!img) return;
      this._blit(ctx, img, spr, tt, b.flip);
      if (!ghost && this.nightA) {
        const NF = BM.NightFx;
        const a = ctx.globalAlpha;
        ctx.globalAlpha = a * this.nightA;
        this._blit(ctx, NF.tinted(img, NF.NIGHT), spr, tt, b.flip);
        // Tända fönster. Mitt i natten har de flesta släckt, ett hus i taget.
        if (this.lampA > 0.01 && this._lightsOn(b)) {
          const lit = NF.lit(img);
          if (lit) {
            const L = this.lateA > BM.hash2(b.id, 7, 93) ? lit.late : lit.early;
            ctx.globalAlpha = a * this.lampA;
            if (b.flip) {
              ctx.save();
              ctx.translate(tt[0] + spr.ax, 0);
              ctx.scale(-1, 1);
              ctx.drawImage(L.canvas, L.ox, tt[1] - spr.ay + L.oy);
              ctx.restore();
            } else ctx.drawImage(L.canvas, tt[0] - spr.ax + L.ox, tt[1] - spr.ay + L.oy);
          }
        }
        ctx.globalAlpha = a;
      }
      if (!ghost && b.constr === 0 && (spr.pitch || spr.courts || spr.fx)) this._drawSportFx(ctx, b, spr);
      if (!ghost && b.constr === 0 && ((b.ev && b.ev.phase === 'live') || b.evGlow > 0)) this._drawVenueFx(ctx, b, spr, tt);
      if (!ghost && b.powered && spr.lights && spr.lights.length) this._drawLights(ctx, b, spr, tt);
      if (!ghost && b.type === 'wind' && b.constr === 0 && spr.rotor) {
        const speed = this.reducedMotion ? 1.5 : b.powered ? 9 : 3;
        const f = Math.floor(this.time * speed) % 8;
        ctx.drawImage(this.sp.rotor[f], tt[0] - spr.ax + spr.rotor[0] - 14, tt[1] - spr.ay + spr.rotor[1] - 14);
      }
      if (!ghost) {
        // Rita om träd/allé framför byggnaden så att djupordningen blir rätt
        const w = this.world;
        for (let j = 0; j <= b.h; j++) {
          const x = b.x + b.w;
          const y = b.y + j;
          if (w.inB(x, y)) this._drawFrontDecor(ctx, x, y);
        }
        for (let i = 0; i < b.w; i++) {
          const x = b.x + i;
          const y = b.y + b.h;
          if (w.inB(x, y)) this._drawFrontDecor(ctx, x, y);
        }
      }
    }

    _drawFrontDecor(ctx, x, y) {
      const w = this.world;
      const i = w.idx(x, y);
      if (w.bldg[i] >= 0) return;
      const r = w.road[i];
      if ((w.terrain[i] === T.FOREST && w.trees[i] && !r) || w.terrain[i] === T.MOUNTAIN || (r === C.ROAD.AVENUE && w.terrain[i] !== T.WATER)) this._drawDecor(ctx, x, y, 0, 0, true);
    }

    /**
     * Var stolparna står. Ändar, hörn och korsningar har alltid en stolpe. På raka sträckor fördelas stolparna jämnt
     * med högst POLE_SPAN rutor emellan, så att en ledning över tre rutor inte har någon stolpe i mitten.
     * 1 = fästpunkt (ände, hörn, korsning), 2 = stolpe på en rak sträcka. Räknas om när ledningarna ändras.
     */
    _poles() {
      if (this._poleMap) return this._poleMap;
      const w = this.world;
      const S = w.size;
      const pole = new Uint8Array(w.n);
      const line = (x, y) => w.hasLine(x, y);
      // Rak ruta: ledning på båda sidor längs axeln och ingen åt sidorna
      const straight = (x, y, alongX) =>
        line(x, y) && (alongX ? line(x - 1, y) && line(x + 1, y) && !line(x, y - 1) && !line(x, y + 1) : line(x, y - 1) && line(x, y + 1) && !line(x - 1, y) && !line(x + 1, y));
      for (let i = 0; i < w.n; i++) {
        if (!w.powerLine[i]) continue;
        const x = i % S;
        const y = (i / S) | 0;
        if (!straight(x, y, true) && !straight(x, y, false)) pole[i] = 1;
      }
      // Från varje fästpunkt: gå längs den raka sträckan till nästa fästpunkt och fördela stolparna jämnt
      for (let i = 0; i < w.n; i++) {
        if (pole[i] !== 1) continue;
        const x = i % S;
        const y = (i / S) | 0;
        for (const alongX of [true, false]) {
          const dx = alongX ? 1 : 0;
          const dy = alongX ? 0 : 1;
          let d = 1;
          while (straight(x + dx * d, y + dy * d, alongX)) d++;
          if (d < 2) continue;
          const segs = Math.ceil(d / POLE_SPAN);
          for (let k = 1; k < segs; k++) {
            const j = Math.round((k * d) / segs);
            pole[w.idx(x + dx * j, y + dy * j)] = 2;
          }
        }
      }
      this._poleMap = pole;
      return pole;
    }

    _drawPole(ctx, x, y, live) {
      const w = this.world;
      const s = this.sp;
      const poles = this._poles();
      const p = this.tileCenter(x + 0.18, y + 0.18);
      const armY = p[1] - s.POLE_ARM;
      const powerMode = this.mode === 'power';
      const isLive = w.lineLive[w.idx(x, y)];
      const base = powerMode ? (w.fault[w.idx(x, y)] ? 'rgba(255,70,70,0.95)' : isLive ? 'rgba(255,220,60,0.95)' : 'rgba(160,160,170,0.8)') : 'rgba(30,28,36,0.75)';
      // Ledning till nästa stolpe i riktningen (dx, dy). Längre spann hänger lite mer.
      const wire = (dx, dy) => {
        let k = 1;
        let fault = false;
        while (w.hasLine(x + dx * k, y + dy * k)) {
          const i = w.idx(x + dx * k, y + dy * k);
          if (w.fault[i]) fault = true;
          if (poles[i]) break;
          k++;
        }
        if (!w.hasLine(x + dx * k, y + dy * k)) return;
        const q = this.tileCenter(x + dx * k + 0.18, y + dy * k + 0.18);
        const qY = q[1] - s.POLE_ARM;
        const midX = (p[0] + q[0]) / 2;
        const midY = (armY + qY) / 2 + 2.5 * k;
        ctx.strokeStyle = powerMode && fault ? 'rgba(255,70,70,0.95)' : base;
        for (const off of [-4, 4]) {
          ctx.beginPath();
          ctx.moveTo(p[0] + off, armY);
          ctx.quadraticCurveTo(midX + off, midY, q[0] + off, qY);
          ctx.stroke();
        }
      };
      ctx.lineWidth = powerMode ? (isLive ? 1.4 : 0.9) : 0.6;
      wire(1, 0);
      wire(0, 1);
      wire(-1, 0);
      wire(0, -1);
      ctx.drawImage(this._n(s.s.pole), Math.round(p[0] - s.POLE_AX), Math.round(p[1] - s.POLE_AY));
      if (powerMode && isLive) {
        ctx.fillStyle = 'rgba(255,230,90,0.9)';
        ctx.fillRect(Math.round(p[0]) - 1, Math.round(armY) - 2, 3, 3);
      }
    }

    _drawParticles(ctx) {
      for (const p of this.particles) {
        if (p.life < 0) continue;
        const k = 1 - p.life / p.max;
        if (p.emoji) {
          // Grön färgstyrka avtar mot radiens kant
          const fadeIn = Math.min(1, p.life / 0.15);
          ctx.globalAlpha = Math.max(0, (0.35 + 0.65 * p.strength) * Math.min(1, k * 1.6) * fadeIn);
          const em = this.sp.s.emoji;
          const sc = p.strength > 0.66 ? 1.6 : p.strength > 0.33 ? 1.3 : 1;
          ctx.drawImage(em, Math.round(p.x - 4.5 * sc), Math.round(p.y - 4.5 * sc), Math.round(9 * sc), Math.round(9 * sc));
          ctx.globalAlpha = 1;
          continue;
        }
        const dim = 1 - this.nightA * 0.6;
        ctx.fillStyle = 'rgba(' + Math.round(p.rgb[0] * dim) + ',' + Math.round(p.rgb[1] * dim) + ',' + Math.round(p.rgb[2] * dim) + ',' + (p.a * k).toFixed(3) + ')';
        const sz = Math.max(1, Math.round(p.size));
        ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
      }
    }

    _drawStatusIcons(ctx, inView) {
      if (this.menuMode) return;
      const blink = this.reducedMotion || Math.floor(this.time * 2.2) % 2 === 0;
      if (!blink && this.mode !== 'power') return;
      const s = this.sp;
      for (const b of this.world.buildings.values()) {
        if (b.constr > 0) continue;
        const def = BM.BUILDINGS[b.type];
        const needs = (def.growable && b.level > 0) || def.needsPower || (!def.growable && def.powerUse > 0);
        if (!needs || b.powered) continue;
        if (this.focusService && BM.serviceFocusKey(b.type) !== this.focusService) continue;
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 40, 80, 40)) continue;
        const spr = s.buildingSprite(b);
        const c = this.tileCenter(b.x + b.w / 2, b.y + b.h / 2);
        const yTop = tt[1] + (spr ? spr.topY : -20) - 14;
        ctx.drawImage(s.s.icon_nopower, Math.round(c[0] - 5), Math.round(yTop));
      }
    }

    /** Ligger det snö på marken, eller är det vinter? */
    _wintry() {
      return this.gstate === 'winter' || this.gstate.indexOf('snow') === 0;
    }

    /** Befintliga vägar (och broar) färgas blå med en kant runt vägnätet. Bara när man bygger väg i snö. */
    _renderRoadHighlight(ctx, range, inView) {
      const w = this.world;
      const s = this.sp.s;
      const S = w.size;
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          if (!w.road[w.idx(x, y)]) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 20, 20, 20)) continue;
          ctx.drawImage(s.tint_road, tt[0] - 16, tt[1]);
        }
      ctx.lineWidth = Math.max(1, 1.6 / this.cam.zoom);
      ctx.strokeStyle = this.highContrast ? '#00e5ff' : 'rgba(30,110,255,0.95)';
      ctx.beginPath();
      const off = (x, y) => x < 0 || y < 0 || x >= S || y >= S || !w.road[w.idx(x, y)];
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          if (!w.road[w.idx(x, y)]) continue;
          const a = this.tileTop(x, y);
          if (!inView(a[0], a[1], 20, 20, 20)) continue;
          const b = this.tileTop(x + 1, y);
          const c = this.tileTop(x + 1, y + 1);
          const d = this.tileTop(x, y + 1);
          if (off(x, y - 1)) {
            ctx.moveTo(a[0], a[1]);
            ctx.lineTo(b[0], b[1]);
          }
          if (off(x + 1, y)) {
            ctx.moveTo(b[0], b[1]);
            ctx.lineTo(c[0], c[1]);
          }
          if (off(x, y + 1)) {
            ctx.moveTo(c[0], c[1]);
            ctx.lineTo(d[0], d[1]);
          }
          if (off(x - 1, y)) {
            ctx.moveTo(d[0], d[1]);
            ctx.lineTo(a[0], a[1]);
          }
        }
      ctx.stroke();
    }

    /** Rutor där en ny byggnad skulle få el, med en kant runt området. */
    _renderPowerCover(ctx, range, inView, alpha) {
      const w = this.world;
      const s = this.sp.s;
      const S = w.size;
      ctx.globalAlpha = alpha;
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          const v = w.powerCover[w.idx(x, y)];
          if (!v) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 20, 20, 20)) continue;
          ctx.drawImage(v === 1 ? s.tint_power : s.tint_powershort, tt[0] - 16, tt[1]);
        }
      ctx.globalAlpha = 1;
      // Kraftledningar som inte är anslutna till ett nät med el, eller har ett el-fel, markeras i rött
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          const k = w.idx(x, y);
          if (!w.powerLine[k] || (w.lineLive[k] && !w.fault[k])) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 20, 20, 20)) continue;
          ctx.drawImage(s.tint_red, tt[0] - 16, tt[1]);
        }
      // Kanten: där en täckt ruta gränsar till en otäckt
      ctx.lineWidth = Math.max(1, 1.5 / this.cam.zoom);
      ctx.strokeStyle = this.highContrast ? '#ffe600' : 'rgba(255,214,60,0.95)';
      ctx.beginPath();
      const edge = (x, y) => x < 0 || y < 0 || x >= S || y >= S || !w.powerCover[w.idx(x, y)];
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          if (!w.powerCover[w.idx(x, y)]) continue;
          const a = this.tileTop(x, y);
          if (!inView(a[0], a[1], 20, 20, 20)) continue;
          const b = this.tileTop(x + 1, y);
          const c = this.tileTop(x + 1, y + 1);
          const d = this.tileTop(x, y + 1);
          if (edge(x, y - 1)) {
            ctx.moveTo(a[0], a[1]);
            ctx.lineTo(b[0], b[1]);
          }
          if (edge(x + 1, y)) {
            ctx.moveTo(b[0], b[1]);
            ctx.lineTo(c[0], c[1]);
          }
          if (edge(x, y + 1)) {
            ctx.moveTo(c[0], c[1]);
            ctx.lineTo(d[0], d[1]);
          }
          if (edge(x - 1, y)) {
            ctx.moveTo(d[0], d[1]);
            ctx.lineTo(a[0], a[1]);
          }
        }
      ctx.stroke();
    }

    _renderPowerOverlay(ctx, range, inView) {
      ctx.fillStyle = 'rgba(10,12,30,0.5)';
      this._mapPolygon(ctx, 34);
      ctx.fill();
      this._renderPowerCover(ctx, range, inView, 1);
      const s = this.sp.s;
      for (const b of this.world.buildings.values()) {
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 120, 120, 120)) continue;
        const def = BM.BUILDINGS[b.type];
        const needs = (def.growable && b.level > 0) || def.needsPower || def.kind === 'power' || (!def.growable && def.powerUse > 0);
        let key = null;
        if (def.kind === 'power' && b.constr === 0) key = 'tint_yellow';
        else if (b.powered) key = 'tint_yellow';
        else if (needs && b.constr === 0) key = 'tint_red';
        if (!key) continue;
        for (let j = 0; j < b.h; j++)
          for (let i = 0; i < b.w; i++) {
            const t2 = this.tileTop(b.x + i, b.y + j);
            ctx.drawImage(s[key], t2[0] - 16, t2[1]);
          }
      }
    }

    /* ---------------- Underjordisk vy ---------------- */
    _renderUnderground(ctx, range, inView, o) {
      const w = this.world;
      const s = this.sp.s;
      ctx.fillStyle = 'rgba(6,18,42,0.84)';
      this._mapPolygon(ctx, 34);
      ctx.fill();
      this._drawGridLines(ctx, 'rgba(110,160,230,0.13)');
      this._drawSectors(ctx);
      // Täckning (rutor med vatten inom räckhåll)
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          const i = w.idx(x, y);
          if (!w.waterCover[i]) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 20, 20, 20)) continue;
          ctx.drawImage(s.tint_blue, tt[0] - 16, tt[1]);
        }
      this._drawPreviewTints(ctx);
      // Rör
      const t = this.reducedMotion ? 0.25 : this.time;
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          const i = w.idx(x, y);
          if (!w.pipe[i]) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 20, 20, 20)) continue;
          const m = this._pipeMask(x, y);
          const wet = w.pipeWet[i] ? 1 : 0;
          ctx.drawImage(s['pipe_' + wet + '_' + m], tt[0] - 18, tt[1] - 3);
          if (wet) this._drawFlow(ctx, x, y, m, t);
          if (w.leak[i]) {
            // Vattenläcka: pulserande röd ring runt röret
            const c = this.tileCenter(x + 0.5, y + 0.5);
            const pr = this.reducedMotion ? 1 : 0.6 + Math.sin(this.time * 6) * 0.4;
            ctx.strokeStyle = 'rgba(255,80,80,' + pr.toFixed(2) + ')';
            ctx.lineWidth = 1.5 / this.cam.zoom;
            ctx.beginPath();
            ctx.ellipse(c[0], c[1], 13, 6.5, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      // Förhandsvisning av rör som ska dras
      if (this.preview && this.preview.pipes) {
        ctx.globalAlpha = 0.7;
        for (const p of this.preview.tiles) {
          if (!p.ok) continue;
          const tt = this.tileTop(p.x, p.y);
          ctx.drawImage(s.pipe_0_0, tt[0] - 18, tt[1] - 3);
        }
        ctx.globalAlpha = 1;
      }
      // Byggnader som halvtransparenta silhuetter
      const list = this._collectObjects(range, inView, {});
      for (const it of list) {
        if (it.t !== 0) continue;
        const b = it.b;
        const def = BM.BUILDINGS[b.type];
        if (def.kind === 'water' && b.constr === 0) {
          const c = this.tileCenter(b.x + b.w / 2, b.y + b.h / 2);
          const active = this._sourceActive(b);
          const pulse = this.reducedMotion ? 1 : 0.75 + Math.sin(this.time * 3) * 0.25;
          const g = ctx.createRadialGradient(c[0], c[1], 1, c[0], c[1], 22);
          g.addColorStop(0, active ? 'rgba(90,200,255,' + 0.8 * pulse + ')' : 'rgba(255,90,90,0.6)');
          g.addColorStop(1, 'rgba(90,200,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(c[0], c[1], 22, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          this._drawBuilding(ctx, b, false);
        } else {
          this._drawBuilding(ctx, b, true);
        }
      }
      this._drawParticles(ctx);
      this._drawPreviewGhost(ctx);
      this._drawSelection(ctx);
    }

    _sourceActive(b) {
      const def = BM.BUILDINGS[b.type];
      if (def.needsPower && !b.powered) return false;
      return b._wn != null && b._wn >= 0;
    }

    _drawFlow(ctx, x, y, m, t) {
      const w = this.world;
      const d0 = w.pipeDist[w.idx(x, y)];
      const dirs = [
        [1, -1, 0],
        [2, 0, -1],
        [4, 1, 0],
        [8, 0, 1]
      ];
      ctx.fillStyle = 'rgba(220,250,255,0.95)';
      for (const [bit, dx, dy] of dirs) {
        if (!(m & bit)) continue;
        const nd = w.inB(x + dx, y + dy) ? w.pipeDist[w.idx(x + dx, y + dy)] : -1;
        const outward = nd > d0;
        for (const ph of [0, 0.5]) {
          let k = (t * 1.3 + ph + (d0 % 2) * 0.25) % 1;
          if (!outward) k = 1 - k;
          const fx = x + 0.5 + dx * 0.5 * k;
          const fy = y + 0.5 + dy * 0.5 * k;
          const c = this.tileCenter(fx, fy);
          ctx.fillRect(Math.round(c[0]) - 1, Math.round(c[1]) - 1, 2, 1);
        }
      }
    }

    /* ---------------- Kommunala fordon ---------------- */
    _drawVehicle(ctx, it) {
      const v = it.v;
      const set = this.sp.veh && this.sp.veh[v.kind];
      if (!set) return;
      const spr = set[v.dir];
      const c = this.tileCenter(it.fx, it.fy);
      const X = Math.round(c[0] - spr.cx);
      const Y = Math.round(c[1] - spr.cy);
      ctx.drawImage(this._n(spr.canvas), X, Y);
      if (this.lampA > 0.01) this._headlights(ctx, it.fx, it.fy, v.dir, 0.5, 'big');
      const L = spr.light;
      if (!L) return;
      // Blåljus vid utryckning, gult varningsljus för servicebilar och plogbilar
      const siren = L[2] === 'siren';
      if (siren && v.state === 'back') return;
      const ph = this.reducedMotion ? 0 : Math.floor(this.time * 7 + v.id) % 2;
      const col = siren ? (ph ? '#ff3b3b' : '#3a7bff') : ph ? '#ffb300' : '#ffe08a';
      ctx.fillStyle = col;
      ctx.fillRect(X + L[0] - 1, Y + L[1], 3, 1);
      ctx.globalAlpha = 0.35;
      ctx.fillRect(X + L[0] - 2, Y + L[1] - 1, 5, 3);
      ctx.globalAlpha = 1;
    }

    /* ---------------- Matchspel på arenorna ---------------- */
    _drawSportFx(ctx, b, spr) {
      // Djup snö stoppar spelet utomhus, men skridskobanan hålls skottad
      if ((this.snowStage >= 2 && spr.fx !== 'ice') || this.menuMode) return;
      const t = this.reducedMotion ? 0 : this.time;
      // Speglad byggnad: rutaxlarna x och y byter plats inom fotavtrycket
      const at = (fx, fy) => (b.flip ? this.tileCenter(b.x + fy, b.y + fx) : this.tileCenter(b.x + fx, b.y + fy));
      const dot = (fx, fy, col, z) => {
        const c = at(fx, fy);
        const X = Math.round(c[0]);
        const Y = Math.round(c[1] - (z || 0));
        ctx.fillStyle = '#f1c9a0';
        ctx.fillRect(X, Y - 3, 1, 1);
        ctx.fillStyle = col;
        ctx.fillRect(X, Y - 2, 1, 2);
        ctx.fillStyle = '#20232a';
        ctx.fillRect(X, Y, 1, 1);
      };
      if (spr.pitch) {
        // Fotbollsmatch: två lag jagar bollen över planen
        const P = spr.pitch;
        const bu = 0.5 + 0.34 * Math.sin(t * 0.45) + 0.08 * Math.sin(t * 1.7);
        const bv = 0.5 + 0.3 * Math.cos(t * 0.37 + 1) + 0.06 * Math.sin(t * 2.3);
        for (let i = 0; i < 12; i++) {
          const team = i % 2;
          const home = [(i % 6) / 6 + 0.08, 0.2 + 0.6 * ((i * 37) % 11) / 10];
          const pull = 0.35 + 0.25 * Math.sin(t * 0.8 + i);
          let u = home[0] + (bu - home[0]) * pull + 0.03 * Math.sin(t * 2 + i * 1.3);
          let v = home[1] + (bv - home[1]) * pull + 0.03 * Math.cos(t * 1.7 + i);
          if (team) u = 1 - u + (bu - 0.5) * 0.6;
          u = BM.clamp(u, 0.04, 0.96);
          v = BM.clamp(v, 0.04, 0.96);
          dot(P.x0 + u * (P.x1 - P.x0), P.y0 + v * (P.y1 - P.y0), team ? '#e04436' : '#3c95e0');
        }
        const c = at(P.x0 + bu * (P.x1 - P.x0), P.y0 + bv * (P.y1 - P.y0));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(c[0]), Math.round(c[1] - 1 - Math.abs(Math.sin(t * 3)) * 2), 1, 1);
      }
      if (spr.courts) {
        // Tennis: bollen studsar mellan spelarna
        spr.courts.forEach((cr, i) => {
          const [x0, y0, x1, y1] = cr;
          const ph = (t * 0.9 + i * 0.5) % 2;
          const k = ph < 1 ? ph : 2 - ph;
          const mx = (x0 + x1) / 2;
          dot(mx + 0.12 * Math.sin(t + i), y0 + 0.08, i ? '#ffffff' : '#ffd23f');
          dot(mx - 0.12 * Math.sin(t * 1.1 + i), y1 - 0.08, '#e04436');
          const c = at(mx + 0.15 * Math.sin(t * 2 + i), y0 + 0.08 + k * (y1 - y0 - 0.16));
          ctx.fillStyle = '#d8f040';
          ctx.fillRect(Math.round(c[0]), Math.round(c[1] - 2 - Math.sin(k * Math.PI) * 4), 1, 1);
        });
        if (spr.track) {
          // Löpare på friidrottsbanan
          const [x0, y0, x1, y1] = spr.track;
          for (let i = 0; i < 3; i++) {
            const a = t * (0.35 + i * 0.04) + i * 2.1;
            const u = 0.5 + 0.41 * Math.cos(a);
            const vv = 0.5 + 0.45 * Math.sin(a);
            dot(x0 + u * (x1 - x0), y0 + vv * (y1 - y0), ['#3c95e0', '#ffd23f', '#3aa860'][i]);
          }
        }
      }
      if (spr.fx) this._drawLeisureFx(ctx, b, spr, at, dot, t);
    }

    /** Liv på de nya fritidsbyggnaderna: lekande barn, skejtare, badgäster och konserter. */
    _drawLeisureFx(ctx, b, spr, at, dot, t) {
      const fs = this.fstate || 'summer';
      const cold = fs === 'winter' || fs === 'snow';
      const kidCols = ['#e04436', '#3c95e0', '#ffd23f', '#3aa860', '#ff7aa8'];
      if (spr.fx === 'play') {
        const [x0, y0, x1, y1] = spr.area;
        const n = cold ? 2 : 4;
        for (let i = 0; i < n; i++) {
          const a = t * (0.6 + i * 0.13) + i * 1.9;
          dot(x0 + 0.5 * (x1 - x0) + 0.3 * (x1 - x0) * Math.cos(a), y0 + 0.5 * (y1 - y0) + 0.3 * (y1 - y0) * Math.sin(a * 1.3), kidCols[i], Math.abs(Math.sin(t * 5 + i)) * 1.5);
        }
        // Barn som gungar
        if (!cold && spr.swings) {
          const [sx, sy] = spr.swings[0];
          const sw = Math.sin(t * 2.4);
          dot(sx + sw * 0.08, sy, '#c06bff', 3 + Math.abs(sw) * 2);
        }
      } else if (spr.fx === 'skate') {
        const [x0, y0, x1, y1] = spr.bowl;
        // Skejtare i skålen
        for (let i = 0; i < 2; i++) {
          const a = t * (1.4 + i * 0.3) + i * Math.PI;
          const r = 0.38;
          const u = 0.5 + r * Math.cos(a);
          const v = 0.5 + r * Math.sin(a);
          const lift = Math.max(0, Math.cos(a * 2)) * 3;
          dot(x0 + u * (x1 - x0), y0 + v * (y1 - y0), i ? '#ff8a3d' : '#20232a', lift);
        }
        // Skejtare som hoppar över funboxen
        const [bx0, by0, bx1, by1] = spr.box;
        const ph = (t * 0.45) % 2;
        const k = ph < 1 ? ph : 2 - ph;
        const jump = Math.sin(k * Math.PI) * 6;
        dot(bx0 - 0.15 + k * (bx1 - bx0 + 0.3), (by0 + by1) / 2, '#3c95e0', jump + 2.5);
      } else if (spr.fx === 'ice') {
        // Skridskoåkare: de flesta åker varv, några gör piruetter i mitten
        const [x0, y0, x1, y1] = spr.area;
        const mx = (x0 + x1) / 2;
        const my = (y0 + y1) / 2;
        const skaters = [];
        for (let i = 0; i < 7; i++) {
          const lane = 0.62 + (i % 3) * 0.17;
          const a = t * (0.55 + (i % 4) * 0.09) + i * 0.9;
          skaters.push([mx + (lane * (x1 - x0) * Math.cos(a)) / 2, my + (lane * (y1 - y0) * Math.sin(a)) / 2, kidCols[i % kidCols.length]]);
        }
        for (let i = 0; i < 2; i++) skaters.push([mx - 0.18 + i * 0.36 + 0.03 * Math.cos(t * 5 + i), my + 0.03 * Math.sin(t * 5 + i), i ? '#ffffff' : '#c06bff']);
        skaters.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
        for (const [sx, sy, col] of skaters) dot(sx, sy, col);
      } else if (spr.fx === 'beach') {
        if (fs !== 'summer' && fs !== 'spring') return;
        const [x0, y0, x1, y1] = spr.area;
        const n = fs === 'summer' ? 8 : 2;
        for (let i = 0; i < n; i++) {
          const hx = BM.hash2(b.id, i, 5);
          const hy = BM.hash2(i, b.id, 7);
          // Några solar, några promenerar längs stranden
          const walk = i % 3 === 0;
          const u = walk ? (hx + t * 0.05 * (i % 2 ? 1 : -1)) % 1 : hx;
          const uu = u < 0 ? u + 1 : u;
          dot(x0 + uu * (x1 - x0), y0 + hy * (y1 - y0), kidCols[i % kidCols.length], walk ? Math.abs(Math.sin(t * 6 + i)) : 0);
        }
      } else if (spr.fx === 'stage') {
        if (cold) return;
        // Artister på scenen
        const [sx0, sy0, sx1, sy1] = spr.stage;
        for (let i = 0; i < 3; i++) {
          const u = 0.25 + i * 0.25 + 0.05 * Math.sin(t * 1.3 + i * 2);
          dot(sx0 + u * (sx1 - sx0), (sy0 + sy1) / 2, ['#ffffff', '#ff5d8f', '#ffd23f'][i], 3 + Math.abs(Math.sin(t * 4 + i)) * 1.5);
        }
        // Publiken gungar i takt
        const [cx0, cy0, cx1, cy1] = spr.crowd;
        for (let i = 0; i < 22; i++) {
          const u = BM.hash2(i, b.id, 11);
          const v = BM.hash2(b.id, i, 13);
          dot(cx0 + u * (cx1 - cx0), cy0 + v * (cy1 - cy0), kidCols[i % kidCols.length], Math.max(0, Math.sin(t * 6 + i * 0.7)) * 1.5);
        }
        // Strålkastarna växlar färg
        if (!this.reducedMotion) {
          const [lx, ly, step, n] = spr.rig;
          const pal = ['#ff5d8f', '#ffd23f', '#3dc7ff', '#4be08a', '#c06bff'];
          for (let k = 0; k < n; k++) {
            const c = at(lx + k * step, ly);
            ctx.fillStyle = pal[(k + Math.floor(t * 3)) % pal.length];
            ctx.fillRect(Math.round(c[0]), Math.round(c[1] - 16), 1, 1);
            ctx.globalAlpha = 0.18;
            ctx.fillRect(Math.round(c[0]) - 1, Math.round(c[1] - 15), 3, 9);
            ctx.globalAlpha = 1;
          }
        }
      }
    }

    /* ---------------- Händelser: eld, larm och läckor ---------------- */
    _drawEventIcons(ctx, inView) {
      const evs = this.events;
      if (!evs || !evs.length || this.menuMode) return;
      const s = this.sp;
      const w = this.world;
      const bob = this.reducedMotion ? 0 : Math.round(Math.sin(this.time * 4) * 1.5);
      for (const ev of evs) {
        const tt = this.tileTop(ev.x, ev.y);
        if (!inView(tt[0], tt[1], 60, 90, 60)) continue;
        const b = ev.bid ? w.buildings.get(ev.bid) : ev.prod ? w.buildings.get(ev.prod) : null;
        const spr = b ? s.buildingSprite(b) : null;
        const c = b ? this.tileCenter(b.x + b.w / 2, b.y + b.h / 2) : this.tileCenter(ev.x + 0.5, ev.y + 0.5);
        const top = b ? tt[1] + (spr ? spr.topY : -16) : c[1] - 8;
        if (ev.type === 'fire' && b) {
          // Lågor över hela byggnaden
          const n = Math.max(1, b.w * b.h);
          for (let k = 0; k < Math.min(4, n); k++) {
            const fx = b.x + (k % b.w) + 0.5;
            const fy = b.y + Math.floor(k / b.w) % b.h + 0.5;
            const fc = this.tileCenter(fx, fy);
            const f = this.reducedMotion ? 0 : Math.floor(this.time * 9 + k * 1.7) % s.flames.length;
            const img = s.flames[f];
            // Lågorna slår upp ur taket
            const yy = Math.round(top - 5 + (k % 2) * 4);
            ctx.drawImage(img, Math.round(fc[0] - 6 + (k % 2 ? 3 : -2)), yy);
          }
          continue;
        }
        let icon = null;
        if (ev.type === 'crime') icon = s.s.icon_crime;
        else if (ev.type === 'medical') icon = s.s.icon_health;
        else if (ev.type === 'garbage') {
          icon = s.s.icon_trash;
          ctx.drawImage(s.s.trash, Math.round(c[0] + 2), Math.round(c[1] - 4));
        } else if (ev.type === 'leak') icon = s.s.icon_leak;
        else if (ev.type === 'powerfault') icon = s.s.icon_nopower;
        if (!icon) continue;
        const blink = this.reducedMotion || Math.floor(this.time * 2.5) % 2 === 0 || ev.type === 'garbage';
        if (!blink) continue;
        const X = Math.round(c[0] - icon.width / 2);
        const Y = Math.round(top - icon.height - 4 + bob);
        ctx.fillStyle = 'rgba(20,16,13,0.75)';
        ctx.fillRect(X - 1, Y - 1, icon.width + 2, icon.height + 2);
        ctx.drawImage(icon, X, Y);
      }
    }

    /* ---------------- Väder (skärmrymd) ---------------- */
    _drawWeather(ctx, dt) {
      const wx = this.weather;
      if (!wx || !this.showWeather) return;
      const W = this.canvas.width;
      const H = this.canvas.height;
      const dpr = this.dpr;
      const rm = this.reducedMotion;
      const target = BM.Weather.TYPES[wx.current] ? wx.current : 'klart';
      const ws = this._wx || (this._wx = { type: target, level: 1, tint: WX_TINT[target].slice(), flash: 0, nextFlash: 6, splash: [], gust: [], leaves: [], vig: {} });

      // Mjuk övergång: nederbörden tonar ut innan nästa vädertyp tonar in
      if (ws.type !== target) {
        if (rm || dt <= 0) {
          ws.type = target;
          ws.level = 1;
        } else {
          ws.level -= dt * 0.7;
          if (ws.level <= 0) {
            ws.type = target;
            ws.level = 0;
          }
        }
      } else if (ws.level < 1) ws.level = rm ? 1 : Math.min(1, ws.level + dt * 0.5);
      const tt = WX_TINT[target];
      for (let i = 0; i < 4; i++) ws.tint[i] += (tt[i] - ws.tint[i]) * (rm || dt <= 0 ? 1 : Math.min(1, dt * 0.8));

      const T = BM.Weather.TYPES[ws.type];
      const lv = ws.level;

      // Ljus och färgton över hela kartan
      if (ws.tint[3] > 0.004) {
        ctx.fillStyle = 'rgba(' + Math.round(ws.tint[0]) + ',' + Math.round(ws.tint[1]) + ',' + Math.round(ws.tint[2]) + ',' + ws.tint[3].toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      // Vinjett: frost i kanterna vid kyla och snö, mörka kanter i regn
      const vig = target === 'kallt' || target === 'snofall' ? 'frost' : T.precip === 'rain' ? 'rain' : null;
      if (vig) {
        ctx.globalAlpha = lv;
        ctx.drawImage(this._vignette(vig, W, H), 0, 0);
        ctx.globalAlpha = 1;
      }

      // Partiklar byggs om när vädertyp eller fönsterstorlek ändras
      const key = ws.type + '|' + W + 'x' + H + '|' + (rm ? 1 : 0);
      if (key !== this._wpKey) {
        this._wpKey = key;
        this.wp.length = 0;
        ws.splash.length = 0;
        ws.gust.length = 0;
        ws.leaves.length = 0;
        if (T.precip) {
          const snow = T.precip === 'snow';
          const n = Math.min(rm ? 110 : 900, Math.round(((W * H) / (snow ? 1500 : 2400)) * T.intensity * (rm ? 0.3 : 1)));
          for (let i = 0; i < n; i++) this.wp.push({ x: Math.random() * W, y: Math.random() * H, s: 0.6 + Math.random() * 0.8, ph: Math.random() * 6.28, z: Math.random() });
        }
      }
      const vis = Math.round(this.wp.length * lv);
      const move = dt > 0 && !rm;
      const wind = T.wind;

      if (T.precip === 'snow') this._drawSnow(ctx, dt, W, H, vis, wind, move);
      else if (T.precip === 'rain') this._drawRain(ctx, dt, W, H, vis, wind, move, T, ws, lv);

      // Vindbyar: streck som sveper över kartan, och löv under hösten
      if (!rm && wind >= 0.55) this._drawWind(ctx, dt, W, H, wind * lv, ws, move);

      // Åskblixt i sommarskurar (aldrig vid reducerad rörelse)
      if (!rm && ws.type === 'skurar' && lv > 0.8 && dt > 0) {
        ws.nextFlash -= dt;
        if (ws.nextFlash <= 0) {
          ws.flash = 0.35;
          ws.nextFlash = 7 + Math.random() * 12;
        }
      }
      if (ws.flash > 0) {
        const a = ws.flash > 0.25 ? 0.32 : ws.flash > 0.18 ? 0.05 : ws.flash > 0.1 ? 0.22 : ws.flash * 1.2;
        ctx.fillStyle = 'rgba(235,240,255,' + a.toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
        ws.flash -= dt;
      }
    }

    _drawSnow(ctx, dt, W, H, vis, wind, move) {
      const dpr = this.dpr;
      // Flingornas pixelstorlek följer kartans pixelkonst (2× vid normal zoom)
      const u = Math.max(1, Math.round(dpr * BM.clamp(this.cam.zoom, 1, 2)));
      for (let i = 0; i < vis; i++) {
        const p = this.wp[i];
        const layer = p.z > 0.7 ? 2 : p.z > 0.3 ? 1 : 0;
        if (move) {
          p.y += dt * (18 + 16 * p.s + layer * 14) * dpr;
          p.x += dt * (Math.sin(this.time * 1.2 + p.ph) * (10 + layer * 6) - wind * 30) * dpr;
          if (p.y > H) {
            p.y -= H + 6;
            p.x = Math.random() * W;
          }
          if (p.x < -4) p.x += W + 8;
          else if (p.x > W + 4) p.x -= W + 8;
        }
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        if (layer === 2) {
          // Stora flingor nära kameran: rund flinga med svag skugga för kontrast mot snötäckt mark
          ctx.fillStyle = 'rgba(70,90,120,0.35)';
          ctx.fillRect(x - u, y + u * 2, u * 4, u * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.97)';
          ctx.fillRect(x - u, y, u * 4, u * 2);
          ctx.fillRect(x, y - u, u * 2, u * 4);
        } else if (layer === 1) {
          ctx.fillStyle = 'rgba(70,90,120,0.3)';
          ctx.fillRect(x + u, y + u, u * 2, u * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.fillRect(x, y, u * 2, u * 2);
        } else {
          ctx.fillStyle = 'rgba(240,246,255,0.75)';
          ctx.fillRect(x, y, u, u);
        }
      }
    }

    _drawRain(ctx, dt, W, H, vis, wind, move, T, ws, lv) {
      const dpr = this.dpr;
      const vx = -(0.2 + wind * 0.55);
      // Två lager: tunna avlägsna droppar och tydligare nära droppar
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? 'rgba(190,212,245,0.85)' : 'rgba(140,165,205,0.5)';
        ctx.lineWidth = Math.max(1, Math.round((pass ? 1.6 : 1) * dpr));
        ctx.beginPath();
        for (let i = 0; i < vis; i++) {
          const p = this.wp[i];
          const near = p.z > 0.6;
          if (near !== !!pass) continue;
          if (move) {
            const sp = (near ? 760 : 480) + 220 * p.s;
            p.y += dt * sp * dpr;
            p.x += dt * vx * sp * dpr;
            if (p.y > H) {
              p.y -= H + 30;
              p.x = Math.random() * W;
            }
            if (p.x < 0) p.x += W;
          }
          const len = (near ? 14 : 7) * (0.8 + 0.4 * p.s) * dpr;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + vx * len, p.y + len);
        }
        ctx.stroke();
      }
      // Stänk på marken: små ringar som vidgas och försvinner
      if (move) {
        const rate = T.intensity * lv * (W * H) / (1600 * 900) * 160;
        ws.splashAcc = (ws.splashAcc || 0) + rate * dt;
        while (ws.splashAcc >= 1 && ws.splash.length < 260) {
          ws.splashAcc -= 1;
          ws.splash.push({ x: Math.random() * W, y: Math.random() * H, t: 0 });
        }
        ws.splashAcc = Math.min(ws.splashAcc, 4);
      }
      ctx.strokeStyle = 'rgba(205,225,255,0.7)';
      ctx.lineWidth = Math.max(1, Math.round(dpr));
      for (let i = ws.splash.length - 1; i >= 0; i--) {
        const s = ws.splash[i];
        if (move) s.t += dt;
        if (s.t > 0.28) {
          ws.splash.splice(i, 1);
          continue;
        }
        const k = s.t / 0.28;
        const rx = (2 + k * 5) * dpr;
        ctx.globalAlpha = 1 - k;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, rx, rx * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    _drawWind(ctx, dt, W, H, strength, ws, move) {
      const dpr = this.dpr;
      const autumn = this.fstate === 'autumn';
      if (move) {
        if (ws.gust.length < 12 * strength && Math.random() < dt * 5 * strength) {
          ws.gust.push({ x: W + 40 * dpr, y: Math.random() * H, len: (90 + Math.random() * 160) * dpr, sp: (500 + Math.random() * 300) * dpr, ph: Math.random() * 6.28, a: 0 });
        }
        if (autumn && ws.leaves.length < 40 * strength && Math.random() < dt * 9 * strength) {
          const cols = ['#d9822b', '#c5462c', '#e8b23a', '#9c5a2a'];
          ws.leaves.push({ x: W + 10 * dpr, y: Math.random() * H, vy: (Math.random() - 0.3) * 40 * dpr, sp: (180 + Math.random() * 160) * dpr, ph: Math.random() * 6.28, c: cols[Math.floor(Math.random() * cols.length)] });
        }
      }
      ctx.lineWidth = Math.max(1, Math.round(1.5 * dpr));
      for (let i = ws.gust.length - 1; i >= 0; i--) {
        const g = ws.gust[i];
        if (move) {
          g.x -= g.sp * dt;
          g.a = Math.min(1, g.a + dt * 3);
        }
        if (g.x + g.len < -20) {
          ws.gust.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * g.a).toFixed(3) + ')';
        ctx.beginPath();
        for (let k = 0; k <= 8; k++) {
          const x = g.x + (g.len * k) / 8;
          const y = g.y + Math.sin(g.ph + k * 0.7 + this.time * 3) * 4 * dpr;
          if (k) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      const u = Math.max(1, Math.round(1.5 * dpr));
      for (let i = ws.leaves.length - 1; i >= 0; i--) {
        const l = ws.leaves[i];
        if (move) {
          l.x -= l.sp * dt;
          l.y += (l.vy + Math.sin(this.time * 4 + l.ph) * 30 * dpr) * dt;
        }
        if (l.x < -10) {
          ws.leaves.splice(i, 1);
          continue;
        }
        const flip = Math.sin(this.time * 7 + l.ph) > 0;
        ctx.fillStyle = l.c;
        ctx.fillRect(Math.round(l.x), Math.round(l.y), flip ? u * 2 : u, flip ? u : u * 2);
      }
    }

    /** Förberäknad vinjett ('frost' eller 'rain') för aktuell canvasstorlek. */
    _vignette(kind, W, H) {
      const ws = this._wx;
      const k = kind + W + 'x' + H;
      if (ws.vig[k]) return ws.vig[k];
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      if (kind === 'frost') {
        grd.addColorStop(0, 'rgba(220,235,255,0)');
        grd.addColorStop(1, 'rgba(220,235,255,0.32)');
      } else {
        grd.addColorStop(0, 'rgba(10,18,32,0)');
        grd.addColorStop(1, 'rgba(10,18,32,0.38)');
      }
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);
      ws.vig = {};
      ws.vig[k] = c;
      return c;
    }

    /* ---------------- Emittrar (rök) ---------------- */
    _tickEmitters(dt, inView, o) {
      if (o.paused) return;
      this._emitTimer -= dt * (o.speed || 1);
      if (this._emitTimer > 0) return;
      this._emitTimer = this.reducedMotion ? 0.9 : 0.22;
      // Händelser: rök från bränder, vattensprut från läckor, gnistor vid el-fel
      if (this.events && !this.menuMode) {
        for (const ev of this.events) {
          const tt = this.tileTop(ev.x, ev.y);
          if (!inView(tt[0], tt[1], 60, 120, 60)) continue;
          const c = this.tileCenter(ev.x + 0.5, ev.y + 0.5);
          if (ev.type === 'leak') this._emit(c[0], c[1] - (this.mode === 'pipes' ? 2 : 1), 'spray');
          else if (this.mode === 'pipes') continue;
          else if (ev.type === 'fire') {
            const b = this.world.buildings.get(ev.bid);
            const spr = b && this.sp.buildingSprite(b);
            this._emit(c[0], tt[1] + (spr ? spr.topY : -16) - 2, 'firesmoke');
          } else if (ev.type === 'powerfault' && !this.reducedMotion) this._emit(c[0], c[1] - (ev.prod ? 14 : 22), 'spark');
        }
      }
      if (this.mode === 'pipes') return;
      for (const b of this.world.buildings.values()) {
        if (b.constr > 0 || b.upg) {
          if (!this.reducedMotion && Math.random() < 0.12) {
            const tt = this.tileTop(b.x, b.y);
            if (inView(tt[0], tt[1], 40, 40, 40)) this.spawnSparkle(b.x + Math.random() * b.w, b.y + Math.random() * b.h);
          }
          if (b.constr > 0) continue;
        }
        const spr = this.sp.buildingSprite(b);
        if (!spr || !spr.emit) continue;
        if (BM.BUILDINGS[b.type].growable && b.occ <= 0) continue;
        // Ruinen ryker bara den första tiden efter branden
        if (b.type === 'ruin' && b.age > 12) continue;
        if (b.type === 'coal' && !b.powered) continue;
        // Fontänen är avstängd under vintern och utan el
        if (b.type === 'park_l' && (this.bmode === 'winter' || this.bmode === 'snow' || !b.powered)) continue;
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 60, 120, 60)) continue;
        for (const e of spr.emit) this._emit(b.flip ? tt[0] + spr.ax - e[0] : tt[0] - spr.ax + e[0], tt[1] - spr.ay + e[1], e[2]);
      }
    }
  }

  MapRenderer.ZOOMS = ZOOMS;
  BM.MapRenderer = MapRenderer;
})();
