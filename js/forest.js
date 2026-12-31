// The forest you have grown, kept in this browser.
// Plants grow in the hill's own order; about 20 seconds of speaking grows one.
// After 5 seconds of silence, grown plants dry and brown one by one; speaking turns them green again.
// Days you miss dry a few plants a little.
{
  const KEY = 'roottalk.forest.v1';
  const SECONDS_PER_PLANT = 20;
  const QUIET_BEFORE_DRYING = 5;     // seconds of silence before plants start to dry
  const DRY_SECONDS = 5;             // one plant takes this long to turn fully brown
  const GREEN_SECONDS = 3;           // speaking turns a dry plant green again in this time
  const MAX_DRY = 0.9;

  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dayNum = (s) => { const [y, m, d] = s.split('-').map(Number); return Math.round(new Date(y, m - 1, d).getTime() / 864e5); };

  class Forest {
    constructor(hill) {
      this.hill = hill;
      const pl = hill.plants;
      this.n = pl.length;
      this.span = hill.span;
      // growth order: indices into the hill's plants, by their start on the hill's schedule
      this.order = pl.map((p, i) => i).sort((a, b) => pl[a].start - pl[b].start);
      this.grow = new Float32Array(this.n);   // by growth order
      this.dry = new Float32Array(this.n);
      this.days = {}; this.totalSec = 0; this.lastDay = null;
      this.load();
      this.missedDays();
      this.apply();
    }

    load() {
      try {
        const d = JSON.parse(localStorage.getItem(KEY));
        if (!d || d.n !== this.n) return;
        d.grow.forEach((v, i) => this.grow[i] = v);
        d.dry.forEach((v, i) => this.dry[i] = v);
        this.days = d.days || {}; this.totalSec = d.totalSec || 0; this.lastDay = d.lastDay || null;
      } catch (e) { /* nothing saved, or storage is off: start with the bare hill */ }
    }
    save() {
      try {
        localStorage.setItem(KEY, JSON.stringify({ n: this.n, grow: Array.from(this.grow, v => +v.toFixed(4)), dry: Array.from(this.dry, v => +v.toFixed(3)),
          days: this.days, totalSec: Math.round(this.totalSec), lastDay: this.lastDay }));
      } catch (e) { }
    }

    // each day missed since you last spoke dries a few grown plants a little
    missedDays() {
      if (!this.lastDay) return;
      const missed = Math.min(7, dayNum(today()) - dayNum(this.lastDay) - 1);
      if (missed <= 0) return;
      const grown = []; for (let k = 0; k < this.n; k++) if (this.grow[k] >= 1) grown.push(k);
      for (let d = 0; d < missed; d++) {
        for (let j = 0; j < 4 && grown.length; j++) {
          const k = grown[Math.floor(Math.random() * grown.length)];
          this.dry[k] = Math.min(MAX_DRY, this.dry[k] + 0.35);
        }
      }
      this.lastDay = today();   // counted once
      this.save();
    }

    grownCount() { let c = 0; for (let k = 0; k < this.n; k++) if (this.grow[k] >= 1) c++; return c; }
    dryCount() { let c = 0; for (let k = 0; k < this.n; k++) if (this.dry[k] > 0.05) c++; return c; }

    // where the hill's ground should be: follows the plant now growing
    groundProgress() {
      const pl = this.hill.plants;
      let k = 0; while (k < this.n && this.grow[k] >= 1) k++;
      if (k >= this.n) return 1;
      return Math.min(1, pl[this.order[k]].start + this.span * this.grow[k]);
    }

    // one frame of a speaking session
    step(dt, speaking, quietFor) {
      if (speaking) {
        let k = 0; while (k < this.n && this.grow[k] >= 1) k++;
        if (k < this.n) this.grow[k] = Math.min(1, this.grow[k] + dt / SECONDS_PER_PLANT);
        for (let j = 0; j < this.n; j++) if (this.dry[j] > 0) this.dry[j] = Math.max(0, this.dry[j] - dt / GREEN_SECONDS);
        this.totalSec += dt;
        const t = today(); this.days[t] = (this.days[t] || 0) + dt; this.lastDay = t;
      } else if (quietFor > QUIET_BEFORE_DRYING) {
        // the most recently grown plant that is still green dries first
        for (let k = this.n - 1; k >= 0; k--) {
          if (this.grow[k] >= 1 && this.dry[k] < MAX_DRY - 0.001) { this.dry[k] = Math.min(MAX_DRY, this.dry[k] + dt / DRY_SECONDS); break; }
        }
      }
      this.apply();
    }

    apply() {
      const h = this.hill;
      for (let k = 0; k < this.n; k++) {
        const i = this.order[k];
        h.state[i * 2] = this.grow[k]; h.state[i * 2 + 1] = this.dry[k];
      }
      h.p = this.groundProgress();
      h.invalidate();
    }
  }

  Forest.SECONDS_PER_PLANT = SECONDS_PER_PLANT;
  window.Forest = Forest;
}
