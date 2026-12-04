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
    showWeather: true,
    largeText: false,
    announceVehicles: true,
    // Notiskort för borgmästarens nya ärenden och nya nummer av lokaltidningen
    notifyDecisions: true,
    notifyPaper: true,
    // Varningsremsan överst (bränder, elbrist, snö med mera)
    notifyWarnings: true,
    singleKeys: true,
    dayCycle: 'auto', // 'auto' = dag och natt växlar (standard), 'day' = alltid dag, 'evening' = alltid kväll
    lastMapType: 'river',
    lastSize: 108
  };

  BM.Settings = {
    data: JSON.parse(JSON.stringify(DEFAULTS)),
    _listeners: [],
    /**
     * Har användaren själv valt högkontrast, animationer eller dygnsrytm? Annars följer vi operativsystemet
     * respektive standardvärdet.
     */
    explicit: { highContrast: false, reducedMotion: false, dayCycle: false },

    load() {
      try {
        const raw = localStorage.getItem(BM.C.SETTINGS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.data = Object.assign(JSON.parse(JSON.stringify(DEFAULTS)), parsed);
          this.data.sound = Object.assign({}, DEFAULTS.sound, parsed.sound || {});
          this.explicit = Object.assign({ highContrast: false, reducedMotion: false, dayCycle: false }, parsed._explicit || {});
          // Den som inte själv har valt dygnsrytm får standardvärdet, även om ett äldre standardvärde är sparat
          if (!this.explicit.dayCycle) this.data.dayCycle = DEFAULTS.dayCycle;
        }
      } catch (e) {
        this.data = JSON.parse(JSON.stringify(DEFAULTS));
      }
      return this.data;
    },

    save() {
      try {
        localStorage.setItem(BM.C.SETTINGS_KEY, JSON.stringify(Object.assign({}, this.data, { _explicit: this.explicit })));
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
      if (key in this.explicit) this.explicit[key] = true;
      this.save();
    },

    /** Följer systeminställningarna (prefers-reduced-motion / prefers-contrast) när de ändras under spelets gång. */
    watchSystem(cb) {
      if (typeof window.matchMedia !== 'function') return;
      const bind = (query, key) => {
        const mq = window.matchMedia(query);
        const on = () => {
          if (this.explicit[key]) return;
          this.data[key] = mq.matches;
          cb();
        };
        if (mq.addEventListener) mq.addEventListener('change', on);
        else if (mq.addListener) mq.addListener(on);
      };
      bind('(prefers-reduced-motion: reduce)', 'reducedMotion');
      bind('(prefers-contrast: more)', 'highContrast');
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
