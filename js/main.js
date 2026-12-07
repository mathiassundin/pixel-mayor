/* Borgmästaren – uppstart, huvudloop och inställningar */
(function () {
  'use strict';
  const BM = window.BM;

  const app = {
    state: 'boot',
    settings: BM.Settings,

    boot() {
      this.settings.load();
      this.applyVisualSettings();
      this.settings.watchSystem(() => this.applyVisualSettings());

      // Generera all pixel art en gång
      BM.SpriteCache.build();
      this.sprites = BM.SpriteCache;

      this.sound = new BM.SoundView(this.settings);
      this.dialog = new BM.DialogView();
      this.renderer = new BM.MapRenderer(document.getElementById('game-canvas'), this.sprites);
      this.hud = new BM.HudView(this.sprites);
      this.menuView = new BM.MenuView(this.sprites);
      this.game = new BM.GameController(this);
      this.menu = new BM.MenuController(this);
      this.game.init();
      this.menu.init();
      this.applyVisualSettings();

      // Ljudmotorn låses upp vid första interaktion
      const unlock = () => this.sound.unlock();
      window.addEventListener('pointerdown', unlock, true);
      window.addEventListener('keydown', unlock, true);
      // Klickljud för alla knappar
      document.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('button')) this.sound.click();
      });
      // Bilder och kartan går inte att dra ut ur spelet (texten är omarkerbar via CSS)
      document.addEventListener('dragstart', (e) => {
        if (!e.target.closest || !e.target.closest('input, textarea')) e.preventDefault();
      });
      window.addEventListener('resize', () => this.renderer.resize());
      if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.renderer.resize());
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.state === 'game') this.game.save(false, true);
      });
      window.addEventListener('beforeunload', () => {
        if (this.state === 'game') this.game.save(false, true);
      });

      document.getElementById('loading').hidden = true;
      BM.reportError = (e, where) => this.reportError(e, where);
      document.getElementById('error-close').addEventListener('click', () => (document.getElementById('error-banner').hidden = true));
      this.toMenu();
      let last = performance.now();
      const loop = (now) => {
        // Nästa bildruta beställs först, så att ett fel i en bildruta aldrig stoppar spelet
        requestAnimationFrame(loop);
        const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
        last = now;
        try {
          this.renderer.resize();
          if (this.state === 'game') this.game.frame(dt);
          else if (this.state === 'menu') this.menu.frame(dt);
        } catch (e) {
          this.reportError(e, this.state === 'game' ? 'spelets bildruta' : 'menyns bildruta');
        }
      };
      requestAnimationFrame(loop);
    },

    /**
     * Ett fel i spelet: skrivs i konsolen och visas en gång i en ruta, så att testare kan rapportera det.
     * Spelet fortsätter. Samma fel visas bara en gång.
     */
    reportError(e, where) {
      const msg = (e && e.message) || String(e);
      const at = e && e.stack ? (String(e.stack).split(/\r?\n/).find((l) => /\.js:\d+/.test(l)) || '').trim().replace(/^at\s+/, '') : '';
      const key = where + '|' + msg;
      this._errors = this._errors || new Set();
      if (this._errors.has(key)) return;
      this._errors.add(key);
      console.error('Borgmästaren – fel vid ' + where + ':', e);
      const file = at.replace(/^.*\/(js\/[^)]+)\)?$/, '$1');
      document.getElementById('error-text').textContent = 'Fel vid ' + where + ': ' + msg + (file ? ' (' + file + ')' : '') + '.';
      document.getElementById('error-banner').hidden = false;
    },

    applyVisualSettings() {
      const d = this.settings.data;
      document.body.classList.toggle('hc', !!d.highContrast);
      document.body.classList.toggle('rm', !!d.reducedMotion);
      document.body.classList.toggle('lt', !!d.largeText);
      if (this.renderer) {
        // Högkontrast byter vägar och vatten i markcachen
        if (this.renderer.highContrast !== !!d.highContrast) {
          this.renderer.highContrast = !!d.highContrast;
          this.renderer.invalidateAll();
        }
        this.renderer.reducedMotion = !!d.reducedMotion;
        this.renderer.showGrid = !!d.showGrid;
        this.renderer.showWeather = d.showWeather !== false;
      }
      if (this.sound) this.sound.applySettings();
      if (this.hud && this.hud.setSoundState) this.hud.setSoundState(d.sound.muted);
    },

    toMenu() {
      this.game.stop();
      this.state = 'menu';
      // En ny version har installerats medan spelet var igång: den laddas nu, när staden redan är sparad
      if (BM.Pwa && BM.Pwa.reloadIfReady()) return;
      this.menu.show();
    },

    startGame(fn) {
      this.state = 'game';
      fn();
    },

    openSettings() {
      const d = this.settings.data;
      const node = document.createElement('div');
      node.className = 'settings';
      node.innerHTML =
        '<fieldset><legend>Ljud</legend>' +
        '<label class="check"><input type="checkbox" id="set-muted"' + (d.sound.muted ? ' checked' : '') + '> Stäng av allt ljud (M)</label>' +
        '<label for="set-sfx">Ljudeffekter <output id="out-sfx">' + Math.round(d.sound.sfxVolume * 100) + ' %</output></label>' +
        '<input type="range" id="set-sfx" min="0" max="100" step="5" value="' + Math.round(d.sound.sfxVolume * 100) + '">' +
        '<label for="set-music">Bakgrundsljud <output id="out-music">' + Math.round(d.sound.musicVolume * 100) + ' %</output></label>' +
        '<input type="range" id="set-music" min="0" max="100" step="5" value="' + Math.round(d.sound.musicVolume * 100) + '">' +
        '</fieldset>' +
        '<fieldset><legend>Tillgänglighet & visning</legend>' +
        '<label class="check"><input type="checkbox" id="set-hc"' + (d.highContrast ? ' checked' : '') + '> Högkontrastläge</label>' +
        '<label class="check"><input type="checkbox" id="set-rm"' + (d.reducedMotion ? ' checked' : '') + '> Reducerade animationer</label>' +
        '<label class="check"><input type="checkbox" id="set-grid"' + (d.showGrid ? ' checked' : '') + '> Visa rutnät på kartan</label>' +
        '<label class="check"><input type="checkbox" id="set-weather"' + (d.showWeather !== false ? ' checked' : '') + '> Visa regn och snöfall på kartan</label>' +
        '<label class="check"><input type="checkbox" id="set-lt"' + (d.largeText ? ' checked' : '') + '> Större text i menyer och paneler</label>' +
        '</fieldset>' +
        '<fieldset><legend>Notiser i spelet</legend>' +
        '<label class="check"><input type="checkbox" id="set-ndec"' + (d.notifyDecisions !== false ? ' checked' : '') + '> Visa notiser om nya ärenden (borgmästarens beslut)</label>' +
        '<p class="muted small">Utan notiser ser du nya ärenden på knappen Beslut (F). Ärenden som inte besvaras avgörs av sig själva efter några månader.</p>' +
        '<label class="check"><input type="checkbox" id="set-npaper"' + (d.notifyPaper !== false ? ' checked' : '') + '> Visa notiser när lokaltidningen kommer ut</label>' +
        '<p class="muted small">Utan notiser visar tidningsknappen (P) fortfarande när ett nytt nummer finns.</p>' +
        '<label class="check"><input type="checkbox" id="set-nwarn"' + (d.notifyWarnings !== false ? ' checked' : '') + '> Visa varningar överst på skärmen (bränder, elbrist, snö med mera)</label>' +
        '<p class="muted small">Utan varningsremsan hamnar varningarna ändå i notislistan (N), och skärmläsare får dem upplästa.</p>' +
        '</fieldset>' +
        '<fieldset><legend>Skärmläsare och tangentbord</legend>' +
        '<label class="check"><input type="checkbox" id="set-av"' + (d.announceVehicles !== false ? ' checked' : '') + '> Läs upp utryckningar och åtgärdade händelser (skärmläsare)</label>' +
        '<label class="check"><input type="checkbox" id="set-keys"' + (d.singleKeys !== false ? ' checked' : '') + '> Kortkommandon med en tangent även när fokus är utanför kartan</label>' +
        '<p class="muted small">Utan bocken fungerar bokstavs- och siffertangenterna bara när spelkartan har fokus.</p>' +
        '</fieldset>' +
        '<details class="shortcuts"><summary>Kortkommandon</summary><dl>' +
        '<dt>W A S D / piltangenter</dt><dd>Panorera kartan</dd>' +
        '<dt>Skift + W A S D / pilar</dt><dd>Flytta markören en ruta</dd>' +
        '<dt>Enter</dt><dd>Bygg med valt verktyg / inspektera rutan</dd>' +
        '<dt>Mellanslag</dt><dd>Pausa / starta</dd>' +
        '<dt>1, 2, 3</dt><dd>Hastighet 1x, 2x, 3x</dd>' +
        '<dt>V</dt><dd>Underjordisk vy (rör)</dd>' +
        '<dt>E</dt><dd>El-vy</dd>' +
        '<dt>X / Delete</dt><dd>Bulldozer</dd>' +
        '<dt>N</dt><dd>Notiser</dd>' +
        '<dt>B</dt><dd>Budget, skatter och avgifter</dd>' +
        '<dt>K</dt><dd>Milstolpar</dd>' +
        '<dt>Z</dt><dd>Visa stadsdelar</dd>' +
        '<dt>T / U / R</dt><dd>Kartvyer: trivsel, utsläpp och brottslighet</dd>' +
        '<dt>F</dt><dd>Borgmästarens beslut</dd>' +
        '<dt>P</dt><dd>Lokaltidningen</dd>' +
        '<dt>Ctrl + Z</dt><dd>Ångra det senaste bygget</dd>' +
        '<dt>I</dt><dd>Statusrapport (stad, väder och händelser) för skärmläsare</dd>' +
        '<dt>L</dt><dd>Köp mark</dd>' +
        '<dt>H eller ?</dt><dd>Spelguide</dd>' +
        '<dt>M</dt><dd>Ljud av/på</dd>' +
        '<dt>+ / −, scrollhjul, nyp</dt><dd>Zooma</dd>' +
        '<dt>Högerklick / Esc</dt><dd>Avmarkera</dd>' +
        '<dt>Ctrl + S</dt><dd>Spara</dd>' +
        '</dl></details>';
      const s = this.settings;
      node.addEventListener('input', (e) => {
        const id = e.target.id;
        if (id === 'set-sfx') {
          s.setSound('sfxVolume', e.target.value / 100);
          node.querySelector('#out-sfx').textContent = e.target.value + ' %';
        } else if (id === 'set-music') {
          s.setSound('musicVolume', e.target.value / 100);
          node.querySelector('#out-music').textContent = e.target.value + ' %';
        }
        this.applyVisualSettings();
      });
      node.addEventListener('change', (e) => {
        const id = e.target.id;
        if (id === 'set-muted') s.setSound('muted', e.target.checked);
        else if (id === 'set-hc') s.set('highContrast', e.target.checked);
        else if (id === 'set-rm') s.set('reducedMotion', e.target.checked);
        else if (id === 'set-grid') s.set('showGrid', e.target.checked);
        else if (id === 'set-weather') s.set('showWeather', e.target.checked);
        else if (id === 'set-lt') s.set('largeText', e.target.checked);
        else if (id === 'set-av') s.set('announceVehicles', e.target.checked);
        else if (id === 'set-ndec') s.set('notifyDecisions', e.target.checked);
        else if (id === 'set-npaper') s.set('notifyPaper', e.target.checked);
        else if (id === 'set-nwarn') s.set('notifyWarnings', e.target.checked);
        else if (id === 'set-keys') s.set('singleKeys', e.target.checked);
        else return;
        this.applyVisualSettings();
        this.sound.click();
      });
      // Varje bock visar också i text om inställningen är på eller av
      const mark = (input) => {
        const tag = input.parentElement.querySelector('.set-state');
        tag.textContent = input.checked ? 'På' : 'Av';
        tag.className = 'set-state ' + (input.checked ? 'on' : 'off');
      };
      for (const input of node.querySelectorAll('label.check input[type=checkbox]')) {
        const tag = document.createElement('span');
        tag.setAttribute('aria-hidden', 'true');
        input.parentElement.appendChild(tag);
        tag.className = 'set-state';
        mark(input);
        input.addEventListener('change', () => mark(input));
      }
      this.dialog.open({ title: 'Inställningar', node: node, actions: [{ label: 'Klar', kind: 'primary' }], initialFocus: '#set-muted' });
    }
  };

  BM.app = app;

  function start() {
    try {
      app.boot();
    } catch (e) {
      const l = document.getElementById('loading');
      if (l) {
        l.hidden = false;
        l.querySelector('.loading-box').textContent = 'Ett fel uppstod vid uppstart: ' + e.message;
      }
      throw e;
    }
    // Offlineläge, installerbar app och nya versioner
    if (BM.Pwa) BM.Pwa.init(BM.app);
    // En hälsning till den som öppnar utvecklarverktygen (F12)
    if (BM.greetConsole) BM.greetConsole();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(start));
  else requestAnimationFrame(start);
})();
