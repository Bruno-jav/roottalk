// Listening while you speak. Three ways, best first:
//  'speech' : the browser's own speech recognition, in English (live words). No API key, no server of ours.
//  'offline': a free speech engine that runs inside the page (Vosk, English model in assets/speech),
//             used where the browser's own recognition can't hear; downloaded once (about 45 MB).
//  'level'  : while that engine loads, or if it can't run, the mic volume tells when you are speaking.
//  'sim'    : pretend speech, for trying the page where the mic can't be used (add #sim to the address).
// The page asks listener.speaking(now) every frame; words arrive through onWords(text).
{
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ANDROID = /Android/i.test(navigator.userAgent);
  const WEBVIEW = ANDROID && /; wv\)/.test(navigator.userAgent);   // an app's built-in browser
  const FLAG = 'roottalk.ears';     // 'offline' once this device's own recognition has failed to hear
  const deviceNeedsOffline = () => { try { return localStorage.getItem(FLAG) === 'offline'; } catch (e) { return false; } };
  const markOffline = () => { try { localStorage.setItem(FLAG, 'offline'); } catch (e) { } };

  // the offline engine and its English model, loaded once per page
  let modelPromise = null;
  const loadScript = (src) => new Promise((ok, bad) => {
    if (window.Vosk) return ok();
    const el = document.createElement('script'); el.src = src; el.onload = () => ok(); el.onerror = () => bad('script'); document.head.appendChild(el);
  });
  const loadModel = () => {
    if (!modelPromise) {
      const base = new URL('assets/speech/', document.baseURI).href;
      modelPromise = loadScript(base + 'vosk.js?v=1')
        .then(() => window.Vosk.createModel(base + 'en-model.tar.gz'))
        .catch((e) => { modelPromise = null; throw e; });
    }
    return modelPromise;
  };

  class Listener {
    constructor({ onWords, onNotice }) {
      this.onWords = onWords || (() => {});
      this.onNotice = onNotice || (() => {});
      this.running = false;
      this.mode = null;
      this.heardAt = -1e9;      // last moment speech was detected
      this.inSpeech = false;
      this.finals = '';
      this.current = '';
      this.level = 0;
      this.webview = WEBVIEW;
      this.log = [];
    }

    static why(e) {
      const n = e && (e.name || e.error || '');
      if (/NotAllowed|not-allowed|service-not-allowed|Security/i.test(n))
        return 'denied';
      if (/NotFound|audio-capture|Overconstrained/i.test(n)) return 'nomic';
      return 'other';
    }

    // Resolves once listening has started; rejects with 'denied', 'nomic' or 'nomedia'.
    // Call it straight from the tap: phones only let sound start inside a tap.
    async start(simulate) {
      this.running = true; this.finals = ''; this.current = ''; this.heardAt = -1e9; this.audioOk = false;
      if (simulate) { this.mode = 'sim'; this.startSim(); return this.mode; }
      // the volume meter's sound engine is made now, inside the tap, or phones keep it silent
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { try { this.ctx = new AC(); this.ctx.resume().catch(() => {}); } catch (e) { this.ctx = null; } }
      // on Android keep it paused while the recogniser runs, so it can't hold the phone's audio
      if (this.ctx && ANDROID && SR) this.ctx.suspend().catch(() => {});
      if (WEBVIEW) this.onNotice('webview');
      const forceOffline = /[?&#]ears=offline/.test(location.href);
      if ((!SR || deviceNeedsOffline() || forceOffline) && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.WebAssembly) {
        this.note('offline engine' + (SR ? ' (this device\'s own speech failed before)' : ''));
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
        catch (e) { this.running = false; throw Listener.why(e); }
        this.mode = 'level';
        this.startLevel(stream);
        this.startOffline();
        return this.mode;
      }
      if (SR && ANDROID) {
        // Android's recogniser says "not-allowed" unless the site already has the mic,
        // so ask for it first (this shows Chrome's prompt), free it, then start the recogniser.
        let granted = false;
        try { granted = (await navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch (e) { }
        this.note('mic permission: ' + (granted ? 'granted' : 'asking'));
        if (!granted && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); }
          catch (e) { this.running = false; throw Listener.why(e); }
        }
        this.mode = 'speech';
        this.retried = false;
        this.startSpeech();
        // if it never starts hearing, follow the voice level instead
        this.watch = setTimeout(() => { if (this.running && this.mode === 'speech' && !this.audioOk) this.toLevel('no-audio'); }, 8000);
        return this.mode;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!SR) throw 'nomedia';
        this.mode = 'speech'; this.startSpeech(); return this.mode;
      }
      let stream = null;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (e) { this.running = false; throw Listener.why(e); }
      this.startLevel(stream);
      if (SR) {
        this.mode = 'speech'; this.startSpeech();
        this.watch = setTimeout(() => { if (this.running && this.mode === 'speech' && !this.audioOk) this.toLevel('no-audio'); }, 8000);
      } else this.mode = 'level';
      return this.mode;
    }

    // recognition can't be used here: keep going on the voice level
    toLevel(reason) {
      this.note('to level: ' + reason);
      // the browser's own recognition can't hear on this device: use the offline engine here from now on
      if (!WEBVIEW && /no-audio|not-allowed|network|service-not-allowed|language-not-supported|start-failed|audio-capture/.test(reason)) markOffline();
      if (this.ctx) this.ctx.resume().catch(() => {});
      if (this.rec) { const r = this.rec; this.rec = null; try { r.onend = null; r.abort(); } catch (e) { } }
      this.inSpeech = false;
      this.mode = 'level';
      if (this.meter) { this.startOffline(); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { this.onNotice('nomedia'); return; }
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
        .then((st) => { if (!this.running) { st.getTracks().forEach(t => t.stop()); return; } this.startLevel(st); this.startOffline(); })
        .catch((e) => this.onNotice(Listener.why(e)));
    }

    note(m) { this.log.push(((performance.now() / 1000) % 1000).toFixed(1) + ' ' + m); if (this.log.length > 14) this.log.shift(); }

    startSpeech() {
      this.note('speech start');
      const rec = new SR();
      // use a widely supported English; local variants like en-SG can leave phones silent
      const nav = (navigator.language || '').replace('_', '-');
      const forced = new URLSearchParams(location.search).get('lang');
      const lang = forced || (/^en-(US|GB|IN|AU|CA)$/i.test(nav) ? nav : 'en-US');
      this.note('lang ' + lang + (nav && nav !== lang ? ' (phone says ' + nav + ')' : ''));
      rec.lang = lang; rec.continuous = !ANDROID; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onaudiostart = () => { this.audioOk = true; this.note('audio on'); };
      rec.onstart = () => this.note('rec started');
      rec.onsoundstart = () => { this.audioOk = true; this.note('sound heard'); };
      rec.onspeechstart = () => { this.audioOk = true; this.inSpeech = true; this.heardAt = performance.now(); };
      rec.onspeechend = () => { this.inSpeech = false; };
      rec.onresult = (ev) => {
        this.audioOk = true;
        if (!this.current) this.note('words');
        this.heardAt = performance.now();
        // rebuild this round's text from all its results; some phones repeat earlier words in each result
        const parts = [];
        for (let i = 0; i < ev.results.length; i++) {
          const t = ev.results[i][0].transcript.trim();
          if (!t) continue;
          const prev = parts[parts.length - 1];
          if (prev && t.toLowerCase().startsWith(prev.toLowerCase())) parts[parts.length - 1] = t;
          else parts.push(t);
        }
        this.current = parts.join(' ');
        this.onWords(this.text());
      };
      rec.onerror = (ev) => {
        this.note('error ' + ev.error);
        if (ev.error === 'no-speech' || ev.error === 'aborted') return;
        if (ev.error === 'not-allowed' && !this.audioOk && ANDROID && !this.retried && !WEBVIEW) {
          // the first try can be refused while the mic is still being released: try once more
          this.retried = true;
          if (this.rec === rec) this.rec = null;
          try { rec.onend = null; rec.abort(); } catch (e) { }
          setTimeout(() => { if (this.running && this.mode === 'speech') this.startSpeech(); }, 600);
          return;
        }
        if (ev.error === 'not-allowed' && !this.audioOk) {
          // refused: the person said no, or this browser doesn't allow speech here
          if (this.rec === rec) { this.rec = null; }
          try { rec.onend = null; rec.abort(); } catch (e) { }
          if (WEBVIEW) { this.stop(); this.onNotice('denied'); return; }
          this.toLevel('not-allowed');
          return;
        }
        this.toLevel(ev.error || 'error');
      };
      rec.onend = () => {
        this.note('rec ended');
        // phones stop the recogniser after each phrase or quiet moment: keep the words and start again
        if (this.running && this.rec === rec) {
          if (this.current) { this.finals += ' ' + this.current; this.current = ''; }
          setTimeout(() => { if (this.running && this.rec === rec) { try { rec.start(); } catch (e) { } } }, 120);
        }
      };
      this.rec = rec;
      try { rec.start(); } catch (e) { this.toLevel('start-failed'); }
    }

    // words from the offline engine, fed from the same mic stream as the volume meter
    startOffline() {
      if (!this.meter || this.offline || !window.WebAssembly) { if (!window.WebAssembly) this.onNotice('nowords'); return; }
      this.onNotice('loading');
      this.note('loading offline engine');
      const t0 = performance.now();
      loadModel().then((model) => {
        if (!this.running || !this.meter) return;
        const { ctx, src } = this.meter;
        const rec = new model.KaldiRecognizer(ctx.sampleRate);
        rec.on('result', (m) => {
          const t = (m.result && m.result.text || '').trim();
          if (!t) return;
          this.finals += ' ' + t; this.current = ''; this.heardAt = performance.now();
          this.onWords(this.text());
        });
        rec.on('partialresult', (m) => {
          const p = (m.result && m.result.partial || '').trim();
          if (!p || p === this.current) return;
          if (!this.current) this.note('words');
          this.current = p; this.heardAt = performance.now();
          this.onWords(this.text());
        });
        const node = ctx.createScriptProcessor(4096, 1, 1);
        node.onaudioprocess = (e) => { if (this.offline) { try { rec.acceptWaveform(e.inputBuffer); } catch (err) { } } };
        src.connect(node); node.connect(ctx.destination);     // the node outputs silence; this keeps it running
        this.offline = { rec, node };
        this.mode = 'offline';
        this.note('offline engine ready in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s');
        this.onNotice('ready');
      }).catch((e) => {
        this.note('offline engine failed: ' + e);
        if (this.running) this.onNotice('nowords', 'offline-failed');
      });
    }

    startLevel(stream) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!stream) return;
      const ctx = this.ctx || (AC && new AC());
      if (!ctx) return;
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser(); an.fftSize = 1024;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      let floor = 0.01, smooth = 0, above = -1e9;
      const loop = () => {
        if (!this.running || !this.meter) return;
        an.getFloatTimeDomainData(buf);
        let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        const rms = Math.sqrt(s / buf.length);
        smooth = smooth * 0.8 + rms * 0.2;
        // the quiet level of the room, learned as you go
        floor = smooth < floor ? floor * 0.9 + smooth * 0.1 : floor + (smooth - floor) * 0.0008;
        const now = performance.now();
        if (smooth > Math.max(floor * 2.6, 0.012)) above = now;
        this.level = smooth;
        this.levelVoice = now - above < 350;    // short hold, so gaps between words don't count
        if (this.levelVoice && this.mode === 'level') this.heardAt = now;
        this.meterRaf = requestAnimationFrame(loop);
      };
      this.meter = { ctx, stream, src };
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      loop();
    }

    startSim() {
      const words = 'I think this is a good question because when I look back at my own life there were many small moments that taught me something about people and about myself'.split(' ');
      let i = 0, t0 = performance.now();
      this.simTimer = setInterval(() => {
        const s = (performance.now() - t0) / 1000;
        const talking = (s % 17) < 10;            // 10 seconds speaking, 7 seconds quiet
        if (talking) { this.heardAt = performance.now(); this.finals += ' ' + words[i++ % words.length]; this.onWords(this.text()); }
      }, 380);
    }

    // Is the person speaking right now?
    speaking(now) {
      if (!this.running) return false;
      if (this.mode === 'speech') return this.inSpeech && now - this.heardAt < 1500 || now - this.heardAt < 900 || (!!this.levelVoice && (now - this.heardAt < 4000 || !this.audioOk));
      if (this.mode === 'level') return !!this.levelVoice;
      if (this.mode === 'offline') return !!this.levelVoice || now - this.heardAt < 900;
      return now - this.heardAt < 700;
    }

    text() { return (this.finals + ' ' + (this.current || '')).replace(/\s+/g, ' ').trim(); }
    words() { const t = this.text(); return t ? t.split(' ').length : 0; }

    stop() {
      this.running = false;
      if (this.rec) { const r = this.rec; this.rec = null; try { r.onend = null; r.stop(); } catch (e) { } }
      if (this.offline) { const o = this.offline; this.offline = null; try { o.node.disconnect(); o.rec.remove(); } catch (e) { } }
      if (this.meter) {
        cancelAnimationFrame(this.meterRaf);
        this.meter.stream.getTracks().forEach(t => t.stop());
        this.meter.ctx.close().catch(() => {});
        this.meter = null; this.ctx = null;
      }
      if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; }
      clearInterval(this.simTimer); clearTimeout(this.watch);
      if (this.current) { this.finals += ' ' + this.current; this.current = ''; }
    }
  }

  window.Listener = Listener;
  window.hasSpeechRecognition = !!SR;
  // start fetching the engine early on devices that will need it
  Listener.preload = () => { if ((!SR || deviceNeedsOffline()) && window.WebAssembly) loadModel().catch(() => {}); };
}
