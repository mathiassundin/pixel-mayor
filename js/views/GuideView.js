/* Borgmästaren – spelguide med flikar (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /** Byggmenyns väg till något, t.ex. Service › Brandstation. */
  const path = (...parts) => '<span class="gd-path">' + parts.join(' › ') + '</span>';
  const keys = (rows) => '<dl class="gd-keys">' + rows.map(([k, t]) => '<div><dt>' + k + '</dt><dd>' + t + '</dd></div>').join('') + '</dl>';

  function sections() {
    const M = BM.MERGE;
    const more = Math.round((M.cap / 2 - 1) * 100);
    const loans = BM.LOANS.map((l) => '<li><strong>' + l.name + ':</strong> ' + BM.formatMoney(l.amount) + ' på ' + l.months + ' månader med ' + Math.round(l.rate * 100) + ' % årsränta' + (l.milestone ? ', från milstolpen ' + BM.MILESTONES[l.milestone - 1].name : '') + '.</li>').join('');
    return [
      {
        id: 'start',
        label: 'Komma igång',
        icon: 'play',
        html:
          '<ol class="gd-steps">' +
          '<li><strong>Dra en väg</strong> under ' + path('Vägar') + '. Nästan alla byggnader måste ligga intill en väg. Över vatten blir vägen automatiskt en bro.</li>' +
          '<li><strong>Bygg ett kraftverk</strong> under ' + path('El') + '. Elen sprids mellan byggnader som ligger inom 1–2 rutor från varandra. Längre sträckor klarar du med kraftledningar, som också når husen på andra sidan vägen. Kontrollera elnätet i el-vyn (E).</li>' +
          '<li><strong>Ordna vatten</strong> under ' + path('Vatten') + '. Sätt en vattenpump vid vatten, eller ett vattentorn med el. Dra sedan rör i den underjordiska vyn (V). Byggnader får vatten inom 2 rutor från ett rör med vattenflöde.</li>' +
          '<li><strong>Måla bostäder</strong> under ' + path('Zoner') + ', och butiker och industri intill. De byggs när de första invånarna har flyttat in.</li>' +
          '<li><strong>Nå milstolpar</strong> (K). De ger statsbidrag, nya byggnader och rätt att köpa mer mark (L).</li>' +
          '</ol><p class="gd-tip">Håll muspekaren över en byggnad i menyn för att se vad den producerar och hur många hus den räcker till.</p>'
      },
      {
        id: 'zones',
        label: 'Zoner & sammanslagning',
        icon: 'district',
        html:
          '<p>Husen växer av sig själva när de har el, vatten, god trivsel och det finns efterfrågan. För de högsta nivåerna krävs även skolor. Obebyggda tomter kan bytas till en annan zon eller ersättas av en servicebyggnad eller väg.</p>' +
          '<p>Du kan måla zoner, även jordbruk, över kraftledningar och dra ledningar över obebyggda tomter och åkrar. När ett hus eller en bondgård byggs på rutan ersätter byggnaden ledningen och för elen vidare. Åkrar får ha ledningar ovanför sig.</p>' +
          '<h4>Inflyttning</h4>' +
          '<p>Nya invånare flyttar in i jämn takt. Takten ökar när folk trivs, det finns jobb och staden växer. Nya bostadshus byggs först när de färdiga börjar fyllas, så fler tomter än staden behöver gör inte att den växer snabbare. Planera hellre kvarteren i lugn och ro.</p>' +
          '<ul><li>Klicka på <strong>Invånare</strong> i toppraden för att se takten, lediga bostäder och vad som bromsar inflyttningen.</li><li>De som förlorar sin bostad vid en brand, en rivning eller ett långt avbrott väntar på en ny och flyttar in före alla andra. Dröjer det länge ger några upp. Du kan alltså bygga om utan att tappa dem direkt.</li></ul>' +
          '<h4>Sammanslagning</h4>' +
          '<p>Två likadana hus intill varandra kan slås samman till en större byggnad på två rutor. Den rymmer ' + more + ' % fler än två enskilda hus och ger högre skatt per person. Husen behöver:</p>' +
          '<ul><li>samma typ och nivå, minst nivå ' + M.minLevel + ', och ligga i samma stadsdel</li><li>el, vatten och minst ' + M.minHappy + ' % trivsel</li><li>efterfrågan på fler bostäder, butiker, kontor eller industrier</li></ul>' +
          '<p>Det finns två sätt:</p>' +
          '<ul><li><strong>Bredvid varandra:</strong> båda rutorna gränsar till samma väg.</li><li><strong>På djupet:</strong> den främre rutan ligger vid en väg och rutan bakom vid en annan. Entrén vetter alltid mot den främre vägen.</li></ul>' +
          '<h4>Jordbruk</h4><p>Välj <strong>Jordbruk</strong> under ' + path('Zoner') + ' och måla ett större område, minst ' + BM.FARM.minArea + ' rutor som hänger ihop. Det räcker att en av rutorna ligger intill en väg. Bondgårdar och åkrar kommer sedan av sig själva.</p>' +
          '<ul><li>Jordbruk behöver varken el eller vatten och förorenar inte, men tar mycket plats.</li><li>Det ger jobb åt dem som saknar arbete. Intäkten är högst när skörden kommer på hösten och lägst på vintern.</li><li>Närodlad mat höjer trivseln i hela staden med upp till ' + BM.FARM.happy + '.</li></ul>' +
          '<h4>Stadsdelar</h4><p>Från milstolpen ' + BM.Milestones.featureMilestone('districts').name + ' kan du måla stadsdelar med egen inriktning, till exempel höghus, villor eller grön zon, och egna skatter.</p>'
      },
      {
        id: 'service',
        label: 'Service & händelser',
        icon: 'cat_service',
        html:
          '<p>Varje servicebyggnad har en räckvidd och en kapacitet, och hjälper alltid de närmaste husen först. När du väljer en servicebyggnad tonas resten av staden ned. Byggnader av samma typ lyser upp med sina cirklar, så att du ser var täckningen saknas.</p>' +
          '<h4>Bygg ut service och skolor</h4><p>Klicka på en servicebyggnad eller skola och välj under <strong>Bygg ut</strong>. Byggnaden är öppen medan bygget pågår, och påbyggnaden syns på kartan när den är klar.</p>' +
          '<ul><li><strong>Antenn eller mast:</strong> längre räckvidd och snabbare fordon.</li><li><strong>Garage:</strong> fler fordon som kan vara ute samtidigt.</li><li><strong>Extra våning eller flygel:</strong> plats för fler.</li><li><strong>Skolor och bibliotek:</strong> fler våningar, en i taget.</li><li>Varje påbyggnad ökar driftskostnaden.</li></ul>' +
          '<h4>Händelser</h4>' +
          '<ul><li><strong>Brand:</strong> brandbilar kommer från brandstationen. Släcks branden inte i tid blir huset en ruin.</li>' +
          '<li><strong>Ruiner</strong> sänker trivseln i närheten och blockerar rutan. Röj dem med bulldozern (X).</li>' +
          '<li><strong>Brott, sjukdom och sopor:</strong> polisstation, vårdcentral och sopstation.</li>' +
          '<li><strong>Vattenläckor och el-fel</strong> uppstår bara vid vägar, så att driftdepåns servicebilar kan köra fram.</li>' +
          '<li><strong>Dödsfall</strong> hör till livets gång. Bygg kyrkogårdar och äldreboenden när staden växer.</li></ul>' +
          '<p>Första gången något händer pausas spelet, och en ruta visar vilken byggnad som hjälper och var den finns i menyn. Bränder, brott, sjukdomar, läckor och el-fel kan inträffa från milstolpen ' + BM.MILESTONES[0].name + ', dödsfall från ' + BM.MILESTONES[1].name + '.</p>'
      },
      {
        id: 'edu',
        label: 'Skolor & utbildning',
        icon: 'school',
        html:
          '<p>Skolorna finns under ' + path('Utbildning') + ': förskola, låg- och mellanstadium, högstadium, gymnasium, universitet och bibliotek. En skola byter aldrig skolform, men du kan bygga ut den med fler våningar. Klicka på skolan och välj under <strong>Bygg ut</strong>. Där ser du också hur många i närheten som saknar plats, och du får en notis när en skola har varit full en tid.</p>' +
          '<p>Ju fler hushåll som når skolorna, desto högre blir <strong>utbildningsnivån</strong>. Den behövs för flera milstolpar och för de högsta bostadsnivåerna. Kärnkraftverk, sjukhus, reningsverk och kontor arbetar sämre om nivån är för låg.</p>' +
          '<p>Klicka på <strong>Invånare</strong> i toppraden för att se snittålder, åldersgrupper och hur många som har läst varje skolnivå. Barn läser i rätt ålder. Vuxna kan läsa in nivåerna efteråt, men det går långsammare. Bussar förlänger vägen eleverna kan resa till skolan.</p>'
      },
      {
        id: 'economy',
        label: 'Ekonomi & skatter',
        icon: 'coin',
        html:
          '<p>Varje månad får staden skatter, avgifter och taxor, och betalar drift för allt du har byggt. Prognosen bredvid kassan visar om du går plus (▲) eller minus (▼). Detaljerna finns i budgeten (B).</p>' +
          '<p>Nästan alla byggnader kostar pengar varje månad, och service betalar sig sällan själv. Bygg det som behövs mest först, placera det så att många nås och spara till de stora byggnaderna. En byggnads driftskostnad visas när du klickar på den. Du kan bygga även när spelet är pausat (mellanslag).</p>' +
          '<h4>Skattejustering</h4><p>Reglagen för skatter, avgifter och taxor låses upp vid milstolpen ' + BM.Milestones.featureMilestone('taxes').name + '. Höga skatter ger mer pengar på kort sikt, men sänker trivseln och bromsar inflyttningen. Höga avgifter minskar servicebyggnadernas räckvidd.</p>' +
          '<h4>Kommunala lån</h4><p>Lån är låsta tills kassan når 0 kr första gången. Upplåsta lån förblir upplåsta och kan tas igen när de är betalda. Du kan ha ett av varje typ, alltså högst ' + BM.Loans.MAX_ACTIVE + ' samtidigt:</p><ul>' + loans + '</ul>' +
          '<p>Amortering och ränta dras automatiskt varje månad. Du kan när som helst betala av resten och slippa framtida ränta.</p>'
      },
      {
        id: 'season',
        label: 'Årstider & kortkommandon',
        icon: 'sun',
        html:
          '<ul><li><strong>Väder:</strong> det regnar vår, sommar och höst. Snö faller bara i december–februari. Sol och vind påverkar hur mycket solceller och vindkraftverk producerar.</li>' +
          '<li><strong>Snö på vägarna</strong> gör trafik och utryckningar långsammare. Driftdepåns plogbilar röjer vägarna inom sin räckvidd.</li>' +
          '<li><strong>Strandbadet</strong> är populärast på sommaren. <strong>Skridskobanan</strong> är öppen i december–februari och stängd resten av året.</li></ul>' +
          '<h4>Kortkommandon</h4>' +
          keys([
            ['W A S D / pilar', 'Flytta kartan'],
            ['Skift + pilar', 'Flytta markören en ruta'],
            ['Enter', 'Bygg eller visa rutan'],
            ['Mellanslag', 'Pausa eller fortsätt'],
            ['1, 2, 3', 'Hastighet'],
            ['+ / −, scroll', 'Zooma'],
            ['V / E', 'Rörvy / el-vy'],
            ['Z', 'Visa stadsdelar'],
            ['X / Delete', 'Bulldozer'],
            ['L', 'Köp mark'],
            ['B', 'Budget, skatter och lån'],
            ['K', 'Milstolpar'],
            ['N', 'Notiser'],
            ['I', 'Läs upp stadens status'],
            ['M', 'Ljud av eller på'],
            ['H / ?', 'Spelguiden'],
            ['Ctrl + S', 'Spara'],
            ['Högerklick / Esc', 'Avmarkera']
          ])
      }
    ];
  }

  class GuideView {
    constructor(game) {
      this.g = game;
      this.tab = 'start';
    }

    /** Öppnar guiden. Returnerar ett löfte som uppfylls när den stängs. */
    open() {
      this.sections = sections();
      const node = document.createElement('div');
      node.className = 'budget guide';
      node.innerHTML =
        '<div class="tabs" role="tablist" aria-label="Spelguidens avsnitt">' +
        this.sections.map((s) => '<button type="button" role="tab" id="gd-tab-' + s.id + '" aria-controls="gd-panel" data-tab="' + s.id + '">' + BM.iconImg(s.icon) + ' ' + BM.esc(s.label) + '</button>').join('') +
        '</div><div id="gd-panel" class="tabpanel guide-panel" role="tabpanel" tabindex="0"></div><p class="muted guide-foot">Spelet är pausat medan guiden är öppen.</p>';
      this.node = node;
      const tabs = node.querySelector('.tabs');
      tabs.addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (b) this.show(b.dataset.tab, true);
      });
      tabs.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const n = this.sections.length;
        const i = this.sections.findIndex((s) => s.id === this.tab);
        this.show(this.sections[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n].id, true);
      });
      return this.g.dialog.open({
        title: 'Spelguide',
        node: node,
        wide: true,
        actions: [{ label: 'Stäng guiden', kind: 'primary' }],
        onOpen: () => this.show(this.tab, false),
        initialFocus: '[role=tab][aria-selected="true"]'
      });
    }

    show(id, focus) {
      this.tab = id;
      this.node.querySelectorAll('[role=tab]').forEach((b) => {
        const on = b.dataset.tab === id;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
        if (on && focus) b.focus();
      });
      const s = this.sections.find((x) => x.id === id);
      const panel = this.node.querySelector('#gd-panel');
      panel.setAttribute('aria-labelledby', 'gd-tab-' + id);
      panel.innerHTML = '<h3>' + BM.esc(s.label) + '</h3>' + s.html;
    }
  }

  BM.GuideView = GuideView;
})();
