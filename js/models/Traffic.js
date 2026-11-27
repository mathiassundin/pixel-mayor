/* Borgmästaren – enkel trafikmodell: bilar som kör längs vägnätet (Model) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  const DIRS = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
  ];

  const SNOW_SLOW = [1, 0.7, 0.5, 0.36];

  class Traffic {
    constructor() {
      this.cars = [];
      this.roadList = [];
      this._recount = 0;
      this._spawn = 0;
      this.rnd = BM.RNG(99);
    }

    reset() {
      this.cars.length = 0;
      this.roadList.length = 0;
      this._recount = 0;
    }

    _refresh(world) {
      this.roadList.length = 0;
      for (let i = 0; i < world.n; i++) if (world.road[i]) this.roadList.push(i);
    }

    _chooseDir(world, car, avoidReverse) {
      const opts = [];
      for (let d = 0; d < 4; d++) {
        if (avoidReverse && d === (car.dir + 2) % 4) continue;
        const [dx, dy] = DIRS[d];
        if (world.hasRoad(car.x + dx, car.y + dy)) opts.push(d);
      }
      if (!opts.length) {
        const rev = (car.dir + 2) % 4;
        const [dx, dy] = DIRS[rev];
        if (world.hasRoad(car.x + dx, car.y + dy)) return rev;
        return -1;
      }
      // Föredra att fortsätta rakt fram
      if (opts.indexOf(car.dir) >= 0 && this.rnd() < 0.6) return car.dir;
      return opts[Math.floor(this.rnd() * opts.length)];
    }

    /**
     * @param {number} dt spelsekunder (0 vid paus)
     * @param {number} realDt verkliga sekunder (för uppräkning)
     */
    update(dt, realDt, world, population, transitShare) {
      this._recount -= realDt;
      if (this._recount <= 0) {
        this._refresh(world);
        this._recount = 1.5;
      }
      const roads = this.roadList.length;
      // Bussarna ersätter en del av bilresorna
      const carShare = 1 - 0.45 * Math.min(1, transitShare || 0);
      // Bilar kör först när det bor folk i staden – tomma vägar förblir tomma
      const target = roads < 2 || population <= 0 ? 0 : Math.max(1, Math.round(Math.min(160, Math.floor(roads / 4), 1 + Math.floor(population / 14)) * carShare));
      if (dt > 0) {
        this._spawn -= dt;
        if (this.cars.length < target && this._spawn <= 0 && roads) {
          const k = this.roadList[Math.floor(this.rnd() * roads)];
          const car = {
            x: k % world.size,
            y: Math.floor(k / world.size),
            dir: Math.floor(this.rnd() * 4),
            t: 0,
            color: Math.floor(this.rnd() * 6),
            speed: 0.9 + this.rnd() * 0.6
          };
          car.dir = this._chooseDir(world, car, false);
          if (car.dir >= 0) this.cars.push(car);
          this._spawn = 0.25;
        }
        if (target === 0) this.cars.length = 0;
        else if (this.cars.length > target + 4) this.cars.length = target;
      }
      for (let i = this.cars.length - 1; i >= 0; i--) {
        const c = this.cars[i];
        if (!world.hasRoad(c.x, c.y)) {
          this.cars.splice(i, 1);
          continue;
        }
        if (dt <= 0) continue;
        // Vägar som underhålls av en driftdepå ger snabbare trafik
        const k = world.idx(c.x, c.y);
        const maint = world.roadMaint && world.roadMaint[k];
        // Oplogad snö sänker trafikhastigheten
        const snow = world.roadSnow ? world.roadSnow[k] : 0;
        c.t += dt * c.speed * (maint ? 1.3 : 1) * SNOW_SLOW[snow];
        while (c.t >= 1) {
          c.t -= 1;
          const [dx, dy] = DIRS[c.dir];
          c.x += dx;
          c.y += dy;
          if (!world.hasRoad(c.x, c.y)) {
            c.dead = true;
            break;
          }
          const nd = this._chooseDir(world, c, true);
          if (nd < 0) {
            c.dead = true;
            break;
          }
          c.dir = nd;
        }
        if (c.dead) {
          this.cars.splice(i, 1);
          continue;
        }
        // Kontrollera att nästa ruta fortfarande har väg
        const [dx, dy] = DIRS[c.dir];
        if (!world.hasRoad(c.x + dx, c.y + dy)) {
          const nd = this._chooseDir(world, c, false);
          if (nd < 0) this.cars.splice(i, 1);
          else c.dir = nd;
        }
      }
    }

    /** Position i rutkoordinater (flyttal) med körfältsförskjutning. */
    position(c) {
      const [dx, dy] = DIRS[c.dir];
      const off = 0.14;
      return {
        fx: c.x + 0.5 + dx * c.t + -dy * off,
        fy: c.y + 0.5 + dy * c.t + dx * off
      };
    }
  }

  Traffic.DIRS = DIRS;
  BM.Traffic = Traffic;
})();
