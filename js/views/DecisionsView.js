/* Borgmästaren – fönstret för borgmästarens beslut: ärendet på bordet, förtroende, löften och val (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const esc = (s) => BM.esc(s);

  function meter(v, cls) {
    return '<span class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(v) + '"><span style="width:' + Math.round(v) + '%" class="' + cls + '"></span></span>';
  }

  function monthsText(m) {
    if (m <= 0) return 'nu i månadsskiftet';
    const y = Math.floor(m / 12);
    const r = m % 12;
    const parts = [];
    if (y) parts.push(y + (y === 1 ? ' år' : ' år'));
    if (r) parts.push(r + (r === 1 ? ' månad' : ' månader'));
    return 'om ' + parts.join(' och ');
  }

  class DecisionsView {
    constructor(game) {
      this.g = game;
    }

    /**
     * Öppnar fönstret. Returnerar ett löfte som uppfylls när det stängs.
     * opts.lead: en ruta överst (första ärendet eller valår), opts.title: egen rubrik, opts.later: knappen heter "Svara senare".
     * opts.onMute: visar en knapp som stänger av ärendenotiserna.
     */
    open(opts) {
      const o = opts || {};
      const sim = this.g.sim;
      const node = document.createElement('div');
      node.className = 'decisions';
      node.innerHTML = (o.lead ? '<section class="dec-lead ' + (o.leadCls || '') + '">' + BM.iconImg(o.leadIcon || 'gavel', '', 3) + '<div>' + o.lead + '</div></section>' : '') + this.html(sim);
      node.addEventListener('click', (e) => {
        const c = e.target.closest('[data-choice]');
        if (c) {
          this.g.decide(+c.dataset.choice);
          return;
        }
        const at = e.target.closest('[data-goto]');
        if (at) {
          const [x, y] = at.dataset.goto.split(',').map(Number);
          this.g.dialog.close(null);
          this.g.showPlace(x, y);
        }
      });
      return this.g.dialog.open({
        title: o.title || 'Borgmästarens beslut',
        node: node,
        wide: true,
        // opts.onMute: knapp för att stänga av ärendenotiserna (i de stora fönstren som öppnas av sig själva)
        actions: (o.onMute ? [{ label: 'Stäng av ärendenotiser', kind: 'ghost', onClick: o.onMute }] : []).concat([{ label: o.later ? 'Svara senare' : 'Stäng', kind: o.later ? '' : 'primary' }]),
        initialFocus: '[data-choice]'
      });
    }

    html(sim) {
      const D = BM.Decisions;
      const st = sim.mayor;
      let h = '';
      // Förtroende och val
      const tw = D.trustWord(st.trust);
      const el = D.nextElection(sim);
      const lastEl = st.elections[st.elections.length - 1];
      h += '<section class="trust-box"><div class="trust-head">' + BM.iconImg('ballot', '', 3) + '<div class="trust-main"><strong>Förtroende ' + Math.round(st.trust) + ' % <span class="' + tw.cls + '">(' + tw.word + ')</span></strong>' + meter(st.trust, tw.cls) + '</div></div>';
      if (D.unlocked(sim)) {
        h += '<p>Nästa val: <strong>september År ' + el.year + '</strong> (' + monthsText(el.months) + '). Mandatperiod ' + st.term + '.' + (lastEl ? ' Förra valet: ' + lastEl.share + ' % – ' + (lastEl.won ? 'omvald' : 'oppositionen vann') + '.' : '') + '</p>';
      }
      h += '<p class="muted">Förtroendet följer långsamt invånarnas trivsel, och dina beslut och löften kan höja eller sänka det. Får du minst 50 % av rösterna i valet blir du omvald och staden får ett statsbidrag. Annars styr du i minoritet ett år, och skatteintäkterna blir lägre.</p></section>';

      if (!D.unlocked(sim)) {
        h += '<section class="case empty"><p>' + BM.iconImg('lock') + ' Besluten låses upp vid milstolpen <strong>' + esc(BM.MILESTONES[0].name) + '</strong> (' + esc(BM.Milestones.reqText(BM.MILESTONES[0])) + '). Då börjar invånare, företag och föreningar skicka ärenden till dig.</p></section>';
        return h;
      }
      // Ärendet på bordet
      const p = D.pendingView(sim);
      if (p) {
        h += '<section class="case"><h3>' + BM.iconImg(p.icon, '', 3) + '<span>' + esc(p.title) + '</span></h3>';
        h += '<p class="case-from">' + (p.from ? 'Från: ' + esc(p.from) + ' · ' : '') + '<span class="' + (p.left <= 1 ? 'bad' : 'warn') + '">Svara inom ' + p.left + (p.left === 1 ? ' månad' : ' månader') + '</span></p>';
        h += '<p class="case-text">' + esc(p.text) + '</p>';
        if (p.x != null) h += '<button type="button" class="btn small" data-goto="' + p.x + ',' + p.y + '">Visa platsen på kartan</button>';
        h += '<div class="choices">' + p.options.map((o) => '<button type="button" class="choice" data-choice="' + o.i + '"><strong>' + esc(o.label) + '</strong><ul class="fx">' + o.effects.map((e) => '<li class="' + (e.good === true ? 'good' : e.good === false ? 'bad' : 'neutral') + '">' + (e.good === true ? '▲ ' : e.good === false ? '▼ ' : '• ') + esc(e.text) + '</li>').join('') + '</ul>' + (o.def ? '<small class="muted">Blir av om du inte svarar</small>' : '') + '</button>').join('') + '</div></section>';
      } else {
        const wait = Math.max(1, st.next - (sim.date.year * 12 + sim.date.month));
        h += '<section class="case empty"><p>' + BM.iconImg('check') + ' Inga ärenden väntar just nu. Nästa ärende kommer om ungefär ' + wait + (wait === 1 ? ' månad' : ' månader') + '.</p></section>';
      }
      // Löften
      if (st.promises.length) {
        const now = sim.date.year * 12 + sim.date.month;
        h += '<section class="dec-list"><h3>Dina löften</h3><ul>' + st.promises.map((q) => '<li>' + BM.iconImg('star') + '<span>Du har lovat att ' + esc(q.what) + '. <span class="' + (q.due - now <= 2 ? 'bad' : 'warn') + '">' + Math.max(0, q.due - now) + ' mån kvar.</span></span></li>').join('') + '</ul></section>';
      }
      // Effekter som pågår
      const act = D.activeEffects(sim);
      if (act.length) {
        h += '<section class="dec-list"><h3>Effekter som pågår</h3><ul>' + act.map((a) => '<li><strong>' + esc(a.name) + '</strong><span class="fx-inline">' + a.list.map((e) => '<span class="' + (e.good === true ? 'ok' : e.good === false ? 'bad' : 'muted') + '">' + esc(e.text) + '</span>').join(' · ') + '</span></li>').join('') + '</ul></section>';
      }
      // Tidigare beslut
      if (st.log.length) {
        h += '<section class="dec-list"><h3>Tidigare beslut</h3><ul>' + st.log.slice(0, 8).map((e) => '<li><span class="n-date">' + esc(e.date) + '</span><span><strong>' + esc(e.title) + ':</strong> ' + esc(e.label.toLowerCase()) + (e.auto ? ' <span class="bad">(obesvarat)</span>' : '') + '</span></li>').join('') + '</ul></section>';
      }
      return h;
    }
  }

  BM.DecisionsView = DecisionsView;
})();
