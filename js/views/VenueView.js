/* Borgmästaren – inforutans delar för turism, evenemang och forskning samt turismens sammanfattning (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const row = (k, v) => '<div class="irow"><span class="ik">' + k + '</span><span class="iv">' + v + '</span></div>';

  /** Stjärnor som text för skärmläsare och som tecken på skärmen. */
  BM.starsHTML = function (n) {
    let s = '';
    for (let i = 0; i < 5; i++) s += '<span class="' + (i < n ? 'on' : 'off') + '">★</span>';
    return '<span class="stars" role="img" aria-label="' + n + ' av 5 stjärnor">' + s + '</span>';
  };

  /** Rader om vad byggnaden betyder för turismen: lockelse, läge och bäddar. */
  BM.tourInfoRows = function (b, sim) {
    const def = BM.BUILDINGS[b.type];
    const t = def.tour;
    const st = sim.stats.tourism;
    if (!t || !st || !st.on) {
      if (t && !BM.Tourism.on(sim)) return row('Turism', '<span class="muted">' + esc(BM.Milestones.featureLockText('tourism')) + '</span>');
      return '';
    }
    let h = '';
    if (t.attract || t.mountain || t.shore || t.coast) {
      const a = BM.Tourism.attractOf(sim, b);
      const bonus = BM.Tourism.placeBonus(sim, b);
      h += row('Lockar turister', a > 0 ? '<span class="ok">+' + BM.formatDec(a) + ' i lockelse</span>' + (bonus > 0 ? ' <span class="muted">(läget ger +' + BM.formatDec(bonus) + ')</span>' : '') : '<span class="muted">Inte just nu</span>');
      const tips = [];
      const w = sim.world;
      if (t.mountain && !BM.Tourism._near(w, b, 6, (k) => w.terrain[k] === BM.C.TERRAIN.MOUNTAIN)) tips.push('nära berg (+' + t.mountain + ')');
      if (t.shore && !w.waterAdjacent(b.x, b.y, b.w, b.h)) tips.push('vid vatten (+' + t.shore + ')');
      if (t.coast && sim.mapType !== 'coast' && sim.mapType !== 'archipelago') tips.push('på kust- och skärgårdskartor (+' + t.coast + ')');
      if (tips.length) h += row('', '<span class="muted">Lockar mer ' + esc(BM.listText(tips)) + '</span>');
    }
    if (t.beds) {
      const f = BM.Tourism.bedFactor(sim, b);
      const open = b.bedsOpen != null ? b.bedsOpen : Math.round(t.beds * f);
      h += row('Bäddar', BM.formatNumber(open) + (f < 1 ? ' <span class="muted">(av ' + t.beds + ', ' + Math.round(f * 100) + ' % öppet den här årstiden)</span>' : ''));
      h += row('Belagda', BM.bedMeter(b.bedsUsed || 0, open, st.full));
      h += row('Gäster', BM.formatNumber(b.guests || 0) + '/mån');
      h += row('Hela staden', BM.formatNumber(st.bedsUsed) + ' av ' + BM.formatNumber(st.beds) + ' bäddar belagda');
      h += BM.bedAdvice(st);
    }
    if (t.market) h += row('Marknadsföring', '<span class="ok">+' + Math.round(t.market * 100) + ' % turister</span> <span class="muted">(högst +' + Math.round(BM.TOURISM.marketMax * 100) + ' % totalt)</span>');
    if (def.research === 'obs') {
      const d = BM.Research.darkness(sim, b);
      h += row('Mörker', '<span class="' + (d >= 1 ? 'ok' : d >= 0.7 ? 'warn' : 'bad') + '">' + Math.round(d * 100) + ' %</span> <span class="muted">(stadens ljus stör, berg hjälper)</span>');
    }
    return h;
  };

  /** Mätare för belagda bäddar: "46 av 50 (92 %)". full = fler turister vill sova över än det finns bäddar. */
  BM.bedMeter = function (used, open, full) {
    const pct = open > 0 ? Math.round((used / open) * 100) : 0;
    const cls = full ? 'bad' : pct >= 75 ? 'mid' : 'good';
    return '<span class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><span style="width:' + pct + '%" class="' + cls + '"></span></span> ' + BM.formatNumber(used) + ' av ' + BM.formatNumber(open) + (full ? ' <span class="bad">(fullt)</span>' : ' (' + pct + ' %)');
  };

  /** Behöver staden fler bäddar? En rad med besked och hur många som saknas. */
  BM.bedAdvice = function (st) {
    if (!st || !st.on) return '';
    const more = Math.max(0, st.bedsNeeded - st.beds);
    if (st.full && more > 0) return row('Behov', '<span class="bad">Fullt – ca ' + BM.formatNumber(more) + ' bäddar till behövs. Bygg fler hotell eller campingar.</span>');
    if (st.beds === 0) return row('Behov', '<span class="warn">Inga bäddar – turisterna åker hem samma dag.</span>');
    if (st.bedsUsed >= st.beds * 0.75) return row('Behov', '<span class="warn">Nästan fullt – bygg fler bäddar om turismen växer.</span>');
    return row('Behov', '<span class="ok">Gott om lediga bäddar.</span>');
  };

  /** Evenemang som kan bokas i en arena, scen eller hall. */
  BM.venueSectionHTML = function (b, sim) {
    const def = BM.BUILDINGS[b.type];
    if (!def.venue) return '';
    const V = BM.Venues;
    const rep = V.rep(b);
    let h = '<section class="upg venue"><h3>' + BM.iconImg('ticket') + ' Evenemang</h3>';
    h += row('Rykte', '<span class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(rep) + '"><span style="width:' + Math.round(rep) + '%" class="' + (rep >= 60 ? 'good' : rep >= 30 ? 'mid' : 'bad') + '"></span></span> ' + Math.round(rep) + '/100');
    h += row('Platser', BM.formatNumber(def.venue.seats) + ' per dag' + (def.venue.outdoor ? ' <span class="muted">(utomhus – regn håller folk hemma)</span>' : ''));
    if (b.ev) {
      const E = BM.VENUE_EVENTS[b.ev.id];
      h += '<p class="venue-now ' + b.ev.phase + '">' + BM.iconImg(E.icon) + ' ' + (b.ev.phase === 'prep' ? '<strong>' + esc(E.name) + '</strong> är bokad. Förberedelserna pågår, ' + b.ev.days + (b.ev.days === 1 ? ' dag' : ' dagar') + ' kvar.' : '<strong>' + esc(E.name) + ' pågår!</strong> ' + BM.formatNumber(b.ev.visitors) + ' besökare' + (b.ev.rain ? ' (regnet håller en del hemma)' : '') + '.') + '</p>';
    } else if (b.evLast) {
      const L = b.evLast;
      const E = BM.VENUE_EVENTS[L.id];
      if (E) h += '<p class="muted small">Senast: ' + esc(E.name.toLowerCase()) + ' i ' + BM.C.MONTHS_LONG[L.m] + ' – ' + BM.formatNumber(L.visitors) + ' besökare (' + L.fill + ' % fullt), ' + BM.formatMoney(L.income) + ' i biljettintäkter' + (L.rain ? ', regn' : '') + '.</p>';
    }
    const li = V.list(b.type).map((E) => {
      const st = V.state(sim, b, E.id);
      const id = b.id + ':' + E.id;
      let right;
      if (st.id === 'busy') right = '<span class="warn">' + (st.phase === 'prep' ? 'Bokad' : 'Pågår') + '</span>';
      else {
        const ready = st.id === 'ready';
        const price = BM.formatMoney(E.cost);
        const lines = ready ? ['Boka', price] : st.id === 'poor' ? [price, 'Saknar ' + BM.formatMoney(st.missing)] : [price, BM.iconImg('lock') + ' Vänta'];
        right = '<button type="button" class="btn small upg-' + st.id + '" data-action="venue" data-id="' + id + '"' + (ready ? '' : ' aria-disabled="true" title="' + esc(st.reason) + '"') + ' aria-label="Boka ' + esc(E.name.toLowerCase()) + ' för ' + price + '. ' + (ready ? '' : esc(st.reason) + ' ') + esc(E.desc) + '"><b>' + lines[0] + '</b><small>' + lines[1] + '</small></button>';
      }
      const exp = V.expected(sim, b, E.id);
      const info = E.desc + ' ' + E.prep + ' dagars förberedelser' + (E.days > 1 ? ', pågår ' + E.days + ' dagar' : '') + '. Väntat: ca ' + BM.formatNumber(exp.visitors) + ' besökare' + (exp.full ? ' (fullsatt)' : '') + ', ca ' + BM.formatMoney(exp.visitors * E.share) + ' tillbaka i biljetter.';
      return '<li class="' + st.id + '">' + BM.iconImg(E.icon) + '<div><strong>' + esc(E.name) + '</strong><span>' + esc(info) + (st.id === 'wait' ? ' <em class="warn">' + esc(st.reason) + '</em>' : '') + '</span></div>' + right + '</li>';
    });
    h += '<ul class="upg-list">' + li.join('') + '</ul></section>';
    return h;
  };

  /** Forskningsprojekt i observatoriet eller forskningslabbet. */
  BM.researchSectionHTML = function (b, sim) {
    const def = BM.BUILDINGS[b.type];
    if (!def.research) return '';
    const R = BM.Research;
    let h = '<section class="upg venue research"><h3>' + BM.iconImg(def.research === 'obs' ? 'telescope' : 'flask') + ' Forskningsprojekt</h3>';
    const sp = R.speed(sim, b);
    h += row('Forskningstakt', '<span class="' + (sp >= 0.95 ? 'ok' : sp >= 0.6 ? 'warn' : 'bad') + '">' + Math.round(sp * 100) + ' %</span>' + (def.research === 'obs' ? ' <span class="muted">(utbildning, el och mörker)</span>' : ' <span class="muted">(utbildning och el)</span>'));
    if (b.proj) {
      const p = R.byId(b.proj.id);
      const left = R.daysLeft(sim, b);
      const pct = Math.round((1 - b.proj.left / p.days) * 100);
      h += '<p class="venue-now live">' + BM.iconImg(p.icon) + ' <strong>' + esc(p.name) + '</strong> – ' + pct + ' % klart' + (left < Infinity ? ', ca ' + left + (left === 1 ? ' dag' : ' dagar') + ' kvar.' : ', står still (saknar el).') + '</p>';
    }
    const li = R.list(b.type).map((p) => {
      const st = R.state(sim, b, p.id);
      const id = b.id + ':' + p.id;
      let right;
      if (st.id === 'done') right = '<span class="upg-done">' + BM.iconImg('check') + ' Klart</span>';
      else if (st.id === 'busy') right = '<span class="warn">Pågår</span>';
      else {
        const ready = st.id === 'ready';
        const price = BM.formatMoney(p.cost);
        const lines = ready ? ['Starta', price] : st.id === 'poor' ? [price, 'Saknar ' + BM.formatMoney(st.missing)] : [price, BM.iconImg('lock') + ' Vänta'];
        right = '<button type="button" class="btn small upg-' + st.id + '" data-action="project" data-id="' + id + '"' + (ready ? '' : ' aria-disabled="true" title="' + esc(st.reason) + '"') + ' aria-label="Starta ' + esc(p.name.toLowerCase()) + ' för ' + price + '. ' + (ready ? '' : esc(st.reason) + ' ') + esc(p.fact) + '."><b>' + lines[0] + '</b><small>' + lines[1] + '</small></button>';
      }
      return '<li class="' + st.id + '">' + BM.iconImg(p.icon) + '<div><strong>' + esc(p.name) + '</strong><span>' + esc(p.fact) + (st.id === 'done' ? '' : ' · ' + p.days + ' forskningsdagar') + (st.id === 'wait' ? ' <em class="warn">' + esc(st.reason) + '</em>' : '') + '</span></div>' + right + '</li>';
    });
    h += '<ul class="upg-list">' + li.join('') + '</ul></section>';
    return h;
  };

  /** Turismens sammanfattning (rutan till höger när Turism-fliken är öppen). */
  BM.tourismNetHTML = function (sim) {
    const t = sim.stats.tourism;
    if (!t || !t.on) return '<p class="muted small">' + esc(BM.Milestones.featureLockText('tourism')) + '</p>';
    const inc = BM.Tourism.income(sim);
    return (
      '<div class="net-sub">' + BM.starsHTML(t.stars) + ' ' + esc(BM.Tourism.STAR_NAMES[t.stars]) + '</div>' +
      row('Besökare', BM.formatNumber(t.visitors) + '/mån') +
      row('Sover över', BM.formatNumber(t.guests) + ' <span class="muted">av ' + BM.formatNumber(t.wantStay) + ' som vill</span>') +
      row('Belagda bäddar', BM.bedMeter(t.bedsUsed, t.beds, t.full)) +
      BM.bedAdvice(t) +
      (t.lost > 0 ? row('Utan bädd', '<span class="bad">' + BM.formatNumber(t.lost) + ' åkte vidare</span>') : '') +
      row('Lockelse', BM.formatDec(t.attract) + ' poäng') +
      row('Intäkter', '<span class="ok">+' + BM.formatMoney(inc.hotel + inc.shop) + '/mån</span>') +
      '<p class="muted small">Sevärdheter lockar turister. Hotell och camping ger dem bäddar, så att de stannar längre och handlar mer. Mer i budgetens flik Turism.</p>'
    );
  };
})();
