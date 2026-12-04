/* Borgmästaren – inmatning: mus, touch (nyp-zoom), hjul och tangentbord (Controller) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const PAN_KEYS = {
    KeyW: [0, -1],
    ArrowUp: [0, -1],
    KeyS: [0, 1],
    ArrowDown: [0, 1],
    KeyA: [-1, 0],
    ArrowLeft: [-1, 0],
    KeyD: [1, 0],
    ArrowRight: [1, 0]
  };
  // Markörens rörelse följer rutnätets axlar (45° vridet)
  const CURSOR_KEYS = {
    KeyW: [0, -1],
    ArrowUp: [0, -1],
    KeyS: [0, 1],
    ArrowDown: [0, 1],
    KeyA: [-1, 0],
    ArrowLeft: [-1, 0],
    KeyD: [1, 0],
    ArrowRight: [1, 0]
  };

  class InputController {
    constructor(game, canvas) {
      this.g = game;
      this.canvas = canvas;
      this.pointers = new Map();
      this.mode = null;
      this.pinch = null;
      this.keys = new Set();
      this.wheelAcc = 0;
      this.enabled = false;
    }

    attach() {
      const c = this.canvas;
      c.addEventListener('pointerdown', (e) => this.onDown(e));
      c.addEventListener('pointermove', (e) => this.onMove(e));
      c.addEventListener('pointerup', (e) => this.onUp(e));
      c.addEventListener('pointercancel', (e) => this.onCancel(e));
      c.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse' && !this.pointers.size) {
          this.g.renderer.hover = null;
          this.g.renderer.pointerScreen = null;
          this.g.hud.hideCursorTip();
        }
      });
      c.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
      c.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('keydown', (e) => this.onKeyDown(e));
      window.addEventListener('keyup', (e) => this.keys.delete(e.code));
      window.addEventListener('blur', () => this.keys.clear());
    }

    _pos(e) {
      const r = this.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, cx: e.clientX, cy: e.clientY };
    }
    _tile(p) {
      return this.g.renderer.screenToTile(p.x, p.y);
    }

    /* ======================= Pekare ======================= */
    onDown(e) {
      if (!this.enabled) return;
      const p = this._pos(e);
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        /* ignorera */
      }
      if (document.activeElement !== this.canvas) this.canvas.focus({ preventScroll: true });
      this.g.renderer.showCursor = false;
      this.pointers.set(e.pointerId, { x: p.x, y: p.y, sx: p.x, sy: p.y, button: e.button, type: e.pointerType });
      const tools = this.g.tools;
      if (this.pointers.size === 2) {
        // Nyp-för-att-zooma
        tools.cancel();
        const [a, b] = Array.from(this.pointers.values());
        this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: this.g.renderer.cam.zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        this.mode = 'pinch';
        return;
      }
      if (this.pointers.size > 2) return;
      const tile = this._tile(p);
      this.moved = false;
      if (e.pointerType === 'mouse') {
        if (e.button === 0) {
          if (tools.tool) {
            this.mode = 'tool';
            tools.begin(tile);
          } else this.mode = 'pan-click';
        } else if (e.button === 2) this.mode = 'pan-deselect';
        else if (e.button === 1) {
          e.preventDefault();
          this.mode = 'pan';
        }
      } else {
        if (tools.tool) {
          this.mode = 'tool';
          tools.begin(tile);
        } else this.mode = 'pan-click';
      }
    }

    onMove(e) {
      if (!this.enabled) return;
      const p = this._pos(e);
      const r = this.g.renderer;
      const ptr = this.pointers.get(e.pointerId);
      const tile = this._tile(p);
      if (e.pointerType === 'mouse' || this.mode === 'tool') {
        if (!r.hover || r.hover.x !== tile.x || r.hover.y !== tile.y) r.hover = tile;
        // Pekarens exakta position, för genomsikten när vägar byggs
        r.pointerScreen = { x: p.x, y: p.y };
      }
      if (!ptr) {
        if (e.pointerType === 'mouse') this.g.tools.hover(tile, { x: p.cx, y: p.cy });
        return;
      }
      const dx = p.x - ptr.x;
      const dy = p.y - ptr.y;
      ptr.x = p.x;
      ptr.y = p.y;
      if (Math.hypot(p.x - ptr.sx, p.y - ptr.sy) > 5) this.moved = true;

      if (this.mode === 'pinch' && this.pointers.size >= 2) {
        const [a, b] = Array.from(this.pointers.values());
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        r.pan(mx - this.pinch.mx, my - this.pinch.my);
        r.setZoom(this.pinch.z0 * (d / this.pinch.d0), mx, my, false);
        this.pinch.mx = mx;
        this.pinch.my = my;
        return;
      }
      if (this.mode === 'pan' || ((this.mode === 'pan-click' || this.mode === 'pan-deselect') && this.moved)) {
        r.pan(dx, dy);
        this.g.hud.hideCursorTip();
        return;
      }
      if (this.mode === 'tool') this.g.tools.update(tile, { x: p.cx, y: p.cy });
    }

    onUp(e) {
      if (!this.enabled) return;
      const p = this._pos(e);
      const ptr = this.pointers.get(e.pointerId);
      this.pointers.delete(e.pointerId);
      if (!ptr) return;
      const tile = this._tile(p);
      if (this.mode === 'pinch') {
        if (this.pointers.size === 0) {
          this.mode = null;
          this.pinch = null;
        }
        return;
      }
      if (this.mode === 'tool') this.g.tools.end(tile);
      else if (this.mode === 'pan-click' && !this.moved) this.g.inspectAt(tile, p);
      else if (this.mode === 'pan-deselect' && !this.moved) this.g.deselect();
      this.mode = null;
      if (e.pointerType !== 'mouse') this.g.renderer.hover = null;
    }

    onCancel(e) {
      this.pointers.delete(e.pointerId);
      if (this.mode === 'tool') this.g.tools.cancel();
      if (!this.pointers.size) {
        this.mode = null;
        this.pinch = null;
      }
    }

    onWheel(e) {
      if (!this.enabled) return;
      e.preventDefault();
      const p = this._pos(e);
      this.wheelAcc += e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      if (Math.abs(this.wheelAcc) < 40) return;
      this.g.renderer.zoomStep(this.wheelAcc < 0 ? 1 : -1, p.x, p.y);
      this.wheelAcc = 0;
    }

    /* ======================= Tangentbord ======================= */
    onKeyDown(e) {
      const g = this.g;
      if (!this.enabled || g.dialog.isOpen) return;
      const t = e.target;
      const tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      const onMap = t === this.canvas || t === document.body || t === document.documentElement || !t;
      const code = e.code;

      if ((e.ctrlKey || e.metaKey) && code === 'KeyS') {
        e.preventDefault();
        g.save(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && code === 'KeyZ' && !e.shiftKey) {
        e.preventDefault();
        g.undo();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // WCAG 2.1.4: kortkommandon med en tangent kan begränsas till när kartan har fokus
      const single = /^Key[A-Z]$/.test(code) || /^Digit[0-9]$/.test(code) || code === 'Space' || e.key === '?';
      if (single && !onMap && g.settings.data.singleKeys === false) return;
      // Frågetecknet sitter på olika tangenter i olika tangentbordslayouter
      if (e.key === '?') {
        e.preventDefault();
        g.openGuide();
        return;
      }

      if (PAN_KEYS[code]) {
        // Piltangenter på knappar används för navigering i menyerna
        if (!onMap && code.indexOf('Arrow') === 0) return;
        e.preventDefault();
        if (e.shiftKey) this.moveCursor(CURSOR_KEYS[code]);
        else this.keys.add(code);
        return;
      }
      switch (code) {
        case 'Space':
          if (!onMap && tag === 'BUTTON') return;
          e.preventDefault();
          g.togglePause();
          break;
        case 'Digit1':
        case 'Numpad1':
          g.setSpeed(1);
          break;
        case 'Digit2':
        case 'Numpad2':
          g.setSpeed(2);
          break;
        case 'Digit3':
        case 'Numpad3':
          g.setSpeed(3);
          break;
        case 'KeyM':
          g.toggleMute();
          break;
        case 'KeyL':
          g.openBuyLand();
          break;
        case 'KeyN':
          g.toggleNotifications();
          break;
        case 'KeyV':
          g.toggleView('pipes');
          break;
        case 'KeyE':
          g.toggleView('power');
          break;
        case 'KeyB':
          g.budget.open();
          break;
        case 'KeyK':
          g.openMilestones();
          break;
        case 'KeyZ':
          g.toggleDistrictView();
          break;
        case 'KeyT':
          g.toggleView('happy');
          break;
        case 'KeyU':
          g.toggleView('pollution');
          break;
        case 'KeyR':
          g.toggleView('crime');
          break;
        case 'KeyF':
          g.openDecisions();
          break;
        case 'KeyP':
          g.openPaper();
          break;
        case 'KeyI':
          g.announceStatus();
          break;
        case 'KeyH':
          g.openGuide();
          break;
        case 'KeyX':
        case 'Delete':
          g.tools.tool === 'bulldozer' ? g.tools.select(null) : g.tools.select('bulldozer');
          break;
        case 'Escape':
          e.preventDefault();
          g.escape();
          break;
        case 'Enter':
        case 'NumpadEnter':
          if (!onMap) return;
          e.preventDefault();
          g.keyboardApply();
          break;
        case 'Equal':
        case 'NumpadAdd':
          g.renderer.zoomStep(1);
          break;
        case 'Minus':
        case 'NumpadSubtract':
          g.renderer.zoomStep(-1);
          break;
        default:
          break;
      }
    }

    moveCursor(d) {
      const g = this.g;
      const r = g.renderer;
      const w = g.sim.world;
      if (!g.cursor) {
        const c = r.screenToTile(r.canvas.clientWidth / 2, r.canvas.clientHeight / 2);
        g.cursor = { x: BM.clamp(c.x, 0, w.size - 1), y: BM.clamp(c.y, 0, w.size - 1) };
      } else {
        g.cursor = { x: BM.clamp(g.cursor.x + d[0], 0, w.size - 1), y: BM.clamp(g.cursor.y + d[1], 0, w.size - 1) };
      }
      r.cursor = g.cursor;
      r.showCursor = true;
      // Följ markören med kameran om den närmar sig kanten
      const c = r.tileCenter(g.cursor.x + 0.5, g.cursor.y + 0.5);
      const s = r.worldToScreen(c[0], c[1]);
      const mx = r.canvas.clientWidth * 0.18;
      const my = r.canvas.clientHeight * 0.2;
      if (s[0] < mx || s[0] > r.canvas.clientWidth - mx || s[1] < my || s[1] > r.canvas.clientHeight - my) r.centerOnTile(g.cursor.x, g.cursor.y, true);
      // Tangentbordsmarkören styr genomsikten i stället för muspekaren
      g.renderer.pointerScreen = null;
      g.tools.hover(g.cursor, null);
      g.announceTile(g.cursor);
    }

    /** Mjuk panorering med hållna tangenter. */
    update(dt) {
      if (!this.keys.size || !this.enabled) return;
      let x = 0;
      let y = 0;
      for (const k of this.keys) {
        const d = PAN_KEYS[k];
        if (d) {
          x += d[0];
          y += d[1];
        }
      }
      if (!x && !y) return;
      const len = Math.hypot(x, y);
      const speed = 620 * dt;
      this.g.renderer.pan((-x / len) * speed, (-y / len) * speed);
    }
  }

  BM.InputController = InputController;
})();
