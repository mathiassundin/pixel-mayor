/* Borgmästaren – notislogg / händelselogg (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  /**
   * Notistyper och deras ikon samt allvarlighetsgrad.
   * severity: 'info' | 'warn' | 'good'
   */
  BM.NOTIF_TYPES = {
    fire: { icon: 'fire', severity: 'warn', label: 'Brand' },
    leak: { icon: 'leak', severity: 'warn', label: 'Vattenläcka' },
    power: { icon: 'bolt_warn', severity: 'warn', label: 'El' },
    water: { icon: 'drop', severity: 'warn', label: 'Vatten' },
    crime: { icon: 'crime', severity: 'warn', label: 'Brottslighet' },
    garbage: { icon: 'trash', severity: 'warn', label: 'Sophämtning' },
    season: { icon: 'leaf', severity: 'info', label: 'Årstid' },
    snow: { icon: 'snow', severity: 'warn', label: 'Snö' },
    weather: { icon: 'cloud', severity: 'info', label: 'Väder' },
    health: { icon: 'health', severity: 'warn', label: 'Sjukvård' },
    resolved: { icon: 'check', severity: 'good', label: 'Åtgärdat' },
    school: { icon: 'school', severity: 'info', label: 'Skola' },
    economy: { icon: 'coin', severity: 'warn', label: 'Ekonomi' },
    milestone: { icon: 'star', severity: 'good', label: 'Milstolpe' },
    loan: { icon: 'money', severity: 'info', label: 'Lån' },
    upgrade: { icon: 'up_floor', severity: 'good', label: 'Påbyggnad' },
    farm: { icon: 'farm', severity: 'good', label: 'Jordbruk' },
    merge: { icon: 'layers', severity: 'good', label: 'Sammanslagning' },
    death: { icon: 'candle', severity: 'info', label: 'Dödsfall' },
    land: { icon: 'land', severity: 'good', label: 'Mark' },
    decision: { icon: 'gavel', severity: 'info', label: 'Beslut' },
    family: { icon: 'people', severity: 'good', label: 'Familj' },
    paper: { icon: 'paper', severity: 'info', label: 'Tidningen' },
    tourism: { icon: 'cat_tourism', severity: 'good', label: 'Turism' },
    venue: { icon: 'ticket', severity: 'good', label: 'Evenemang' },
    research: { icon: 'flask', severity: 'good', label: 'Forskning' },
    info: { icon: 'info', severity: 'info', label: 'Info' }
  };

  class NotificationLog {
    constructor() {
      this.items = [];
      this.nextId = 1;
      this.max = 120;
      this._listeners = [];
    }
    onAdd(cb) {
      this._listeners.push(cb);
    }
    add(n) {
      const item = {
        id: this.nextId++,
        type: n.type || 'info',
        icon: n.icon || (BM.NOTIF_TYPES[n.type] || BM.NOTIF_TYPES.info).icon,
        text: n.text,
        date: n.date || '',
        x: n.x != null ? n.x : null,
        y: n.y != null ? n.y : null,
        read: false,
        ts: Date.now()
      };
      this.items.unshift(item);
      if (this.items.length > this.max) this.items.length = this.max;
      for (const cb of this._listeners) cb(item);
      return item;
    }
    unreadCount() {
      let c = 0;
      for (const it of this.items) if (!it.read) c++;
      return c;
    }
    markAllRead() {
      for (const it of this.items) it.read = true;
    }
    markRead(id) {
      const it = this.items.find((i) => i.id === id);
      if (it) it.read = true;
    }
    clearRead() {
      this.items = this.items.filter((i) => !i.read);
    }
    serialize() {
      return this.items.slice(0, 60).map((i) => ({
        id: i.id,
        type: i.type,
        icon: i.icon,
        text: i.text,
        date: i.date,
        x: i.x,
        y: i.y,
        read: i.read,
        ts: i.ts
      }));
    }
    load(arr) {
      this.items = Array.isArray(arr) ? arr.filter((i) => i && typeof i.text === 'string').map((i) => Object.assign({}, i)) : [];
      this.nextId = this.items.reduce((m, i) => Math.max(m, i.id || 0), 0) + 1;
    }
  }

  BM.NotificationLog = NotificationLog;
})();
