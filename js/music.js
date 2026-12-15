/* ------------------------------------------------------------------
   "Jelly Bossa" — the site's soundtrack, synthesised live with WebAudio.
   No audio files: a light bossa-nova groove (rubbery bass, mallet melody,
   shaker, soft kick) in C major, 104 bpm, 8-bar form. The score follows
   where you are on the page:
     cover   – bass + mallet melody + kalimba chords
     GitHub  – adds a music-box 16th-note arpeggio and bubble pops
     travel  – adds a woodblock clave and busier shaker
   Poking things (letters, bubbles, the calendar, the mascot…) plays
   notes in the current chord. Off until you press the ♪ button (or M).
------------------------------------------------------------------- */
(() => {
  'use strict';
  const J = window.Jelly;
  const AC = window.AudioContext || window.webkitAudioContext;
  const $ = (s, r = document) => r.querySelector(s);
  const btn = $('.nav__music');
  if (!AC || !J) { if (btn) btn.remove(); return; }

  const MASTER = 0.3; // background level: quiet enough to sit under the page
  const BPM = 104, SPB = 60 / BPM, S16 = SPB / 4, BAR = SPB * 4;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* ---------------- the score ---------------- */
  // | Cmaj7 | Am7 | Dm7 | G7 | Fmaj7 | Em7 | Dm7 | G7 |
  const CH = [
    { root: 48, comp: [60, 64, 67, 71], tones: [76, 79, 83, 72], pool: [72, 74, 76, 79, 81, 84, 86] },
    { root: 45, comp: [57, 60, 64, 67], tones: [72, 76, 79, 81], pool: [72, 74, 76, 79, 81, 84, 86] },
    { root: 50, comp: [57, 60, 64, 65], tones: [74, 77, 81, 72], pool: [72, 74, 76, 77, 79, 81, 84] },
    { root: 43, comp: [59, 62, 65, 67], tones: [74, 79, 77, 71], pool: [71, 72, 74, 76, 77, 79, 81] },
    { root: 41, comp: [57, 60, 64, 65], tones: [72, 76, 77, 81], pool: [72, 74, 76, 77, 79, 81, 84] },
    { root: 52, comp: [55, 59, 62, 64], tones: [71, 74, 76, 79], pool: [71, 72, 74, 76, 79, 81, 83] },
    { root: 50, comp: [57, 60, 64, 65], tones: [74, 77, 81, 72], pool: [72, 74, 76, 77, 79, 81, 84] },
    { root: 43, comp: [59, 62, 65, 67], tones: [74, 79, 77, 71], pool: [71, 72, 74, 76, 77, 79, 81] },
  ];
  const RH = [ // melody rhythms, in 16th steps
    [0, 3, 6, 8, 10, 14], [0, 4, 6, 10, 12], [2, 3, 6, 8, 11, 14], [0, 6, 8, 12, 14], [0, 2, 6, 7, 10, 14], [0, 3, 6, 10, 11, 14],
  ];
  const CLAVE = [0, 3, 6, 10, 12];
  const COMP = [[0, 0.9], [3, 0.55], [6, 0.8], [10, 0.65], [12, 0.55]];

  const melodies = {};
  function melody(seed) {
    if (melodies[seed]) return melodies[seed];
    const rnd = J.rng(seed * 977 + 5);
    const rhythm = Array.from({ length: 4 }, () => RH[(rnd() * RH.length) | 0]);
    let prev = 79, dir = 1;
    const bars = [];
    for (let b = 0; b < 8; b++) {
      const ch = CH[b], rh = rhythm[b % 4], notes = [];
      rh.forEach((step, k) => {
        let m;
        if (k === 0 || step === 8) { // strong beats land on chord tones
          m = ch.tones.reduce((best, x) => (Math.abs(x - prev) < Math.abs(best - prev) ? x : best), ch.tones[0]);
        } else {
          if (rnd() < 0.12) return; // breathe
          const i = Math.max(0, ch.pool.reduce((bi, x, j) => (Math.abs(x - prev) < Math.abs(ch.pool[bi] - prev) ? j : bi), 0));
          if (rnd() < 0.28) dir = -dir;
          const j = Math.min(ch.pool.length - 1, Math.max(0, i + dir * (rnd() < 0.25 ? 2 : 1)));
          m = ch.pool[j];
        }
        prev = m; notes.push([step, m, k === 0 ? 1 : step === 8 ? 0.9 : 0.72]);
      });
      bars.push(notes);
    }
    return (melodies[seed] = bars);
  }

  /* ---------------- the instrument rack ---------------- */
  function make(ctx) {
    const master = ctx.createGain(); master.gain.value = 0.0001;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2;
    const an = ctx.createAnalyser(); an.fftSize = 64; an.smoothingTimeConstant = 0.55;
    master.connect(comp); comp.connect(ctx.destination); comp.connect(an);

    const dry = ctx.createGain(); dry.connect(master);
    // reverb: decaying stereo noise
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.7), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.45; d[i] = lp * Math.pow(1 - i / len, 2.6); }
    }
    conv.buffer = ir;
    const rv = ctx.createGain(); rv.gain.value = 0.55; conv.connect(rv); rv.connect(master);
    const rsend = ctx.createGain(); rsend.connect(conv);
    // dotted-eighth echo
    const dl = ctx.createDelay(1); dl.delayTime.value = S16 * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.3;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
    const dsend = ctx.createGain(); const dout = ctx.createGain(); dout.gain.value = 0.5;
    dsend.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(dout); dout.connect(master); dout.connect(rsend);

    const bus = (g, r = 0, e = 0) => {
      const b = ctx.createGain(); b.gain.value = g; b.connect(dry);
      if (r) { const s = ctx.createGain(); s.gain.value = r; b.connect(s); s.connect(rsend); }
      if (e) { const s = ctx.createGain(); s.gain.value = e; b.connect(s); s.connect(dsend); }
      return b;
    };
    const B = { mar: bus(0.9, 0.35, 0.3), kal: bus(0.55, 0.3, 0.35), bass: bus(0.95), pad: bus(0.5, 0.5), perc: bus(0.6, 0.12), arp: bus(0.5, 0.3, 0.4), sfx: bus(0.85, 0.3, 0.12) };

    const nlen = ctx.sampleRate; const nbuf = ctx.createBuffer(1, nlen, ctx.sampleRate);
    { const d = nbuf.getChannelData(0); for (let i = 0; i < nlen; i++) d[i] = Math.random() * 2 - 1; }

    const osc = (type, f, t, end) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(end); return o; };
    const env = (t, peak, a, d, dest) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
      g.connect(dest); return g;
    };
    const noise = (t, dur, dest, type, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = nbuf; const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7; s.connect(f); f.connect(dest);
      s.start(t, Math.random() * 0.5, dur); return s;
    };

    /* voices */
    const marimba = (t, m, v = 1, dest = B.mar) => {
      const f = mtof(m), g = env(t, 0.34 * v, 0.004, m < 74 ? 0.7 : 0.5, dest);
      osc('sine', f, t, t + 1).connect(g);
      osc('sine', f * 4, t, t + 0.3).connect(env(t, 0.13 * v, 0.002, 0.09, dest));
    };
    const kalimba = (t, m, v = 1) => {
      const f = mtof(m), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      lp.connect(env(t, 0.2 * v, 0.003, 0.42, B.kal));
      osc('triangle', f, t, t + 0.6).connect(lp);
      osc('sine', f * 2, t, t + 0.3).connect(env(t, 0.07 * v, 0.002, 0.12, B.kal));
    };
    const bass = (t, m, v = 1, dur = 0.3) => {
      const f = mtof(m), end = t + dur + 0.15;
      const o = osc('sine', f, t, end);
      o.frequency.setValueAtTime(f * 1.45, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.035); // the "boing"
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650;
      const g = env(t, 0.46 * v, 0.006, dur, B.bass);
      o.connect(g); osc('triangle', f, t, end).connect(lp); lp.connect(g);
    };
    const pad = (t, notes) => {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 820;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.45); g.gain.linearRampToValueAtTime(0.036, t + BAR - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + BAR + 0.55);
      lp.connect(g); g.connect(B.pad);
      notes.forEach((m) => [-6, 6].forEach((c) => { const o = osc('triangle', mtof(m), t, t + BAR + 0.7); o.detune.value = c; o.connect(lp); }));
    };
    const kick = (t, v = 1) => {
      const o = osc('sine', 150, t, t + 0.35); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
      o.connect(env(t, 0.55 * v, 0.003, 0.26, B.bass));
    };
    const shaker = (t, v = 1) => noise(t, 0.08, env(t, 0.15 * v, 0.003, 0.055, B.perc), 'bandpass', 6800, 0.9);
    const clave = (t, v = 1) => {
      osc('triangle', 1950, t, t + 0.1).connect(env(t, 0.22 * v, 0.001, 0.055, B.perc));
      noise(t, 0.03, env(t, 0.06 * v, 0.001, 0.02, B.perc), 'highpass', 3000);
    };
    const bloop = (t, m, v = 1) => {
      const f = mtof(m), o = osc('sine', f * 0.75, t, t + 0.3);
      o.frequency.exponentialRampToValueAtTime(f * 1.35, t + 0.06);
      o.connect(env(t, 0.22 * v, 0.004, 0.16, B.arp));
    };
    const chime = (t, m, v = 1) => {
      const f = mtof(m);
      osc('sine', f, t, t + 0.5).connect(env(t, 0.12 * v, 0.002, 0.3, B.arp));
      osc('sine', f * 2.01, t, t + 0.3).connect(env(t, 0.05 * v, 0.002, 0.12, B.arp));
    };

    /* one bar of music starting at time t0 */
    const rnd = J.rng(31);
    const bar = (n, t0, lv) => {
      const ci = n % 8, ch = CH[ci], cyc = Math.floor(n / 8);
      const at = (s) => t0 + s * S16 + (s % 4 === 2 ? S16 * 0.3 : 0); // off-beat 8ths lean late: bounce
      pad(t0, ch.comp.map((m) => m - 12));
      // bass
      const r = ch.root, fifth = r + 7;
      (n % 2 === 0 ? [[0, r, 1], [3, r + 12, 0.5], [6, fifth, 0.8], [8, r, 0.9], [14, fifth, 0.6]] : [[0, r, 1], [6, fifth, 0.8], [8, r, 0.9], [10, r + 12, 0.5], [12, fifth, 0.7]])
        .forEach(([s, m, v]) => bass(at(s), m, v, S16 * 2.6));
      // kalimba comp, lightly strummed
      COMP.forEach(([s, v]) => ch.comp.slice(1).forEach((m, i) => kalimba(at(s) + i * 0.011, m, v * (i === 2 ? 1.1 : 0.8))));
      // melody (a different variation every 8 bars)
      melody(3 + (cyc % 4))[ci].forEach(([s, m, v]) => marimba(at(s), m, v));
      if (n % 4 === 0) chime(t0 + 0.02, ch.comp[3] + 24, 0.8);
      // drums
      kick(t0, 0.9); kick(at(8), 0.65); if (n % 2) kick(at(14), 0.4);
      for (let s = 0; s < 16; s += 2) shaker(at(s), s % 4 === 0 ? 0.5 : 0.85);
      // GitHub layer: music-box arpeggio + bubble pops
      if (lv.gh > 0.08) {
        const up = ch.comp.map((m) => m + 24), pat = [0, 1, 2, 3, 2, 1, 3, 2];
        for (let s = 0; s < 16; s++) if (s % 2 === 0 || rnd() < 0.3) chime(at(s), up[pat[s % pat.length]], 0.55 * lv.gh);
        if (rnd() < 0.7) bloop(at((rnd() * 14) | 0), ch.pool[(rnd() * ch.pool.length) | 0] + 12, 0.8 * lv.gh);
      }
      // travel layer: woodblock clave + 16th shaker
      if (lv.travel > 0.08) {
        CLAVE.forEach((s) => clave(at(s), 0.8 * lv.travel));
        for (let s = 1; s < 16; s += 2) shaker(at(s), 0.38 * lv.travel);
      }
    };

    /* interaction sounds (play "now") */
    const now = () => ctx.currentTime + 0.005;
    const pool = (n) => CH[n % 8].pool;
    const sfx = {
      note(m, v = 1) { marimba(now(), m, v * 1.2, B.sfx); },
      pop(m, v = 1) { bloop(now(), m, v * 1.5); },
      drop(m, v = 1) { const t = now(), f = mtof(m); const o = osc('sine', f, t, t + 0.6); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.35); o.connect(env(t, 0.28 * v, 0.002, 0.3, B.sfx)); },
      tick(v = 1) { const t = now(); noise(t, 0.05, env(t, 0.22 * v, 0.001, 0.035, B.sfx), 'highpass', 3500); },
      boing() {
        const t = now(), o = osc('sine', 150, t, t + 0.7), lfo = osc('sine', 17, t, t + 0.7), d = ctx.createGain();
        d.gain.setValueAtTime(40, t); d.gain.exponentialRampToValueAtTime(2, t + 0.6); lfo.connect(d); d.connect(o.frequency);
        o.frequency.exponentialRampToValueAtTime(480, t + 0.07); o.frequency.exponentialRampToValueAtTime(120, t + 0.55);
        o.connect(env(t, 0.3, 0.004, 0.55, B.sfx));
      },
    };
    return { ctx, master, an, bar, sfx, pool };
  }

  /* ---------------- transport ---------------- */
  let E = null, on = false, hiddenPause = false, timer = 0, nextT = 0, barN = 0;
  const lv = { gh: 0, travel: 0 };

  function pump() {
    const t = E.ctx.currentTime;
    while (nextT < t + 0.3) {
      lv.gh += ((J.section === 1 ? 1 : 0) - lv.gh) * 0.75;
      lv.travel += ((J.section === 2 ? 1 : 0) - lv.travel) * 0.75;
      E.bar(barN, nextT, lv); nextT += BAR; barN++;
    }
  }

  const ui = (state) => {
    on = state;
    btn.setAttribute('aria-pressed', state ? 'true' : 'false');
    btn.setAttribute('aria-label', state ? '关闭配乐' : '开启配乐');
    btn.dataset.cursor = state ? '静音' : '开配乐';
    document.documentElement.classList.toggle('music-on', state);
    const h = $('.nav__hint'); if (h) h.classList.add('is-off');
  };

  async function start() {
    if (!E) { E = make(new AC({ latencyHint: 'interactive' })); nextT = E.ctx.currentTime + 0.15; barN = 0; }
    const p = E.ctx.resume();
    ui(true);
    E.master.gain.cancelScheduledValues(E.ctx.currentTime);
    E.master.gain.setTargetAtTime(MASTER, E.ctx.currentTime, 0.15);
    if (!timer) timer = setInterval(pump, 40);
    pump();
    try { await p; } catch (_) { ui(false); }
  }
  function stop() {
    if (!E) return;
    ui(false);
    E.master.gain.cancelScheduledValues(E.ctx.currentTime);
    E.master.gain.setTargetAtTime(0.0001, E.ctx.currentTime, 0.06);
    clearInterval(timer); timer = 0;
    setTimeout(() => { if (!on) E.ctx.suspend(); }, 400); // freezing the clock = seamless pause/resume
  }
  const toggle = () => (on ? stop() : start());

  btn.addEventListener('click', toggle);
  addEventListener('keydown', (e) => { if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !e.altKey) toggle(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && on) { hiddenPause = true; stop(); }
    else if (!document.hidden && hiddenPause) { hiddenPause = false; start(); }
  });

  /* ---------------- reactive equalizer on the button ---------------- */
  const bars = [...btn.querySelectorAll('.eq i')];
  const bins = [[1, 2], [3, 5], [6, 10], [11, 20]];
  const sp = bars.map(() => new J.Spring(0.28, { k: 260, c: 16, eps: 0.002 }));
  const data = new Uint8Array(32);
  J.tick((dt) => {
    if (on && E) E.an.getByteFrequencyData(data);
    bars.forEach((el, i) => {
      let v = 0;
      if (on && E) { const [a, b] = bins[i]; for (let k = a; k <= b; k++) v += data[k]; v = v / (b - a + 1) / 255; }
      sp[i].t = on ? 0.3 + Math.pow(v, 0.85) * 1.1 : 0.28;
      sp[i].step(dt);
      el.style.transform = `scaleY(${Math.max(0.2, sp[i].x).toFixed(3)})`;
    });
  });

  /* ---------------- poke sounds ---------------- */
  let last = 0;
  document.addEventListener('pointerdown', (e) => {
    if (!on || !E || !e.target.closest) return;
    const t = performance.now(); if (t - last < 55) return; last = t;
    const el = e.target, P = E.pool(barN - 1 < 0 ? 0 : (barN - 1) % 8), x = (e.clientX / innerWidth) || 0;
    let n;
    if ((n = el.closest('.jl'))) { const i = [...n.parentElement.children].indexOf(n); E.sfx.note(P[(i * 2) % P.length], 0.9); }
    else if ((n = el.closest('.bub'))) { const r = n._b ? n._b.r : 40; E.sfx.pop(P[Math.max(0, Math.min(P.length - 1, P.length - 1 - Math.round((r - 22) / 14)))] + 12, 0.8); }
    else if (el.closest('#membrane')) { E.sfx.drop(P[Math.floor(x * P.length) % P.length], 0.9); }
    else if (el.closest('.mascot, .sling__ball')) E.sfx.boing();
    else if (el.closest('.pol')) E.sfx.tick(1);
    else if (el.closest('.nav a, .pillbtn, .chip-gh')) E.sfx.note(P[(Math.floor(x * P.length)) % P.length] + 12, 0.7);
  }, { passive: true, capture: true });

  /* first-visit nudge */
  const hint = $('.nav__hint');
  if (hint) setTimeout(() => { if (!on) { hint.classList.add('is-on'); setTimeout(() => hint.classList.add('is-off'), 7000); } }, 2800);

  /* ---------------- dev: offline render for level checks ---------------- */
  J.music = {
    get on() { return on; }, toggle, start, stop,
    async _render(secs = 20, gh = 0, travel = 0) {
      const sr = 22050, oc = new OfflineAudioContext(2, Math.floor(sr * secs), sr), e = make(oc);
      e.master.gain.value = MASTER;
      let n = 0, t = 0.05; while (t < secs) { e.bar(n++, t, { gh, travel }); t += BAR; }
      const buf = await oc.startRendering(), a = buf.getChannelData(0);
      let peak = 0, sum = 0; const sec = [];
      for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > peak) peak = v; sum += v * v; }
      for (let s = 0; s < secs; s++) { let q = 0; for (let i = s * sr; i < Math.min(a.length, (s + 1) * sr); i++) q += a[i] * a[i]; sec.push(+Math.sqrt(q / sr).toFixed(3)); }
      return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / a.length).toFixed(3), perSecond: sec };
    },
  };
})();
