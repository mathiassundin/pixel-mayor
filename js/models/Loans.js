/* Borgmästaren – kommunala lån: upplåsning, månadsbetalning, ränta och förtidsinlösen (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * amount = lånebelopp, months = löptid, rate = årsränta,
   * milestone = hur många milstolpar staden måste ha nått (utöver att kassan någon gång varit tom).
   * Varje lånetyp kan vara aktiv en gång åt gången, alltså högst tre aktiva lån.
   * Ett aktivt lån som delvis är avbetalt kan fyllas på upp till hela beloppet igen (se topUp).
   */
  BM.LOANS = [
    { id: 'crisis', name: 'Litet krislån', amount: 20000, months: 48, rate: 0.12, milestone: 0, desc: 'En snabb livlina som täcker de närmaste månadernas drift.' },
    { id: 'municipal', name: 'Mellanstort kommunlån', amount: 60000, months: 72, rate: 0.09, milestone: 1, desc: 'Räcker till ett nytt kraftverk eller flera servicebyggnader.' },
    { id: 'development', name: 'Stort utvecklingslån', amount: 200000, months: 96, rate: 0.06, milestone: 3, desc: 'För stora satsningar som universitet, kärnkraft och nya stadsdelar.' }
  ];

  BM.Loans = {
    MAX_ACTIVE: 3,

    byId(id) {
      return BM.LOANS.find((l) => l.id === id) || null;
    },

    /** Läser lånen från en sparfil. Äldre sparfiler saknar lån och börjar med allt låst. */
    normalize(data) {
      const out = { unlocked: [], active: [] };
      if (!data || typeof data !== 'object') return out;
      for (const l of BM.LOANS) if (Array.isArray(data.unlocked) && data.unlocked.indexOf(l.id) >= 0) out.unlocked.push(l.id);
      for (const a of Array.isArray(data.active) ? data.active : []) {
        const def = a && this.byId(a.type);
        const left = def ? Math.min(def.amount, Math.round(+a.remaining || 0)) : 0;
        if (left <= 0 || out.active.some((x) => x.type === def.id)) continue;
        out.active.push({ type: def.id, remaining: left, paid: Math.max(0, Math.round(+a.paid || 0)), interest: Math.max(0, Math.round(+a.interest || 0)) });
        if (out.unlocked.indexOf(def.id) < 0) out.unlocked.push(def.id);
      }
      return out;
    },

    serialize(state) {
      return JSON.parse(JSON.stringify(state));
    },

    /** Har staden någon gång fått slut på pengar, så att lånefunktionen är upplåst? */
    isOpen(sim) {
      return sim.loans.unlocked.length > 0;
    },
    isUnlocked(sim, id) {
      return sim.loans.unlocked.indexOf(id) >= 0;
    },
    active(sim, id) {
      return sim.loans.active.find((a) => a.type === id) || null;
    },

    /** Låser upp alla lån som staden har nått. Returnerar de nya. Upplåsta lån låses aldrig igen. */
    unlockReached(sim) {
      const fresh = BM.LOANS.filter((l) => !this.isUnlocked(sim, l.id) && sim.milestones.length >= l.milestone);
      for (const l of fresh) sim.loans.unlocked.push(l.id);
      return fresh;
    },

    /** Anropas när kassan ändras: första gången den är tom låses lånen upp. */
    checkCash(sim) {
      if (this.isOpen(sim) || Math.round(sim.cash) > 0) return;
      const fresh = this.unlockReached(sim);
      sim.notify('loan', 'Stadskassan är tom. Kommunala lån är nu upplåsta: ' + fresh.map((l) => l.name.toLowerCase()).join(', ') + '. Du hittar dem under Lån i budgeten.');
      sim.triggerOnboarding('bankrupt', {});
    },

    /** Anropas vid en ny milstolpe: större lån låses upp om lånefunktionen redan är öppen. */
    onMilestone(sim) {
      if (!this.isOpen(sim)) return;
      for (const l of this.unlockReached(sim)) sim.notify('loan', 'Nytt kommunalt lån upplåst: ' + l.name.toLowerCase() + ' på ' + BM.formatMoney(l.amount) + '.');
    },

    /** Amortering och ränta för nästa månad. */
    payment(loan) {
      const def = this.byId(loan.type);
      return {
        amort: Math.min(loan.remaining, Math.ceil(def.amount / def.months)),
        interest: Math.round((loan.remaining * def.rate) / 12)
      };
    },

    /** Första månadens betalning och den totala räntan om lånet löper hela tiden ut. */
    quote(def) {
      const l = { type: def.id, remaining: def.amount };
      const first = this.payment(l);
      let interest = 0;
      while (l.remaining > 0) {
        const p = this.payment(l);
        interest += p.interest;
        l.remaining -= p.amort;
      }
      return { first: first.amort + first.interest, interest: interest };
    },

    monthsLeft(loan) {
      const def = this.byId(loan.type);
      return Math.ceil(loan.remaining / Math.ceil(def.amount / def.months));
    },

    /** Summan av nästa månads betalningar för alla aktiva lån. */
    monthlyCost(sim) {
      const out = { amort: 0, interest: 0 };
      for (const l of sim.loans.active) {
        const p = this.payment(l);
        out.amort += p.amort;
        out.interest += p.interest;
      }
      return out;
    },

    /** Varför ett lån inte kan tecknas just nu, eller null om det går bra. */
    blocked(sim, id) {
      if (!this.byId(id) || !this.isUnlocked(sim, id)) return 'Lånet är låst.';
      if (this.active(sim, id)) return 'Du har redan det här lånet. Betala av det först.';
      if (sim.loans.active.length >= this.MAX_ACTIVE) return 'Staden kan ha högst ' + this.MAX_ACTIVE + ' lån samtidigt.';
      return null;
    },

    take(sim, id) {
      if (this.blocked(sim, id)) return false;
      const def = this.byId(id);
      sim.loans.active.push({ type: id, remaining: def.amount, paid: 0, interest: 0 });
      sim.cash += def.amount;
      sim.updateForecast();
      sim.notify('loan', def.name + ' på ' + BM.formatMoney(def.amount) + ' har betalats ut. Det betalas av automatiskt under ' + def.months + ' månader.');
      return true;
    },

    /** Hur mycket som kan lånas till på ett aktivt lån: det som redan är avbetalt. */
    topUpRoom(sim, id) {
      const l = this.active(sim, id);
      return l ? this.byId(id).amount - l.remaining : 0;
    },

    /** Lånar upp till hela beloppet igen på ett aktivt lån. Avbetalningen per månad är densamma, så löptiden blir längre. */
    topUp(sim, id) {
      const l = this.active(sim, id);
      const more = this.topUpRoom(sim, id);
      if (!l || more <= 0) return false;
      const def = this.byId(id);
      l.remaining = def.amount;
      sim.cash += more;
      sim.updateForecast();
      sim.notify('loan', def.name + ' har utökats med ' + BM.formatMoney(more) + '. Skulden är åter ' + BM.formatMoney(def.amount) + ' och betalas av under ' + this.monthsLeft(l) + ' månader.');
      return true;
    },

    /** Löser hela lånet direkt, utan framtida ränta. */
    payOff(sim, id) {
      const l = this.active(sim, id);
      if (!l || sim.cash < l.remaining) return false;
      const sum = l.remaining;
      sim.loans.active = sim.loans.active.filter((a) => a !== l);
      sim.spend(sum);
      sim.updateForecast();
      sim.notify('loan', this.byId(id).name + ' är slutbetalt i förtid (' + BM.formatMoney(sum) + '). Låneplatsen är ledig igen.');
      return true;
    },

    /** Månadsskifte: bokför amorteringarna. Pengarna dras med månadens övriga utgifter. */
    settleMonth(sim) {
      for (const l of sim.loans.active) {
        const p = this.payment(l);
        l.remaining -= p.amort;
        l.paid += p.amort;
        l.interest += p.interest;
        if (l.remaining <= 0) sim.notify('loan', this.byId(l.type).name + ' är slutbetalt. Låneplatsen är ledig igen.');
      }
      sim.loans.active = sim.loans.active.filter((l) => l.remaining > 0);
    }
  };
})();
