/* Borgmästaren – registrerar service workern (offline och installerbar app) och tar hand om nya versioner */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  // Hur ofta ett öppet spel frågar efter en ny version
  const CHECK_EVERY = 30 * 60 * 1000;

  BM.Pwa = {
    /** true när en ny version har tagit över men sidan fortfarande kör den gamla koden */
    updateReady: false,
    version: null,

    init(app) {
      this.app = app;
      // Service workers kräver https eller localhost. Öppnas index.html direkt som fil körs spelet utan offlinestöd.
      if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
      const sw = navigator.serviceWorker;
      let controlled = !!sw.controller;
      sw.addEventListener('controllerchange', () => {
        // Första installationen tar också över sidan, men då kör sidan redan den senaste koden
        const wasControlled = controlled;
        controlled = true;
        if (wasControlled && !this.updateReady) {
          this.updateReady = true;
          this.offerUpdate();
        }
        this.askVersion();
      });
      sw.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'version') this.showVersion(e.data.version);
      });
      this.askVersion();
      sw.register('sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          const check = () => reg.update().catch(() => {});
          setInterval(check, CHECK_EVERY);
          document.addEventListener('visibilitychange', () => {
            if (!document.hidden) check();
          });
        })
        .catch((e) => console.warn('Borgmästaren – offlineläget kunde inte startas:', e));
    },

    askVersion() {
      const c = navigator.serviceWorker.controller;
      if (c) c.postMessage('version');
    },

    showVersion(v) {
      this.version = v;
      const el = document.getElementById('app-version');
      if (el) el.textContent = 'Version ' + v;
    },

    /** En ny version finns. I menyn kan den laddas direkt. Under ett spel laddas den när spelaren går till huvudmenyn eller trycker Uppdatera nu. */
    offerUpdate() {
      const app = this.app;
      if (!app || !app.hud) return;
      if (app.state === 'game') {
        // Notiskortet ligger kvar längre än en toast och räknar inte ner medan muspekaren är över det
        app.hud.popCard({
          kind: 'decision',
          icon: 'info',
          kicker: 'Ny version',
          title: 'En ny version av Borgmästaren finns',
          text: 'Uppdatera nu så sparas staden först. Annars laddas den nya versionen när du går till huvudmenyn.',
          go: 'Uppdatera nu',
          onGo: () => {
            // Staden sparas först. Misslyckas det stannar spelaren kvar, så att inget går förlorat.
            if (app.game.save(false, true)) this.reload();
            else app.hud.toast('Staden kunde inte sparas, så spelet laddas inte om. Exportera staden som .json först.');
          },
          seconds: 20
        });
      } else if (app.state === 'menu' && !(app.dialog && app.dialog.isOpen) && !(document.activeElement && document.activeElement.matches('input, textarea'))) {
        // I menyn finns inget spel som kan gå förlorat, så den nya versionen laddas direkt
        this.reload();
      } else {
        // Spelaren håller på med något i menyn (en dialog eller stadens namn). Annars laddas versionen när ett spel avslutas.
        app.hud.toast('En ny version av Borgmästaren finns.', { label: 'Ladda om', onClick: () => this.reload() });
      }
    },

    /** Anropas när spelaren går till huvudmenyn. Laddar den nya versionen om en sådan väntar. */
    reloadIfReady() {
      if (!this.updateReady) return false;
      this.reload();
      return true;
    },

    reload() {
      this.updateReady = false;
      location.reload();
    }
  };
})();
