/* Borgmästaren – huvudmenyn: sparade städer, kartval och storlek (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const $ = (id) => document.getElementById(id);

  class MenuView {
    constructor(sprites) {
      this.sp = sprites;
      this.root = $('menu-screen');
      this.mapType = 'river';
      this.size = 96;
      this.previews = {};
    }

    init(h) {
      this.h = h;
      const t = BM.renderPixelTitle('BORGMÄSTAREN', { cell: 3, spacing: 1 });
      const tc = $('title-canvas');
      tc.width = t.width;
      tc.height = t.height;
      tc.getContext('2d').drawImage(t, 0, 0);
      $('menu-settings-btn').innerHTML = BM.iconImg('gear', '', 3);
      $('random-name').addEventListener('click', () => h.onRandomName());
      $('start-btn').addEventListener('click', () => h.onStart(this.getForm()));
      $('import-btn').addEventListener('click', () => $('import-file').click());
      $('import-file').addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) h.onImport(f);
      });
      $('menu-settings-btn').addEventListener('click', () => h.onSettings());
      $('city-name').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          h.onStart(this.getForm());
        }
      });
      $('saved-list').addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const slot = +b.dataset.slot;
        if (b.dataset.act === 'load') h.onLoad(slot);
        else if (b.dataset.act === 'delete') h.onDelete(slot);
        else if (b.dataset.act === 'export') h.onExport(slot);
      });
      for (const mt of BM.C.MAP_TYPES) this.previews[mt.id] = this.sp.mapPreview(mt.id).toDataURL();
    }

    show() {
      this.root.hidden = false;
      document.body.classList.add('in-menu');
    }
    hide() {
      this.root.hidden = true;
      document.body.classList.remove('in-menu');
    }

    setName(n) {
      $('city-name').value = n;
    }

    getForm() {
      return { name: $('city-name').value.trim(), mapType: this.mapType, size: this.size };
    }

    renderSaved(slots) {
      const ul = $('saved-list');
      ul.innerHTML = '';
      const used = slots.filter(Boolean).length;
      $('slot-count').textContent = '(' + used + '/' + BM.C.MAX_SLOTS + ')';
      slots.forEach((s, i) => {
        const li = document.createElement('li');
        if (!s) {
          li.className = 'save-card empty';
          li.innerHTML = '<span class="slot-no">Plats ' + (i + 1) + '</span><span class="muted">Tom sparplats</span>';
        } else {
          const sm = BM.SaveManager.summary(s);
          li.className = 'save-card';
          li.innerHTML =
            '<div class="save-info">' +
            '<span class="slot-no">Plats ' + (i + 1) + '</span>' +
            '<strong class="save-name">' + BM.esc(sm.name) + '</strong>' +
            '<span class="save-meta">' + BM.esc(sm.mapName) + ' · ' + sm.size + '×' + sm.size + '</span>' +
            '<span class="save-meta">' + BM.iconImg('people') + ' ' + BM.formatNumber(sm.population) + ' inv. · ' + BM.iconImg('coin') + ' <span class="gold">' + BM.formatMoney(sm.cash) + '</span></span>' +
            '<span class="save-meta">' + BM.iconImg('calendar') + ' ' + BM.esc(sm.dateLabel) + ' · <span class="muted">sparad ' + BM.esc(sm.savedAt) + '</span></span>' +
            '</div>' +
            '<div class="save-actions">' +
            '<button type="button" class="btn btn-primary small" data-act="load" data-slot="' + i + '" aria-label="Ladda stad ' + BM.esc(sm.name) + '">Ladda stad</button>' +
            '<button type="button" class="btn small" data-act="export" data-slot="' + i + '" aria-label="Exportera ' + BM.esc(sm.name) + ' som json-fil">Exportera</button>' +
            '<button type="button" class="btn btn-danger small" data-act="delete" data-slot="' + i + '" aria-label="Ta bort ' + BM.esc(sm.name) + '">Ta bort</button>' +
            '</div>';
        }
        ul.appendChild(li);
      });
    }

    _radioGroup(container, items, selected, onSelect) {
      container.innerHTML = '';
      const btns = [];
      items.forEach((it) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.className = it.cls;
        b.innerHTML = it.html;
        b.setAttribute('aria-checked', String(it.value === selected));
        b.tabIndex = it.value === selected ? 0 : -1;
        if (it.label) b.setAttribute('aria-label', it.label);
        b.addEventListener('click', () => onSelect(it.value));
        btns.push(b);
        container.appendChild(b);
      });
      container.onkeydown = (e) => {
        const i = btns.indexOf(document.activeElement);
        if (i < 0) return;
        let n = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % btns.length;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + btns.length) % btns.length;
        if (n < 0) return;
        e.preventDefault();
        e.stopPropagation();
        onSelect(items[n].value);
        container.querySelectorAll('[role=radio]')[n].focus();
      };
    }

    renderMapTypes(selected) {
      this.mapType = selected;
      const items = BM.C.MAP_TYPES.map((m) => ({
        value: m.id,
        cls: 'map-card',
        label: m.name + '. ' + m.desc,
        html: '<img src="' + this.previews[m.id] + '" alt="" aria-hidden="true"><span>' + BM.esc(m.name) + '</span>'
      }));
      this._radioGroup($('map-types'), items, selected, (v) => {
        this.h.onMapType(v);
      });
      $('map-desc').textContent = BM.mapTypeById(selected).desc;
    }

    renderSizes(selected) {
      this.size = selected;
      const items = BM.C.MAP_SIZES.map((s) => ({
        value: s.size,
        cls: 'size-btn',
        label: s.label + ' rutor, ' + (s.size / 32) * (s.size / 32) + ' marksektorer',
        html: BM.esc(s.label)
      }));
      this._radioGroup($('map-sizes'), items, selected, (v) => this.h.onSize(v));
    }
  }

  BM.MenuView = MenuView;
})();
