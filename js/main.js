/* ------------------------------------------------------------------
   Page glue: cover toys (mascot, stickers, sling), nav blob, cursor,
   scroll jelly, marquee, reveal-on-scroll, footer boing.
------------------------------------------------------------------- */
(() => {
  'use strict';
  const J = window.Jelly;
  const { Spring, clamp, lerp } = J;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ============================== headings ============================== */
  const CANDY = ['#FF5A3C', '#FFB81C', '#3A57FF', '#13C29A', '#8F5BFF', '#FF6FA8'];
  J.jelly($('.cover__name'), { colors: CANDY, drag: true, push: 0.3, delay: 0.25, k: 120, c: 9 });
  $$('[data-jelly]').forEach((el) => J.jelly(el, { drag: false, push: 0.22, k: 130, c: 9.5 }));
  J.jelly($('.foot__big'), { colors: CANDY, drag: true, push: 0.26 });

  /* ============================== reveal-on-scroll ============================== */
  const pops = $$('[data-pop]');
  const seen = new Map();
  pops.forEach((el) => {
    const par = el.parentElement; const n = (seen.get(par) || 0); seen.set(par, n + 1);
    el.style.setProperty('--d', (n * 0.075).toFixed(3) + 's');
  });
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  pops.forEach((el) => io.observe(el));

  /* ============================== nav blob ============================== */
  const nav = $('.nav'), links = $$('.nav a'), blob = $('.nav__blob');
  const secs = links.map((a) => $(a.getAttribute('href')));
  const bl = new Spring(0, { k: 200, c: 19, eps: 0.05 }), br = new Spring(0, { k: 200, c: 19, eps: 0.05 });
  let active = -1;
  function setActive(i, instant) {
    if (i === active) return;
    active = i;
    links.forEach((a, k) => a.toggleAttribute('aria-current', k === i));
    const a = links[i]; const l = a.offsetLeft, r = a.offsetLeft + a.offsetWidth;
    // the leading edge snaps ahead, the trailing edge drags behind → liquid stretch
    const goingRight = r > br.t;
    Object.assign(br, goingRight ? { k: 330, c: 24 } : { k: 150, c: 15 });
    Object.assign(bl, goingRight ? { k: 150, c: 15 } : { k: 330, c: 24 });
    bl.t = l; br.t = r;
    if (instant) { bl.set(l); br.set(r); }
  }
  let tops = [];
  const measure = () => { tops = secs.map((s) => s.offsetTop); };
  addEventListener('resize', () => { measure(); const a = links[active]; if (a) { bl.t = a.offsetLeft; br.t = a.offsetLeft + a.offsetWidth; } });
  new ResizeObserver(measure).observe(document.body);
  measure();
  links.forEach((a, i) => a.addEventListener('click', (e) => {
    e.preventDefault();
    J.scrollTo(i === 0 ? 0 : secs[i].offsetTop);
  }));
  J.tick((dt) => {
    const probe = scrollY + innerHeight * 0.42;
    let cur = 0; tops.forEach((t, i) => { if (probe >= t) cur = i; });
    setActive(cur, active === -1);
    J.section = cur; // the soundtrack follows the section you're in
    bl.step(dt); br.step(dt);
    const stretch = clamp(Math.abs(br.v - bl.v) / 4000, 0, 0.18);
    blob.style.transform = `translate3d(${bl.x.toFixed(2)}px,0,0) scaleY(${(1 - stretch).toFixed(3)})`;
    blob.style.width = Math.max(10, br.x - bl.x).toFixed(2) + 'px';
    nav.classList.toggle('is-scrolled', scrollY > 40);
  });
  document.fonts.ready.then(() => { const a = links[Math.max(active, 0)]; bl.set(a.offsetLeft); br.set(a.offsetLeft + a.offsetWidth); bl.t = bl.x; br.t = br.x; });

  /* ============================== scroll jelly ============================== */
  const wobs = $$('[data-wob]');
  const wob = new Spring(0, { k: 150, c: 8.5, eps: 0.002 });
  J.tick((dt) => {
    wob.t = J.reduced ? 0 : clamp(J.scroll.v / 2200, -1, 1);
    wob.step(dt);
    const w = wob.x;
    if (Math.abs(w) < 0.002 && wob.settled) { if (wobs._on) { wobs.forEach((e) => { e.style.transform = ''; }); wobs._on = false; } return; }
    wobs._on = true;
    const t = `skewY(${(w * 2.2).toFixed(3)}deg) scaleY(${(1 + Math.abs(w) * 0.05).toFixed(4)})`;
    wobs.forEach((e) => { e.style.transform = t; });
  });

  /* ============================== marquee ============================== */
  $$('.marquee').forEach((m) => {
    const track = $('.marquee__track', m);
    let x = 0, dir = -1, vel = 0;
    J.tick((dt) => {
      const w = track.scrollWidth / 2; if (!w) return;
      const sv = J.scroll.v;
      if (Math.abs(sv) > 120) dir = sv > 0 ? -1 : 1;
      const speed = (J.reduced ? 0 : 60) + Math.min(1400, Math.abs(sv) * 0.55);
      vel = lerp(vel, dir * speed, 0.08);
      x += vel * dt;
      if (x <= -w) x += w; if (x > 0) x -= w;
      track.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
    });
  });

  /* ============================== cursor ============================== */
  if (J.fine && !J.reduced) {
    document.documentElement.classList.add('has-cursor');
    const dot = $('.cur-dot'), ring = $('.cur-ring'), lab = $('.cur-label');
    const rx = new Spring(-100, { k: 420, c: 30, eps: 0.1 }), ry = new Spring(-100, { k: 420, c: 30, eps: 0.1 });
    const rs = new Spring(1, { k: 260, c: 17, eps: 0.002 });
    const ls = new Spring(0, { k: 300, c: 18, eps: 0.002 });
    let text = '', big = false, hasText = false, shown = false;
    addEventListener('pointerover', (e) => {
      const c = e.target.closest && e.target.closest('[data-cursor]');
      const a = e.target.closest && e.target.closest('a,button,[role=button]');
      text = c ? c.dataset.cursor : ''; hasText = !!text;
      big = !!(c || a);
      if (hasText) lab.textContent = text;
    });
    J.tick((dt) => {
      const P = J.ptr;
      if (!shown && P.moved) { shown = true; document.documentElement.classList.add('cur-on'); }
      rx.t = P.x; ry.t = P.y;
      rx.step(dt); ry.step(dt);
      rs.t = P.down ? 0.7 : big ? (hasText ? 1.9 : 1.5) : 1; rs.step(dt);
      ls.t = hasText && P.inside ? 1 : 0; ls.step(dt);
      dot.style.transform = `translate3d(${P.x}px,${P.y}px,0)`;
      const sq = J.squashTransform(rx.v, ry.v, 0.4, 2600);
      ring.style.transform = `translate3d(${rx.x.toFixed(1)}px,${ry.x.toFixed(1)}px,0) ${sq} scale(${rs.x.toFixed(3)})`;
      lab.style.transform = `translate3d(${(rx.x + 22).toFixed(1)}px,${(ry.x + 18).toFixed(1)}px,0) scale(${Math.max(0, ls.x).toFixed(3)})`;
    });
  }

  /* ============================== cover: stickers ============================== */
  const cover = $('#cover');
  const stickersEl = $('.stickers');
  window.COVER_STICKERS.forEach((s, i) => {
    const trip = window.TRIPS.find((t) => t.id === s.trip);
    const m = window.PHOTO_META[`${s.trip}/${s.n}`];
    const wrap = document.createElement('div');
    wrap.className = `stk stk--${i + 1}`;
    wrap.innerHTML = `<figure class="pol pol--sticker" data-cursor="拖我 · 点开 ${s.label}">
      <div class="pol__img" style="aspect-ratio:${(m.w / m.h).toFixed(3)};--ph:${m.c}"><img src="img/travel/${s.trip}/${s.n}-t.webp" alt="${s.label}" draggable="false"></div>
      <figcaption><b>${s.label}</b><i>${trip.en}</i></figcaption></figure>`;
    stickersEl.append(wrap);
    const fig = wrap.firstElementChild;
    const rot = [-8, 6, 4][i];
    const t = new J.Tossable(fig, {
      home: { x: 0, y: 0, r: rot },
      bounds: () => {
        const c = cover.getBoundingClientRect(), r = wrap.getBoundingClientRect();
        // the wrapper is never moved by tossing (only the figure is), so r is the rest rect
        const ox = r.left - c.left, oy = r.top - c.top;
        return { minX: -ox, maxX: c.width - ox - fig.offsetWidth, minY: -oy, maxY: c.height - oy - fig.offsetHeight };
      },
      onTap: () => J.scrollTo($('#trip-' + s.trip).getBoundingClientRect().top + scrollY - 90),
    });
    t.r.set(rot);
    // entrance: drop in from above the cover, then become a normal tossable
    wrap.style.opacity = '0'; fig.style.pointerEvents = 'none';
    setTimeout(() => {
      wrap.style.opacity = '1'; fig.style.pointerEvents = '';
      t.noWalls = true; t.y.set(-420); t.r.set(rot + (i - 1) * 40); t.seek();
      setTimeout(() => { t.noWalls = false; }, 1500);
    }, 700 + i * 160);
    // pointer parallax on the (untransformed-by-toss) wrapper
    const depth = [26, 38, 18][i];
    const px = new Spring(0, { k: 60, c: 9, eps: 0.05 }), py = new Spring(0, { k: 60, c: 9, eps: 0.05 });
    J.tick((dt) => {
      if (!J.fine) return;
      const on = J.ptr.moved && J.ptr.inside;
      const nx = on ? clamp((J.ptr.x / innerWidth - 0.5) * 2, -1, 1) : 0, ny = on ? clamp((J.ptr.y / innerHeight - 0.5) * 2, -1, 1) : 0;
      px.t = -nx * depth; py.t = -ny * depth * 0.7;
      px.step(dt); py.step(dt);
      wrap.style.transform = `translate3d(${px.x.toFixed(2)}px,${py.x.toFixed(2)}px,0)`;
    });
  });

  /* ============================== cover: mascot ============================== */
  (() => {
    const m = $('.mascot'), img = $('img', m);
    const rot = new Spring(0, { k: 90, c: 8, eps: 0.02 });
    const jump = new Spring(0, { k: 150, c: 7.5, eps: 0.05 });
    const sq = new Spring(0, { k: 220, c: 9, eps: 0.002 });
    const kick = () => { jump.kick(-820); sq.kick(-7); rot.kick((Math.random() - 0.5) * 90); };
    m.addEventListener('pointerdown', kick);
    m.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); kick(); } });
    setTimeout(kick, 1500);
    J.tick((dt) => {
      const r = m.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const nx = clamp((J.ptr.x - (r.left + r.width / 2)) / (innerWidth * 0.5), -1, 1);
      rot.t = J.fine ? nx * -7 : 0;
      rot.step(dt); jump.step(dt); sq.step(dt);
      const s = sq.x * 0.02;
      img.style.transform = `translate3d(0,${jump.x.toFixed(2)}px,0) rotate(${rot.x.toFixed(2)}deg) scale(${(1 + s).toFixed(3)},${(1 - s).toFixed(3)})`;
    });
  })();

  /* ============================== cover: sling ============================== */
  (() => {
    const box = $('.sling'), ball = $('.sling__ball'), band = $('.sling__band');
    const hint = $('.sling__hint');
    const W = 220, AX = 40, BX = 180, AY = 120, R = 30; // posts sit low: you pull UP (away from GitHub) and let go, like a real slingshot
    const x = new Spring(110, { k: 260, c: 7, eps: 0.05 }), y = new Spring(AY, { k: 260, c: 7, eps: 0.05 });
    let drag = null, used = false, armed = false;
    ball.addEventListener('pointerdown', (e) => {
      ball.setPointerCapture(e.pointerId);
      const r = box.getBoundingClientRect();
      drag = { ox: r.left, oy: r.top, gx: e.clientX - r.left - x.x, gy: e.clientY - r.top - y.x };
      Object.assign(x, { k: 700, c: 46 }); Object.assign(y, { k: 700, c: 46 });
      used = true; hint.classList.add('is-off');
      box.classList.add('is-held');
    });
    addEventListener('pointermove', (e) => {
      if (!drag) return;
      let dx = e.clientX - drag.ox - drag.gx - 110, dy = e.clientY - drag.oy - drag.gy - AY;
      const len = Math.hypot(dx, dy), max = 150;
      if (len > max * 0.6) { const f = (max * 0.6 + (len - max * 0.6) * 0.35) / len; dx *= f; dy *= f; } // rubber resistance
      x.t = 110 + dx; y.t = AY + Math.min(26, dy);
      armed = dy < -70;
      box.classList.toggle('is-armed', armed);
    });
    const release = () => {
      if (!drag) return; drag = null;
      Object.assign(x, { k: 230, c: 7.5 }); Object.assign(y, { k: 230, c: 7.5 });
      x.t = 110; y.t = AY;
      box.classList.remove('is-held', 'is-armed');
      if (armed) { armed = false; setTimeout(() => J.scrollTo($('#github').offsetTop), 90); }
    };
    addEventListener('pointerup', release); addEventListener('pointercancel', release);
    ball.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); y.kick(900); setTimeout(() => J.scrollTo($('#github').offsetTop), 200); } });
    // gentle idle nudge (a little tug upward) so people discover it
    let n = 0;
    const nudge = () => { if (!used && n++ < 3) { y.kick(-520); setTimeout(nudge, 6500); } };
    setTimeout(nudge, 4200);
    J.tick((dt) => {
      const r = box.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      x.step(dt); y.step(dt);
      ball.style.transform = `translate3d(${(x.x - R).toFixed(1)}px,${(y.x - R).toFixed(1)}px,0)`;
      const stretch = clamp(Math.hypot(x.x - 110, y.x - AY) / 160, 0, 1);
      band.setAttribute('d', `M${AX} ${AY} L${x.x.toFixed(1)} ${y.x.toFixed(1)} L${BX} ${AY}`);
      band.style.strokeWidth = (7 - stretch * 4).toFixed(2);
    });
  })();

  /* ============================== footer boing ============================== */
  const top = $('.foot__top');
  if (top) top.addEventListener('click', () => J.scrollTo(0));

  /* ============================== cover chip ============================== */
  const chip = $('.chip-gh');
  if (chip) chip.addEventListener('click', (e) => { e.preventDefault(); J.scrollTo($('#github').offsetTop); });
})();
