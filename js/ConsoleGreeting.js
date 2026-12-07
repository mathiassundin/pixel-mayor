/* Borgmästaren – en hälsning till den som öppnar utvecklarverktygen (F12) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const ART = String.raw`
                              |>>>
                              |
                          ____|____
                         /  _____  \
            ,'.         /__|_____|__\         ,'.
           /   \        |  _     _  |        /   \
     _    /_____\   _   | |_|   |_| |   _   /_____\    _
    | |   | [] |   | |  |    ___    |  | |  | [] |   | |
  __|_|___|____|___|_|__|___|___|___|__|_|__|____|___|_|__
  ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
`;

  // Alla rader har egen mörk bakgrund, så att texten går att läsa i både ljust och mörkt tema i utvecklarverktygen
  const box = 'background:#2a1f16;display:inline-block;padding:6px 12px;border-radius:4px;';
  const gold = box + 'color:#ffd23f;font-weight:bold;font-family:monospace';
  const title = box + 'color:#ffd23f;font-size:20px;font-weight:bold;border:2px solid #ffd23f';
  const text = box + 'color:#f4efe4;font-size:13px;line-height:1.6';
  const hint = box + 'color:#7ee06a;font-size:13px;font-weight:bold';
  const fine = box + 'color:#c9bfae;font-style:italic';

  /** Hemlig lägesrapport direkt i konsolen. Skriv borgmastaren() efter att en stad har startats. */
  function report() {
    const sim = BM.app && BM.app.game && BM.app.game.sim;
    if (!sim) {
      console.log('%cIngen stad är igång. Starta en ny stad eller ladda en sparad, och fråga igen!', text);
      return;
    }
    const s = sim.stats;
    const mood = s.happiness >= 75 ? 'Invånarna dansar på torget 💃' : s.happiness >= 55 ? 'Folk är rätt nöjda ☕' : 'Det muttras vid busshållplatserna 😠';
    console.log('%c📜 Hemlig lägesrapport från ' + sim.cityName, title);
    console.log(
      '%cDatum: ' + sim.dateLong() +
        '\nInvånare: ' + BM.formatNumber(s.population) +
        '\nKassa: ' + BM.formatMoney(sim.cash) +
        '\nTrivsel: ' + Math.round(s.happiness) + ' % – ' + mood +
        '\nByggnader: ' + BM.formatNumber(sim.world.buildings.size) +
        '\nVägrutor: ' + BM.formatNumber(sim.world.countRoads()),
      text
    );
    console.log('%cRapporten är konfidentiell. Bränn efter läsning. 🔥', fine);
  }

  BM.greetConsole = function () {
    try {
      console.log('%c🏛️  BORGMÄSTAREN  🏛️', title);
      console.log('%c' + ART, gold);
      console.log(
        '%cHej där, nyfikna själ! 👋\n' +
          'Du har hittat stadshusets källare – här nere bor buggarna.\n' +
          'Oroa dig inte, vi har nyss sopat ut de flesta med bulldozern.\n' +
          'Fusk? Nej då. Skatteverket ser allt. 🕵️',
        text
      );
      console.log('%cPsst… skriv borgmastaren() för en hemlig lägesrapport om din stad.', hint);
      window.borgmastaren = report;
    } catch (e) {
      // Konsolen är bara en kul extra – den får aldrig stoppa spelet
    }
  };
})();
