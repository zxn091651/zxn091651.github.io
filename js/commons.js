/* ------------------------------------------------------------------
   Commons — the part of the page that only exists because there's a server.

   When the site is served by the little realtime service (see /server), the page stops
   being a poster and becomes a room:
     1. Ghosts     – everyone else who's looking at the page right now appears as a jelly
                     blob (with a food name the server hands out) wobbling at the spot of the
                     page where their pointer is.
     2. Shared poke – poke the contribution calendar and the ripple also rolls across
                     everyone else's calendar, ringed in your colour.
     3. Pulse      – a jelly string stretched between you and the server. Pluck it and a
                     packet runs there and back; the round trip time is the real network RTT.
                     Visitors ride on the string; the numbers underneath are the server's own.
   On a static host (GitHub Pages, file://) /api/hello doesn't answer and none of this appears.
   Visitors are anonymous; only pointer position, pokes and a ping travel. Nothing is stored
   except three counters on the server.
------------------------------------------------------------------- */
(() => {
  'use strict';
  const J = window.Jelly;
  if (!J || !window.EventSource || !/^https?:$/.test(location.protocol)) return;
  const { Spring, clamp, lerp } = J;
  const $ = (s, r = document) => r.querySelector(s);

  fetch('/api/hello', { cache: 'no-store' })
    .then((r) => (r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : Promise.reject()))
    .then((d) => { if (d && d.ok) boot(); })
    .catch(() => { /* static hosting: stay a poster */ });

  function boot() {
    const secs = ['#cover', '#github', '#travel'].map((s) => $(s));
    const html = document.documentElement;
    let me = null, es = null, retry = 0, hiddenTimer = 0;
    let stats = { here: 1, pokes: 0, visits: 0, peak: 1, up: 0, load: null };
    let invisible = false;
    try { invisible = localStorage.getItem('xl_hide') === '1'; } catch (_) { /* private mode */ }
    const peers = new Map();

    /* ---------------- geometry: pointer <-> "section + fraction" ---------------- */
    let geo = [];
    const measure = () => { geo = secs.map((s) => { const r = s.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height || 1 }; }); };
    new ResizeObserver(measure).observe(document.body);
    addEventListener('resize', measure); addEventListener('load', measure); measure();
    const vw = () => html.clientWidth || innerWidth;

    /* ---------------- transport ---------------- */
    const post = (o) => {
      if (!me) return;
      o.sid = me.sid;
      fetch('/api/e', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o), keepalive: true }).catch(() => {});
    };

    function connect() {
      if (es) return;
      es = new EventSource('/api/stream');
      es.addEventListener('hello', (e) => {
        const d = JSON.parse(e.data);
        me = d; retry = 0; stats = d.stats;
        peers.forEach((p) => p.el.remove()); peers.clear();
        d.peers.forEach(addPeer);
        if (invisible) post({ t: 'h', v: 1 });
        room.show(); room.render(); room.say(`你今天是「${d.name}」`, 3600); pulse.onHello();
      });
      es.addEventListener('j', (e) => { const p = JSON.parse(e.data); if (!peers.has(p[0])) addPeer(p); room.render(); });
      es.addEventListener('b', (e) => { dropPeer(JSON.parse(e.data)); room.render(); });
      es.addEventListener('m', (e) => {
        const now = performance.now();
        for (const [id, s, x, y] of JSON.parse(e.data)) { const p = peers.get(id); if (p) { p.sec = s; p.rx = x; p.ry = y; p.last = now; } }
      });
      es.addEventListener('k', (e) => {
        const [id, c, r, f] = JSON.parse(e.data);
        const p = peers.get(id);
        stats.pokes++; pulse.bump();
        J.mattress && J.mattress.remotePoke(c, r, f, p ? p.color : '#F3EDE2');
        if (p) { p.last = performance.now(); p.s.kick(7); }
      });
      es.addEventListener('s', (e) => { stats = JSON.parse(e.data); pulse.stats(); room.render(); });
      es.addEventListener('o', (e) => { const d = JSON.parse(e.data); stats = d.p; pulse.pong(performance.now() - d.n); room.render(); });
      es.onerror = () => {
        room.say('重连中…', 0); retry++;
        if (es && es.readyState === 2) { es = null; setTimeout(connect, Math.min(15000, 1500 * retry)); } // browser gave up: we retry
        peers.forEach((p) => { p.s.t = 0; });
      };
    }
    function disconnect() { if (es) { es.close(); es = null; } me = null; peers.forEach((p) => dropPeer(p.id)); pulse.live(false); }
    document.addEventListener('visibilitychange', () => {
      clearTimeout(hiddenTimer);
      if (document.hidden) hiddenTimer = setTimeout(disconnect, 25000);   // background tabs don't need to occupy a slot
      else connect();
    });

    /* ---------------- 1. ghosts ---------------- */
    const layer = document.createElement('div');
    layer.className = 'ghosts'; layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);

    function addPeer([id, name, color, sec, rx, ry]) {
      if (peers.has(id) || peers.size >= 28) return;
      const el = document.createElement('div');
      el.className = 'ghost'; el.style.setProperty('--gc', color);
      el.innerHTML = `<i class="ghost__b"></i><span class="ghost__n"></span>`;
      el.lastChild.textContent = name;
      layer.append(el);
      const X = () => new Spring(0, { k: 150, c: 11, eps: 0.05 });
      const p = { id, name, color, sec, rx, ry, el, b: el.firstChild, x: X(), y: X(), s: new Spring(0, { k: 300, c: 12, eps: 0.002 }), last: performance.now(), gone: false, snap: true };
      p.s.t = 1; peers.set(id, p);
    }
    function dropPeer(id) { const p = peers.get(id); if (p) { p.gone = true; p.s.t = 0; } }

    J.tick((dt) => {
      if (!peers.size) return;
      const W = vw(), now = performance.now(), sy = scrollY, H = innerHeight;
      for (const p of peers.values()) {
        const g = geo[p.sec] || geo[0];
        const tx = p.rx * W, ty = g.top + p.ry * g.h;
        if (p.snap) { p.x.set(tx); p.y.set(ty); p.snap = false; }
        p.x.t = tx; p.y.t = ty; p.x.step(dt); p.y.step(dt);
        const vy = p.y.x - sy;
        const off = vy < -40 || vy > H + 40 || invisible;
        if (!p.gone) p.s.t = off ? 0 : 1;
        p.s.step(dt);
        if (p.gone && p.s.x < 0.02 && Math.abs(p.s.v) < 0.05) { p.el.remove(); peers.delete(p.id); continue; }
        const idle = now - p.last > 10000;
        p.el.style.transform = `translate3d(${p.x.x.toFixed(1)}px,${vy.toFixed(1)}px,0)`;
        p.el.style.opacity = idle ? 0.38 : 1;
        p.b.style.transform = `${J.squashTransform(p.x.v, p.y.v, 0.45, 1800)} scale(${Math.max(0, p.s.x).toFixed(3)})`;
        p.el.classList.toggle('is-idle', idle);
      }
    });

    /* my own pointer -> the server, ~10 times a second, only when it changed */
    let dirty = false, lastKey = '';
    const touch = () => { dirty = true; };
    addEventListener('pointermove', touch, { passive: true });
    addEventListener('pointerdown', touch, { passive: true });
    addEventListener('scroll', () => { if (J.ptr.moved) dirty = true; }, { passive: true });
    setInterval(() => {
      if (!me || invisible || document.hidden || !dirty || !J.ptr.inside) return;
      dirty = false;
      const docY = J.ptr.y + scrollY;
      let s = 0; geo.forEach((g, i) => { if (docY >= g.top - 1) s = i; });
      const g = geo[s], x = +clamp(J.ptr.x / vw(), 0, 1).toFixed(3), y = +clamp((docY - g.top) / g.h, 0, 1).toFixed(3);
      const key = s + '|' + x + '|' + y; if (key === lastKey) return; lastKey = key;
      post({ t: 'c', s, x, y });
    }, 100);

    /* ---------------- 2. shared pokes ---------------- */
    J.onPoke = (c, r, f) => { if (invisible) return; stats.pokes++; pulse.bump(); post({ t: 'k', c, r, f }); };

    /* ---------------- the "who's here" chip ---------------- */
    const room = (() => {
      const el = document.createElement('aside');
      el.className = 'room'; el.setAttribute('aria-live', 'polite');
      el.innerHTML = `<div class="room__dots"></div><span class="room__t"></span>
        <button type="button" class="room__eye" data-cursor="隐身"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path class="e-open" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle class="e-open" cx="12" cy="12" r="3"/><path class="e-shut" d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.5 6.6C3.6 8.3 2 12 2 12s3.6 7 10 7a9.8 9.8 0 0 0 4.6-1.2"/></svg></button>`;
      document.body.append(el);
      const dots = $('.room__dots', el), txt = $('.room__t', el), eye = $('.room__eye', el);
      let timer = 0, say = '';
      const sync = () => {
        eye.setAttribute('aria-pressed', invisible ? 'true' : 'false');
        eye.setAttribute('aria-label', invisible ? '取消隐身' : '隐身：不让别人看到我的光标');
        el.classList.toggle('is-invisible', invisible);
        html.classList.toggle('xl-invisible', invisible);
      };
      eye.addEventListener('click', () => {
        invisible = !invisible;
        try { localStorage.setItem('xl_hide', invisible ? '1' : '0'); } catch (_) { /* ignore */ }
        post({ t: 'h', v: invisible ? 1 : 0 }); sync(); api.render();
        api.say(invisible ? '隐身中 · 别人看不到你' : '已现身', 2200);
      });
      const api = {
        show() { el.classList.add('is-on'); sync(); },
        say(t, ms) { say = t; txt.textContent = t; txt.classList.remove('pop'); void txt.offsetWidth; txt.classList.add('pop'); clearTimeout(timer); if (ms) timer = setTimeout(() => { say = ''; api.render(); }, ms); },
        render() {
          const list = [me ? { c: me.color } : null, ...[...peers.values()].filter((p) => !p.gone).map((p) => ({ c: p.color }))].filter(Boolean);
          const shown = list.slice(0, 5);
          while (dots.children.length > shown.length) dots.lastChild.remove();
          shown.forEach((d, i) => {
            let n = dots.children[i];
            if (!n) { n = document.createElement('i'); dots.append(n); }
            n.style.setProperty('--c', d.c);
          });
          const n = Math.max(stats.here || 1, list.length);
          el.title = me ? `你是「${me.name}」· 匿名，只共享光标位置和对日历的戳，不记录 IP` : '';
          if (!say) txt.textContent = invisible ? '隐身中' : n <= 1 ? '就你一个人在看' : `${n} 位正在看`;
        },
      };
      return api;
    })();

    /* ---------------- 3. the pulse string ---------------- */
    const pulse = (() => {
      const root = $('#pulse'); if (!root) return { onHello() {}, stats() {}, pong() {}, bump() {}, live() {} };
      const cv = $('#pulse-cv'), ctx = cv.getContext('2d');
      const cells = {}; root.querySelectorAll('[data-k]').forEach((n) => { cells[n.dataset.k] = n; });
      const live = $('.pulse__live', root);
      const N = 84, u = new Float32Array(N), v = new Float32Array(N), A = new Float32Array(N);
      let W = 0, H = 0, dpr = 1, vis = false, t = 0;
      let rtt = null, rttSm = null, pk = null, down = null, nextPing = 1.2, lastPing = -9;
      const node = { you: new Spring(0, { k: 260, c: 11, eps: 0.002 }), srv: new Spring(0, { k: 260, c: 11, eps: 0.002 }), led: 0 };
      const nums = {};
      const numSp = (k) => nums[k] || (nums[k] = new Spring(0, { k: 90, c: 13, eps: 0.05 }));

      const fit = () => {
        dpr = Math.min(2, devicePixelRatio || 1);
        W = cv.clientWidth; H = cv.clientHeight;
        cv.width = W * dpr; cv.height = H * dpr;
      };
      new ResizeObserver(fit).observe(cv); fit();
      J.visible(cv, (on) => { vis = on; }, '60px');

      const X0 = () => (W < 520 ? 46 : 64), X1 = () => W - (W < 520 ? 46 : 64), CY = () => H / 2, AMP = () => H * 0.34;
      const idxAt = (px) => clamp(((px - X0()) / (X1() - X0())) * (N - 1), 0, N - 1);

      const ping = () => {
        if (!me || performance.now() - lastPing < 700) return;
        lastPing = performance.now(); post({ t: 'p', n: performance.now() });
      };
      const kick = (i, f, w = 2.2) => { for (let k = 0; k < N; k++) v[k] += f * Math.exp(-((k - i) ** 2) / (2 * w * w)); };

      const api = {
        onHello() { api.live(true); api.stats(true); nextPing = 0.8; },
        live(on) { live.textContent = on ? '● 已连接' : '○ 未连接'; live.dataset.on = on ? '1' : '0'; },
        stats(first) {
          numSp('here').t = stats.here; numSp('pokes').t = stats.pokes; numSp('visits').t = stats.visits;
          if (first) ['here', 'pokes', 'visits'].forEach((k) => { numSp(k).x = 0; numSp(k).v = 0; }); // count up from zero the first time
          if (rttSm != null) cells.rtt.textContent = `${Math.round(rttSm)} ms`;
          cells.up.textContent = fmtUp(stats.up);
          cells.load.textContent = stats.load == null ? '—' : stats.load.toFixed(2);
        },
        bump() { numSp('pokes').t = stats.pokes; },
        pong(ms) {
          rtt = ms; rttSm = rttSm == null ? ms : lerp(rttSm, ms, 0.4);
          const dur = clamp(0.7 + ms / 1000 * 7, 0.9, 2.4);
          pk = { t: 0, dur, hitSrv: false, hitYou: false };
          api.stats();
        },
      };
      const fmtUp = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} 天 ${Math.floor((s % 86400) / 3600)} 时` : s >= 3600 ? `${Math.floor(s / 3600)} 时 ${Math.floor((s % 3600) / 60)} 分` : `${Math.max(1, Math.floor(s / 60))} 分钟`);

      /* pluck with the pointer */
      cv.addEventListener('pointerdown', (e) => {
        cv.setPointerCapture(e.pointerId);
        const r = cv.getBoundingClientRect();
        down = { i: idxAt(e.clientX - r.left), y: e.clientY - r.top };
        ping();
      });
      cv.addEventListener('pointermove', (e) => {
        if (!down) return;
        const r = cv.getBoundingClientRect();
        down.i = idxAt(e.clientX - r.left); down.y = e.clientY - r.top;
      });
      const release = () => { if (down) { down = null; ping(); } };
      cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);

      J.tick((dt) => {
        // numbers: always tick (cheap) so they land even when the card is off-screen
        for (const k in nums) {
          const s = nums[k]; if (s.settled) continue;
          s.step(dt); if (cells[k]) cells[k].textContent = Math.round(Math.max(0, s.x)).toLocaleString('en-US');
        }
        if (!vis || !W) return;
        t += dt;
        if (me && t > nextPing) { nextPing = t + 3.2; ping(); }

        // wave equation on the string, fixed ends
        const steps = 4, h = dt / steps;
        for (let s = 0; s < steps; s++) {
          for (let i = 1; i < N - 1; i++) {
            let a = 7600 * (u[i - 1] - 2 * u[i] + u[i + 1]) - 2.0 * v[i] - 14 * u[i];
            if (down) { const d = (i - down.i); if (Math.abs(d) < 8) { const g = Math.exp(-(d * d) / (2 * 2.4 * 2.4)); a += 1400 * g * (clamp((down.y - CY()) / AMP(), -1.6, 1.6) - u[i]) - 30 * g * v[i]; } }
            A[i] = a;
          }
          for (let i = 1; i < N - 1; i++) { v[i] += A[i] * h; u[i] += v[i] * h; }
        }
        node.you.step(dt); node.srv.step(dt);

        // the packet: out to the server and back, plucking the string as it goes
        if (pk) {
          pk.t += dt / pk.dur;
          if (pk.t >= 0.5 && !pk.hitSrv) { pk.hitSrv = true; node.srv.kick(-9); node.led = 1; kick(N - 3, 70, 2.6); }
          if (pk.t >= 1) { node.you.kick(-9); kick(2, 70, 2.6); pk = null; }
        }
        node.led = Math.max(0, node.led - dt * 1.4);
        draw();
      });

      const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); };

      function draw() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
        const x0 = X0(), x1 = X1(), cy = CY(), amp = AMP();
        const px = (i) => x0 + (i / (N - 1)) * (x1 - x0), py = (i) => cy + u[i] * amp;
        const col = me ? me.color : '#FF5A3C';
        // string with a soft glow
        const gr = ctx.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, col); gr.addColorStop(1, '#13C29A');
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = gr; ctx.globalAlpha = 0.22; ctx.lineWidth = 12;
        trace(px, py); ctx.stroke();
        ctx.globalAlpha = 1; ctx.lineWidth = 4.5; trace(px, py); ctx.stroke();
        // visitors riding the string (stable positions from their id)
        let n = 0;
        for (const p of peers.values()) {
          if (p.gone || n++ > 12) continue;
          const f = (parseInt(p.id.slice(0, 4), 16) / 65535) * 0.8 + 0.1, i = f * (N - 1), i0 = Math.floor(i);
          const y = lerp(py(i0), py(Math.min(N - 1, i0 + 1)), i - i0), x = px(i);
          dot(x, y - 2, 6.5 * Math.max(0.2, p.s.x), p.color);
        }
        // packet
        if (pk) {
          const f = pk.t < 0.5 ? pk.t * 2 : 2 - pk.t * 2, i = f * (N - 1), i0 = Math.min(N - 2, Math.floor(i));
          const x = px(i), y = lerp(py(i0), py(i0 + 1), i - i0);
          const gl = ctx.createRadialGradient(x, y, 0, x, y, 22); gl.addColorStop(0, 'rgba(255,208,74,.9)'); gl.addColorStop(1, 'rgba(255,208,74,0)');
          ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, 22, 0, 6.2832); ctx.fill();
          dot(x, y, 7, '#FFD04A');
        }
        // you
        const ys = 1 + node.you.x * 0.04, r1 = 20;
        ctx.save(); ctx.translate(x0, cy + u[0] * amp); ctx.scale(1 / ys, ys); dot(0, 0, r1, col); ctx.restore();
        label('你', x0, cy + r1 + 20);
        // server
        ctx.save(); ctx.translate(x1, cy + u[N - 1] * amp); const sq = 1 + node.srv.x * 0.04; ctx.scale(1 / sq, sq);
        ctx.fillStyle = '#2A2420'; rr(-22, -26, 44, 52, 12); ctx.fill();
        ctx.strokeStyle = 'rgba(243,237,226,.28)'; ctx.lineWidth = 1.5; rr(-22, -26, 44, 52, 12); ctx.stroke();
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = 'rgba(243,237,226,.16)'; rr(-14, -17 + k * 14, 28, 8, 4); ctx.fill();
          ctx.fillStyle = k === 0 && node.led > 0.01 ? `rgba(19,194,154,${0.4 + node.led * 0.6})` : 'rgba(19,194,154,.45)'; ctx.beginPath(); ctx.arc(8, -13 + k * 14, 2.2, 0, 6.2832); ctx.fill();
        }
        ctx.restore();
        label('服务器', x1, cy + 26 + 20);
        // rtt readout floats above the middle
        if (rttSm != null) {
          const c = rttSm < 90 ? '#4FE0B8' : rttSm < 220 ? '#FFD04A' : '#FF8F6B';
          ctx.font = '800 15px "Bricolage Grotesque","Noto Sans SC",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = c;
          ctx.fillText(`${Math.round(rttSm)} ms`, (x0 + x1) / 2, 22);
        }
      }
      function trace(px, py) {
        ctx.beginPath(); ctx.moveTo(px(0), py(0));
        for (let i = 1; i < N - 1; i++) ctx.quadraticCurveTo(px(i), py(i), (px(i) + px(i + 1)) / 2, (py(i) + py(i + 1)) / 2);
        ctx.lineTo(px(N - 1), py(N - 1));
      }
      function dot(x, y, r, c) {
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
        const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x - r * 0.35, y - r * 0.4, r * 0.8);
        g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
      }
      function label(s, x, y) {
        ctx.font = '650 12px "Bricolage Grotesque","Noto Sans SC",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(243,237,226,.6)'; ctx.fillText(s, x, y);
      }

      root.hidden = false;
      return api;
    })();

    connect();
    // handy for debugging in devtools
    J.commons = { get me() { return me; }, peers, get stats() { return stats; } };
  }
})();
