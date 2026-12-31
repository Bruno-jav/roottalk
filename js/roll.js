// Topic roll: a reel of topics that spins fast, slows down and lands on one, like a lottery draw.
// Every topic is used once before any comes back; the order is kept in this browser.
{
  const KEY = 'roottalk.topics.v3';   // new key whenever the list changes, so used topics start fresh
  const ROLL_MS = 2500;

  // open questions first, then short topics; a short topic that repeats a question is left out
  const all = [], seen = new Set();
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  for (const src of [window.QUESTIONS || {}, window.TOPICS || {}])
    for (const [cat, list] of Object.entries(src))
      for (const t of list) { const k = norm(t); if (!seen.has(k)) { seen.add(k); all.push({ cat, t }); } }

  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.n === all.length && Array.isArray(d.order) && d.order.length === all.length) return d; } catch (e) { } return null; };
  const save = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { } };
  let deck = load() || { n: all.length, order: shuffle(all.map((_, i) => i)), at: 0 };

  // the next topic from the deck; a new shuffled deck starts once all have been used
  const next = () => {
    if (deck.at >= deck.order.length) {
      const last = deck.order[deck.order.length - 1];
      const order = shuffle(all.map((_, i) => i));
      if (order[0] === last) [order[0], order[1]] = [order[1], order[0]];
      deck = { n: all.length, order, at: 0 };
    }
    const id = deck.order[deck.at++];
    save(deck);
    return all[id];
  };

  const ease = (t) => 1 - Math.pow(1 - t, 4);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  class Roll {
    constructor(reel, track) {
      this.reel = reel; this.track = track; this.busy = false;
      this.fill([{ t: '' }, { t: '' }, { t: '' }]);
    }
    rowH() { return this.reel.clientHeight / 3; }
    fill(items) {
      this.track.replaceChildren(...items.map((it) => { const d = document.createElement('div'); d.className = 'row'; d.textContent = it.t; return d; }));
    }
    // Spin and land; resolves with the chosen topic.
    spin() {
      if (this.busy) return Promise.resolve(null);
      this.busy = true;
      const pick = next();
      const blur = [];
      const pool = all.filter((x) => x !== pick);
      for (let i = 0; i < 28; i++) blur.push(pool[Math.floor(Math.random() * pool.length)]);
      const prev = this.current ? [{ t: '' }, this.current] : [{ t: '' }, { t: '' }];
      const items = [...prev, ...blur, pick, { t: '' }];
      const target = items.length - 2;                // index of the chosen topic
      this.fill(items);
      const rows = [...this.track.children];
      const h = this.rowH();
      const from = 0, to = (target - 1) * h;            // chosen row ends in the middle
      const dur = calm.matches ? 600 : ROLL_MS;
      const t0 = performance.now();
      return new Promise((done) => {
        const step = (t) => {
          const k = Math.min(1, (t - t0) / dur);
          const y = from + (to - from) * ease(k);
          this.track.style.transform = `translate3d(0,${-y}px,0)`;
          const mid = Math.round(y / h) + 1;
          rows.forEach((r, i) => r.classList.toggle('on', i === mid));
          if (k < 1) requestAnimationFrame(step);
          else { this.busy = false; this.current = pick; done(pick); }
        };
        requestAnimationFrame(step);
      });
    }
  }

  window.Roll = Roll;
  window.topicCount = all.length;
}
