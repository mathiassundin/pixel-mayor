/* Borgmästaren – ärendena som hamnar på borgmästarens bord (Model, innehåll) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Varje ärende: title, from (vem som skickade det), icon, when(q) = när ärendet kan dyka upp (se BM.Decisions.query),
   * text med {namn} som fylls i (city, area, inArea, company, shop, person, elder, paper, year och egna värden från ctx),
   * options: svarsalternativ. def = det som blir av om ingen svarar.
   * cooldown = månader innan samma ärende kan komma igen. followOnly = kommer bara som följd av ett annat beslut.
   *
   * Effekter (fx): cash = engångsbelopp, monthly = [kr per månad, månader] (beloppen växer med staden),
   * trust = förtroende, och [värde, månader] för happy (trivsel), crime (minskad brottslighet), edu (utbildning 0–1),
   * move (inflyttning), tax (skatteintäkter), upkeep (billigare drift), pollution (utsläpp), fire (brandrisk)
   * samt res, com, off, ind och tech (efterfrågan på zoner).
   * promise = vallöfte: { types, months, what } – byggs någon av typerna i tid stiger förtroendet, annars sjunker det.
   * follow = [ärende, månader] som kommer som följd av beslutet.
   */
  const LIST = {
    /* ======================= Näringsliv och ekonomi ======================= */
    fabrik: {
      title: '{company} vill bygga en fabrik',
      from: 'Näringslivskontoret',
      icon: 'cat_service',
      when: (q) => q.pop >= 200 && q.kind('ind') > 0,
      ctx: (q, r) => ({ jobs: 40 + Math.floor(r() * 9) * 10 }),
      text: '{company} vill bygga en ny fabrik i {city} och lovar {jobs} nya jobb. I gengäld vill företaget slippa en del av skatten de första åren och bygga utan dyra reningsfilter.',
      options: [
        { label: 'Välkomna, ni får skattelättnaden', fx: { ind: [0.3, 12], tax: [-0.03, 12], pollution: [0.15, 12], trust: 2 }, news: 'Ja till {company} – fabriken kommer till {city}', follow: ['fabrik_rok', 7] },
        { label: 'Välkomna, men med hårda miljökrav', fx: { ind: [0.15, 12], cash: -1500, trust: 1 }, news: '{company} får bygga – men bara med reningsfilter' },
        { label: 'Nej tack', def: true, fx: { trust: -1 }, news: 'Borgmästaren stängde dörren för {company}' }
      ]
    },
    fabrik_rok: {
      followOnly: true,
      title: 'Fabriken släpper ut mer än utlovat',
      from: 'Miljöförvaltningen',
      icon: 'cloud',
      text: 'Mätningar visar att {company} släpper ut betydligt mer rök än företaget lovade. Grannarna klagar på lukten och på sotet på tvätten.',
      options: [
        { label: 'Kräv att företaget installerar filter', fx: { pollution: [-0.15, 18], ind: [-0.1, 6], trust: 2 }, news: '{company} tvingas rena röken' },
        { label: 'Kommunen betalar filtren', fx: { cash: -3000, pollution: [-0.15, 18], trust: 1 }, news: 'Skattebetalarna står för fabrikens filter' },
        { label: 'Låt det vara', def: true, fx: { pollution: [0.1, 12], trust: -4 }, news: 'Röken ligger kvar – borgmästaren tittar bort' }
      ]
    },
    kopcentrum: {
      title: 'Köpcentrum vid infarten?',
      from: 'En fastighetsutvecklare',
      icon: 'coin',
      when: (q) => q.pop >= 600 && q.kind('com') >= 4,
      text: 'En fastighetsutvecklare vill köpa mark vid infarten till {city} och bygga ett stort köpcentrum. Handlarna i centrum är oroliga för att kunderna försvinner.',
      options: [
        { label: 'Sälj marken och säg ja', fx: { cash: 3000, com: [0.3, 12], happy: [-1, 6], trust: -1 }, news: 'Köpcentrum byggs vid infarten – centrumhandlarna rasar' },
        { label: 'Säg nej och rusta upp centrum i stället', fx: { cash: -1500, com: [0.12, 12], happy: [1, 12], trust: 2 }, news: 'Nej till köpcentrum – ja till ett levande centrum' },
        { label: 'Säg nej', def: true, fx: {}, news: 'Inget köpcentrum i {city}' }
      ]
    },
    startup: {
      title: 'Unga entreprenörer söker startbidrag',
      from: 'Företagarföreningen',
      icon: 'chip',
      when: (q) => q.pop >= 400 && q.edu >= 20,
      text: 'Ett gäng nyutexaminerade vill starta företag i {city} i stället för att flytta till storstaden. De söker ett startbidrag och billiga lokaler.',
      options: [
        { label: 'Ge startbidrag', fx: { cash: -2000, off: [0.15, 12], tech: [0.15, 12], edu: [0.01, 12] }, news: '{city} satsar på unga företagare' },
        { label: 'Erbjud billiga lokaler', fx: { monthly: [-120, 12], off: [0.1, 12] }, news: 'Kommunen hyr ut lokaler till nystartade företag' },
        { label: 'Nej', def: true, fx: { move: [-0.03, 6] }, news: 'Unga företagare flyttar härifrån' }
      ]
    },
    bageri: {
      title: '{shop} fyller 50 år',
      from: 'Ägarna till {shop}',
      icon: 'star',
      when: (q) => q.kind('com') > 0,
      cooldown: 96,
      text: '{shop} har funnits i {city} i femtio år, och ägarna bjuder in hela staden. De undrar om kommunen vill vara med och fira.',
      options: [
        { label: 'Bjud på tårta på torget', fx: { cash: -600, happy: [2, 2], trust: 1 }, news: 'Tårtkalas på torget när {shop} fyllde 50' },
        { label: 'Skicka ett gratulationskort', def: true, fx: {}, news: '{shop} firade 50 år' }
      ]
    },
    turism: {
      title: 'Turistkampanj i grannländerna',
      from: 'Turistbyrån',
      icon: 'sun',
      when: (q) => q.pop >= 1000,
      text: 'Turistbyrån vill marknadsföra {city} i Norge, Danmark och Finland. Fler besökare ger mer handel, och en del kanske stannar för gott.',
      options: [
        { label: 'Satsa stort', fx: { cash: -4000, move: [0.15, 12], com: [0.1, 12] }, news: '{city} syns på affischer i hela Norden' },
        { label: 'En mindre kampanj', fx: { cash: -1200, move: [0.05, 6], com: [0.05, 6] }, news: 'Turistbyrån gör reklam för {city}' },
        { label: 'Avstå', def: true, fx: {}, news: 'Ingen turistsatsning i år' }
      ]
    },
    mark: {
      title: 'En byggherre vill köpa kommunal mark',
      from: 'Stadsbyggnadskontoret',
      icon: 'land',
      when: (q) => q.pop >= 300,
      text: 'En byggherre vill köpa ett grönområde {inArea} och bygga kontor där. Priset är bra, men grannarna vill behålla sin gröna plätt.',
      options: [
        { label: 'Sälj marken', fx: { cash: 5000, off: [0.1, 12], happy: [-1, 12], trust: -2 }, news: 'Grönområdet {inArea} såld till byggherre' },
        { label: 'Sälj, men kräv en park på tomten', fx: { cash: 2500, off: [0.05, 12] }, news: 'Byggherren får marken – men måste anlägga en park' },
        { label: 'Behåll grönområdet', def: true, fx: { trust: 1 }, news: 'Grönområdet {inArea} blir kvar' }
      ]
    },
    arenasponsor: {
      title: '{company} vill köpa namnet på arenan',
      from: '{company}',
      icon: 'cat_leisure',
      when: (q) => q.any(['football', 'hockey', 'tennis']),
      cooldown: 120,
      text: '{company} erbjuder kommunen pengar varje månad om arenan får heta {company} Arena. Supportrarna vill behålla det gamla namnet.',
      options: [
        { label: 'Ja, sälj namnet', fx: { monthly: [250, 24], trust: -1 }, news: 'Arenan byter namn – supportrarna buar' },
        { label: 'Nej, arenan behåller sitt namn', def: true, fx: { trust: 1 }, news: 'Arenan behåller sitt namn' }
      ]
    },
    sondag: {
      title: 'Söndagsöppet i butikerna?',
      from: 'Handlarföreningen',
      icon: 'coin',
      when: (q) => q.kind('com') >= 3,
      text: 'Handlarna vill att kommunen tillåter längre öppettider, även på söndagar. Kyrkan och en del anställda tycker att söndagen ska vara vilodag.',
      options: [
        { label: 'Ja, tillåt söndagsöppet', fx: { com: [0.15, 12], tax: [0.02, 12], happy: [-0.5, 6] }, news: 'Nu har butikerna öppet även på söndagar' },
        { label: 'Nej, söndagen är vilodag', def: true, fx: { trust: 1 }, news: 'Butikerna håller stängt på söndagar' }
      ]
    },
    bondemarknad: {
      title: 'Bönderna vill sälja direkt på torget',
      from: 'Lantbrukarnas förening',
      icon: 'farm',
      when: (q) => q.any(['gard']),
      text: 'Bönderna runt {city} vill ha en bondens marknad på torget varje lördag, med grönsaker, ost och honung direkt från gården.',
      options: [
        { label: 'Ja, och kommunen bjuder på marknadsståndet', fx: { cash: -800, happy: [2, 6], com: [0.05, 6] }, news: 'Bondens marknad lockar folk till torget' },
        { label: 'Ja, men bönderna får betala själva', fx: { happy: [1, 6] }, news: 'Bönderna säljer på torget varje lördag' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Ingen bondens marknad i år' }
      ]
    },
    fiber: {
      title: 'Snabbt bredband till alla hushåll',
      from: 'IT-avdelningen',
      icon: 'chip',
      when: (q) => q.pop >= 800,
      cooldown: 999,
      text: 'Många hushåll {inArea} har fortfarande segt internet. IT-avdelningen vill dra fiber till hela staden, men det kostar.',
      options: [
        { label: 'Dra fiber till alla', fx: { cash: -5000, off: [0.15, 24], tech: [0.12, 24], move: [0.05, 24], trust: 2 }, news: 'Hela {city} får fiber' },
        { label: 'Bara i centrum', fx: { cash: -1800, off: [0.08, 12] }, news: 'Fiber till centrum – resten får vänta' },
        { label: 'Låt marknaden sköta det', def: true, fx: { trust: -1 }, news: 'Ingen fibersatsning från kommunen' }
      ]
    },
    film: {
      title: 'Ett filmteam vill spela in i {city}',
      from: 'Ett produktionsbolag',
      icon: 'star',
      when: (q) => q.pop >= 300,
      cooldown: 72,
      text: 'Ett produktionsbolag vill spela in en kriminalserie i {city}. De betalar bra, men vill stänga av flera gator {inArea} under inspelningen.',
      options: [
        { label: 'Ja, spärra av gatorna', fx: { cash: 2500, happy: [-1, 2], move: [0.05, 6] }, news: 'Kameran rullar {inArea} – gatorna avstängda' },
        { label: 'Ja, men utan avspärrningar', fx: { cash: 800, move: [0.02, 6] }, news: 'Filminspelning i {city}' },
        { label: 'Nej', def: true, fx: {}, news: 'Filmteamet fick åka hem' }
      ]
    },

    /* ======================= Skola, vård och omsorg ======================= */
    lararlon: {
      title: 'Lärarna kräver högre lön',
      from: 'Lärarnas fackförening',
      icon: 'school',
      when: (q) => q.any(['primary', 'secondary', 'upper']),
      text: 'Lärarna i {city} säger att lönerna är lägre än i grannkommunerna och att de bästa lärarna söker sig därifrån.',
      options: [
        { label: 'Ja, höj lönerna', fx: { upkeep: [-0.04, 24], edu: [0.02, 24], trust: 2 }, news: 'Lärarna får höjd lön' },
        { label: 'Kompromissa', fx: { upkeep: [-0.02, 12], edu: [0.01, 12] }, news: 'Lärarna fick en del av höjningen' },
        { label: 'Nej, det finns inga pengar', def: true, fx: { trust: -2 }, news: 'Nej till lärarnas lönekrav', follow: ['strejk', 2] }
      ]
    },
    strejk: {
      followOnly: true,
      title: 'Lärarna strejkar',
      from: 'Lärarnas fackförening',
      icon: 'warn',
      text: 'Efter beskedet om lönerna har lärarna gått ut i strejk. Skolorna är stängda och föräldrarna får ta ledigt från jobbet.',
      options: [
        { label: 'Ge med dig och höj lönerna', fx: { upkeep: [-0.05, 24], trust: -1 }, news: 'Strejken är över – lärarna vann' },
        { label: 'Stå fast vid beslutet', def: true, fx: { edu: [-0.02, 6], happy: [-2, 3], trust: -2 }, news: 'Strejken fortsätter – skolorna gapar tomma' }
      ]
    },
    vardpersonal: {
      title: 'Personalbrist i vården',
      from: 'Vårdcentralens chef',
      icon: 'health',
      when: (q) => q.any(['clinic', 'hospital']) && q.pop >= 300,
      text: 'Det saknas sjuksköterskor, och köerna växer. Chefen vill locka ny personal med en välkomstbonus.',
      options: [
        { label: 'Betala välkomstbonus', fx: { cash: -2500, happy: [2, 12] }, news: 'Bonus lockar nya sjuksköterskor till {city}' },
        { label: 'Hyr in personal', fx: { monthly: [-200, 12], happy: [1, 12] }, news: 'Inhyrd personal ska korta vårdköerna' },
        { label: 'Vänta och se', def: true, fx: { happy: [-2, 6], trust: -1 }, news: 'Vårdköerna växer i {city}' }
      ]
    },
    pensionarsbuss: {
      title: 'Gratis buss för pensionärer?',
      from: 'Pensionärsföreningen',
      icon: 'cat_transit',
      when: (q) => q.has('busstop') && q.has('busdepot'),
      cooldown: 120,
      text: 'Pensionärsföreningen vill att alla över 65 ska få åka gratis med bussen. Det blir lättare att handla och träffa vänner, men kommunen förlorar biljettintäkter.',
      options: [
        { label: 'Ja, gratis buss för pensionärer', fx: { monthly: [-150, 36], happy: [2, 36], trust: 2 }, news: 'Pensionärerna åker gratis med bussen' },
        { label: 'Halva priset', fx: { monthly: [-70, 36], happy: [1, 36] }, news: 'Halva priset på bussen för pensionärer' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Inga gratisresor för pensionärerna' }
      ]
    },
    skolmat: {
      title: 'Föräldrar vill ha ekologisk skolmat',
      from: 'Föräldraföreningen',
      icon: 'leaf',
      when: (q) => q.any(['preschool', 'primary']),
      text: 'Föräldrarna vill att skolorna och förskolorna serverar ekologisk och närodlad mat. Det kostar mer, men barnen äter bättre.',
      options: [
        { label: 'Ja, ekologiskt och närodlat', fx: { monthly: [-120, 24], happy: [1, 24], edu: [0.005, 24] }, news: 'Nu blir skolmaten ekologisk' },
        { label: 'Ekologiskt en dag i veckan', fx: { monthly: [-30, 24] }, news: 'Ekologisk skolmat på fredagar' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Skolmaten blir som förut' }
      ]
    },
    bibliotek: {
      title: 'Söndagsöppet på biblioteket?',
      from: 'Biblioteket',
      icon: 'school',
      when: (q) => q.has('library'),
      cooldown: 96,
      text: 'Biblioteket vill ha öppet även på söndagar, med sagostund för barnen och läxhjälp för de äldre eleverna.',
      options: [
        { label: 'Ja, söndagsöppet med läxhjälp', fx: { monthly: [-90, 24], edu: [0.01, 24], happy: [1, 24] }, news: 'Biblioteket öppnar på söndagar' },
        { label: 'Nej', def: true, fx: {}, news: 'Biblioteket fortsätter vara stängt på söndagar' }
      ]
    },
    aldre: {
      title: 'Mer aktiviteter på äldreboendet',
      from: 'Anhöriga på äldreboendet',
      icon: 'people',
      when: (q) => q.has('elderly'),
      text: 'De anhöriga tycker att dagarna på äldreboendet är långa och tomma. De vill ha musik, utflykter och någon som ordnar aktiviteter.',
      options: [
        { label: 'Anställ en aktivitetssamordnare', fx: { monthly: [-120, 24], happy: [1, 24], trust: 1 }, news: 'Dans och utflykter på äldreboendet' },
        { label: 'Bjud in föreningar och volontärer', fx: { happy: [0.5, 12], trust: 1 }, news: 'Föreningar besöker äldreboendet' },
        { label: 'Nej', def: true, fx: { trust: -2 }, news: 'Inga nya aktiviteter för de äldre' }
      ]
    },
    stegbil: {
      title: 'Räddningstjänsten vill ha en ny stegbil',
      from: 'Räddningstjänsten',
      icon: 'fire',
      when: (q) => q.any(['fire_s', 'fire_l']) && q.kind('tall') > 0,
      text: 'Den gamla stegbilen når inte upp till de högsta husen {inArea}. Räddningstjänsten vill köpa en ny.',
      options: [
        { label: 'Köp en ny stegbil', fx: { cash: -3500, fire: [-0.25, 36] }, news: 'Ny stegbil når även de högsta husen' },
        { label: 'Renovera den gamla', fx: { cash: -1000, fire: [-0.1, 24] }, news: 'Gamla stegbilen får ny motor' },
        { label: 'Nej', def: true, fx: { fire: [0.1, 12] }, news: 'Ingen ny stegbil till räddningstjänsten' }
      ]
    },
    kameror: {
      title: 'Kameror i centrum?',
      from: 'Polisen',
      icon: 'crime',
      when: (q) => q.any(['police_s', 'police_l']) && q.pop >= 500,
      cooldown: 96,
      text: 'Polisen vill sätta upp övervakningskameror på torget och vid busshållplatserna. Många känner sig tryggare, andra tycker att det är ett intrång i privatlivet.',
      options: [
        { label: 'Ja, i hela centrum', fx: { cash: -2500, crime: [0.12, 36], trust: -2 }, news: 'Kameror övervakar centrum – integritetsdebatt i {city}' },
        { label: 'Bara vid busshållplatserna', fx: { cash: -800, crime: [0.05, 36] }, news: 'Kameror vid busshållplatserna' },
        { label: 'Nej', def: true, fx: { trust: 1 }, news: 'Inga kameror i {city}' }
      ]
    },
    grannsamverkan: {
      title: 'Grannsamverkan mot inbrott',
      from: 'Boende {inArea}',
      icon: 'crime',
      when: (q) => q.unlocked('police_s') && q.pop >= 200,
      text: 'Efter flera inbrott {inArea} vill grannarna starta grannsamverkan. De ber kommunen om skyltar och en informationskväll med polisen.',
      options: [
        { label: 'Ja, kommunen hjälper till', fx: { cash: -400, crime: [0.06, 18], happy: [1, 6] }, news: 'Grannarna håller koll {inArea}' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Ingen hjälp till grannsamverkan' }
      ]
    },
    ungdomsgard: {
      title: 'Ungdomarna vill ha en ungdomsgård',
      from: 'Ungdomsrådet',
      icon: 'people',
      when: (q) => q.pop >= 400,
      cooldown: 96,
      text: 'Ungdomarna i {city} säger att det inte finns något att göra på kvällarna. De vill ha en ungdomsgård med musikrum och pingisbord.',
      options: [
        { label: 'Öppna en ungdomsgård', fx: { monthly: [-180, 36], crime: [0.08, 36], happy: [1, 36], trust: 2 }, news: 'Ny ungdomsgård öppnar i {city}' },
        { label: 'Prova ett år', fx: { monthly: [-180, 12], crime: [0.05, 12] }, news: 'Ungdomsgården får ett år på sig' },
        { label: 'Nej', def: true, fx: { crime: [-0.03, 12], trust: -1 }, news: 'Ingen ungdomsgård – ungdomarna hänger på torget' }
      ]
    },
    influensa: {
      title: 'Influensan är på väg',
      from: 'Smittskyddsläkaren',
      icon: 'health',
      when: (q) => (q.month >= 10 || q.month <= 1) && q.any(['clinic', 'hospital']),
      cooldown: 24,
      text: 'En ny influensa sprider sig i landet. Smittskyddsläkaren föreslår gratis vaccin för alla som vill.',
      options: [
        { label: 'Gratis vaccin för alla', fx: { cash: -1500, happy: [1, 4] }, news: 'Långa köer för gratis vaccin' },
        { label: 'Gratis vaccin för äldre', fx: { cash: -500 }, news: 'De äldre får gratis vaccin' },
        { label: 'Bara information', def: true, fx: { happy: [-2, 3] }, news: 'Influensan slår till – många sjukskrivna' }
      ]
    },

    /* ======================= Miljö och natur ======================= */
    plastpase: {
      title: 'Förbud mot plastpåsar?',
      from: 'Miljöpartiets lokalavdelning',
      icon: 'trash',
      when: (q) => q.has('garbage') && q.kind('com') > 0,
      cooldown: 120,
      text: 'Plastpåsar flyger runt i parkerna och hamnar i vattnet. Förslaget är att förbjuda dem i alla butiker i {city}.',
      options: [
        { label: 'Ja, förbjud plastpåsar', fx: { pollution: [-0.05, 24], com: [-0.05, 6], trust: 1 }, news: 'Plastpåsarna förbjuds i {city}' },
        { label: 'Nej', def: true, fx: {}, news: 'Plastpåsarna får vara kvar' }
      ]
    },
    trad: {
      title: 'Plantera tusen träd',
      from: 'Naturskyddsföreningen',
      icon: 'leaf',
      when: (q) => q.pop >= 200,
      cooldown: 72,
      text: 'Naturskyddsföreningen vill plantera tusen träd längs gatorna och i parkerna, så att {city} blir grönare och svalare på sommaren.',
      options: [
        { label: 'Ja, kommunen betalar', fx: { cash: -2500, happy: [2, 36], pollution: [-0.05, 36] }, news: 'Tusen nya träd i {city}' },
        { label: 'Låt skolbarnen plantera', fx: { cash: -600, happy: [1, 24], edu: [0.005, 12] }, news: 'Skolbarnen planterar träd' },
        { label: 'Nej', def: true, fx: {}, news: 'Inga nya träd i år' }
      ]
    },
    bilfri: {
      title: 'Bilfri söndag i centrum',
      from: 'Cykelföreningen',
      icon: 'cat_transit',
      when: (q) => q.pop >= 800,
      text: 'Cykelföreningen vill stänga centrum för biltrafik en söndag i månaden, med marknad, musik och lekande barn på gatorna.',
      options: [
        { label: 'Ja, prova i ett år', fx: { happy: [1, 12], com: [-0.05, 12], pollution: [-0.05, 12] }, news: 'Bilfri söndag lockade tusentals' },
        { label: 'Nej', def: true, fx: {}, news: 'Bilarna får köra i centrum som vanligt' }
      ]
    },
    kolfilter: {
      title: 'Grannarna klagar på kolkraftverket',
      from: 'Boende nära kolkraftverket',
      icon: 'cloud',
      when: (q) => q.has('coal'),
      cooldown: 60,
      text: 'Röken från kolkraftverket sprider sig över bostäderna. Grannarna vill att kommunen installerar moderna filter.',
      options: [
        { label: 'Installera filter', fx: { cash: -4500, pollution: [-0.2, 60] }, news: 'Kolkraftverket får nya filter' },
        { label: 'Betala grannarna en ersättning', fx: { cash: -1500, trust: 1 }, news: 'Grannarna får ersättning för röken' },
        { label: 'Ignorera klagomålen', def: true, fx: { trust: -3, happy: [-1, 12] }, news: 'Röken fortsätter – grannarna rasar' }
      ]
    },
    kaniner: {
      title: 'Kaninerna har tagit över parken',
      from: 'Parkförvaltningen',
      icon: 'leaf',
      when: (q) => q.any(['park_s', 'park_l', 'koloni']),
      cooldown: 96,
      weight: 0.7,
      text: 'Hundratals kaniner har grävt hål i gräsmattorna och ätit upp tulpanerna i parken. Barnen älskar dem, men trädgårdsmästarna förtvivlar.',
      options: [
        { label: 'Flytta dem ut på landet', fx: { cash: -1000, happy: [1, 3], trust: 1 }, news: 'Kaninerna flyttar till landet' },
        { label: 'Anlita en jägare', fx: { cash: -300, trust: -2 }, news: 'Jägare i parken – djurvänner upprörda' },
        { label: 'Låt dem vara', def: true, fx: { happy: [-0.5, 6] }, news: 'Kaninerna regerar i parken' }
      ]
    },
    alger: {
      title: 'Algblomning vid badet',
      from: 'Miljöförvaltningen',
      icon: 'drop',
      when: (q) => q.season === 'summer' && q.has('strandbad'),
      cooldown: 24,
      text: 'Det värmeböljiga vädret har gett algblomning vid strandbadet. Vattnet är grönt och kan vara giftigt för små barn och hundar.',
      options: [
        { label: 'Stäng badet tills vidare', fx: { happy: [-1, 2], trust: 1 }, news: 'Strandbadet stängt på grund av alger' },
        { label: 'Sanera vattnet', fx: { cash: -1800, happy: [1, 3] }, news: 'Badet räddat – algerna borta' },
        { label: 'Håll öppet ändå', def: true, fx: { happy: [-1, 3], trust: -3 }, news: 'Badet öppet trots varningar' }
      ]
    },
    algar: {
      title: 'Älgar på vägarna',
      from: 'Trafikverket',
      icon: 'warn',
      when: (q) => q.roads >= 40 && (q.season === 'autumn' || q.season === 'winter'),
      cooldown: 36,
      text: 'Flera bilister har nästan krockat med älgar på vägarna in mot {city}. Trafikverket föreslår viltstängsel.',
      options: [
        { label: 'Bygg viltstängsel', fx: { cash: -1800, happy: [1, 12] }, news: 'Viltstängsel ska stoppa älgarna' },
        { label: 'Sätt upp varningsskyltar', fx: { cash: -200 }, news: 'Nya älgvarningsskyltar' },
        { label: 'Gör inget', def: true, fx: { happy: [-1, 3] }, news: 'Ny älgkrock utanför {city}' }
      ]
    },
    cykel: {
      title: 'Cykelbanor genom hela stan',
      from: 'Cykelföreningen',
      icon: 'cat_transit',
      when: (q) => q.pop >= 600,
      cooldown: 120,
      text: 'Cyklisterna vill ha riktiga cykelbanor som binder ihop bostadsområdena med centrum, skolorna och jobben.',
      options: [
        { label: 'Bygg cykelbanor', fx: { cash: -3500, pollution: [-0.08, 36], happy: [2, 36] }, news: 'Cykelbanor genom hela {city}' },
        { label: 'Måla cykelfält på gatorna', fx: { cash: -900, happy: [1, 24] }, news: 'Målade cykelfält ska räcka – tills vidare' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Inga cykelbanor i år' }
      ]
    },
    led: {
      title: 'Byt till LED-gatlyktor',
      from: 'Tekniska förvaltningen',
      icon: 'bolt',
      when: (q) => q.roads >= 60,
      cooldown: 999,
      text: 'Gatlyktorna i {city} är gamla och drar mycket el. LED-lampor kostar en del nu men sparar pengar varje månad i många år.',
      options: [
        { label: 'Byt alla lampor', fx: { cash: -2500, monthly: [120, 60], trust: 1 }, news: 'Nya LED-lyktor lyser upp {city}' },
        { label: 'Nej', def: true, fx: {}, news: 'Gatlyktorna blir som de är' }
      ]
    },

    /* ======================= Kultur, högtider och fest ======================= */
    midsommar: {
      title: 'Midsommarfirande på torget',
      from: 'Hembygdsföreningen',
      icon: 'leaf',
      when: (q) => q.month === 5,
      cooldown: 11,
      weight: 3,
      text: 'Midsommar närmar sig! Hembygdsföreningen undrar om kommunen vill stå för majstången, dansbanan och spelmännen i år.',
      options: [
        { label: 'Stort firande med dans och spelmän', fx: { cash: -1200, happy: [3, 2], trust: 2 }, news: 'Tusentals dansade små grodorna på torget' },
        { label: 'En enkel majstång', fx: { cash: -300, happy: [1, 2] }, news: 'Midsommar firades med majstång på torget' },
        { label: 'Inget firande i år', def: true, fx: { trust: -1 }, news: 'Ingen midsommar på torget – invånarna besvikna' }
      ]
    },
    julmarknad: {
      title: 'Julmarknad i centrum',
      from: 'Handlarföreningen',
      icon: 'snow',
      when: (q) => q.month === 10 && q.kind('com') > 0,
      cooldown: 11,
      weight: 3,
      text: 'Handlarna vill ha julmarknad i centrum i december, med glögg, pepparkakor och ett stort julgran på torget.',
      options: [
        { label: 'Ja, med julgran och ljusslingor', fx: { cash: -900, com: [0.1, 2], happy: [2, 2] }, news: 'Julmarknaden öppnar – julgranen tänd på torget' },
        { label: 'Ja, men handlarna betalar', fx: { happy: [1, 2] }, news: 'Julmarknad i centrum' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Ingen julmarknad i år' }
      ]
    },
    lucia: {
      title: 'Luciatåg genom stan',
      from: 'Skolorna i {city}',
      icon: 'candle',
      when: (q) => q.month === 11 && q.any(['primary', 'preschool']),
      cooldown: 11,
      weight: 3,
      text: 'Skolbarnen vill gå i luciatåg genom hela {city}, från skolan till äldreboendet och torget. De behöver ljus och avspärrade gator.',
      options: [
        { label: 'Ja, självklart', fx: { cash: -200, happy: [1, 1], trust: 1 }, news: 'Luciatåget lyste upp decembermörkret' },
        { label: 'Nej, det blir för krångligt', def: true, fx: { trust: -2 }, news: 'Inget luciatåg i stan – barnen ledsna' }
      ]
    },
    valborg: {
      title: 'Valborgsbrasa',
      from: 'Scoutkåren',
      icon: 'fire',
      when: (q) => q.month === 3,
      cooldown: 11,
      weight: 3,
      text: 'Scouterna vill tända en stor valborgsbrasa och sjunga in våren. Räddningstjänsten är lite orolig för gnistorna.',
      options: [
        { label: 'Stor brasa', fx: { cash: -300, happy: [2, 2], fire: [0.2, 1] }, news: 'Vårsång vid valborgsbrasan' },
        { label: 'Brasa med brandvakt', fx: { cash: -700, happy: [2, 2] }, news: 'Valborgsbrasan brann tryggt med brandvakt' },
        { label: 'Ställ in', def: true, fx: { trust: -1 }, news: 'Ingen valborgsbrasa i år' }
      ]
    },
    festival: {
      title: 'En festival vill hyra friluftsscenen',
      from: 'En festivalarrangör',
      icon: 'star',
      when: (q) => q.has('scen') && (q.season === 'summer' || q.season === 'spring'),
      cooldown: 12,
      text: 'En arrangör vill ordna en tre dagar lång musikfestival på friluftsscenen. Det blir liv och rörelse, men också buller och skräp.',
      options: [
        { label: 'Ja', fx: { cash: 2000, happy: [2, 3], crime: [-0.05, 2] }, news: 'Festivalen fyllde {city} med musik' },
        { label: 'Ja, men tyst efter klockan 22', fx: { cash: 1000, happy: [1, 3] }, news: 'Festival – men tyst efter tio' },
        { label: 'Nej', def: true, fx: {}, news: 'Ingen festival i sommar' }
      ]
    },
    staty: {
      title: 'Någon har stickat en mössa till statyn',
      from: 'Parkförvaltningen',
      icon: 'cat_deco',
      when: (q) => q.any(['borgstaty', 'kungastaty', 'stadstorg']),
      cooldown: 120,
      weight: 0.6,
      text: 'En hemlig stickare har klätt statyn i en randig mössa och halsduk. Folk står i kö för att ta bilder, men parkförvaltningen vill ta bort den.',
      options: [
        { label: 'Låt mössan sitta kvar', fx: { happy: [1, 6], trust: 2 }, news: 'Statyn får behålla sin mössa' },
        { label: 'Ta bort den', def: true, fx: { trust: -1 }, news: 'Statyns mössa är borta – stickaren slår till igen?' }
      ]
    },
    gatunamn: {
      title: 'Döp en gata efter {elder}',
      from: 'Hembygdsföreningen',
      icon: 'star',
      when: (q) => q.pop >= 300,
      cooldown: 72,
      text: '{elder} har tränat stadens barn i fotboll och simning i femtio år. Hembygdsföreningen vill döpa en gata {inArea} efter hen.',
      options: [
        { label: 'Ja, gatan får hens namn', fx: { trust: 2, happy: [1, 6] }, news: 'Ny gata uppkallad efter {elder}' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Inget gatunamn för {elder}' }
      ]
    },
    avancemang: {
      title: 'Laget har gått upp i högsta serien',
      from: 'Idrottsföreningen',
      icon: 'cat_leisure',
      when: (q) => q.any(['football', 'hockey']),
      cooldown: 48,
      text: 'Stadens lag har gått upp i högsta serien för första gången på trettio år! Supportrarna vill fira med kortege genom stan.',
      options: [
        { label: 'Kortege och fest på torget', fx: { cash: -1200, happy: [3, 3], trust: 2 }, news: 'Hela {city} firade avancemanget' },
        { label: 'Skicka ett gratulationstelegram', def: true, fx: { trust: -1 }, news: 'Laget firade – utan kommunen' }
      ]
    },
    jubileum: {
      title: '{city} firar jubileum',
      from: 'Kulturförvaltningen',
      icon: 'star',
      when: (q) => q.year % 10 === 0 && q.pop >= 300,
      cooldown: 100,
      weight: 2,
      text: 'Det är {year} år sedan {city} grundades! Kulturförvaltningen vill fira med fyrverkerier, utställningar och fest i flera dagar.',
      options: [
        { label: 'Stor jubileumsfest', fx: { cash: -2500, happy: [3, 3], move: [0.05, 6], trust: 2 }, news: 'Jubileumsfesten blev en succé' },
        { label: 'En mindre fest', fx: { cash: -700, happy: [1, 3] }, news: '{city} firade jubileum' },
        { label: 'Ingen fest', def: true, fx: { trust: -1 }, news: 'Jubileet passerade obemärkt' }
      ]
    },
    konst: {
      title: 'Ett omstritt konstverk',
      from: 'Kulturnämnden',
      icon: 'cat_deco',
      when: (q) => q.pop >= 1500,
      cooldown: 96,
      text: 'En känd konstnär erbjuder {city} en tre meter hög skulptur av en blå älg. Halva staden älskar den, andra halvan tycker att den är ful och dyr.',
      options: [
        { label: 'Köp skulpturen', fx: { cash: -2500, happy: [1, 24], trust: -2 }, news: 'Den blå älgen har landat – debatten rasar' },
        { label: 'Låt invånarna rösta', fx: { cash: -300, trust: 2 }, news: 'Invånarna får rösta om älgen' },
        { label: 'Tacka nej', def: true, fx: {}, news: 'Ingen blå älg i {city}' }
      ]
    },

    /* ======================= Bostäder och inflyttning ======================= */
    bostadsko: {
      title: 'Bostadskön växer',
      from: 'Bostadsförmedlingen',
      icon: 'people',
      when: (q) => q.pop >= 500,
      cooldown: 48,
      text: 'Fler vill flytta till {city} än det finns bostäder. Kön är nu flera år lång, och unga får inte tag på en egen lägenhet.',
      options: [
        { label: 'Bygg hyresrätter med statligt stöd', fx: { cash: -2000, res: [0.2, 12], move: [0.12, 12] }, news: 'Nya hyresrätter ska korta bostadskön' },
        { label: 'Förenkla bygglovsreglerna', fx: { res: [0.15, 12], happy: [-1, 12] }, news: 'Snabbare bygglov – men grannarna protesterar' },
        { label: 'Gör inget', def: true, fx: { trust: -1 }, news: 'Bostadskön fortsätter växa' }
      ]
    },
    hoghus: {
      title: 'Villaägarna protesterar mot höghus',
      from: 'Villaägarföreningen',
      icon: 'warn',
      when: (q) => q.kind('tall') > 0,
      cooldown: 72,
      text: 'Villaägarna {inArea} är arga över att höga hus växer upp i grannskapet. De vill att kommunen sätter stopp.',
      options: [
        { label: 'Lyssna och bromsa höghusen', fx: { res: [-0.1, 12], trust: 2 }, news: 'Borgmästaren bromsar höghusen' },
        { label: 'Staden behöver bostäder', def: true, fx: { trust: -1, move: [0.04, 12] }, news: 'Höghusen fortsätter växa {inArea}' }
      ]
    },
    student: {
      title: 'Studenterna saknar bostäder',
      from: 'Studentkåren',
      icon: 'school',
      when: (q) => q.has('university'),
      cooldown: 60,
      text: 'Terminen har börjat, och flera hundra studenter sover på soffor hos kompisar. Studentkåren vill att kommunen bygger studentbostäder.',
      options: [
        { label: 'Bygg studentbostäder', fx: { cash: -3000, move: [0.1, 24], edu: [0.01, 24], trust: 1 }, news: 'Studentbostäder byggs i {city}' },
        { label: 'Hyr ut tomma lokaler tillfälligt', fx: { cash: -600, move: [0.03, 6] }, news: 'Studenterna flyttar in i gamla kontor' },
        { label: 'Nej', def: true, fx: { trust: -1, edu: [-0.005, 12] }, news: 'Studenterna får klara sig själva' }
      ]
    },
    inflyttare: {
      title: 'Familjer vill flytta till {city}',
      from: 'Kommunens välkomstkontor',
      icon: 'people',
      when: (q) => q.pop >= 300,
      cooldown: 48,
      text: 'Allt fler familjer från storstäderna hör av sig och undrar om {city}. Välkomstkontoret vill ge dem ett välkomstpaket.',
      options: [
        { label: 'Välkomstpaket med guidad tur', fx: { cash: -900, move: [0.12, 6], happy: [1, 3] }, news: '{city} välkomnar nya familjer' },
        { label: 'Inget särskilt', def: true, fx: {}, news: 'Nya familjer hittar till {city}' }
      ]
    },
    bryggor: {
      title: 'Sommargästerna vill ha bryggor',
      from: 'Båtklubben',
      icon: 'drop',
      when: (q) => q.season === 'spring' && (q.mapType === 'coast' || q.mapType === 'archipelago' || q.mapType === 'river'),
      cooldown: 36,
      text: 'Båtklubben vill bygga bryggor och en liten gästhamn, så att båtturister kan lägga till i {city} i sommar.',
      options: [
        { label: 'Bygg gästhamn', fx: { cash: -1500, happy: [1, 12], com: [0.05, 6], move: [0.03, 12] }, news: 'Ny gästhamn lockar båtturister' },
        { label: 'Nej', def: true, fx: {}, news: 'Ingen gästhamn i år' }
      ]
    },

    /* ======================= Vägar, vatten och el ======================= */
    potthal: {
      title: 'Vägarna är fulla av hål',
      from: 'Tekniska förvaltningen',
      icon: 'warn',
      when: (q) => q.roads >= 50 && q.month >= 2 && q.month <= 4,
      cooldown: 11,
      text: 'Tjälen har gått ur marken, och vägarna {inArea} har fått stora gropar. Bilisterna klagar på punkteringar.',
      options: [
        { label: 'Laga alla vägar nu', fx: { cash: -2000, happy: [2, 6] }, news: 'Vägarna lagas – slut på groparna' },
        { label: 'Laga de värsta groparna', fx: { cash: -700, happy: [1, 3] }, news: 'De värsta groparna lagade' },
        { label: 'Vänta till sommaren', def: true, fx: { happy: [-1, 3] }, news: 'Groparna växer {inArea}' }
      ]
    },
    farthinder: {
      title: 'Farthinder vid skolan',
      from: 'Föräldrar {inArea}',
      icon: 'school',
      when: (q) => q.any(['primary', 'preschool']),
      cooldown: 96,
      text: 'Bilarna kör för fort förbi skolan {inArea}. Föräldrarna vill ha farthinder och ett övergångsställe.',
      options: [
        { label: 'Ja, bygg farthinder', fx: { cash: -500, happy: [1, 24], trust: 1 }, news: 'Farthinder vid skolan {inArea}' },
        { label: 'Nej', def: true, fx: { trust: -2 }, news: 'Inga farthinder – föräldrarna oroliga' }
      ]
    },
    vattensmak: {
      title: 'Konstig smak på kranvattnet',
      from: 'Boende {inArea}',
      icon: 'drop',
      when: (q) => q.any(['pump', 'pump_l', 'tower']) && q.pop >= 200,
      cooldown: 48,
      text: 'Flera hushåll {inArea} säger att kranvattnet smakar metall. De undrar om det är farligt att dricka.',
      options: [
        { label: 'Ta prover och spola ledningarna', fx: { cash: -1000, happy: [1, 3], trust: 1 }, news: 'Vattnet testat – det är ofarligt' },
        { label: 'Lugna invånarna', def: true, fx: { trust: -2 }, news: '”Vattnet är säkert”, säger kommunen' }
      ]
    },
    reservkraft: {
      title: 'Reservkraft till sjukhuset',
      from: 'Beredskapssamordnaren',
      icon: 'bolt',
      when: (q) => q.has('hospital'),
      cooldown: 999,
      text: 'Vid ett längre strömavbrott står sjukhuset utan el. Beredskapssamordnaren vill köpa reservaggregat.',
      options: [
        { label: 'Köp reservkraft', fx: { cash: -2500, happy: [1, 24], trust: 1 }, news: 'Sjukhuset rustat för strömavbrott' },
        { label: 'Nej', def: true, fx: {}, news: 'Ingen reservkraft till sjukhuset' }
      ]
    },
    snostorm: {
      title: 'Kraftigt snöfall väntas',
      from: 'SMHI',
      icon: 'snow',
      when: (q) => q.season === 'winter' && q.roads >= 40,
      cooldown: 11,
      text: 'Meteorologerna varnar för ett rejält snöoväder. Driftdepån undrar om kommunen vill hyra in extra plogbilar.',
      options: [
        { label: 'Hyr in extra plogbilar', fx: { cash: -1200, happy: [1, 2] }, news: 'Extra plogbilar höll vägarna öppna' },
        { label: 'Driftdepån får klara det', def: true, fx: { happy: [-1, 2] }, news: 'Snökaos på vägarna' }
      ]
    },
    elsparkcykel: {
      title: 'Elsparkcyklar till stan?',
      from: 'Ett uthyrningsföretag',
      icon: 'cat_transit',
      when: (q) => q.pop >= 1500,
      cooldown: 120,
      text: 'Ett företag vill ställa ut hundratals elsparkcyklar i {city}. Det blir lätt att ta sig runt, men cyklarna brukar hamna överallt.',
      options: [
        { label: 'Ja, i hela stan', fx: { monthly: [80, 24], happy: [0.5, 12], pollution: [-0.03, 24] }, news: 'Elsparkcyklarna har kommit – och står överallt' },
        { label: 'Bara i centrum', fx: { monthly: [40, 24] }, news: 'Elsparkcyklar i centrum' },
        { label: 'Nej', def: true, fx: {}, news: 'Inga elsparkcyklar i {city}' }
      ]
    },

    /* ======================= Politik och förvaltning ======================= */
    arvode: {
      title: 'Höjd lön för borgmästaren?',
      from: 'Arvodesnämnden',
      icon: 'money',
      when: (q) => q.pop >= 300,
      cooldown: 96,
      weight: 0.7,
      text: 'Arvodesnämnden föreslår att borgmästarens lön höjs, eftersom staden har vuxit och jobbet blivit större.',
      options: [
        { label: 'Tacka ja', fx: { monthly: [-60, 48], trust: -3 }, news: 'Borgmästaren höjde sin egen lön' },
        { label: 'Tacka nej', def: true, fx: { trust: 2 }, news: 'Borgmästaren tackade nej till löneförhöjning' }
      ]
    },
    resa: {
      title: '{paper} granskar en tjänsteresa',
      from: '{paper}',
      icon: 'paper',
      when: (q) => q.pop >= 400,
      cooldown: 120,
      weight: 0.6,
      text: '{paper} har avslöjat att kommunens tjänstemän bodde på lyxhotell under en studieresa. Tidningen vill ha en kommentar.',
      options: [
        { label: 'Be om ursäkt och skärp reglerna', fx: { trust: -1 }, news: 'Borgmästaren ber om ursäkt för lyxresan' },
        { label: 'Försvara resan', def: true, fx: { trust: -4 }, news: '”Resan var nödvändig”, säger borgmästaren' }
      ]
    },
    vanort: {
      title: 'En stad utomlands vill bli vänort',
      from: 'Kommunstyrelsen',
      icon: 'people',
      when: (q) => q.pop >= 500,
      cooldown: 999,
      text: 'En stad i Italien vill bli vänort med {city}, med utbyten för skolklasser, föreningar och företag.',
      options: [
        { label: 'Ja, gärna', fx: { cash: -500, happy: [1, 12], com: [0.03, 12] }, news: '{city} får en italiensk vänort' },
        { label: 'Nej tack', def: true, fx: {}, news: 'Ingen vänort för {city}' }
      ]
    },
    sopsamarbete: {
      title: 'Gemensam sophantering med grannkommunen',
      from: 'Grannkommunen',
      icon: 'trash',
      when: (q) => q.has('garbage'),
      cooldown: 999,
      text: 'Grannkommunen vill dela på sopbilar och återvinningscentral. Det blir billigare, men en del jobb flyttar dit.',
      options: [
        { label: 'Ja, samarbeta', fx: { upkeep: [0.03, 36], trust: -1 }, news: 'Sopsamarbete med grannkommunen' },
        { label: 'Nej', def: true, fx: {}, news: '{city} sköter sina egna sopor' }
      ]
    },
    itattack: {
      title: 'IT-angrepp mot kommunen',
      from: 'IT-avdelningen',
      icon: 'chip',
      when: (q) => q.pop >= 2500,
      cooldown: 120,
      weight: 0.6,
      text: 'Kommunens datorer har drabbats av ett IT-angrepp. E-tjänsterna ligger nere och ingen kommer åt sina filer.',
      options: [
        { label: 'Anlita experter direkt', fx: { cash: -3500, trust: 1 }, news: 'Experter stoppade IT-angreppet' },
        { label: 'Återställ från säkerhetskopior', fx: { cash: -800, happy: [-1, 2] }, news: 'Kommunens e-tjänster nere i flera dagar' },
        { label: 'Vänta och se', def: true, fx: { trust: -3, tax: [-0.03, 3] }, news: 'Kaos i kommunens datorer – ingen vet när det blir bra' }
      ]
    },
    donation: {
      title: 'En anonym donator skänker pengar',
      from: 'En anonym givare',
      icon: 'coin',
      when: (q) => q.pop >= 300,
      cooldown: 120,
      weight: 0.7,
      text: 'En person som vill vara anonym har skänkt en stor summa pengar till {city}. Du får bestämma vad de ska gå till.',
      options: [
        { label: 'Till parkerna och lekplatserna', fx: { happy: [2, 24] }, news: 'Anonym gåva förskönar parkerna' },
        { label: 'Till skolorna', fx: { edu: [0.02, 24] }, news: 'Anonym gåva till skolorna' },
        { label: 'Till kommunens kassa', def: true, fx: { cash: 3000 }, news: 'Anonym gåva till kommunkassan' }
      ]
    },
    kungabesok: {
      title: 'Kungen vill besöka {city}',
      from: 'Hovet',
      icon: 'star',
      when: (q) => q.pop >= 4000 || (q.pop >= 1000 && q.has('kungastaty')),
      cooldown: 120,
      text: 'Hovet meddelar att kungen vill besöka {city} under sin landskapsresa. Hur ska staden ta emot honom?',
      options: [
        { label: 'Ett stort välkomnande', fx: { cash: -2500, happy: [2, 3], move: [0.05, 12], trust: 3 }, news: 'Kungen hyllades av tusentals i {city}' },
        { label: 'Ett enkelt besök', fx: { cash: -600, happy: [1, 3] }, news: 'Kungen fikade på torget' },
        { label: 'Tacka nej', def: true, fx: { trust: -2 }, news: 'Borgmästaren tackade nej till kungen' }
      ]
    },
    budgetkris: {
      title: 'Kassan är tom – vad ska bort?',
      from: 'Ekonomichefen',
      icon: 'money',
      when: (q) => q.cash < 0 || (q.net < 0 && q.cash < 3000),
      cooldown: 24,
      weight: 3,
      text: 'Kommunen går med underskott, och kassan är nästan tom. Ekonomichefen vill att du väljer var det ska sparas.',
      options: [
        { label: 'Spara på driften av service och skolor', fx: { upkeep: [0.1, 12], happy: [-2, 12], edu: [-0.01, 12] }, news: 'Sparkniven går genom skolor och omsorg' },
        { label: 'Ta ett tillfälligt statligt lån', fx: { cash: 5000, monthly: [-250, 24] }, news: 'Staten räddar kommunkassan – för nu' },
        { label: 'Vänta och hoppas', def: true, fx: { trust: -3 }, news: 'Ekonomichefen varnar: kassan är tom' }
      ]
    },
    hundpark: {
      title: 'Hundägarna vill ha en hundrastgård',
      from: 'Hundägare {inArea}',
      icon: 'leaf',
      when: (q) => q.pop >= 300,
      cooldown: 96,
      text: 'Hundägarna {inArea} vill ha en inhägnad hundrastgård där hundarna kan springa lösa.',
      options: [
        { label: 'Ja, bygg en hundrastgård', fx: { cash: -700, happy: [1, 24] }, news: 'Ny hundrastgård {inArea} – svansarna viftar' },
        { label: 'Nej', def: true, fx: {}, news: 'Ingen hundrastgård i år' }
      ]
    },

    /* ======================= Vallöften ======================= */
    lofte_vard: {
      title: '{area} saknar vårdcentral',
      from: 'Boende {inArea}',
      icon: 'health',
      when: (q) => q.unlocked('clinic') && q.pop >= 300 && q.cov('health') < 0.6,
      cooldown: 48,
      text: 'Det är långt till närmaste vårdcentral för dem som bor {inArea}. Invånarna vill att du lovar att bygga en.',
      options: [
        { label: 'Lova en vårdcentral inom ett år', fx: { promise: { types: ['clinic', 'hospital'], months: 12, what: 'en ny vårdcentral eller ett sjukhus byggs', good: 4, bad: -6 }, trust: 1 }, news: 'Borgmästaren lovar ny vårdcentral' },
        { label: 'Säg att det inte finns pengar', def: true, fx: { trust: -2 }, news: 'Ingen ny vårdcentral – invånarna besvikna' }
      ]
    },
    lofte_park: {
      title: '{area} vill ha en park',
      from: 'Boende {inArea}',
      icon: 'leaf',
      when: (q) => q.pop >= 200 && q.cov('park') < 0.5,
      cooldown: 36,
      text: 'Barnfamiljerna {inArea} saknar en grön plats att leka och promenera på. De ber dig lova en park.',
      options: [
        { label: 'Lova en park inom åtta månader', fx: { promise: { types: ['park_s', 'park_l', 'lekplats'], months: 8, what: 'en ny park eller lekplats byggs', good: 3, bad: -5 }, trust: 1 }, news: 'Borgmästaren lovar en ny park' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Ingen ny park i sikte' }
      ]
    },
    lofte_skola: {
      title: 'Föräldrarna {inArea} vill ha en skola',
      from: 'Föräldraföreningen',
      icon: 'school',
      when: (q) => q.unlocked('primary') && q.pop >= 300 && q.cov('primary') < 0.6,
      cooldown: 48,
      text: 'Barnen {inArea} har lång väg till skolan, och klasserna är fulla. Föräldrarna vill att du lovar att bygga en ny skola.',
      options: [
        { label: 'Lova en ny skola inom ett år', fx: { promise: { types: ['primary', 'secondary', 'preschool'], months: 12, what: 'en ny skola eller förskola byggs', good: 4, bad: -6 }, trust: 1 }, news: 'Borgmästaren lovar ny skola' },
        { label: 'Nej', def: true, fx: { trust: -2 }, news: 'Ingen ny skola – föräldrarna rasar' }
      ]
    },
    lofte_buss: {
      title: 'Pendlarna vill ha fler bussar',
      from: 'Pendlarföreningen',
      icon: 'cat_transit',
      when: (q) => q.unlocked('busstop') && q.pop >= 700 && q.cov('transit') < 0.5,
      cooldown: 48,
      text: 'Många i {city} har inget annat val än bilen. Pendlarna vill att du lovar fler busshållplatser.',
      options: [
        { label: 'Lova nya busshållplatser inom tio månader', fx: { promise: { types: ['busstop'], months: 10, what: 'nya busshållplatser byggs', good: 3, bad: -5 }, trust: 1 }, news: 'Borgmästaren lovar mer buss' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Inga nya bussar i sikte' }
      ]
    },
    lofte_sport: {
      title: 'Ungdomarna vill ha en skatepark',
      from: 'Ungdomsrådet',
      icon: 'cat_leisure',
      when: (q) => q.unlocked('skatepark') && !q.has('skatepark') && q.pop >= 400,
      cooldown: 60,
      text: 'Skejtarna åker på torget och i parkeringshusen. De vill att du lovar att bygga en riktig skatepark.',
      options: [
        { label: 'Lova en skatepark inom åtta månader', fx: { promise: { types: ['skatepark'], months: 8, what: 'en skatepark byggs', good: 3, bad: -5 }, trust: 1 }, news: 'Skatepark utlovad till ungdomarna' },
        { label: 'Nej', def: true, fx: { trust: -1 }, news: 'Ingen skatepark – skejtarna stannar på torget' }
      ]
    }
  };

  BM.DECISIONS = LIST;
})();
