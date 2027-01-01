// Topic roll: a reel of topics that spins fast, slows down and lands on one, like a lottery draw.
// Every topic is used once before any comes back; the order is kept in this browser.
{
  const KEY = 'roottalk.topics.v4';   // new key whenever the list changes, so used topics start fresh
  const ROLL_MS = 2500;

  // open questions first, then short topics; a short topic that repeats a question is left out
  const all = [], seen = new Set();
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  for (const src of [window.QUESTIONS || {}, window.TOPICS || {}])
    for (const [cat, list] of Object.entries(src))
      for (const t of list) { const k = norm(t); if (!seen.has(k)) { seen.add(k); all.push({ cat, t }); } }

  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Subjects to roll from. "Mixed" rolls from everything.
  const MIXED = 'Mixed';
  const LABELS = { Countries: 'Travel and places', Technology: 'Technology', 'Daily life': 'Daily life', 'Big questions': 'Big questions',
    Food: 'Food', Nature: 'Nature', Science: 'Science', History: 'History', Culture: 'Culture' };
  const ORDER = ['Big questions', 'Daily life', 'Countries', 'Food', 'Nature', 'Science', 'Technology', 'History', 'Culture'];
  const ids = { [MIXED]: all.map((_, i) => i) };
  for (const c of ORDER) ids[c] = all.map((x, i) => x.cat === c ? i : -1).filter((i) => i >= 0);
  const subjects = [{ key: MIXED, label: 'Mixed', count: all.length }, ...ORDER.map((c) => ({ key: c, label: LABELS[c] || c, count: ids[c].length }))];

  // One deck per subject: every topic in it is used once before any repeats. Kept in this browser.
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.n === all.length && d.decks) return d; } catch (e) { } return null; };
  const save = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { } };
  const store = load() || { n: all.length, decks: {}, subject: MIXED };
  if (!ids[store.subject]) store.subject = MIXED;

  const next = (subject) => {
    let deck = store.decks[subject];
    const pool = ids[subject];
    if (!deck || deck.at >= deck.order.length) {
      const last = deck ? deck.order[deck.order.length - 1] : -1;
      const order = shuffle(pool.slice());
      if (order.length > 1 && order[0] === last) [order[0], order[1]] = [order[1], order[0]];
      deck = store.decks[subject] = { order, at: 0 };
    }
    const id = deck.order[deck.at++];
    save(store);
    return all[id];
  };

  const ease = (t) => 1 - Math.pow(1 - t, 4);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  class Roll {
    constructor(reel, track) {
      this.reel = reel; this.track = track; this.busy = false;
      this.fill([{ t: '' }, { t: '' }, { t: '' }]);
    }
    get subject() { return store.subject; }
    set subject(k) { if (ids[k]) { store.subject = k; save(store); } }
    rowH() { return parseFloat(getComputedStyle(this.reel).getPropertyValue('--row')) || this.reel.clientHeight / 3; }
    fill(items) {
      this.track.replaceChildren(...items.map((it) => { const d = document.createElement('div'); d.className = 'row'; d.textContent = it.t; return d; }));
    }
    // Spin and land; resolves with the chosen topic.
    spin() {
      if (this.busy) return Promise.resolve(null);
      this.busy = true;
      const pick = next(store.subject);
      const blur = [];
      const pool = ids[store.subject].map((i) => all[i]).filter((x) => x !== pick);
      for (let i = 0; i < 28; i++) blur.push(pool[Math.floor(Math.random() * pool.length)]);
      const prev = this.current ? [{ t: '' }, this.current] : [{ t: '' }, { t: '' }];
      const items = [...prev, ...blur, pick, { t: '' }];
      const target = items.length - 2;                // index of the chosen topic
      this.fill(items);
      const rows = [...this.track.children];
      const h = this.rowH();
      const off = (this.reel.clientHeight - h) / 2;      // chosen row ends in the middle
      const from = h - off, to = target * h - off;
      const dur = calm.matches ? 600 : ROLL_MS;
      const t0 = performance.now();
      return new Promise((done) => {
        const step = (t) => {
          const k = Math.min(1, (t - t0) / dur);
          const y = from + (to - from) * ease(k);
          this.track.style.transform = `translate3d(0,${-y}px,0)`;
          const mid = Math.round((y + off) / h);
          rows.forEach((r, i) => r.classList.toggle('on', i === mid));
          if (k < 1) requestAnimationFrame(step);
          else { this.busy = false; this.current = pick; done(pick); }
        };
        requestAnimationFrame(step);
      });
    }
  }

  Roll.subjects = subjects;
  Roll.label = (k) => (subjects.find((x) => x.key === k) || subjects[0]).label;
  window.Roll = Roll;
  window.topicCount = all.length;
}
