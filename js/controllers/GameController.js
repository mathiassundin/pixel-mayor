/* Borgmästaren – spelkontroller: spelloop, vyer, sparande och HUD-koppling (Controller) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const C = BM.C;

  class GameController {
    constructor(app) {
      this.app = app;
      this.renderer = app.renderer;
      this.sound = app.sound;
      this.dialog = app.dialog;
      this.hud = app.hud;
      this.settings = app.settings;
      this.sim = null;
      this.slot = -1;
      this.traffic = new BM.Traffic();
      this.walkers = new BM.Pedestrians();
      this.undoStack = new BM.UndoStack();
      this.dayClock = BM.DayCycle.create();
      this.light = BM.DayCycle.light('day');
      this.famIndex = {}; // vilken familj som visas i varje hus: byggnadens id -> index
      this.tools = new BM.ToolController(this);
      this.input = new BM.InputController(this, this.renderer.canvas);
      this.viewMode = 'normal';
      this.autoPipeView = false;
      this.selectedId = null;
      this.cursor = null;
      this.acc = 0;
      this.hudTimer = 0;
      this.autosaveTimer = 0;
      this.active = false;
      this.districtView = false;
      this.budget = new BM.BudgetView(this);
      this.citizens = new BM.CitizensView(this);
      this.guide = new BM.GuideView(this);
      this.decisionsView = new BM.DecisionsView(this);
      this.paperView = new BM.NewspaperView(this);
    }

    init() {
      this.input.attach();
      this.hud.init({
        onPause: () => this.togglePause(),
        onSpeed: (s) => this.setSpeed(s),
        onNotif: (force) => this.toggleNotifications(force),
        onSave: () => this.save(true),
        onExport: () => {
          this.exportCurrent();
          this.hud.toast('Sparfilen för ' + this.sim.cityName + ' laddas ner som .json');
        },
        onMute: () => this.toggleMute(),
        onSettings: () => this.app.openSettings(),
        onExit: () => this.exitPrompt(),
        onHelp: () => this.openGuide(),
        onPointerCleared: () => {
          if (this.active) this.hud.setToolInfo(this.tools.toolInfoHTML());
        },
        onPipeView: () => this.toggleView('pipes'),
        onPowerView: () => this.toggleView('power'),
        onCash: () => this.openEconomy(),
        onCitizens: () => this.citizens.open(),
        onTourism: () => this.budget.open('tourism'),
        onMuteWarnings: () => this.muteNotices('notifyWarnings'),
        onMarkRead: () => {
          this.sim.notifications.markAllRead();
          this.hud.renderNotifications(this.sim.notifications);
          this.refreshHud();
        },
        onClearRead: () => {
          this.sim.notifications.clearRead();
          this.hud.renderNotifications(this.sim.notifications);
          this.refreshHud();
        },
        onNotifClick: (id) => this.onNotifClick(id),
        onInfoClose: () => this.clearSelection(),
        onInfoAction: (action, id) => {
          if (action === 'demolish') this.confirmDemolish(+id);
          else if (action === 'upgrade') {
            const [bid, key] = id.split(':');
            this.startUpgrade(+bid, key);
          } else if (action === 'venue') {
            const [bid, key] = id.split(':');
            this.startVenue(+bid, key);
          } else if (action === 'project') {
            const [bid, key] = id.split(':');
            this.startProject(+bid, key);
          } else this.familyAction(action, id);
        },
        onPaper: () => this.openPaper(),
        onDecisions: () => this.openDecisions(),
        onMapView: (mode) => this.toggleView(mode),
        dayCycle: () => this.settings.data.dayCycle || 'auto',
        onDayCycle: (mode) => {
          this.settings.set('dayCycle', mode);
          this.app.sound.click();
          const m = BM.DayCycle.MODES.find((x) => x.id === mode);
          if (m) this.hud.announce('Dygnsrytm: ' + m.name);
        },
        onUpgradeHover: (key, announce) => this.previewUpgrade(key, announce),
        onTool: (id) => {
          this.tools.select(id);
          if (this.tools.tool) this.renderer.canvas.focus({ preventScroll: true });
        },
        onCategory: (cat) => this.onCategory(cat),
        onUndo: () => this.undo(),
        lockReason: (id) => (this.sim ? this.tools.lockReason(id) : null),
        onBudget: () => this.budget.open(),
        onMilestones: () => this.openMilestones(),
        onDistrictView: () => this.toggleDistrictView(),
        onDistrictSelect: (id) => this.paintDistrict(id),
        onDistrictNew: () => this.createDistrict(true),
        onDistrictManage: () => {
          if (this.districtsUnlocked()) this.budget.open('districts');
        },
        onDistrictOpen: (id) => this.openDistrict(id),
        districtList: () => this.districtList(),
        dialogOpen: () => this.dialog.isOpen,
        onPopClosed: () => this.renderer.canvas.focus({ preventScroll: true })
      });
      this.hud.setSoundState(this.settings.data.sound.muted);
    }

    /* ======================= Start / laddning ======================= */
    startNew(form, slot) {
      const seed = (Math.random() * 0xffffffff) >>> 0;
      const world = BM.MapGenerator.generate(form.mapType, form.size, seed);
      const sim = new BM.Simulation(world, { name: form.name, mapType: form.mapType });
      sim.notify('info', 'Välkommen till ' + form.name + ', borgmästare! Börja med vägar, el och vatten – sedan bostäder, butiker och industri.');
      sim.notify('info', 'Tips: Dra vattenrör i den underjordiska vyn (V) och anslut vattenpumpar vid vattnet. Byggnader får vatten inom 2 rutor från ett rör.');
      sim.notify('info', 'Nå milstolpen Byalag (150 invånare) för att låsa upp skolor, service, mer mark och Borgmästarens hus. Se Milstolpar (K).');
      this._begin(sim, slot, null);
      const sc = world.sectorCenter(world.startSector.sx, world.startSector.sy);
      this.renderer.centerOnTile(sc.x, sc.y, false);
      this.renderer.setZoom(2, null, null, false);
      this.save(false, true);
      // Nya städer börjar med spelguiden öppen, så att nya spelare ser hur man kommer igång. Den går att stänga direkt.
      this.openGuide();
    }

    loadSave(data, slot) {
      let sim;
      try {
        sim = BM.Simulation.fromSave(data);
      } catch (e) {
        this.dialog.alert('Kunde inte ladda staden', 'Sparfilen är skadad: ' + e.message);
        return false;
      }
      this._begin(sim, slot, data.camera);
      if (!data.camera) {
        const sc = sim.world.sectorCenter(sim.world.startSector.sx, sim.world.startSector.sy);
        this.renderer.centerOnTile(sc.x, sc.y, false);
      }
      this.hud.toast('Välkommen tillbaka till ' + sim.cityName + '!');
      return true;
    }

    _begin(sim, slot, camera) {
      this.sim = sim;
      this.slot = slot;
      this.acc = 0;
      this.autosaveTimer = 0;
      this.selectedId = null;
      this.upgHover = null; // utbyggnad som förhandsvisas: "byggnadens id:utbyggnad"
      this.hud.setUpgradePreview(null);
      this.renderer.upgradePreview = null;
      this.renderer.selectedCar = null;
      this.cursor = null;
      this.viewMode = 'normal';
      this.autoPipeView = false;
      this.traffic.reset();
      this.walkers.reset();
      this.undoStack.clear();
      this.dayClock = BM.DayCycle.create();
      this.famIndex = {};
      sim.fleet.reset();
      this.tools.tool = null;
      this.tools.drag = null;
      this.hud.activeCat = null;
      const r = this.renderer;
      r.menuMode = false;
      r.setWorld(sim.world);
      r.mode = 'normal';
      r.buyMode = false;
      r.showCursor = false;
      r.cursor = null;
      r.districtSource = sim;
      r.focusService = null;
      r.setCalendarSeason(sim.season.id);
      this.districtView = false;
      r.showDistricts = false;
      this.hud.setDistrictView(false);
      this.hud.clearPops();
      this._paperPopAt = null; // månaden då tidningens notis senast visades
      // När besluten senast visades i ett eget fönster (och vilket år), och som notiskort
      this._decBigAt = null;
      this._decBigYear = null;
      this._decCardAt = null;
      this.hud.setMilestoneBadge(false);
      if (camera && isFinite(camera.x)) {
        r.cam.x = camera.x;
        r.cam.y = camera.y;
        r.cam.tx = r.cam.ty = null;
        r.setZoom(camera.zoom || 2, null, null, false);
        r.cam.x = camera.x;
        r.cam.y = camera.y;
      }
      sim.on('notify', (item) => this.onNotify(item));
      sim.on('payday', () => this.sound.coin());
      sim.on('newYear', () => this.save(false));
      sim.on('milestone', (m) => {
        this.sound.buyLand();
        this.hud.setMilestoneBadge(true);
        if (this.tools.tool === 'buyland') this.tools.refreshBuyState();
        this.refreshToolbar();
        this.showMilestoneReached(m);
      });
      sim.on('onboarding', (o) => this.showOnboarding(o));
      // Borgmästarens beslut och lokaltidningen
      sim.on('decision', (e) => this.onDecision(e.first));
      sim.on('election', (res) => this.showElection(res));
      // Nya nummer glider in som en mellanstor notis med förstasidans rubrik: alltid vid stora nyheter, annars högst
      // var tredje månad. Övriga månader gungar bara tidningsknappen till, så att det inte blir för många notiser.
      sim.on('paper', (ed) => {
        // Avstängda tidningsnotiser: bara tidningsknappens märke visar det nya numret
        if (this.settings.data.notifyPaper === false) return;
        const now = ed.year * 12 + ed.month;
        if (!ed.big && this._paperPopAt != null && now - this._paperPopAt < 3) {
          this.hud.nudge('btn-paper');
          return;
        }
        this._paperPopAt = now;
        const a = ed.articles[0];
        const more = ed.articles.length - 1;
        this.hud.popCard({
          kind: 'paper',
          icon: (a && a.icon) || 'paper',
          kicker: 'Nytt nummer av ' + BM.Newspaper.title(sim),
          stamp: ed.big ? 'Extra' : '',
          title: a ? a.h : 'Månadens nyheter från ' + sim.cityName,
          text: more > 0 ? 'Och ' + more + (more === 1 ? ' nyhet till' : ' nyheter till') + ' från ' + sim.cityName + '.' : '',
          go: 'Läs tidningen (P)',
          onGo: () => this.openPaper(),
          mute: 'notifyPaper',
          muteLabel: 'Visa inte tidningsnotiser',
          onMute: () => this.muteNotices('notifyPaper'),
          nudge: 'btn-paper',
          seconds: ed.big ? 10 : 7
        });
      });
      // Evenemang: gnistor när publiken kommer, och en notis efter de stora evenemangen (festival, final, fullsatta konserter)
      sim.on('venue', (e) => {
        const b = e.b;
        if (e.phase === 'live') {
          for (let i = 0; i < 5; i++) this.renderer.spawnSparkle(b.x + Math.random() * b.w, b.y + Math.random() * b.h);
          this.sound.coin();
        }
        if (e.phase !== 'done') return;
        const big = e.E.id === 'festival' || e.E.id === 'final' || (e.fill >= 0.95 && e.visitors >= 2000);
        if (!big) return;
        this.hud.popCard({
          kind: 'paper',
          icon: e.E.icon,
          kicker: 'Evenemang',
          stamp: e.fill >= 0.95 ? 'Fullsatt' : '',
          title: e.E.name + ' på ' + BM.Venues.the(b.type) + ': ' + BM.formatNumber(e.visitors) + ' besökare',
          text: BM.formatMoney(e.income) + ' i biljettintäkter. Feststämningen höjer trivseln en tid.',
          go: 'Visa',
          onGo: () => this.showPlace(b.x, b.y),
          seconds: 7
        });
      });
      // Forskningsgenombrott och nya stjärnor som resmål är sällsynta och får en egen notis
      sim.on('research', (e) => {
        if (e.phase !== 'done') return;
        for (let i = 0; i < 4; i++) this.renderer.spawnSparkle(e.b.x + Math.random() * e.b.w, e.b.y + Math.random() * e.b.h);
        this.hud.popCard({
          kind: 'decision',
          icon: e.p.icon,
          kicker: 'Forskning',
          title: e.p.id === 'komet' ? 'Kometen ' + sim.cityName + ' har upptäckts!' : e.p.name + ' är klart',
          text: e.p.fact + '.',
          go: 'Visa',
          onGo: () => this.showPlace(e.b.x, e.b.y),
          seconds: 8
        });
      });
      sim.on('tourismStars', (e) => {
        if (!e.up) return;
        this.hud.popCard({
          kind: 'paper',
          icon: 'cat_tourism',
          kicker: 'Turism',
          stamp: e.stars + ' ★',
          title: sim.cityName + ' är nu ' + BM.Tourism.STAR_NAMES[e.stars].toLowerCase(),
          text: 'Fler turister kommer till stadens sevärdheter.',
          go: 'Turismöversikt',
          onGo: () => this.budget.open('tourism'),
          nudge: 'stat-tour',
          seconds: 8
        });
      });
      sim.on('merged', (b) => {
        this.renderer.spawnSparkle(b.x + b.w / 2, b.y + b.h / 2);
        if (this.selectedId != null && !sim.world.buildings.get(this.selectedId)) this.clearSelection();
      });
      sim.on('upgraded', (e) => {
        for (let i = 0; i < 4; i++) this.renderer.spawnSparkle(e.b.x + Math.random() * e.b.w, e.b.y + Math.random() * e.b.h);
        this.sound.build();
      });
      // Utryckningar: sirener och skärmläsarutrop
      sim.on('event', (e) => {
        const v = e.vehicle;
        if (v && BM.VEHICLE_KINDS[v.kind].siren) this.sound.siren(1.6);
        if (v && e.late && this.settings.data.announceVehicles !== false) this.hud.announce(BM.VEHICLE_KINDS[v.kind].name + ' har skickats till ' + BM.EVENT_TYPES[e.ev.type].name.toLowerCase() + '.');
      });
      sim.on('eventResolved', (e) => {
        if (this.settings.data.announceVehicles === false || e.timeout) return;
        const quiet = { crime: 'Polisen har gripit gärningspersonen.', garbage: 'Sopbilen har tömt de överfulla soptunnorna.', medical: 'Ambulansen har tagit hand om den sjuka invånaren.' };
        if (quiet[e.ev.type]) this.hud.announce(quiet[e.ev.type]);
      });
      sim.on('burned', (e) => {
        this.sound.demolish();
        this.renderer.spawnDust(e.b.x, e.b.y, e.b.w, e.b.h);
        if (this.selectedId === e.b.id) this.clearSelection();
      });
      sim.on('weather', () => {
        this.refreshHud();
        // Skärmläsare får veta när vädret slår om
        const cur = sim.weather.current;
        const prev = this._lastWx;
        this._lastWx = cur;
        if (prev && prev !== cur) {
          const text = BM.Weather.changeText(prev, cur);
          if (text) this.hud.announce('Väderomslag: ' + text + '.');
        }
      });
      // Verktygsraden visar elnätets och vattennätets läge just nu
      sim.on('day', () => {
        this.citizens.refresh();
        const t = this.tools.tool && BM.TOOLS[this.tools.tool];
        const def = t && t.building ? BM.BUILDINGS[t.building] : null;
        if (this.tools.tool === 'farm' || (def && (def.kind === 'power' || def.kind === 'water' || def.kind === 'treatment'))) this.hud.setToolInfo(this.tools.toolInfoHTML());
      });
      sim.computePower();
      sim.computeWater();
      sim.updateDemand();
      BM.Weather.updateStats(sim);
      sim.updateForecast();
      r.setSeasonState(BM.Weather.visual(sim));
      r.weather = sim.weather;
      this.active = true;
      this.input.enabled = true;
      this.hud.setCityName(sim.cityName);
      this.hud.show();
      this.hud.setPaused(sim.paused);
      this.hud.setSpeed(sim.speed);
      this.hud.setViewMode('normal');
      this.hud.setToolInfo(this.tools.toolInfoHTML());
      // Notisfliken är öppen från början så att välkomstnotisen och nya händelser syns direkt
      this.hud.renderNotifications(sim.notifications);
      this.hud.toggleNotifPanel(true);
      this.hud.lastValues = {};
      this.refreshToolbar();
      this.refreshHud();
      this.hud.hideNet();
      this.hud.hideInfo();
      this.sound.stopWater();
      this.renderer.canvas.focus({ preventScroll: true });
      this.hud.announce('Staden ' + sim.cityName + ' är laddad. ' + sim.dateLong() + '.');
      // Städer från äldre versioner kan redan ha slut på pengar
      BM.Loans.checkCash(sim);
    }

    stop() {
      this.active = false;
      this.input.enabled = false;
      this.hud.hide();
      this.sound.stopWater();
      this.tools.tool = null;
      this.renderer.preview = null;
      this.renderer.selectedCar = null;
      this.renderer.mode = 'normal';
      this.renderer.weather = null;
      this.renderer.focusService = null;
      this.renderer.powerFocus = false;
      this.renderer.roadFocus = false;
      this.renderer.xray = false;
      this.renderer.setSeasonState(null);
      document.body.classList.remove('view-pipes');
    }

    /* ======================= Spelloop ======================= */
    /**
     * En bildruta: simulering, ritning och statusrad. De tre delarna fångar sina egna fel, så att ett fel i en del
     * (till exempel en byggnad som inte går att rita) aldrig stoppar de andra. Felet visas i en ruta och skrivs i konsolen.
     */
    frame(dt) {
      const sim = this.sim;
      if (!sim) return;
      const step = 1 / C.TICKS_PER_SEC;
      if (!sim.paused) {
        this.acc += dt * sim.speed;
        let n = 0;
        // En popup kan pausa spelet mitt i bildrutan
        try {
          while (this.acc >= step && n < 40 && !sim.paused) {
            this.acc -= step;
            n++;
            sim.step();
          }
        } catch (e) {
          BM.reportError(e, 'simuleringen');
        }
        if (n >= 40) this.acc = 0;
      }
      try {
        this._renderFrame(dt, step);
      } catch (e) {
        BM.reportError(e, 'ritningen av kartan');
      }
      this.hudTimer -= dt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.25;
        try {
          this.refreshHud();
        } catch (e) {
          BM.reportError(e, 'statusraden');
        }
      }
      this.autosaveTimer += dt * 1000;
      if (this.autosaveTimer >= C.AUTOSAVE_MS) {
        this.autosaveTimer = 0;
        this.save(false);
      }
    }

    /** Nät, trafik, dygnsrytm och väder följer simuleringen, och kartan ritas. */
    _renderFrame(dt, step) {
      const sim = this.sim;
      // Bygge i pausat läge: räkna om el- och vattennät direkt så att rör och el syns
      if (sim.netDirty) {
        sim.computePower();
        sim.computeWater();
        sim.netDirty = false;
      }
      this.input.update(dt);
      const gameDt = sim.paused ? 0 : dt * sim.speed;
      // Dygnsrytm: väljs med en egen knapp i toppraden. Standard är att dag och natt växlar.
      const mode = this.settings.data.dayCycle || 'auto';
      BM.DayCycle.advance(this.dayClock, dt, sim.speed, sim.paused);
      this.light = BM.DayCycle.light(mode, this.dayClock, sim.season.id, this.renderer.highContrast);
      this.hud.dayLight = mode === 'day' ? null : this.light;
      this.traffic.update(gameDt, dt, sim.world, sim.stats.population + ((sim.stats.tourism && sim.stats.tourism.guests) || 0) * 0.5, (sim.stats.coverage && sim.stats.coverage.transit) || 0, BM.DayCycle.activity(this.light, 'car'));
      this.walkers.update(gameDt, dt, sim.world, sim.stats.population, BM.DayCycle.activity(this.light, 'walk'));
      // Årstid, väder och fordon (fordonen interpoleras mellan de fasta logiska stegen)
      this.renderer.setSeasonState(BM.Weather.visual(sim));
      this.renderer.setCalendarSeason(sim.season.id);
      this.renderer.weather = sim.weather;
      this._lastWx = sim.weather.current;
      const alpha = sim.paused ? 1 : BM.clamp(this.acc / step, 0, 1);
      this.renderer.powerFocus = this.viewMode === 'normal' && this.powerFocus();
      // Vägverktyg valt: i snö markeras befintliga vägar (se MapRenderer._renderRoadHighlight)
      const tool = this.tools.tool && BM.TOOLS[this.tools.tool];
      const roadTool = !!(tool && ((tool.infra && BM.INFRA[tool.infra].road) || tool.upgrade === 'road' || tool.downgrade === 'road' || tool.erase === 'road'));
      this.renderer.roadFocus = roadTool;
      // Vägar och kraftledningar: byggnader som skymmer det du bygger blir genomskinliga (se MapRenderer._xrayPoints)
      this.renderer.xray = !!(tool && ((tool.mode === 'line' && !tool.underground) || tool.erase === 'power' || roadTool));
      this.renderer.render(dt, { traffic: this.traffic, walkers: this.walkers, fleet: sim.fleet, events: sim.events, alpha: alpha, paused: sim.paused, speed: sim.speed, light: this.light });
    }

    refreshHud() {
      if (!this.sim) return;
      this.hud.update(this.sim);
      this.hud.setUndo(this.undoStack.top(this.sim));
      if (this.selectedId != null) {
        const b = this.sim.world.buildings.get(this.selectedId);
        if (b) {
          const info = BM.buildingInfoHTML(b, this.sim, this._infoOpts(b));
          document.getElementById('info-title').textContent = info.title;
          this.hud.updateInfoBody(info.html);
          // Siffrorna i förhandsvisningen följer staden dag för dag
          if (this.upgHover && this._upgDay !== this.sim.date.day) this._showUpgradePreview();
        } else this.clearSelection();
      }
      const car = this.renderer.selectedCar;
      if (car && car.done) {
        // Resan är slut, eller så har vägen eller hemmet rivits
        if (car.state === 'in') this.hud.toast('Bilen är hemma igen.');
        this.clearSelection();
      } else if (car) {
        const info = BM.carInfo(car, this.traffic, this.sim);
        document.getElementById('info-title').textContent = info.title;
        this.hud.updateInfoBody(info.html);
      }
      if (this.viewMode === 'pipes' || (this.viewMode === 'normal' && this.waterFocus())) {
        // Samma sammanfattning i underjordiska vyn och när Vatten-fliken eller en vattenbyggnad är vald
        const wt = this.sim.stats.water;
        const under = this.viewMode === 'pipes';
        this.hud.showNet(
          under ? 'Underjordisk vy' : 'Vattennätet',
          '<div class="net-sub">Vattennät</div>' +
            '<div class="irow"><span class="ik">Produktion</span><span class="iv ok">' + Math.round(wt.supply) + ' m³</span></div>' +
            '<div class="irow"><span class="ik">Förbrukning</span><span class="iv ' + (wt.demand > wt.supply ? 'bad' : '') + '">' + Math.round(wt.demand) + ' m³</span></div>' +
            '<div class="irow"><span class="ik">Vattentryck</span><span class="iv ' + (wt.pressure >= 0.9 ? 'ok' : wt.pressure >= 0.5 ? 'warn' : 'bad') + '">' + Math.round(wt.pressure * 100) + ' %</span></div>' +
            '<div class="irow"><span class="ik">Täckning</span><span class="iv ' + (wt.coverage >= 0.9 ? 'ok' : wt.coverage >= 0.5 ? 'warn' : 'bad') + '">' + Math.round(wt.coverage * 100) + ' %</span></div>' +
            '<div class="irow"><span class="ik">Utan vatten</span><span class="iv ' + (wt.unwatered ? 'bad' : 'ok') + '">' + wt.unwatered + ' byggnader</span></div>' +
            '<div class="irow"><span class="ik">Läckor</span><span class="iv ' + (wt.leaks ? 'bad' : 'ok') + '">' + wt.leaks + ' st</span></div>' +
            (under ? '' : '<p class="muted small">Rör dras i den underjordiska vyn (V). Byggnader får vatten inom 2 rutor från ett rör med tryck.</p>')
        );
      } else if (this.viewMode === 'power' || (this.viewMode === 'normal' && this.powerFocus())) {
        const p = this.sim.stats.power;
        const legend = (items) => '<ul class="ov-legend">' + items.map((it) => '<li><span class="ov-sw" style="background:' + it[0] + '"></span>' + it[1] + '</li>').join('') + '</ul>';
        this.hud.showNet(
          this.viewMode === 'power' ? 'El-vy' : 'Elens räckvidd',
          '<div class="net-sub">Elnät</div>' +
            '<div class="irow"><span class="ik">Produktion</span><span class="iv ok">' + p.supply.toFixed(1) + ' MW</span></div>' +
            '<div class="irow"><span class="ik">Förbrukning</span><span class="iv ' + (p.demand > p.supply ? 'bad' : '') + '">' + p.demand.toFixed(1) + ' MW</span></div>' +
            '<div class="irow"><span class="ik">Strömlösa</span><span class="iv ' + (p.unpowered ? 'bad' : 'ok') + '">' + p.unpowered + ' byggnader</span></div>' +
            legend([['#ffd63c', 'Här når elen'], ['#ff5a28', 'Nätet har för lite el'], ['#ff4646', 'Byggnad eller ledning utan el']]) +
            '<p class="muted small">Byggnader och kraftledningar leder elen vidare till allt inom 2 rutor. Börja en ny ledning i det gula området, så får den el.</p>'
        );
      } else if (this.viewMode === 'normal' && this.tourismFocus()) {
        this.hud.showNet('Turism', BM.tourismNetHTML(this.sim));
      } else if (this.viewMode === 'happy' || this.viewMode === 'pollution' || this.viewMode === 'crime') {
        const v = this._overlayStats(this.viewMode);
        this.hud.showNet(v.title, v.html);
      } else this.hud.hideNet();
    }

    /** Ska turismens sammanfattning visas? När Turism-fliken är öppen eller ett verktyg därifrån är valt. */
    tourismFocus() {
      const tool = this.tools.tool;
      const def = tool && BM.TOOLS[tool] && BM.TOOLS[tool].building ? BM.BUILDINGS[BM.TOOLS[tool].building] : null;
      if (def) return def.cat === 'tourism';
      return !tool && this.hud.activeCat === 'tourism';
    }

    /** Ska vattnets sammanfattning visas? När en vattenpump, ett vattentorn eller ett reningsverk är valt, eller när Vatten-fliken är öppen. */
    waterFocus() {
      const t = this.tools.tool;
      const tool = t && BM.TOOLS[t];
      if (tool && tool.building) {
        const kind = BM.BUILDINGS[tool.building].kind;
        if (kind === 'water' || kind === 'treatment') return true;
      }
      return this.hud.activeCat === 'water' && !t;
    }

    /** Ska elens räckvidd visas? När en kraftledning eller ett kraftverk är valt, eller när El-fliken är öppen. */
    powerFocus() {
      const t = this.tools.tool;
      if (t === 'powerline') return true;
      const tool = t && BM.TOOLS[t];
      if (tool && tool.building && BM.BUILDINGS[tool.building].kind === 'power') return true;
      return this.hud.activeCat === 'power' && !t;
    }

    /** Sammanfattning och teckenförklaring för kartvyerna trivsel, utsläpp och brottslighet. */
    _overlayStats(mode) {
      const sim = this.sim;
      const w = sim.world;
      const row = (k, v, cls) => '<div class="irow"><span class="ik">' + k + '</span><span class="iv ' + (cls || '') + '">' + v + '</span></div>';
      const legend = (items) => '<ul class="ov-legend">' + items.map((it) => '<li><span class="ov-sw" style="background:' + it[0] + '"></span>' + it[1] + '</li>').join('') + '</ul>';
      const G = ['#2fa84f', '#e9d23c', '#d83a2e'];
      let homes = 0;
      let people = 0;
      let bad = 0;
      let mid = 0;
      for (const b of w.buildings.values()) {
        const def = BM.BUILDINGS[b.type];
        if (def.kind !== 'res' || b.level === 0 || !b.occ) continue;
        homes++;
        people += b.occ;
        const v = mode === 'happy' ? (b.happy < 40 ? 2 : b.happy < 60 ? 1 : 0) : mode === 'crime' ? ((b.crime || 0) >= 0.1 ? 2 : (b.crime || 0) >= 0.05 ? 1 : 0) : (w.pollution[w.idx(b.x, b.y)] || 0) >= 0.45 ? 2 : (w.pollution[w.idx(b.x, b.y)] || 0) >= 0.15 ? 1 : 0;
        if (v === 2) bad += b.occ;
        else if (v === 1) mid += b.occ;
      }
      const share = (n) => (people ? Math.round((n / people) * 100) : 0) + ' %';
      const s = sim.stats;
      if (mode === 'happy') {
        return {
          title: 'Trivsel',
          html: legend([[G[0], 'Trivs bra (60 % och mer)'], [G[1], 'Okej (40–60 %)'], [G[2], 'Missnöjda (under 40 %)']]) + row('Snitt i staden', Math.round(s.happiness || 0) + ' %') + row('Invånare som är missnöjda', share(bad), bad ? 'bad' : 'ok') + '<p class="muted small">Klicka på ett hus för att se vad som saknas där.</p>'
        };
      }
      if (mode === 'crime') {
        const on = BM.Milestones.isUnlocked(sim, 'police_s');
        return {
          title: 'Brottslighet',
          html: legend([[G[0], 'Låg'], [G[1], 'Måttlig'], [G[2], 'Hög']]) + (on ? row('Bor där brottsligheten är hög', share(bad), bad ? 'bad' : 'ok') + row('Polisens täckning', Math.round(((s.coverage || {}).police || 0) * 100) + ' %') + '<p class="muted small">Cirklarna visar polisstationernas räckvidd. Fler jobb och fler poliser minskar brotten.</p>' : '<p class="muted small">Brott förekommer från milstolpen ' + BM.esc(BM.MILESTONES[0].name) + '.</p>')
        };
      }
      return {
        title: 'Utsläpp',
        html: legend([[G[0], 'Ren luft'], [G[1], 'Måttligt förorenad'], [G[2], 'Förorenad']]) + row('Bor i förorenad luft', share(bad), bad ? 'bad' : 'ok') + row('Bor i måttligt förorenad luft', share(mid), mid ? 'warn' : 'ok') + '<p class="muted small">Bruna fält är smog från industri och kraftverk. Reningsverk, grönska och avstånd hjälper.</p>'
      };
    }

    refreshToolbar() {
      this.hud.renderCategories(this.viewMode === 'pipes' ? 'pipes' : 'normal', this.tools.tool, this.sim);
    }

    onCategory(cat) {
      const c = BM.CATEGORIES.find((x) => x.id === cat);
      if (!c) return;
      this.hud.clearPointer();
      if (c.direct) {
        this.hud.activeCat = null;
        this.tools.select(c.tools[0]);
        return;
      }
      this.hud.activeCat = this.hud.activeCat === cat ? null : cat;
      this.refreshToolbar();
      if (this.hud.activeCat) {
        const first = document.querySelector('#subtools .tool-btn');
        if (first && document.activeElement && document.activeElement.closest('#categories')) {
          const btn = document.querySelector('#categories [data-cat="' + cat + '"]');
          if (btn) btn.focus();
        }
      }
    }

    /** Väljer verktyget Köp mark (genväg L, knapp i milstolpepopupen och felmeddelanden). */
    openBuyLand() {
      this.hud.activeCat = 'land';
      if (this.tools.tool !== 'buyland') this.tools.select('buyland');
      else {
        this.tools.refreshBuyState();
        this.refreshToolbar();
      }
      if (!BM.Milestones.landLeft(this.sim)) {
        const nm = BM.Milestones.nextLandMilestone(this.sim);
        if (nm) this.hud.announce('All mark som milstolpen tillåter är köpt. Mer mark vid milstolpen ' + nm.name + '.');
      }
    }

    /** Felmeddelande vid byggförsök. Saknas mark erbjuds en genväg till Köp mark. */
    failToast(reason) {
      if (reason === 'Marken är inte köpt') {
        this.hud.toast('Marken är inte köpt.', { label: 'Köp mark (L)', onClick: () => this.openBuyLand() });
        this.hud.announce('Marken är inte köpt. Tryck L för att köpa mark.', true);
      } else {
        this.hud.toast(reason);
        this.hud.announce(reason, true);
      }
    }

    /* ======================= Ångra ======================= */
    /** Ångrar det senaste bygget (Ctrl+Z) och betalar tillbaka hela kostnaden. */
    undo() {
      if (!this.sim) return;
      const res = this.undoStack.undo(this.sim);
      if (!res.ok) {
        this.sound.error();
        this.hud.toast(res.reason);
        this.hud.announce(res.reason, true);
        this.refreshHud();
        return;
      }
      if (this.selectedId != null && !this.sim.world.buildings.get(this.selectedId)) this.clearSelection();
      this.sound.demolish();
      const text = 'Ångrat: ' + res.entry.label + '.' + (res.refund ? ' Du fick tillbaka ' + BM.formatMoney(res.refund) + '.' : '');
      this.hud.toast(text);
      this.hud.announce(text);
      if (this.tools.lastHover) this.tools.hover(this.tools.lastHover, this.tools.pointer);
      this.refreshHud();
    }

    /* ======================= Tid & ljud ======================= */
    togglePause() {
      this.sim.paused = !this.sim.paused;
      this.hud.setPaused(this.sim.paused);
      this.sound.toggle(!this.sim.paused);
      this.hud.announce(this.sim.paused ? 'Spelet är pausat. Du kan fortfarande bygga och inspektera.' : 'Spelet fortsätter i ' + this.sim.speed + 'x hastighet.');
    }

    setSpeed(s) {
      this.sim.speed = s;
      if (this.sim.paused) {
        this.sim.paused = false;
        this.hud.setPaused(false);
      }
      this.hud.setSpeed(s);
      this.hud.announce('Hastighet ' + s + 'x' + (s === 1 ? ' (normal)' : s === 2 ? ' (snabb)' : ' (supersnabb)'));
    }

    toggleMute() {
      const muted = this.sound.toggleMute();
      this.hud.setSoundState(muted);
      this.hud.announce(muted ? 'Ljudet är avstängt.' : 'Ljudet är på.');
    }

    /* ======================= Vyer ======================= */
    setView(mode, auto) {
      // Vyerna ligger inte på varandra: en annan vy stänger stadsdelarna
      if (mode !== 'normal' && this.districtView) this._setDistrictView(false);
      this.viewMode = mode;
      this.autoPipeView = mode === 'pipes' && !!auto;
      this.renderer.mode = mode;
      this.hud.setViewMode(mode);
      if (mode === 'pipes') this.sound.startWater();
      else this.sound.stopWater();
      // Bulldozern byter lager – uppdatera förhandsvisningen
      if (this.tools.tool && this.tools.lastHover) this.tools.hover(this.tools.lastHover, this.tools.pointer);
      if (this.tools.tool) this.hud.setToolInfo(this.tools.toolInfoHTML());
      this.refreshToolbar();
      this.refreshHud();
    }

    toggleView(mode) {
      const next = this.viewMode === mode ? 'normal' : mode;
      if (next !== 'pipes' && this.tools.tool === 'pipe') this.tools.select(null);
      this.setView(next, false);
      this.sound.toggle(next !== 'normal');
      const names = {
        pipes: 'Underjordisk vy aktiverad. Byggnader visas som silhuetter och rör syns.',
        power: 'El-vy aktiverad. Strömlösa byggnader markeras med rött.',
        happy: 'Kartvy trivsel. Husen är gröna där invånarna trivs och röda där de är missnöjda.',
        pollution: 'Kartvy utsläpp. Bruna fält visar smog, och husen är röda där luften är förorenad.',
        crime: 'Kartvy brottslighet. Husen är röda där brottsligheten är hög. Polisens räckvidd visas som cirklar.',
        normal: 'Normal vy.'
      };
      this.hud.announce(names[next]);
    }

    /* ======================= Markering ======================= */
    /** Visar information om det som finns på en ruta. pos är platsen i fönstret när man klickar, så att även bilar går att träffa. */
    inspectAt(tile, pos) {
      const w = this.sim.world;
      if (this.viewMode === 'normal') {
        const car = pos ? this.renderer.carAt(pos.x, pos.y, this.traffic) : this.traffic.carOnTile(tile.x, tile.y);
        if (car) {
          this.selectCar(car);
          return;
        }
      }
      if (!w.inB(tile.x, tile.y)) {
        this.clearSelection();
        return;
      }
      const k = w.idx(tile.x, tile.y);
      const b = w.buildingAt(tile.x, tile.y);
      if (b) {
        this.select(b);
        return;
      }
      if (w.farm[k] && this.viewMode === 'normal') {
        this.inspectFarm(tile);
        return;
      }
      this.clearSelection();
      if (this.viewMode === 'pipes' && w.pipe[k]) {
        this.hud.announce('Vattenrör ' + (w.pipeWet[k] ? 'med vattentryck' : 'utan vatten – anslut till en vattenpump eller ett vattentorn'));
        this.hud.toast(w.pipeWet[k] ? 'Vattenrör – trycksatt' : 'Vattenrör – torrt (ej anslutet)');
      } else if (w.road[k]) {
        const name = w.terrain[k] === C.TERRAIN.WATER ? 'Bro' : BM.ROAD_INFO[w.road[k]].name;
        const snow = ['', ' – lätt snö', ' – oplogad snö', ' – djup oplogad snö'][w.roadSnow[k]] || (this.renderer.snowStage >= 2 ? ' – plogad' : '');
        this.hud.toast(name + (w.powerLine[k] ? ' med kraftledning' : '') + (w.roadMaint[k] ? ' (underhållen)' : '') + snow);
      } else if (w.powerLine[k]) {
        this.hud.toast('Kraftledning – ' + (w.fault[k] ? 'el-fel, väntar på servicebil' : w.lineLive[k] ? 'strömförande' : 'ingen ström'));
      } else if (w.terrain[k] === C.TERRAIN.MOUNTAIN) {
        this.hud.toast('Berg – här kan inget byggas.');
      } else if (!w.isOwned(tile.x, tile.y)) {
        this.hud.toast('Ej köpt mark – använd verktyget Köp mark.');
      }
    }

    /** Klick på en åker visar den närmaste gården i samma område, eller varför marken inte brukas ännu. */
    inspectFarm(tile) {
      const w = this.sim.world;
      const a = BM.Farming.areaAt(w, tile.x, tile.y);
      const crop = BM.Farming.cropAt(w, w.idx(tile.x, tile.y));
      const name = crop ? crop.name : 'Jordbruksmark';
      if (a && a.steads.length) {
        const dist = (b) => Math.hypot(b.x + 1 - tile.x, b.y + 1 - tile.y);
        this.select(a.steads.slice().sort((p, q) => dist(p) - dist(q))[0]);
        this.hud.toast(name + (a.connected ? '' : ' – saknar väg och brukas inte'));
        return;
      }
      this.clearSelection();
      const text = name + ' – ' + ((a && BM.Farming.problem(w, a)) || 'bondgården börjar byggas inom kort.');
      this.hud.toast(text);
      this.hud.announce(text);
    }

    /**
     * Förhandsvisar en utbyggnad i inforutan och på kartan. key = "byggnadens id:utbyggnad", eller null för att dölja.
     * announce: läs även upp effekten (när utbyggnaden nås med tangentbordet).
     */
    previewUpgrade(key, announce) {
      if (!this.sim || (key || null) === this.upgHover) return;
      this.upgHover = key || null;
      const p = this._showUpgradePreview();
      if (p && announce) this.hud.announce(p.name + ': ' + p.rows.map((r) => r.label + ' ' + r.text).join('. ') + '.');
    }

    _showUpgradePreview() {
      const [bid, id] = this.upgHover ? this.upgHover.split(':') : [];
      const b = bid && this.selectedId === +bid ? this.sim.world.buildings.get(+bid) : null;
      const p = b ? BM.Upgrades.preview(this.sim, b, id) : null;
      if (!p) this.upgHover = null;
      this._upgDay = this.sim.date.day;
      this.hud.setUpgradePreview(p);
      this.renderer.upgradePreview = p && { cx: b.x + b.w / 2, cy: b.y + b.h / 2, radius: p.radius, homes: p.homes, tiles: p.tiles };
      return p;
    }

    /** Påbörjar en påbyggnad från byggnadens inforuta. */
    startUpgrade(bid, key) {
      const b = this.sim.world.buildings.get(bid);
      if (!b) return;
      const reason = BM.Upgrades.blocked(this.sim, b, key);
      if (reason) {
        this.sound.error();
        this.hud.toast(reason);
        this.hud.announce(reason, true);
        return;
      }
      const u = BM.Upgrades.list(b.type).find((x) => x.id === key);
      BM.Upgrades.start(this.sim, b, key);
      this.sound.build();
      this.renderer.spawnDust(b.x, b.y, b.w, b.h);
      this.previewUpgrade(null);
      this.hud.announce(u.name + ' byggs för ' + BM.formatMoney(u.cost) + ' och är klar om ' + b.upg.days + ' dagar. Byggnaden är öppen som vanligt under tiden.');
      this.refreshHud();
    }

    /** Bokar ett evenemang från byggnadens inforuta. */
    startVenue(bid, key) {
      const b = this.sim.world.buildings.get(bid);
      if (!b) return;
      const reason = BM.Venues.blocked(this.sim, b, key);
      if (reason) {
        this.sound.error();
        this.hud.toast(reason);
        this.hud.announce(reason, true);
        return;
      }
      const E = BM.VENUE_EVENTS[key];
      const exp = BM.Venues.expected(this.sim, b, key);
      BM.Venues.start(this.sim, b, key);
      this.sound.coin();
      const text = E.name + ' bokad för ' + BM.formatMoney(E.cost) + '. Förberedelserna tar ' + E.prep + ' dagar, och ca ' + BM.formatNumber(exp.visitors) + ' besökare väntas.';
      this.hud.toast(text);
      this.hud.announce(text);
      this.refreshHud();
    }

    /** Startar ett forskningsprojekt från byggnadens inforuta. */
    startProject(bid, key) {
      const b = this.sim.world.buildings.get(bid);
      if (!b) return;
      const reason = BM.Research.blocked(this.sim, b, key);
      if (reason) {
        this.sound.error();
        this.hud.toast(reason);
        this.hud.announce(reason, true);
        return;
      }
      const p = BM.Research.byId(key);
      BM.Research.start(this.sim, b, key);
      this.sound.build();
      const left = BM.Research.daysLeft(this.sim, b);
      const text = p.name + ' har startat för ' + BM.formatMoney(p.cost) + (left < Infinity ? ' och är klart om ca ' + left + ' dagar.' : '. Forskningen står still tills byggnaden får el.');
      this.hud.toast(text);
      this.hud.announce(text);
      this.refreshHud();
    }

    /** Är en byggnad eller en bil vald? */
    get hasSelection() {
      return this.selectedId != null || !!this.renderer.selectedCar;
    }

    /** Visar en bils ärende i inforutan och dess väg på kartan. */
    selectCar(car) {
      this.clearSelection();
      this.renderer.selectedCar = car;
      const info = BM.carInfo(car, this.traffic, this.sim);
      this.hud.showInfo(info.title, info.html);
      this.hud.announce(info.title + '. Resan visas i informationsrutan och på kartan.');
    }

    select(b) {
      this.previewUpgrade(null);
      this.renderer.selectedCar = null;
      this.selectedId = b.id;
      this.renderer.selectedId = b.id;
      // Den familj som spelaren följer visas först i sitt hus
      const f = this.sim.follow;
      if (f && f.x === b.x && f.y === b.y && this.famIndex[b.id] == null) this.famIndex[b.id] = f.i;
      const info = BM.buildingInfoHTML(b, this.sim, this._infoOpts(b));
      this.hud.showInfo(info.title, info.html);
      this.hud.announce(info.title + ' markerad. Informationsrutan visas.');
    }

    clearSelection() {
      this.previewUpgrade(null);
      this.selectedId = null;
      this.renderer.selectedId = null;
      this.renderer.selectedCar = null;
      this.hud.hideInfo();
    }

    confirmDemolish(id) {
      const b = this.sim.world.buildings.get(id);
      if (!b) return;
      const ruin = b.type === 'ruin';
      this.dialog
        .confirm(
          ruin ? 'Röj ruinen' : 'Riv byggnad',
          ruin ? 'Vill du röja ruinen så att marken kan bebyggas igen? Det kostar inget.' : 'Vill du riva ' + BM.buildingName(b).toLowerCase() + '? Du får tillbaka ' + BM.formatMoney(BM.refundOf(b)) + '.',
          ruin ? 'Röj' : 'Riv',
          'danger'
        )
        .then((ok) => {
          if (ok) this.tools.demolishBuilding(id);
        });
    }

    /** Högerklick / Escape. */
    deselect() {
      if (this.tools.drag) {
        this.tools.cancel();
        return;
      }
      if (this.tools.deselect()) return;
      if (this.hasSelection) {
        this.clearSelection();
        return;
      }
      if (this.hud.activeCat) {
        this.hud.activeCat = null;
        this.refreshToolbar();
      }
    }

    escape() {
      if (!document.getElementById('mapview-menu').hidden) {
        this.hud.toggleMapMenu(false);
        return;
      }
      if (!document.getElementById('day-menu').hidden) {
        this.hud.toggleDayMenu(false);
        return;
      }
      if (!document.getElementById('district-menu').hidden) {
        this.hud.toggleDistrictMenu(false);
        return;
      }
      if (this.hud.notifOpen) {
        this.toggleNotifications(false);
        return;
      }
      if (this.tools.tool || this.tools.drag || this.hasSelection || this.hud.activeCat) {
        this.deselect();
        return;
      }
      if (this.viewMode !== 'normal') this.toggleView(this.viewMode);
    }

    keyboardApply() {
      const r = this.renderer;
      if (!this.cursor) {
        const c = r.screenToTile(r.canvas.clientWidth / 2, r.canvas.clientHeight / 2);
        this.cursor = { x: BM.clamp(c.x, 0, this.sim.world.size - 1), y: BM.clamp(c.y, 0, this.sim.world.size - 1) };
        r.cursor = this.cursor;
        r.showCursor = true;
        this.announceTile(this.cursor);
        return;
      }
      r.showCursor = true;
      if (!this.tools.applyAt(this.cursor)) {
        this.inspectAt(this.cursor);
        if (this.hasSelection) this.hud.focusInfo();
      }
    }

    announceTile(t) {
      const w = this.sim.world;
      if (!w.inB(t.x, t.y)) return;
      const k = w.idx(t.x, t.y);
      const parts = ['Ruta ' + t.x + ', ' + t.y];
      const b = w.buildingAt(t.x, t.y);
      const ter = w.terrain[k];
      if (b) {
        parts.push(BM.buildingName(b));
      } else if (w.road[k]) {
        parts.push(ter === C.TERRAIN.WATER ? 'bro' : BM.ROAD_INFO[w.road[k]].name.toLowerCase());
        if (w.roadSnow[k]) parts.push('oplogad snö');
      } else if (w.farm[k]) {
        const crop = BM.Farming.cropAt(w, k);
        parts.push(crop ? 'åker, ' + crop.name.toLowerCase() : 'jordbruksmark som inte är odlad ännu');
      } else parts.push(['gräs', 'vatten', 'sand', 'skog', 'berg, här kan inget byggas'][ter]);
      const ev = this.sim.events.find((e) => (b && (e.bid === b.id || e.prod === b.id)) || (e.x === t.x && e.y === t.y));
      if (ev) parts.push('pågående händelse: ' + BM.EVENT_TYPES[ev.type].name.toLowerCase());
      if (w.powerLine[k]) parts.push('kraftledning');
      if (this.viewMode === 'pipes' && w.pipe[k]) parts.push('vattenrör');
      if (!w.isOwned(t.x, t.y)) parts.push('ej köpt mark');
      this.hud.announce(parts.join(', '));
    }

    /** Statusrapport för skärmläsare (I): datum, väder, ekonomi, invånare och pågående händelser. */
    announceStatus() {
      const sim = this.sim;
      if (!sim) return;
      const s = sim.stats;
      const parts = [sim.dateLong() + '.', 'Väder: ' + BM.Weather.label(sim.weather) + '.'];
      parts.push('Kassa ' + BM.formatMoney(sim.cash) + ', ' + BM.formatNumber(s.population) + ' invånare' + (s.population ? ', trivsel ' + Math.round(s.happiness) + ' procent' : '') + '.');
      if (s.snow && s.snow.snowy) parts.push(Math.round(s.snow.share * 100) + ' procent av vägarna har oplogad snö.');
      if (s.power.shortage) parts.push('Elbrist i elnätet.');
      if (s.water.supply > 0 && s.water.pressure < 0.9) parts.push('Vattentrycket är ' + Math.round(s.water.pressure * 100) + ' procent.');
      const evs = sim.events;
      if (!evs.length) parts.push('Inga pågående händelser.');
      else {
        const names = evs.map((e) => {
          const v = sim.fleet.forEvent(e.id);
          return BM.EVENT_TYPES[e.type].name.toLowerCase() + ' vid ruta ' + e.x + ', ' + e.y + (e.state === 'onsite' ? ' (åtgärdas på plats)' : v ? ' (' + BM.VEHICLE_KINDS[v.kind].name.toLowerCase() + ' på väg)' : ' (ingen hjälp på väg)');
        });
        parts.push(evs.length + (evs.length === 1 ? ' pågående händelse: ' : ' pågående händelser: ') + names.join('; ') + '.');
      }
      const tr = s.transit;
      if (tr && tr.lines) parts.push(tr.lines + (tr.lines === 1 ? ' busslinje' : ' busslinjer') + ' med ' + tr.buses + ' bussar.');
      const unread = sim.notifications.unreadCount();
      if (unread) parts.push(unread + ' olästa notiser, öppna med N.');
      this.hud.announce(parts.join(' '));
      this.hud.toast('Statusrapport upplästa för skärmläsare (I)');
    }

    /* ======================= Notiser ======================= */
    toggleNotifications(force) {
      const open = force != null ? force : !this.hud.notifOpen;
      if (open) this.hud.renderNotifications(this.sim.notifications);
      this.hud.toggleNotifPanel(open);
      if (open) {
        const first = document.querySelector('#notif-list .notif-item') || document.getElementById('notif-close');
        if (first) first.focus();
      } else this.renderer.canvas.focus({ preventScroll: true });
    }

    onNotify(item) {
      const sev = (BM.NOTIF_TYPES[item.type] || BM.NOTIF_TYPES.info).severity;
      // Avstängda notiser för ärenden och tidningen hamnar bara i notislistan, utan ljud
      const quiet = (item.type === 'decision' && this.settings.data.notifyDecisions === false) || (item.type === 'paper' && this.settings.data.notifyPaper === false);
      if (quiet) {
        if (this.hud.notifOpen) this.hud.renderNotifications(this.sim.notifications);
        this.refreshHud();
        return;
      }
      if (sev === 'warn' && this.settings.data.notifyWarnings === false) {
        // Avstängda varningar: ingen remsa och inget varningsljud. Varningen finns i notislistan och läses upp.
        this.hud.announce('Varning: ' + item.text);
      } else if (sev === 'warn') {
        // Är notisfliken öppen syns varningen redan överst i den
        if (!this.hud.notifOpen) this.hud.showTicker(item.text, item.icon);
        this.sound.warn();
        this.hud.announce('Varning: ' + item.text, true);
      } else {
        this.sound.notify();
        this.hud.announce(item.text);
      }
      if (this.hud.notifOpen) this.hud.renderNotifications(this.sim.notifications);
      this.refreshHud();
    }

    onNotifClick(id) {
      const it = this.sim.notifications.items.find((i) => i.id === id);
      if (!it) return;
      it.read = true;
      // Ärenden och tidningen öppnas direkt
      if (it.type === 'decision' && this.sim.mayor.pending) {
        this.hud.renderNotifications(this.sim.notifications);
        this.openDecisions();
        return;
      }
      if (it.x != null && it.y != null) {
        this.renderer.centerOnTile(it.x, it.y, true);
        this.cursor = { x: it.x, y: it.y };
        this.renderer.cursor = this.cursor;
        this.renderer.showCursor = true;
        const b = this.sim.world.buildingAt(it.x, it.y);
        if (b) this.select(b);
        this.hud.announce('Kameran visar platsen för händelsen.');
      }
      this.hud.renderNotifications(this.sim.notifications);
      const btn = document.querySelector('#notif-list [data-nid="' + id + '"]');
      if (btn) btn.focus();
      this.refreshHud();
    }

    /* ======================= Familjer ======================= */
    /** Vad som skickas med till husets inforuta: vilken familj som visas och en bil från huset. */
    _infoOpts(b) {
      const car = this.traffic.cars.find((c) => c.home.x === b.x && c.home.y === b.y && c.state !== 'inside' && !c.done);
      return { fam: this.famIndex[b.id] || 0, car: car || null };
    }

    /** Knappar i familjedelen av inforutan. */
    familyAction(action, id) {
      const b = this.selectedId != null ? this.sim.world.buildings.get(this.selectedId) : null;
      if (action === 'goto') {
        const [x, y] = id.split(',').map(Number);
        this.showPlace(x, y);
        return;
      }
      if (action === 'car') {
        const car = this.traffic.cars.find((c) => c.id === +id);
        if (car && !car.done) this.selectCar(car);
        return;
      }
      if (!b) return;
      if (action === 'fam') {
        const n = BM.Families.count(b);
        if (!n) return;
        this.famIndex[b.id] = (((this.famIndex[b.id] || 0) + +id) % n + n) % n;
        const fam = BM.Families.get(this.sim, b, this.famIndex[b.id]);
        this.refreshHud();
        if (fam) this.hud.announce(fam.name + ', hushåll ' + (fam.index + 1) + ' av ' + n + '.');
        const btn = document.querySelector('#info-body [data-action="fam"][data-id="' + id + '"]');
        if (btn) btn.focus();
      } else if (action === 'follow') {
        const fam = BM.Families.follow(this.sim, b, +id);
        if (fam) {
          const text = 'Du följer nu ' + fam.name + '. Du får en notis när något händer i familjen, och tidningen skriver om dem varje månad.';
          this.hud.toast(text);
          this.hud.announce(text);
          this.sound.notify();
        }
        this.refreshHud();
      } else if (action === 'unfollow') {
        const name = this.sim.follow ? this.sim.follow.name : 'familjen';
        BM.Families.unfollow(this.sim);
        this.hud.toast('Du följer inte längre ' + name + '.');
        this.refreshHud();
      }
    }

    /** Visar en plats på kartan och markerar byggnaden där. */
    showPlace(x, y) {
      const w = this.sim.world;
      if (!w.inB(x, y)) return;
      this.renderer.centerOnTile(x, y, true);
      this.cursor = { x: x, y: y };
      this.renderer.cursor = this.cursor;
      this.renderer.showCursor = true;
      const b = w.buildingAt(x, y);
      if (b) this.select(b);
      this.hud.announce('Kameran visar platsen' + (b ? ': ' + BM.buildingName(b) : '') + '.');
    }

    /* ======================= Beslut och lokaltidningen ======================= */
    openDecisions() {
      if (!this.sim) return;
      if (this.dialog.isOpen) this.dialog.close(null);
      const st = this.sim.mayor;
      this.hud.announce(st.pending ? 'Borgmästarens beslut. Ett ärende väntar på svar.' : 'Borgmästarens beslut.');
      this.decisionsView.open();
    }

    /**
     * Ett nytt ärende har kommit. Så att det inte blir för många notiser:
     * - stadens första ärende visas alltid i ett eget fönster, och spelet pausas
     * - under valåret visas valårets första ärende i ett eget fönster, sedan högst var tredje månad. Övriga blir ett notiskort.
     * - andra år glider ärendet in som ett notiskort högst var tredje månad. Däremellan gungar bara Beslut-knappen,
     *   som visar "Nytt ärende!" tills ärendet är besvarat.
     */
    onDecision(first) {
      const sim = this.sim;
      const D = BM.Decisions;
      const p = D.pendingView(sim);
      if (!p) return;
      // Avstängda ärendenotiser: inga fönster eller kort. Beslut-knappen visar ändå att ett ärende väntar.
      if (this.settings.data.notifyDecisions === false) return;
      const now = sim.date.year * 12 + sim.date.month;
      const due = (at) => at == null || now - at >= 3;
      if (first) {
        this._decBigAt = now;
        this._decBigYear = sim.date.year;
        this.showDecisionPopup(true);
        return;
      }
      const valar = D.electionYear(sim);
      if (valar && (this._decBigYear !== sim.date.year || due(this._decBigAt))) {
        this._decBigAt = now;
        this._decBigYear = sim.date.year;
        this.showDecisionPopup(false);
        return;
      }
      if (!valar && !due(this._decCardAt)) {
        this.hud.nudge('btn-decprogress');
        return;
      }
      if (!valar) this._decCardAt = now;
      let text = p.text;
      if (text.length > 150) text = text.slice(0, text.lastIndexOf(' ', 147)) + ' …';
      this.hud.popCard({
        kind: 'decision',
        icon: p.icon,
        kicker: 'Nytt ärende' + (p.from ? ' från ' + p.from : ''),
        title: p.title,
        text: text + ' Svara inom ' + p.left + (p.left === 1 ? ' månad.' : ' månader.'),
        go: 'Svara (F)',
        onGo: () => this.openDecisions(),
        mute: 'notifyDecisions',
        muteLabel: 'Visa inte ärendenotiser',
        onMute: () => this.muteNotices('notifyDecisions'),
        nudge: 'btn-decprogress',
        seconds: 9
      });
    }

    /** Beslutsfönstret som popup: pausar spelet och förklarar besluten (första gången) eller valåret. */
    showDecisionPopup(first) {
      const sim = this.sim;
      const D = BM.Decisions;
      const wasPaused = this._autoPause();
      let lead;
      let title;
      if (first) {
        title = 'Ditt första ärende!';
        lead =
          '<p><strong>Invånare, företag och föreningar vänder sig nu till dig som borgmästare.</strong> Välj ett av svaren nedan. Besluten påverkar stadens ekonomi och trivsel, och ditt förtroende inför valet.</p>' +
          '<p>Nästa gång kommer ärendena som en notis. Du hittar dem alltid under <strong>Beslut (F)</strong>, där mätaren visar ditt förtroende. Svarar du inte inom några månader avgörs ärendet av sig självt.</p>';
      } else {
        const el = D.nextElection(sim);
        title = 'Valår – nytt ärende!';
        lead =
          '<p><strong>Det är valår i ' + BM.esc(sim.cityName) + '.</strong> Valet hålls i september, om ' + el.months + (el.months === 1 ? ' månad' : ' månader') + '. Ditt förtroende är nu <strong>' + Math.round(sim.mayor.trust) + ' %</strong>, och du behöver minst 50 % av rösterna för att bli omvald.</p>' +
          '<p>Under valåret kommer ärendena tätare. Tänk på hur invånarna tar emot dina svar.</p>';
      }
      this.hud.announce(title + ' Spelet är pausat.');
      // Knappen i fönstret stänger av ärendenotiserna, och fönstret stängs som vanligt efteråt
      const onMute = () => {
        this.muteNotices('notifyDecisions');
      };
      this.decisionsView.open({ lead: lead, leadCls: first ? '' : 'valar', leadIcon: first ? 'gavel' : 'ballot', title: title, later: true, onMute: onMute }).then(() => {
        if (!wasPaused && sim === this.sim && sim.paused) this.togglePause();
      });
    }

    /** Stänger av notiserna för nya ärenden (notifyDecisions) eller tidningen (notifyPaper). Slås på igen under Inställningar. */
    muteNotices(key) {
      this.settings.set(key, false);
      const text = (key === 'notifyPaper' ? 'Notiserna om lokaltidningen' : key === 'notifyWarnings' ? 'Varningarna överst på skärmen' : 'Notiserna om nya ärenden') + ' är avstängda. Du kan slå på dem igen under Inställningar.';
      this.hud.toast(text);
      this.hud.announce(text);
    }

    /** Svarar på ärendet i beslutsfönstret. */
    decide(i) {
      const sim = this.sim;
      const res = BM.Decisions.choose(sim, i);
      if (this.dialog.isOpen) this.dialog.close(null);
      if (!res) return;
      this.sound.build();
      const text = 'Beslut: ' + res.label + '. ' + sim.cityName + '-borna får läsa om det i tidningen.';
      this.hud.toast(text);
      this.hud.announce(text);
      this.refreshHud();
    }

    openPaper() {
      if (!this.sim) return;
      if (this.dialog.isOpen) this.dialog.close(null);
      this.hud.announce(BM.Newspaper.title(this.sim) + ' är öppen.');
      this.paperView.open();
    }

    /** Valet är avgjort: spelet pausas och resultatet visas. */
    showElection(res) {
      const sim = this.sim;
      const wasPaused = this._autoPause();
      const esc = BM.esc;
      let html = '<div class="ms-reached election ' + (res.won ? 'won' : 'lost') + '"><p class="ms-reached-lead">' + BM.iconImg('ballot', '', 3) + '<span>';
      html += res.won ? 'Grattis! Du har blivit omvald som borgmästare i ' + esc(sim.cityName) + ' med <strong>' + res.share + ' %</strong> av rösterna.' : 'Oppositionen vann valet. Du fick <strong>' + res.share + ' %</strong> av rösterna.';
      html += '</span></p><div class="vote-bar" role="img" aria-label="Du fick ' + res.share + ' procent av rösterna"><span style="width:' + res.share + '%"></span><em>50 %</em></div><ul class="ms-perks">';
      if (res.won) {
        html += '<li>' + BM.iconImg('money') + '<span>Statsbidrag <strong class="gold">' + BM.formatMoney(res.grant || 0) + '</strong> har betalats ut.</span></li>';
        html += '<li>' + BM.iconImg('smile') + '<span>Valvakan höjer trivseln i fyra månader. Mandatperiod ' + sim.mayor.term + ' börjar nu.</span></li>';
      } else {
        html += '<li>' + BM.iconImg('coin') + '<span>Du sitter kvar som borgmästare, men i minoritet. Oppositionen sänker skatteuttaget, så skatteintäkterna blir 6 % lägre i ett år.</span></li>';
        html += '<li>' + BM.iconImg('ballot') + '<span>Bygg upp förtroendet igen till nästa val: håll dina löften, svara på ärendena och se till att invånarna trivs.</span></li>';
      }
      html += '</ul><p class="muted">Spelet är pausat medan du läser.</p></div>';
      this.hud.announce((res.won ? 'Du blev omvald med ' : 'Oppositionen vann valet. Du fick ') + res.share + ' procent av rösterna. Spelet är pausat.');
      this.dialog.open({ title: res.won ? 'Omvald!' : 'Valförlust', html: html, wide: true, actions: [{ label: 'Fortsätt spela', kind: 'primary', value: 'play' }] }).then((r) => {
        if (r === 'play' && !wasPaused && sim === this.sim && sim.paused) this.togglePause();
      });
    }

    /* ======================= Ekonomi ======================= */
    openEconomy() {
      this.budget.open('overview');
    }

    /** Skatter eller avgifter har ändrats: räkna om täckning (radie påverkas) och uppdatera HUD. */
    onTaxesChanged() {
      this.sim.refreshServices();
      this.sim.updateDemand();
      this.sim.updateForecast();
      this.refreshHud();
    }

    /* ======================= Autopaus, spelguide och onboarding ======================= */
    /** Pausar spelet inför en popup. Returnerar om det redan var pausat. */
    _autoPause() {
      const was = this.sim.paused;
      if (!was) {
        this.sim.paused = true;
        this.hud.setPaused(true);
        this.sound.toggle(false);
      }
      return was;
    }

    openGuide() {
      const sim = this.sim;
      const wasPaused = this._autoPause();
      this.hud.announce('Spelguiden är öppen. Spelet är pausat.');
      this.guide.open().then(() => {
        if (!wasPaused && sim === this.sim && sim.paused) this.togglePause();
      });
    }

    /**
     * Första gången en händelse inträffar: spelet pausas och en popup förklarar den
     * och visar var rätt byggnad (eller lånen) finns. Spelaren väljer själv om den ska byggas.
     */
    showOnboarding(o) {
      const sim = this.sim;
      const O = BM.ONBOARDING[o.key];
      const esc = BM.esc;
      const wasPaused = this._autoPause();
      if (o.x != null) this.renderer.centerOnTile(o.x, o.y, true);
      let html = '<div class="ms-reached onboarding"><div class="ob-lead">' + BM.iconImg(O.icon, '', 4) + '<div>' + O.text.map((t) => '<p>' + esc(t) + '</p>').join('') + '</div></div>';
      const arrow = '<span class="ob-arrow" aria-hidden="true">➜</span>';
      if (O.tool) {
        const def = BM.BUILDINGS[O.tool];
        const cat = BM.CATEGORIES.find((c) => c.tools.indexOf(O.tool) >= 0);
        const step = (icon, label) => '<span class="ob-step"><img src="' + this.app.sprites.toolIcon(icon) + '" alt="" aria-hidden="true"><span>' + esc(label) + '</span></span>';
        const key = BM.serviceFocusKey(O.tool);
        let have = 0;
        for (const b of sim.world.buildings.values()) if (BM.serviceFocusKey(b.type) === key) have++;
        html += '<h3 class="ms-sub">Här hittar du ' + esc(O.label) + '</h3><div class="ob-path"><span class="ob-step text">Byggmenyn</span>' + arrow + step(cat.icon, cat.label) + arrow + step(O.tool, def.name) + '</div>';
        html += have
          ? '<p class="ok">' + BM.iconImg('check') + ' Staden har redan ' + (have === 1 ? 'en sådan byggnad' : have + ' sådana byggnader') + '. Kontrollera att räckvidden når hela staden.</p>'
          : '<p>Staden saknar en sådan byggnad. ' + esc(def.name) + ' kostar ' + BM.formatMoney(def.cost) + '. Du bestämmer själv om och när du vill bygga.</p>';
      } else {
        html += '<h3 class="ms-sub">Här hittar du lånen</h3><div class="ob-path"><span class="ob-step text">Budget (B)</span>' + arrow + '<span class="ob-step text">Fliken Lån</span></div>';
        html += '<p>Upplåst nu: ' + BM.LOANS.filter((l) => BM.Loans.isUnlocked(sim, l.id)).map((l) => '<strong>' + esc(l.name) + '</strong> (' + BM.formatMoney(l.amount) + ')').join(', ') + '. Du bestämmer själv om du vill låna.</p>';
      }
      html += '<p class="muted">Spelet är pausat medan du läser. Den här förklaringen visas bara en gång.</p></div>';
      this.hud.announce(O.title + ' Spelet är pausat.');
      this.dialog
        .open({
          title: O.title,
          html: html,
          wide: true,
          actions: [
            { label: (O.tool ? 'Visa i byggmenyn' : 'Öppna lånen') + ' ➜', value: 'show' },
            { label: 'Fortsätt spela', kind: 'primary', value: 'play' }
          ]
        })
        .then((res) => {
          if (sim !== this.sim) return;
          if (res === 'play') {
            if (!wasPaused && sim.paused) this.togglePause();
          } else if (res === 'show') {
            if (O.tool) this.showInMenu(O.tool);
            else this.budget.open(O.tab, { point: true });
          } else this.hud.announce('Spelet är fortfarande pausat. Tryck mellanslag för att fortsätta.');
        });
    }

    /** Visar var en byggnad finns i byggmenyn med en pil. Byggnaden väljs inte. */
    showInMenu(toolId) {
      if (this.tools.tool) this.tools.select(null);
      if (this.viewMode !== 'normal') this.setView('normal');
      this.hud.pointAtTool(toolId);
      this.refreshToolbar();
      this.hud.focusPointer();
      const cat = BM.CATEGORIES.find((c) => c.tools.indexOf(toolId) >= 0);
      const text = BM.BUILDINGS[toolId].name + ' finns under ' + cat.label + '.';
      const paused = this.sim.paused ? ' Spelet är pausat. Fortsätt med pausknappen i toppraden.' : '';
      this.hud.setToolInfo('<strong>' + BM.esc(text) + '</strong><span class="muted">' + paused + '</span>');
      this.hud.announce(text + ' Knappen har fokus.' + paused);
    }

    /* ======================= Milstolpar ======================= */
    /** Popup när en milstolpe nås: spelet pausas och nyheterna presenteras. */
    showMilestoneReached(m) {
      const sim = this.sim;
      const wasPaused = this._autoPause();
      const esc = BM.esc;
      let html = '<div class="ms-reached">';
      html += '<p class="ms-reached-lead">' + BM.iconImg('star', '', 3) + '<span>' + esc(sim.cityName) + ' har nått milstolpen <strong>' + esc(m.name) + '</strong>!</span></p>';
      html += '<ul class="ms-perks">';
      html += '<li>' + BM.iconImg('money') + '<span>Statsbidrag <strong class="gold">' + BM.formatMoney(m.grant) + '</strong> har betalats ut.</span></li>';
      const owned = sim.world.ownedCount();
      html += '<li>' + BM.iconImg('land') + '<span>Du får nu äga upp till <strong>' + m.sectors + '</strong> marksektorer – du äger ' + owned + '.' + (owned < m.sectors ? ' <strong class="gold">' + (m.sectors - owned) + ' ny' + (m.sectors - owned > 1 ? 'a' : '') + ' sektor' + (m.sectors - owned > 1 ? 'er' : '') + ' kan köpas!</strong>' : '') + '</span></li>';
      html += '</ul>';
      const sc = BM.MILESTONE_SCENARIOS[m.id] || [];
      if (sc.length) {
        html += '<h3 class="ms-sub">Det här händer nu i staden</h3><ul class="ms-perks">';
        html += sc.map((s) => '<li>' + BM.iconImg(s[0]) + '<span>' + esc(s[1]) + '</span></li>').join('');
        html += '</ul>';
      }
      if (m.unlocks.length) {
        html += '<h3 class="ms-sub">Nya byggnader</h3>';
        html += '<ul class="ms-buildings next">' + m.unlocks.map((t) => '<li><img src="' + this.app.sprites.toolIcon(t) + '" alt="" aria-hidden="true"><span>' + esc(BM.BUILDINGS[t].name) + '</span></li>').join('') + '</ul>';
      }
      if (m.features && m.features.length) {
        html += '<h3 class="ms-sub">Nya funktioner</h3>';
        html += this._featureTiles(m.features, true);
      }
      html += '<p class="muted">Spelet är pausat medan du läser.</p></div>';
      this.hud.announce('Ny milstolpe: ' + m.name + '. Spelet är pausat.');
      this.dialog
        .open({
          title: 'Ny milstolpe: ' + m.name + '!',
          html: html,
          wide: true,
          actions: [
            { label: 'Visa alla milstolpar', value: 'all' },
            ...(owned < m.sectors ? [{ label: 'Köp mark', value: 'land' }] : []),
            { label: 'Fortsätt spela', kind: 'primary', value: 'play' }
          ]
        })
        .then((res) => {
          if (res === 'land' && sim === this.sim) {
            if (!wasPaused && sim.paused) this.togglePause();
            this.openBuyLand();
          } else if (res === 'play' && !wasPaused && sim === this.sim && sim.paused) this.togglePause();
          else if (res === 'all') this.openMilestones();
          else if (sim === this.sim) this.hud.announce('Spelet är fortfarande pausat. Tryck mellanslag för att fortsätta.');
        });
    }

    /** Rutor för upplåsta funktioner, i samma stil som byggnaderna. */
    _featureTiles(features, next) {
      return (
        '<ul class="ms-buildings' + (next ? ' next' : '') + '">' +
        features
          .map((f) => {
            const F = BM.FEATURES[f];
            return '<li class="feature" title="' + BM.esc(F.desc) + '"><img src="' + this.app.sprites.toolIcon(F.icon) + '" alt="" aria-hidden="true"><span>' + BM.esc(F.name) + '</span><small>Funktion</small></li>';
          })
          .join('') +
        '</ul>'
      );
    }

    openMilestones() {
      const sim = this.sim;
      this.hud.setMilestoneBadge(false);
      const reached = sim.milestones.length;
      let html = '<p class="muted">Milstolpar nås genom invånarantal, utbildningsnivå och ekonomi. Varje milstolpe ger statsbidrag, låser upp nya byggnader och rätten att köpa mer mark.</p><ol class="milestones">';
      BM.MILESTONES.forEach((m, i) => {
        const done = i < reached;
        const current = i === reached;
        const prog = BM.Milestones.progress(sim, m);
        html += '<li class="ms ' + (done ? 'done' : current ? 'current' : 'future') + '">';
        html += '<div class="ms-head">' + BM.iconImg(done ? 'star' : 'lock') + '<strong>' + BM.esc(m.name) + '</strong><span class="muted">' + (done ? 'Uppnådd' : current ? 'Nästa mål' : 'Kommande') + '</span></div>';
        if (!done) {
          html += '<div class="ms-reqs">' + prog.map((p) => '<div class="irow"><span class="ik">' + BM.esc(p.label) + '</span><span class="iv"><span class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(p.frac * 100) + '"><span style="width:' + Math.round(p.frac * 100) + '%" class="' + (p.ok ? 'good' : 'mid') + '"></span></span> ' + (p.ok ? '<span class="ok">✓</span>' : Math.round(p.frac * 100) + ' %') + '</span></div>').join('') + '</div>';
        }
        const items = BM.Milestones.unlockItems(m);
        html += '<p class="ms-unlocks">Statsbidrag ' + BM.formatMoney(m.grant) + ' · upp till ' + m.sectors + ' marksektorer' + (items.length ? ' · ' + (done ? 'låste upp' : 'låser upp') + ':' : '') + '</p>';
        if (items.length) {
          // Byggnaderna som låses upp, med bild
          html += '<ul class="ms-buildings' + (current ? ' next' : '') + '">' + items.map((it) => '<li' + (it.feature ? ' class="feature"' : '') + '><img src="' + this.app.sprites.toolIcon(it.icon) + '" alt="" aria-hidden="true"><span>' + BM.esc(it.name) + '</span>' + (it.feature ? '<small>Funktion</small>' : '') + '</li>').join('') + '</ul>';
        }
        html += '</li>';
      });
      html += '</ol>';
      if (sim.mayorHouse.unlocked) html += '<p>' + (sim.world.uniques.mayor ? '<span class="ok">Borgmästarens hus är byggt.</span>' : '<span class="gold">Borgmästarens hus väntar på dig under Stadsbyggnader – helt gratis!</span>') + '</p>';
      this.dialog.open({ title: 'Milstolpar – ' + sim.cityName, html: html, wide: true, actions: [{ label: 'Stäng', kind: 'primary' }] });
    }

    /* ======================= Stadsdelar ======================= */
    /** Stadsdelar låses upp vid Småstad. Visar ett meddelande och returnerar false om de är låsta. */
    districtsUnlocked(silent) {
      if (BM.Milestones.featureUnlocked(this.sim, 'districts')) return true;
      if (!silent) {
        const t = BM.Milestones.featureLockText('districts');
        this.sound.error();
        this.hud.toast(t);
        this.hud.announce(t, true);
      }
      return false;
    }

    createDistrict(selectTool) {
      if (!this.districtsUnlocked()) return null;
      const d = this.sim.createDistrict();
      if (!d) {
        this.hud.toast('Max ' + C.MAX_DISTRICTS + ' stadsdelar.');
        return null;
      }
      this.hud.announce('Ny stadsdel: ' + d.name + '. Måla ut den på kartan.');
      if (selectTool) {
        this.hud.activeCat = 'zones';
        if (this.tools.tool !== 'district') this.tools.select('district');
        else this.hud.setToolInfo(this.tools.toolInfoHTML());
      }
      this.refreshToolbar();
      return d;
    }

    paintDistrict(id) {
      this.sim.activeDistrict = id;
      this.hud.activeCat = 'zones';
      if (this.tools.tool !== 'district') this.tools.select('district');
      this.hud.setToolInfo(this.tools.toolInfoHTML());
      this.refreshToolbar();
    }

    toggleDistrictView() {
      if (!this.districtView && !this.districtsUnlocked()) return;
      const on = !this.districtView;
      // Stadsdelarna visas ensamma: underjordisk vy, el-vyn och kartvyerna stängs
      const closed = on && this.viewMode !== 'normal';
      if (closed) {
        if (this.tools.tool === 'pipe') this.tools.select(null);
        this.setView('normal');
        this.hud.toggleMapMenu(false);
      }
      this._setDistrictView(on);
      this.hud.announce(on ? 'Stadsdelar visas på kartan' + (closed ? '. Den andra vyn stängdes.' : '.') : 'Stadsdelar dolda.');
    }

    _setDistrictView(on) {
      this.districtView = on;
      this.renderer.showDistricts = on || !!(this.tools.tool && BM.TOOLS[this.tools.tool].district);
      this.hud.setDistrictView(on);
    }

    /** Stadsdelarna till listan under knappen Stadsdelar. */
    districtList() {
      const sim = this.sim;
      if (!BM.Milestones.featureUnlocked(sim, 'districts')) return { locked: true, list: [] };
      return {
        locked: false,
        canAdd: sim.districts.length < C.MAX_DISTRICTS,
        list: sim.districts.map((d) => ({ id: d.id, name: d.name, color: d.color, profile: BM.districtPlan(d).name, tiles: sim.districtTileCount(d.id), own: !!d.taxOverride }))
      };
    }

    /** Mitten av en stadsdel: den ruta i stadsdelen som ligger närmast tyngdpunkten. */
    _districtCenter(id) {
      const w = this.sim.world;
      const tiles = [];
      let sx = 0;
      let sy = 0;
      for (let i = 0; i < w.n; i++) {
        if (w.zone[i] !== id) continue;
        const t = { x: i % w.size, y: (i / w.size) | 0 };
        tiles.push(t);
        sx += t.x;
        sy += t.y;
      }
      if (!tiles.length) return null;
      const cx = sx / tiles.length;
      const cy = sy / tiles.length;
      let best = tiles[0];
      let bd = Infinity;
      for (const t of tiles) {
        const d = (t.x - cx) * (t.x - cx) + (t.y - cy) * (t.y - cy);
        if (d < bd) {
          bd = d;
          best = t;
        }
      }
      return best;
    }

    /** Från listan: visa stadsdelen på kartan och öppna dess regler. */
    openDistrict(id) {
      const d = this.sim.districtById(id);
      if (!d || !this.districtsUnlocked()) return;
      if (!this.districtView) this.toggleDistrictView();
      const c = this._districtCenter(id);
      if (c) this.renderer.centerOnTile(c.x, c.y, true);
      this.budget.open('districts', { district: id });
    }

    /* ======================= Sparande ======================= */
    snapshot() {
      const cam = this.renderer.cam;
      return this.sim.serialize({
        sound: Object.assign({}, this.settings.data.sound),
        camera: { x: Math.round(cam.x), y: Math.round(cam.y), zoom: cam.tz }
      });
    }

    save(manual, silent) {
      if (!this.sim || this.slot < 0) return false;
      const data = this.snapshot();
      const res = BM.SaveManager.saveToSlot(this.slot, data);
      this.autosaveTimer = 0;
      if (!res.ok) {
        if (manual) this.dialog.alert('Kunde inte spara', res.error);
        else this.hud.toast('Autosparning misslyckades – exportera staden som .json!');
        return false;
      }
      if (manual) {
        this.sound.save();
        this.hud.toast('Staden ' + this.sim.cityName + ' har sparats (plats ' + (this.slot + 1) + ').');
        this.hud.announce('Staden har sparats.');
      } else if (!silent) this.hud.toast('Autosparat');
      return true;
    }

    exportCurrent() {
      if (!this.sim) return;
      BM.SaveManager.exportFile(this.snapshot());
    }

    exitPrompt() {
      this.dialog
        .open({
          title: 'Avsluta till huvudmenyn',
          text: 'Vill du spara ' + this.sim.cityName + ' innan du går till huvudmenyn?',
          actions: [
            { label: 'Avbryt', value: 'cancel' },
            { label: 'Exportera .json', value: 'export', close: false, onClick: () => this.exportCurrent() },
            { label: 'Avsluta utan att spara', value: 'nosave', kind: 'danger' },
            { label: 'Spara och avsluta', value: 'save', kind: 'primary' }
          ]
        })
        .then((r) => {
          if (r === 'save') {
            if (this.save(false, true)) this.app.toMenu();
          } else if (r === 'nosave') this.app.toMenu();
        });
    }
  }

  BM.GameController = GameController;
})();
