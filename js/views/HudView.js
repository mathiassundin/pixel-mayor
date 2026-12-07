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
      $('btn-budget').innerHTML = BM.iconImg('chart');
      $('btn-milestones').insertAdjacentHTML('afterbegin', BM.iconImg('star'));
      $('districtview-icon').innerHTML = BM.iconImg('district');
      $('btn-paper').insertAdjacentHTML('afterbegin', BM.iconImg('paper'));
      $('btn-paper').addEventListener('click', () => this.h.onPaper());
      $('decprogress-icon').innerHTML = BM.iconImg('gavel');
      $('btn-decprogress').addEventListener('click', () => this.h.onDecisions());
      // Kartvyer: en liten meny med trivsel, utsläpp och brottslighet
      $('mapview-icon').innerHTML = BM.iconImg('chart');
      for (const el of document.querySelectorAll('#mapview-menu .vm-icon')) el.innerHTML = BM.iconImg(el.dataset.icon);
      $('btn-mapview').addEventListener('click', () => this.toggleMapMenu());
      $('mapview-menu').addEventListener('click', (e) => {
        const b = e.target.closest('[data-view]');
        if (!b) return;
        this.toggleMapMenu(false);
        this.h.onMapView(b.dataset.view);
      });
      $('mapview-menu').addEventListener('keydown', (e) => {
        const items = Array.from($('mapview-menu').querySelectorAll('button'));
        const i = items.indexOf(document.activeElement);
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.toggleMapMenu(false);
          $('btn-mapview').focus();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
        }
      });
      document.addEventListener('pointerdown', (e) => {
        if (!$('mapview-menu').hidden && !e.target.closest('.vmenu')) this.toggleMapMenu(false);
        if (!$('day-menu').hidden && !e.target.closest('#day-menu, #btn-daycycle')) this.toggleDayMenu(false);
      });
      // Dygnsrytm: en egen knapp i toppraden med en meny under
      const dayIcons = (this._dayIcons = { day: 'sun', auto: 'daynight', evening: 'moon' });
      $('day-menu').innerHTML =
        '<div class="dm-head" aria-hidden="true">Dygnsrytm</div>' +
        BM.DayCycle.MODES.map((m) => '<button type="button" role="menuitemradio" aria-checked="false" data-day="' + m.id + '"><span class="vm-icon">' + BM.iconImg(dayIcons[m.id]) + '</span><span class="dm-text"><span>' + m.name + '</span><span class="dm-desc">' + m.desc + '</span></span></button>').join('');
      $('btn-daycycle').addEventListener('click', () => this.toggleDayMenu());
      $('day-menu').addEventListener('click', (e) => {
        const b = e.target.closest('[data-day]');
        if (!b) return;
        this.h.onDayCycle(b.dataset.day);
        this.setDayCycle(b.dataset.day);
        this.toggleDayMenu(false);
        $('btn-daycycle').focus();
      });
      this.setDayCycle(this.h.dayCycle());
      $('day-menu').addEventListener('keydown', (e) => {
        const items = Array.from($('day-menu').querySelectorAll('button'));
        const i = items.indexOf(document.activeElement);
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.toggleDayMenu(false);
          $('btn-daycycle').focus();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
        } else if (e.key === 'Tab') this.toggleDayMenu(false);
      });
      window.addEventListener('resize', () => {
        if (!$('day-menu').hidden) this.toggleDayMenu(false);
      });
      $('btn-budget').addEventListener('click', () => this.h.onBudget());
      $('btn-milestones').addEventListener('click', () => this.h.onMilestones());
      $('btn-msprogress').addEventListener('click', () => this.h.onMilestones());
      $('msprogress-icon').innerHTML = BM.iconImg('star');
      $('btn-districtview').addEventListener('click', () => this.h.onDistrictView());
      // Stadsdelar: en lista med stadsdelarna, så att man snabbt kommer till deras regler
      $('btn-districtmenu').addEventListener('click', () => this.toggleDistrictMenu());
      $('district-menu').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        this.toggleDistrictMenu(false);
        if (b.dataset.district) this.h.onDistrictOpen(+b.dataset.district);
        else if (b.dataset.dact === 'new') this.h.onDistrictNew();
        else if (b.dataset.dact === 'manage') this.h.onDistrictManage();
      });
      $('district-menu').addEventListener('keydown', (e) => {
        const items = Array.from($('district-menu').querySelectorAll('button'));
        const i = items.indexOf(document.activeElement);
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.toggleDistrictMenu(false);
          $('btn-districtmenu').focus();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
        } else if (e.key === 'Tab') this.toggleDistrictMenu(false);
      });
      document.addEventListener('pointerdown', (e) => {
        if (!$('district-menu').hidden && !e.target.closest('#district-menu, #btn-districtmenu')) this.toggleDistrictMenu(false);
      });
      // Mellanstor notis (tidningen och nya ärenden)
      this._popQueue = [];
      this._pop = null;
      $('pc-go').addEventListener('click', () => {
        const p = this._pop;
        this._closePop();
        if (p && p.onGo) p.onGo();
      });
      $('pc-later').addEventListener('click', () => this._closePop(true));
      // Varningsremsan, pausskylten och notisen placeras om när fönstret ändrar storlek
      window.addEventListener('resize', () => this._placeStack());
      // Stäng av den här sortens notiser. De som väntar i kön tas också bort.
      $('pc-mute').addEventListener('click', () => {
        const p = this._pop;
        if (!p || !p.onMute) return;
        this._popQueue = this._popQueue.filter((q) => q.kind !== p.kind || q.mute !== p.mute);
        p.onMute();
        this._closePop(true);
      });
      $('pc-close').addEventListener('click', () => this._closePop(true));
      $('pop-card').addEventListener('pointerenter', () => (this._popHover = true));
      $('pop-card').addEventListener('pointerleave', () => (this._popHover = false));
      $('pop-card').addEventListener('focusin', () => (this._popHover = true));
      $('pop-card').addEventListener('focusout', (e) => {
        if (!$('pop-card').contains(e.relatedTarget)) this._popHover = false;
      });
      $('pop-card').addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        this._closePop(true);
      });
      $('btn-settings').innerHTML = BM.iconImg('gear');
      $('btn-exit').innerHTML = BM.iconImg('exit');
      $('btn-help').innerHTML = BM.iconImg('help');
      $('cash-icon').src = BM.iconURL('money', 2);
      $('pop-icon').src = BM.iconURL('people', 2);
      window.addEventListener('resize', () => this._placePointer());
      $('toolbar-toggle').innerHTML = BM.iconImg('chevron_down');
      $('btn-undo').innerHTML = BM.iconImg('undo');
      $('btn-undo').addEventListener('click', () => this.h.onUndo());
      $('pipeview-icon').innerHTML = BM.iconImg('layers');
      $('powerview-icon').innerHTML = BM.iconImg('bolt');
      $('happy-icon').src = BM.iconURL('smile', 2);
      $('edu-icon').src = BM.iconURL('school', 2);
      $('tourprogress-icon').innerHTML = BM.iconImg('cat_tourism');
      // Toppanelens höjd styr placeringen av paneler under den (radbryts på mobil)
      const tb = $('topbar');
      this._syncTopbar = () => {
        if (tb.offsetHeight) document.documentElement.style.setProperty('--tb', tb.offsetHeight + 'px');
      };
      // Vyknapparna kan radbrytas på smala skärmar: panelerna under dem flyttas ned lika mycket
      const vt = $('view-toggles');
      const syncToggles = () => {
        if (vt.offsetHeight) document.documentElement.style.setProperty('--vt', vt.offsetHeight + 'px');
      };
      if (window.ResizeObserver) {
        new ResizeObserver(this._syncTopbar).observe(tb);
        new ResizeObserver(syncToggles).observe(vt);
      }
      window.addEventListener('resize', syncToggles);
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
      $('btn-help').addEventListener('click', () => this.h.onHelp());
      $('btn-pipeview').addEventListener('click', () => this.h.onPipeView());
      $('btn-powerview').addEventListener('click', () => this.h.onPowerView());
      $('stat-cash').addEventListener('click', () => this.h.onCash());
      $('stat-pop').addEventListener('click', () => this.h.onCitizens());
      $('stat-tour').addEventListener('click', () => this.h.onTourism());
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
        // Ett tryck på raden (inte på knappen) förhandsvisar på skärmar utan muspekare
        const li = !btn && e.target.closest('[data-upg]');
        if (li) this.h.onUpgradeHover(li.dataset.upg);
      });
      // Utbyggnader förhandsvisas när muspekaren eller tangentbordsfokus ligger på dem
      const upgAt = (el) => {
        const li = el && el.closest ? el.closest('[data-upg]') : null;
        return li ? li.dataset.upg : null;
      };
      $('info-body').addEventListener('pointerover', (e) => {
        if (e.pointerType === 'mouse') this.h.onUpgradeHover(upgAt(e.target));
      });
      $('info-body').addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse') this.h.onUpgradeHover(null);
      });
      $('info-body').addEventListener('focusin', (e) => {
        if (e.target.matches('[data-action="upgrade"]:focus-visible')) this.h.onUpgradeHover(upgAt(e.target), true);
      });
      $('info-body').addEventListener('focusout', (e) => {
        if (e.target.matches('[data-action="upgrade"]') && e.relatedTarget && !upgAt(e.relatedTarget)) this.h.onUpgradeHover(null);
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
      this.clearPointer();
      $('net-panel').hidden = true;
      this.hideCursorTip();
      this.clearPops();
      this.toggleDistrictMenu(false);
    }

    setCityName(name) {
      $('hud-city-name').textContent = 'Borgmästaren – ' + name;
    }

    /* ---------------- Toppanel ---------------- */
    update(sim) {
      const lv = this.lastValues;
      this._placePointer();
      const cash = BM.formatMoney(sim.cash);
      // Månadens prognos: går staden plus eller minus?
      const fc = sim.stats.forecast;
      const net = fc ? Math.round(fc.net) : 0;
      const trend = fc ? (net >= 0 ? '▲ +' : '▼ ') + BM.formatMoney(net) + '/mån' : '';
      if (lv.cash !== cash || lv.trend !== trend) {
        $('cash-val').textContent = cash;
        $('cash-val').classList.toggle('neg', sim.cash < 0);
        const tEl = $('cash-trend');
        tEl.textContent = trend;
        tEl.className = 'cash-trend ' + (net >= 0 ? 'up' : 'down');
        $('stat-cash').setAttribute('aria-label', 'Kassa ' + cash + (fc ? ', prognos ' + (net >= 0 ? 'plus ' : 'minus ') + BM.formatMoney(Math.abs(net)) + ' per månad' : '') + ' – öppna ekonomiöversikt');
        $('stat-cash').title = fc ? 'Prognos denna månad: intäkter ' + BM.formatMoney(fc.income) + ', kostnader ' + BM.formatMoney(fc.expense) : '';
        lv.cash = cash;
        lv.trend = trend;
      }
      // Förlopp mot nästa milstolpe
      const next = BM.Milestones.next(sim);
      let msKey;
      if (!next) msKey = 'done';
      else {
        const prog = BM.Milestones.progress(sim, next);
        const frac = BM.Milestones.overall(sim, next);
        msKey = next.id + Math.round(frac * 100);
        if (lv.ms !== msKey) {
          const pct = Math.round(frac * 100);
          $('msp-name').textContent = 'Nästa: ' + next.name;
          $('msp-pct').textContent = pct + ' %';
          $('msp-fill').style.width = pct + '%';
          const req = prog.map((p) => p.label + (p.ok ? ' ✓' : ' (' + (p.key === 'pop' || p.key === 'edu' || p.key === 'happy' ? BM.formatNumber(p.have) + '/' + BM.formatNumber(p.need) : 'ej uppfyllt') + ')')).join(', ');
          const unl = BM.Milestones.unlockItems(next).map((it) => it.name).join(', ');
          $('btn-msprogress').title = next.name + ': ' + req + (unl ? '\nLåser upp: ' + unl : '') + '\nKlicka för alla milstolpar (K)';
          $('btn-msprogress').setAttribute('aria-label', 'Nästa milstolpe ' + next.name + ', ' + pct + ' procent klart. Krav: ' + req + '.' + (unl ? ' Låser upp ' + unl + '.' : '') + ' Öppna milstolpar.');
        }
      }
      if (msKey === 'done' && lv.ms !== 'done') {
        $('msp-name').textContent = 'Alla milstolpar klara';
        $('msp-pct').textContent = '100 %';
        $('msp-fill').style.width = '100%';
        $('btn-msprogress').setAttribute('aria-label', 'Alla milstolpar är uppnådda. Öppna milstolpar.');
      }
      lv.ms = msKey;
      this._placeStack();
      this._updateDecisions(sim);
      const paperKey = sim.paper.unread + '|' + sim.cityName;
      if (lv.paper !== paperKey) {
        this.setPaperBadge(sim.paper.unread, BM.Newspaper.title(sim));
        lv.paper = paperKey;
      }
      this.setDistrictsLocked(!BM.Milestones.featureUnlocked(sim, 'districts'));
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
      const edu = Math.round((sim.stats.education || 0) * 100) + '%';
      if (lv.edu !== edu || lv.pop2 !== pop) {
        $('edu-val').textContent = edu;
        $('stat-pop').setAttribute('aria-label', 'Invånare ' + pop + ', trivsel ' + (sim.stats.population > 0 ? happy.replace('%', ' procent') : 'okänd') + ', utbildningsnivå ' + edu.replace('%', ' procent') + ' – öppna invånaröversikt');
        $('stat-pop').title = 'Invånare, trivsel och utbildningsnivå – klicka för vad invånarna tycker och önskar';
        lv.edu = edu;
        lv.pop2 = pop;
      }
      // Turismen: stjärnor och besökare per månad, när turismen är upplåst
      const tour = sim.stats.tourism;
      const tourKey = tour && tour.on ? tour.stars + '|' + tour.visitors : 'off';
      if (lv.tour !== tourKey) {
        const el = $('stat-tour');
        el.hidden = tourKey === 'off';
        if (tour && tour.on) {
          // Fem stjärnor där de tomma är grå. Mätaren visar hur långt det är kvar till nästa stjärna.
          let st = '';
          for (let i = 0; i < 5; i++) st += '<span class="' + (i < tour.stars ? 'on' : 'off') + '">★</span>';
          $('tour-stars').innerHTML = st;
          $('tour-val').textContent = BM.formatNumber(tour.visitors);
          const S = BM.TOURISM.stars;
          const lo = tour.stars > 0 ? S[tour.stars - 1] : 0;
          const hi = S[tour.stars];
          $('tour-fill').style.width = (hi ? BM.clamp(((tour.visitors - lo) / (hi - lo)) * 100, 0, 100) : 100) + '%';
          el.setAttribute('aria-label', 'Turism: ' + tour.stars + ' av 5 stjärnor, ' + BM.formatNumber(tour.visitors) + ' besökare i månaden – öppna turismöversikt');
          el.title = BM.Tourism.STAR_NAMES[tour.stars] + ' – ' + BM.formatNumber(tour.visitors) + ' besökare i månaden, varav ' + BM.formatNumber(tour.guests) + ' sover över. Klicka för turismöversikten.';
        }
        lv.tour = tourKey;
      }
      const date = sim.dateLabel();
      const dateChanged = lv.date !== date;
      if (dateChanged) {
        $('date-val').textContent = date;
        lv.date = date;
      }
      // Väder: ikon, typ, temperatur och snödjup
      const wx = sim.weather;
      const wt = BM.Weather.type(wx);
      const tr = Math.round(wx.temp);
      const temp = (tr > 0 ? '+' : tr < 0 ? '−' : '') + Math.abs(tr) + ' °C';
      // Tid på dygnet när dygnsrytmen är påslagen: månen i stället för vädret på kvällen och natten
      const day = this.dayLight && this.dayLight.dark > 0.02 ? this.dayLight.label : '';
      const wtxt = wt.name + ' ' + temp + (wx.snowDepth > 0.5 ? ' · ' + Math.round(wx.snowDepth) + ' cm snö' : '');
      const wkey = wtxt + '|' + day;
      if (dateChanged || lv.weather !== wkey) $('stat-date').setAttribute('aria-label', 'Datum och väder: ' + sim.dateLong() + '. ' + (day ? day + '. ' : '') + BM.Weather.label(wx));
      if (lv.weather !== wkey) {
        $('weather-text').textContent = wtxt;
        const icon = day && this.dayLight.phase !== 'morning' ? 'moon' : wt.icon;
        if (lv.wicon !== icon) {
          $('weather-icon').src = BM.iconURL(icon, 2);
          lv.wicon = icon;
        }
        $('weather-val').title = (day ? day + ' – ' : '') + BM.Weather.label(wx);
        lv.weather = wkey;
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
      this._placeStack();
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

    setDistrictView(on) {
      const b = $('btn-districtview');
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('active', on);
    }

    /** Stadsdelsknappen visas som låst tills milstolpen Småstad. */
    setDistrictsLocked(locked) {
      const b = $('btn-districtview');
      if (this._dLocked === locked) return;
      this._dLocked = locked;
      b.classList.toggle('locked', locked);
      $('btn-districtmenu').classList.toggle('locked', locked);
      $('btn-districtmenu').setAttribute('aria-label', locked ? 'Lista med stadsdelar – låst' : 'Lista med stadsdelar');
      if (locked) {
        const t = BM.Milestones.featureLockText('districts');
        b.setAttribute('aria-disabled', 'true');
        b.setAttribute('aria-label', 'Stadsdelar – låst. ' + t);
        b.title = t;
      } else {
        b.removeAttribute('aria-disabled');
        b.setAttribute('aria-label', 'Visa stadsdelar (Z)');
        b.title = 'Visa stadsdelar (Z)';
      }
      const icon = $('districtview-icon');
      if (icon) icon.innerHTML = locked ? BM.iconImg('lock') : BM.iconImg('district');
    }

    /* ---------------- Pil som visar vägen i byggmenyn ---------------- */
    /** Fäller ut byggmenyn, öppnar rätt kategori och pekar ut en byggnad. Menyn måste ritas om efteråt. */
    pointAtTool(toolId) {
      const cat = BM.CATEGORIES.find((c) => c.tools.indexOf(toolId) >= 0);
      if (!cat) return;
      this.toggleToolbar(true);
      this.activeCat = cat.id;
      this.pointTool = toolId;
      clearTimeout(this._pointTimer);
      this._pointTimer = setTimeout(() => this.clearPointer(), 30000);
    }

    /** Flyttar fokus till den utpekade byggnaden och visar pilen. */
    focusPointer() {
      const el = this._pointTarget();
      if (!el) return;
      el.scrollIntoView({ block: 'nearest', inline: 'center' });
      el.focus({ preventScroll: true });
      this._placePointer();
    }

    _pointTarget() {
      return this.pointTool ? document.querySelector('#subtools [data-tool="' + this.pointTool + '"]') : null;
    }

    _placePointer() {
      const arrow = $('guide-arrow');
      const el = this._pointTarget();
      const r = el && el.getBoundingClientRect();
      arrow.hidden = !r || !r.width;
      if (arrow.hidden) return;
      arrow.style.left = Math.round(r.left + r.width / 2) + 'px';
      arrow.style.top = Math.round(r.top) + 'px';
    }

    clearPointer() {
      clearTimeout(this._pointTimer);
      const el = this._pointTarget();
      if (el) el.classList.remove('guide-target');
      $('guide-arrow').hidden = true;
      if (!this.pointTool) return;
      this.pointTool = null;
      this.h.onPointerCleared();
    }

    /** Ångra-knappen visar vad som ångras. entry = bygget på tur (se BM.UndoStack), eller null. */
    setUndo(entry) {
      const label = entry ? entry.label : null;
      if (this._undoLabel === label) return;
      this._undoLabel = label;
      const b = $('btn-undo');
      b.setAttribute('aria-disabled', String(!entry));
      b.classList.toggle('off', !entry);
      const text = entry ? 'Ångra ' + entry.label.toLowerCase() + (entry.spent ? ' och få tillbaka ' + BM.formatMoney(entry.spent) : '') + ' (Ctrl+Z)' : 'Inget bygge att ångra (Ctrl+Z)';
      b.title = text;
      b.setAttribute('aria-label', text);
    }

    /** Dygnsrytmens knapp visar det valda läget. */
    setDayCycle(mode) {
      const m = BM.DayCycle.MODES.find((x) => x.id === mode) || BM.DayCycle.MODES[0];
      const btn = $('btn-daycycle');
      $('daycycle-icon').src = BM.iconURL(this._dayIcons[m.id], 2);
      btn.title = 'Dygnsrytm: ' + m.name;
      btn.setAttribute('aria-label', 'Dygnsrytm: ' + m.name);
    }

    /** Öppnar eller stänger menyn för dygnsrytmen under dess knapp i toppraden. */
    toggleDayMenu(force) {
      const menu = $('day-menu');
      const btn = $('btn-daycycle');
      const open = force != null ? force : menu.hidden;
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (!open) return;
      const mode = this.h.dayCycle();
      for (const b of menu.querySelectorAll('[data-day]')) b.setAttribute('aria-checked', String(b.dataset.day === mode));
      const r = btn.getBoundingClientRect();
      const w = menu.offsetWidth;
      menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
      menu.style.top = Math.round(r.bottom + 4) + 'px';
      (menu.querySelector('[aria-checked="true"]') || menu.querySelector('button')).focus();
    }

    /** Öppnar eller stänger menyn med kartvyer. */
    toggleMapMenu(force) {
      const menu = $('mapview-menu');
      const open = force != null ? force : menu.hidden;
      menu.hidden = !open;
      $('btn-mapview').setAttribute('aria-expanded', String(open));
      if (open) {
        const sel = menu.querySelector('[aria-checked="true"]') || menu.querySelector('button');
        sel.focus();
      }
    }

    /**
     * Listan under knappen Stadsdelar. list = [{ id, name, color, profile, tiles, own }], locked = text om stadsdelarna är låsta.
     * Listan byggs när den öppnas, med stadsdelarna som finns just då.
     */
    toggleDistrictMenu(force) {
      const menu = $('district-menu');
      const open = force != null ? force : menu.hidden;
      if (open) {
        const info = this.h.districtList();
        if (info.locked) {
          this.h.onDistrictView();
          return;
        }
        let html = '<div class="dm-head" aria-hidden="true">Dina stadsdelar</div>';
        if (!info.list.length) html += '<p class="dm-empty">Inga stadsdelar ännu. Skapa en och måla ut den på kartan.</p>';
        html += info.list
          .map(
            (d) =>
              '<button type="button" role="menuitem" data-district="' + d.id + '" aria-label="' + esc(d.name + ', ' + d.profile + ', ' + d.tiles + ' rutor' + (d.own ? ', egna skattesatser' : '') + '. Visa på kartan och öppna reglerna') + '">' +
              '<span class="dm-sw" style="background:' + d.color + '"></span>' +
              '<span class="dm-text"><span>' + esc(d.name) + '</span><span class="dm-desc">' + esc(d.profile) + ' · ' + d.tiles + ' rutor' + (d.own ? ' · egna skatter' : '') + '</span></span>' +
              '<span class="dm-go" aria-hidden="true">Regler ›</span></button>'
          )
          .join('');
        html += '<hr aria-hidden="true">';
        if (info.canAdd) html += '<button type="button" role="menuitem" data-dact="new"><span class="dm-text"><span>+ Ny stadsdel</span><span class="dm-desc">Skapa och måla ut på kartan</span></span></button>';
        html += '<button type="button" role="menuitem" data-dact="manage"><span class="dm-text"><span>Alla regler och skatter</span><span class="dm-desc">Budget › Stadsdelar</span></span></button>';
        menu.innerHTML = html;
      }
      menu.hidden = !open;
      $('btn-districtmenu').setAttribute('aria-expanded', String(open));
      if (open) {
        const first = menu.querySelector('button');
        if (first) first.focus();
      }
    }

    /**
     * Mellanstor notis som glider in under toppraden och försvinner av sig själv. Pausar inte spelet.
     * p = { kind: 'paper'|'decision', icon, kicker, title, text, go, onGo, stamp, seconds, nudge: knappens id }.
     * Kommer flera samtidigt visas de efter varandra.
     */
    popCard(p) {
      this._popQueue.push(p);
      if (!this._pop) this._nextPop();
    }

    _nextPop() {
      const p = this._popQueue.shift();
      this._pop = p || null;
      const el = $('pop-card');
      clearInterval(this._popTimer);
      if (!p) {
        el.hidden = true;
        return;
      }
      el.className = 'pop-card ' + p.kind;
      el.querySelector('.pc-icon').innerHTML = BM.iconImg(p.icon, '', 4);
      $('pc-kicker').innerHTML = esc(p.kicker) + (p.stamp ? '<span class="pc-stamp">' + esc(p.stamp) + '</span>' : '');
      $('pc-title').textContent = p.title;
      $('pc-text').textContent = p.text || '';
      $('pc-text').hidden = !p.text;
      $('pc-go').textContent = p.go;
      // "Visa inte fler" finns bara på notiser som går att stänga av (tidningen och nya ärenden)
      $('pc-mute').hidden = !p.onMute;
      if (p.onMute) {
        $('pc-mute').textContent = p.muteLabel || 'Visa inte fler';
        $('pc-mute').setAttribute('aria-label', (p.muteLabel || 'Visa inte fler') + '. Går att slå på igen under Inställningar.');
      }
      el.hidden = false;
      // Starta animationen på nytt för varje notis
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
      this._popHover = false;
      if (p.nudge) this.nudge(p.nudge);
      this.announce(p.kicker + ': ' + p.title + '. ' + p.go + '.');
      // Tiden räknas bara medan notisen syns: inte när muspekaren eller fokus är på den, och inte bakom en dialog
      const total = (p.seconds || 12) * 1000;
      let left = total;
      const fill = $('pc-timer-fill');
      fill.style.width = '100%';
      this._placeStack();
      this._popTimer = setInterval(() => {
        this._placeStack();
        if (this._popHover || (this.h.dialogOpen && this.h.dialogOpen())) return;
        left -= 200;
        fill.style.width = Math.max(0, (left / total) * 100) + '%';
        if (left <= 0) this._closePop();
      }, 200);
    }

    /**
     * Överst i mitten staplas varningsremsan, pausskylten och notisen under varandra, så att de aldrig täcker varandra.
     * Utan varning och paus ligger de på sina vanliga platser under vyknapparna.
     */
    _placeStack() {
      const t = $('warning-ticker');
      // I smala fönster bryts vyknapparna på flera rader. Då läggs varningsremsan under dem i stället för ovanpå.
      t.style.top = '';
      if (!t.hidden) {
        const r0 = t.getBoundingClientRect();
        let bottom = 0;
        for (const el of $('view-toggles').children) {
          const r = el.getBoundingClientRect();
          if (!r.height) continue;
          if (r.right > r0.left && r.left < r0.right && r.bottom > r0.top && r.top < r0.bottom) bottom = Math.max(bottom, r.bottom);
        }
        if (bottom) t.style.top = Math.round(bottom + 6) + 'px';
      }
      const tr = !t.hidden && t.getBoundingClientRect();
      let below = tr && tr.height ? tr.bottom + 8 : 0;
      // Varje ruta flyttas bara nedåt från sin vanliga plats, och bara när något ovanför är i vägen
      const push = (el) => {
        el.style.top = '';
        const r = el.getBoundingClientRect();
        if (!r.height) return;
        const top = Math.max(r.top, below);
        if (top > r.top) el.style.top = Math.round(top) + 'px';
        below = top + r.height + 8;
      };
      push($('pause-banner'));
      push($('pop-card'));
    }

    /** Stänger notisen och visar nästa i kön. refocus: lämna tillbaka fokus till kartan om fokus låg i notisen. */
    _closePop(refocus) {
      const had = $('pop-card').contains(document.activeElement);
      this._pop = null;
      this._popHover = false;
      this._nextPop();
      if (had && refocus && this.h.onPopClosed) this.h.onPopClosed();
    }

    /** Tömmer kön med notiser (när staden byts). */
    clearPops() {
      this._popQueue = [];
      this._pop = null;
      clearInterval(this._popTimer);
      $('pop-card').hidden = true;
    }

    /** Låter en knapp gunga till några gånger, så att man ser var något nytt finns. */
    nudge(id) {
      const b = $(id);
      if (!b) return;
      b.classList.remove('nudge');
      void b.offsetWidth;
      b.classList.add('nudge');
      clearTimeout(this['_nudge_' + id]);
      this['_nudge_' + id] = setTimeout(() => b.classList.remove('nudge'), 3000);
    }

    /** Tidningens knapp visar när ett nytt nummer har kommit. */
    setPaperBadge(on, title) {
      $('paper-badge').hidden = !on;
      $('btn-paper').setAttribute('aria-label', 'Lokaltidningen ' + title + ' (P)' + (on ? ', nytt nummer' : ''));
      $('btn-paper').title = title + ' (P)';
    }

    /** Förtroende, nästa val och om ett ärende väntar på svar. */
    _updateDecisions(sim) {
      const D = BM.Decisions;
      const st = sim.mayor;
      const on = D.unlocked(sim);
      const pending = !!st.pending;
      const el = on ? D.nextElection(sim) : null;
      const key = on + '|' + Math.round(st.trust) + '|' + pending + '|' + (el ? el.months : '');
      if (this.lastValues.dec === key) return;
      this.lastValues.dec = key;
      const b = $('btn-decprogress');
      const pct = Math.round(st.trust);
      $('dec-pct').textContent = on ? pct + ' %' : '';
      $('dec-fill').style.width = (on ? pct : 0) + '%';
      $('dec-fill').className = on ? D.trustWord(st.trust).cls : '';
      $('dec-badge').hidden = !pending;
      b.classList.toggle('locked', !on);
      b.classList.toggle('pending', pending);
      if (!on) {
        $('dec-name').textContent = 'Beslut – låst';
        const t = 'Borgmästarens beslut låses upp vid milstolpen ' + BM.MILESTONES[0].name + '.';
        b.title = t + ' (F)';
        b.setAttribute('aria-label', t + ' Öppna beslut.');
        return;
      }
      const elText = el.months <= 0 ? 'val nu' : el.months < 12 ? 'val om ' + el.months + ' mån' : 'val om ' + Math.floor(el.months / 12) + ' år';
      $('dec-name').textContent = pending ? 'Nytt ärende!' : 'Förtroende · ' + elText;
      const word = D.trustWord(st.trust).word.toLowerCase();
      b.title = 'Förtroende ' + pct + ' % (' + word + '). Nästa val: september År ' + el.year + '.' + (pending ? '\nEtt ärende väntar på ditt svar.' : '') + '\nKlicka för beslut (F)';
      b.setAttribute('aria-label', 'Borgmästarens beslut. Förtroende ' + pct + ' procent, ' + word + '. Nästa val september år ' + el.year + '.' + (pending ? ' Ett ärende väntar på svar.' : '') + ' Öppna beslut.');
    }

    setMilestoneBadge(on) {
      $('ms-badge').hidden = !on;
      $('btn-milestones').setAttribute('aria-label', 'Milstolpar (K)' + (on ? ', ny milstolpe uppnådd' : ''));
    }

    setViewMode(mode) {
      const names = { happy: 'Trivsel', pollution: 'Utsläpp', crime: 'Brottslighet' };
      $('mapview-label').textContent = names[mode] || 'Kartvyer';
      $('btn-mapview').classList.toggle('active', !!names[mode]);
      for (const b of document.querySelectorAll('#mapview-menu [data-view]')) b.setAttribute('aria-checked', String(b.dataset.view === mode));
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
      const lock = this.h.lockReason ? this.h.lockReason(toolId) : null;
      const def = t.building ? BM.BUILDINGS[t.building] : null;
      if (toolId === 'buyland' || t.district) costTxt = '';
      else if (t.farm) costTxt = cost + ' kr/ruta';
      else if (t.infra) costTxt = cost + ' kr/ruta';
      else if (t.upgrade) costTxt = BM.roadUpgradeCost(BM.C.ROAD.GRAVEL) + '–' + BM.roadUpgradeCost(BM.C.ROAD.ASPHALT) + ' kr/ruta';
      else if (t.downgrade) costTxt = Math.round(BM.REFUND * 100) + ' % tillbaka';
      else if (def && def.unique && sim && sim.world.uniques[def.id]) costTxt = 'Byggt';
      else if (cost > 0 || (def && def.unique)) costTxt = BM.formatMoney(cost);
      const built = costTxt === 'Byggt';
      if (lock && !built) costTxt = 'Låst';
      // Driftskostnaden per månad syns direkt under priset
      const upkeep = def && !built ? BM.monthlyUpkeep(def.id, sim) : 0;
      const upTxt = upkeep > 0 ? BM.formatMoney(upkeep) + '/mån' : '';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tool-btn' + (active ? ' active' : '') + (toolId === 'bulldozer' ? ' danger' : '') + (t.gapAfter ? ' tool-gap-after' : '') + (built ? ' built' : lock ? ' locked' : '') + (toolId === this.pointTool ? ' guide-target' : '');
      b.dataset.tool = toolId;
      b.setAttribute('aria-pressed', String(!!active));
      if (lock) b.setAttribute('aria-disabled', 'true');
      const shortcut = toolId === 'bulldozer' ? ' (X)' : '';
      // Produktion/kapacitet visas redan innan byggnaden väljs (tooltip och skärmläsare)
      const facts = def ? BM.buildingFacts(t.building, sim) : [];
      b.setAttribute('aria-label', t.label + (costTxt ? ', ' + costTxt.replace('kr/ruta', 'kronor per ruta') : '') + (upTxt ? ', drift ' + BM.formatMoney(upkeep) + ' i månaden' : '') + shortcut + (lock ? '. ' + lock : '') + (facts.length ? '. ' + facts.slice(0, 2).join('. ') : ''));
      b.innerHTML =
        '<img class="tool-img" src="' + this.sp.toolIcon(toolId) + '" alt="" aria-hidden="true"><span class="tool-label">' + esc((def && def.menu) || t.label) + '</span>' +
        (costTxt ? '<span class="tool-cost">' + esc(costTxt) + '</span>' : '') +
        (upTxt ? '<span class="tool-upkeep">+' + esc(upTxt) + '</span>' : '') +
        (lock ? '<img class="lock-badge px-icon" src="' + BM.iconURL(built ? 'check' : 'lock', 2) + '" alt="" aria-hidden="true">' : '');
      b.title = t.label + (costTxt ? ' – ' + costTxt : '') + (upTxt ? '\nDriftskostnad ' + upTxt : '') + (facts.length ? '\n' + facts.join('\n') : '') + (lock ? '\n' + lock : '');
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
        const landLeft = cat.id === 'land' && sim ? BM.Milestones.landLeft(sim) : 0;
        b.setAttribute('aria-label', cat.label + (cat.direct ? ' (X)' : '') + (landLeft ? ', ' + landLeft + ' marksektor' + (landLeft > 1 ? 'er' : '') + ' kan köpas (L)' : ''));
        b.innerHTML = '<img class="tool-img" src="' + this.sp.toolIcon(cat.icon) + '" alt="" aria-hidden="true"><span class="tool-label">' + esc(cat.menu || cat.label) + '</span>' + (landLeft ? '<span class="cat-badge" aria-hidden="true">+' + landLeft + '</span>' : '');
        if (landLeft) b.title = landLeft + ' ny' + (landLeft > 1 ? 'a' : '') + ' marksektor' + (landLeft > 1 ? 'er' : '') + ' kan köpas (L)';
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
        // Kontor och hi-tech visas först när de är upplåsta
        const off = BM.Milestones.isUnlocked(sim, 'off');
        const tech = BM.Milestones.isUnlocked(sim, 'tech');
        const el = document.createElement('div');
        el.className = 'rci';
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', 'Efterfrågan: bostäder ' + Math.round(d.res * 100) + ' procent, butiker ' + Math.round(d.com * 100) + ' procent' + (off ? ', kontor ' + Math.round(d.off * 100) + ' procent' : '') + ', industri ' + Math.round(d.ind * 100) + ' procent' + (tech ? ', hi-tech ' + Math.round(d.tech * 100) + ' procent' : ''));
        el.innerHTML = bar('Bostäder', d.res, 'r') + bar('Handel', d.com, 'c') + (off ? bar('Kontor', d.off, 'o') : '') + bar('Industri', d.ind, 'i') + (tech ? bar('Teknik (hi-tech)', d.tech, 't') : '');
        sub.appendChild(el);
        sub.appendChild(this._districtPicker(sim));
      }
    }

    /** Väljare för vilken stadsdel som målas, samt genvägar till ny/hantera. */
    _districtPicker(sim) {
      const box = document.createElement('div');
      box.className = 'district-picker';
      if (!BM.Milestones.featureUnlocked(sim, 'districts')) {
        box.classList.add('locked');
        box.innerHTML = '<img class="dp-lock-img" src="' + this.sp.toolIcon('feature_districts') + '" alt="" aria-hidden="true"><div><strong>Stadsdelar</strong><span class="muted">' + esc(BM.Milestones.featureLockText('districts')) + '</span></div>';
        return box;
      }
      const id = 'district-select';
      let html = '<label for="' + id + '">Stadsdel att måla</label><div class="dp-row">';
      if (sim.districts.length) {
        html += '<select id="' + id + '">' + sim.districts.map((d) => '<option value="' + d.id + '"' + (d.id === sim.activeDistrict ? ' selected' : '') + '>' + esc(d.name) + ' – ' + esc(BM.districtPlan(d).name) + '</option>').join('') + '</select>';
        const cur = sim.districtById(sim.activeDistrict);
        if (cur) html += '<span class="dp-swatch" style="background:' + cur.color + '" aria-hidden="true"></span>';
      } else html += '<span class="muted">Inga stadsdelar ännu</span>';
      html += '</div><div class="dp-row"><button type="button" class="btn small" data-dp="new"' + (sim.districts.length >= BM.C.MAX_DISTRICTS ? ' disabled' : '') + '>+ Ny stadsdel</button><button type="button" class="btn small" data-dp="manage">Regler & skatter</button></div>';
      box.innerHTML = html;
      const sel = box.querySelector('select');
      if (sel) sel.addEventListener('change', () => this.h.onDistrictSelect(+sel.value));
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-dp]');
        if (!b) return;
        if (b.dataset.dp === 'new') this.h.onDistrictNew();
        else this.h.onDistrictManage();
      });
      return box;
    }

    setToolInfo(html) {
      $('tool-info').innerHTML = html;
    }

    /* ---------------- Notiser ---------------- */
    toggleNotifPanel(open) {
      const p = $('notif-panel');
      p.hidden = !open;
      if (open) $('warning-ticker').hidden = true;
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
      el.innerHTML = BM.iconImg(icon || 'warn') + ' <span class="warn-word">Varning:</span> ' + esc(text) + ' <button type="button" class="ticker-mute" aria-label="Visa inte varningar. Går att slå på igen under Inställningar.">Visa inte varningar</button>';
      el.querySelector('.ticker-mute').addEventListener('click', () => {
        clearTimeout(this._tickerTimer);
        el.hidden = true;
        this._placeStack();
        if (this.h.onMuteWarnings) this.h.onMuteWarnings();
      });
      el.hidden = false;
      this._placeStack();
      clearTimeout(this._tickerTimer);
      this._tickerTimer = setTimeout(() => {
        el.hidden = true;
        this._placeStack();
      }, 7000);
    }

    /* ---------------- Detaljpanel ---------------- */
    showInfo(title, html) {
      $('info-title').textContent = title;
      $('info-body').innerHTML = html;
      this._infoHtml = html;
      const p = $('info-panel');
      const wasHidden = p.hidden;
      p.hidden = false;
      this._fillUpgradePreview();
      return wasHidden;
    }

    /** Visar vad en utbyggnad skulle ge (se BM.Upgrades.preview), eller tömmer rutan med null. */
    setUpgradePreview(p) {
      this._upgPreview = p;
      this._fillUpgradePreview();
    }
    _fillUpgradePreview() {
      const box = document.getElementById('upg-preview');
      if (!box) return;
      const p = this._upgPreview;
      box.classList.toggle('on', !!p);
      box.innerHTML = p
        ? '<strong>' + esc(p.name) + '</strong>' + p.rows.map((r) => '<div class="irow"><span class="ik">' + esc(r.label) + '</span><span class="iv ' + (r.gain ? 'ok' : 'muted') + '">' + esc(r.text) + '</span></div>').join('')
        : '<span class="muted">Peka på en utbyggnad för att se effekten här och på kartan.</span>';
      for (const li of document.querySelectorAll('#info-body [data-upg]')) li.classList.toggle('shown', !!p && li.dataset.upg.split(':')[1] === p.id);
    }
    updateInfoBody(html) {
      // Jämför med den senast skrivna texten, så att knapparna inte byts ut mitt i ett klick
      if (this._infoHtml === html) return;
      const body = $('info-body');
      const act = document.activeElement && body.contains(document.activeElement) ? document.activeElement.dataset : null;
      const sel = act && act.action ? '[data-action="' + act.action + '"][data-id="' + act.id + '"]' : null;
      body.innerHTML = html;
      this._infoHtml = html;
      this._fillUpgradePreview();
      if (act) {
        const el = (sel && body.querySelector(sel)) || $('info-close');
        el.focus();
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
    /** Kort meddelande. action: { label, onClick } ger en knapp i meddelandet. */
    toast(text, action) {
      const el = $('toast');
      el.textContent = text;
      if (action) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn small toast-action';
        b.textContent = action.label;
        b.addEventListener('click', () => {
          el.hidden = true;
          action.onClick();
        });
        el.appendChild(b);
      }
      el.classList.toggle('has-action', !!action);
      el.hidden = false;
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        el.hidden = true;
      }, action ? 5000 : 2600);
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

  /* ---------------- Information om en bil ---------------- */
  BM.carInfo = function (car, traffic, sim) {
    const E = BM.ERRANDS[car.errand];
    const name = (ref) => {
      const b = traffic.place(sim.world, ref);
      const d = b && sim.districtAt(b.x, b.y);
      return b ? esc(BM.buildingName(b)) + (d ? ' <span class="muted">(' + esc(d.name) + ')</span>' : '') : '<span class="muted">Byggnaden är borta</span>';
    };
    const left = traffic.tilesLeft(car);
    const status = {
      out: 'Kör iväg',
      drive: 'Kör, ' + left + (left === 1 ? ' ruta' : ' rutor') + ' kvar',
      stop: '<span class="ok">Framme</span>',
      in: '<span class="ok">Framme</span>',
      inside: '<span class="ok">Parkerad vid målet</span>'
    };
    const row = (k, v) => '<div class="irow"><span class="ik">' + k + '</span><span class="iv">' + v + '</span></div>';
    // Hemmet visas bara när resan varken börjar eller slutar där, till exempel från jobbet till affären
    const atHome = [car.from, car.to].some((ref) => ref.x === car.home.x && ref.y === car.home.y);
    return {
      title: car.state === 'inside' ? 'Parkerad bil' : E.title,
      html:
        row('Ärende', BM.iconImg(E.icon) + ' ' + E.name) +
        row('Från', name(car.from)) +
        row('Till', name(car.to)) +
        (atHome ? '' : row('Hör hemma i', name(car.home))) +
        row('Läge', status[car.state])
    };
  };

  /* ---------------- Familjen i huset ---------------- */
  /**
   * En av familjerna i ett bostadshus: vilka de är, var de jobbar och går i skolan och vad de tycker.
   * opts.fam = vilken familj (index), opts.car = en bil från huset som är ute just nu.
   */
  BM.familyHTML = function (sim, b, opts) {
    const o = opts || {};
    const fam = BM.Families.get(sim, b, o.fam || 0);
    if (!fam) return '';
    const followed = BM.Families.isFollowed(sim, b, fam.index);
    const mood = fam.happy >= 70 ? 'trivs mycket bra' : fam.happy >= 55 ? 'trivs bra' : fam.happy >= 40 ? 'trivs okej' : 'vantrivs';
    const years = Math.floor(fam.years);
    let h = '<section class="family" aria-label="' + esc(fam.name) + '">';
    h += '<div class="fam-head"><h3>' + BM.iconImg('people') + ' ' + esc(fam.name) + (followed ? ' <span class="fam-tag">Följs</span>' : '') + '</h3>';
    if (fam.count > 1) h += '<div class="fam-nav"><button type="button" class="btn small" data-action="fam" data-id="-1" aria-label="Föregående hushåll i huset">‹</button><span>' + (fam.index + 1) + ' av ' + fam.count + '</span><button type="button" class="btn small" data-action="fam" data-id="1" aria-label="Nästa hushåll i huset">›</button></div>';
    h += '</div><p class="fam-sub">' + (years < 1 ? 'Flyttade in i år' : 'Har bott här i ' + years + ' år') + ' och ' + mood + '.</p><ul class="fam-list">';
    for (const p of fam.people) {
      const where = p.where ? ' <span class="muted">(' + esc(p.where) + (p.how ? ', ' + esc(p.how) : '') + ')</span>' : '';
      const show = p.place ? '<button type="button" class="btn small fam-goto" data-action="goto" data-id="' + p.place.x + ',' + p.place.y + '" aria-label="Visa var ' + esc(p.first) + ' ' + (p.kind === 'work' ? 'jobbar' : 'går') + ' på kartan">Visa</button>' : '';
      h += '<li class="' + (p.kind === 'moved' ? 'moved' : '') + '"><strong>' + esc(p.first) + ', ' + (p.age === 0 ? 'nyfödd' : p.age + ' år') + '</strong><span class="' + (p.bad ? 'bad' : '') + '">' + esc(p.text) + where + '</span>' + show + '</li>';
    }
    h += '</ul>';
    for (const q of fam.opinions) h += '<p class="fam-quote ' + (q.good ? 'good' : 'bad') + '">' + BM.iconImg(q.icon) + '<span>”' + esc(q.text) + '” <span class="muted">– ' + esc(q.who) + '</span></span></p>';
    if (o.car) {
      const E = BM.ERRANDS[o.car.errand];
      h += '<div class="irow"><span class="ik">' + BM.iconImg(E.icon) + ' Bil från huset</span><span class="iv">' + esc(E.name) + ' <button type="button" class="btn small" data-action="car" data-id="' + o.car.id + '">Följ bilen</button></span></div>';
    }
    h += '<button type="button" class="btn small fam-follow" data-action="' + (followed ? 'unfollow' : 'follow') + '" data-id="' + fam.index + '">' + (followed ? 'Sluta följa familjen' : 'Följ familjen') + '</button>';
    if (!followed) h += '<p class="muted small">Följer du familjen får du notiser om vad som händer i deras liv, och tidningen skriver om dem varje månad.</p>';
    return h + '</section>';
  };

  /* ---------------- Byggnadsinformation ---------------- */
  BM.buildingInfoHTML = function (b, sim, opts) {
    const def = BM.BUILDINGS[b.type];
    const yes = '<span class="ok">[JA]</span>';
    const no = '<span class="bad">[NEJ]</span>';
    const rows = [];
    const row = (k, v) => rows.push('<div class="irow"><span class="ik">' + k + '</span><span class="iv">' + v + '</span></div>');
    const bar = (v) => '<span class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(v) + '"><span style="width:' + Math.round(v) + '%" class="' + (v >= 60 ? 'good' : v >= 40 ? 'mid' : 'bad') + '"></span></span> ' + Math.round(v) + ' %';
    let title = def.name;
    const constr = () => {
      if (b.constr > 0) row('Status', '<span class="warn">Under uppbyggnad (' + b.constr + ' dagar kvar)</span>');
    };
    // Pågående händelse vid byggnaden
    const ev = sim.events.find((e) => e.bid === b.id || e.prod === b.id);
    if (ev) {
      const T = BM.EVENT_TYPES[ev.type];
      const v = sim.fleet.forEvent(ev.id);
      const st = ev.state === 'onsite' ? (v ? BM.VEHICLE_KINDS[v.kind].name + ' på plats' : 'åtgärdas') : v ? BM.VEHICLE_KINDS[v.kind].name + ' på väg' : 'ingen hjälp på väg';
      rows.push('<div class="irow event-row"><span class="ik">' + BM.iconImg(T.notif === 'power' ? 'bolt_warn' : BM.NOTIF_TYPES[T.notif].icon) + ' Händelse</span><span class="iv bad">' + esc(T.name) + ' – ' + esc(st) + '</span></div>');
    }
    const vehicleRows = () => {
      for (const v of BM.Upgrades.vehicles(b)) {
        const kind = BM.VEHICLE_LABELS[v.label];
        const out = kind ? sim.fleet.activeCount(b.id, kind) : 0;
        row(v.label, out ? '<span class="warn">' + out + ' av ' + v.count + ' ute på uppdrag</span>' : v.count + ' av ' + v.count + ' i garaget');
      }
    };
    const knowledge = () => {
      if (!def.eduReq) return;
      const eff = BM.Services.knowledgeEff(sim, def);
      row('Kunskapseffektivitet', '<span class="' + (eff >= 0.99 ? 'ok' : eff >= 0.6 ? 'warn' : 'bad') + '">' + Math.round(eff * 100) + ' %</span>');
      if (eff < 0.99) row('', '<span class="muted">Kräver utbildningsnivå ' + Math.round(def.eduReq * 100) + ' % (staden: ' + Math.round((sim.stats.education || 0) * 100) + ' %)</span>');
    };
    const pct = (v) => Math.round((v || 0) * 100) + ' %';
    const civicRows = () => {
      if (!def.civic) return;
      const eff = b.constr > 0 ? 1 : BM.Services.providerEff(sim, b);
      rows.push('<section class="civic-fx"><h3>' + (b.constr > 0 ? 'Effekt när byggnaden är klar' : 'Effekt i hela staden') + '</h3><ul>' + BM.Civic.effects(b.type, eff).map((t) => '<li class="ok">' + esc(t) + '</li>').join('') + '</ul></section>');
      if (eff < 0.99) row('Effektivitet', '<span class="warn">' + Math.round(eff * 100) + ' % (saknar ' + BM.listText([b.powered ? null : 'el', b.watered ? null : 'vatten'].filter(Boolean)) + ')</span>');
    };
    if (def.growable) {
      const lv = BM.levelStats(b);
      title = lv.name;
      const maxLv = sim.maxLevel(b);
      row('Typ', esc(def.name) + (b.level > 0 ? ' – nivå ' + b.level + '/' + maxLv : ''));
      const dist = sim.districtAt(b.x, b.y);
      if (BM.Milestones.featureUnlocked(sim, 'districts')) row('Stadsdel', dist ? '<span class="dp-swatch" style="background:' + dist.color + '"></span> ' + esc(dist.name) + ' <span class="muted">(' + esc(BM.districtPlan(dist).name) + ')</span>' : '<span class="muted">Ingen (fri utveckling)</span>');
      if (b.merged) {
        row('Sammanslagen', '<span class="ok">Två hus i ett – rymmer fler</span>');
        // +x och +y vetter mot betraktaren (nedåt på skärmen), -x och -y bort från den
        row('Huvudentré', ['mot vägen till höger på framsidan', 'mot vägen till vänster på framsidan', 'mot vägen till vänster på baksidan', 'mot vägen till höger på baksidan'][b.front] || 'saknar väg');
      }
      const depth = sim.world.roadDepth(b.x, b.y, b.w, b.h);
      const lim = sim.levelLimit(b);
      const roadName = lim.road ? BM.ROAD_INFO[lim.road].name : '';
      if (depth !== 1) row('Väg', depth ? roadName + ', i andra raden via rutan framför' : '<span class="bad">Ingen väg inom två rutor</span>');
      else row('Väg', roadName);
      // Vad som hindrar huset från att växa vidare
      if (b.level >= lim.max && lim.max < def.levels.length - 1) {
        const next = def.levels[lim.max + 1].name.toLowerCase();
        if (lim.by === 'road') row('Högsta nivå', '<span class="warn">Grusvägen räcker inte för ' + esc(next) + '. Uppgradera vägen till asfalt under Vägar.</span>');
        else if (lim.by === 'green') row('Högsta nivå', '<span class="muted">Miljöprofilen tillåter ingen tyngre industri</span>');
        else if (dist) row('Högsta nivå', '<span class="muted">' + esc(BM.districtPlan(dist).name) + ' tillåter inte ' + esc(next) + '</span>');
        else if (def.kind === 'res') row('Högsta nivå', '<span class="muted">Höghus kräver en stadsdel med tät stadsbebyggelse</span>');
      }
      if (b.level > 0 && sim.nearAvenue(b)) row('Trädallé intill', '<span class="ok">Byggs ut snabbare och lättare</span>');
      const near = def.kind === 'res' && b.level > 0 ? sim.ruinPenalty(b) : 0;
      if (near >= 1) row('Ruin i närheten', '<span class="bad">−' + Math.round(near) + ' trivsel</span>');
      constr();
      const techNeeds = def.kind === 'tech' && b.level < maxLv ? BM.HighTech.missing(sim, b.level + 1) : [];
      if (b.level === 0) {
        row('Status', techNeeds.length ? '<span class="warn">Kräver ' + esc(BM.listText(techNeeds)) + '</span>' : !b.powered ? '<span class="bad">Väntar på el</span>' : def.kind !== 'res' && sim.stats.population <= 0 ? '<span class="warn">Väntar på att de första invånarna flyttar in</span>' : sim.stats.demand[def.kind] <= 0 ? 'Väntar på efterfrågan' : def.kind === 'res' && BM.Growth.freeHomes(sim) >= BM.Growth.freeLimit(sim) ? 'Byggs när de färdiga husen börjar fyllas' : 'Byggs snart');
      } else {
        const cap = lv.cap;
        if (def.kind === 'res') row('Invånare', Math.round(b.occ) + '/' + cap);
        else row('Anställda', Math.round(b.occ) + '/' + cap);
      }
      row('El', b.powered ? yes : no);
      if (b.level === 0 && sim.world.hasLine(b.x, b.y)) row('Kraftledning', 'Ersätts när huset byggs. Elen går sedan via huset');
      row('Vatten', b.watered ? yes : b.level === 0 ? '<span class="muted">behövs vid inflyttning</span>' : no);
      row('Trivsel', bar(b.happy));
      const pol = sim.world.pollution[sim.world.idx(b.x, b.y)] || 0;
      row('Luftkvalitet', pol < 0.15 ? '<span class="ok">Ren</span>' : pol < 0.45 ? '<span class="warn">Måttlig</span>' : '<span class="bad">Förorenad</span>');
      const taxRate = sim.taxFor(b, BM.TAX_OF[def.kind]);
      if (def.kind === 'res' && b.level > 0) {
        const cov = b.cov || {};
        row('Utbildningsnivå', bar((b.edu || 0) * 100));
        row('Brand / Polis', pct(cov.fire) + ' / ' + pct(cov.police));
        row('Vård / Sophämtning', pct(cov.health) + ' / ' + pct(cov.garbage));
        row('Brottslighet', (b.crime || 0) < 0.05 ? '<span class="ok">Låg</span>' : (b.crime || 0) < 0.1 ? '<span class="warn">Måttlig</span>' : '<span class="bad">Hög</span>');
        if (cov.mayor) row('Borgmästarens hus', '<span class="ok">Trivselbonus</span>');
      }
      if (def.eduReq && b.level > 0) knowledge();
      if (def.kind === 'tech') {
        for (const key of ['upper', 'university']) {
          const have = BM.HighTech.school(sim, key);
          row(BM.BUILDINGS[key].name, have >= 1 ? '<span class="ok">Tillräckligt utbyggt</span>' : '<span class="' + (have > 0 ? 'warn' : 'bad') + '">' + (have > 0 ? pct((sim.stats.coverage || {})[key]) + ' av eleverna har plats (kräver ' + pct(BM.TECH.seats) + ')' : 'Saknas') + '</span>');
        }
      }
      if (b.level > 0) {
        row('Skatt ' + taxRate + ' %', '<span class="ok">+' + BM.formatMoney(BM.Civic.taxIncome(sim, b, taxRate)) + '/mån</span>');
      }
      if (b.level > 0 && b.level < maxLv && b.constr === 0) {
        const tips = [];
        if (!b.powered) tips.push('el');
        if (!b.watered) tips.push('vatten');
        if (b.happy < (b.level === 1 ? 55 : b.level === 2 ? 68 : 74)) tips.push('högre trivsel');
        if (def.kind === 'res' && b.level >= 2 && (b.edu || 0) < (b.level === 2 ? 0.15 : 0.35)) tips.push('skolor');
        tips.push(...techNeeds.map(esc));
        const wait = BM.GROWTH.levelAge[b.level] - b.levelAge;
        if (!tips.length && wait > 0) tips.push('tid, ca ' + wait + ' dagar till');
        if (!tips.length && def.kind === 'res' && BM.Growth.freeHomes(sim) >= BM.Growth.freeLimit(sim)) tips.push('färre lediga bostäder i staden');
        if (tips.length) row('För att växa', '<span class="muted">behövs ' + tips.join(', ') + '</span>');
      } else if (b.level >= maxLv && b.level > 0 && maxLv < def.levels.length - 1) {
        row('Höjdgräns', '<span class="muted">Stadsdelens regler tillåter max nivå ' + maxLv + '</span>');
      }
    } else if (def.kind === 'farm') {
      constr();
      const a = BM.Farming.areaAt(sim.world, b.x, b.y);
      const f = sim.stats.farm;
      const F = BM.FARM;
      if (a) {
        const count = {};
        let fields = 0;
        for (const k of a.tiles) {
          const crop = BM.Farming.cropAt(sim.world, k);
          if (!crop) continue;
          fields++;
          count[crop.name] = (count[crop.name] || 0) + 1;
        }
        const problem = BM.Farming.problem(sim.world, a);
        if (problem) row('Status', '<span class="bad">' + esc(problem) + '</span>');
        row('Åkrar i området', fields + ' av ' + a.tiles.length + ' rutor odlade');
        if (a.steads.length > 1) row('Gårdar i området', a.steads.length);
        if (fields) row('Grödor', Object.keys(count).map((n) => esc(n.toLowerCase()) + ' ' + count[n]).join(', '));
        const on = a.connected && a.steads.some((q) => q.constr === 0);
        const money = on ? fields * f.staff * F.income * F.season[sim.season.id] : 0;
        row('Arbetare', Math.round(on ? fields * F.jobs * f.staff : 0) + ' av ' + Math.round(fields * F.jobs) + (on && f.staff < 0.95 ? ' <span class="warn">(brist på arbetskraft)</span>' : ''));
        row('Intäkt just nu', '<span class="ok">+' + BM.formatMoney(money) + '/mån</span>');
        row('Säsong', { spring: 'Vårbruk', summer: 'Grödorna växer', autumn: '<span class="ok">Skörd – högst intäkt</span>', winter: '<span class="muted">Vila – lägst intäkt</span>' }[sim.season.id]);
      }
      row('Mat till staden', Math.round(f.food * 100) + ' % närodlat' + (f.food > 0 ? ' <span class="ok">(+' + BM.formatDec(F.happy * f.food) + ' trivsel)</span>' : ''));
    } else if (def.kind === 'ruin') {
      if (b.was) row('Tidigare', esc(b.was));
      row('Status', '<span class="bad">Nedbrunnen</span>');
      row('Påverkan', '<span class="bad">Sänker trivseln inom ' + def.radius + ' rutor</span>');
      row('Åtgärd', 'Röj med bulldozern så att rutan kan bebyggas igen');
    } else if (def.kind === 'transit' && !def.service) {
      // Bussdepå
      constr();
      const line = b.line;
      row('Busslinje', line ? '<span class="ok">' + line.stops.length + ' hållplatser i slinga</span>' : '<span class="warn">Ingen linje – bygg minst två hållplatser som nås via vägnätet</span>');
      const out = sim.fleet.activeCount(b.id, 'bus');
      row('Bussar', (line ? line.buses : 0) + ' i trafik av ' + BM.Upgrades.buses(b) + (out ? ' (' + out + ' ute just nu)' : ''));
      row('Linjeräckvidd', def.lineRadius + ' rutor');
      const tr = sim.stats.transit || {};
      row('Resenärer i staden', BM.formatNumber(tr.riders || 0) + ' resor/mån');
      if (def.powerUse) row('El', b.powered ? yes : no + ' <span class="muted">(färre bussar)</span>');
      row('Driftskostnad', '<span class="bad">' + BM.formatMoney(def.upkeep + BM.Upgrades.upkeep(b) + (line ? line.buses * BM.BUS_UPKEEP : 0)) + '/mån</span>');
    } else if (def.kind === 'civic' && !def.service) {
      constr();
      civicRows();
      row('El', b.powered ? yes : no);
      row('Vatten', b.watered ? yes : no);
      row('Driftskostnad', '<span class="bad">' + BM.formatMoney(def.upkeep) + '/mån</span>');
    } else if (def.kind === 'service' || def.kind === 'edu' || def.kind === 'leisure' || def.kind === 'transit' || def.kind === 'civic' || (def.kind === 'research' && def.service)) {
      const svc = def.service;
      constr();
      civicRows();
      if (svc.key === 'transit') row('Busslinje', b.lineOk ? '<span class="ok">Trafikeras av buss</span>' : '<span class="bad">Ingen buss – bygg en bussdepå och minst två hållplatser</span>');
      if (def.maxLevel) row('Våningar', (b.level || 1) + '/' + def.maxLevel);
      if (svc.key === 'mayor') {
        row('Effekt', '<span class="ok">Upp till +10 trivsel för bostäder inom ' + svc.radius + ' rutor</span>');
      } else if (svc.key === 'depot') {
        row('Underhållna vägar', Math.round(b.served || 0) + '/' + Math.round(b.capacity || 0) + ' rutor');
        row('Väglag i staden', pct(sim.stats.roadMaint) + ' underhållet');
      } else {
        const cap = Math.round(b.capacity === Infinity ? 0 : b.capacity || 0);
        row(svc.unit.charAt(0).toUpperCase() + svc.unit.slice(1), BM.formatNumber(b.served || 0) + '/' + BM.formatNumber(cap));
        if (def.kind === 'edu') row('Saknar plats', b.unmet > 0 ? '<span class="warn">' + BM.formatNumber(b.unmet) + ' ' + esc(svc.unit) + ' i närheten</span>' : '<span class="ok">Ingen i närheten</span>');
        else if (b.demand > (b.capacity || 0) * 1.02) row('Behov i radien', '<span class="warn">' + BM.formatNumber(b.demand) + ' (överbelastad)</span>');
      }
      vehicleRows();
      if (def.seasonal) {
        const sf = BM.Services.seasonFactor(sim, def);
        const ice = def.seasonal === 'winter';
        const fun = b.type === 'nojesfalt';
        row('Säsong', sf >= 1 ? '<span class="ok">' + (ice ? 'Öppet – isen är spolad' : fun ? 'Högsäsong – alla attraktioner är öppna' : 'Högsäsong – fullt med badgäster') + '</span>' : '<span class="muted">' + (ice ? 'Stängt – öppnar i december' : (sim.season.id === 'winter' ? 'Vinterstängt' : 'Lågsäsong') + ' (' + Math.round(sf * 100) + ' %)') + '</span>');
      }
      if (b.type === 'park_l') row('Fontän', b.powered && sim.season.id !== 'winter' ? '<span class="ok">Igång</span>' : '<span class="muted">Avstängd' + (sim.season.id === 'winter' ? ' under vintern' : ' (ingen el)') + '</span>');
      if (def.green) row('Grönska', '<span class="ok">Räknas som park i gröna zoner</span>');
      row('Räckvidd', BM.formatDec(b.radiusEff || svc.radius) + ' rutor' + (b.radiusEff && b.radiusEff < BM.Upgrades.radius(b) - 0.05 ? ' <span class="warn">(minskad av hög avgift)</span>' : ''));
      if (def.powerUse) row('El', b.powered ? yes : no);
      if (def.water) row('Vatten', b.watered ? yes : no);
      knowledge();
      if (b.eff != null && b.eff < 0.99 && b.constr === 0 && !def.civic) row('Effektivitet', '<span class="warn">' + Math.round(b.eff * 100) + ' %</span>');
      const full = (def.upkeep || 0) + BM.Upgrades.upkeep(b);
      const service = def.cat !== 'civic' && (def.kind === 'service' || def.kind === 'edu' || def.kind === 'research');
      const up = service ? BM.Civic.serviceCost(sim, full) : full;
      // Stadshuset gör driften billigare, och besluten kan göra den billigare eller dyrare
      const base = (sim.civicBase && sim.civicBase.upkeep) || 0;
      const fromDecisions = sim.civic.upkeep - base;
      const notes = [];
      if (service && base > 0) notes.push('<span class="ok">−' + BM.formatDec(base * 100) + ' % av stadshuset</span>');
      if (service && Math.abs(fromDecisions) > 0.001) notes.push('<span class="' + (fromDecisions > 0 ? 'ok' : 'bad') + '">' + (fromDecisions > 0 ? '−' : '+') + BM.formatDec(Math.abs(fromDecisions) * 100) + ' % av beslut</span>');
      row('Driftskostnad', up ? '<span class="bad">' + BM.formatMoney(up) + '/mån</span>' + (notes.length ? ' (' + notes.join(', ') + ')' : '') : '<span class="ok">0 kr</span>');
    } else if (def.kind === 'tourism' || def.kind === 'research') {
      // Hotell, turistbyråer, sevärdheter utan service och forskningslabbet
      constr();
      if (def.powerUse) row('El', b.powered ? yes : no);
      if (def.water) row('Vatten', b.watered ? yes : no);
      if (def.needsShore) row('Vid vatten', sim.world.waterAdjacent(b.x, b.y, b.w, b.h) ? yes : no);
      knowledge();
      const up = def.kind === 'research' ? BM.Civic.serviceCost(sim, def.upkeep || 0) : def.upkeep || 0;
      row('Driftskostnad', up ? '<span class="bad">' + BM.formatMoney(up) + '/mån</span>' : '<span class="ok">0 kr</span>');
    } else if (def.kind === 'treatment') {
      constr();
      row('El', b.powered ? yes : no);
      row('Ansluten till rör', b._wn != null && b._wn >= 0 ? yes : no);
      row('Renat vatten', Math.round(b.treating || 0) + ' / ' + Math.round(BM.Upgrades.treat(b) * BM.Services.knowledgeEff(sim, def)) + ' m³');
      row('Renar mark', 'inom ' + BM.formatDec(BM.Upgrades.cleanRadius(b)) + ' rutor');
      knowledge();
      row('Driftskostnad', '<span class="bad">' + BM.formatMoney(def.upkeep + BM.Upgrades.upkeep(b)) + '/mån</span>');
    } else if (def.kind === 'power') {
      constr();
      const out = sim.producerOutput(b);
      const bonus = b.type === 'wind' ? BM.mapTypeById(sim.mapType).windBonus : 1;
      if (b.fault) row('Status', '<span class="bad">El-fel – kraftverket har löst ut</span>');
      const pf = BM.Upgrades.powerFactor(b);
      row('Produktion', (b.fault ? 0 : out).toFixed(1) + ' MW' + (bonus > 1 ? ' <span class="ok">(+' + Math.round((bonus - 1) * 100) + ' % blåst)</span>' : '') + (pf > 1 ? ' <span class="ok">(+' + Math.round((pf - 1) * 100) + ' % med påbyggnader)</span>' : ''));
      if (b.type === 'wind' || b.type === 'solar') {
        const wf = b.type === 'wind' ? BM.Weather.windFactor(sim.weather) : BM.Weather.solarFactor(sim.weather, sim.season.id);
        row('Vädrets inverkan', '<span class="' + (wf >= 1 ? 'ok' : 'warn') + '">' + (wf >= 1 ? '+' : '−') + Math.abs(Math.round((wf - 1) * 100)) + ' % (' + esc(BM.Weather.type(sim.weather).name.toLowerCase()) + ')</span>');
      }
      const p = sim.stats.power;
      row('Elnätet', p.demand.toFixed(1) + ' / ' + p.supply.toFixed(1) + ' MW');
      if (def.pollution) row('Utsläpp', '<span class="bad">' + (BM.Upgrades.pollutionFactor(b) > 1 ? 'Mycket höga' : 'Höga') + '</span>');
      knowledge();
      row('Driftskostnad', '<span class="bad">' + BM.formatMoney(def.upkeep + BM.Upgrades.upkeep(b)) + '/mån</span>');
    } else if (def.kind === 'water') {
      if (b.constr > 0) row('Status', '<span class="warn">Under uppbyggnad (' + b.constr + ' dagar kvar)</span>');
      const wout = BM.Upgrades.waterOut(b);
      row('Kapacitet', BM.formatNumber(wout) + ' m³/mån' + (wout > def.waterOut ? ' <span class="ok">(+' + Math.round((wout / def.waterOut - 1) * 100) + ' % med påbyggnader)</span>' : ''));
      if (def.needsPower) row('El', b.powered ? yes : no);
      if (def.needsShore) row('Vid vatten', sim.world.waterAdjacent(b.x, b.y, b.w, b.h) ? yes : no);
      row('Ansluten till rör', b._wn != null && b._wn >= 0 ? yes : no);
      const wt = sim.stats.water;
      row('Vattentryck', Math.round(wt.pressure * 100) + ' %');
      row('Driftskostnad', '<span class="bad">' + BM.formatMoney(def.upkeep + BM.Upgrades.upkeep(b)) + '/mån</span>');
    }
    // Turism, evenemang och forskning
    if (!def.growable && def.kind !== 'ruin') {
      const tour = BM.tourInfoRows(b, sim);
      if (tour) rows.push(tour);
      rows.push(BM.venueSectionHTML(b, sim));
      rows.push(BM.researchSectionHTML(b, sim));
    }
    // Familjerna som bor i huset
    if (def.kind === 'res' && b.level > 0 && b.occ > 0) rows.push(BM.familyHTML(sim, b, opts));
    // Påbyggnader
    const ups = BM.Upgrades.list(b.type);
    if (ups.length) {
      const li = ups.map((u) => {
        const st = BM.Upgrades.state(sim, b, u.id);
        const own = st.id === 'done';
        const id = b.id + ':' + u.id;
        const run = BM.formatMoney(BM.Civic.serviceCost(sim, u.upkeep));
        let right;
        if (own) right = '<span class="upg-done">' + BM.iconImg('check') + ' Byggd</span>';
        else if (st.id === 'busy') right = '<span class="warn">Byggs, ' + st.days + (st.days === 1 ? ' dag' : ' dagar') + ' kvar</span>';
        else {
          const ready = st.id === 'ready';
          const price = BM.formatMoney(u.cost);
          const lines = ready ? ['Bygg', price] : st.id === 'poor' ? [price, 'Saknar ' + BM.formatMoney(st.missing)] : [price, BM.iconImg('lock') + ' Vänta'];
          right =
            '<button type="button" class="btn small upg-' + st.id + '" data-action="upgrade" data-id="' + id + '"' + (ready ? '' : ' aria-disabled="true" title="' + esc(st.reason) + '"') +
            ' aria-label="Bygg ' + esc(u.name.toLowerCase()) + ' för ' + price + '. ' + (ready ? '' : esc(st.reason) + (st.missing ? ' Det saknas ' + BM.formatMoney(st.missing) + '.' : '') + ' ') + esc(BM.Upgrades.effects(u)) + '. Driften ökar med ' + run + ' i månaden."><b>' + lines[0] + '</b><small>' + lines[1] + '</small></button>';
        }
        return '<li class="' + st.id + '"' + (own ? '' : ' data-upg="' + id + '"') + '>' + BM.iconImg(u.icon) + '<div><strong>' + esc(u.name) + '</strong><span>' + esc(BM.Upgrades.effects(u)) + (own ? '' : ' · drift +' + run) + '</span></div>' + right + '</li>';
      });
      const left = ups.some((u) => !BM.Upgrades.has(b, u.id));
      rows.push('<section class="upg"><h3>Bygg ut</h3>' + (left ? '<div class="upg-preview" id="upg-preview"></div>' : '') + '<ul>' + li.join('') + '</ul></section>');
    }
    const refund = BM.refundOf(b);
    rows.push('<button type="button" class="btn btn-danger small info-demolish" data-action="demolish" data-id="' + b.id + '">' + (def.kind === 'ruin' ? 'Röj ruinen' : 'Riv') + (refund > 0 ? ' (+' + BM.formatMoney(refund) + ')' : '') + '</button>');
    return { title: title, html: rows.join('') };
  };

  BM.HudView = HudView;
})();
