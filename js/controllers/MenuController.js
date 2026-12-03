/* Borgmästaren – huvudmeny: sparplatser, spärr vid 3 städer, ny stad och import (Controller) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const C = BM.C;
  const SM = () => BM.SaveManager;

  class MenuController {
    constructor(app) {
      this.app = app;
      this.view = app.menuView;
      this.dialog = app.dialog;
      this.renderer = app.renderer;
      this.traffic = new BM.Traffic();
      this.walkers = new BM.Pedestrians();
      this.dayClock = BM.DayCycle.create();
      this.demo = null;
      this.t = 0;
    }

    init() {
      const s = this.app.settings.data;
      this.view.init({
        onRandomName: () => this.view.setName(BM.randomCityName()),
        onStart: (form) => this.onStart(form),
        onImport: (file) => this.onImport(file),
        onLoad: (slot) => this.onLoad(slot),
        onDelete: (slot) => this.onDelete(slot),
        onExport: (slot) => this.onExport(slot),
        onSettings: () => this.app.openSettings(),
        onMapType: (id) => {
          this.app.settings.set('lastMapType', id);
          this.view.renderMapTypes(id);
        },
        onSize: (size) => {
          this.app.settings.set('lastSize', size);
          this.view.renderSizes(size);
        }
      });
      this.view.setName(BM.randomCityName());
      this.view.renderMapTypes(BM.C.MAP_TYPES.some((m) => m.id === s.lastMapType) ? s.lastMapType : 'river');
      // Storlekar från tidigare versioner motsvarar den närmaste av dagens storlekar
      const sizes = BM.C.MAP_SIZES;
      const legacy = BM.C.LEGACY_SIZES.indexOf(s.lastSize);
      const size = sizes.some((m) => m.size === s.lastSize) ? s.lastSize : legacy >= 0 ? sizes[legacy].size : sizes[1].size;
      this.view.renderSizes(size);
    }

    _buildDemo() {
      // Menyns bakgrundsstad har inga berg, så att stadens vägnät får plats
      const world = BM.MapGenerator.generate('river', 64, 777, { mountains: false });
      BM.MapGenerator.buildDemoTown(world);
      this.demo = world;
      const st = world.startSector;
      this.center = { x: st.sx * world.sec + 22, y: st.sy * world.sec + 22 };
    }

    show() {
      if (!this.demo) this._buildDemo();
      const r = this.renderer;
      r.menuMode = true;
      r.mode = 'normal';
      r.preview = null;
      r.buyMode = false;
      r.showCursor = false;
      r.hover = null;
      r.setWorld(this.demo);
      r.centerOnTile(this.center.x, this.center.y, false);
      r.setZoom(window.innerWidth > 1400 ? 3 : 2, null, null, false);
      this.traffic.reset();
      this.walkers.reset();
      this.view.show();
      this.refresh();
      document.getElementById('start-btn').focus({ preventScroll: true });
    }

    hide() {
      this.view.hide();
    }

    refresh() {
      this.view.renderSaved(SM().getSlots());
    }

    frame(dt) {
      this.t += dt * (this.renderer.reducedMotion ? 0.15 : 1);
      const r = this.renderer;
      const c = r.tileCenter(this.center.x + 0.5, this.center.y + 0.5);
      r.cam.x = c[0] + Math.sin(this.t * 0.05) * 230;
      r.cam.y = c[1] + Math.sin(this.t * 0.037 + 1) * 90;
      // Menyns bakgrundsstad följer också inställningen för dygnsrytm
      BM.DayCycle.advance(this.dayClock, dt, 1, false);
      const light = BM.DayCycle.light(this.app.settings.data.dayCycle || 'auto', this.dayClock, 'summer', r.highContrast);
      this.traffic.update(dt * 1.2, dt, this.demo, 900, 0, BM.DayCycle.activity(light, 'car'));
      this.walkers.update(dt * 1.2, dt, this.demo, 900, BM.DayCycle.activity(light, 'walk'));
      r.render(dt, { traffic: this.traffic, walkers: this.walkers, paused: false, speed: 1, light: light });
    }

    /* ======================= Åtgärder ======================= */
    onStart(form) {
      const name = (form.name || '').replace(/\s+/g, ' ').trim() || BM.randomCityName();
      const go = (slot) => {
        this.hide();
        this.app.startGame(() => this.app.game.startNew({ name: name, mapType: form.mapType, size: form.size }, slot));
      };
      const free = SM().firstFreeSlot();
      if (free >= 0) go(free);
      else this.limitDialog('Du ska starta en ny stad: ' + name + '.').then((slot) => slot != null && go(slot));
    }

    onLoad(slot) {
      const data = SM().loadSlot(slot);
      if (!data) return;
      const v = SM().validate(data);
      if (!v.ok) {
        this.dialog.alert('Kunde inte ladda staden', v.error + ' Du kan ta bort sparplatsen och försöka igen.');
        return;
      }
      this.hide();
      this.app.startGame(() => {
        if (!this.app.game.loadSave(data, slot)) this.app.toMenu();
      });
    }

    onDelete(slot) {
      const data = SM().loadSlot(slot);
      if (!data) return;
      return this.dialog.confirm('Ta bort stad', 'Vill du verkligen ta bort ' + data.city.name + '? Det går inte att ångra. Tips: exportera staden som .json först om du vill behålla en säkerhetskopia.', 'Ta bort', 'danger').then((ok) => {
        if (ok) {
          SM().deleteSlot(slot);
          this.refresh();
          this.app.hud.announce(data.city.name + ' har tagits bort.');
        }
        return ok;
      });
    }

    onExport(slot) {
      const data = SM().loadSlot(slot);
      if (data) SM().exportFile(data);
    }

    onImport(file) {
      SM()
        .parseFile(file)
        .then((res) => {
          if (!res.ok) {
            this.dialog.alert('Importen misslyckades', res.error);
            return;
          }
          const data = res.data;
          const place = (slot) => {
            const w = SM().saveToSlot(slot, data);
            if (!w.ok) {
              this.dialog.alert('Kunde inte spara', w.error);
              return;
            }
            this.refresh();
            this.dialog.confirm('Import klar', data.city.name + ' har importerats till sparplats ' + (slot + 1) + '. Vill du ladda staden nu?', 'Ladda stad').then((ok) => {
              if (ok) this.onLoad(slot);
            });
          };
          const free = SM().firstFreeSlot();
          if (free >= 0) place(free);
          else this.limitDialog('Du ska importera staden ' + data.city.name + '.').then((slot) => slot != null && place(slot));
        });
    }

    /**
     * Spärr vid 3 sparade städer: låt spelaren välja vilken stad som ska tas bort
     * (med möjlighet att exportera först). Löses med den frigjorda platsen eller null.
     */
    limitDialog(context) {
      return new Promise((resolve) => {
        let freed = null;
        const node = document.createElement('div');
        const render = () => {
          const slots = SM().getSlots();
          node.innerHTML =
            '<p>Maxgränsen på <strong>3 sparade städer</strong> är nådd. ' + BM.esc(context) + ' Välj vilken stad som ska tas bort för att göra plats. Du kan exportera den som <span class="gold">.json</span>-backup först.</p>' +
            '<ul class="saved-list compact">' +
            slots
              .map((s, i) => {
                if (!s) return '';
                const sm = SM().summary(s);
                return (
                  '<li class="save-card"><div class="save-info"><span class="slot-no">Plats ' + (i + 1) + '</span><strong class="save-name">' + BM.esc(sm.name) + '</strong>' +
                  '<span class="save-meta">' + BM.esc(sm.mapName) + ' · ' + BM.formatNumber(sm.population) + ' inv. · ' + BM.esc(sm.dateLabel) + '</span></div>' +
                  '<div class="save-actions"><button type="button" class="btn small" data-lexp="' + i + '">Exportera .json</button>' +
                  '<button type="button" class="btn btn-danger small" data-ldel="' + i + '">Ta bort</button></div></li>'
                );
              })
              .join('') +
            '</ul>';
        };
        render();
        node.addEventListener('click', (e) => {
          const ex = e.target.closest('[data-lexp]');
          const del = e.target.closest('[data-ldel]');
          if (ex) this.onExport(+ex.dataset.lexp);
          if (del) {
            const slot = +del.dataset.ldel;
            const p = this.onDelete(slot);
            if (p)
              p.then((ok) => {
                if (ok) {
                  freed = slot;
                  this.dialog.close('freed');
                }
              });
          }
        });
        this.dialog
          .open({
            title: 'Max antal städer nått',
            node: node,
            wide: true,
            actions: [{ label: 'Avbryt', value: null }]
          })
          .then(() => resolve(freed));
      });
    }
  }

  BM.MenuController = MenuController;
})();
