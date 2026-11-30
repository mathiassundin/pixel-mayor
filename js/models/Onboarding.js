/* Borgmästaren – onboarding: förklaringar som visas första gången en händelse inträffar i staden (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * tool = byggnaden som popupen pekar ut i byggmenyn. tab = flik i budgeten (för lån).
   * label = byggnaden i löpande text. Visas högst en gång per stad.
   */
  BM.ONBOARDING = {
    fire: {
      title: 'Din första brand har brutit ut!',
      icon: 'fire',
      tool: 'fire_s',
      label: 'brandstationen',
      text: [
        'En byggnad brinner. Brandbilar rycker ut längs vägarna från närmaste brandstation som når platsen.',
        'Hinner ingen brandbil fram i tid brinner byggnaden ned till en ruin. Ruinen sänker trivseln i kvarteret tills du röjer den med bulldozern.'
      ]
    },
    medical: {
      title: 'Ditt första sjukdomsfall har inträffat!',
      icon: 'health',
      tool: 'clinic',
      label: 'vårdcentralen',
      text: [
        'En invånare har blivit sjuk och behöver en ambulans från en vårdcentral eller ett sjukhus i närheten.',
        'Utan vård sjunker trivseln i hemmet. God vård gör också att invånarna lever längre.'
      ]
    },
    crime: {
      title: 'Ditt första brott har begåtts!',
      icon: 'crime',
      tool: 'police_s',
      label: 'polisstationen',
      text: [
        'Ett inbrott har anmälts. Polisbilar rycker ut från närmaste polisstation som når platsen.',
        'Polisstationer håller också nere brottsligheten i området. Även låg arbetslöshet hjälper.'
      ]
    },
    fault: {
      title: 'Ditt första tekniska driftfel har uppstått!',
      icon: 'cat_service',
      tool: 'depot',
      label: 'den kommunala driftdepån',
      text: [
        'En vattenläcka eller ett el-fel stör stadens försörjning. Servicebilar från den kommunala driftdepån kör ut och lagar felet.',
        'Utan driftdepå får en dyr entreprenör göra jobbet efter en tid. På vintern plogar depån dessutom vägarna.'
      ]
    },
    death: {
      title: 'Stadens första dödsfall har inträffat!',
      icon: 'candle',
      tool: 'cemetery',
      label: 'kyrkogården',
      text: [
        'En invånare har gått bort. Det hör till livets gång i en stad där människor föds, flyttar in och blir äldre.',
        'Kyrkogården ger de anhöriga en plats för stillhet. Saknas den i en växande stad sjunker trivseln. Stadens åldrar hittar du under Invånare i toppraden.'
      ]
    },
    bankrupt: {
      title: 'Stadskassan är tom – Kommunala lån upplåsta!',
      icon: 'money',
      tab: 'loans',
      label: 'lånen',
      text: [
        'Pengarna är slut, men staden kan låna sig igenom krisen. Lånet betalas ut direkt och betalas sedan av automatiskt varje månad med amortering och ränta.',
        'Du kan ha ett lån av varje typ, högst tre samtidigt. Har du råd kan du lösa ett lån i förtid och slippa resten av räntan. Större lån låses upp vid senare milstolpar.',
        'Se samtidigt över varför staden går back, annars blir månadskostnaden ännu högre.'
      ]
    }
  };

  /** Händelsetyp → onboarding. */
  BM.ONBOARDING_EVENT = { fire: 'fire', medical: 'medical', crime: 'crime', leak: 'fault', powerfault: 'fault' };

  BM.Onboarding = {
    /** Status från en sparfil: vilka förklaringar som redan har visats. */
    normalize(data) {
      const out = {};
      for (const k in BM.ONBOARDING) if (data && data[k]) out[k] = true;
      return out;
    },

    /**
     * Äldre sparfiler saknar status. Händelser som syns i notishistoriken eller pågår
     * har redan inträffat i staden och förklaras inte som "första gången".
     */
    inferFromSave(data) {
      const out = {};
      const types = new Set();
      for (const e of Array.isArray(data.events) ? data.events : []) if (e) types.add(e.type);
      const starts = { 'Brand i ': 'fire', 'Inbrott anmält': 'crime', 'Sjukdomsfall i ': 'medical', 'Vattenläcka i ': 'leak', 'El-fel ': 'powerfault' };
      for (const n of Array.isArray(data.notifications) ? data.notifications : []) {
        if (!n || typeof n.text !== 'string') continue;
        for (const s in starts) if (n.text.indexOf(s) === 0) types.add(starts[s]);
      }
      for (const t of types) if (BM.ONBOARDING_EVENT[t]) out[BM.ONBOARDING_EVENT[t]] = true;
      return out;
    }
  };
})();
