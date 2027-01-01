// The page: hill, topic roll, speaking session and summary.
// #test shows the step 1 growth slider. #sim pretends to speak, for trying the page where the mic can't be used.
{
  const $ = (id) => document.getElementById(id);
  const canvas = $('hill'), status = $('status'), panel = $('panel'), bar = $('bar'), slider = $('grow');
  const pct = $('pct'), count = $('count'), play = $('play'), icon = $('playIcon');
  const cat = $('cat'), topic = $('topic'), soon = $('soon');
  const said = $('said'), dot = $('dot'), heard = $('heard'), time = $('time');
  const FULL_SECONDS = 45;
  const SIM = location.hash === '#sim';
  let hill, roll, forest, listener, playing = false, last = 0, current = null;

  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const tuck = $('tuck');
  const setTucked = (on) => { panel.classList.toggle('tucked', on); tuck.setAttribute('aria-expanded', String(!on)); tuck.setAttribute('aria-label', on ? 'Show the card' : 'Hide the card to see the hill'); };
  const setState = (s) => { panel.dataset.state = s; if (s !== 'speaking') setTucked(false); };
  tuck.addEventListener('click', () => setTucked(!panel.classList.contains('tucked')));
  canvas.addEventListener('click', () => { if (!panel.hidden) setTucked(!panel.classList.contains('tucked')); });

  // ---- topic roll ----
  const doRoll = async () => {
    soon.textContent = '';
    setState('rolling');
    const pick = await roll.spin();
    if (!pick) return;
    current = pick;
    cat.textContent = Roll.label(pick.cat);
    topic.textContent = 'Your topic: ' + pick.t;
    setState('landed');
    $('start').focus({ preventScroll: true });
  };
  $('give').addEventListener('click', doRoll);

  // ---- subject picker ----
  const subjBtn = $('subject'), sheet = $('sheet'), subjName = $('subjName');
  const openSheet = (on) => {
    sheet.hidden = !on; subjBtn.setAttribute('aria-expanded', String(on)); panel.classList.toggle('picking', on);
    if (on) (sheet.querySelector('[aria-selected=true]') || sheet.firstElementChild).focus({ preventScroll: true });
  };
  const drawSheet = () => {
    subjName.textContent = Roll.label(roll.subject);
    sheet.replaceChildren(...Roll.subjects.map((s) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(s.key === roll.subject));
      const dot = document.createElement('i'), name = document.createElement('span'), n = document.createElement('small');
      name.textContent = s.label; n.textContent = s.count;
      b.append(dot, name, n);
      b.addEventListener('click', () => {
        roll.subject = s.key; drawSheet(); openSheet(false);
        if (panel.dataset.state === 'landed') { setState('idle'); soon.textContent = ''; }
        subjBtn.focus({ preventScroll: true });
      });
      return b;
    }));
  };
  subjBtn.addEventListener('click', () => openSheet(sheet.hidden));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) { openSheet(false); subjBtn.focus(); } });
  $('again').addEventListener('click', doRoll);

  // ---- speaking session ----
  let sess = null, wake = null;
  const NOTICES = {
    denied: 'Microphone access is off, so I can\'t hear you. Allow the microphone for this site in your browser settings, then tap Start speaking again.',
    nomic: 'No microphone was found. Connect one, or try on your phone.',
    nomedia: 'This browser can\'t use the microphone. Try Chrome or Safari.',
    other: 'The microphone couldn\'t start. Close other apps using it and try again.',
    nowords: 'Live words aren\'t available here, so I\'m following your voice level instead. Trees still grow and pauses still count.',
    loading: 'Getting the speech engine ready. The first time it downloads about 45 MB, so it can take a minute. Trees grow while you talk.',
    ready: '',
    webview: 'Tip: this looks like an app\'s built-in browser, which often can\'t hear you. For speech, open this page in Chrome.'
  };

  const startSpeaking = async () => {
    soon.textContent = '';
    $('ask').textContent = current ? current.t : '';
    said.textContent = '';
    time.textContent = '0:00';
    heard.textContent = 'Starting the mic';
    setState('asking');
    listener = new Listener({
      onWords: (t) => { said.textContent = t.split(' ').slice(-40).join(' '); },
      onNotice: (w, reason) => {
        if (w === 'denied') { endSession(true); soon.textContent = NOTICES.denied + (listener && listener.webview ? ' ' + NOTICES.webview : ''); }
        else if (w in NOTICES) soon.textContent = NOTICES[w] + (reason && NOTICES[w] ? ` (${reason})` : '');
        else soon.textContent = NOTICES.other;
      }
    });
    try {
      const mode = await listener.start(SIM);
      if (mode === 'sim') soon.textContent = 'Pretend speech, for trying the page.';
    } catch (why) {
      setState('landed');
      soon.textContent = NOTICES[why] || NOTICES.other;
      return;
    }
    try { wake = await navigator.wakeLock?.request('screen'); } catch (e) { wake = null; }
    const now = performance.now();
    sess = { pauses: [], t0: now, last: now, spoke: 0, quietSince: now, started: false, longest: 0, grownAtStart: forest.grownCount(), saved: now };
    setState('speaking');
    requestAnimationFrame(sessionTick);
  };

  const DEBUG = location.hash.includes('debug');
  let dbg = null;
  const showDebug = () => {
    if (!DEBUG || !listener) return;
    if (!dbg) { dbg = document.createElement('pre'); dbg.style.cssText = 'position:fixed;left:8px;top:8px;right:8px;z-index:99;margin:0;padding:8px;font:11px/1.35 monospace;background:rgba(255,255,255,.88);color:#1f3a1c;border-radius:8px;white-space:pre-wrap;pointer-events:none'; document.body.appendChild(dbg); }
    const L = listener, ua = navigator.userAgent;
    dbg.textContent = [
      'v9  speech api: ' + (window.SpeechRecognition ? 'yes' : window.webkitSpeechRecognition ? 'webkit' : 'no') + '   app browser: ' + (L.webview ? 'yes' : 'no'),
      'mode: ' + L.mode + '   hearing: ' + (L.audioOk ? 'yes' : 'no') + '   level: ' + (L.level || 0).toFixed(3) + '   sound engine: ' + (L.ctx ? L.ctx.state : L.meter ? L.meter.ctx.state : 'none'),
      'words: ' + L.words(),
      ...L.log,
      ua.replace(/\) .*?(Chrome\/[\d.]+).*/, ') $1')
    ].join('\n');
  };

  const sessionTick = (now) => {
    if (!sess) return;
    showDebug();
    const dt = Math.min(0.1, (now - sess.last) / 1000); sess.last = now;
    const speaking = listener.speaking(now);
    if (speaking) {
      if (sess.started) {
        const gap = (now - sess.quietSince) / 1000;
        sess.longest = Math.max(sess.longest, gap);
        if (gap >= 2) sess.pauses.push(gap);
      }
      sess.started = true; sess.quietSince = now; sess.spoke += dt;
    }
    const quiet = (now - sess.quietSince) / 1000;
    forest.step(dt, speaking, sess.started ? quiet : 0);
    time.textContent = mmss(sess.spoke);
    const drying = sess.started && !speaking && quiet > 5;
    dot.className = speaking ? 'on' : drying ? 'dry' : '';
    heard.textContent = speaking ? 'Listening' : !sess.started ? 'Start whenever you\'re ready' : drying ? 'Keep talking, the plants are drying' : 'Paused ' + Math.floor(quiet) + 's';
    if (now - sess.saved > 2000) { forest.save(); sess.saved = now; }
    requestAnimationFrame(sessionTick);
  };

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const drawFeedback = (s) => {
    const fb = $('fb');
    fb.textContent = '';
    if (!window.Assess) return;
    const items = Assess.review({ text: listener.text(), spoke: s.spoke, pauses: s.pauses, mode: listener.mode });
    fb.innerHTML = items.map((it) => `<details><summary>${esc(it.area)}<span class="${it.level === 'Good' ? 'good' : ''}">${esc(it.level)}</span></summary><p>${esc(it.note)}</p></details>`).join('');
  };

  const endSession = (silent) => {
    if (!sess) { if (listener) listener.stop(); return; }
    listener.stop();
    const s = sess; sess = null;
    try { wake && wake.release(); } catch (e) { } wake = null;
    forest.save();
    if (silent) { setState('landed'); return; }
    $('sTime').textContent = mmss(s.spoke);
    $('sWords').textContent = listener.mode === 'level' ? '–' : String(listener.words());
    $('sPause').textContent = Math.round(s.longest) + 's';
    $('sTrees').textContent = String(Math.max(0, forest.grownCount() - s.grownAtStart));
    drawFeedback(s);
    soon.textContent = '';
    setState('summary');
  };

  $('start').addEventListener('click', startSpeaking);
  $('finish').addEventListener('click', () => endSession(false));
  $('done').addEventListener('click', () => { setState('idle'); soon.textContent = ''; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && forest) forest.save(); });

  // ---- step 1 test slider ----
  const show = () => {
    const v = hill.p * 100;
    slider.value = v.toFixed(1);
    slider.style.setProperty('--v', v + '%');
    pct.textContent = Math.round(v) + '%';
    count.textContent = `${hill.grownCount()} of ${hill.count} plants`;
  };
  const setPlaying = (on) => {
    playing = on;
    icon.setAttribute('d', on ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5.5v13l10.5-6.5z');
    play.setAttribute('aria-label', on ? 'Pause growth' : 'Play growth');
    if (on) { last = performance.now(); requestAnimationFrame(tick); }
  };
  const tick = (t) => {
    if (!playing) return;
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    hill.setProgress(hill.p + dt / FULL_SECONDS);
    show();
    if (hill.p >= 1) { setPlaying(false); return; }
    requestAnimationFrame(tick);
  };
  slider.addEventListener('input', () => {
    if (playing) setPlaying(false);
    hill.setProgress(slider.value / 100);
    show();
  });
  play.addEventListener('click', () => {
    if (!playing && hill.p >= 1) { hill.setProgress(0); show(); }
    setPlaying(!playing);
  });
  addEventListener('resize', () => hill && hill.resize());

  const boot = async () => {
    try {
      roll = new Roll($('reel'), $('track'));
      drawSheet();
      hill = new Hill(canvas);
      await hill.load('assets/');
      status.classList.add('gone');
      if (location.hash === '#test' || location.hash === '#check') {
        show(); bar.hidden = false;
      } else {
        forest = new Forest(hill);     // your saved forest, or the bare hill the first time
        panel.hidden = false;
        setTimeout(() => Listener.preload && Listener.preload(), 1500);
      }
      if (location.hash === '#check') {
        const r = hill.check();
        status.classList.remove('gone');
        status.textContent = `At 100%: ${r.atFull.pixelsOff} of ${r.atFull.pixels} pixels differ from the forest picture (largest ${r.atFull.maxDiff}). ` +
          `At 0%: ${r.atStart.pixelsOff} differ from the bare hill (largest ${r.atStart.maxDiff}).`;
        hill.invalidate();
      }
    } catch (e) {
      status.textContent = e.message || 'The hill could not load.';
    }
  };
  boot();
}
