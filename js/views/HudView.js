/* Borgmästaren – spelets HUD: toppanel, byggmeny, notisflik, detaljpanel (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  BM.esc = esc;

  class HudView {
    constructor(sprites) {
      this.sp = sprites;
      this.root = $('hud');
      this.h = {};
      this._tickerTimer = null;
      this._toastTimer = null;
      this.activeCat = null;
      this.lastValues = {};
    }

    init(handlers) {
      this.h = handlers;
      // Ikoner
      $('btn-pause').innerHTML = BM.iconImg('pause');
      $('btn-notif').insertAdjacentHTML('afterbegin', BM.iconImg('bell'));
      $('btn-save').innerHTML = BM.iconImg('save');
      $('btn-export').innerHTML = BM.iconImg('export');
      $('btn-settings').innerHTML = BM.iconImg('gear');
      $('btn-exit').innerHTML = BM.iconImg('exit');
      $('toolbar-toggle').innerHTML = BM.iconImg('chevron_down');
      $('pipeview-icon').innerHTML = BM.iconImg('layers');
      $('powerview-icon').innerHTML = BM.iconImg('bolt');
      $('happy-icon').src = BM.iconURL('smile', 2);
      // Toppanelens höjd styr placeringen av paneler under den (radbryts på mobil)
      const tb = $('topbar');
      this._syncTopbar = () => {
        if (tb.offsetHeight) document.documentElement.style.setProperty('--tb', tb.offsetHeight + 'px');
      };
      if (window.ResizeObserver) new ResizeObserver(this._syncTopbar).observe(tb);
      window.addEventListener('resize', this._syncTopbar);
      const ht = BM.renderPixelTitle('BORGMÄSTAREN', { cell: 1, spacing: 1 });
      const hc = $('hud-title');
      hc.width = ht.width;
      hc.height = ht.height;
      hc.getContext('2d').drawImage(ht, 0, 0);

      $('btn-pause').addEventListener('click', () => this.h.onPause());
      document.querySelectorAll('.tbtn.speed').forEach((b) => b.addEventListener('click', () => this.h.onSpeed(+b.dataset.speed)));
      $('btn-notif').addEventListener('click', () => this.h.onNotif());
      $('notif-close').addEventListener('click', () => this.h.onNotif(false));
      $('btn-save').addEventListener('click', () => this.h.onSave());
      $('btn-export').addEventListener('click', () => this.h.onExport());
      $('btn-sound').addEventListener('click', () => this.h.onMute());
      $('btn-settings').addEventListener('click', () => this.h.onSettings());
      $('btn-exit').addEventListener('click', () => this.h.onExit());
      $('btn-pipeview').addEventListener('click', () => this.h.onPipeView());
      $('btn-powerview').addEventListener('click', () => this.h.onPowerView());
      $('stat-cash').addEventListener('click', () => this.h.onCash());
      $('notif-markread').addEventListener('click', () => this.h.onMarkRead());
      $('notif-clear').addEventListener('click', () => this.h.onClearRead());
      $('info-close').addEventListener('click', () => this.h.onInfoClose());
      $('toolbar-toggle').addEventListener('click', () => this.toggleToolbar());
      $('notif-list').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-nid]');
        if (btn) this.h.onNotifClick(+btn.dataset.nid);
      });
      $('info-body').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (btn && this.h.onInfoAction) this.h.onInfoAction(btn.dataset.action, btn.dataset.id);
      });
      // Piltangentnavigering i verktygsrader (roving)
      for (const id of ['categories', 'subtools']) {
        $(id).addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          const btns = Array.from($(id).querySelectorAll('button'));
          const i = btns.indexOf(document.activeElement);
          if (i < 0) return;
          e.preventDefault();
          e.stopPropagation();
          const n = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length];
          n.focus();
        });
      }
    }

    show() {
      this.root.hidden = false;
      requestAnimationFrame(() => this._syncTopbar && this._syncTopbar());
    }
    hide() {
      this.root.hidden = true;
      this.hideInfo();
      this.toggleNotifPanel(false);
      $('net-panel').hidden = true;
      this.hideCursorTip();
    }

    setCityName(name) {
      $('hud-city-name').textContent = 'Borgmästaren – ' + name;
    }

    /* ---------------- Toppanel ---------------- */
    update(sim) {
      const lv = this.lastValues;
      const cash = BM.formatMoney(sim.cash);
      if (lv.cash !== cash) {
        $('cash-val').textContent = cash;
        $('cash-val').classList.toggle('neg', sim.cash < 0);
        lv.cash = cash;
      }
      const pop = BM.formatNumber(sim.stats.population);
      if (lv.pop !== pop) {
        $('pop-val').textContent = pop;
        lv.pop = pop;
      }
      const happy = sim.stats.population > 0 ? Math.round(sim.stats.happiness) + '%' : '–';
      if (lv.happy !== happy) {
        const el = $('happy-val');
        el.textContent = happy;
        el.className = sim.stats.population > 0 ? (sim.stats.happiness >= 60 ? 'good' : sim.stats.happiness >= 40 ? 'mid' : 'bad') : '';
        lv.happy = happy;
      }
      const date = sim.dateLabel();
      if (lv.date !== date) {
        $('date-val').textContent = date;
        lv.date = date;
      }
      const unread = sim.notifications.unreadCount();
      if (lv.unread !== unread) {
        const badge = $('notif-badge');
        badge.hidden = unread === 0;
        badge.textContent = unread > 99 ? '99+' : String(unread);
        $('btn-notif').setAttribute('aria-label', 'Notiser (N), ' + unread + ' olästa');
        lv.unread = unread;
      }
    }

    setPaused(paused) {
      const b = $('btn-pause');
      b.innerHTML = BM.iconImg(paused ? 'play' : 'pause');
      b.setAttribute('aria-pressed', String(paused));
      b.setAttribute('aria-label', paused ? 'Starta (Mellanslag) – spelet är pausat' : 'Pausa (Mellanslag)');
      b.classList.toggle('active', paused);
      this.root.classList.toggle('is-paused', paused);
    }

    setSpeed(speed) {
      document.querySelectorAll('.tbtn.speed').forEach((b) => {
        const on = +b.dataset.speed === speed;
        b.setAttribute('aria-pressed', String(on));
        b.classList.toggle('active', on);
      });
    }

    setSoundState(muted) {
      const b = $('btn-sound');
      b.innerHTML = BM.iconImg(muted ? 'mute' : 'sound');
      b.setAttribute('aria-pressed', String(!muted));
      b.setAttribute('aria-label', muted ? 'Ljud av – slå på (M)' : 'Ljud på – slå av (M)');
    }

    setViewMode(mode) {
      $('btn-pipeview').setAttribute('aria-pressed', String(mode === 'pipes'));
      $('btn-pipeview').classList.toggle('active', mode === 'pipes');
      $('btn-powerview').setAttribute('aria-pressed', String(mode === 'power'));
      $('btn-powerview').classList.toggle('active', mode === 'power');
      document.body.classList.toggle('view-pipes', mode === 'pipes');
    }

    /* ---------------- Byggmeny ---------------- */
    toggleToolbar(force) {
      const body = $('toolbar-body');
      const open = force != null ? force : body.hidden;
      body.hidden = !open;
      const b = $('toolbar-toggle');
      b.setAttribute('aria-expanded', String(open));
      b.setAttribute('aria-label', open ? 'Fäll ihop byggmenyn' : 'Fäll ut byggmenyn');
      b.innerHTML = BM.iconImg(open ? 'chevron_down' : 'chevron_up');
    }

    _toolButton(toolId, active, sim) {
      const t = BM.TOOLS[toolId];
      const cost = BM.toolCost(toolId);
      let costTxt = '';
      if (toolId === 'buyland') costTxt = '';
      else if (t.infra) costTxt = cost + ' kr/ruta';
      else if (cost > 0) costTxt = BM.formatMoney(cost);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tool-btn' + (active ? ' active' : '') + (toolId === 'bulldozer' ? ' danger' : '');
      b.dataset.tool = toolId;
      b.setAttribute('aria-pressed', String(!!active));
      const shortcut = toolId === 'bulldozer' ? ' (X)' : toolId === 'pipe' ? '' : '';
      b.setAttribute('aria-label', t.label + (costTxt ? ', ' + costTxt.replace('kr/ruta', 'kronor per ruta') : '') + shortcut);
      b.innerHTML = '<img class="tool-img" src="' + this.sp.toolIcon(toolId) + '" alt="" aria-hidden="true"><span class="tool-label">' + esc(t.label) + '</span>' + (costTxt ? '<span class="tool-cost">' + esc(costTxt) + '</span>' : '');
      b.title = t.label + (costTxt ? ' – ' + costTxt : '');
      b.addEventListener('click', () => this.h.onTool(toolId));
      return b;
    }

    renderCategories(mode, activeTool, sim) {
      const cats = $('categories');
      cats.innerHTML = '';
      if (mode === 'pipes') {
        $('subtools').hidden = true;
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'tool-btn cat-btn';
        back.innerHTML = '<img class="tool-img" src="' + this.sp.toolIcon('cat_zones') + '" alt="" aria-hidden="true"><span class="tool-label">Ovan jord</span>';
        back.setAttribute('aria-label', 'Lämna underjordisk vy');
        back.addEventListener('click', () => this.h.onPipeView());
        cats.appendChild(back);
        for (const id of BM.UNDERGROUND_TOOLS) cats.appendChild(this._toolButton(id, id === activeTool, sim));
        return;
      }
      for (const cat of BM.CATEGORIES) {
        const b = document.createElement('button');
        b.type = 'button';
        const isActive = this.activeCat === cat.id || (cat.direct && activeTool === cat.tools[0]) || (!cat.direct && cat.tools.indexOf(activeTool) >= 0);
        b.className = 'tool-btn cat-btn cat-' + cat.id + (isActive ? ' active' : '');
        b.dataset.cat = cat.id;
        if (!cat.direct) {
          b.setAttribute('aria-expanded', String(this.activeCat === cat.id));
          b.setAttribute('aria-controls', 'subtools');
        } else b.setAttribute('aria-pressed', String(activeTool === cat.tools[0]));
        b.setAttribute('aria-label', cat.label + (cat.direct ? ' (X)' : ''));
        b.innerHTML = '<img class="tool-img" src="' + this.sp.toolIcon(cat.icon) + '" alt="" aria-hidden="true"><span class="tool-label">' + esc(cat.label) + '</span>';
        b.addEventListener('click', () => this.h.onCategory(cat.id));
        cats.appendChild(b);
      }
      this.renderSubtools(activeTool, sim);
    }

    renderSubtools(activeTool, sim) {
      const sub = $('subtools');
      const cat = BM.CATEGORIES.find((c) => c.id === this.activeCat);
      if (!cat || cat.direct) {
        sub.hidden = true;
        sub.innerHTML = '';
        return;
      }
      sub.hidden = false;
      sub.innerHTML = '';
      sub.setAttribute('aria-label', cat.label);
      for (const id of cat.tools) sub.appendChild(this._toolButton(id, id === activeTool, sim));
      if (cat.id === 'zones' && sim) {
        const d = sim.stats.demand;
        const bar = (lbl, v, cls) => {
          const pct = Math.round(Math.abs(v) * 100);
          return '<div class="rci-bar ' + cls + '" title="' + lbl + ': ' + (v >= 0 ? '+' : '−') + pct + ' %"><span class="rci-fill ' + (v >= 0 ? 'pos' : 'neg') + '" style="height:' + Math.max(4, pct / 2) + '%"></span><b>' + lbl[0] + '</b></div>';
        };
        const el = document.createElement('div');
        el.className = 'rci';
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', 'Efterfrågan: bostäder ' + Math.round(d.res * 100) + ' procent, butiker ' + Math.round(d.com * 100) + ' procent, industri ' + Math.round(d.ind * 100) + ' procent');
        el.innerHTML = bar('Bostäder', d.res, 'r') + bar('Handel', d.com, 'c') + bar('Industri', d.ind, 'i');
        sub.appendChild(el);
      }
    }

    setToolInfo(html) {
      $('tool-info').innerHTML = html;
    }

    /* ---------------- Notiser ---------------- */
    toggleNotifPanel(open) {
      const p = $('notif-panel');
      p.hidden = !open;
      $('btn-notif').setAttribute('aria-expanded', String(open));
    }
    get notifOpen() {
      return !$('notif-panel').hidden;
    }

    renderNotifications(log) {
      const ul = $('notif-list');
      ul.innerHTML = '';
      if (!log.items.length) {
        ul.innerHTML = '<li class="notif-empty">Inga notiser just nu.</li>';
        return;
      }
      for (const it of log.items) {
        const li = document.createElement('li');
        const located = it.x != null && it.y != null;
        const sev = (BM.NOTIF_TYPES[it.type] || BM.NOTIF_TYPES.info).severity;
        li.innerHTML =
          '<button type="button" class="notif-item sev-' + sev + (it.read ? '' : ' unread') + '" data-nid="' + it.id + '"' +
          ' aria-label="' + esc((it.read ? '' : 'Oläst. ') + it.date + ': ' + it.text + (located ? '. Visa på kartan.' : '')) + '">' +
          BM.iconImg(it.icon, 'n-icon') +
          '<span class="n-text"><span class="n-date">' + esc(it.date) + '</span>' + esc(it.text) + (located ? '<span class="n-loc">Visa på kartan ›</span>' : '') + '</span></button>';
        ul.appendChild(li);
      }
    }

    showTicker(text, icon) {
      const el = $('warning-ticker');
      el.innerHTML = BM.iconImg(icon || 'warn') + ' <span class="warn-word">Varning:</span> ' + esc(text);
      el.hidden = false;
      clearTimeout(this._tickerTimer);
      this._tickerTimer = setTimeout(() => {
        el.hidden = true;
      }, 7000);
    }

    /* ---------------- Detaljpanel ---------------- */
    showInfo(title, html) {
      $('info-title').textContent = title;
      $('info-body').innerHTML = html;
      const p = $('info-panel');
      const wasHidden = p.hidden;
      p.hidden = false;
      return wasHidden;
    }
    updateInfoBody(html) {
      const body = $('info-body');
      if (body.innerHTML !== html) {
        const active = document.activeElement && body.contains(document.activeElement) ? document.activeElement.dataset.action : null;
        body.innerHTML = html;
        if (active) {
          const el = body.querySelector('[data-action="' + active + '"]');
          if (el) el.focus();
        }
      }
    }
    hideInfo() {
      $('info-panel').hidden = true;
    }
    get infoOpen() {
      return !$('info-panel').hidden;
    }
    focusInfo() {
      $('info-close').focus();
    }

    showNet(title, html) {
      $('net-title').textContent = title;
      const body = $('net-body');
      if (body.innerHTML !== html) body.innerHTML = html;
      $('net-panel').hidden = false;
    }
    hideNet() {
      $('net-panel').hidden = true;
    }

    /* ---------------- Toast, skärmläsare, markörtips ---------------- */
    toast(text) {
      const el = $('toast');
      el.textContent = text;
      el.hidden = false;
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        el.hidden = true;
      }, 2600);
    }

    announce(text, assertive) {
      const el = $(assertive ? 'live-assertive' : 'live-polite');
      el.textContent = '';
      setTimeout(() => {
        el.textContent = text;
      }, 30);
    }

    showCursorTip(x, y, html, bad) {
      const el = $('cursor-tip');
      el.innerHTML = html;
      el.classList.toggle('bad', !!bad);
      el.hidden = false;
      const w = el.offsetWidth;
      const vw = window.innerWidth;
      el.style.left = Math.min(vw - w - 6, x + 18) + 'px';
      el.style.top = y + 18 + 'px';
    }
    hideCursorTip() {
      $('cursor-tip').hidden = true;
    }
  }

  /* ---------------- Byggnadsinformation ---------------- */
  BM.buildingInfoHTML = function (b, sim) {
    const def = BM.BUILDINGS[b.type];
    const yes = '<span class="ok">[JA]</span>';
    const no = '<span class="bad">[NEJ]</span>';
    const rows = [];
    const row = (k, v) => rows.push('<div class="irow"><span class="ik">' + k + '</span><span class="iv">' + v + '</span></div>');
    const bar = (v) => '<span class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(v) + '"><span style="width:' + Math.round(v) + '%" class="' + (v >= 60 ? 'good' : v >= 40 ? 'mid' : 'bad') + '"></span></span> ' + Math.round(v) + ' %';
    let title = def.name;
    if (def.growable) {
      const lv = def.levels[b.level];
      title = lv.name;
      row('Typ', esc(def.name) + (b.level > 0 ? ' – nivå ' + b.level + '/3' : ''));
      if (b.constr > 0) row('Status', '<span class="warn">Under uppbyggnad (' + b.constr + ' dagar kvar)</span>');
      if (b.level === 0) {
        row('Status', b.powered ? 'Väntar på efterfrågan' : '<span class="bad">Väntar på el</span>');
      } else {
        const cap = lv.cap;
        if (def.kind === 'res') row('Invånare', Math.round(b.occ) + '/' + cap);
        else row('Anställda', Math.round(b.occ) + '/' + cap);
      }
      row('El', b.powered ? yes : no);
      row('Vatten', b.watered ? yes : b.level === 0 ? '<span class="muted">behövs vid inflyttning</span>' : no);
      row('Trivsel', bar(b.happy));
      const pol = sim.world.pollution[sim.world.idx(b.x, b.y)] || 0;
      row('Luftkvalitet', pol < 0.15 ? '<span class="ok">Ren</span>' : pol < 0.45 ? '<span class="warn">Måttlig</span>' : '<span class="bad">Förorenad</span>');
      if (b.level > 0) {
        const t = sim.taxes.global;
        const inc = def.kind === 'res' ? b.occ * t.residential * 0.6 : def.kind === 'com' ? b.occ * t.commercial * 0.75 : b.occ * t.industry * 0.85;
        row('Skatteintäkt', '<span class="ok">+' + BM.formatMoney(inc) + '/mån</span>');
      }
      if (b.level > 0 && b.level < 3 && b.constr === 0) {
        const tips = [];
        if (!b.powered) tips.push('el');
        if (!b.watered) tips.push('vatten');
        if (b.happy < (b.level === 1 ? 55 : 68)) tips.push('högre trivsel');
        if (tips.length) row('För att växa', '<span class="muted">behövs ' + tips.join(', ') + '</span>');
      }
    } else if (def.kind === 'power') {
      const bonus = b.type === 'wind' ? BM.mapTypeById(sim.mapType).windBonus : 1;
      if (b.constr > 0) row('Status', '<span class="warn">Under uppbyggnad (' + b.constr + ' dagar kvar)</span>');
      row('Produktion', (def.produce * bonus).toFixed(1) + ' MW' + (bonus > 1 ? ' <span class="ok">(+' + Math.round((bonus - 1) * 100) + ' % blåst)</span>' : ''));
      const p = sim.stats.power;
      row('Elnätet', p.demand.toFixed(1) + ' / ' + p.supply.toFixed(1) + ' MW');
      if (def.pollution) row('Utsläpp', '<span class="bad">Höga</span>');
      row('Driftskostnad', '<span class="bad">' + BM.formatMoney(def.upkeep) + '/mån</span>');
    } else if (def.kind === 'water') {
      if (b.constr > 0) row('Status', '<span class="warn">Under uppbyggnad (' + b.constr + ' dagar kvar)</span>');
      row('Kapacitet', def.waterOut + ' m³/mån');
      if (def.needsPower) row('El', b.powered ? yes : no);
      if (def.needsShore) row('Vid vatten', sim.world.waterAdjacent(b.x, b.y, b.w, b.h) ? yes : no);
      row('Ansluten till rör', b._wn != null && b._wn >= 0 ? yes : no);
      const wt = sim.stats.water;
      row('Vattentryck', Math.round(wt.pressure * 100) + ' %');
      row('Driftskostnad', '<span class="bad">' + BM.formatMoney(def.upkeep) + '/mån</span>');
    }
    const refund = Math.round(def.cost * BM.REFUND);
    rows.push('<button type="button" class="btn btn-danger small info-demolish" data-action="demolish" data-id="' + b.id + '">Riv' + (refund > 0 ? ' (+' + BM.formatMoney(refund) + ')' : '') + '</button>');
    return { title: title, html: rows.join('') };
  };

  BM.HudView = HudView;
})();
