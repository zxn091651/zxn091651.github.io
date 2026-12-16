/* ------------------------------------------------------------------
   Jelly · spring physics core
   Everything that bounces on this site is built from the primitives here:
   Spring, a shared rAF loop, pointer + scroll tracking, a spring-scroll,
   count-up numbers, and a CSS linear() spring-easing generator.
   Classic script (no modules) so the site also works from file://.
------------------------------------------------------------------- */
(() => {
  'use strict';
  const J = (window.Jelly = window.Jelly || {});

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  J.clamp = clamp;
  J.lerp = lerp;
  J.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  J.fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  // seeded RNG so layouts are stable between visits
  J.rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------------- Spring ---------------- */
  class Spring {
    constructor(x = 0, o = {}) {
      this.x = x; this.v = 0; this.t = x;
      this.k = o.k ?? 170;
      this.c = o.c ?? 14;
      this.eps = o.eps ?? 0.01;
      if (J.reduced) this.c = Math.max(this.c, 2 * Math.sqrt(this.k)); // no overshoot
    }
    step(dt) {
      const n = Math.max(1, Math.ceil((dt * Math.sqrt(this.k)) / 0.35));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        this.v += (this.k * (this.t - this.x) - this.c * this.v) * h;
        this.x += this.v * h;
      }
      return this.x;
    }
    get settled() { return Math.abs(this.v) < this.eps && Math.abs(this.t - this.x) < this.eps; }
    set(x) { this.x = this.t = x; this.v = 0; return this; }
    to(t) { this.t = t; return this; }
    kick(v) { this.v += v; return this; }
  }
  J.Spring = Spring;

  /* ---------------- shared frame loop ---------------- */
  const subs = new Set();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;
    for (const f of subs) f(dt, now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  J.tick = (f) => { subs.add(f); return () => subs.delete(f); };
  J._subs = subs; // exposed for profiling in devtools

  /* ---------------- pointer ---------------- */
  const P = (J.ptr = { x: -9999, y: -9999, vx: 0, vy: 0, down: false, inside: false, type: 'mouse', moved: false });
  let px = P.x, py = P.y;
  addEventListener('pointermove', (e) => {
    P.x = e.clientX; P.y = e.clientY; P.type = e.pointerType; P.inside = true; P.moved = true;
  }, { passive: true });
  addEventListener('pointerdown', (e) => {
    P.x = e.clientX; P.y = e.clientY; P.type = e.pointerType; P.down = true; P.inside = true; px = P.x; py = P.y;
  }, { passive: true });
  const up = () => { P.down = false; };
  addEventListener('pointerup', up, { passive: true });
  addEventListener('pointercancel', up, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { P.inside = false; });
  J.tick((dt) => {
    const nvx = (P.x - px) / dt, nvy = (P.y - py) / dt;
    P.vx = lerp(P.vx, clamp(nvx, -6000, 6000), 0.35);
    P.vy = lerp(P.vy, clamp(nvy, -6000, 6000), 0.35);
    px = P.x; py = P.y;
  });

  /* ---------------- scroll velocity + spring scroll ---------------- */
  const S = (J.scroll = { y: scrollY, v: 0, sv: 0 });
  let sy = scrollY;
  J.tick((dt) => {
    const y = scrollY;
    const raw = (y - sy) / dt;
    S.v = lerp(S.v, clamp(raw, -5000, 5000), 0.25);
    S.y = y; sy = y;
  });

  let scrollAnim = null;
  J.scrollTo = (target) => {
    const max = document.documentElement.scrollHeight - innerHeight;
    target = clamp(target, 0, max);
    if (J.reduced) { scrollTo(0, target); return; }
    const sp = new Spring(scrollY, { k: 64, c: 11.5, eps: 0.3 }); // ζ≈0.72 → a soft overshoot
    sp.t = target;
    scrollAnim = sp;
  };
  J.tick((dt) => {
    if (!scrollAnim) return;
    scrollAnim.step(dt);
    scrollTo(0, scrollAnim.x);
    if (scrollAnim.settled) { scrollTo(0, scrollAnim.t); scrollAnim = null; }
  });
  const cancelScroll = () => { scrollAnim = null; };
  addEventListener('wheel', cancelScroll, { passive: true });
  addEventListener('touchstart', cancelScroll, { passive: true });
  addEventListener('keydown', (e) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) cancelScroll(); });

  /* ---------------- visibility helper ---------------- */
  J.visible = (el, cb, margin = '120px') => {
    const st = { on: false };
    new IntersectionObserver((es) => {
      for (const e of es) { st.on = e.isIntersecting; cb && cb(st.on); }
    }, { rootMargin: margin }).observe(el);
    return st;
  };

  /* ---------------- count-up with overshoot ---------------- */
  // The target is re-read from el.dataset.v on every frame, so fresh data that arrives mid-count
  // (the live GitHub refresh) retargets the spring instead of being overwritten by a stale number.
  J.countTo = (el, target, o = {}) => {
    const fmt = o.fmt || ((n) => Math.round(n).toLocaleString('en-US'));
    const sp = new Spring(0, { k: 46, c: 7.2, eps: 0.02 });
    const want = () => (el.dataset.v !== undefined ? +el.dataset.v : target);
    sp.t = want();
    el._counting = true;
    const off = J.tick((dt) => {
      sp.t = want();
      sp.step(dt);
      el.textContent = fmt(Math.max(0, sp.x));
      if (sp.settled) { el.textContent = fmt(sp.t); el._counting = false; off(); }
    });
  };

  /* ---------------- CSS spring easing (linear()) ---------------- */
  J.springEase = (k, c) => {
    const sp = new Spring(0, { k, c, eps: 0.0005 });
    sp.c = c; sp.t = 1;
    const pts = []; const dt = 1 / 120; let t = 0;
    while (t < 4) {
      sp.step(dt); t += dt;
      pts.push(+sp.x.toFixed(4));
      if (sp.settled && t > 0.1) break;
    }
    const dur = t;
    const stride = Math.max(1, Math.floor(pts.length / 48));
    const out = [0];
    for (let i = stride - 1; i < pts.length; i += stride) out.push(pts[i]);
    out.push(1);
    return { css: `linear(${out.join(',')})`, dur: +dur.toFixed(2) };
  };
  if (CSS.supports('transition-timing-function', 'linear(0, 1)')) {
    const a = J.springEase(190, 13), b = J.springEase(120, 11);
    const r = document.documentElement.style;
    r.setProperty('--spring', a.css); r.setProperty('--spring-dur', a.dur + 's');
    r.setProperty('--spring-soft', b.css); r.setProperty('--spring-soft-dur', b.dur + 's');
  }

  /* ---------------- boing: impulse helper for squash springs ---------------- */
  J.squashTransform = (vx, vy, max = 0.34, div = 2200) => {
    const sp = Math.hypot(vx, vy);
    if (sp < 30) return '';
    const s = Math.min(max, sp / div);
    const a = Math.atan2(vy, vx);
    return `rotate(${a}rad) scale(${1 + s},${1 - s * 0.72}) rotate(${-a}rad)`;
  };
})();
