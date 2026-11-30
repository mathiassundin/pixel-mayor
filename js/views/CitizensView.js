/* Borgmästaren – invånaröversikt: trivsel, utbildning, nöjdhet per område och önskemål (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const esc = (s) => BM.esc(s);

  const pct = (v) => Math.round(v * 100) + ' %';

  /** Mätare med text bredvid – färgen bär aldrig betydelsen ensam. */
  function meter(label, v, cls, marker) {
    const p = Math.round(BM.clamp(v, 0, 1) * 100);
    const mk = marker != null ? '<i class="cz-marker" style="left:' + Math.round(marker * 100) + '%"></i>' : '';
    return '<span class="cz-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '" aria-label="' + esc(label) + ' ' + p + ' procent"><span class="' + cls + '" style="width:' + p + '%"></span>' + mk + '</span>';
  }

  /** Rad med stapel, exakt antal och procent. Alla staplar i en lista har samma färg och skala. */
  function barRow(label, sub, n, share, note) {
    const p = Math.round(share * 100);
    return (
      '<li><span class="cz-l">' + esc(label) + (sub ? ' <span class="muted">' + esc(sub) + '</span>' : '') + '</span>' +
      (note
        ? '<span class="cz-bar-note muted">' + esc(note) + '</span>'
        : '<span class="cz-meter cz-bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '" aria-label="' + esc(label) + ', ' + BM.formatNumber(n) + ' invånare"><span style="width:' + p + '%"></span></span><span class="cz-n">' + BM.formatNumber(n) + '</span><span class="cz-p">' + p + ' %</span>') +
      '</li>'
    );
  }

  class CitizensView {
    constructor(game) {
      this.g = game;
      this.body = null;
    }

    open() {
      const node = document.createElement('div');
      node.className = 'citizens';
      this.body = node;
      this.render();
      this.g.dialog.open({
        title: 'Invånarna i ' + this.g.sim.cityName,
        node: node,
        wide: true,
        actions: [{ label: 'Stäng', kind: 'primary' }],
        onClose: () => {
          this.body = null;
        }
      });
    }

    /** Uppdateras varje speldag medan dialogen är öppen. */
    refresh() {
      if (!this.body || !document.contains(this.body)) return;
      const scroller = this.body.closest('.dialog') || this.body.parentElement;
      const top = scroller ? scroller.scrollTop : 0;
      this.render();
      if (scroller) scroller.scrollTop = top;
    }

    render() {
      const sim = this.g.sim;
      const d = BM.Citizens.analyze(sim);
      const M = BM.Citizens.mood;
      let h = '';

      // Nyckeltal
      const hm = M(d.happiness);
      const edu = d.education;
      const eduCls = d.eduTarget ? (edu * 100 >= d.eduTarget.pct ? 'good' : edu * 100 >= d.eduTarget.pct * 0.6 ? 'mid' : 'bad') : edu >= 0.5 ? 'good' : edu >= 0.25 ? 'mid' : 'bad';
      const um = M(1 - d.unemployment * 3);
      h += '<div class="cz-tiles">';
      const P = d.people;
      h += '<div class="cz-tile">' + BM.iconImg('people') + '<span class="cz-k">Invånare</span><span class="cz-v">' + BM.formatNumber(d.population) + '</span></div>';
      h += '<div class="cz-tile">' + BM.iconImg('calendar') + '<span class="cz-k">Snittålder</span><span class="cz-v">' + (P.total ? BM.formatDec(P.avgAge) + ' <small>år</small>' : '–') + '</span></div>';
      h +=
        '<div class="cz-tile">' + BM.iconImg('smile') + '<span class="cz-k">Trivsel</span><span class="cz-v">' + (d.population ? pct(d.happiness) + ' <small class="' + hm.cls + '">' + hm.word + '</small>' : '–') + '</span>' +
        (d.population ? meter('Trivsel', d.happiness, hm.cls) : '') + '</div>';
      h +=
        '<div class="cz-tile">' + BM.iconImg('school') + '<span class="cz-k">Utbildningsnivå</span><span class="cz-v">' + pct(edu) + '</span>' +
        meter('Utbildningsnivå', edu, eduCls, d.eduTarget ? d.eduTarget.pct / 100 : null) +
        (d.eduTarget ? '<span class="cz-note">Mål för ' + esc(d.eduTarget.name) + ': ' + d.eduTarget.pct + ' %</span>' : '') + '</div>';
      h +=
        '<div class="cz-tile">' + BM.iconImg('coin') + '<span class="cz-k">Arbetslöshet</span><span class="cz-v">' + pct(d.unemployment) + ' <small class="' + um.cls + '">' + (d.unemployment < 0.05 ? 'Låg' : d.unemployment < 0.15 ? 'Måttlig' : 'Hög') + '</small></span></div>';
      h += '</div>';

      // Inflyttning och vad som bromsar den
      const mv = d.moving;
      h +=
        '<div class="cz-move ' + mv.cls + '">' + BM.iconImg('people', '', 3) + '<div><strong>Inflyttning: upp till ' + BM.formatNumber(mv.perMonth) + ' nya invånare i månaden</strong>' +
        '<span class="cz-move-facts">' + BM.formatNumber(mv.free) + ' lediga bostadsplatser, även i hus som byggs' + (mv.waiting ? ' · ' + BM.formatNumber(mv.waiting) + ' väntar på bostad' : '') + '</span>' +
        '<span>' + esc(mv.text) + '</span></div></div>';

      if (!d.population) {
        h += '<p class="cz-empty">' + BM.iconImg('info') + ' Ingen bor i staden ännu. Bygg vägar, el och vatten och zona bostäder – sedan flyttar de första invånarna in och berättar vad de tycker.</p>';
      } else {
        // Befolkning: åldersgrupper, födda och avlidna
        h += '<div class="cz-cols"><section><h3 class="cz-h">Åldersgrupper</h3><ul class="cz-pop">';
        h += P.groups.map((g) => barRow(g.label, g.range, g.n, g.share)).join('');
        h += '</ul><p class="cz-note">I år: ' + BM.formatNumber(P.births) + ' födda' + (P.deathsOn ? ' och ' + BM.formatNumber(P.deaths) + ' avlidna' : '') + '.';
        if (P.last.births || P.last.deaths) h += ' Förra året: ' + BM.formatNumber(P.last.births) + ' födda och ' + BM.formatNumber(P.last.deaths) + ' avlidna.';
        h += '</p></section><section><h3 class="cz-h">Har läst i stadens skolor</h3><ul class="cz-pop">';
        h += P.levels.map((l) => barRow(l.label, '', l.n, l.share, l.unlocked || l.n ? '' : 'Skolan är inte upplåst ännu')).join('');
        h += barRow('Når ett bibliotek', '', P.library.n, P.library.share, P.library.unlocked ? '' : 'Biblioteket är inte upplåst ännu');
        h += '</ul><p class="cz-note">Andel av alla invånare. Barn läser i rätt ålder. Vuxna kan läsa in alla nivåer utom förskolan, men det går långsammare.</p></section></div>';

        // Önskemål
        h += '<h3 class="cz-h">Invånarna önskar</h3>';
        if (d.wishes.length) {
          h += '<ul class="cz-wishes">' + d.wishes.map((w) => '<li>' + BM.iconImg(w.icon, '', 3) + '<div><q>' + esc(w.quote) + '</q><span class="cz-advice"><strong>' + esc(w.label) + ':</strong> ' + esc(w.advice) + '</span></div></li>').join('') + '</ul>';
        } else h += '<p class="cz-happy">' + BM.iconImg('check') + ' Invånarna har inga stora klagomål just nu – bra jobbat, borgmästare!</p>';
        if (d.praise.length) {
          h += '<ul class="cz-praise">' + d.praise.map((p) => '<li>' + BM.iconImg(p.icon) + '<q>' + esc(p.quote) + '</q></li>').join('') + '</ul>';
        }

        // Nöjdhet per område
        h += '<h3 class="cz-h">Nöjdhet per område</h3><ul class="cz-rows">';
        h += d.areas
          .map((a) => '<li>' + BM.iconImg(a.icon) + '<span class="cz-l">' + esc(a.label) + '</span>' + meter(a.label, a.value, a.mood.cls) + '<span class="cz-p">' + pct(a.value) + '</span><span class="cz-w ' + a.mood.cls + '">' + a.mood.word + '</span></li>')
          .join('');
        h += '</ul>';
        if (d.locked.length) {
          h += '<p class="cz-locked">' + BM.iconImg('lock') + ' Låses upp senare: ' + d.locked.map((l) => esc(l.label) + (l.milestone ? ' (' + esc(l.milestone) + ')' : '')).join(', ') + '</p>';
        }
      }

      // Utbildning
      if (d.schools.length) {
        h += '<h3 class="cz-h">Skolornas täckning</h3><ul class="cz-rows">';
        h += d.schools
          .map((s) => {
            const m = M(s.value);
            const seats = s.need > 0 ? BM.formatNumber(s.seats) + '/' + BM.formatNumber(s.need) + ' platser' : s.seats > 0 ? BM.formatNumber(s.seats) + ' platser' : 'ingen byggd';
            return '<li>' + BM.iconImg('school') + '<span class="cz-l">' + esc(s.label) + '</span>' + meter(s.label, s.value, m.cls) + '<span class="cz-p">' + pct(s.value) + '</span><span class="cz-w muted">' + seats + '</span></li>';
          })
          .join('');
        h += '</ul><p class="cz-note">Andel av invånarna som når en skola med plats. Ju fler skolformer som täcks, desto högre utbildningsnivå.</p>';
      }

      // Trivsel per zon
      if (d.zones.length) {
        h += '<h3 class="cz-h">Trivsel per zon</h3><ul class="cz-rows">';
        h += d.zones.map((z) => '<li><span class="cz-l">' + esc(z.label) + ' <span class="muted">(' + z.count + ')</span></span>' + meter('Trivsel ' + z.label, z.value, z.mood.cls) + '<span class="cz-p">' + pct(z.value) + '</span><span class="cz-w ' + z.mood.cls + '">' + z.mood.word + '</span></li>').join('');
        h += '</ul>';
      }
      this.body.innerHTML = h;
    }
  }

  BM.CitizensView = CitizensView;
})();
