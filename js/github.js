/* ------------------------------------------------------------------
   GitHub section
   1. Jelly mattress  – the contribution calendar as a coupled spring membrane.
                        Busy days bulge up; poke it and ripples travel across.
   2. Bubble pit      – recent activity as bodies in a tiny physics world.
   3. Elastic bar     – languages; hover one and its neighbours squeeze.
------------------------------------------------------------------- */
(() => {
  'use strict';
  const J = window.Jelly;
  const { Spring, clamp, lerp } = J;
  const $ = (s, r = document) => r.querySelector(s);

  const LOGIN = (window.GH_DATA && window.GH_DATA.login) || 'zxn091651';
  const FONT = '600 11px "Bricolage Grotesque","Noto Sans SC",system-ui,sans-serif';

  /* ============================== data helpers ============================== */
  const ymd = (d) => d.toISOString().slice(0, 10);
  const md = (s) => { const [, m, d] = s.split('-'); return `${+m}月${+d}日`; };

  function expand(d) {
    const start = new Date(d.from + 'T00:00:00Z');
    const dow0 = start.getUTCDay();
    return d.counts.map((count, i) => {
      const dt = new Date(start.getTime() + i * 86400000);
      return { date: ymd(dt), count, level: d.levels[i], col: Math.floor((i + dow0) / 7), row: (i + dow0) % 7 };
    });
  }

  function stats(days) {
    let total = 0, active = 0, best = days[0], longest = 0, run = 0;
    const months = {};
    for (const x of days) {
      total += x.count;
      if (x.count > 0) { active++; run++; longest = Math.max(longest, run); } else run = 0;
      if (x.count > best.count) best = x;
      const k = x.date.slice(0, 7); months[k] = (months[k] || 0) + x.count;
    }
    let cur = 0, i = days.length - 1;
    if (days[i].count === 0) i--; // today may not have happened yet
    for (; i >= 0 && days[i].count > 0; i--) cur++;
    const [mk, mv] = Object.entries(months).sort((a, b) => b[1] - a[1])[0];
    longest = Math.max(longest, cur); // the running streak is itself a streak
    return { total, active, best, longest, cur, busiest: { m: +mk.slice(5), v: mv }, span: days.length };
  }

  const TYPES = {
    PushEvent: { zh: '推送代码', c: '#FF5A3C', fg: '#14110F', ic: '<path d="M12 19V5M5 12l7-7 7 7"/>' },
    ReleaseEvent: { zh: '发布版本', c: '#FFB81C', fg: '#14110F', ic: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01"/>' },
    IssuesEvent: { zh: '提了 Issue', c: '#13C29A', fg: '#14110F', ic: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>' },
    IssueCommentEvent: { zh: '评论', c: '#5F7BFF', fg: '#fff', ic: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>' },
    PullRequestEvent: { zh: '合并请求', c: '#9B6BFF', fg: '#fff', ic: '<circle cx="6" cy="6" r="2.4"/><circle cx="6" cy="18" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="M6 8.4v7.2M18 15.6v-3a4 4 0 0 0-4-4h-3"/>' },
    CreateEvent: { zh: '新建', c: '#FF6FA8', fg: '#14110F', ic: '<path d="M12 5v14M5 12h14"/>' },
    WatchEvent: { zh: '收藏', c: '#BFD4FF', fg: '#14110F', ic: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>' },
    ForkEvent: { zh: '复刻', c: '#F3EDE2', fg: '#14110F', ic: '<circle cx="6" cy="5" r="2.2"/><circle cx="18" cy="5" r="2.2"/><circle cx="12" cy="19" r="2.2"/><path d="M6 7.2v1.3A3.5 3.5 0 0 0 9.5 12h5a3.5 3.5 0 0 0 3.5-3.5V7.2M12 12v4.8"/>' },
  };
  TYPES.PullRequestReviewEvent = TYPES.PullRequestReviewCommentEvent = TYPES.IssueCommentEvent;
  const DEFAULT_TYPE = { zh: '动态', c: '#CFC7B8', fg: '#14110F', ic: '<circle cx="12" cy="12" r="4"/>' };
  J.ghTypes = TYPES;

  function groupEvents(d) {
    const map = new Map();
    for (const [type, repo, at, n] of d.events || []) {
      const day = ymd(new Date(at)); // UTC day
      const key = `${repo}|${type}|${day}`;
      const g = map.get(key) || { type, repo, day, at, n: 0 };
      g.n += type === 'PushEvent' ? Math.max(1, n) : 1;
      if (at > g.at) g.at = at;
      map.set(key, g);
    }
    return [...map.values()].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 16);
  }

  /* ============================== 1. mattress ============================== */
  const LV = [[43, 37, 32], [255, 233, 160], [255, 194, 61], [255, 122, 61], [255, 63, 142]];
  const REST = [0.4, 0.62, 0.76, 0.88, 1];
  const rr = (c, x, y, w, h, r) => {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  };

  class Mattress {
    constructor(cv, wrap, tip) {
      this.cv = cv; this.wrap = wrap; this.tip = tip; this.ctx = cv.getContext('2d');
      this.ox = 34; this.oy = 26; this.pitch = 20; this.rows = 7; this.cols = 0;
      this.t = 0; this.started = false; this.vis = false; this.nextAmbient = 3;
      this.tipX = new Spring(0, { k: 380, c: 26 }); this.tipY = new Spring(0, { k: 380, c: 26 });
      this.tipS = new Spring(0, { k: 300, c: 17, eps: 0.002 });
      this.hover = -1; this.dpr = Math.min(2, devicePixelRatio || 1);
      J.visible(cv, (on) => { this.vis = on; if (on && !this.started) { this.started = true; this.t = 0; } }, '0px');
      new ResizeObserver(() => this.layout()).observe(wrap);
      cv.addEventListener('pointerdown', (e) => this.onDown(e));
      J.tick((dt) => this.tick(dt));
    }

    setData(days) {
      const prev = this.days;
      this.days = days;
      this.cols = days[days.length - 1].col + 1;
      const N = this.cols * 7;
      const fresh = !this.U || this.U.length !== N;
      if (fresh) {
        this.U = new Float32Array(N); this.V = new Float32Array(N);
        this.gx = new Float32Array(N); this.gv = new Float32Array(N);
        this.start = new Float32Array(N);
      }
      this.valid = new Uint8Array(N); this.L = new Uint8Array(N); this.C = new Uint16Array(N); this.idx = new Int16Array(N).fill(-1);
      const rnd = J.rng(7);
      days.forEach((d, i) => {
        const k = d.col * 7 + d.row;
        this.valid[k] = 1; this.L[k] = d.level; this.C[k] = d.count; this.idx[k] = i;
        if (fresh) this.start[k] = d.col * 0.02 + rnd() * 0.06;
        else if (prev && prev[i] && prev[i].count !== d.count) this.V[k] += (d.count > prev[i].count ? 1 : -1) * 6; // live update: nudge changed cells
      });
      this.last = days.length - 1;
      this.layout();
    }

    layout() {
      if (!this.days) return;
      const w = this.wrap.clientWidth || 800;
      this.pitch = clamp((w - this.ox - 10) / this.cols, 15, 26);
      const W = Math.ceil(this.ox + this.cols * this.pitch + 10), H = Math.ceil(this.oy + 7 * this.pitch + 10);
      this.W = W; this.H = H;
      this.cv.width = W * this.dpr; this.cv.height = H * this.dpr;
      this.cv.style.width = W + 'px'; this.cv.style.height = H + 'px';
      if (!this.scrolled && W > w) { this.wrap.scrollLeft = W; this.scrolled = true; }
    }

    onDown(e) {
      const c = this.cellAt(e.clientX, e.clientY);
      if (!c) return;
      this.splash(c.fc, c.fr, 1);
      if (J.onPoke) J.onPoke(Math.max(0, Math.min(this.cols - 1, c.col)), Math.max(0, Math.min(6, c.row)), 1); // the Commons layer shares it
    }

    // push the membrane down around (fc, fr); strength f is relative to a normal finger poke
    splash(fc, fr, f = 1, color = null) {
      if (!this.U) return;
      for (let i = 0; i < this.U.length; i++) {
        const col = (i / 7) | 0, row = i % 7;
        const g = Math.exp(-((col - fc) ** 2 + (row - fr) ** 2) / (2 * 1.1 * 1.1));
        if (g > 0.02) this.V[i] -= 16 * f * g;
      }
      if (color) (this.rings || (this.rings = [])).push({ fc, fr, t: 0, color }); // a visitor's ring, in their colour
    }

    // a poke from another visitor: only worth simulating while the calendar is on screen
    remotePoke(col, row, f, color) {
      if (!this.vis || !this.days) return;
      this.splash(Math.min(col, this.cols - 1), row, f, color);
    }

    cellAt(cx, cy) {
      const r = this.cv.getBoundingClientRect();
      const fc = (cx - r.left - this.ox) / this.pitch - 0.5, fr = (cy - r.top - this.oy) / this.pitch - 0.5;
      if (fc < -1.5 || fr < -1.5 || fc > this.cols + 0.5 || fr > 7.5) return null;
      return { fc, fr, col: Math.round(fc), row: Math.round(fr) };
    }

    tick(dt) {
      if (!this.days) return;
      if (!this.vis) { // scrolled away: make sure the tooltip can't stay frozen on screen as a tiny white chip
        this.hover = -1; this.tipS.t = 0; this.tipS.step(dt);
        if (this.tipS.x < 0.02) this.tip.style.visibility = 'hidden';
        else this.tip.style.transform = `translate3d(${this.tipX.x}px,${this.tipY.x}px,0) scale(${Math.max(0, this.tipS.x)})`;
        return;
      }
      this.t += dt;
      const { U, V, valid, cols } = this; const N = U.length;
      const P = J.ptr;
      const c = P.inside && P.type !== 'touch' || P.down ? this.cellAt(P.x, P.y) : null;
      const D = P.down ? -2.1 : -0.95;

      // grow-in springs
      for (let i = 0; i < N; i++) {
        if (!valid[i]) continue;
        const tgt = this.t >= this.start[i] ? 1 : 0;
        const a = 110 * (tgt - this.gx[i]) - 7.5 * this.gv[i];
        const was = this.gv[i] === 0 && this.gx[i] === 0 && tgt === 1;
        this.gv[i] += a * dt; this.gx[i] += this.gv[i] * dt;
        if (was) V[i] -= REST[this.L[i]] * 4; // a little splash when a cell pops in
      }

      if (this.t > this.nextAmbient && !P.down) {
        this.nextAmbient = this.t + 4 + Math.random() * 4;
        let k, n = 0; do { k = (Math.random() * N) | 0; } while (!valid[k] && ++n < 30);
        V[k] -= 6;
      }

      // wave equation on the displacement field, sub-stepped for stability
      const steps = Math.max(1, Math.ceil(dt / (1 / 120))); const h = dt / steps;
      const A = this.A || (this.A = new Float32Array(N));
      for (let s = 0; s < steps; s++) {
        for (let col = 0; col < cols; col++) {
          for (let row = 0; row < 7; row++) {
            const i = col * 7 + row;
            if (!valid[i]) { A[i] = 0; continue; }
            const u = U[i];
            let lap = -4 * u;
            if (col > 0 && valid[i - 7]) lap += U[i - 7];
            if (col < cols - 1 && valid[i + 7]) lap += U[i + 7];
            if (row > 0) lap += U[i - 1];
            if (row < 6 && valid[i + 1]) lap += U[i + 1];
            let a = -26 * u - 2.2 * V[i] + 380 * lap;
            if (c) {
              const d2 = (col - c.fc) ** 2 + (row - c.fr) ** 2;
              if (d2 < 12) { const f = Math.exp(-d2 / (2 * 0.9 * 0.9)); a += 260 * f * (D - u); }
            }
            A[i] = a;
          }
        }
        for (let i = 0; i < N; i++) { V[i] += A[i] * h; U[i] = clamp(U[i] + V[i] * h, -3.2, 3.2); }
      }

      // hover cell + tooltip
      let hv = -1;
      if (c && c.col >= 0 && c.col < cols && c.row >= 0 && c.row < 7 && valid[c.col * 7 + c.row]) hv = c.col * 7 + c.row;
      if (hv !== this.hover) {
        this.hover = hv;
        if (hv >= 0) {
          const d = this.days[this.idx[hv]];
          this.tip.innerHTML = `<b>${d.count}</b> 次贡献 · <span>${md(d.date)}</span>`;
        }
      }
      this.tipS.t = hv >= 0 ? 1 : 0;
      this.tip.style.visibility = hv >= 0 || this.tipS.x > 0.02 ? 'visible' : 'hidden';
      this.tipX.t = P.x + 14; this.tipY.t = P.y - 46;
      this.tipX.step(dt); this.tipY.step(dt); this.tipS.step(dt);
      this.tip.style.transform = `translate3d(${this.tipX.x}px,${this.tipY.x}px,0) scale(${Math.max(0, this.tipS.x)})`;

      this.draw();
    }

    draw() {
      const { ctx, pitch: p, ox, oy, U, valid, cols } = this;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.W, this.H);

      // labels
      ctx.font = FONT; ctx.fillStyle = 'rgba(243,237,226,.45)'; ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      let lastM = -1;
      for (const d of this.days) {
        if (d.row !== 0 && !(d.col === 0)) continue;
        const m = +d.date.slice(5, 7);
        if (m !== lastM && (d.date.slice(8, 10) <= '07' || d.col === 0)) { ctx.fillText(m + '月', ox + d.col * p, oy - 14); lastM = m; }
      }
      ctx.textAlign = 'right';
      [['周一', 1], ['周三', 3], ['周五', 5]].forEach(([t, r]) => ctx.fillText(t, ox - 8, oy + r * p + p / 2));

      // cells (draw back to front: rows top→bottom)
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < cols; col++) {
          const i = col * 7 + row;
          if (!valid[i]) continue;
          const lv = this.L[i], g = this.gx[i], u = U[i];
          const sc = Math.max(0, lerp(0.22, REST[lv], g)) * (1 + 0.2 * u);
          const size = p * 0.84 * sc;
          if (size < 0.8) continue;
          const cx = ox + col * p + p / 2;
          const lift = u * p * 0.22 + g * lv * 0.7;
          const cy = oy + row * p + p / 2 - lift;
          const rad = size * 0.34;

          if (lv > 0 || Math.abs(u) > 0.12) {
            ctx.fillStyle = `rgba(0,0,0,${clamp(0.18 + Math.max(0, lift) * 0.02, 0, 0.4)})`;
            rr(ctx, cx - size / 2 + 0.5, cy - size / 2 + 2 + Math.max(0, lift) * 0.5, size, size, rad); ctx.fill();
          }
          const col3 = LV[lv];
          const lit = clamp(u * 0.2, -0.3, 0.35);
          const mix = lit >= 0 ? 255 : 0, a = Math.abs(lit);
          ctx.fillStyle = `rgb(${(col3[0] + (mix - col3[0]) * a) | 0},${(col3[1] + (mix - col3[1]) * a) | 0},${(col3[2] + (mix - col3[2]) * a) | 0})`;
          rr(ctx, cx - size / 2, cy - size / 2, size, size, rad); ctx.fill();
          if (lv > 0 && size > 6) {
            ctx.fillStyle = 'rgba(255,255,255,.34)';
            rr(ctx, cx - size * 0.34, cy - size * 0.38, size * 0.5, size * 0.2, size * 0.1); ctx.fill();
          }
          if (i === this.hover) {
            ctx.strokeStyle = 'rgba(243,237,226,.95)'; ctx.lineWidth = 1.6;
            rr(ctx, cx - size / 2 - 2, cy - size / 2 - 2, size + 4, size + 4, rad + 2); ctx.stroke();
          }
        }
      }
      // rings left by other visitors' pokes: expand and fade over ~0.9 s
      if (this.rings && this.rings.length) {
        const dt = 1 / 60;
        this.rings = this.rings.filter((r) => (r.t += dt) < 0.9);
        for (const r of this.rings) {
          const k = r.t / 0.9, e = 1 - (1 - k) * (1 - k);
          ctx.strokeStyle = r.color; ctx.globalAlpha = (1 - k) * 0.9; ctx.lineWidth = 2.4 * (1 - k) + 0.6;
          ctx.beginPath(); ctx.arc(ox + (r.fc + 0.5) * p, oy + (r.fr + 0.5) * p, p * (0.5 + e * 2.6), 0, 6.2832); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      // "today" ring
      const l = this.days[this.last]; const k = l.col * 7 + l.row;
      const pulse = 1 + Math.sin(this.t * 3.2) * 0.12;
      ctx.strokeStyle = 'rgba(243,237,226,.7)'; ctx.lineWidth = 1.4;
      const s2 = p * 0.84 * pulse + 5;
      rr(ctx, ox + l.col * p + p / 2 - s2 / 2, oy + l.row * p + p / 2 - s2 / 2 - U[k] * p * 0.22, s2, s2, s2 * 0.32); ctx.stroke();
    }
  }

  /* ============================== 2. bubble pit ============================== */
  class Pit {
    constructor(root, caption, legend) {
      this.root = root; this.cap = caption; this.legend = legend;
      this.bs = []; this.vis = false; this.t = 0; this.started = false;
      J.visible(root, (on) => { this.vis = on; if (on && !this.started) { this.started = true; } }, '0px');
      new ResizeObserver(() => { this.W = root.clientWidth; this.H = root.clientHeight; }).observe(root);
      this.W = root.clientWidth; this.H = root.clientHeight;
      root.addEventListener('pointerdown', (e) => {
        const el = e.target.closest('.bub'); if (!el) return;
        const b = el._b; const lp = this.local();
        b.drag = { gx: lp.x - b.x, gy: lp.y - b.y }; b.sq.kick(6); this.say(b);
        el.classList.add('is-held');
      });
      root.addEventListener('pointerover', (e) => { const el = e.target.closest('.bub'); if (el && !J.ptr.down) this.say(el._b); });
      J.tick((dt) => this.tick(dt));
    }

    local() { const r = this.root.getBoundingClientRect(); return { x: J.ptr.x - r.left, y: J.ptr.y - r.top }; }

    say(b) {
      const T = TYPES[b.g.type] || DEFAULT_TYPE;
      this.cap.innerHTML = `<b>${b.g.repo.split('/')[1]}</b> · ${T.zh}${b.g.n > 1 ? ` ×${b.g.n}` : ''} · ${md(b.g.day)}`;
    }

    set(groups) {
      this.root.querySelectorAll('.bub').forEach((n) => n.remove());
      this.bs = [];
      const rnd = J.rng(11);
      const used = new Set();
      groups.forEach((g, i) => {
        const T = TYPES[g.type] || DEFAULT_TYPE; used.add(g.type);
        const sc = this.W < 520 ? 0.74 : 1; // smaller bubbles in a phone-width pit
        const r = Math.round(clamp(30 + Math.sqrt(g.n) * 11, 30, 74) * sc);
        const el = document.createElement('div');
        el.className = 'bub'; el.style.width = el.style.height = r * 2 + 'px';
        el.style.setProperty('--bc', T.c); el.style.setProperty('--bf', T.fg);
        const name = g.repo.split('/')[1];
        el.innerHTML = `<div class="bub__in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:${Math.round(r * 0.5)}px;height:${Math.round(r * 0.5)}px">${T.ic}</svg>${r >= (sc < 1 ? 44 : 50) ? `<span class="bub__t">${name}</span>` : ''}${g.n > 1 ? `<span class="bub__n">×${g.n}</span>` : ''}</div>`;
        el.setAttribute('aria-label', `${name} ${T.zh}`);
        const b = { el, inn: el.firstChild, g, r, x: r + rnd() * Math.max(10, this.W - r * 2), y: -r - i * 74 - rnd() * 60, vx: (rnd() - 0.5) * 120, vy: 0, m: r * r, sq: new Spring(0, { k: 340, c: 10, eps: 0.003 }), nx: 0, ny: 1, drag: null };
        el.style.transform = `translate3d(${(b.x - r).toFixed(1)}px,${(b.y - r).toFixed(1)}px,0)`;
        el._b = b; this.bs.push(b); this.root.append(el);
      });
      this.legend.innerHTML = '';
      [...used].forEach((t) => {
        const T = TYPES[t] || DEFAULT_TYPE;
        const li = document.createElement('li'); li.style.setProperty('--bc', T.c);
        li.innerHTML = `<i></i>${T.zh}`; this.legend.append(li);
      });
      this.cap.textContent = '拖一拖、扔一扔 —— 每个气泡是某一天里的一类动作，越大代表越多。';
      this.started = this.vis;
    }

    tick(dt) {
      if (!this.vis || !this.started || !this.bs.length) return;
      const W = this.W - 2, H = this.H, e = 0.52, g = 1700; // 2px inset so bubbles never look clipped by the rounded wall
      const lp = this.local();
      if (!J.ptr.down) this.bs.forEach((b) => { if (b.drag) { b.drag = null; b.el.classList.remove('is-held'); } });
      const steps = Math.max(1, Math.ceil(dt / (1 / 120))); const h = dt / steps;
      for (let s = 0; s < steps; s++) {
        for (const b of this.bs) {
          if (b.drag) {
            const tx = clamp(lp.x - b.drag.gx, b.r + 2, W - b.r), ty = clamp(lp.y - b.drag.gy, b.r, H - b.r);
            b.vx = clamp((tx - b.x) * 22, -3200, 3200); b.vy = clamp((ty - b.y) * 22, -3200, 3200);
          } else { b.vy += g * h; b.vx *= 1 - 0.18 * h; }
          b.x += b.vx * h; b.y += b.vy * h;
          if (b.x < b.r + 2) { b.x = b.r + 2; if (b.vx < 0) { b.sq.kick(Math.min(9, -b.vx * 0.012)); b.nx = 1; b.ny = 0; b.vx *= -e; } }
          if (b.x > W - b.r) { b.x = W - b.r; if (b.vx > 0) { b.sq.kick(Math.min(9, b.vx * 0.012)); b.nx = 1; b.ny = 0; b.vx *= -e; } }
          if (b.y > H - b.r) {
            b.y = H - b.r;
            if (b.vy > 0) { if (b.vy > 160) b.sq.kick(Math.min(12, b.vy * 0.011)); b.nx = 0; b.ny = 1; b.vy *= -e; if (Math.abs(b.vy) < 40) b.vy = 0; }
            b.vx *= 1 - 3.2 * h;
          }
        }
        for (let pass = 0; pass < 3; pass++) for (let i = 0; i < this.bs.length; i++) {
          for (let j = i + 1; j < this.bs.length; j++) {
            const a = this.bs[i], b = this.bs[j];
            const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min || d2 === 0) continue;
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = min - d;
            const ia = a.drag ? 0 : 1 / a.m, ib = b.drag ? 0 : 1 / b.m, is = ia + ib || 1;
            a.x -= nx * ov * ia / is; a.y -= ny * ov * ia / is; b.x += nx * ov * ib / is; b.y += ny * ov * ib / is;
            const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (vn < 0) {
              const j2 = -(1 + e) * vn / is;
              if (!a.drag) { a.vx -= j2 * nx * ia; a.vy -= j2 * ny * ia; }
              if (!b.drag) { b.vx += j2 * nx * ib; b.vy += j2 * ny * ib; }
              const k = Math.min(10, -vn * 0.01);
              if (k > 0.4) { a.sq.kick(k); b.sq.kick(k); a.nx = nx; a.ny = ny; b.nx = nx; b.ny = ny; }
            }
          }
        }
      }
      for (const b of this.bs) {
        b.sq.step(dt);
        const q = clamp(b.sq.x * 0.05, -0.3, 0.3);
        const ang = Math.atan2(b.ny, b.nx);
        b.el.style.transform = `translate3d(${(b.x - b.r).toFixed(1)}px,${(b.y - b.r).toFixed(1)}px,0)`;
        b.inn.style.transform = `rotate(${ang}rad) scale(${(1 - q).toFixed(3)},${(1 + q).toFixed(3)}) rotate(${-ang}rad)`;
      }
    }
  }

  /* ============================== 3. languages ============================== */
  const LANG_C = { JavaScript: '#FFB81C', Python: '#4F6BFF', TypeScript: '#6E9BFF', 'C#': '#9B6BFF', HTML: '#FF5A3C', CSS: '#FF6FA8', Go: '#13C29A', Java: '#FF8A00', 'C++': '#FF6FA8' };
  const FALLBACK_C = ['#13C29A', '#FF6FA8', '#BFD4FF', '#FFB81C'];

  class Langs {
    constructor(bar, list) { this.bar = bar; this.list = list; this.segs = []; this.vis = false; this.hover = -1;
      J.visible(bar, (on) => { this.vis = on; }, '0px');
      bar.addEventListener('pointermove', (e) => {
        const el = e.target.closest('.seg'); this.hover = el ? this.segs.findIndex((s) => s.el === el) : -1;
      });
      bar.addEventListener('pointerleave', () => { this.hover = -1; });
      J.tick((dt) => this.tick(dt));
    }
    set(repos) {
      const count = {};
      repos.filter((r) => !r.f && r.l).forEach((r) => { count[r.l] = (count[r.l] || 0) + 1; });
      const entries = Object.entries(count).sort((a, b) => b[1] - a[1]);
      this.bar.innerHTML = '';
      this.segs = entries.map(([name, n], i) => {
        const el = document.createElement('div'); el.className = 'seg';
        el.style.setProperty('--sc', LANG_C[name] || FALLBACK_C[i % FALLBACK_C.length]);
        el.innerHTML = `<span class="seg__n">${name}</span><span class="seg__c">${n}</span>`;
        this.bar.append(el);
        const sp = new Spring(0.0001, { k: 150, c: 11, eps: 0.002 }); sp.t = n;
        return { el, n, sp };
      });
      this.total = entries.reduce((a, [, n]) => a + n, 0);
    }
    tick(dt) {
      if (!this.vis) return;
      this.acc = (this.acc || 0) + dt;
      const check = this.acc > 0.2; if (check) this.acc = 0;
      for (let i = 0; i < this.segs.length; i++) {
        const s = this.segs[i];
        if (check) s.el.classList.toggle('seg--v', s.el.clientWidth < 78); // too narrow for a label → write it sideways
        s.sp.t = s.n + (this.hover === i ? this.total * 0.9 : 0) + (this.hover >= 0 && this.hover !== i ? -s.n * 0.35 : 0);
        s.sp.step(dt);
        s.el.style.flexGrow = Math.max(0.05, s.sp.x).toFixed(3);
      }
    }
  }

  function ago(iso) {
    const d = Math.floor((Date.now() - new Date(iso)) / 86400000);
    if (d <= 0) return '今天';
    if (d === 1) return '昨天';
    if (d < 30) return d + ' 天前';
    if (d < 365) return Math.floor(d / 30) + ' 个月前';
    return Math.floor(d / 365) + ' 年前';
  }

  /* ============================== wiring ============================== */
  const mattress = new Mattress($('#membrane'), $('#membrane-wrap'), $('#tip'));
  const pit = new Pit($('#pit'), $('#pit-caption'), $('#pit-legend'));
  J.mattress = mattress;
  const langs = new Langs($('#lang-bar'), $('#repo-list'));
  let counted = false;

  function renderStats(st) {
    const set = (id, n, sub) => {
      const el = $(`#${id} .stat__n`); el.dataset.v = n; $(`#${id} .stat__s`).innerHTML = sub;
      if (counted && !el._counting) el.textContent = n;
    };
    set('st-total', st.total, '过去一年');
    set('st-active', st.active, `占全年 ${Math.round((st.active / st.span) * 100)}%`);
    set('st-streak', st.cur, `最长曾连续 ${st.longest} 天`);
    set('st-best', st.best.count, md(st.best.date));
    $('#gh-lead-n').dataset.v = st.total; if (counted && !$('#gh-lead-n')._counting) $('#gh-lead-n').textContent = st.total;
    $('#gh-busiest').textContent = `${st.busiest.m} 月`;
    $('#gh-busiest-n').textContent = st.busiest.v;
    const chip = $('#chip-total'); if (chip) chip.textContent = st.total;
  }

  function renderRepos(repos) {
    const list = $('#repo-list'); list.innerHTML = '';
    repos.filter((r) => !r.f).sort((a, b) => (a.p < b.p ? 1 : -1)).slice(0, 6).forEach((r) => {
      const li = document.createElement('li');
      li.innerHTML = `<a href="https://github.com/${LOGIN}/${r.n}" target="_blank" rel="noopener"><i style="--lc:${LANG_C[r.l] || '#CFC7B8'}"></i><b>${r.n}</b><span>${r.l || ''}</span><em>${ago(r.p)}</em></a>`;
      list.append(li);
    });
  }

  function apply(d, live) {
    const days = expand(d);
    const st = stats(days);
    renderStats(st);
    mattress.setData(days);
    const gs = groupEvents(d);
    const sig = gs.map((g) => g.repo + g.type + g.day + g.n).join();
    if (sig !== apply.sig) { apply.sig = sig; pit.set(gs); }
    langs.set(d.repos || []);
    renderRepos(d.repos || []);
    const when = new Date(d.fetchedAt);
    $('#gh-status').textContent = live ? '● 实时数据' : `○ 快照 · ${when.getMonth() + 1}月${when.getDate()}日`;
    $('#gh-status').dataset.live = live ? '1' : '0';
  }

  // count-ups the first time the stat row scrolls into view
  J.visible($('#stats'), (on) => {
    if (!on || counted) return; counted = true;
    document.querySelectorAll('[data-v]').forEach((el) => {
      J.countTo(el, +el.dataset.v);
    });
  }, '-60px');

  apply(window.GH_DATA, false);

  /* ---- live refresh (best effort; the snapshot above is always enough) ---- */
  async function getJSON(url) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 7000);
    try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
    finally { clearTimeout(t); }
  }
  (async () => {
    try {
      const [c, ev, rp] = await Promise.all([
        getJSON(`https://github-contributions-api.jogruber.de/v4/${LOGIN}?y=last`),
        getJSON(`https://api.github.com/users/${LOGIN}/events/public?per_page=100`).catch(() => null),
        getJSON(`https://api.github.com/users/${LOGIN}/repos?per_page=100&sort=pushed`).catch(() => null),
      ]);
      const base = window.GH_DATA;
      const d = {
        ...base, fetchedAt: new Date().toISOString(), from: c.contributions[0].date,
        counts: c.contributions.map((x) => x.count), levels: c.contributions.map((x) => x.level),
        events: ev ? ev.map((e) => [e.type, e.repo.name, e.created_at, e.payload?.size ?? e.payload?.commits?.length ?? 1]) : base.events,
        repos: rp ? rp.map((r) => ({ n: r.name, l: r.language, p: r.pushed_at, f: r.fork })) : base.repos,
      };
      apply(d, true);
    } catch (_) { /* offline or rate-limited: keep the snapshot */ }
  })();
})();
