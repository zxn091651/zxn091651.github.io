/* ------------------------------------------------------------------
   Jelly text: every letter is its own little body on springs.
   - drops in with gravity and squashes on impact
   - the pointer pushes letters away; they wobble back
   - (optional) grab a letter, stretch it, let go — neighbours follow like a chain
------------------------------------------------------------------- */
(() => {
  'use strict';
  const J = window.Jelly;
  const { Spring, clamp } = J;

  const groups = [];
  const owner = new WeakMap(); // .jl element -> letter

  function split(el) {
    const text = el.textContent;
    el.setAttribute('aria-label', text.trim());
    el.textContent = '';
    const frag = document.createDocumentFragment();
    const out = [];
    let word = null;
    for (const ch of [...text]) {
      if (ch === ' ') { frag.append(document.createTextNode(' ')); word = null; continue; }
      if (!word) {
        word = document.createElement('span');
        word.className = 'jw';
        word.setAttribute('aria-hidden', 'true');
        frag.append(word);
      }
      const l = document.createElement('span');
      l.className = 'jl';
      const i = document.createElement('span');
      i.className = 'jl__in';
      i.textContent = ch;
      i.dataset.ch = ch;
      l.append(i);
      word.append(l);
      out.push({ wrap: l, inn: i, ch });
    }
    el.append(frag);
    return out;
  }

  function makeLetter(raw, idx, g) {
    const o = g.opts;
    const L = {
      ...raw, idx, g,
      x: new Spring(0, { k: o.k, c: o.c }),
      y: new Spring(0, { k: o.k, c: o.c }),
      r: new Spring(0, { k: o.k * 1.1, c: o.c * 0.8 }),
      p: new Spring(0, { k: 260, c: 9, eps: 0.002 }), // squash pulse
      cx: 0, cy: 0, w: 0, h: 0,
      phase: o.intro && !J.reduced ? 'wait' : 'spring',
      vy: 0, delay: idx * 0.075 + (o.delay || 0), awake: true,
    };
    raw.inn.style.opacity = L.phase === 'wait' ? '0' : '1';
    owner.set(raw.wrap, L);
    return L;
  }

  J.jelly = (el, opts = {}) => {
    const o = Object.assign({ drag: false, push: 0.3, radius: 1.15, k: 120, c: 9, intro: true, colors: null, delay: 0 }, opts);
    const g = { el, opts: o, letters: [], vis: false, t: 0, grab: null, started: false };
    g.letters = split(el).map((raw, i) => makeLetter(raw, i, g));
    if (o.colors) g.letters.forEach((L, i) => L.inn.style.setProperty('--c', o.colors[i % o.colors.length]));
    groups.push(g);

    new IntersectionObserver((es) => {
      for (const e of es) { g.vis = e.isIntersecting; if (g.vis && !g.started) { g.started = true; g.t = 0; } }
    }, { rootMargin: '80px' }).observe(el);

    if (o.drag) bindDrag(g);
    else el.addEventListener('pointerdown', (e) => {
      const l = e.target.closest('.jl'); const L = l && owner.get(l);
      if (L) boing(L, 1);
    });
    return g;
  };

  function boing(L, amt = 1) {
    L.y.kick(-760 * amt);
    L.p.kick(14 * amt);
    L.r.kick((Math.random() - 0.5) * 120 * amt);
    L.awake = true;
  }

  function bindDrag(g) {
    const el = g.el;
    let down = null;
    el.style.touchAction = 'pan-y';
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const l = e.target.closest('.jl'); const L = l && owner.get(l);
      if (!L || L.phase !== 'spring') return;
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      down = { L, x0: e.clientX, y0: e.clientY, t0: performance.now(), gx: e.clientX - L.cx, gy: e.clientY - L.cy, moved: false };
      g.grab = down;
      L.x.k = 640; L.x.c = 40; L.y.k = 640; L.y.c = 40;
      L.awake = true;
      el.classList.add('is-grabbing');
    });
    const end = (e) => {
      if (!down) return;
      const { L } = down;
      const dist = Math.hypot(e.clientX - down.x0, e.clientY - down.y0);
      L.x.k = g.opts.k; L.x.c = g.opts.c * 0.62; L.y.k = g.opts.k; L.y.c = g.opts.c * 0.62; // let go → wobbly
      if (J.reduced) { L.x.c = 2 * Math.sqrt(L.x.k); L.y.c = 2 * Math.sqrt(L.y.k); }
      if (dist < 6 && performance.now() - down.t0 < 380) boing(L, 1);
      down = null; g.grab = null;
      el.classList.remove('is-grabbing');
      g.letters.forEach((q) => { q.x.k = g.opts.k; q.x.c = g.opts.c; q.y.k = g.opts.k; q.y.c = g.opts.c; if (q === L) { q.x.c = g.opts.c * 0.62; q.y.c = g.opts.c * 0.62; } });
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  /* ---------------- frame ---------------- */
  const IMPACT = 0.34; // bounce restitution on the intro drop
  J.tick((dt) => {
    const ptr = J.ptr;
    for (const g of groups) {
      if (!g.vis) continue;
      g.t += dt;
      const o = g.opts;

      // ---- read phase
      for (const L of g.letters) {
        const r = L.wrap.getBoundingClientRect();
        L.w = r.width; L.h = r.height; L.cx = r.left + r.width / 2; L.cy = r.top + r.height / 2;
      }
      const grab = g.grab;
      const usePtr = ptr.inside && (ptr.type !== 'touch') && !grab;

      // ---- write phase
      for (const L of g.letters) {
        if (L.phase === 'wait') {
          if (g.t >= L.delay) {
            L.phase = 'fall';
            L.y.set(-(o.dropH || Math.max(160, L.h * 1.9)));
            L.vy = 0;
            L.inn.style.opacity = '1';
          } else continue;
        }
        if (L.phase === 'fall') {
          const gy = Math.max(2600, L.h * 16);
          L.vy += gy * dt;
          L.y.x += L.vy * dt;
          L.p.step(dt);
          if (L.y.x >= 0) {
            const sp = L.vy;
            L.y.x = 0;
            L.p.kick(Math.min(16, sp * 0.016));
            L.vy = -sp * IMPACT;
            if (Math.abs(L.vy) < 70) { L.phase = 'spring'; L.y.set(0); }
          }
        } else {
          // forces
          let tx = 0, ty = 0, tr = 0;
          if (grab) {
            if (L === grab.L) {
              tx = ptr.x - L.cx - grab.gx; ty = ptr.y - L.cy - grab.gy;
              if (Math.hypot(ptr.x - grab.x0, ptr.y - grab.y0) > 5) grab.moved = true;
              tr = clamp(tx * 0.05, -28, 28);
            } else {
              const gl = grab.L; const dist = Math.abs(L.idx - gl.idx);
              const f = Math.pow(0.46, dist);
              tx = (ptr.x - gl.cx - grab.gx) * f; ty = (ptr.y - gl.cy - grab.gy) * f;
              tr = clamp(tx * 0.04, -18, 18);
            }
          } else if (usePtr) {
            const dx = L.cx - ptr.x, dy = L.cy - ptr.y;
            const d = Math.hypot(dx, dy) || 1;
            const R = L.h * o.radius;
            if (d < R) {
              const f = 1 - d / R;
              const push = f * f * L.h * o.push * 1.6;
              tx = (dx / d) * push; ty = (dy / d) * push * 0.8;
              tr = (dx / d) * f * 16;
              const sp = Math.hypot(ptr.vx, ptr.vy);
              if (sp > 500) { L.x.kick(ptr.vx * f * 0.006); L.y.kick(ptr.vy * f * 0.006); }
            }
          }
          L.x.t = tx; L.y.t = ty; L.r.t = tr;
          const live = !(L.x.settled && L.y.settled && L.r.settled && L.p.settled);
          if (!live && !L.awake) continue;
          L.x.step(dt); L.y.step(dt); L.r.step(dt); L.p.step(dt);
          L.awake = live;
        }
        const sq = J.squashTransform(L.x.v, L.y.v, 0.28, 3200);
        const p = L.p.x;
        L.inn.style.transform =
          `translate3d(${L.x.x.toFixed(2)}px,${L.y.x.toFixed(2)}px,0) rotate(${L.r.x.toFixed(2)}deg) ${sq} scale(${(1 + p).toFixed(3)},${(1 - p).toFixed(3)})`;
      }
    }
  });

  J.jellyLetters = () => groups;
})();
