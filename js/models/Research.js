/* Borgmästaren – forskning: observatoriet och forskningslabbet driver projekt som ger staden bestående fördelar (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Projekten. at = 'lab' (forskningslabb) eller 'obs' (observatorium). cost = engångskostnad när projektet startar.
   * days = forskningsdagar vid full fart. fx = effekten när projektet är klart (summeras över alla klara projekt):
   *   solar, wind: mer el från sol respektive vind. pollution: mindre utsläpp från industri och kolkraft.
   *   water, power: mindre vatten- respektive elförbrukning i hus och företag. health: fler platser i vården.
   *   upkeep: billigare drift av service och skolor. tax: högre skatteintäkter. edu: högre utbildningsnivå.
   *   happy: trivsel i alla bostäder. tourism: lockelse för turister. land: billigare mark. faults: färre el-fel.
   * fact: kort text om effekten.
   */
  BM.RESEARCH = [
    { id: 'solceller', at: 'lab', name: 'Effektivare solceller', icon: 'sun', cost: 6000, days: 90, fx: { solar: 0.2 }, fact: 'Solcellsparkerna ger 20 % mer el' },
    { id: 'vindkraft', at: 'lab', name: 'Starkare vindturbiner', icon: 'wind', cost: 6000, days: 90, fx: { wind: 0.2 }, fact: 'Vindkraftverken ger 20 % mer el' },
    { id: 'filter', at: 'lab', name: 'Renare industri', icon: 'leaf', cost: 8000, days: 120, fx: { pollution: -0.25 }, fact: 'Industri och kolkraft släpper ut 25 % mindre' },
    { id: 'vatten', at: 'lab', name: 'Snålspolande teknik', icon: 'drop', cost: 5000, days: 90, fx: { water: -0.1 }, fact: 'Hus och företag använder 10 % mindre vatten' },
    { id: 'elnat', at: 'lab', name: 'Smarta elnät', icon: 'bolt', cost: 7000, days: 120, fx: { power: -0.1 }, fact: 'Hus och företag använder 10 % mindre el' },
    { id: 'vaccin', at: 'lab', name: 'Nytt vaccin', icon: 'health', cost: 7000, days: 120, fx: { health: 0.2 }, fact: 'Vårdcentraler och sjukhus tar emot 20 % fler patienter' },
    { id: 'material', at: 'lab', name: 'Hållbara byggmaterial', icon: 'up_floor', cost: 9000, days: 150, fx: { upkeep: 0.05 }, fact: 'Driften av service och skolor kostar 5 % mindre' },
    { id: 'innovation', at: 'lab', name: 'Innovationsprogram', icon: 'chip', cost: 12000, days: 180, fx: { tax: 0.03 }, fact: 'Nya företag gör att skatterna ger 3 % mer' },
    { id: 'stjarnkvall', at: 'obs', name: 'Stjärnkvällar för allmänheten', icon: 'star', cost: 2000, days: 60, fx: { edu: 0.02, happy: 1 }, fact: '+1 trivsel och högre utbildningsnivå' },
    { id: 'komet', at: 'obs', name: 'Jakten på en ny komet', icon: 'telescope', cost: 3000, days: 120, fx: { tourism: 10 }, fact: 'Kometen får stadens namn och lockar turister (+10 lockelse)' },
    { id: 'karta', at: 'obs', name: 'Satellitkartläggning', icon: 'land', cost: 4000, days: 90, fx: { land: -0.1 }, fact: 'Ny mark kostar 10 % mindre' },
    { id: 'solstorm', at: 'obs', name: 'Varning för solstormar', icon: 'bolt_warn', cost: 3000, days: 90, fx: { faults: -0.4 }, fact: 'El-fel blir 40 % ovanligare' }
  ];

  /** Stadens ljus: hus inom så många rutor från observatoriet räknas. dark: hur mycket ljuset bromsar. mountain: bonus nära berg. */
  BM.OBSERVATORY = { radius: 7, lights: 60, min: 0.45, max: 1.15, mountain: 1.2, mountainRadius: 6 };

  const byId = {};
  for (const p of BM.RESEARCH) byId[p.id] = p;

  BM.Research = {
    byId(id) {
      return byId[id] || null;
    },

    create() {
      return { done: [] };
    },

    normalize(d) {
      const r = this.create();
      if (d && Array.isArray(d.done)) r.done = d.done.filter((id, i, a) => byId[id] && a.indexOf(id) === i);
      return r;
    },

    serialize(r) {
      return { done: r.done.slice() };
    },

    load(b, d) {
      const def = BM.BUILDINGS[b.type];
      if (!def.research) return;
      const p = d.proj && byId[d.proj.id];
      b.proj = p && p.at === def.research ? { id: p.id, left: BM.clamp(+d.proj.left || p.days, 0.5, p.days) } : null;
    },

    save(b) {
      return b.proj ? { proj: { id: b.proj.id, left: Math.round(b.proj.left * 10) / 10 } } : {};
    },

    /** Summan av en effekt från alla klara projekt. */
    fx(sim, key) {
      const r = sim.research;
      if (!r || !r.done.length) return 0;
      let v = 0;
      for (const id of r.done) v += byId[id].fx[key] || 0;
      return v;
    },

    /** Projekten som kan drivas i en byggnad. */
    list(type) {
      const at = BM.BUILDINGS[type].research;
      return at ? BM.RESEARCH.filter((p) => p.at === at) : [];
    },

    /** Pågår projektet redan någonstans i staden? */
    running(sim, id) {
      for (const b of sim.world.buildings.values()) if (b.proj && b.proj.id === id) return b;
      return null;
    },

    /** Hur mörkt det är kring observatoriet (0,45–1,38): stadens ljus stör, berg i närheten hjälper. */
    darkness(sim, b) {
      const O = BM.OBSERVATORY;
      const w = sim.world;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      let lights = 0;
      for (const o of w.buildings.values()) {
        const def = BM.BUILDINGS[o.type];
        if (!def.growable || o.level === 0) continue;
        if (Math.hypot(o.x + 0.5 - cx, o.y + 0.5 - cy) <= O.radius) lights += o.level;
      }
      let d = BM.clamp(O.max - lights / O.lights, O.min, O.max);
      if (BM.Tourism._near(w, b, O.mountainRadius, (k) => w.terrain[k] === BM.C.TERRAIN.MOUNTAIN)) d *= O.mountain;
      return d;
    },

    /** Forskningstakt just nu: utbildning, el och (för observatoriet) mörker. */
    speed(sim, b) {
      const def = BM.BUILDINGS[b.type];
      if (b.constr > 0) return 0;
      let s = BM.Services.knowledgeEff(sim, def);
      if (def.powerUse && !b.powered) s *= 0.25;
      if (def.water && !b.watered) s *= 0.75;
      if (def.research === 'obs') s *= this.darkness(sim, b);
      return s;
    },

    /** Varför ett projekt inte kan startas, eller null om det går bra. */
    blocked(sim, b, id) {
      const p = byId[id];
      const def = BM.BUILDINGS[b.type];
      if (!p || p.at !== def.research) return 'Projektet kan inte drivas här.';
      if (sim.research.done.indexOf(id) >= 0) return 'Projektet är redan klart.';
      if (b.constr > 0) return 'Vänta tills byggnaden är färdig.';
      if (b.proj) return b.proj.id === id ? 'Projektet pågår redan.' : 'Ett annat projekt pågår. Ett projekt i taget per byggnad.';
      const other = this.running(sim, id);
      if (other) return 'Projektet pågår redan i en annan byggnad.';
      if (p.at === 'lab' && !this._hasUniversity(sim)) return 'Kräver ett universitet i staden.';
      if (def.powerUse && !b.powered) return 'Byggnaden saknar el.';
      if (!sim.canAfford(p.cost)) return 'Inte tillräckligt med pengar i kassan.';
      return null;
    },

    _hasUniversity(sim) {
      for (const b of sim.world.buildings.values()) if (b.type === 'university' && b.constr === 0) return true;
      return false;
    },

    /** Projektets läge i inforutan: 'done', 'busy', 'ready', 'poor' eller 'wait'. */
    state(sim, b, id) {
      if (sim.research.done.indexOf(id) >= 0) return { id: 'done' };
      if (b.proj && b.proj.id === id) return { id: 'busy', left: b.proj.left };
      const reason = this.blocked(sim, b, id);
      if (!reason) return { id: 'ready' };
      const p = byId[id];
      if (reason.indexOf('pengar') >= 0) return { id: 'poor', reason: reason, missing: Math.ceil(p.cost - sim.cash) };
      return { id: 'wait', reason: reason };
    },

    /** Ungefär hur många dagar som är kvar i den takt forskningen går nu. */
    daysLeft(sim, b) {
      if (!b.proj) return 0;
      const s = this.speed(sim, b);
      return s > 0 ? Math.ceil(b.proj.left / s) : Infinity;
    },

    start(sim, b, id) {
      if (this.blocked(sim, b, id)) return false;
      const p = byId[id];
      sim.spend(p.cost);
      b.proj = { id: id, left: p.days };
      sim.emit('research', { b: b, phase: 'start', p: p });
      return true;
    },

    /** En gång per dag: forskningen går framåt i varje byggnad. */
    daily(sim) {
      let done = false;
      for (const b of sim.world.buildings.values()) {
        if (!b.proj) continue;
        b.proj.left -= this.speed(sim, b);
        if (b.proj.left > 0) continue;
        const p = byId[b.proj.id];
        b.proj = null;
        if (sim.research.done.indexOf(p.id) < 0) sim.research.done.push(p.id);
        done = true;
        const def = BM.BUILDINGS[b.type];
        const name = p.id === 'komet' ? 'Kometen ' + sim.cityName : p.name;
        sim.notify('research', def.name + ': ' + (p.id === 'komet' ? 'en ny komet har upptäckts och fått namnet ' + name + '!' : p.name.toLowerCase() + ' är klart!') + ' ' + p.fact + '.', b.x, b.y);
        if (BM.Newspaper) BM.Newspaper.note(sim, { kind: 'research', pri: 44, h: p.id === 'komet' ? 'Ny komet uppkallad efter ' + sim.cityName : 'Genombrott i ' + (def.research === 'obs' ? 'observatoriet' : 'forskningslabbet') + ': ' + p.name.toLowerCase(), t: p.fact + '. ”Det här är bara början”, säger forskningsledaren.', icon: p.icon, x: b.x, y: b.y });
        sim.emit('research', { b: b, phase: 'done', p: p });
      }
      if (done) {
        sim.markNetworksDirty();
        BM.Civic.refresh(sim);
      }
    },

    /** Forskningens effekter på hela staden (läggs till stadsbyggnadernas effekter). */
    addCivic(sim, out) {
      out.upkeep += this.fx(sim, 'upkeep');
      out.tax += this.fx(sim, 'tax');
      out.edu += this.fx(sim, 'edu');
      out.happy += this.fx(sim, 'happy');
    }
  };
})();
