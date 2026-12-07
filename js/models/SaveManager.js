/* Borgmästaren – sparplatser i localStorage (max 3) samt .json-export/import (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});
  const C = BM.C;

  function bytesToB64(bytes) {
    let s = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(s);
  }
  function b64ToBytes(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  BM.SaveManager = {
    /** Kodar ett Uint8Array med RLE + base64 ("rle:"-prefix). */
    encodeU8(arr) {
      const out = [];
      let i = 0;
      while (i < arr.length) {
        const v = arr[i];
        let run = 1;
        while (i + run < arr.length && arr[i + run] === v && run < 255) run++;
        out.push(v, run);
        i += run;
      }
      return 'rle:' + bytesToB64(Uint8Array.from(out));
    },

    decodeU8(str, n) {
      if (typeof str !== 'string') throw new Error('Rutnätsdata saknas eller är skadad.');
      const out = new Uint8Array(n);
      if (str.indexOf('rle:') === 0) {
        const bytes = b64ToBytes(str.slice(4));
        let p = 0;
        for (let i = 0; i + 1 < bytes.length; i += 2) {
          const v = bytes[i];
          const run = bytes[i + 1];
          for (let k = 0; k < run && p < n; k++) out[p++] = v;
        }
        if (p !== n) throw new Error('Rutnätets storlek stämmer inte med kartstorleken.');
      } else {
        const bytes = b64ToBytes(str);
        if (bytes.length !== n) throw new Error('Rutnätets storlek stämmer inte med kartstorleken.');
        out.set(bytes);
      }
      return out;
    },

    readAll() {
      let store = null;
      try {
        const raw = localStorage.getItem(C.SAVE_KEY);
        if (raw) store = JSON.parse(raw);
      } catch (e) {
        store = null;
      }
      if (!store || !Array.isArray(store.slots)) store = { saveVersion: C.SAVE_VERSION, slots: [] };
      while (store.slots.length < C.MAX_SLOTS) store.slots.push(null);
      store.slots.length = C.MAX_SLOTS;
      return store;
    },

    writeAll(store) {
      try {
        localStorage.setItem(C.SAVE_KEY, JSON.stringify(store));
        return { ok: true };
      } catch (e) {
        return { ok: false, error: 'Kunde inte spara i webbläsarens lagring (localStorage är fullt eller blockerat). Exportera staden som .json för att inte förlora den.' };
      }
    },

    getSlots() {
      return this.readAll().slots;
    },

    firstFreeSlot() {
      const slots = this.getSlots();
      for (let i = 0; i < slots.length; i++) if (!slots[i]) return i;
      return -1;
    },

    usedCount() {
      return this.getSlots().filter(Boolean).length;
    },

    saveToSlot(index, data) {
      const store = this.readAll();
      data.slot = index;
      store.slots[index] = data;
      return this.writeAll(store);
    },

    loadSlot(index) {
      return this.getSlots()[index] || null;
    },

    deleteSlot(index) {
      const store = this.readAll();
      store.slots[index] = null;
      return this.writeAll(store);
    },

    summary(save) {
      const mt = BM.mapTypeById(save.city.mapType);
      return {
        name: save.city.name,
        mapName: mt.name,
        size: save.city.size,
        population: (save.stats && save.stats.population) || 0,
        cash: save.cash,
        dateLabel: C.MONTHS[save.date.month] + ', År ' + save.date.year,
        savedAt: new Date(save.timestamp).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })
      };
    },

    fileName(save) {
      const safe = (save.city.name || 'stad')
        .toLowerCase()
        .replace(/[åä]/g, 'a')
        .replace(/ö/g, 'o')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      return 'borgmastaren-' + (safe || 'stad') + '-ar' + save.date.year + '.json';
    },

    exportFile(save) {
      const copy = Object.assign({}, save);
      delete copy.slot;
      const blob = new Blob([JSON.stringify(copy, null, 1)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = this.fileName(save);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    },

    /** Validerar en sparfil. Returnerar { ok, error }. */
    validate(obj) {
      const fail = (msg) => ({ ok: false, error: msg });
      if (!obj || typeof obj !== 'object') return fail('Filen innehåller ingen giltig JSON-data.');
      if (obj.game !== C.GAME_ID) return fail('Filen är inte en sparfil från Borgmästaren.');
      if (typeof obj.saveVersion !== 'number') return fail('Sparfilen saknar versionsnummer.');
      if (obj.saveVersion > C.SAVE_VERSION) return fail('Sparfilen är från en nyare version av spelet (v' + obj.saveVersion + ') och kan inte läsas.');
      if (obj.saveVersion < 1) return fail('Okänd sparfilsversion.');
      const city = obj.city;
      if (!city || typeof city.name !== 'string') return fail('Stadens namn saknas.');
      if (!C.MAP_SIZES.some((s) => s.size === city.size) && C.LEGACY_SIZES.indexOf(city.size) < 0) return fail('Ogiltig kartstorlek i sparfilen.');
      if (!C.MAP_TYPES.some((m) => m.id === city.mapType)) return fail('Okänd karttyp i sparfilen.');
      if (typeof obj.cash !== 'number' || !isFinite(obj.cash)) return fail('Kassan i sparfilen är ogiltig.');
      if (!obj.date || typeof obj.date.month !== 'number' || typeof obj.date.year !== 'number') return fail('Speldatum saknas.');
      if (!Array.isArray(obj.sectors)) return fail('Marksektorer saknas.');
      if (!obj.grid) return fail('Kartans rutnät saknas.');
      if (!Array.isArray(obj.buildings)) return fail('Byggnadslistan saknas.');
      const n = city.size * city.size;
      try {
        for (const k of ['terrain', 'trees', 'road', 'powerLine', 'pipe']) this.decodeU8(obj.grid[k], n);
        if (obj.grid.farm) this.decodeU8(obj.grid.farm, n);
      } catch (e) {
        return fail(e.message);
      }
      // Största byggnadssidan i spelet (storarenan och hockeyarenan är 4×4). Ruiner har samma fotavtryck som huset som brann.
      let maxSide = 1;
      for (const id in BM.BUILDINGS) maxSide = Math.max(maxSide, BM.BUILDINGS[id].w, BM.BUILDINGS[id].h);
      const size = (v) => Number.isInteger(v) && v >= 1 && v <= maxSide;
      for (const b of obj.buildings) {
        if (!b || !BM.BUILDINGS[b.type]) return fail('Sparfilen innehåller en okänd byggnadstyp.');
        // Sammanslagna hus och ruiner har ett eget fotavtryck i sparfilen
        const def = BM.BUILDINGS[b.type];
        const own = (def.growable && b.merged) || def.id === 'ruin';
        const bw = own ? b.w : def.w;
        const bh = own ? b.h : def.h;
        if (!size(bw) || !size(bh) || (b.merged && bw * bh !== 2)) return fail('En byggnad i sparfilen har en ogiltig storlek.');
        if (!(b.x >= 0 && b.y >= 0) || b.x + bw > city.size || b.y + bh > city.size) return fail('En byggnad ligger utanför kartan.');
      }
      return { ok: true };
    },

    parseFile(file) {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          let obj;
          try {
            obj = JSON.parse(reader.result);
          } catch (e) {
            resolve({ ok: false, error: 'Filen kunde inte tolkas som JSON.' });
            return;
          }
          const v = this.validate(obj);
          resolve(v.ok ? { ok: true, data: obj } : v);
        };
        reader.onerror = () => resolve({ ok: false, error: 'Filen kunde inte läsas.' });
        reader.readAsText(file);
      });
    }
  };
})();
