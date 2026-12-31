// Listening while you speak. Three ways, best first:
//  'speech' : the browser's own speech recognition, in English (live words). No API key, no server of ours.
//  'level'  : no recognition in this browser, so the mic volume tells when you are speaking (no words).
//  'sim'    : pretend speech, for trying the page where the mic can't be used (add #sim to the address).
// The page asks listener.speaking(now) every frame; words arrive through onWords(text).
{
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ANDROID = /Android/i.test(navigator.userAgent);

  class Listener {
    constructor({ onWords, onNotice }) {
      this.onWords = onWords || (() => {});
      this.onNotice = onNotice || (() => {});
      this.running = false;
      this.mode = null;
      this.heardAt = -1e9;      // last moment speech was detected
      this.inSpeech = false;
      this.finals = '';
      this.interim = '';
      this.level = 0;
    }

    static why(e) {
      const n = e && (e.name || e.error || '');
      if (/NotAllowed|not-allowed|service-not-allowed|Security/i.test(n))
        return 'denied';
      if (/NotFound|audio-capture|Overconstrained/i.test(n)) return 'nomic';
      return 'other';
    }

    // Resolves once listening has started; rejects with 'denied', 'nomic' or 'nomedia'.
    async start(simulate) {
      this.running = true; this.finals = ''; this.interim = ''; this.heardAt = -1e9;
      if (simulate) { this.mode = 'sim'; this.startSim(); return this.mode; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!SR) throw 'nomedia';
      }
      // Ask for the mic first, so a refusal is clear and immediate.
      let stream = null;
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
        catch (e) { this.running = false; throw Listener.why(e); }
      }
      if (SR) {
        // On Android the recogniser needs the mic to itself; elsewhere the volume meter helps spot pauses.
        if (stream && !ANDROID) this.startLevel(stream); else if (stream) stream.getTracks().forEach(t => t.stop());
        this.mode = 'speech';
        this.startSpeech();
      } else {
        this.mode = 'level';
        this.startLevel(stream);
      }
      return this.mode;
    }

    startSpeech() {
      const rec = new SR();
      const lang = (navigator.language || '').toLowerCase().startsWith('en') ? navigator.language : 'en-US';
      rec.lang = lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onspeechstart = () => { this.inSpeech = true; this.heardAt = performance.now(); };
      rec.onspeechend = () => { this.inSpeech = false; };
      rec.onresult = (ev) => {
        this.heardAt = performance.now();
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) this.finals += ' ' + r[0].transcript.trim();
          else interim += ' ' + r[0].transcript.trim();
        }
        this.interim = interim;
        this.onWords(this.text());
      };
      rec.onerror = (ev) => {
        const w = Listener.why(ev);
        if (ev.error === 'no-speech' || ev.error === 'aborted') return;
        if (w === 'denied' && ev.error === 'not-allowed') { this.stop(); this.onNotice('denied'); return; }
        // the recogniser is unavailable (offline, blocked service): keep going on voice level
        this.rec = null; this.inSpeech = false;
        try { rec.onend = null; rec.abort(); } catch (e) { }
        if (!this.meter) {
          navigator.mediaDevices.getUserMedia({ audio: true }).then(s => this.startLevel(s)).catch(() => {});
        }
        this.mode = 'level';
        this.onNotice('nowords');
      };
      rec.onend = () => {
        // phones stop the recogniser after a quiet moment: start it again while the session runs
        if (this.running && this.rec === rec) {
          this.finals += ' ' + this.interim.trim(); this.interim = '';
          setTimeout(() => { if (this.running && this.rec === rec) { try { rec.start(); } catch (e) { } } }, 150);
        }
      };
      this.rec = rec;
      try { rec.start(); } catch (e) { }
    }

    startLevel(stream) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || !stream) return;
      const ctx = new AC();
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
      this.meter = { ctx, stream };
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
      if (this.mode === 'speech') return this.inSpeech && now - this.heardAt < 1500 || now - this.heardAt < 900 || (!!this.levelVoice && now - this.heardAt < 4000);
      if (this.mode === 'level') return !!this.levelVoice;
      return now - this.heardAt < 700;
    }

    text() { return (this.finals + ' ' + this.interim).replace(/\s+/g, ' ').trim(); }
    words() { const t = this.text(); return t ? t.split(' ').length : 0; }

    stop() {
      this.running = false;
      if (this.rec) { const r = this.rec; this.rec = null; try { r.onend = null; r.stop(); } catch (e) { } }
      if (this.meter) {
        cancelAnimationFrame(this.meterRaf);
        this.meter.stream.getTracks().forEach(t => t.stop());
        this.meter.ctx.close().catch(() => {});
        this.meter = null;
      }
      clearInterval(this.simTimer);
      this.finals += ' ' + this.interim; this.interim = '';
    }
  }

  window.Listener = Listener;
  window.hasSpeechRecognition = !!SR;
}
