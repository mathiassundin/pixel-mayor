/* Borgmästaren – budgetpanel: grafer, skatter/avgifter, stadsdelar och service (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const esc = (s) => BM.esc(s);

  // Diagramfärger (validerade mot den mörka panelytan)
  const VIZ = {
    surface: '#1c1814',
    grid: '#3a332c',
    axis: '#5a5048',
    text: '#f3ead8',
    text2: '#c9bda6',
    s1: '#338ced', // intäkter / huvudserie
    s2: '#e76624' // kostnader
  };

  function compact(v) {
    const a = Math.abs(v);
    if (a >= 10000) return (v / 1000).toFixed(a >= 100000 ? 0 : 1).replace('.', ',').replace(',0', '') + ' tn';
    return BM.formatNumber(v);
  }
  function niceMax(v) {
    if (v <= 0) return 10;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
    return 10 * p;
  }

  /* ======================= Canvasdiagram med hovring ======================= */
  class Chart {
    /**
     * cfg: { title, labels, series:[{name,color,values}], kind:'bars'|'line', max (valfri), unit, fmt }
     */
    constructor(cfg) {
      this.cfg = cfg;
      this.el = document.createElement('figure');
      this.el.className = 'viz';
      const legend = cfg.series.length > 1 ? '<div class="viz-legend">' + cfg.series.map((s) => '<span><i style="background:' + s.color + '"></i>' + esc(s.name) + '</span>').join('') + '</div>' : '';
      this.el.innerHTML =
        '<figcaption class="viz-title">' + esc(cfg.title) + '</figcaption>' + legend +
        '<div class="viz-plot"><canvas role="img" aria-label="' + esc(cfg.aria || cfg.title) + '"></canvas><div class="viz-tip" hidden></div></div>' +
        '<details class="viz-table"><summary>Visa som tabell</summary>' + this._table() + '</details>';
      this.canvas = this.el.querySelector('canvas');
      this.tip = this.el.querySelector('.viz-tip');
      this.hover = -1;
      this.canvas.addEventListener('pointermove', (e) => this._move(e));
      this.canvas.addEventListener('pointerleave', () => {
        this.hover = -1;
        this.tip.hidden = true;
        this.draw();
      });
    }

    _table() {
      const c = this.cfg;
      const fmt = c.fmt || BM.formatNumber;
      let h = '<table><thead><tr><th scope="col">Månad</th>' + c.series.map((s) => '<th scope="col">' + esc(s.name) + '</th>').join('') + '</tr></thead><tbody>';
      c.labels.forEach((l, i) => {
        h += '<tr><th scope="row">' + esc(l) + '</th>' + c.series.map((s) => '<td>' + fmt(s.values[i]) + '</td>').join('') + '</tr>';
      });
      return h + '</tbody></table>';
    }

    layout() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(240, this.canvas.parentElement.clientWidth);
      const h = 170;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.W = w;
      this.H = h;
      this.dpr = dpr;
      this.draw();
    }

    _geom() {
      const pad = { l: 52, r: 54, t: 10, b: 24 };
      const n = this.cfg.labels.length;
      const pw = this.W - pad.l - pad.r;
      const ph = this.H - pad.t - pad.b;
      let max = this.cfg.max;
      if (max == null) {
        let m = 0;
        for (const s of this.cfg.series) for (const v of s.values) m = Math.max(m, v);
        max = niceMax(m * 1.08);
      }
      return { pad: pad, n: n, pw: pw, ph: ph, max: max, band: pw / Math.max(1, n) };
    }

    draw() {
      const ctx = this.canvas.getContext('2d');
      const g = this._geom();
      const c = this.cfg;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = VIZ.surface;
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.font = '12px system-ui, "Segoe UI", sans-serif';
      // Rutnät och y-axel
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let k = 0; k <= 4; k++) {
        const v = (g.max * k) / 4;
        const y = Math.round(g.pad.t + g.ph - (v / g.max) * g.ph) + 0.5;
        ctx.strokeStyle = k === 0 ? VIZ.axis : VIZ.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(g.pad.l, y);
        ctx.lineTo(g.pad.l + g.pw, y);
        ctx.stroke();
        ctx.fillStyle = VIZ.text2;
        ctx.fillText(compact(v) + (c.unit && k === 4 ? ' ' + c.unit : ''), g.pad.l - 6, y);
      }
      // x-etiketter
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      c.labels.forEach((l, i) => {
        if (g.n > 8 && i % 2 === 1 && i !== g.n - 1) return;
        ctx.fillStyle = i === this.hover ? VIZ.text : VIZ.text2;
        ctx.fillText(l, g.pad.l + g.band * (i + 0.5), g.pad.t + g.ph + 6);
      });
      if (this.hover >= 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(g.pad.l + g.band * this.hover, g.pad.t, g.band, g.ph);
      }
      const yOf = (v) => g.pad.t + g.ph - (Math.max(0, v) / g.max) * g.ph;
      if (c.kind === 'bars') {
        const ns = c.series.length;
        const bw = Math.min(24, (g.band - 6 - (ns - 1) * 2) / ns);
        c.series.forEach((s, si) => {
          s.values.forEach((v, i) => {
            const x0 = g.pad.l + g.band * (i + 0.5) - (ns * bw + (ns - 1) * 2) / 2 + si * (bw + 2);
            const y = yOf(v);
            const hgt = g.pad.t + g.ph - y;
            if (hgt <= 0) return;
            const r = Math.min(4, bw / 2, hgt);
            ctx.fillStyle = s.color;
            ctx.globalAlpha = this.hover >= 0 && this.hover !== i ? 0.55 : 1;
            ctx.beginPath();
            ctx.moveTo(x0, g.pad.t + g.ph);
            ctx.lineTo(x0, y + r);
            ctx.quadraticCurveTo(x0, y, x0 + r, y);
            ctx.lineTo(x0 + bw - r, y);
            ctx.quadraticCurveTo(x0 + bw, y, x0 + bw, y + r);
            ctx.lineTo(x0 + bw, g.pad.t + g.ph);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
          });
        });
      } else {
        for (const s of c.series) {
          const pts = s.values.map((v, i) => [g.pad.l + g.band * (i + 0.5), yOf(v)]);
          // Svag ytfyllnad
          ctx.globalAlpha = 0.1;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.moveTo(pts[0][0], g.pad.t + g.ph);
          for (const p of pts) ctx.lineTo(p[0], p[1]);
          ctx.lineTo(pts[pts.length - 1][0], g.pad.t + g.ph);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 2;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.beginPath();
          pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
          ctx.stroke();
          const mark = (p) => {
            ctx.fillStyle = VIZ.surface;
            ctx.beginPath();
            ctx.arc(p[0], p[1], 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(p[0], p[1], 4, 0, Math.PI * 2);
            ctx.fill();
          };
          const last = pts[pts.length - 1];
          mark(last);
          // Värde vid linjens slut
          ctx.fillStyle = VIZ.text;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText((c.fmt || compact)(s.values[s.values.length - 1]), last[0] + 9, last[1]);
          if (this.hover >= 0) {
            const p = pts[this.hover];
            ctx.strokeStyle = 'rgba(243,234,216,0.35)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.round(p[0]) + 0.5, g.pad.t);
            ctx.lineTo(Math.round(p[0]) + 0.5, g.pad.t + g.ph);
            ctx.stroke();
            mark(p);
          }
        }
      }
    }

    _move(e) {
      const r = this.canvas.getBoundingClientRect();
      const g = this._geom();
      const x = e.clientX - r.left;
      const i = Math.floor((x - g.pad.l) / g.band);
      if (i < 0 || i >= g.n) {
        this.hover = -1;
        this.tip.hidden = true;
        this.draw();
        return;
      }
      this.hover = i;
      this.draw();
      const fmt = this.cfg.fmt || BM.formatNumber;
      this.tip.innerHTML = '<strong>' + esc(this.cfg.labels[i]) + '</strong>' + this.cfg.series.map((s) => '<span><i style="background:' + s.color + '"></i>' + esc(s.name) + ': ' + fmt(s.values[i]) + '</span>').join('');
      this.tip.hidden = false;
      const tx = Math.min(this.W - this.tip.offsetWidth - 4, g.pad.l + g.band * (i + 0.5) + 10);
      this.tip.style.left = Math.max(4, tx) + 'px';
      this.tip.style.top = '6px';
    }
  }
  BM.Chart = Chart;

  /* ======================= Budgetdialogen ======================= */
  const TABS = [
    { id: 'overview', label: 'Översikt' },
    { id: 'economy', label: 'Intäkter & kostnader' },
    { id: 'taxes', label: 'Skatter & avgifter' },
    { id: 'loans', label: 'Lån' },
    { id: 'districts', label: 'Stadsdelar' },
    { id: 'services', label: 'Service' },
    { id: 'tourism', label: 'Turism' }
  ];

  class BudgetView {
    constructor(game) {
      this.g = game;
      this.tab = 'overview';
      this.charts = [];
    }

    get sim() {
      return this.g.sim;
    }

    /** opts.point: peka ut det första lånet som går att ta (från onboardingen). opts.district: visa och fokusera en stadsdel. */
    open(tab, opts) {
      if (tab) this.tab = tab;
      this.pointLoan = !!(opts && opts.point);
      this.focusDistrict = (opts && opts.district) || null;
      const node = document.createElement('div');
      node.className = 'budget';
      node.innerHTML =
        '<div class="tabs" role="tablist" aria-label="Budgetflikar">' +
        TABS.map((t) => '<button type="button" role="tab" id="tab-' + t.id + '" aria-controls="tabpanel" data-tab="' + t.id + '">' + t.label + '</button>').join('') +
        '</div><div id="tabpanel" class="tabpanel" role="tabpanel" tabindex="0"></div>';
      this.node = node;
      node.querySelector('.tabs').addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (b) this.show(b.dataset.tab, true);
      });
      node.querySelector('.tabs').addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const i = TABS.findIndex((t) => t.id === this.tab);
        const n = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
        this.show(n.id, true);
      });
      this._onResize = () => this.charts.forEach((c) => c.layout());
      window.addEventListener('resize', this._onResize);
      this.g.dialog.open({
        title: 'Budget – ' + this.sim.cityName,
        node: node,
        wide: true,
        cls: 'budget-dialog',
        actions: [{ label: 'Stäng', kind: 'primary' }],
        onOpen: () => this.show(this.tab, false),
        initialFocus: this.focusDistrict ? '#dp-' + this.focusDistrict : '[role=tab][aria-selected="true"]',
        onClose: () => window.removeEventListener('resize', this._onResize)
      });
    }

    show(tab, focus) {
      this.tab = tab;
      this.charts = [];
      this.node.querySelectorAll('[role=tab]').forEach((b) => {
        const on = b.dataset.tab === tab;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
        if (on && focus) b.focus();
      });
      // Ny panel varje gång så att gamla händelselyssnare inte ligger kvar
      const old = this.node.querySelector('#tabpanel');
      const panel = old.cloneNode(false);
      old.replaceWith(panel);
      panel.setAttribute('aria-labelledby', 'tab-' + tab);
      this['render_' + tab](panel);
      requestAnimationFrame(() => this.charts.forEach((c) => c.layout()));
    }

    /* ---------------- Översikt ---------------- */
    render_overview(p) {
      const s = this.sim.stats;
      const h = this.sim.history;
      const lm = s.lastMonth;
      const net = lm.income - lm.expense;
      const tile = (label, value, cls) => '<div class="stat-tile"><span class="st-label">' + label + '</span><span class="st-value ' + (cls || '') + '">' + value + '</span></div>';
      p.insertAdjacentHTML(
        'beforeend',
        '<div class="tiles">' +
          tile('Kassa', BM.formatMoney(this.sim.cash)) +
          tile('Netto förra månaden', (net >= 0 ? '+' : '') + BM.formatMoney(net), net >= 0 ? 'ok' : 'bad') +
          tile('Invånare', BM.formatNumber(s.population)) +
          tile('Trivsel', s.population ? Math.round(s.happiness) + ' %' : '–') +
          tile('Utbildningsnivå', Math.round((s.education || 0) * 100) + ' %') +
          tile('Arbetslöshet', Math.round(s.unemployment * 100) + ' %') +
          '</div>'
      );
      if (!h.length) {
        p.insertAdjacentHTML('beforeend', '<p class="muted">Graferna visas efter första månadsskiftet. De visar de senaste 12 månaderna.</p>');
        return;
      }
      const labels = h.map((e) => BM.C.MONTHS[e.month] + (h.length > 1 && e.month === 0 ? ' År ' + e.year : ''));
      const money = (v) => BM.formatMoney(v);
      const charts = [
        new Chart({ title: 'Kassaflöde per månad – intäkter och driftskostnader', aria: 'Stapeldiagram över intäkter och kostnader de senaste ' + h.length + ' månaderna', labels: labels, kind: 'bars', fmt: money, series: [
          { name: 'Intäkter', color: VIZ.s1, values: h.map((e) => e.income) },
          { name: 'Kostnader', color: VIZ.s2, values: h.map((e) => e.expense) }
        ] }),
        new Chart({ title: 'Invånarantal', aria: 'Linjediagram över invånarantalet', labels: labels, kind: 'line', series: [{ name: 'Invånare', color: VIZ.s1, values: h.map((e) => e.population) }] }),
        new Chart({ title: 'Genomsnittligt välmående (trivsel i %)', aria: 'Linjediagram över trivseln', labels: labels, kind: 'line', max: 100, fmt: (v) => v + ' %', series: [{ name: 'Trivsel', color: VIZ.s1, values: h.map((e) => e.happiness) }] })
      ];
      const wrap = document.createElement('div');
      wrap.className = 'viz-grid';
      for (const c of charts) {
        wrap.appendChild(c.el);
        this.charts.push(c);
      }
      p.appendChild(wrap);
    }

    /* ---------------- Intäkter & kostnader ---------------- */
    render_economy(p) {
      const est = this.sim.monthlyBreakdown();
      const b = est.breakdown;
      const row = (k, v, cls) => '<tr><th scope="row">' + k + '</th><td class="' + cls + '">' + (cls === 'bad' && v ? '−' : cls === 'ok' && v ? '+' : '') + BM.formatMoney(v) + '</td></tr>';
      p.innerHTML =
        '<div class="eco-grid"><section><h3>Intäkter (prognos)</h3><table class="eco">' +
        row('Skatt bostäder', b.incRes, 'ok') + row('Skatt butiker', b.incCom, 'ok') + row('Skatt kontor', b.incOff, 'ok') + row('Skatt industri', b.incInd, 'ok') + row('Skatt hi-tech', b.incTech, 'ok') + row('Jordbruk', b.incFarm, 'ok') +
        row('Avgift skola & förskola', b.feeSchool, 'ok') + row('Avgift vård & omsorg', b.feeHealth, 'ok') + row('Avgift räddning & polis', b.feeRescue, 'ok') + row('Avgift driftdepå', b.feeDepot, 'ok') + row('Avgift kultur', b.feeCulture, 'ok') + row('Entré sportarenor', b.feeSport, 'ok') + row('Biljettintäkter buss', b.incTransit, 'ok') +
        (b.incHotel || b.incTourShop ? row('Turistskatt (hotellnätter)', b.incHotel, 'ok') + row('Skatt på turisternas inköp', b.incTourShop, 'ok') : '') +
        row('Eltaxa', b.utilPower, 'ok') + row('Vattentaxa', b.utilWater, 'ok') + row('Avloppstaxa', b.utilSewage, 'ok') + row('Sophämtning', b.utilGarbage, 'ok') +
        (b.incDecisions ? row('Avtal från beslut', b.incDecisions, 'ok') : '') +
        '<tr class="sum"><th scope="row">Summa</th><td class="ok">' + BM.formatMoney(est.income) + '</td></tr></table></section>' +
        '<section><h3>Kostnader (prognos)</h3><table class="eco">' +
        row('Kraftverk & vattenverk', b.upBuild, 'bad') + row('Service & skolor', b.upService, 'bad') + row('Stadsbyggnader', b.upCivic, 'bad') + row('Kollektivtrafik', b.upTransit, 'bad') + row('Parker, sport & dekor', b.upLeisure, 'bad') + (b.upTourism ? row('Turism & evenemang', b.upTourism, 'bad') : '') + row('Vägar', b.upRoads, 'bad') + row('Broar', b.upBridges, 'bad') + row('Kraftledningar', b.upLines, 'bad') + row('Vattenrör', b.upPipes, 'bad') +
        row('Amortering på lån', b.loanAmort, 'bad') + row('Ränta på lån', b.loanInterest, 'bad') +
        (b.upDecisions ? row('Åtaganden från beslut', b.upDecisions, 'bad') : '') +
        '<tr class="sum"><th scope="row">Summa</th><td class="bad">' + BM.formatMoney(est.expense) + '</td></tr>' +
        '<tr class="sum"><th scope="row">Netto</th><td class="' + (est.income - est.expense >= 0 ? 'ok' : 'bad') + '">' + BM.formatMoney(est.income - est.expense) + '</td></tr></table></section></div>';
    }

    /* ---------------- Turism ---------------- */
    render_tourism(p) {
      const sim = this.sim;
      if (!BM.Tourism.on(sim)) {
        p.innerHTML = this._locked(this.g.app.sprites.toolIcon('feature_tourism'), 'Turismen är låst', BM.Milestones.featureLockText('tourism'), 'Då kan du bygga hotell, camping, sevärdheter och arenor för evenemang under Turism & evenemang.');
        return;
      }
      const t = BM.Tourism.compute(sim);
      const inc = BM.Tourism.income(sim);
      const T = BM.TOURISM;
      const tile = (label, value, cls) => '<div class="stat-tile"><span class="st-label">' + label + '</span><span class="st-value ' + (cls || '') + '">' + value + '</span></div>';
      const next = T.stars[t.stars];
      let html =
        '<div class="tour-head">' + BM.starsHTML(t.stars) + '<div><strong>' + esc(BM.Tourism.STAR_NAMES[t.stars]) + '</strong><span class="muted">' + (next ? BM.formatNumber(next) + ' besökare i månaden ger ' + (t.stars + 1) + ' stjärnor' : 'Högsta betyget') + '</span></div></div>' +
        '<div class="tiles">' +
        tile('Besökare per månad', BM.formatNumber(t.visitors)) +
        tile('Sover över', BM.formatNumber(t.guests)) +
        tile('Dagsbesökare', BM.formatNumber(t.day + t.family)) +
        tile('Belagda bäddar', BM.formatNumber(t.bedsUsed) + ' <small>av ' + BM.formatNumber(t.beds) + '</small>', t.full ? 'bad' : t.bedsUsed >= t.beds * 0.75 ? 'warn' : '') +
        tile('Intäkter per månad', '+' + BM.formatMoney(inc.hotel + inc.shop), 'ok') +
        tile('Utan bädd', BM.formatNumber(t.lost), t.lost > 0 ? 'bad' : 'ok') +
        '</div>';
      // Vad som lockar turisterna
      const rows = t.sources.map((s) => '<tr><th scope="row">' + esc(s.name) + (s.n > 1 ? ' <span class="muted">×' + s.n + '</span>' : '') + '</th><td>' + BM.formatDec(s.attract) + '</td></tr>');
      if (t.nature) rows.push('<tr><th scope="row">Naturen <span class="muted">(karttyp och berg på din mark)</span></th><td>' + BM.formatDec(t.nature) + '</td></tr>');
      if (t.science) rows.push('<tr><th scope="row">Forskning <span class="muted">(kometen)</span></th><td>' + BM.formatDec(t.science) + '</td></tr>');
      html +=
        '<div class="eco-grid"><section><h3>Vad som lockar</h3><table class="eco"><thead><tr><th scope="col">Sevärdhet</th><th scope="col">Lockelse</th></tr></thead><tbody>' + rows.join('') +
        '<tr class="sum"><th scope="row">Summa</th><td>' + BM.formatDec(t.attract) + '</td></tr></tbody></table>' +
        '<p class="muted small">Flera av samma sort lockar mindre: den andra ger ' + Math.round(T.same[1] * 100) + ' % och de följande ' + Math.round(T.same[2] * 100) + ' %.</p></section>';
      // Hur staden uppfattas och vart pengarna går
      const fee = sim.taxes.fees.tourism;
      html +=
        '<section><h3>Resmålet</h3><table class="eco">' +
        '<tr><th scope="row">Stadens dragningskraft</th><td class="' + (t.appeal >= 0.9 ? 'ok' : t.appeal >= 0.6 ? 'warn' : 'bad') + '">' + Math.round(t.appeal * 100) + ' %</td></tr>' +
        '<tr><th scope="row">Marknadsföring (turistbyråer)</th><td>+' + Math.round(t.market * 100) + ' %</td></tr>' +
        '<tr><th scope="row">Årstid (' + esc(sim.season.name.toLowerCase()) + ')</th><td>' + Math.round((T.season[sim.season.id] || 1) * 100) + ' %</td></tr>' +
        '<tr><th scope="row">Besökare från evenemang i månaden</th><td>' + BM.formatNumber(t.events) + '</td></tr>' +
        '<tr><th scope="row">Turistskatt ' + String(fee).replace('.', ',') + ' kr/natt × ' + BM.formatNumber(t.nights) + ' nätter</th><td class="ok">+' + BM.formatMoney(inc.hotel) + '</td></tr>' +
        '<tr><th scope="row">Skatt på turisternas inköp</th><td class="ok">+' + BM.formatMoney(inc.shop) + '</td></tr>' +
        '</table><p class="muted small">Dragningskraften beror på trivsel, brottslighet och luften. Turistskatten ändrar du under Skatter & avgifter – en hög skatt skrämmer bort turister.</p></section></div>';
      // Tips
      const tips = [];
      if (t.lost > 0) tips.push(BM.formatNumber(t.lost) + ' turister hittade ingen bädd. Bygg hotell eller camping.');
      else if (t.beds === 0) tips.push('Utan hotell eller camping åker alla turister hem samma dag. Bygg ett hotell så stannar de och handlar mer.');
      if (t.appeal < 0.7) tips.push('Låg trivsel, brottslighet eller dålig luft skrämmer bort turister.');
      if (t.market < T.marketMax - 0.001) tips.push('En turistbyrå marknadsför staden och ger fler besökare.');
      if (!t.sources.some((s) => BM.BUILDINGS[s.type].venue)) tips.push('Arenor, scener och konserthus kan hålla evenemang som lockar tusentals besökare. Klicka på byggnaden för att boka.');
      if (BM.feePressure(fee, BM.FEE_KEYS.find((f) => f.key === 'tourism')) > 0.3) tips.push('Turistskatten är hög och gör att färre kommer.');
      if (tips.length) html += '<h3>Så lockar du fler</h3><ul class="tour-tips">' + tips.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>';
      // Boende: varje hotell och camping med bäddar och beläggning, och totalen
      const stays = Array.from(sim.world.buildings.values()).filter((b) => { const d = BM.BUILDINGS[b.type]; return d.tour && d.tour.beds; });
      html += '<h3>Boende</h3>';
      if (stays.length) {
        html += '<table class="svc"><thead><tr><th scope="col">Hotell och campingar</th><th scope="col">Belagda bäddar</th><th scope="col">Gäster per månad</th></tr></thead><tbody>';
        for (const b of stays) {
          const d = BM.BUILDINGS[b.type];
          const open = b.bedsOpen || 0;
          const note = b.constr > 0 ? ' <span class="muted">(byggs)</span>' : open < d.tour.beds ? ' <span class="muted">(' + open + ' av ' + d.tour.beds + ' öppna)</span>' : '';
          html += '<tr><th scope="row"><button type="button" class="linkbtn" data-goto="' + b.x + ',' + b.y + '">' + esc(d.name) + '</button>' + note + '</th><td>' + BM.bedMeter(b.bedsUsed || 0, open, t.full && open > 0) + '</td><td>' + BM.formatNumber(b.guests || 0) + '</td></tr>';
        }
        html += '<tr class="sum"><th scope="row">Totalt</th><td>' + BM.bedMeter(t.bedsUsed, t.beds, t.full) + '</td><td>' + BM.formatNumber(t.guests) + '</td></tr></tbody></table>';
      }
      const more = Math.max(0, t.bedsNeeded - t.beds);
      html += '<p class="' + (t.full && more > 0 ? 'bad' : 'muted') + '">' + (t.full && more > 0 ? 'Alla bäddar är fulla. Turisterna skulle behöva ca ' + BM.formatNumber(t.bedsNeeded) + ' bäddar – ' + BM.formatNumber(more) + ' fler än i dag. Ett hotell har ' + BM.BUILDINGS.hotell.tour.beds + ', ett lyxhotell ' + BM.BUILDINGS.lyxhotell.tour.beds + ' och en camping ' + BM.BUILDINGS.camping.tour.beds + ' (mest på sommaren).' : stays.length ? 'Turisterna behöver just nu ca ' + BM.formatNumber(t.bedsNeeded) + ' bäddar. Belagda bäddar räknas en vanlig natt den här månaden.' : 'Staden har inga hotell eller campingar ännu.') + '</p>';
      // Arenor och scener
      const venues = Array.from(sim.world.buildings.values()).filter((b) => BM.BUILDINGS[b.type].venue && b.constr === 0);
      if (venues.length) {
        html += '<h3>Arenor och scener</h3><table class="svc"><thead><tr><th scope="col">Byggnad</th><th scope="col">Rykte</th><th scope="col">Just nu</th></tr></thead><tbody>';
        for (const b of venues) {
          const rep = Math.round(BM.Venues.rep(b));
          const ev = b.ev ? BM.VENUE_EVENTS[b.ev.id] : null;
          html += '<tr><th scope="row"><button type="button" class="linkbtn" data-goto="' + b.x + ',' + b.y + '">' + esc(BM.BUILDINGS[b.type].name) + '</button></th><td><span class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + rep + '"><span style="width:' + rep + '%" class="' + (rep >= 60 ? 'good' : rep >= 30 ? 'mid' : 'bad') + '"></span></span> ' + rep + '</td><td>' + (ev ? esc(ev.name) + (b.ev.phase === 'prep' ? ' om ' + b.ev.days + ' d' : ' pågår') : '<span class="muted">Ledig</span>') + '</td></tr>';
        }
        html += '</tbody></table>';
      }
      p.innerHTML = html;
      p.addEventListener('click', (e) => {
        const g = e.target.closest('[data-goto]');
        if (!g) return;
        const [x, y] = g.dataset.goto.split(',').map(Number);
        this.g.dialog.close();
        this.g.showPlace(x, y);
      });
      const h = sim.tourism.hist;
      if (h.length) {
        const labels = h.map((e) => BM.C.MONTHS[e.m] + (h.length > 1 && e.m === 0 ? ' År ' + e.y : ''));
        const c = new Chart({ title: 'Besökare per månad', aria: 'Linjediagram över turisterna de senaste ' + h.length + ' månaderna', labels: labels, kind: 'line', series: [{ name: 'Besökare', color: VIZ.s1, values: h.map((e) => e.v) }] });
        const wrap = document.createElement('div');
        wrap.className = 'viz-grid';
        wrap.appendChild(c.el);
        this.charts.push(c);
        p.appendChild(wrap);
      }
    }

    /* ---------------- Skatter & avgifter ---------------- */
    _slider(group, def, value, hint) {
      const id = 'sl-' + group + '-' + def.key;
      const step = def.step || 1;
      const unit = def.unit || '%';
      return (
        '<div class="slider-row"><label for="' + id + '">' + esc(def.name) + '</label>' +
        '<input type="range" id="' + id + '" data-group="' + group + '" data-key="' + def.key + '" min="0" max="' + def.max + '" step="' + step + '" value="' + value + '" aria-describedby="' + id + '-h">' +
        '<output for="' + id + '">' + String(value).replace('.', ',') + ' ' + unit + '</output>' +
        '<span class="sl-hint" id="' + id + '-h">' + hint(value, def) + '</span></div>'
      );
    }

    _hint(v, def) {
      const p = BM.feePressure(v, def);
      if (p > 0.6) return '<span class="bad">Mycket hög – sänker trivseln' + (def.unit && def.unit !== '%' ? ' och minskar räckvidden' : ' och bromsar inflyttningen') + '</span>';
      if (p > 0.15) return '<span class="warn">Över standard</span>';
      if (p < -0.3) return '<span class="ok">Låg – invånarna gillar det</span>';
      return '<span class="muted">Standard ' + String(def.std).replace('.', ',') + '</span>';
    }

    /** Ruta som förklarar varför en flik är låst. */
    _locked(icon, title, text, desc) {
      return '<div class="district-locked"><img src="' + icon + '" alt="" aria-hidden="true"><div><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><p class="muted">' + esc(desc) + '</p></div></div>';
    }

    render_taxes(p) {
      if (!BM.Milestones.featureUnlocked(this.sim, 'taxes')) {
        p.innerHTML = this._locked(this.g.app.sprites.toolIcon('feature_taxes'), 'Skattejusteringen är låst', BM.Milestones.featureLockText('taxes'), 'Fram till dess gäller standardnivån för alla skatter, avgifter och taxor.');
        return;
      }
      const t = this.sim.taxes;
      const h = (v, d) => this._hint(v, d);
      p.innerHTML =
        '<p class="muted">Höjda skatter och avgifter ger mer intäkter på kort sikt, men sänker välmåendet, bromsar inflyttningen och minskar servicebyggnadernas effektiva radie och åtgärdshastighet. Stadsdelar kan ha egna skattesatser under fliken Stadsdelar.</p>' +
        '<fieldset><legend>Skatter (globalt)</legend>' + BM.TAX_KEYS.map((d) => this._slider('global', d, t.global[d.key], h)).join('') + '</fieldset>' +
        '<fieldset><legend>Avgifter för servicebyggnader</legend>' + BM.FEE_KEYS.map((d) => this._slider('fees', d, t.fees[d.key], h)).join('') + '</fieldset>' +
        '<fieldset><legend>Kommunala taxor</legend>' + BM.UTILITY_KEYS.map((d) => this._slider('utilities', d, t.utilities[d.key], h)).join('') + '</fieldset>' +
        '<p class="forecast" aria-live="polite"></p>';
      const upd = () => {
        const est = this.sim.monthlyBreakdown();
        p.querySelector('.forecast').innerHTML = 'Prognos per månad: intäkter <span class="ok">' + BM.formatMoney(est.income) + '</span>, kostnader <span class="bad">' + BM.formatMoney(est.expense) + '</span>, netto <strong class="' + (est.income - est.expense >= 0 ? 'ok' : 'bad') + '">' + BM.formatMoney(est.income - est.expense) + '</strong>';
      };
      p.addEventListener('input', (e) => {
        const el = e.target;
        if (el.type !== 'range') return;
        const group = el.dataset.group;
        const key = el.dataset.key;
        const v = +el.value;
        t[group][key] = v;
        const defs = group === 'global' ? BM.TAX_KEYS : group === 'fees' ? BM.FEE_KEYS : BM.UTILITY_KEYS;
        const def = defs.find((d) => d.key === key);
        el.parentElement.querySelector('output').textContent = String(v).replace('.', ',') + ' ' + (def.unit || '%');
        el.parentElement.querySelector('.sl-hint').innerHTML = this._hint(v, def);
        upd();
        this.g.onTaxesChanged();
      });
      upd();
    }

    /* ---------------- Kommunala lån ---------------- */
    render_loans(p) {
      const sim = this.sim;
      const Ln = BM.Loans;
      const money = BM.formatMoney;
      if (!Ln.isOpen(sim)) {
        p.innerHTML = this._locked(BM.iconURL('lock', 4), 'Lånen är låsta', 'Kommunala lån är en livlina. De låses upp första gången stadskassan når 0 kr.', 'Just nu finns ' + money(sim.cash) + ' i kassan.');
        return;
      }
      const cost = Ln.monthlyCost(sim);
      const debt = sim.loans.active.reduce((s, l) => s + l.remaining, 0);
      const tile = (k, v, cls) => '<div class="stat-tile"><span class="st-label">' + k + '</span><span class="st-value ' + (cls || '') + '">' + v + '</span></div>';
      let html =
        '<p class="muted">Lånen betalas av automatiskt varje månad med amortering och ränta. Du kan ha ett lån av varje typ, högst ' + Ln.MAX_ACTIVE + ' samtidigt. Det du har betalat av på ett lån kan du låna igen, och när ett lån är betalt kan du ta det på nytt.</p>' +
        '<div class="tiles">' + tile('Aktiva lån', sim.loans.active.length + ' av ' + Ln.MAX_ACTIVE) + tile('Kvarvarande skuld', money(debt), debt ? 'bad' : '') + tile('Nästa amortering', money(cost.amort)) + tile('Nästa ränta', money(cost.interest)) + tile('Kassa', money(sim.cash), sim.cash < 0 ? 'bad' : '') + '</div>' +
        '<ul class="loan-list">';
      const target = this.pointLoan ? BM.LOANS.find((l) => !Ln.blocked(sim, l.id)) : null;
      for (const def of BM.LOANS) {
        const open = Ln.isUnlocked(sim, def.id);
        const loan = Ln.active(sim, def.id);
        const q = Ln.quote(def);
        const state = loan ? 'Aktivt' : open ? 'Kan tas' : 'Låst';
        html += '<li class="loan ' + (loan ? 'active' : open ? '' : 'locked') + (target === def ? ' guide-target' : '') + '"><div class="loan-head">' + BM.iconImg(open ? 'money' : 'lock') + '<h3>' + esc(def.name) + '</h3><span class="loan-state">' + state + '</span></div>';
        if (loan) {
          const pay = Ln.payment(loan);
          const done = Math.round((1 - loan.remaining / def.amount) * 100);
          const left = Ln.monthsLeft(loan);
          html +=
            '<p><strong>' + money(loan.remaining) + '</strong> kvar av ' + money(def.amount) + ' · ' + left + (left === 1 ? ' månad' : ' månader') + ' kvar</p>' +
            '<span class="meter wide" role="meter" aria-label="Avbetalat" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + done + '"><span class="good" style="width:' + done + '%"></span></span> <span>' + done + ' % avbetalat</span>' +
            '<p class="muted">Nästa månad: ' + money(pay.amort) + ' i amortering och ' + money(pay.interest) + ' i ränta (' + Math.round(def.rate * 100) + ' % per år). Betald ränta hittills: ' + money(loan.interest) + '.</p>' +
            '<div class="loan-actions">' +
            (Ln.topUpRoom(sim, def.id) > 0 ? '<button type="button" class="btn btn-primary" data-more="' + def.id + '">Låna ' + money(Ln.topUpRoom(sim, def.id)) + ' till</button>' : '') +
            // Grön när kassan räcker. Annars röd och streckad, och texten säger hur mycket som saknas (inte bara färgen).
            (sim.cash >= loan.remaining
              ? '<button type="button" class="btn loan-pay ready" data-pay="' + def.id + '">Betala av resterande skuld (' + money(loan.remaining) + ')</button>'
              : '<button type="button" class="btn loan-pay poor" data-pay="' + def.id + '" aria-disabled="true" aria-label="Betala av resterande skuld, ' + money(loan.remaining) + '. Går inte just nu: kassan saknar ' + money(Math.ceil(loan.remaining - Math.max(0, sim.cash))) + '.">' + BM.iconImg('lock') + ' Betala av skulden · saknas ' + money(Math.ceil(loan.remaining - Math.max(0, sim.cash))) + '</button>') +
            '</div>' +
            (Ln.topUpRoom(sim, def.id) > 0 ? '<p class="muted small">Låna till: skulden blir åter ' + money(def.amount) + ' med samma avbetalning per månad, så lånet löper ' + Math.ceil(def.amount / Math.ceil(def.amount / def.months)) + ' månader till.</p>' : '') +
            (sim.cash < loan.remaining ? '<p class="muted small">Du kan betala av hela skulden när kassan räcker till ' + money(loan.remaining) + '.</p>' : '');
        } else {
          html +=
            '<p>' + esc(def.desc) + '</p><p><strong>' + money(def.amount) + '</strong> på ' + def.months + ' månader · ' + Math.round(def.rate * 100) + ' % ränta per år</p>' +
            '<p class="muted">Första månaden: ' + money(q.first) + '. Total ränta om lånet löper hela tiden: ' + money(q.interest) + '.</p>' +
            (open ? '<button type="button" class="btn btn-primary" data-take="' + def.id + '">Ta lånet</button>' : '<p class="warn">Låses upp vid milstolpen ' + esc(BM.MILESTONES[def.milestone - 1].name) + '.</p>');
        }
        html += '</li>';
      }
      p.innerHTML = html + '</ul>';
      p.addEventListener('click', (e) => {
        const more = e.target.closest('[data-more]');
        if (more) {
          const id = more.dataset.more;
          const sum = Ln.topUpRoom(sim, id);
          if (Ln.topUp(sim, id)) {
            this.g.sound.coin();
            this.g.hud.announce(Ln.byId(id).name + ' har utökats med ' + money(sum) + '.');
            this.g.refreshHud();
            this.show('loans', false);
            const next = this.node.querySelector('[data-pay="' + id + '"]');
            if (next) next.focus();
          }
          return;
        }
        const b = e.target.closest('[data-take], [data-pay]');
        if (!b) return;
        const take = b.dataset.take;
        const id = take || b.dataset.pay;
        const name = Ln.byId(id).name;
        if (take ? Ln.take(sim, id) : Ln.payOff(sim, id)) {
          this.g.sound.coin();
          this.g.hud.announce(take ? name + ' har betalats ut till kassan.' : name + ' är slutbetalt.');
          this.pointLoan = false;
          this.g.refreshHud();
          this.show('loans', false);
          const next = this.node.querySelector(take ? '[data-pay="' + id + '"]' : '[data-take="' + id + '"]');
          if (next) next.focus();
        } else {
          this.g.sound.error();
          const why = take ? Ln.blocked(sim, id) : 'Kassan räcker inte för att lösa lånet.';
          this.g.hud.toast(why);
          this.g.hud.announce(why, true);
        }
      });
      const el = p.querySelector('.guide-target');
      if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }));
    }

    /* ---------------- Stadsdelar ---------------- */
    render_districts(p) {
      const sim = this.sim;
      if (!BM.Milestones.featureUnlocked(sim, 'districts')) {
        p.innerHTML = this._locked(this.g.app.sprites.toolIcon('feature_districts'), 'Stadsdelar är låsta', BM.Milestones.featureLockText('districts'), BM.FEATURES.districts.desc);
        return;
      }
      let html = '<p class="muted">Måla stadsdelar med verktyget <strong>Stadsdel</strong> under Zoner. Varje stadsdel har en bebyggelsetyp, kan ha miljöprofil och kan ha egna skattesatser.</p>';
      if (!sim.districts.length) html += '<p>Staden har inga stadsdelar ännu.</p>';
      html += '<div class="district-list">';
      for (const d of sim.districts) {
        const tiles = sim.districtTileCount(d.id);
        html +=
          '<section class="district-card" data-id="' + d.id + '"><div class="dc-head"><span class="dp-swatch" style="background:' + d.color + '" aria-hidden="true"></span>' +
          '<label class="sr-only" for="dn-' + d.id + '">Namn på stadsdel</label><input id="dn-' + d.id + '" class="dc-name" data-f="name" value="' + esc(d.name) + '" maxlength="20">' +
          '<span class="muted">' + tiles + ' rutor</span></div>' +
          this._planHtml(d) +
          '<label class="check"><input type="checkbox" data-f="override"' + (d.taxOverride ? ' checked' : '') + '> Egna skattesatser i stadsdelen</label>' +
          '<div class="dc-taxes"' + (d.taxOverride ? '' : ' hidden') + '>' + BM.TAX_KEYS.map((k) => this._slider('d' + d.id, k, d.taxes[k.key], (v, def) => this._hint(v, def))).join('') + '</div>' +
          '<div class="dc-actions"><button type="button" class="btn small btn-primary" data-act="paint">Måla denna stadsdel</button><button type="button" class="btn small btn-danger" data-act="delete">Ta bort stadsdel</button></div></section>';
      }
      html += '</div>';
      if (sim.districts.length < BM.C.MAX_DISTRICTS) html += '<button type="button" class="btn" data-act="new">+ Ny stadsdel</button>';
      p.innerHTML = html;
      // Öppnad från listan under knappen Stadsdelar: markera stadsdelen och visa den
      const focus = this.focusDistrict && p.querySelector('.district-card[data-id="' + this.focusDistrict + '"]');
      this.focusDistrict = null;
      if (focus) {
        focus.classList.add('focus');
        requestAnimationFrame(() => focus.scrollIntoView({ block: 'nearest' }));
      }
      const card = (el) => sim.districtById(+el.closest('.district-card').dataset.id);
      p.addEventListener('change', (e) => {
        const el = e.target;
        const f = el.dataset.f;
        if (!f) return;
        const d = card(el);
        if (!d) return;
        if (f === 'name') d.name = el.value.trim() || d.name;
        else if (f === 'profile' || f === 'green') {
          if (f === 'profile') d.profile = el.value;
          else d.green = el.checked;
          el.closest('.district-card').querySelector('.dc-desc').textContent = BM.districtPlan(d).desc;
          this.g.hud.announce(d.name + ': ' + BM.districtPlan(d).name + '.');
        } else if (f === 'override') {
          d.taxOverride = el.checked;
          el.closest('.district-card').querySelector('.dc-taxes').hidden = !el.checked;
        }
        sim.syncZoneTaxes();
        this.g.onTaxesChanged();
      });
      p.addEventListener('input', (e) => {
        const el = e.target;
        if (el.type !== 'range') return;
        const d = card(el);
        const def = BM.TAX_KEYS.find((k) => k.key === el.dataset.key);
        d.taxes[def.key] = +el.value;
        el.parentElement.querySelector('output').textContent = el.value + ' %';
        el.parentElement.querySelector('.sl-hint').innerHTML = this._hint(+el.value, def);
        sim.syncZoneTaxes();
        this.g.onTaxesChanged();
      });
      p.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'new') {
          this.g.createDistrict(false);
          this.show('districts', false);
        } else if (b.dataset.act === 'paint') {
          const d = card(b);
          sim.activeDistrict = d.id;
          this.g.dialog.close();
          this.g.paintDistrict(d.id);
        } else if (b.dataset.act === 'delete') {
          const d = card(b);
          this.g.dialog.confirm('Ta bort stadsdel', 'Vill du ta bort ' + d.name + '? Byggnaderna står kvar men följer åter de globala reglerna.', 'Ta bort', 'danger').then((ok) => {
            if (ok) {
              sim.deleteDistrict(d.id);
              this.g.refreshToolbar();
              this.show('districts', false);
            }
          });
        }
      });
    }

    /**
     * Planeringen för en stadsdel: en bebyggelsetyp (bara en åt gången, eftersom de säger emot varandra)
     * och miljöprofilen, som går att lägga till på vilken bebyggelsetyp som helst.
     */
    _planHtml(d) {
      const plan = BM.districtPlan(d);
      const green = BM.profileById('green');
      const opts = BM.HEIGHT_PROFILES.map((id) => {
        const pr = BM.profileById(id);
        const on = pr.id === d.profile;
        return '<label class="plan-chip"><input type="radio" name="dpr-' + d.id + '" value="' + pr.id + '" data-f="profile"' + (on ? ' checked' : '') + (on ? ' id="dp-' + d.id + '"' : '') + '><span>' + esc(pr.name) + '</span></label>';
      }).join('');
      return (
        '<fieldset class="dc-plan"><legend>Planering</legend>' +
        '<div class="plan-group" role="radiogroup" aria-label="Bebyggelse, välj en"><span class="plan-label">Bebyggelse <span class="muted">(välj en)</span></span>' + opts + '</div>' +
        '<div class="plan-group"><span class="plan-label">Tillägg <span class="muted">(går ihop med alla)</span></span>' +
        '<label class="plan-chip plan-green"><input type="checkbox" data-f="green"' + (d.green ? ' checked' : '') + '><span>' + esc(green.name) + '</span></label></div>' +
        '<p class="muted dc-desc">' + esc(plan.desc) + '</p></fieldset>'
      );
    }

    /* ---------------- Service ---------------- */
    render_services(p) {
      const s = this.sim.stats;
      const cov = s.coverage || {};
      const load = s.serviceLoad || {};
      const items = [
        ['fire', 'Brandskydd'], ['police', 'Polis'], ['health', 'Sjukvård'], ['elderly', 'Äldreomsorg'], ['garbage', 'Sophämtning'], ['culture', 'Kultur'], ['cemetery', 'Kyrkogård'],
        ['preschool', 'Förskola'], ['primary', 'Låg- & mellanstadium'], ['secondary', 'Högstadium'], ['upper', 'Gymnasium'], ['university', 'Universitet'], ['library', 'Bibliotek'],
        ['park', 'Parker'], ['sport', 'Sport & fritid'], ['transit', 'Kollektivtrafik'], ['deco', 'Dekor & statyer']
      ];
      const meter = (v) => {
        const pct = Math.round((v || 0) * 100);
        return '<span class="meter wide" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><span style="width:' + pct + '%" class="' + (pct >= 80 ? 'good' : pct >= 50 ? 'mid' : 'bad') + '"></span></span> <span class="iv">' + pct + ' %</span>';
      };
      let html = '<p class="muted">Andel av behovet som täcks. Servicebyggnader har en maxkapacitet och betjänar alltid de närmaste husen först.</p><table class="svc"><thead><tr><th scope="col">Tjänst</th><th scope="col">Täckning</th><th scope="col">Betjänade / kapacitet</th></tr></thead><tbody>';
      for (const [k, name] of items) {
        const l = load[k];
        html += '<tr><th scope="row">' + name + '</th><td>' + meter(cov[k]) + '</td><td>' + (l ? BM.formatNumber(l.served) + ' / ' + BM.formatNumber(l.capacity) : '<span class="muted">Ingen byggnad</span>') + '</td></tr>';
      }
      html += '</tbody></table>';
      html +=
        '<div class="tiles">' +
        '<div class="stat-tile"><span class="st-label">Utbildningsnivå</span><span class="st-value">' + Math.round((s.education || 0) * 100) + ' %</span></div>' +
        '<div class="stat-tile"><span class="st-label">Brottslighet</span><span class="st-value ' + (s.crime > 0.1 ? 'bad' : s.crime > 0.05 ? 'warn' : 'ok') + '">' + (s.crime > 0.1 ? 'Hög' : s.crime > 0.05 ? 'Måttlig' : 'Låg') + '</span></div>' +
        '<div class="stat-tile"><span class="st-label">Underhållna vägar</span><span class="st-value">' + Math.round((s.roadMaint || 0) * 100) + ' %</span></div>' +
        '</div>';
      const tr = s.transit || {};
      const sn = s.snow || {};
      const wx = this.sim.weather;
      html +=
        '<h3>Kollektivtrafik, väder och snöröjning</h3><div class="tiles">' +
        '<div class="stat-tile"><span class="st-label">Busslinjer</span><span class="st-value">' + (tr.lines || 0) + '</span></div>' +
        '<div class="stat-tile"><span class="st-label">Bussar i trafik</span><span class="st-value">' + (tr.buses || 0) + '</span></div>' +
        '<div class="stat-tile"><span class="st-label">Resor per månad</span><span class="st-value">' + BM.formatNumber(tr.riders || 0) + '</span></div>' +
        '<div class="stat-tile"><span class="st-label">Väder</span><span class="st-value small">' + esc(BM.Weather.label(wx)) + '</span></div>' +
        '<div class="stat-tile"><span class="st-label">Plogade vägar</span><span class="st-value ' + (sn.share > 0.45 ? 'bad' : sn.share > 0.15 ? 'warn' : 'ok') + '">' + (sn.roads ? Math.round((1 - sn.share) * 100) : 100) + ' %</span></div>' +
        '<div class="stat-tile"><span class="st-label">Pågående händelser</span><span class="st-value ' + (this.sim.events.length ? 'warn' : 'ok') + '">' + this.sim.events.length + '</span></div>' +
        '</div>';
      // Forskning: klara och pågående projekt
      const done = this.sim.research.done.map((id) => BM.Research.byId(id));
      const running = Array.from(this.sim.world.buildings.values()).filter((b) => b.proj);
      if (done.length || running.length) {
        html += '<h3>Forskning</h3><ul class="tour-tips">';
        for (const b of running) {
          const pr = BM.Research.byId(b.proj.id);
          const left = BM.Research.daysLeft(this.sim, b);
          html += '<li>' + BM.iconImg(pr.icon) + ' <strong>' + esc(pr.name) + '</strong> pågår – ' + (left < Infinity ? 'ca ' + left + ' dagar kvar' : 'står still') + '</li>';
        }
        for (const pr of done) html += '<li>' + BM.iconImg('check') + ' <strong>' + esc(pr.name) + '</strong> – ' + esc(pr.fact) + '</li>';
        html += '</ul>';
      }
      p.innerHTML = html;
    }
  }

  BM.BudgetView = BudgetView;
})();
