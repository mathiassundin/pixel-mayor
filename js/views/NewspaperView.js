/* Borgmästaren – lokaltidningen som ett uppslag: huvudnyhet, notiser, insändare och familjespalten (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const esc = (s) => BM.esc(s);

  class NewspaperView {
    constructor(game) {
      this.g = game;
      this.index = 0;
    }

    open() {
      const sim = this.g.sim;
      const paper = sim.paper;
      paper.unread = false;
      this.index = 0;
      const node = document.createElement('div');
      node.className = 'newspaper';
      this.node = node;
      this.render(sim);
      node.addEventListener('click', (e) => {
        const at = e.target.closest('[data-goto]');
        if (at) {
          const [x, y] = at.dataset.goto.split(',').map(Number);
          this.g.dialog.close(null);
          this.g.showPlace(x, y);
          return;
        }
        const nav = e.target.closest('[data-issue]');
        if (nav) {
          this.index = BM.clamp(this.index + +nav.dataset.issue, 0, paper.editions.length - 1);
          this.render(sim);
          const again = this.node.querySelector('[data-issue="' + nav.dataset.issue + '"]:not([disabled])') || this.node.querySelector('[data-issue]:not([disabled])');
          if (again) again.focus();
        }
      });
      this.g.refreshHud();
      return this.g.dialog.open({ title: BM.Newspaper.title(sim), node: node, wide: true, actions: [{ label: 'Stäng tidningen', kind: 'primary' }] });
    }

    render(sim) {
      const paper = sim.paper;
      const ed = paper.editions[this.index];
      const title = BM.Newspaper.title(sim);
      let h = '';
      if (!ed) {
        h = '<div class="np-empty">' + BM.iconImg('paper', '', 4) + '<p>Första numret av ' + esc(title) + ' kommer ut i slutet av månaden. Det berättar om det som händer i staden: bränder och läckor, nya byggnader, dina beslut och vad invånarna tycker.</p></div>';
        this.node.innerHTML = h;
        return;
      }
      const when = BM.C.MONTHS_LONG[ed.month] + ' år ' + ed.year;
      h += '<header class="np-mast"><div class="np-name">' + esc(title) + '</div><div class="np-meta"><span>Nr ' + ed.no + '</span><span>' + esc(when) + '</span><span>Lokaltidningen för ' + esc(sim.cityName) + '</span></div></header>';
      const goto = (a) => (a.x != null ? ' <button type="button" class="btn small np-goto" data-goto="' + a.x + ',' + a.y + '">Visa på kartan</button>' : '');
      const [lead, ...rest] = ed.articles;
      if (lead) h += '<article class="np-lead"><h3>' + BM.iconImg(lead.icon, '', 3) + '<span>' + esc(lead.h) + '</span></h3><p>' + esc(lead.t) + goto(lead) + '</p></article>';
      h += '<div class="np-cols">';
      h += '<div class="np-news">' + rest.map((a) => '<article><h4>' + BM.iconImg(a.icon) + ' ' + esc(a.h) + '</h4><p>' + esc(a.t) + goto(a) + '</p></article>').join('') + '</div>';
      h += '<aside class="np-side">';
      if (ed.letter) h += '<section class="np-box np-letter"><h4>Insändare</h4><p>”' + esc(ed.letter.q) + '”</p><p class="np-sign">– ' + esc(ed.letter.who) + '</p></section>';
      if (ed.family) h += '<section class="np-box np-family"><h4>' + BM.iconImg('people') + ' ' + esc(ed.family.name) + '</h4>' + ed.family.lines.map((l) => '<p>' + esc(l) + '</p>').join('') + '</section>';
      h += '<section class="np-box"><h4>Vädret</h4><p>' + esc(ed.weather) + '</p></section>';
      h += '</aside></div>';
      const n = paper.editions.length;
      if (n > 1) {
        h += '<nav class="np-nav" aria-label="Tidigare nummer"><button type="button" class="btn small" data-issue="1"' + (this.index >= n - 1 ? ' disabled' : '') + '>‹ Äldre nummer</button><span>' + (this.index + 1) + ' av ' + n + '</span><button type="button" class="btn small" data-issue="-1"' + (this.index <= 0 ? ' disabled' : '') + '>Nyare nummer ›</button></nav>';
      }
      this.node.innerHTML = h;
    }
  }

  BM.NewspaperView = NewspaperView;
})();
