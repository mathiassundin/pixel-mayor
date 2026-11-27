/* Borgmästaren – isometrisk kartrenderare med chunk-cache och djupsortering (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const C = BM.C;
  const T = C.TERRAIN;

  const CH = 16; // rutor per chunk-sida
  const PADX = 10;
  const PADT = 40;
  const PADB = 6;
  const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5];

  class MapRenderer {
    constructor(canvas, sprites) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.sp = sprites;
      this.cam = { x: 0, y: 0, zoom: 2, tx: null, ty: null, tz: 2, anchor: null };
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
      this.resize();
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
      world.onChange((x, y, layer) => {
        if (layer === 'pipe' || layer === 'power' || layer === 'sector') return;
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
        if (ter === T.WATER) ctx.drawImage(s['water_' + this._shallow(x, y) + '_' + this._waterMask(x, y)], lx, ly);
        else if (ter === T.SAND) ctx.drawImage(s['sand_' + (hv % 3)], lx, ly);
        else if (ter === T.FOREST) ctx.drawImage(s['forestfloor_' + (hv % 2)], lx, ly);
        else ctx.drawImage(s['grass_' + this._grassTone(x, y) + '_' + hv], lx, ly);
        const r = w.road[i];
        if (r && ter !== T.WATER) ctx.drawImage(s['road_' + r + '_' + this._roadMask(x, y)], lx, ly);
      }
      // Pass 2: höga dekorationer (träd, allé, broar)
      for (let k = 0; k < order.length; k += 2) {
        const x = order[k];
        const y = order[k + 1];
        this._drawDecor(ctx, x, y, -c.left, -c.top);
      }
      c.dirty = false;
    }

    _drawDecor(ctx, x, y, offX, offY) {
      const w = this.world;
      const s = this.sp.s;
      const i = w.idx(x, y);
      const tt = this.tileTop(x, y);
      const ter = w.terrain[i];
      const r = w.road[i];
      if (r && ter === T.WATER) {
        ctx.drawImage(s['bridge_' + this._roadMask(x, y)], tt[0] + offX - 16, tt[1] + offY - this.sp.BRIDGE_TOP);
      } else if (r === C.ROAD.AVENUE) {
        ctx.drawImage(s['avenue_' + this._roadMask(x, y)], tt[0] + offX - 18, tt[1] + offY - this.sp.AVENUE_TOP);
      } else if (ter === T.FOREST && w.trees[i]) {
        ctx.drawImage(s['forest_' + ((w.trees[i] - 1) % 8)], tt[0] + offX - 18, tt[1] + offY - this.sp.FOREST_TOP);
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

      if (this.mode === 'pipes') {
        this._renderUnderground(ctx, range, inView, o);
      } else {
        if (this.mode === 'normal') this._drawWaterSparkles(ctx, range, inView);
        if (this.showGrid || this.highContrast) this._drawGridLines(ctx, 'rgba(255,255,255,0.16)');
        if (this.mode === 'power') this._renderPowerOverlay(ctx, range, inView);
        this._drawSectors(ctx);
        if (this.showDistricts) this._drawDistricts(ctx, range, inView);
        this._drawPreviewTints(ctx);
        this._drawSelection(ctx);
        this._drawCoverage(ctx);
        this._drawObjects(ctx, range, inView, o);
        this._drawParticles(ctx);
        this._drawStatusIcons(ctx, inView);
        this._drawPreviewGhost(ctx);
      }
      this._drawCursor(ctx);
      if (o.emit !== false) this._tickEmitters(dt, inView, o);

      // Skärmrymd: etiketter
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (this.buyMode) this._drawSectorLabels(ctx);
      if (this.showDistricts && this.mode !== 'pipes') this._drawDistrictLabels(ctx, range);
    }

    /* ---------------- Stadsdelar (zoner) ---------------- */
    _districtList() {
      return this.districtSource ? this.districtSource.districts : [];
    }

    _drawDistricts(ctx, r, inView) {
      const w = this.world;
      const list = this._districtList();
      if (!list.length) return;
      const tints = {};
      for (const d of list) tints[d.id] = this.sp.districtTint(d.color);
      for (let y = r.y0; y <= r.y1; y++)
        for (let x = r.x0; x <= r.x1; x++) {
          const z = w.zone[w.idx(x, y)];
          if (!z || !tints[z]) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 20, 20, 20)) continue;
          ctx.drawImage(tints[z], tt[0] - 16, tt[1]);
        }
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
        const txt = d.name + ' · ' + BM.profileById(d.profile).name;
        const wd = ctx.measureText(txt).width + 16 * this.dpr;
        ctx.fillStyle = 'rgba(20,16,13,0.85)';
        ctx.fillRect(X - wd / 2, Y - 12 * this.dpr, wd, 24 * this.dpr);
        ctx.fillStyle = d.color;
        ctx.fillRect(X - wd / 2, Y - 12 * this.dpr, 4 * this.dpr, 24 * this.dpr);
        ctx.fillStyle = '#fff3d0';
        ctx.fillText(txt, X + 2 * this.dpr, Y);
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
      if (this.selectedId != null) {
        const b = this.world.buildings.get(this.selectedId);
        const def = b && BM.BUILDINGS[b.type];
        if (def && def.service) this._circle(ctx, b.x + b.w / 2, b.y + b.h / 2, b.radiusEff || def.service.radius, false);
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
      ctx.fillStyle = 'rgba(235,248,255,0.85)';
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
      const SZ = C.SECTOR;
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
      const SZ = C.SECTOR;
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
      const spr = def.growable ? this.sp.b[b.type + '_1_0'] : this.sp.b[b.type + '_1_0'];
      if (!spr) return;
      const tt = this.tileTop(b.x, b.y);
      ctx.globalAlpha = b.ok ? 0.78 : 0.45;
      ctx.drawImage(spr.canvas, tt[0] - spr.ax, tt[1] - spr.ay);
      ctx.globalAlpha = 1;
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
      for (const b of w.buildings.values()) {
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 120, 140, 120)) continue;
        list.push({ k: b.x + b.w / 2 + b.y + b.h / 2, t: 0, b: b });
      }
      for (let y = range.y0; y <= range.y1; y++)
        for (let x = range.x0; x <= range.x1; x++) {
          if (!w.powerLine[w.idx(x, y)]) continue;
          const tt = this.tileTop(x, y);
          if (!inView(tt[0], tt[1], 40, 60, 40)) continue;
          list.push({ k: x + y + 0.3, t: 1, x: x, y: y });
        }
      if (o.traffic) {
        for (const car of o.traffic.cars) {
          const p = o.traffic.position(car);
          const c = this.tileCenter(p.fx, p.fy);
          if (!inView(c[0], c[1], 20, 20, 20)) continue;
          list.push({ k: p.fx + p.fy, t: 2, car: car, fx: p.fx, fy: p.fy });
        }
      }
      list.sort((a, b) => a.k - b.k);
      return list;
    }

    _drawObjects(ctx, range, inView, o) {
      const list = this._collectObjects(range, inView, o);
      const w = this.world;
      const s = this.sp;
      const powerMode = this.mode === 'power';
      for (const it of list) {
        if (it.t === 0) {
          // I el-vyn tonas byggnaderna ned så att gul/röd elmarkering syns igenom
          if (powerMode && BM.BUILDINGS[it.b.type].kind !== 'power') ctx.globalAlpha = 0.5;
          // Med stadsdelar synliga tonas byggnader i stadsdelar ned så att färgen syns
          else if (this.showDistricts && w.zone[w.idx(it.b.x, it.b.y)]) ctx.globalAlpha = 0.55;
          this._drawBuilding(ctx, it.b, false);
          ctx.globalAlpha = 1;
        } else if (it.t === 1) this._drawPole(ctx, it.x, it.y);
        else {
          const car = it.car;
          const spr = s.cars[car.dir][car.color];
          const c = this.tileCenter(it.fx, it.fy);
          const onBridge = w.isWater(car.x, car.y) || w.isWater(Math.floor(it.fx), Math.floor(it.fy));
          ctx.drawImage(spr.canvas, Math.round(c[0] - spr.cx), Math.round(c[1] - spr.cy - (onBridge ? 6 : 0)));
        }
      }
    }

    _drawBuilding(ctx, b, ghost) {
      const spr = this.sp.buildingSprite(b);
      if (!spr) return;
      const tt = this.tileTop(b.x, b.y);
      const def = BM.BUILDINGS[b.type];
      let img = spr.canvas;
      if (ghost) img = def.growable && b.level > 0 && b.constr === 0 && !b.watered ? spr.ghostRed : spr.ghost;
      ctx.drawImage(img, tt[0] - spr.ax, tt[1] - spr.ay);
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
      if ((w.terrain[i] === T.FOREST && w.trees[i] && !r) || (r === C.ROAD.AVENUE && w.terrain[i] !== T.WATER)) this._drawDecor(ctx, x, y, 0, 0);
    }

    _drawPole(ctx, x, y, live) {
      const w = this.world;
      const s = this.sp;
      const p = this.tileCenter(x + 0.18, y + 0.18);
      const armY = p[1] - s.POLE_ARM;
      const powerMode = this.mode === 'power';
      const isLive = w.lineLive[w.idx(x, y)];
      // Ledningar till grannar (+x, +y)
      const wire = (nx, ny) => {
        if (!w.hasLine(nx, ny)) return;
        const q = this.tileCenter(nx + 0.18, ny + 0.18);
        const qY = q[1] - s.POLE_ARM;
        const midX = (p[0] + q[0]) / 2;
        const midY = (armY + qY) / 2 + 2.5;
        for (const off of [-4, 4]) {
          ctx.beginPath();
          ctx.moveTo(p[0] + off, armY);
          ctx.quadraticCurveTo(midX + off, midY, q[0] + off, qY);
          ctx.stroke();
        }
      };
      if (powerMode) {
        ctx.strokeStyle = isLive ? 'rgba(255,220,60,0.95)' : 'rgba(160,160,170,0.8)';
        ctx.lineWidth = isLive ? 1.4 : 0.9;
      } else {
        ctx.strokeStyle = 'rgba(30,28,36,0.75)';
        ctx.lineWidth = 0.6;
      }
      wire(x + 1, y);
      wire(x, y + 1);
      wire(x - 1, y);
      wire(x, y - 1);
      ctx.drawImage(s.s.pole, Math.round(p[0] - s.POLE_AX), Math.round(p[1] - s.POLE_AY));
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
        ctx.fillStyle = 'rgba(' + p.rgb[0] + ',' + p.rgb[1] + ',' + p.rgb[2] + ',' + (p.a * k).toFixed(3) + ')';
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
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 40, 80, 40)) continue;
        const spr = s.buildingSprite(b);
        const c = this.tileCenter(b.x + b.w / 2, b.y + b.h / 2);
        const yTop = tt[1] + (spr ? spr.topY : -20) - 14;
        ctx.drawImage(s.s.icon_nopower, Math.round(c[0] - 5), Math.round(yTop));
      }
    }

    _renderPowerOverlay(ctx, range, inView) {
      ctx.fillStyle = 'rgba(10,12,30,0.5)';
      this._mapPolygon(ctx, 34);
      ctx.fill();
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
          const c = this.tileCenter(b.x + 0.5, b.y + 0.5);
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

    /* ---------------- Emittrar (rök) ---------------- */
    _tickEmitters(dt, inView, o) {
      if (o.paused || this.mode === 'pipes') return;
      this._emitTimer -= dt * (o.speed || 1);
      if (this._emitTimer > 0) return;
      this._emitTimer = this.reducedMotion ? 0.9 : 0.22;
      for (const b of this.world.buildings.values()) {
        if (b.constr > 0) {
          if (!this.reducedMotion && Math.random() < 0.12) {
            const tt = this.tileTop(b.x, b.y);
            if (inView(tt[0], tt[1], 40, 40, 40)) this.spawnSparkle(b.x + Math.random() * b.w, b.y + Math.random() * b.h);
          }
          continue;
        }
        const spr = this.sp.buildingSprite(b);
        if (!spr || !spr.emit) continue;
        if (BM.BUILDINGS[b.type].growable && b.occ <= 0) continue;
        if (b.type === 'coal' && !b.powered) continue;
        const tt = this.tileTop(b.x, b.y);
        if (!inView(tt[0], tt[1], 60, 120, 60)) continue;
        for (const e of spr.emit) this._emit(tt[0] - spr.ax + e[0], tt[1] - spr.ay + e[1], e[2]);
      }
    }
  }

  MapRenderer.ZOOMS = ZOOMS;
  BM.MapRenderer = MapRenderer;
})();
