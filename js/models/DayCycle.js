/* Borgmästaren – dygnsrytm: dag, kväll, natt och morgon över kartan (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const LENGTH = 360; // sekunder för ett helt dygn vid normal hastighet
  const TWILIGHT = 0.07; // andel av dygnet för gryning och skymning
  const MAX_DARK = 0.6; // så mörkt blir det mitt i natten
  /** Andel av dygnet med dagsljus per årstid. Sommarnätterna är korta och vinternätterna långa. */
  const DAYLIGHT = { spring: 0.6, summer: 0.72, autumn: 0.56, winter: 0.44 };

  const MODES = [
    { id: 'auto', name: 'Dag och natt växlar', desc: 'Standard. Det blir kväll och natt av sig själv. Gatlyktor och fönster tänds, och det är lugnare på gatorna på natten.' },
    { id: 'day', name: 'Alltid dag', desc: 'Kartan är alltid ljus.' },
    { id: 'evening', name: 'Alltid kväll', desc: 'Kvällsljus med tända fönster och gatlyktor hela tiden.' }
  ];

  const NONE = { dark: 0, lamps: 0, sunset: 0, phase: 'day', label: 'Dag', icon: 'sun', late: 0 };

  BM.DayCycle = {
    LENGTH: LENGTH,
    MAX_DARK: MAX_DARK,
    MODES: MODES,

    /** Ny klocka. t = andel av dygnet, där 0 är gryningen. Staden öppnas en bit in på förmiddagen. */
    create() {
      return { t: TWILIGHT + 0.06 };
    },

    /** Klockan går med den verkliga tiden och lite fortare när spelet går snabbare. Den står still när spelet är pausat. */
    advance(clock, dt, speed, paused) {
      if (paused || dt <= 0) return;
      clock.t = (clock.t + (dt * (1 + (speed - 1) * 0.5)) / LENGTH) % 1;
    },

    /**
     * Ljuset just nu. mode = 'day' | 'auto' | 'evening'.
     * dark: mörker 0–MAX_DARK, lamps: gatlyktor och fönster 0–1, sunset: solnedgångens färg 0–1.
     */
    light(mode, clock, seasonId, highContrast) {
      let out;
      if (mode === 'evening') out = { dark: 0.4, lamps: 1, sunset: 0.45, phase: 'evening', label: 'Kväll', icon: 'moon', late: 0 };
      else if (mode !== 'auto' || !clock) return NONE;
      else {
        const day = DAYLIGHT[seasonId] || DAYLIGHT.spring;
        const t = clock.t;
        let dark;
        let sunset = 0;
        let phase;
        if (t < TWILIGHT) {
          const u = t / TWILIGHT;
          dark = MAX_DARK * (1 - u);
          sunset = Math.sin(Math.PI * u) * 0.7;
          phase = 'morning';
        } else if (t < TWILIGHT + day) {
          dark = 0;
          phase = 'day';
        } else if (t < TWILIGHT * 2 + day) {
          const u = (t - TWILIGHT - day) / TWILIGHT;
          dark = MAX_DARK * u;
          sunset = Math.sin(Math.PI * Math.min(1, u * 1.2));
          phase = 'evening';
        } else {
          dark = MAX_DARK;
          phase = 'night';
        }
        const lamps = BM.clamp((dark / MAX_DARK - 0.22) / 0.3, 0, 1);
        const label = { morning: 'Morgon', day: 'Dag', evening: 'Kväll', night: 'Natt' }[phase];
        // Mitt i natten har de flesta släckt, och mot morgonen tänds fönstren igen
        let late = 0;
        if (phase === 'night') {
          const u = (t - TWILIGHT * 2 - day) / Math.max(0.01, 1 - TWILIGHT * 2 - day);
          late = BM.clamp(u * 2.5, 0, 1) * BM.clamp((1 - u) * 4, 0, 1);
        }
        out = { dark: dark, lamps: lamps, sunset: sunset, phase: phase, label: label, icon: phase === 'day' ? 'sun' : 'moon', late: late };
      }
      if (highContrast) out = Object.assign({}, out, { dark: out.dark * 0.55 });
      return out;
    },

    /** Hur mycket folk som är ute (1 = dag). Bilar och fotgängare blir färre på natten. */
    activity(light, kind) {
      const k = light.dark / MAX_DARK;
      return 1 - k * (kind === 'walk' ? 0.75 : 0.6);
    }
  };
})();
