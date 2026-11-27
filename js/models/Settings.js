/* Borgmästaren – användarinställningar sparade i localStorage (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const prefersReduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefersContrast = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-contrast: more)').matches;

  const DEFAULTS = {
    sound: { muted: false, sfxVolume: 0.7, musicVolume: 0.45 },
    highContrast: prefersContrast,
    reducedMotion: prefersReduced,
    showGrid: false,
    lastMapType: 'river',
    lastSize: 96
  };

  BM.Settings = {
    data: JSON.parse(JSON.stringify(DEFAULTS)),
    _listeners: [],

    load() {
      try {
        const raw = localStorage.getItem(BM.C.SETTINGS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.data = Object.assign(JSON.parse(JSON.stringify(DEFAULTS)), parsed);
          this.data.sound = Object.assign({}, DEFAULTS.sound, parsed.sound || {});
        }
      } catch (e) {
        this.data = JSON.parse(JSON.stringify(DEFAULTS));
      }
      return this.data;
    },

    save() {
      try {
        localStorage.setItem(BM.C.SETTINGS_KEY, JSON.stringify(this.data));
      } catch (e) {
        /* localStorage kan vara otillgängligt – inställningar gäller då bara för sessionen */
      }
      for (const cb of this._listeners) cb(this.data);
    },

    onChange(cb) {
      this._listeners.push(cb);
    },

    set(key, value) {
      this.data[key] = value;
      this.save();
    },

    setSound(key, value) {
      this.data.sound[key] = value;
      this.save();
    },

    reset() {
      this.data = JSON.parse(JSON.stringify(DEFAULTS));
      this.save();
    }
  };
})();
