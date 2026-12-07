/* Borgmästaren – byggnadstyper, infrastruktur, avgifter och verktyg (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * kind: 'res' | 'com' | 'off' | 'ind' | 'tech' (växande tomter), 'power', 'water', 'treatment', 'service', 'civic', 'edu', 'transit', 'leisure',
   *       'tourism' (hotell, turistbyråer och sevärdheter utan service), 'research' (observatorium och forskningslabb)
   * unlock: index för milstolpen som låser upp byggnaden (0 = tillgänglig från start)
   * service: { key, radius, capacity (tal eller per nivå), unit, fee, vehicles }
   * eduReq: krav på utbildningsnivå (0–1) för full effektivitet (kunskapseffektivitet)
   * seasonal: 'summer' | 'winter' – årstiden då fritidsområdet är öppet för fullt
   * menu: namn med mjukt bindestreck för de smala knapparna i byggmenyn
   * noFire: byggnaden kan inte börja brinna. hidden: syns inte i byggmenyn
   * unique: får bara finnas en gång i staden. civic: effekter i hela staden (se BM.Civic)
   * merged (i levels): namn när två likadana hus har slagits samman till en byggnad på två rutor
   */
  BM.BUILDINGS = {
    /* ---------------- Växande tomter ---------------- */
    res: {
      id: 'res', name: 'Bostäder', cat: 'zones', kind: 'res', growable: true, w: 1, h: 1, cost: 30, upkeep: 0, variants: 4, unlock: 0,
      desc: 'Bostadstomt. Familjer flyttar in när tomten har väg, el och vatten.',
      levels: [
        { name: 'Obebyggd bostadstomt', cap: 0, power: 0, water: 0 },
        { name: 'Stuga', cap: 8, power: 0.3, water: 6 },
        { name: 'Villa', merged: 'Radhuslänga', cap: 18, power: 0.6, water: 13 },
        { name: 'Flerbostadshus', merged: 'Stort kvartershus', cap: 42, power: 1.4, water: 30 },
        { name: 'Höghus', merged: 'Dubbelhöghus', cap: 90, power: 3.0, water: 62 }
      ]
    },
    com: {
      id: 'com', name: 'Butiker', cat: 'zones', kind: 'com', growable: true, w: 1, h: 1, cost: 40, upkeep: 0, variants: 3, unlock: 0,
      desc: 'Handelstomt. Butiker växer fram när invånarna behöver handla – först när någon har flyttat in.',
      levels: [
        { name: 'Obebyggd handelstomt', cap: 0, power: 0, water: 0 },
        { name: 'Kiosk & butik', cap: 6, power: 0.4, water: 4 },
        { name: 'Butikslänga', merged: 'Handelshus', cap: 14, power: 0.8, water: 8 },
        { name: 'Varuhus', merged: 'Galleria', cap: 32, power: 1.8, water: 16 }
      ]
    },
    off: {
      id: 'off', name: 'Kontor', cat: 'zones', kind: 'off', growable: true, w: 1, h: 1, cost: 60, upkeep: 0, variants: 2, unlock: 2, eduReq: 0.4,
      desc: 'Kontorstomt. Ren näring utan utsläpp som gynnas av hög utbildningsnivå.',
      levels: [
        { name: 'Obebyggd kontorstomt', cap: 0, power: 0, water: 0 },
        { name: 'Kontorshus', cap: 12, power: 0.7, water: 5 },
        { name: 'Kontorsbyggnad', merged: 'Kontorskomplex', cap: 28, power: 1.5, water: 10 },
        { name: 'Kontorstorn', merged: 'Tvillingtorn', cap: 60, power: 3.2, water: 20 }
      ]
    },
    ind: {
      id: 'ind', name: 'Industri', cat: 'zones', kind: 'ind', growable: true, w: 1, h: 1, cost: 40, upkeep: 0, variants: 2, unlock: 0,
      desc: 'Industritomt. Ger många arbetstillfällen men förorenar omgivningen. Byggs först när någon har flyttat in.',
      levels: [
        { name: 'Obebyggd industritomt', cap: 0, power: 0, water: 0, pollution: 0 },
        { name: 'Verkstad', cap: 10, power: 0.8, water: 5, pollution: 0.35 },
        { name: 'Fabrik', merged: 'Fabrikskomplex', cap: 22, power: 1.8, water: 11, pollution: 0.6 },
        { name: 'Storindustri', merged: 'Industrianläggning', cap: 40, power: 3.0, water: 20, pollution: 0.9 }
      ]
    },
    tech: {
      id: 'tech', name: 'Hi-tech-industri', cat: 'zones', kind: 'tech', growable: true, w: 1, h: 1, cost: 150, upkeep: 0, unlock: 4, eduReq: 0.75,
      desc: 'Tomt för ren teknik- och forskningsindustri. Ger höga skatteintäkter utan utsläpp, men kräver gymnasium, universitet och hög utbildningsnivå.',
      levels: [
        { name: 'Obebyggd hi-tech-tomt', cap: 0, power: 0, water: 0 },
        { name: 'Utvecklingslabb', cap: 12, power: 1.2, water: 5 },
        { name: 'Teknikcenter', merged: 'Teknikpark', cap: 26, power: 2.4, water: 9 },
        { name: 'Forskningscampus', merged: 'Innovationscentrum', cap: 54, power: 4.4, water: 18 }
      ]
    },

    /* ---------------- El ---------------- */
    wind: { id: 'wind', name: 'Vindkraftverk', cat: 'power', kind: 'power', w: 1, h: 1, cost: 2000, upkeep: 75, produce: 6, unlock: 0, noRoad: true, noFlip: true, desc: 'Ren el. Producerar mer på blåsiga kustkartor. Kräver ingen väg intill.' },
    solar: { id: 'solar', name: 'Solcellspark', cat: 'power', kind: 'power', w: 2, h: 2, cost: 4500, upkeep: 130, produce: 14, unlock: 0, cluster: true, noFlip: true, desc: 'Ren och tyst el från solpaneler. Placera flera intill varandra så växer de ihop till en stor park – det räcker att en av dem ligger vid en väg.' },
    coal: { id: 'coal', name: 'Kolkraftverk', cat: 'power', kind: 'power', w: 3, h: 3, cost: 9000, upkeep: 400, produce: 60, pollution: 2.2, pollutionRadius: 9, unlock: 0, desc: 'Mycket el till lågt pris – men förorenar luften kraftigt.' },
    hydro: { id: 'hydro', name: 'Vattenkraftverk', cat: 'power', kind: 'power', w: 2, h: 2, cost: 11000, upkeep: 320, produce: 32, needsShore: true, unlock: 2, desc: 'Ren el från strömmande vatten. Måste byggas intill vatten.' },
    nuclear: { id: 'nuclear', name: 'Kärnkraftverk', cat: 'power', kind: 'power', w: 3, h: 3, cost: 80000, upkeep: 1800, produce: 170, eduReq: 0.6, unlock: 4, desc: 'Enorm elproduktion. Kräver hög utbildningsnivå för full effekt.' },

    /* ---------------- Vatten ---------------- */
    pump: { id: 'pump', name: 'Vattenpump', cat: 'water', kind: 'water', w: 1, h: 1, cost: 1200, upkeep: 70, waterOut: 240, needsShore: true, unlock: 0, desc: 'Pumpar vatten ur sjö eller flod. Måste placeras intill vatten och anslutas till vattenrör.' },
    tower: { id: 'tower', name: 'Vattentorn', cat: 'water', kind: 'water', w: 1, h: 1, cost: 2500, upkeep: 130, waterOut: 420, needsPower: true, powerUse: 1.5, unlock: 0, noRoad: true, desc: 'Höjer vattentrycket i rörnätet. Kräver el men ingen väg intill.' },
    pump_l: { id: 'pump_l', name: 'Stor vattenpump', menu: 'Stor vatten\u00ADpump', cat: 'water', kind: 'water', w: 2, h: 2, cost: 6500, upkeep: 260, waterOut: 1400, needsShore: true, needsPower: true, powerUse: 2, unlock: 1, noRoad: true, desc: 'Pumpstation som tar vatten ur sjö eller flod. Ger lika mycket vatten som sex vanliga pumpar. Måste placeras intill vatten, kräver el och ansluts till vattenrör.' },
    sewage: {
      id: 'sewage', name: 'Reningsverk', cat: 'water', kind: 'treatment', w: 2, h: 2, cost: 8000, upkeep: 420, needsPower: true, powerUse: 3, unlock: 2, eduReq: 0.3,
      treat: 900, cleanRadius: 10,
      desc: 'Ansluts till rörnätet. Renar avloppsvatten och minskar mark- och vattenföroreningar i omgivningen.'
    },

    /* ---------------- Service ---------------- */
    fire_s: { id: 'fire_s', name: 'Liten brandstation', cat: 'rescue', kind: 'service', w: 1, h: 1, cost: 2500, upkeep: 200, powerUse: 0.5, water: 6, unlock: 1, service: { key: 'fire', radius: 14, capacity: 1500, unit: 'invånare', fee: 'rescue', vehicles: [{ label: 'Brandbilar', count: 1 }] }, desc: 'Skyddar mot bränder i närområdet.' },
    fire_l: { id: 'fire_l', name: 'Stor brandstation', cat: 'rescue', kind: 'service', w: 2, h: 2, cost: 14000, upkeep: 750, powerUse: 1.2, water: 15, unlock: 3, service: { key: 'fire', radius: 24, capacity: 5000, unit: 'invånare', fee: 'rescue', vehicles: [{ label: 'Brandbilar', count: 3 }] }, desc: 'Större räckvidd och fler brandbilar.' },
    police_s: { id: 'police_s', name: 'Liten polisstation', cat: 'rescue', kind: 'service', w: 1, h: 1, cost: 2500, upkeep: 200, powerUse: 0.5, water: 3, unlock: 1, service: { key: 'police', radius: 14, capacity: 1500, unit: 'invånare', fee: 'rescue', vehicles: [{ label: 'Polisbilar', count: 1 }] }, desc: 'Minskar brottsligheten i närområdet.' },
    police_l: { id: 'police_l', name: 'Stor polisstation', cat: 'rescue', kind: 'service', w: 2, h: 2, cost: 14000, upkeep: 750, powerUse: 1.2, water: 8, unlock: 3, service: { key: 'police', radius: 24, capacity: 5000, unit: 'invånare', fee: 'rescue', vehicles: [{ label: 'Polisbilar', count: 3 }] }, desc: 'Större räckvidd och fler polisbilar.' },
    clinic: { id: 'clinic', name: 'Vårdcentral', cat: 'rescue', kind: 'service', w: 1, h: 1, cost: 3000, upkeep: 300, powerUse: 0.6, water: 8, unlock: 1, service: { key: 'health', radius: 14, capacity: 1500, unit: 'patienter', fee: 'health', vehicles: [{ label: 'Ambulanser', count: 1 }] }, desc: 'Grundläggande sjukvård för närområdet.' },
    hospital: { id: 'hospital', name: 'Sjukhus', cat: 'rescue', kind: 'service', w: 3, h: 3, cost: 24000, upkeep: 1250, powerUse: 3, water: 40, eduReq: 0.35, unlock: 3, service: { key: 'health', radius: 30, capacity: 6000, unit: 'patienter', fee: 'health', vehicles: [{ label: 'Ambulanser', count: 4 }] }, desc: 'Stor sjukvårdskapacitet. Kräver utbildad personal för full effekt.' },
    elderly: { id: 'elderly', name: 'Äldreboende', cat: 'service', kind: 'service', w: 1, h: 1, cost: 4000, upkeep: 420, powerUse: 0.8, water: 10, unlock: 2, service: { key: 'elderly', radius: 14, capacity: 140, unit: 'äldre', fee: 'health', vehicles: [] }, desc: 'Avlastar sjukvården och höjer tryggheten för äldre invånare.' },
    depot: { id: 'depot', name: 'Kommunal driftdepå', cat: 'service', kind: 'service', w: 2, h: 2, cost: 5000, upkeep: 320, powerUse: 1, water: 6, unlock: 0, service: { key: 'depot', radius: 22, capacity: 600, unit: 'vägrutor', fee: 'depot', vehicles: [{ label: 'Servicebilar', count: 2 }, { label: 'Plogbilar', count: 2 }] }, desc: 'Underhåller vägar, plogar snö och lagar vattenläckor och el-fel. Underhållna vägar ger snabbare trafik.' },
    garbage: { id: 'garbage', name: 'Sopstation & återvinning', cat: 'service', kind: 'service', w: 2, h: 2, cost: 4000, upkeep: 320, powerUse: 1, water: 4, unlock: 1, service: { key: 'garbage', radius: 30, capacity: 2500, unit: 'invånare', fee: null, vehicles: [{ label: 'Sopbilar', count: 2 }] }, desc: 'Hämtar sopor. Utebliven sophämtning sänker trivseln och ökar föroreningarna.' },
    church: { id: 'church', name: 'Kyrka', cat: 'service', kind: 'service', w: 1, h: 1, cost: 3000, upkeep: 120, powerUse: 0.3, water: 2, unlock: 1, service: { key: 'culture', radius: 12, capacity: 2000, unit: 'besökare', fee: 'culture', vehicles: [] }, tour: { attract: 2 }, desc: 'Kulturell samlingsplats som höjer trivseln.' },
    cemetery: { id: 'cemetery', name: 'Kyrkogård', cat: 'service', kind: 'service', w: 2, h: 2, cost: 2500, upkeep: 100, unlock: 2, noFire: true, service: { key: 'cemetery', radius: 22, capacity: 3000, unit: 'invånare', fee: 'culture', vehicles: [] }, desc: 'Stillhet och plats för stadens livscykel. Behövs när staden växer.' },

    /* ---------------- Stadsbyggnader (en av varje, låses upp av milstolparna) ---------------- */
    mayor: { id: 'mayor', name: 'Borgmästarens hus', menu: 'Borg\u00ADmästarens hus', cat: 'civic', kind: 'service', w: 2, h: 2, cost: 0, upkeep: 0, unique: true, unlock: 1, service: { key: 'mayor', radius: 11, capacity: 0, unit: 'hushåll', fee: null, vehicles: [] }, desc: 'Unik belöning. Ger en tydlig trivselbonus till bostäderna runt omkring. Max ett per stad.' },
    stadshus: { id: 'stadshus', name: 'Stadshus', cat: 'civic', kind: 'civic', w: 2, h: 2, cost: 12000, upkeep: 120, powerUse: 0.8, water: 6, unique: true, noFire: true, unlock: 2, civic: { upkeep: 0.1 }, tour: { attract: 2 }, desc: 'Stadens förvaltning samlas under ett tak, så att service och skolor blir billigare att driva.' },
    skattekontor: { id: 'skattekontor', name: 'Skattekontor', cat: 'civic', kind: 'civic', w: 2, h: 2, cost: 22000, upkeep: 250, powerUse: 0.8, water: 5, unique: true, noFire: true, unlock: 3, civic: { tax: 0.08, calm: 0.4 }, desc: 'Skatterna ger mer, och invånarna har lättare att godta en högre skatt.' },
    tingsratt: { id: 'tingsratt', name: 'Tingsrätt', cat: 'civic', kind: 'civic', w: 2, h: 2, cost: 40000, upkeep: 500, powerUse: 1, water: 6, unique: true, noFire: true, unlock: 4, civic: { crime: 0.4, happy: 2 }, desc: 'Domstolen minskar brottsligheten och gör hela staden tryggare.' },
    museum: { id: 'museum', name: 'Stadsmuseum', cat: 'civic', kind: 'civic', w: 3, h: 3, cost: 75000, upkeep: 900, powerUse: 2, water: 15, unique: true, noFire: true, unlock: 5, civic: { edu: 0.05, move: 0.1, happy: 2 }, service: { key: 'culture', radius: 32, capacity: 9000, unit: 'besökare', fee: 'culture', vehicles: [] }, tour: { attract: 20 }, desc: 'Konst, historia och teknik under glaskupolen. Ger kultur åt en stor del av staden, höjer utbildningsnivån och lockar nya invånare.' },
    palats: { id: 'palats', name: 'Regeringspalats', menu: 'Regerings\u00ADpalats', cat: 'civic', kind: 'civic', w: 3, h: 3, cost: 140000, upkeep: 1600, powerUse: 2.5, water: 20, unique: true, noFire: true, unlock: 6, civic: { happy: 6, move: 0.25 }, tour: { attract: 25 }, desc: 'Stadens pampigaste byggnad. Invånarna blir stolta, och fler vill flytta hit.' },

    /* ---------------- Utbildning (byggs ut på höjden av spelaren) ---------------- */
    preschool: { id: 'preschool', name: 'Förskola', cat: 'edu', kind: 'edu', w: 1, h: 1, cost: 2000, upkeep: 150, powerUse: 0.3, water: 4, maxLevel: 3, unlock: 1, service: { key: 'preschool', radius: 10, capacity: [40, 80, 120], unit: 'barn', fee: 'school', share: 0.06, vehicles: [] }, desc: 'Barnomsorg för de yngsta.' },
    primary: { id: 'primary', name: 'Låg- & mellanstadium', cat: 'edu', kind: 'edu', w: 2, h: 2, cost: 5000, upkeep: 360, powerUse: 1, water: 10, maxLevel: 3, unlock: 1, service: { key: 'primary', radius: 14, capacity: [150, 300, 450], unit: 'elever', fee: 'school', share: 0.1, vehicles: [] }, desc: 'Grundskolans första år i en gemensam byggnad.' },
    secondary: { id: 'secondary', name: 'Högstadium', cat: 'edu', kind: 'edu', w: 2, h: 2, cost: 8000, upkeep: 560, powerUse: 1, water: 10, maxLevel: 3, unlock: 2, service: { key: 'secondary', radius: 16, capacity: [120, 240, 360], unit: 'elever', fee: 'school', share: 0.05, vehicles: [] }, desc: 'Grundskolans sista år.' },
    upper: { id: 'upper', name: 'Gymnasium', cat: 'edu', kind: 'edu', w: 2, h: 2, cost: 12000, upkeep: 750, powerUse: 1.4, water: 12, maxLevel: 3, unlock: 3, service: { key: 'upper', radius: 20, capacity: [150, 300, 450], unit: 'elever', fee: 'school', share: 0.05, vehicles: [] }, desc: 'Gymnasieutbildning som höjer stadens kunskapsnivå.' },
    university: { id: 'university', name: 'Universitet', cat: 'edu', kind: 'edu', w: 3, h: 3, cost: 40000, upkeep: 1700, powerUse: 3, water: 25, maxLevel: 3, unlock: 4, service: { key: 'university', radius: 34, capacity: [400, 800, 1200], unit: 'studenter', fee: 'school', share: 0.06, vehicles: [] }, tour: { attract: 3 }, desc: 'Högre utbildning för hela regionen.' },
    library: { id: 'library', name: 'Bibliotek', cat: 'edu', kind: 'edu', w: 1, h: 1, cost: 3000, upkeep: 220, powerUse: 0.5, water: 3, maxLevel: 2, unlock: 2, service: { key: 'library', radius: 14, capacity: [500, 1000], unit: 'besökare', fee: 'culture', share: 0.25, vehicles: [] }, desc: 'Höjer utbildningsnivån och den kulturella trivseln.' },

    /* ---------------- Kollektivtrafik ---------------- */
    busdepot: {
      id: 'busdepot', name: 'Bussdepå', cat: 'transit', kind: 'transit', w: 2, h: 2, cost: 6000, upkeep: 440, powerUse: 1, water: 4, unlock: 1, buses: 4, lineRadius: 40,
      desc: 'Utgångspunkt för stadens bussar. Bussarna trafikerar busshållplatser som nås via vägnätet (minst två hållplatser per linje).'
    },
    busstop: {
      id: 'busstop', name: 'Busshållplats', cat: 'transit', kind: 'transit', w: 1, h: 1, cost: 300, upkeep: 20, unlock: 1, noFire: true,
      service: { key: 'transit', radius: 6, capacity: 450, unit: 'resenärer', fee: 'transit', vehicles: [] },
      desc: 'Placeras längs vägnätet. Minskar biltrafik och utsläpp, ger biljettintäkter och längre räckvidd till jobb och skolor.'
    },

    /* ---------------- Parker & sportarenor ---------------- */
    park_s: { id: 'park_s', name: 'Liten stadspark', cat: 'leisure', kind: 'leisure', w: 1, h: 1, cost: 600, upkeep: 40, unlock: 0, green: true, noFire: true, service: { key: 'park', radius: 6, capacity: 600, unit: 'besökare', fee: null, vehicles: [] }, desc: 'Gräsmatta, gångar och bänkar. Höjer trivseln och räknas som grönska i gröna zoner.' },
    park_l: { id: 'park_l', name: 'Stor fontänpark', cat: 'leisure', kind: 'leisure', w: 2, h: 2, cost: 3000, upkeep: 140, powerUse: 0.2, water: 6, unlock: 1, green: true, noFire: true, service: { key: 'park', radius: 10, capacity: 2000, unit: 'besökare', fee: null, vehicles: [] }, tour: { attract: 1 }, desc: 'Stor park med fontän, planteringar och lekplats. Fontänen stängs av under vintern.' },
    football: { id: 'football', name: 'Fotbollsarena', cat: 'leisure', kind: 'leisure', w: 3, h: 3, cost: 30000, upkeep: 1000, powerUse: 1.5, water: 10, unlock: 2, service: { key: 'sport', radius: 22, capacity: 4000, unit: 'åskådare', fee: 'sport', vehicles: [] }, tour: { attract: 5 }, venue: { seats: 4000, outdoor: true, events: ['match'] }, desc: 'Gräsplan med läktare och strålkastare – med matchspel på planen.' },
    hockey: { id: 'hockey', name: 'Ishockeyarena', cat: 'leisure', kind: 'leisure', w: 3, h: 3, cost: 36000, upkeep: 1300, powerUse: 3, water: 12, unlock: 3, service: { key: 'sport', radius: 22, capacity: 3500, unit: 'åskådare', fee: 'sport', vehicles: [] }, tour: { attract: 5 }, venue: { seats: 3500, events: ['match', 'isshow', 'konsert'] }, desc: 'Inomhushall med konstfrusen is – matcher året runt.' },
    lekplats: { id: 'lekplats', name: 'Lekplats', cat: 'leisure', kind: 'leisure', w: 1, h: 1, cost: 400, upkeep: 30, unlock: 0, noFire: true, service: { key: 'park', radius: 5, capacity: 300, unit: 'barn', fee: null, vehicles: [] }, desc: 'Gungor, rutschkana och sandlåda. Barnfamiljerna i kvarteret blir gladare.' },
    koloni: { id: 'koloni', name: 'Koloniområde', cat: 'leisure', kind: 'leisure', w: 2, h: 2, cost: 1800, upkeep: 60, water: 4, unlock: 1, green: true, service: { key: 'park', radius: 8, capacity: 800, unit: 'odlare', fee: null, vehicles: [] }, desc: 'Kolonistugor med odlingslotter som följer årstiderna – skörd på hösten. Räknas som grönska.' },
    skatepark: { id: 'skatepark', name: 'Skatepark', cat: 'leisure', kind: 'leisure', w: 2, h: 2, cost: 2500, upkeep: 120, powerUse: 0.2, unlock: 1, noFire: true, service: { key: 'sport', radius: 12, capacity: 900, unit: 'besökare', fee: 'sport', vehicles: [] }, desc: 'Betongskål, ramper och rails för stadens skejtare.' },
    strandbad: { id: 'strandbad', name: 'Strandbad', cat: 'leisure', kind: 'leisure', w: 2, h: 2, cost: 3500, upkeep: 160, water: 4, needsShore: true, seasonal: 'summer', noFire: true, unlock: 1, service: { key: 'park', radius: 16, capacity: 2500, unit: 'badgäster', fee: null, vehicles: [] }, tour: { attract: 4 }, desc: 'Sandstrand med brygga, kiosk och livräddartorn. Måste ligga vid vatten. Fullt av badgäster på sommaren, nästan tomt på vintern.' },
    simhall: { id: 'simhall', name: 'Simhall', cat: 'leisure', kind: 'leisure', w: 2, h: 2, cost: 16000, upkeep: 650, powerUse: 1.5, water: 30, unlock: 2, service: { key: 'sport', radius: 20, capacity: 3000, unit: 'besökare', fee: 'sport', vehicles: [] }, tour: { attract: 3 }, venue: { seats: 1200, events: ['simtavling'] }, desc: 'Inomhusbad med 25-metersbassäng och vattenrutschbana – öppet året runt.' },
    scen: { id: 'scen', name: 'Friluftsscen', cat: 'leisure', kind: 'leisure', w: 2, h: 2, cost: 12000, upkeep: 450, powerUse: 1, water: 4, unlock: 3, service: { key: 'culture', radius: 20, capacity: 4000, unit: 'besökare', fee: 'culture', vehicles: [] }, tour: { attract: 7 }, venue: { seats: 3000, outdoor: true, closedWinter: true, events: ['konsert', 'teater', 'festival'] }, desc: 'Konserter och teater under bar himmel från vår till höst. Höjer stadens kulturliv.' },
    isbana: { id: 'isbana', name: 'Skridskobana', cat: 'leisure', kind: 'leisure', w: 2, h: 2, cost: 3000, upkeep: 140, powerUse: 0.3, seasonal: 'winter', noFire: true, unlock: 1, service: { key: 'park', radius: 16, capacity: 2500, unit: 'skridskoåkare', fee: null, vehicles: [] }, tour: { attract: 3 }, desc: 'Spolad isbana med sarg och belysning. Öppen december–februari, stängd och tömd resten av året – vinterns motsvarighet till strandbadet.' },

    /* ---------------- Dekorationer & statyer ---------------- */
    blomster: { id: 'blomster', name: 'Blomsterplantering', menu: 'Blomster\u00ADplantering', cat: 'deco', kind: 'leisure', w: 1, h: 1, cost: 250, upkeep: 16, unlock: 0, green: true, noFire: true, service: { key: 'deco', radius: 4, capacity: 250, unit: 'invånare', fee: null, vehicles: [] }, desc: 'Prunkande rabatter som följer årstiderna. Räknas som grönska.' },
    bankhorna: { id: 'bankhorna', name: 'Allé- & bänkhörna', cat: 'deco', kind: 'leisure', w: 1, h: 1, cost: 450, upkeep: 24, unlock: 0, green: true, noFire: true, service: { key: 'deco', radius: 5, capacity: 400, unit: 'invånare', fee: null, vehicles: [] }, desc: 'Några träd, bänkar och en lykta att vila vid. Räknas som grönska.' },
    kungastaty: { id: 'kungastaty', name: 'Kungastaty', cat: 'deco', kind: 'leisure', w: 1, h: 1, cost: 1800, upkeep: 30, unlock: 1, noFire: true, service: { key: 'deco', radius: 8, capacity: 900, unit: 'invånare', fee: null, vehicles: [] }, tour: { attract: 1 }, desc: 'En kung i patinerad brons på sockel. Ger kvarteret värdighet.' },
    borgstaty: { id: 'borgstaty', name: 'Borgmästarstaty', menu: 'Borgmästar\u00ADstaty', cat: 'deco', kind: 'leisure', w: 1, h: 1, cost: 2500, upkeep: 30, unlock: 1, noFire: true, service: { key: 'deco', radius: 9, capacity: 1100, unit: 'invånare', fee: null, vehicles: [] }, tour: { attract: 1 }, desc: 'Stadens borgmästare, förgylld och i full ämbetskedja. Blygsamt är det inte.' },
    stadstorg: { id: 'stadstorg', name: 'Stadstorg med staty', cat: 'deco', kind: 'leisure', w: 2, h: 2, cost: 8000, upkeep: 150, powerUse: 0.2, unlock: 2, noFire: true, service: { key: 'deco', radius: 12, capacity: 2600, unit: 'invånare', fee: null, vehicles: [] }, tour: { attract: 3 }, desc: 'Stenlagt torg med staty, bänkar, lyktor och planteringar. Stadens nya mötesplats.' },

    /* ---------------- Jordbruk (byggs automatiskt på utmålad åkermark) ---------------- */
    gard: { id: 'gard', name: 'Bondgård', cat: 'none', kind: 'farm', w: 2, h: 2, cost: 0, upkeep: 0, unlock: 0, hidden: true, noFire: true, desc: 'Gården brukar åkrarna runt omkring. Byggs automatiskt på jordbruksmark som når en väg.' },

    /* ---------------- Ruin efter en brand ---------------- */
    ruin: { id: 'ruin', name: 'Förkolnad ruin', cat: 'none', kind: 'ruin', w: 1, h: 1, cost: 0, upkeep: 0, unlock: 0, hidden: true, noFire: true, noFlip: true, variants: 2, radius: 5, desc: 'Resterna av en nedbrunnen byggnad. Sänker trivseln i närheten tills den röjs med bulldozern.' },

    tennis: { id: 'tennis', name: 'Tennis- & friidrottsarena', cat: 'leisure', kind: 'leisure', w: 3, h: 3, cost: 24000, upkeep: 800, powerUse: 1, water: 6, unlock: 2, service: { key: 'sport', radius: 18, capacity: 2500, unit: 'besökare', fee: 'sport', vehicles: [] }, tour: { attract: 3 }, venue: { seats: 2500, outdoor: true, events: ['gala'] }, desc: 'Löparbanor, hopp- och kastgrenar samt tennisbanor.' },

    /* ---------------- Turism & evenemang ---------------- */
    // tour: attract = hur mycket byggnaden lockar turister, beds = hotellbäddar, market = marknadsföring (andel fler besökare)
    // mountain/shore/coast = extra lockelse nära berg, vid vatten eller på kustkartor
    // venue: arena eller scen där spelaren kan boka evenemang (se BM.Venues). seats = platser per dag
    turistbyra: { id: 'turistbyra', name: 'Turistbyrå', cat: 'tourism', kind: 'tourism', w: 1, h: 1, cost: 2500, upkeep: 120, powerUse: 0.3, water: 2, unlock: 2, tour: { market: 0.15 }, desc: 'Marknadsför staden och tipsar besökarna om sevärdheterna. Varje turistbyrå ger fler turister (högst två räknas).' },
    camping: { id: 'camping', name: 'Camping & stugby', menu: 'Camping & stugby', cat: 'tourism', kind: 'tourism', w: 2, h: 2, cost: 4000, upkeep: 150, water: 6, unlock: 2, noFire: true, tour: { beds: 30, seasonal: true, shore: 2 }, desc: 'Tält, husvagnar och små stugor. Billiga bäddar för turister, mest på sommaren. Lockar lite extra vid vatten.' },
    hotell: { id: 'hotell', name: 'Hotell', cat: 'tourism', kind: 'tourism', w: 2, h: 2, cost: 9000, upkeep: 300, powerUse: 1, water: 10, unlock: 2, tour: { beds: 50 }, desc: 'Bäddar året runt. Turister som får sova över stannar längre, handlar mer och betalar turistskatt.' },
    lyxhotell: { id: 'lyxhotell', name: 'Lyxhotell & spa', menu: 'Lyx­hotell & spa', cat: 'tourism', kind: 'tourism', w: 3, h: 3, cost: 32000, upkeep: 850, powerUse: 2.5, water: 25, unlock: 4, tour: { beds: 120, attract: 6 }, desc: 'Höghus med takterrass, pool och spa. Många bäddar, och spat lockar egna besökare.' },
    konsthall: { id: 'konsthall', name: 'Konsthall', cat: 'tourism', kind: 'leisure', w: 2, h: 2, cost: 8000, upkeep: 260, powerUse: 0.6, water: 2, unlock: 2, noFire: true, tour: { attract: 7 }, service: { key: 'culture', radius: 14, capacity: 1500, unit: 'besökare', fee: 'culture', vehicles: [] }, desc: 'Ett litet museum för samtidskonst med skulpturer i trädgården. Ger kultur åt kvarteren runt omkring.' },
    utsiktstorn: { id: 'utsiktstorn', name: 'Utsiktstorn', cat: 'tourism', kind: 'tourism', w: 1, h: 1, cost: 3500, upkeep: 60, unlock: 2, noFire: true, tour: { attract: 4, mountain: 4, shore: 2 }, desc: 'Högt trätorn med utsikt över staden. Lockar dubbelt så många nära berg och fler vid vatten.' },
    sjofart: { id: 'sjofart', name: 'Sjöfartsmuseum', menu: 'Sjöfarts­museum', cat: 'tourism', kind: 'leisure', w: 2, h: 2, cost: 14000, upkeep: 380, powerUse: 0.8, water: 4, unlock: 3, needsShore: true, noFire: true, tour: { attract: 10 }, service: { key: 'culture', radius: 16, capacity: 2000, unit: 'besökare', fee: 'culture', vehicles: [] }, desc: 'Gamla segelfartyg och fyrskepp vid kajen. Måste byggas intill vatten.' },
    fyr: { id: 'fyr', name: 'Fyr', cat: 'tourism', kind: 'tourism', w: 1, h: 1, cost: 5000, upkeep: 80, powerUse: 0.2, unlock: 3, needsShore: true, noFire: true, noFlip: true, tour: { attract: 5, coast: 3 }, desc: 'Röd och vit fyr som blinkar på natten. Måste stå vid vatten och lockar extra på kust- och skärgårdskartor.' },
    nojesfalt: { id: 'nojesfalt', name: 'Nöjesfält', cat: 'tourism', kind: 'leisure', w: 3, h: 3, cost: 26000, upkeep: 800, powerUse: 2.5, water: 6, unlock: 3, seasonal: 'summer', tour: { attract: 16 }, service: { key: 'park', radius: 18, capacity: 3000, unit: 'besökare', fee: null, vehicles: [] }, desc: 'Pariserhjul, berg- och dalbana och karuseller. Fullt av besökare på sommaren, stängt det mesta av vintern.' },
    konserthus: { id: 'konserthus', name: 'Konserthus', cat: 'tourism', kind: 'leisure', w: 3, h: 3, cost: 28000, upkeep: 800, powerUse: 2, water: 8, unlock: 3, noFire: true, tour: { attract: 8 }, venue: { seats: 1800, events: ['konsert', 'teater'] }, service: { key: 'culture', radius: 22, capacity: 3000, unit: 'besökare', fee: 'culture', vehicles: [] }, desc: 'Stor konsertsal för orkestrar, opera och teater. Klicka på huset för att boka konserter och föreställningar.' },
    eventhall: { id: 'eventhall', name: 'Evenemangshall', menu: 'Evene­mangshall', cat: 'tourism', kind: 'tourism', w: 3, h: 3, cost: 24000, upkeep: 650, powerUse: 2.5, water: 8, unlock: 3, tour: { attract: 4 }, venue: { seats: 5000, events: ['massa', 'konsert'] }, desc: 'Mässhall för mässor, utställningar och konserter. Mässor ger affärer åt stadens butiker. Klicka på hallen för att boka.' },
    djurpark: { id: 'djurpark', name: 'Djurpark', cat: 'tourism', kind: 'leisure', w: 3, h: 3, cost: 22000, upkeep: 700, powerUse: 1, water: 15, unlock: 4, noFire: true, tour: { attract: 13 }, service: { key: 'park', radius: 18, capacity: 3000, unit: 'besökare', fee: null, vehicles: [] }, desc: 'Älgar, björnar, sälar och en stor fågelvoljär. Lockar barnfamiljer från hela regionen året runt.' },
    teknikmuseum: { id: 'teknikmuseum', name: 'Teknikmuseum', menu: 'Teknik­museum', cat: 'tourism', kind: 'leisure', w: 3, h: 3, cost: 30000, upkeep: 750, powerUse: 2, water: 6, unlock: 4, noFire: true, tour: { attract: 15 }, service: { key: 'culture', radius: 22, capacity: 4000, unit: 'besökare', fee: 'culture', vehicles: [] }, desc: 'Ånglok, flygplan och en raket på gården. Ett av regionens största besöksmål.' },
    storarena: { id: 'storarena', name: 'Storarena', cat: 'tourism', kind: 'leisure', w: 4, h: 4, cost: 90000, upkeep: 2200, powerUse: 4, water: 20, unlock: 4, tour: { attract: 12 }, venue: { seats: 15000, outdoor: true, events: ['match', 'final', 'konsert', 'festival', 'gala'] }, service: { key: 'sport', radius: 30, capacity: 9000, unit: 'åskådare', fee: 'sport', vehicles: [] }, desc: 'Fotbollsarena med 15 000 platser under tak. Klicka på arenan för att boka matcher, finaler, galor och stora konserter.' },
    ishall: { id: 'ishall', name: 'Hockeyarena', cat: 'tourism', kind: 'leisure', w: 4, h: 4, cost: 80000, upkeep: 2000, powerUse: 6, water: 20, unlock: 4, tour: { attract: 10 }, venue: { seats: 9000, events: ['match', 'final', 'isshow', 'konsert'] }, service: { key: 'sport', radius: 30, capacity: 7000, unit: 'åskådare', fee: 'sport', vehicles: [] }, desc: 'Stor inomhusarena för ishockey med 9 000 platser. Matcher, slutspel, isshower och konserter året runt.' },

    /* ---------------- Forskning ---------------- */
    // research: lab = forskningslabb, obs = observatorium (se BM.Research)
    observatorium: { id: 'observatorium', name: 'Observatorium', menu: 'Observa­torium', cat: 'edu', kind: 'research', w: 2, h: 2, cost: 18000, upkeep: 400, powerUse: 1, water: 4, unlock: 3, eduReq: 0.3, noFire: true, research: 'obs', tour: { attract: 5, mountain: 3 }, service: { key: 'library', radius: 20, capacity: 800, unit: 'besökare', fee: 'culture', vehicles: [] }, desc: 'Teleskop under en vit kupol. Ser bäst långt från stadens ljus och nära berg. Starta projekt som stjärnkvällar och kometjakt.' },
    forskningslab: { id: 'forskningslab', name: 'Forskningslabb', menu: 'Forsknings­labb', cat: 'edu', kind: 'research', w: 2, h: 2, cost: 30000, upkeep: 900, powerUse: 2, water: 6, unlock: 4, eduReq: 0.5, research: 'lab', desc: 'Forskare tar fram ny teknik åt staden. Välj ett projekt i taget – när det är klart ger det en bestående fördel. Kräver ett universitet.' }
  };

  /** Fordonsrubriker i servicebyggnadernas definitioner -> fordonstyp i BM.Fleet. */
  BM.VEHICLE_LABELS = { Brandbilar: 'fire', Polisbilar: 'police', Ambulanser: 'ambulance', Sopbilar: 'garbage', Servicebilar: 'service', Plogbilar: 'plow', Bussar: 'bus' };

  /** Bidrag till utbildningsnivå per skolform. */
  BM.EDU_WEIGHTS = { preschool: 0.1, primary: 0.25, secondary: 0.2, upper: 0.25, university: 0.2, library: 0.1 };

  /** Linjebaserad infrastruktur. */
  BM.INFRA = {
    road_gravel: { name: 'Grusväg', road: 1, cost: 8, upkeep: 0.4, desc: 'Billig väg där trafiken går långsammare. Längs grusvägar blir husen som högst villor, små butiker och verkstäder.' },
    road_asphalt: { name: 'Asfaltsväg', road: 2, cost: 20, upkeep: 1, desc: 'Standardgata med trottoarer. Trafiken går snabbare än på grus, och husen kan växa till flerbostadshus, varuhus och höghus.' },
    road_avenue: { name: 'Trädallé', road: 3, cost: 35, upkeep: 1.6, desc: 'Trädkantad gata som dämpar buller och höjer trivseln. Hus intill en allé byggs ut snabbare och lättare.' },
    bridge: { name: 'Bro', cost: 140, upkeep: 6, desc: 'Byggs automatiskt när en väg dras över vatten.' },
    powerline: { name: 'Kraftledning', cost: 6, upkeep: 0.25, desc: 'Leder el över längre avstånd.' },
    pipe: { name: 'Vattenrör', cost: 5, upkeep: 0.25, desc: 'Underjordiska vattenledningar. Ger vatten till byggnader inom 2 rutor.' }
  };

  /** Vägtyperna. speed = hur fort bilar, bussar och utryckningsfordon kör, jämfört med asfalt. */
  BM.ROAD_INFO = {
    1: { name: 'Grusväg', key: 'road_gravel', speed: 0.7 },
    2: { name: 'Asfaltsväg', key: 'road_asphalt', speed: 1 },
    3: { name: 'Trädallé', key: 'road_avenue', speed: 1 }
  };
  /** Hastighetsfaktorn för vägtypen på en ruta (1 för asfalt). */
  BM.roadSpeed = function (road) {
    const r = BM.ROAD_INFO[road];
    return r ? r.speed : 1;
  };

  /**
   * Högsta nivå som husen kan växa till beroende på den bästa vägen de når (direkt intill, eller via rutan
   * framför för hus i andra raden). Asfalt och trädallé sätter ingen gräns – där gäller stadsdelens regler.
   * Grusväg: stugor och villor, kiosker, små kontor, verkstäder och fabriker, utvecklingslabb.
   */
  BM.ROAD_LEVEL_MAX = {
    1: { res: 2, com: 1, off: 1, ind: 2, tech: 1 }
  };
  BM.roadMaxLevel = function (road, kind) {
    const lim = BM.ROAD_LEVEL_MAX[road];
    return lim && lim[kind] != null ? lim[kind] : 9;
  };

  /** Vägupgradering ett steg i taget: grusväg → asfaltsväg → trädallé. Kostar mellanskillnaden. */
  BM.ROAD_UPGRADE = { 1: 2, 2: 3 };
  BM.roadUpgradeCost = function (road) {
    const next = BM.ROAD_UPGRADE[road];
    if (!next) return 0;
    return BM.INFRA[BM.ROAD_INFO[next].key].cost - BM.INFRA[BM.ROAD_INFO[road].key].cost;
  };
  /** Nedgradering ett steg: trädallé → asfaltsväg → grusväg. Ger tillbaka en del av mellanskillnaden, som vid rivning. */
  BM.ROAD_DOWNGRADE = { 3: 2, 2: 1 };
  BM.roadDowngradeRefund = function (road) {
    const prev = BM.ROAD_DOWNGRADE[road];
    if (!prev) return 0;
    return (BM.INFRA[BM.ROAD_INFO[road].key].cost - BM.INFRA[BM.ROAD_INFO[prev].key].cost) * BM.REFUND;
  };

  BM.REFUND = 0.25;
  /** Driftskostnad per buss i trafik och månad. */
  BM.BUS_UPKEEP = 70;

  /* ---------------- Skatter, serviceavgifter och kommunala taxor ---------------- */
  BM.TAX_KEYS = [
    { key: 'residential', name: 'Bostäder', std: 9, max: 20 },
    { key: 'commercial', name: 'Butiker', std: 9, max: 20 },
    { key: 'office', name: 'Kontor', std: 9, max: 20 },
    { key: 'industry', name: 'Tung industri', std: 9, max: 20 },
    { key: 'tech', name: 'Hi-tech-industri', std: 9, max: 20 }
  ];
  /** Standardnivå för alla skatter. Högre skatt ogillas och lägre uppskattas. */
  BM.TAX_STD = 9;
  /** Skatten som varje zontyp betalar. */
  BM.TAX_OF = { res: 'residential', com: 'commercial', off: 'office', ind: 'industry', tech: 'tech' };
  // use: andel av underlaget som betalar varje månad (kvartalsavgifter betalas in med en tredjedel i månaden)
  const QUARTER = 1 / 3;
  BM.FEE_KEYS = [
    { key: 'school', name: 'Skola & förskola', std: 1, max: 5, step: 0.5, unit: 'kr/elev' },
    { key: 'health', name: 'Vård & omsorg', std: 1, max: 5, step: 0.5, unit: 'kr/patient/kvartal', use: QUARTER },
    { key: 'rescue', name: 'Räddningstjänst & polis', std: 1, max: 5, step: 0.5, unit: 'kr/inv/kvartal', use: QUARTER },
    { key: 'depot', name: 'Kommunal driftdepå', std: 1, max: 5, step: 0.5, unit: 'kr/vägruta/kvartal', use: QUARTER },
    { key: 'culture', name: 'Kultur', std: 0.5, max: 3, step: 0.5, unit: 'kr/besök', use: 0.25 },
    { key: 'transit', name: 'Busstaxa (kollektivtrafik)', std: 2, max: 6, step: 0.5, unit: 'kr/resa' },
    { key: 'sport', name: 'Entré sportarenor', std: 2, max: 8, step: 0.5, unit: 'kr/besök', use: 0.25 },
    // Turistskatt per hotellnatt. Hög skatt gör att färre turister kommer.
    { key: 'tourism', name: 'Turistskatt (hotellnätter)', std: 2, max: 8, step: 0.5, unit: 'kr/natt' }
  ];
  BM.UTILITY_KEYS = [
    { key: 'power', name: 'Eltaxa', std: 30, max: 80, step: 5, unit: 'kr/MW/kvartal', use: QUARTER },
    { key: 'water', name: 'Vattentaxa', std: 1, max: 4, step: 0.25, unit: 'kr/m³/kvartal', use: QUARTER },
    { key: 'sewage', name: 'Avloppstaxa (reningsverk)', std: 0.8, max: 3, step: 0.2, unit: 'kr/m³/kvartal', use: QUARTER },
    { key: 'garbage', name: 'Sophämtningsavgift', std: 1, max: 4, step: 0.25, unit: 'kr/inv/kvartal', use: QUARTER }
  ];

  BM.defaultTaxes = function () {
    const t = { global: {}, fees: {}, utilities: {}, zones: {} };
    for (const k of BM.TAX_KEYS) t.global[k.key] = k.std;
    for (const k of BM.FEE_KEYS) t.fees[k.key] = k.std;
    for (const k of BM.UTILITY_KEYS) t.utilities[k.key] = k.std;
    return t;
  };

  /** Normaliserat avgiftstryck: 0 vid standard, 1 vid max, negativt under standard. */
  BM.feePressure = function (value, def) {
    if (value >= def.std) return (value - def.std) / Math.max(0.001, def.max - def.std);
    return -(def.std - value) / Math.max(0.001, def.std);
  };

  /**
   * Kostnad för att köpa en marksektor baserat på antal ägda sektorer (startsektorn räknas).
   * Första köpet kostar 12 000 kr, och varje köp blir cirka 18 % dyrare än det förra, upp till högst 120 000 kr.
   */
  BM.LAND_PRICE = { first: 12000, growth: 1.18, max: 120000 };
  BM.sectorPrice = function (ownedCount, sim) {
    const P = BM.LAND_PRICE;
    // Satellitkartläggning (observatoriets projekt) gör marken billigare
    const fx = sim && BM.Research ? 1 + BM.Research.fx(sim, 'land') : 1;
    const raw = P.first * Math.pow(P.growth, Math.max(0, ownedCount - 1)) * fx;
    return Math.min(P.max, Math.round(raw / 500) * 500);
  };

  /* ---------------- Verktyg ---------------- */
  BM.TOOLS = {
    res: { id: 'res', mode: 'area', label: 'Bostäder', building: 'res' },
    com: { id: 'com', mode: 'area', label: 'Butiker', building: 'com' },
    off: { id: 'off', mode: 'area', label: 'Kontor', building: 'off' },
    ind: { id: 'ind', mode: 'area', label: 'Industri', building: 'ind' },
    tech: { id: 'tech', mode: 'area', label: 'Hi-tech', building: 'tech' },
    farm: { id: 'farm', mode: 'area', label: 'Jordbruk', farm: true, gapAfter: true },
    district: { id: 'district', mode: 'area', label: 'Stadsdel', district: true },
    district_erase: { id: 'district_erase', mode: 'area', label: 'Sudda stadsdel', district: true },
    road_gravel: { id: 'road_gravel', mode: 'line', label: 'Grusväg', infra: 'road_gravel' },
    road_asphalt: { id: 'road_asphalt', mode: 'line', label: 'Asfaltsväg', infra: 'road_asphalt' },
    // gapAfter: ett korts mellanrum efter knappen i byggmenyn, så att verktygen bildar grupper
    road_avenue: { id: 'road_avenue', mode: 'line', label: 'Trädallé', infra: 'road_avenue', gapAfter: true },
    pipe: { id: 'pipe', mode: 'line', label: 'Vattenrör', infra: 'pipe', underground: true },
    powerline: { id: 'powerline', mode: 'line', label: 'Kraftledning', infra: 'powerline' },
    buyland: { id: 'buyland', mode: 'sector', label: 'Köp mark' },
    bulldozer: { id: 'bulldozer', mode: 'area', label: 'Bulldozer' },
    // Uppgraderar befintliga vägar ett steg: grusväg → asfaltsväg → trädallé
    road_upgrade: { id: 'road_upgrade', mode: 'area', label: 'Uppgradera väg', upgrade: 'road' },
    // Nedgraderar befintliga vägar ett steg: trädallé → asfaltsväg → grusväg
    road_downgrade: { id: 'road_downgrade', mode: 'area', label: 'Nedgradera väg', downgrade: 'road' },
    // Rivning av bara en sak: vägar, kraftledningar, vattenrör eller obebyggda tomter och åkrar. Allt annat lämnas orört.
    erase_road: { id: 'erase_road', mode: 'area', label: 'Ta bort vägar', erase: 'road' },
    erase_power: { id: 'erase_power', mode: 'area', label: 'Ta bort kraftledningar', erase: 'power', gapAfter: true },
    erase_pipe: { id: 'erase_pipe', mode: 'area', label: 'Ta bort vattenrör', erase: 'pipe', underground: true, gapAfter: true },
    erase_zone: { id: 'erase_zone', mode: 'area', label: 'Ta bort zoner', erase: 'zone', gapAfter: true }
  };
  // Alla byggnader som inte är tomter blir placeringsverktyg
  for (const id in BM.BUILDINGS) {
    const def = BM.BUILDINGS[id];
    if (!def.growable && !def.hidden) BM.TOOLS[id] = { id: id, mode: 'building', label: def.name, building: id };
  }

  BM.CATEGORIES = [
    { id: 'zones', label: 'Zoner', icon: 'cat_zones', tools: ['res', 'com', 'off', 'ind', 'tech', 'farm', 'erase_zone', 'district', 'district_erase'] },
    { id: 'roads', label: 'Vägar', icon: 'cat_roads', tools: ['road_gravel', 'road_asphalt', 'road_avenue', 'road_upgrade', 'road_downgrade', 'erase_road'] },
    { id: 'transit', label: 'Trafik', icon: 'cat_transit', tools: ['busdepot', 'busstop'] },
    { id: 'water', label: 'Vatten', icon: 'cat_water', tools: ['pipe', 'erase_pipe', 'pump', 'pump_l', 'tower', 'sewage'] },
    { id: 'power', label: 'El', icon: 'cat_power', tools: ['powerline', 'erase_power', 'wind', 'solar', 'coal', 'hydro', 'nuclear'] },
    // Blåljus: räddningstjänst, polis och sjukvård. Service: övrig kommunal service.
    { id: 'rescue', label: 'Blåljus', icon: 'cat_rescue', tools: ['fire_s', 'fire_l', 'police_s', 'police_l', 'clinic', 'hospital'] },
    { id: 'service', label: 'Service', icon: 'cat_service', tools: ['elderly', 'depot', 'garbage', 'church', 'cemetery'] },
    { id: 'civic', label: 'Stadsbyggnader', menu: 'Stads\u00ADbyggnader', icon: 'cat_civic', tools: ['mayor', 'stadshus', 'skattekontor', 'tingsratt', 'museum', 'palats'] },
    { id: 'edu', label: 'Utbildning', icon: 'cat_edu', tools: ['preschool', 'primary', 'secondary', 'upper', 'university', 'library', 'observatorium', 'forskningslab'] },
    { id: 'leisure', label: 'Fritid', icon: 'cat_leisure', tools: ['park_s', 'lekplats', 'park_l', 'koloni', 'strandbad', 'skatepark', 'isbana', 'football', 'tennis', 'simhall', 'hockey', 'scen'] },
    { id: 'tourism', label: 'Turism & evenemang', menu: 'Turism & evene\u00ADmang', icon: 'cat_tourism', tools: ['turistbyra', 'camping', 'hotell', 'lyxhotell', 'utsiktstorn', 'konsthall', 'sjofart', 'fyr', 'nojesfalt', 'djurpark', 'teknikmuseum', 'konserthus', 'eventhall', 'storarena', 'ishall'] },
    { id: 'deco', label: 'Dekor & statyer', icon: 'cat_deco', tools: ['blomster', 'bankhorna', 'kungastaty', 'borgstaty', 'stadstorg'] },
    { id: 'land', label: 'Mark', icon: 'cat_land', tools: ['buyland'] },
    { id: 'bulldozer', label: 'Bulldozer', icon: 'cat_bulldozer', tools: ['bulldozer'], direct: true }
  ];

  /** Verktygsrad i underjordisk vy (som i konceptbilden). */
  BM.UNDERGROUND_TOOLS = ['pipe', 'erase_pipe', 'pump', 'pump_l', 'tower', 'sewage'];

  BM.toolCost = function (toolId) {
    const t = BM.TOOLS[toolId];
    if (!t) return 0;
    if (t.building) return BM.BUILDINGS[t.building].cost;
    if (t.infra) return BM.INFRA[t.infra].cost;
    if (t.farm) return BM.FARM.cost;
    return 0;
  };

  /**
   * Vad en ny byggnad kostar i drift per månad, så som budgeten räknar.
   * Service och skolor blir billigare med stadshusets och besluten effekter (se Civic.serviceCost).
   */
  BM.monthlyUpkeep = function (type, sim) {
    const def = BM.BUILDINGS[type];
    if (!def || def.growable) return 0;
    const up = def.upkeep || 0;
    if (sim && def.cat !== 'civic' && (def.kind === 'service' || def.kind === 'edu' || def.kind === 'research')) return Math.round(BM.Civic.serviceCost(sim, up));
    return up;
  };

  /** Ger serviceradie/kapacitet för en byggnad på en viss nivå. */
  BM.serviceCapacity = function (def, level) {
    const c = def.service.capacity;
    if (Array.isArray(c)) return c[Math.max(0, Math.min(c.length - 1, (level || 1) - 1))];
    return c;
  };

  /**
   * Sammanslagna byggnader (två likadana hus på två rutor).
   * cap/use/tax: faktorer mot ett enskilt hus på samma nivå – två hus var för sig ger 2,0.
   */
  BM.MERGE = { minLevel: 2, minHappy: 65, minAge: 90, chance: 0.015, cap: 2.5, use: 2.1, pollution: 1.6, tax: 1.1 };

  const mergedStats = {};
  /** Nivådata för en växande byggnad, med hänsyn till om den är sammanslagen. */
  BM.levelStats = function (b) {
    const lv = BM.BUILDINGS[b.type].levels[b.level];
    if (!b.merged || !b.level) return lv;
    const key = b.type + b.level;
    if (!mergedStats[key]) {
      const M = BM.MERGE;
      mergedStats[key] = {
        name: lv.merged || lv.name,
        cap: Math.round(lv.cap * M.cap),
        power: Math.round(lv.power * M.use * 100) / 100,
        water: Math.round(lv.water * M.use),
        pollution: lv.pollution ? lv.pollution * M.pollution : 0
      };
    }
    return mergedStats[key];
  };

  /** Byggnadens namn så som spelaren ser den (nivå, sammanslagning eller ruin). */
  BM.buildingName = function (b) {
    const def = BM.BUILDINGS[b.type];
    return def.growable ? BM.levelStats(b).name : def.name;
  };

  /** Återbetalning vid rivning. Sammanslagna hus består av två tomter, och påbyggnader räknas in. */
  BM.refundOf = function (b) {
    return Math.round((BM.BUILDINGS[b.type].cost * (b.merged ? 2 : 1) + BM.Upgrades.spent(b)) * BM.REFUND);
  };

  const TAX_YIELD = { res: 0.24, com: 0.31, off: 0.38, ind: 0.34, tech: 0.7 };
  /** Månatlig skatteintäkt från en växande byggnad vid en viss skattesats. */
  BM.taxYield = function (b, rate) {
    return b.occ * rate * TAX_YIELD[BM.BUILDINGS[b.type].kind] * (b.merged ? BM.MERGE.tax : 1);
  };

  /** Nyckel som binder ihop byggnader av samma servicetyp (t.ex. liten och stor brandstation). */
  BM.serviceFocusKey = function (type) {
    const def = BM.BUILDINGS[type];
    if (!def) return null;
    if (def.service) return def.service.key;
    return def.kind === 'transit' ? def.id : null;
  };

  /** Decimaltal med svenskt decimalkomma (en decimal, heltal utan decimal). */
  BM.formatDec = function (v) {
    const r = Math.round(v * 10) / 10;
    return (r % 1 === 0 ? BM.formatNumber(r) : r.toFixed(1)).replace('.', ',');
  };

  /**
   * Fakta om en byggnadstyp innan den placeras: produktion, hur många hus den räcker till,
   * servicekapacitet och egen förbrukning. Returnerar en lista med korta meningar.
   * Hustyperna som jämförelsen bygger på: villa och flerbostadshus.
   */
  BM.buildingFacts = function (type, sim) {
    const def = BM.BUILDINGS[type];
    const out = [];
    if (!def || def.growable) return out;
    const lv = BM.BUILDINGS.res.levels;
    const villa = lv[2];
    const flat = lv[3];
    const houses = (amount, key) => {
      const v = Math.floor(amount / villa[key]);
      const f = Math.floor(amount / flat[key]);
      return 'räcker till ca ' + BM.formatNumber(v) + ' villor (' + BM.formatNumber(v * villa.cap) + ' invånare) eller ' + BM.formatNumber(f) + ' flerbostadshus (' + BM.formatNumber(f * flat.cap) + ' invånare)';
    };
    if (def.kind === 'power') {
      let mw = def.produce;
      let note = '';
      if (type === 'wind') {
        const bonus = sim ? BM.mapTypeById(sim.mapType).windBonus : 1;
        mw *= bonus;
        note = bonus > 1 ? ' (+' + Math.round((bonus - 1) * 100) + ' % blåst på den här kartan, varierar med vinden)' : ' (varierar med vinden)';
      } else if (type === 'solar') note = ' (mindre när det är molnigt och på vintern)';
      out.push('Producerar ' + (note ? 'ca ' : '') + BM.formatDec(mw) + ' MW' + note);
      out.push('Räcker till ' + houses(mw, 'power').replace('räcker till ', ''));
    } else if (def.kind === 'water') {
      out.push('Levererar ' + BM.formatNumber(def.waterOut) + ' m³ vatten/mån');
      out.push('Räcker till ' + houses(def.waterOut, 'water').replace('räcker till ', ''));
    } else if (def.kind === 'treatment') {
      out.push('Renar ' + BM.formatNumber(def.treat) + ' m³ avloppsvatten/mån');
      out.push('Räcker till ' + houses(def.treat, 'water').replace('räcker till ', ''));
      out.push('Renar marken inom ' + def.cleanRadius + ' rutor');
    } else if (type === 'busdepot') {
      out.push(def.buses + ' bussar, når hållplatser inom ' + def.lineRadius + ' rutor');
    } else if (def.service) {
      const sv = def.service;
      if (sv.capacity) {
        const c = sv.capacity;
        const capTxt = Array.isArray(c) ? BM.formatNumber(c[0]) + ' ' + sv.unit + ' (' + BM.formatNumber(c[c.length - 1]) + ' med alla våningar)' : BM.formatNumber(c) + ' ' + sv.unit;
        out.push('Kapacitet ' + capTxt + ' inom ' + sv.radius + ' rutor');
      } else out.push('Räckvidd ' + sv.radius + ' rutor');
      const veh = (sv.vehicles || []).filter((v) => v.count > 0).map((v) => {
        const k = BM.VEHICLE_KINDS && BM.VEHICLE_KINDS[BM.VEHICLE_LABELS[v.label]];
        return v.count + ' ' + (v.count === 1 && k ? k.name : v.label).toLowerCase();
      });
      if (veh.length) out.push(veh.join(' och '));
    }
    if (def.civic) {
      out.push(...BM.Civic.effects(type));
      out.push('Påverkar hela staden, oavsett var du bygger');
    }
    if (def.unique) out.push('Får bara finnas en gång i staden');
    // Turism, evenemang och forskning
    const tour = def.tour;
    if (tour && tour.beds) out.push(BM.formatNumber(tour.beds) + ' bäddar för turister' + (tour.seasonal ? ' (mest på sommaren)' : ''));
    if (tour && tour.attract) out.push('Lockar turister (+' + tour.attract + ' i lockelse)');
    if (tour && tour.market) out.push('Marknadsför staden: +' + Math.round(tour.market * 100) + ' % turister');
    if (tour && (tour.mountain || tour.shore || tour.coast)) {
      const where = [];
      if (tour.mountain) where.push('nära berg (+' + tour.mountain + ')');
      if (tour.shore) where.push('vid vatten (+' + tour.shore + ')');
      if (tour.coast) where.push('på kust- och skärgårdskartor (+' + tour.coast + ')');
      out.push('Lockar mer ' + BM.listText(where));
    }
    if (def.venue) out.push('Evenemang: ' + def.venue.events.map((id) => BM.VENUE_EVENTS[id].name.toLowerCase()).join(', ') + ' (' + BM.formatNumber(def.venue.seats) + ' platser)');
    if (def.research && BM.Research) out.push(BM.Research.list(type).length + ' forskningsprojekt att välja bland');
    if (def.seasonal) out.push(def.seasonal === 'winter' ? 'Öppen december–februari, stängd mars–november' : 'Högsäsong på sommaren, nästan tomt på vintern');
    const ups = BM.Upgrades.list(type);
    if (ups.length) out.push('Kan byggas ut med ' + ups.map((u) => u.name.toLowerCase()).join(', '));
    if (def.eduReq) out.push('Full effekt kräver utbildningsnivå ' + Math.round(def.eduReq * 100) + ' %');
    const use = [];
    if (def.powerUse) use.push(BM.formatDec(def.powerUse) + ' MW el');
    if (def.water) use.push(BM.formatNumber(def.water) + ' m³ vatten/mån');
    if (use.length) out.push('Förbrukar ' + use.join(' och '));
    return out;
  };
})();
