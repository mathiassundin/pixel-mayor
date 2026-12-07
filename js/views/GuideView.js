/* Borgmästaren – spelguide med flikar (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /** Byggmenyns väg till något, t.ex. Service › Brandstation. */
  const path = (...parts) => '<span class="gd-path">' + parts.join(' › ') + '</span>';
  const keys = (rows) => '<dl class="gd-keys">' + rows.map(([k, t]) => '<div><dt>' + k + '</dt><dd>' + t + '</dd></div>').join('') + '</dl>';

  /** Vad som kan växa längs en grusväg, hämtat ur reglerna så att texten alltid stämmer. */
  function gravelText() {
    const lim = BM.ROAD_LEVEL_MAX[BM.C.ROAD.GRAVEL];
    const kinds = [
      ['res', 'bostäder'],
      ['com', 'butiker'],
      ['off', 'kontor'],
      ['ind', 'industri'],
      ['tech', 'hi-tech']
    ];
    return kinds.map(([k, label]) => '<li><strong>' + label.charAt(0).toUpperCase() + label.slice(1) + ':</strong> upp till ' + BM.BUILDINGS[k].levels[lim[k]].name.toLowerCase() + '</li>').join('');
  }

  function sections() {
    const M = BM.MERGE;
    const AV = BM.GROWTH.avenue;
    const R = BM.C.ROAD;
    const more = Math.round((M.cap / 2 - 1) * 100);
    const loans = BM.LOANS.map((l) => '<li><strong>' + l.name + ':</strong> ' + BM.formatMoney(l.amount) + ' på ' + l.months + ' månader med ' + Math.round(l.rate * 100) + ' % årsränta' + (l.milestone ? ', från milstolpen ' + BM.MILESTONES[l.milestone - 1].name : '') + '.</li>').join('');
    return [
      {
        id: 'start',
        label: 'Komma igång',
        icon: 'play',
        html:
          '<ol class="gd-steps">' +
          '<li><strong>Dra en väg</strong> under ' + path('Vägar') + '. Nästan alla byggnader måste ligga intill en väg, men zoner får vara två rutor djupa. Över vatten blir vägen automatiskt en bro. Grusväg är billigast, men på asfalt och trädallé kör bilar, bussar och utryckningsfordon ' + Math.round((1 / BM.roadSpeed(BM.C.ROAD.GRAVEL) - 1) * 100) + ' % snabbare. Vägen avgör också hur stora husen kan bli: vid en grusväg blir det som högst villor och små butiker. Med ' + path('Vägar', 'Uppgradera väg') + ' gör du om grus till asfalt och asfalt till trädallé när staden växer.</li>' +
          '<li><strong>Bygg ett kraftverk</strong> under ' + path('El') + '. Elen sprids mellan byggnader som ligger inom 2 rutor från varandra. Längre sträckor klarar du med kraftledningar, som når allt inom 2 rutor, till exempel husen på andra sidan vägen. En ledning utan el visas i rött. När husen når elen via varandra rivs ledningar som inte längre behövs av sig själva, och du får tillbaka ' + Math.round(BM.REFUND * 100) + ' % av priset. Ledningar ut till mark där inget är byggt än lämnas kvar. När du har en kraftledning eller ett kraftverk valt, eller öppnar el-vyn (E), visar gula rutor var elen når.</li>' +
          '<li><strong>Ordna vatten</strong> under ' + path('Vatten') + '. Sätt en vattenpump vid vatten, eller ett vattentorn med el. Pumpar och torn kan byggas ut för mer vatten, och kol-, vatten- och kärnkraftverk kan byggas ut för mer el, och från milstolpen ' + BM.MILESTONES[BM.BUILDINGS.pump_l.unlock - 1].name + ' finns en stor vattenpump som ger lika mycket som sex vanliga. Dra sedan rör i den underjordiska vyn (V). Byggnader får vatten inom 2 rutor från ett rör med vattenflöde. När Vatten är öppet i byggmenyn visas vattnets produktion och förbrukning i rutan till vänster.</li>' +
          '<li><strong>Måla bostäder</strong> under ' + path('Zoner') + ', och butiker och industri intill. De byggs när de första invånarna har flyttat in.</li>' +
          '<li><strong>Nå milstolpar</strong> (K). De ger statsbidrag, nya byggnader och rätt att köpa mer mark (L).</li>' +
          '</ol><p class="gd-tip">Håll muspekaren över en byggnad i menyn för att se vad den producerar och hur många hus den räcker till.</p>' +
          '<p class="gd-tip"><strong>Riva:</strong> bulldozern (X) river allt i området – hus, vägar, ledningar och tomter. Vill du bara ta bort en sak finns egna verktyg: ' + path('Vägar', 'Ta bort vägar') + ', ' + path('El', 'Ta bort kraftledningar') + ', ' + path('Vatten', 'Ta bort vattenrör') + ' och ' + path('Zoner', 'Ta bort zoner') + ', som bara tar bort obebyggda tomter och jordbruksmark. Allt annat lämnas orört, och du får tillbaka ' + Math.round(BM.REFUND * 100) + ' % av priset.</p>' +
          '<p class="gd-tip"><strong>Berg:</strong> på berg går det inte att bygga något, varken hus, vägar, ledningar eller rör. På kartorna Floddalen och Kust & Blåst har startmarken en del av ett stort berg vid kanten, och fler berg finns längre bort. Planera vägarna runt dem. Gröna slätter och Skärgård & Öar har inga berg.</p>'
      },
      {
        id: 'zones',
        label: 'Zoner & sammanslagning',
        icon: 'district',
        html:
          '<p><strong>Två rutor djupt:</strong> du kan måla zoner upp till två rutor från en väg. En enda väg räcker alltså för två rader hus på varje sida. Hus i andra raden når vägen via rutan framför. Det gäller även brandbilar, ambulanser och sopbilar. Service och andra byggnader måste fortfarande ligga intill en väg.</p>' +
          '<p>Husen växer av sig själva när de har el, vatten, god trivsel och det finns efterfrågan. För de högsta nivåerna krävs även skolor. Obebyggda tomter kan bytas till en annan zon eller ersättas av en servicebyggnad eller väg.</p>' +
          '<p>Du kan måla zoner, även jordbruk, över kraftledningar och dra ledningar över obebyggda tomter och åkrar. När ett hus eller en bondgård byggs på rutan ersätter byggnaden ledningen och för elen vidare. Åkrar får ha ledningar ovanför sig.</p>' +
          '<h4>Vägen bestämmer hur stora husen blir</h4>' +
          '<p>Husen växer bara så högt som vägen de ligger vid tillåter. Det är den bästa vägen som räknas, och hus i andra raden räknar vägen bakom rutan framför. Längs en <strong>grusväg</strong> blir det:</p>' +
          '<ul>' + gravelText() + '</ul>' +
          '<p>Vid <strong>asfaltsväg</strong> och <strong>trädallé</strong> finns ingen sådan gräns – där kan husen växa till flerbostadshus, varuhus, kontorstorn och storindustri. Höghus kräver dessutom en stadsdel med tät stadsbebyggelse. Klicka på ett hus för att se vilken väg det har och vad som hindrar det från att växa.</p>' +
          '<h4>Trädallé ger finare hus</h4>' +
          '<p>Hus som ligger intill en trädallé trivs bättre och byggs ut lättare till finare hus och höghus:</p>' +
          '<ul><li>chansen att nästa nivå påbörjas är ' + Math.round((AV.speed - 1) * 100) + ' % högre</li><li>huset behöver bara stå ' + Math.round(AV.age * 100) + ' % så länge på sin nivå innan det kan byggas ut</li><li>kravet på trivsel är ' + AV.happy + ' procentenheter lägre</li></ul>' +
          '<h4>Uppgradera, nedgradera och ta bort vägar</h4>' +
          '<p>Under ' + path('Vägar') + ' finns tre verktyg för vägar som redan finns, samlade i en egen grupp till höger:</p>' +
          '<ul><li><strong>Uppgradera väg:</strong> dra längs en väg eller över ett område. Varje vägruta blir ett steg finare – grusväg till asfaltsväg (' + BM.roadUpgradeCost(R.GRAVEL) + ' kr/ruta) och asfaltsväg till trädallé (' + BM.roadUpgradeCost(R.ASPHALT) + ' kr/ruta). Du betalar bara mellanskillnaden, och det går att ångra. Broar kan bli asfalt men inte trädallé.</li>' +
          '<li><strong>Nedgradera väg:</strong> gör tvärtom – trädallé blir asfaltsväg och asfaltsväg blir grusväg. Du får tillbaka ' + Math.round(BM.REFUND * 100) + ' % av mellanskillnaden och driften blir billigare. Hus som redan har vuxit står kvar, men nya hus följer den nya vägens regler.</li>' +
          '<li><strong>Ta bort vägar:</strong> river bara vägar och broar i området. Hus, ledningar och tomter står kvar, och du får tillbaka ' + Math.round(BM.REFUND * 100) + ' % av priset. Tänk på att tomter utan väg inom två rutor slutar växa.</li></ul>' +
          '<h4>Inflyttning</h4>' +
          '<p>Nya invånare flyttar in i jämn takt. Takten ökar när folk trivs, det finns jobb och staden växer. Nya bostadshus byggs först när de färdiga börjar fyllas, så fler tomter än staden behöver gör inte att den växer snabbare. Planera hellre kvarteren i lugn och ro.</p>' +
          '<ul><li>Klicka på <strong>Invånare</strong> i toppraden för att se takten, lediga bostäder och vad som bromsar inflyttningen.</li><li>De som förlorar sin bostad vid en brand, en rivning eller ett långt avbrott väntar på en ny och flyttar in före alla andra. Dröjer det länge ger några upp. Du kan alltså bygga om utan att tappa dem direkt.</li></ul>' +
          '<h4>Sammanslagning</h4>' +
          '<p>Två likadana hus intill varandra kan slås samman till en större byggnad på två rutor. Den rymmer ' + more + ' % fler än två enskilda hus och ger högre skatt per person. Husen behöver:</p>' +
          '<ul><li>samma typ och nivå, minst nivå ' + M.minLevel + ', och ligga i samma stadsdel</li><li>el, vatten och minst ' + M.minHappy + ' % trivsel</li><li>efterfrågan på fler hus i samma zon</li></ul>' +
          '<p>Det finns två sätt:</p>' +
          '<ul><li><strong>Bredvid varandra:</strong> båda rutorna gränsar till samma väg.</li><li><strong>På djupet:</strong> den främre rutan ligger vid en väg och den andra rakt bakom. Det går bra även om det inte finns någon väg på baksidan. Entrén vetter alltid mot vägen vid den främre rutan.</li></ul>' +
          '<h4>Hi-tech-industri</h4><p>Hi-tech låses upp vid milstolpen ' + BM.MILESTONES[BM.BUILDINGS.tech.unlock - 1].name + '. Den ger höga skatteintäkter och bra jobb utan utsläpp, och minskar behovet av tung industri. Den kräver välutbildad arbetskraft:</p>' +
          '<ul>' + [1, 2, 3].map((l) => '<li><strong>Nivå ' + l + ':</strong> ' + BM.listText(['utbildningsnivå ' + Math.round(BM.TECH.edu[l] * 100) + ' %'].concat(BM.TECH.schools[l].map((k) => BM.BUILDINGS[k].name.toLowerCase()), BM.TECH.pop[l] ? BM.formatNumber(BM.TECH.pop[l]) + ' invånare' : [])) + '.</li>').join('') +
          '<li><strong>Full kapacitet:</strong> utbildningsnivå ' + Math.round(BM.BUILDINGS.tech.eduReq * 100) + ' %, och plats för minst ' + Math.round(BM.TECH.seats * 100) + ' % av eleverna på både gymnasiet och universitetet. Annars används bara en del av kapaciteten.</li></ul>' +
          '<h4>Jordbruk</h4><p>Välj <strong>Jordbruk</strong> under ' + path('Zoner') + ' och måla ett större område, minst ' + BM.FARM.minArea + ' rutor som hänger ihop. Det räcker att en av rutorna ligger intill en väg. Bondgårdar och åkrar kommer sedan av sig själva.</p>' +
          '<ul><li>Jordbruk behöver varken el eller vatten och förorenar inte, men tar mycket plats.</li><li>Det ger jobb åt dem som saknar arbete. Intäkten är högst när skörden kommer på hösten och lägst på vintern.</li><li>Närodlad mat höjer trivseln i hela staden med upp till ' + BM.FARM.happy + '.</li></ul>' +
          '<h4>Stadsdelar</h4><p>Från milstolpen ' + BM.Milestones.featureMilestone('districts').name + ' kan du måla stadsdelar med egen planering och egna skatter. Varje stadsdel har en bebyggelsetyp – fri utveckling, tät stadsbebyggelse eller småhus – och kan dessutom få miljöprofil, till exempel småhus med miljöprofil. Planeringen syns på husen:</p>' +
          '<ul><li><strong>Småhus & villaförort:</strong> stugor med flaggstång, poolvillor, kedjehus, radhus och närbutiker. Husen blir som högst villor och radhus.</li>' +
          '<li><strong>Tät stadsbebyggelse:</strong> stenstadshus med butiker i gatuplan, hörnhus med torn, skyskrapor och gallerior. Här kan bostäderna växa till höghus.</li>' +
          '<li><strong>Miljöprofil:</strong> trävillor med solceller, trähus med gröna balkonger, gröna höghus, ekobutiker och kontor med sedumtak. Ingen tung industri.</li></ul>' +
          '<p>De flesta husen i stadsdelen får den egna stilen, resten ser ut som vanligt. Knappen <strong>Stadsdelar</strong> (Z) visar dem på kartan med färg och en tydlig gräns, och de andra vyerna stängs. Pilen bredvid knappen listar dina stadsdelar: välj en för att se den på kartan och ändra dess regler.</p>'
      },
      {
        id: 'service',
        label: 'Service & händelser',
        icon: 'cat_service',
        html:
          '<p>Brandstationer, polisstationer, vårdcentraler och sjukhus finns under ' + path('Blåljus') + '. Äldreboenden, driftdepåer, sopstationer, kyrkor och kyrkogårdar finns under ' + path('Service') + '.</p>' +
          '<p>Varje servicebyggnad har en räckvidd och en kapacitet, och hjälper alltid de närmaste husen först. När du väljer en servicebyggnad tonas resten av staden ned. Byggnader av samma typ lyser upp med sina cirklar, så att du ser var täckningen saknas.</p>' +
          '<h4>Bygg ut service och skolor</h4><p>Klicka på en servicebyggnad eller skola och välj under <strong>Bygg ut</strong>. Byggnaden är öppen medan bygget pågår, och påbyggnaden syns på kartan när den är klar.</p>' +
          '<ul><li><strong>Antenn eller mast:</strong> längre räckvidd och snabbare fordon.</li><li><strong>Garage:</strong> fler fordon som kan vara ute samtidigt.</li><li><strong>Extra våning eller flygel:</strong> plats för fler.</li><li><strong>Skolor och bibliotek:</strong> fler våningar, en i taget.</li><li>Varje påbyggnad ökar driftskostnaden.</li></ul>' +
          '<p>Peka på en utbyggnad för att se vad den ger innan du bygger. På en pekskärm trycker du på raden bredvid knappen. I rutan ser du till exempel hur många fler som får hjälp eller plats. På kartan visar en streckad cirkel den nya räckvidden, och husen som får bättre service blir gröna. En grön knapp betyder att du har råd. Annars ser du hur mycket som saknas, eller att du måste vänta.</p>' +
          '<h4>Stadsbyggnader</h4><p>Varje milstolpe låser upp en unik byggnad under ' + path('Stadsbyggnader') + '. Du kan bygga en av varje. De flesta påverkar hela staden, oavsett var de ligger, men ger mindre om de saknar el eller vatten. De betalda stadsbyggnaderna kan inte börja brinna.</p><ul>' +
          '<li><strong>Borgmästarens hus</strong> (' + BM.MILESTONES[0].name + ', gratis): höjer trivseln i bostäderna runt omkring.</li>' +
          ['stadshus', 'skattekontor', 'tingsratt', 'museum', 'palats'].map((t) => '<li><strong>' + BM.BUILDINGS[t].name + '</strong> (' + BM.MILESTONES[BM.BUILDINGS[t].unlock - 1].name + ', ' + BM.formatMoney(BM.BUILDINGS[t].cost) + '): ' + BM.esc(BM.Civic.effects(t).join('. ')) + '.' + (BM.BUILDINGS[t].service ? ' Ger även kultur inom ' + BM.BUILDINGS[t].service.radius + ' rutor.' : '') + '</li>').join('') + '</ul>' +
          '<h4>Händelser</h4>' +
          '<ul><li><strong>Brand:</strong> brandbilar kommer från brandstationen. Släcks branden inte i tid blir huset en ruin.</li>' +
          '<li><strong>Ruiner</strong> sänker trivseln i närheten och blockerar rutan. Röj dem med bulldozern (X).</li>' +
          '<li><strong>Brott, sjukdom och sopor:</strong> polisstation och vårdcentral (under Blåljus) och sopstation (under Service).</li>' +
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
          '<p>Ju fler hushåll som når skolorna, desto högre blir <strong>utbildningsnivån</strong>. Den behövs för flera milstolpar och för de högsta bostadsnivåerna. Kärnkraftverk, sjukhus, reningsverk, kontor och hi-tech arbetar sämre om nivån är för låg.</p>' +
          '<p>Klicka på <strong>Invånare</strong> i toppraden för att se snittålder, åldersgrupper och hur många som har läst varje skolnivå. Barn läser i rätt ålder. Vuxna kan läsa in nivåerna efteråt, men det går långsammare. Bussar förlänger vägen eleverna kan resa till skolan.</p>'
      },
      {
        id: 'tourism',
        label: 'Turism & evenemang',
        icon: 'cat_tourism',
        html:
          '<p>Från milstolpen ' + BM.Milestones.featureMilestone('tourism').name + ' börjar turister komma till staden. Turismmätaren under toppraden visar hur många besökare som kommer varje månad och hur många stjärnor staden har som resmål. Klicka på den för en översikt med tips. Byggnaderna finns under ' + path('Turism & evenemang') + ', och när fliken är öppen visar rutan till vänster läget just nu.</p>' +
          '<h4>Så kommer turisterna</h4><ul>' +
          '<li><strong>Sevärdheter</strong> lockar besökare: museer, konsthallen, nöjesfältet, djurparken, utsiktstornet, fyren, arenorna, friluftsscenen, strandbadet och stadsmuseet. Flera av samma sort lockar mindre än olika sorter.</li>' +
          '<li><strong>Läget</strong> spelar roll. Utsiktstornet och observatoriet lockar mer nära berg, campingen och utsiktstornet vid vatten och fyren på kust- och skärgårdskartor. Kartan och berg på din mark ger också lite turism.</li>' +
          '<li><strong>Dragningskraften</strong> beror på trivsel, brottslighet och luften. En turistbyrå marknadsför staden. Fler turister kommer på sommaren.</li>' +
          '<li><strong>Bäddar:</strong> hotell, lyxhotell och camping låter turisterna sova över. Då handlar de mer och betalar turistskatt per natt. Utan lediga bäddar åker de flesta hem samma dag. Campingen är mest öppen på sommaren.</li></ul>' +
          '<p>Turismen ger intäkter från turistskatten och från turisternas inköp i butikerna, och fler turister ger butikerna fler kunder. Många turister ger lite mer trafik och ficktjuvar. Turistskatten ändras under Skatter & avgifter i budgeten – en hög skatt gör att färre kommer.</p>' +
          '<h4>Evenemang</h4><p>Klicka på en arena, friluftsscenen, konserthuset eller evenemangshallen för att boka ett evenemang: matcher, konserter, festivaler, teater, mässor, galor och isshower. Kommunen betalar när du bokar, och sedan tar förberedelserna några dagar.</p><ul>' +
          '<li>Publiken är invånare som vill gå och besökare utifrån. Fler stjärnor och ett bättre <strong>rykte</strong> för byggnaden lockar fler. Fullsatta evenemang höjer ryktet mest.</li>' +
          '<li>Kommunen får en del av biljettintäkterna. Besökarna utifrån sover på hotellen och handlar i staden, och efteråt höjer feststämningen trivseln en tid. Mässor ger butikerna extra affärer en månad.</li>' +
          '<li>Utomhus kan regn hålla folk hemma. Festivaler hålls bara på sommaren, friluftsscenen är stängd på vintern och finaler kräver ett gott rykte.</li>' +
          '<li>Efter ett evenemang behöver byggnaden vila några dagar, och samma evenemang kan bokas igen först efter en tid.</li></ul>'
      },
      {
        id: 'research',
        label: 'Forskning',
        icon: 'flask',
        html:
          '<p>Under ' + path('Utbildning') + ' finns <strong>observatoriet</strong> (från ' + BM.MILESTONES[BM.BUILDINGS.observatorium.unlock - 1].name + ') och <strong>forskningslabbet</strong> (från ' + BM.MILESTONES[BM.BUILDINGS.forskningslab.unlock - 1].name + ', kräver ett universitet). Klicka på byggnaden och starta ett projekt. Varje byggnad driver ett projekt i taget, och varje projekt görs en gång. Projekten kräver inget mer av dig – du får en notis när de är klara.</p>' +
          '<ul>' + BM.RESEARCH.map((p) => '<li><strong>' + BM.esc(p.name) + '</strong> (' + (p.at === 'obs' ? 'observatoriet' : 'labbet') + ', ' + BM.formatMoney(p.cost) + '): ' + BM.esc(p.fact) + '.</li>').join('') + '</ul>' +
          '<p>Forskningen går fortare med hög utbildningsnivå och el. Observatoriet ser bäst långt från stadens ljus och nära berg, och det ger också kultur åt bostäderna runt omkring.</p>'
      },
      {
        id: 'economy',
        label: 'Ekonomi & skatter',
        icon: 'coin',
        html:
          '<p>Varje månad får staden skatter, avgifter och taxor, och betalar drift för allt du har byggt. Prognosen bredvid kassan visar om du går plus (▲) eller minus (▼). Detaljerna finns i budgeten (B).</p>' +
          '<p>Nästan alla byggnader kostar pengar varje månad, och service betalar sig sällan själv. Bygg det som behövs mest först, placera det så att många nås och spara till de stora byggnaderna. En byggnads driftskostnad visas när du klickar på den. Du kan bygga även när spelet är pausat (mellanslag). Då syns skylten <strong>Spelet är pausat</strong> mitt på skärmen.</p>' +
          '<h4>Skattejustering</h4><p>Reglagen för skatter, avgifter och taxor låses upp vid milstolpen ' + BM.Milestones.featureMilestone('taxes').name + '. Höga skatter ger mer pengar på kort sikt, men sänker trivseln och bromsar inflyttningen. Höga avgifter minskar servicebyggnadernas räckvidd.</p>' +
          '<h4>Kommunala lån</h4><p>Lån är låsta tills kassan når 0 kr första gången. Upplåsta lån förblir upplåsta och kan tas igen när de är betalda. Du kan ha ett av varje typ, alltså högst ' + BM.Loans.MAX_ACTIVE + ' samtidigt. Det du har betalat av på ett lån kan du låna igen med <strong>Låna till</strong>:</p><ul>' + loans + '</ul>' +
          '<p>Amortering och ränta dras automatiskt varje månad. Du kan när som helst betala av resten och slippa framtida ränta.</p>'
      },
      {
        id: 'mayor',
        label: 'Beslut, val & tidning',
        icon: 'gavel',
        html:
          '<h4>Borgmästarens beslut</h4><p>Från milstolpen ' + BM.MILESTONES[0].name + ' skickar invånare, företag och föreningar ärenden till dig, ungefär ett var tredje månad. Det första ärendet visas i ett eget fönster. Sedan kommer ett ärende som en notis överst på skärmen ungefär var tredje månad, och däremellan visar knappen <strong>Nytt ärende!</strong>. Under valåret kommer ärendena tätare: valårets första ärende och sedan ungefär vart tredje visas i ett eget fönster, och övriga som en notis. Öppna dem med knappen <strong>Förtroende</strong> under toppraden, eller med F. Varje svar visar vad det kostar och vad det ger: trivsel, utsläpp, brottslighet, efterfrågan på zoner eller ditt förtroende. Vissa beslut får följder långt senare.</p>' +
          '<ul><li>Svarar du inte inom ' + BM.Decisions.EXPIRE + ' månader blir det som det alltid har varit, och förtroendet sjunker lite.</li>' +
          '<li>Vill du inte ha notiser om nya ärenden? Klicka på <strong>Visa inte ärendenotiser</strong> på notisen eller <strong>Stäng av ärendenotiser</strong> i fönstret, eller ta bort bocken under Inställningar. Där slår du också på dem igen. Knappen under toppraden visar ändå när ett ärende väntar.</li>' +
          '<li>Vissa ärenden handlar om årstider och högtider, som midsommar, lucia och snöoväder. Andra kommer bara när staden har rätt byggnader.</li>' +
          '<li><strong>Löften:</strong> lovar du till exempel en vårdcentral eller en park måste den byggas i tid. Håller du löftet stiger förtroendet, annars sjunker det mer.</li></ul>' +
          '<h4>Förtroende och val</h4><p>Förtroendet följer långsamt invånarnas trivsel och påverkas av dina beslut. Val hålls i september vart fjärde år. Får du minst 50 % av rösterna blir du omvald och staden får ett statsbidrag. Förlorar du sitter du kvar, men i minoritet: skatteintäkterna blir 6 % lägre i ett år.</p>' +
          '<h4>Lokaltidningen</h4><p>Varje månad kommer ett nytt nummer av lokaltidningen (P), och tidningsknappen gungar till. Vid stora nyheter, och ungefär var tredje månad, glider förstasidans rubrik dessutom in som en notis överst på skärmen. Den skriver om bränder, läckor och inbrott, nya byggnader, dina beslut, skatter och ekonomi, och om samma sak händer flera gånger på samma plats märks det i rubrikerna. Varje nummer har också en insändare från en invånare. Klicka på <strong>Visa på kartan</strong> för att se var det hände. Notiserna om tidningen kan stängas av med <strong>Visa inte tidningsnotiser</strong> på notisen eller under Inställningar, där du också slår på dem igen.</p>' +
          '<h4>Följ en familj</h4><p>Klicka på ett bostadshus för att se vilka som bor där: vad de heter, var de jobbar och går i skolan och vad de tycker. Bläddra mellan hushållen med pilarna. Med <strong>Följ familjen</strong> får du en notis när något händer, till exempel när ett barn börjar skolan eller flyttar hemifrån, och tidningen skriver om familjen varje månad.</p>'
      },
      {
        id: 'season',
        label: 'Stadsliv, dygn & tangenter',
        icon: 'sun',
        html:
          '<h4>Bilarna</h4><p>Varje bil hör till ett hushåll. Den kör till jobbet, affären, skolan, en fritidsaktivitet eller vänner, står parkerad där en stund och kör sedan hem igen. En del handlar på vägen hem från jobbet. En bubbla visar ärendet när bilen startar och när den är framme. Klicka på en bil för att se vart den ska och vilken väg den tar.</p>' +
          '<p>Det blir fler bilar när staden och vägnätet växer, och färre när fler har nära till en buss. De kortaste sträckorna går invånarna i stället.</p>' +
          '<h4>Fotgängare</h4><p>Invånarna promenerar på trottoaren till affären, parken, skolan, bussen och grannarna, och en del har med sig hunden. De syns från normal zoom och närmare.</p>' +
          '<h4>Dygnsrytm</h4><p>Med knappen bredvid hastigheterna i toppraden väljer du <strong>Dag och natt växlar</strong> (standard), <strong>Alltid dag</strong> eller <strong>Alltid kväll</strong>. På kvällen tänds gatlyktor, fönster och strålkastare. Hus utan el är mörka. På natten är det färre bilar och fotgängare ute, och sommarnätterna är kortare än vinternätterna. Kartvyerna visas alltid i dagsljus.</p>' +
          '<h4>Kartvyer</h4><p>Under <strong>Kartvyer</strong> under toppraden finns tre vyer. <strong>Trivsel</strong> (T) färgar husen efter hur nöjda invånarna är. <strong>Utsläpp</strong> (U) visar smog och hus med dålig luft. <strong>Brottslighet</strong> (R) visar var brotten är många och hur långt polisen når. Grönt är bra och rött är dåligt, och en ruta till vänster förklarar färgerna.</p>' +
          '<h4>Ångra</h4><p>Ctrl+Z eller pilknappen bredvid byggmenyn ångrar det senaste bygget, och du får tillbaka hela kostnaden. Det går att ångra de tio senaste byggena, upp till ' + BM.UNDO_DAYS + ' speldagar efteråt, så länge inget annat har byggts eller rivits på samma plats.</p>' +
          '<h4>Årstider</h4>' +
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
            ['T / U / R', 'Kartvyer: trivsel, utsläpp, brottslighet'],
            ['Z', 'Visa stadsdelar'],
            ['F', 'Borgmästarens beslut'],
            ['P', 'Lokaltidningen'],
            ['Ctrl + Z', 'Ångra det senaste bygget'],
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
