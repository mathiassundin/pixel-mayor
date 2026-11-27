/* Borgmästaren – byggnadstyper, infrastruktur och verktyg (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * kind: 'res' | 'com' | 'ind' (växande tomter), 'power', 'water'
   * Nivå 0 för tomter = obebyggd tomt som väntar på utveckling.
   */
  BM.BUILDINGS = {
    res: {
      id: 'res',
      name: 'Bostäder',
      cat: 'zones',
      kind: 'res',
      growable: true,
      w: 1,
      h: 1,
      cost: 30,
      upkeep: 0,
      variants: 4,
      desc: 'Bostadstomt. Familjer flyttar in när tomten har väg, el och vatten.',
      levels: [
        { name: 'Obebyggd bostadstomt', cap: 0, power: 0, water: 0 },
        { name: 'Stuga', cap: 8, power: 0.3, water: 6 },
        { name: 'Villa', cap: 18, power: 0.6, water: 13 },
        { name: 'Flerbostadshus', cap: 42, power: 1.4, water: 30 }
      ]
    },
    com: {
      id: 'com',
      name: 'Butiker',
      cat: 'zones',
      kind: 'com',
      growable: true,
      w: 1,
      h: 1,
      cost: 40,
      upkeep: 0,
      variants: 3,
      desc: 'Handelstomt. Butiker växer fram när invånarna behöver handla.',
      levels: [
        { name: 'Obebyggd handelstomt', cap: 0, power: 0, water: 0 },
        { name: 'Kiosk & butik', cap: 6, power: 0.4, water: 4 },
        { name: 'Butikslänga', cap: 14, power: 0.8, water: 8 },
        { name: 'Varuhus', cap: 32, power: 1.8, water: 16 }
      ]
    },
    ind: {
      id: 'ind',
      name: 'Industri',
      cat: 'zones',
      kind: 'ind',
      growable: true,
      w: 1,
      h: 1,
      cost: 40,
      upkeep: 0,
      variants: 2,
      desc: 'Industritomt. Ger många arbetstillfällen men förorenar omgivningen.',
      levels: [
        { name: 'Obebyggd industritomt', cap: 0, power: 0, water: 0, pollution: 0 },
        { name: 'Verkstad', cap: 10, power: 0.8, water: 5, pollution: 0.35 },
        { name: 'Fabrik', cap: 22, power: 1.8, water: 11, pollution: 0.6 },
        { name: 'Storindustri', cap: 40, power: 3.0, water: 20, pollution: 0.9 }
      ]
    },
    wind: {
      id: 'wind',
      name: 'Vindkraftverk',
      cat: 'power',
      kind: 'power',
      w: 1,
      h: 1,
      cost: 2000,
      upkeep: 40,
      produce: 6,
      desc: 'Ren el. Producerar mer på blåsiga kustkartor.'
    },
    solar: {
      id: 'solar',
      name: 'Solcellspark',
      cat: 'power',
      kind: 'power',
      w: 2,
      h: 2,
      cost: 4500,
      upkeep: 60,
      produce: 14,
      desc: 'Ren och tyst el från solpaneler.'
    },
    coal: {
      id: 'coal',
      name: 'Kolkraftverk',
      cat: 'power',
      kind: 'power',
      w: 3,
      h: 3,
      cost: 9000,
      upkeep: 220,
      produce: 60,
      pollution: 2.2,
      pollutionRadius: 9,
      desc: 'Mycket el till lågt pris – men förorenar luften kraftigt.'
    },
    pump: {
      id: 'pump',
      name: 'Vattenpump',
      cat: 'water',
      kind: 'water',
      w: 1,
      h: 1,
      cost: 1200,
      upkeep: 45,
      waterOut: 240,
      needsShore: true,
      desc: 'Pumpar vatten ur sjö eller flod. Måste placeras intill vatten och anslutas till vattenrör.'
    },
    tower: {
      id: 'tower',
      name: 'Vattentorn',
      cat: 'water',
      kind: 'water',
      w: 1,
      h: 1,
      cost: 2500,
      upkeep: 70,
      waterOut: 420,
      needsPower: true,
      powerUse: 1.5,
      desc: 'Höjer vattentrycket i rörnätet. Kräver el för att fungera.'
    }
  };

  /** Linjebaserad infrastruktur. */
  BM.INFRA = {
    road_gravel: { name: 'Grusväg', road: 1, cost: 8, upkeep: 0.2, desc: 'Billig väg med låg kapacitet.' },
    road_asphalt: { name: 'Asfaltsväg', road: 2, cost: 20, upkeep: 0.5, desc: 'Standardgata med trottoarer.' },
    road_avenue: { name: 'Trädallé', road: 3, cost: 35, upkeep: 0.8, desc: 'Trädkantad gata som dämpar buller och höjer trivseln.' },
    bridge: { name: 'Bro', cost: 140, upkeep: 3, desc: 'Byggs automatiskt när en väg dras över vatten.' },
    powerline: { name: 'Kraftledning', cost: 6, upkeep: 0.15, desc: 'Leder el över längre avstånd.' },
    pipe: { name: 'Vattenrör', cost: 5, upkeep: 0.15, desc: 'Underjordiska vattenledningar. Ger vatten till byggnader inom 2 rutor.' }
  };

  BM.ROAD_INFO = {
    1: { name: 'Grusväg', key: 'road_gravel' },
    2: { name: 'Asfaltsväg', key: 'road_asphalt' },
    3: { name: 'Trädallé', key: 'road_avenue' }
  };

  BM.REFUND = 0.25;

  /** Kostnad för att köpa en marksektor baserat på antal ägda sektorer. */
  BM.sectorPrice = function (ownedCount) {
    return Math.round((10000 + 10000 * Math.pow(ownedCount, 1.3)) / 500) * 500;
  };

  /**
   * Verktyg. mode: 'area' (rektangel), 'line' (L-formad linje), 'building' (enskild placering),
   * 'sector' (köp mark).
   */
  BM.TOOLS = {
    res: { id: 'res', mode: 'area', label: 'Bostäder', building: 'res' },
    com: { id: 'com', mode: 'area', label: 'Butiker', building: 'com' },
    ind: { id: 'ind', mode: 'area', label: 'Industri', building: 'ind' },
    road_gravel: { id: 'road_gravel', mode: 'line', label: 'Grusväg', infra: 'road_gravel' },
    road_asphalt: { id: 'road_asphalt', mode: 'line', label: 'Asfaltsväg', infra: 'road_asphalt' },
    road_avenue: { id: 'road_avenue', mode: 'line', label: 'Trädallé', infra: 'road_avenue' },
    pipe: { id: 'pipe', mode: 'line', label: 'Vattenrör', infra: 'pipe', underground: true },
    pump: { id: 'pump', mode: 'building', label: 'Vattenpump', building: 'pump' },
    tower: { id: 'tower', mode: 'building', label: 'Vattentorn', building: 'tower' },
    powerline: { id: 'powerline', mode: 'line', label: 'Kraftledning', infra: 'powerline' },
    wind: { id: 'wind', mode: 'building', label: 'Vindkraftverk', building: 'wind' },
    solar: { id: 'solar', mode: 'building', label: 'Solcellspark', building: 'solar' },
    coal: { id: 'coal', mode: 'building', label: 'Kolkraftverk', building: 'coal' },
    buyland: { id: 'buyland', mode: 'sector', label: 'Köp mark' },
    bulldozer: { id: 'bulldozer', mode: 'area', label: 'Bulldozer' }
  };

  BM.CATEGORIES = [
    { id: 'zones', label: 'Zoner', icon: 'cat_zones', tools: ['res', 'com', 'ind'] },
    { id: 'roads', label: 'Vägar', icon: 'cat_roads', tools: ['road_gravel', 'road_asphalt', 'road_avenue'] },
    { id: 'water', label: 'Vatten', icon: 'cat_water', tools: ['pipe', 'pump', 'tower'] },
    { id: 'power', label: 'El', icon: 'cat_power', tools: ['powerline', 'wind', 'solar', 'coal'] },
    { id: 'land', label: 'Mark', icon: 'cat_land', tools: ['buyland'] },
    { id: 'bulldozer', label: 'Bulldozer', icon: 'cat_bulldozer', tools: ['bulldozer'], direct: true }
  ];

  /** Verktygsrad i underjordisk vy (som i konceptbilden). */
  BM.UNDERGROUND_TOOLS = ['pipe', 'pump', 'tower', 'powerline', 'bulldozer'];

  BM.toolCost = function (toolId) {
    const t = BM.TOOLS[toolId];
    if (!t) return 0;
    if (t.building) return BM.BUILDINGS[t.building].cost;
    if (t.infra) return BM.INFRA[t.infra].cost;
    return 0;
  };
})();
