/* ------------------------------------------------------------------
   Travel: every trip is a table of polaroids.
   Drag them, fling them, hit "tidy" to watch them spring home.
   Tap one and it springs open into the lightbox (FLIP with springs).
------------------------------------------------------------------- */
(() => {
  'use strict';
  const J = window.Jelly;
  const { Spring, clamp, Tossable } = J;
  const META = window.PHOTO_META, TRIPS = window.TRIPS;
  const root = document.getElementById('trips');

  const trips = [];
  const photoSrc = (t, p) => `img/travel/${t.id}/${p.n}.${p.video ? 'mp4' : 'webp'}`;
  const thumbSrc = (t, p) => `img/travel/${t.id}/${p.n}-t.webp`;
  const bigSrc = (t, p) => `img/travel/${t.id}/${p.n}.webp`;

  /* ============================== build ============================== */
  TRIPS.forEach((t, ti) => {
    const art = document.createElement('article');
    art.className = 'trip'; art.id = 'trip-' + t.id;
    art.style.setProperty('--tbg', t.bg); art.style.setProperty('--t1', t.colors[0]); art.style.setProperty('--t2', t.colors[1]); art.style.setProperty('--tape', t.tape);
    art.innerHTML = `
      <header class="trip__head">
        <div class="trip__no" data-pop>${t.no}<small>/ 03</small></div>
        <h3 class="trip__title jt jt--gummy">${t.en}</h3>
        <div class="trip__zh" data-pop><span>${t.zh}</span><em>${t.year} · ${t.photos.length} 张</em></div>
        <div class="trip__text" data-pop>
          <p class="trip__sub">${t.sub}</p>
          <p class="trip__blurb">${t.blurb}</p>
          <ul class="tags">${t.tags.map((x) => `<li>${x}</li>`).join('')}</ul>
          <button type="button" class="pillbtn trip__all" data-act="all" data-cursor="全部照片">查看${t.zh}全部 ${t.photos.length} 张照片 <span aria-hidden="true">→</span></button>
        </div>
      </header>
      <div class="table" role="group" aria-label="${t.en} 照片桌面">
        <div class="table__tools">
          <button type="button" data-act="tidy" data-cursor="整理">整理 <i>Tidy</i></button>
          <button type="button" data-act="scatter" data-cursor="撒开">撒开 <i>Toss</i></button>
          <button type="button" data-act="all" data-cursor="全部照片">全部 <i>All</i></button>
        </div>
      </div>`;
    root.append(art);
    const table = art.querySelector('.table');
    const T = { t, art, table, pols: [], W: 0, H: 0, started: false };
    trips.push(T);

    T.title = J.jelly(art.querySelector('.trip__title'), { colors: t.colors, drag: true, push: 0.26, delay: 0.1 });

    t.photos.forEach((p, i) => {
      const m = META[`${t.id}/${p.n}`];
      const aspect = clamp(m.w / m.h, 0.62, 1.62);
      const el = document.createElement('figure');
      el.className = 'pol'; el.style.setProperty('--ph', m.c);
      el.innerHTML = `<div class="pol__img" style="aspect-ratio:${aspect.toFixed(3)}">
          <img src="${thumbSrc(t, p)}" alt="${p.zh} ${p.en}" width="${m.w}" height="${m.h}" loading="lazy" decoding="async" draggable="false">
          ${p.video ? '<span class="pol__vid">▶ VIDEO</span>' : ''}
        </div>
        <figcaption><b>${p.zh}</b><i>${p.en}</i></figcaption>`;
      el.style.opacity = '0'; el.style.pointerEvents = 'none';
      el.dataset.cursor = '拖 · 扔 · 点开';
      table.append(el);
      const P = { p, i, el, aspect, w: 200, h: 260, tos: null };
      P.tos = new Tossable(el, {
        home: { x: 0, y: -900, r: 0 },
        bounds: () => ({ minX: 0, maxX: Math.max(0, T.W - P.w), minY: 0, maxY: Math.max(0, T.H - P.h) }),
        onTap: () => openLB(T, i),
      });
      T.pols.push(P);
    });

    table.querySelector('[data-act=tidy]').addEventListener('click', () => tidy(T));
    table.querySelector('[data-act=scatter]').addEventListener('click', () => scatter(T));
    art.querySelectorAll('[data-act=all]').forEach((b) => b.addEventListener('click', () => openSheet(T)));

    layout(T, true);
    new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting && !T.started) { T.started = true; drop(T); } });
    }, { rootMargin: '0px 0px -18% 0px' }).observe(table);
  });

  /* ============================== layout ============================== */
  function layout(T, first = false) {
    const W = T.table.clientWidth;
    if (!W) return;
    const cols = W >= 1080 ? 5 : W >= 820 ? 4 : W >= 540 ? 3 : 2;
    const pad = W < 540 ? 12 : 30, gap = W < 540 ? 6 : 12, toolsH = W < 540 ? 56 : 66;
    const slot = (W - pad * 2) / cols;
    const cw = Math.floor(slot * 1.04 - 2);
    const heights = new Array(cols).fill(pad + toolsH);
    const rnd = J.rng(T.t.id.length * 97 + 5);
    T.W = W;
    T.pols.forEach((P) => {
      P.w = cw; P.h = Math.round(12 + (cw - 24) / P.aspect + 58);
      P.el.style.setProperty('--w', cw + 'px');
      let c = 0; for (let k = 1; k < cols; k++) if (heights[k] < heights[c] - 6) c = k;
      const x = pad + c * slot + (slot - cw) / 2 + (rnd() - 0.5) * 18;
      const y = heights[c] + (rnd() - 0.5) * 10;
      heights[c] = y + P.h + gap;
      const r = (rnd() - 0.5) * 9;
      P.home = { x: clamp(x, 0, W - cw), y: Math.max(0, y), r };
    });
    T.H = Math.ceil(Math.max(...heights) + pad - gap);
    T.table.style.height = T.H + 'px';
    T.pols.forEach((P) => {
      if (first) { P.tos.home = { ...P.home }; P.tos.x.set(P.home.x); P.tos.y.set(P.home.y - 900); P.tos.r.set(P.home.r + (rnd() - 0.5) * 50); P.tos.render(); }
      else if (!T.started) { P.tos.home = { ...P.home }; P.tos.x.set(P.home.x); P.tos.y.set(P.home.y - 900); P.tos.render(); }
      else P.tos.setHome(P.home.x, P.home.y, P.home.r);
    });
  }

  let lastW = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === lastW) return; lastW = innerWidth;
    clearTimeout(layout.t); layout.t = setTimeout(() => trips.forEach((T) => layout(T)), 120);
  });

  function drop(T) {
    T.pols.forEach((P, i) => {
      P.tos.noWalls = true;
      setTimeout(() => {
        P.el.style.opacity = '1'; P.el.style.pointerEvents = '';
        P.tos.x.t = P.home.x; P.tos.home = { ...P.home };
        P.tos.seek();
        setTimeout(() => { P.tos.noWalls = false; }, 1400);
      }, 120 + i * 85);
    });
  }

  function tidy(T) {
    T.pols.forEach((P, i) => setTimeout(() => { P.tos.setHome(P.home.x, P.home.y, P.home.r); P.tos.el.style.zIndex = 20 + i; }, i * 40));
  }
  function scatter(T) {
    T.pols.forEach((P) => {
      const a = Math.random() * Math.PI * 2, s = 900 + Math.random() * 1500;
      P.tos.toss(Math.cos(a) * s, Math.sin(a) * s, (Math.random() - 0.5) * 360);
    });
  }

  /* ============================== lightbox ============================== */
  const lb = document.getElementById('lb');
  const bg = lb.querySelector('.lb__bg'), track = lb.querySelector('.lb__track');
  const capB = lb.querySelector('.lb__cap b'), capI = lb.querySelector('.lb__cap i'), capN = lb.querySelector('.lb__count');
  const btnPrev = lb.querySelector('.lb__prev'), btnNext = lb.querySelector('.lb__next'), btnX = lb.querySelector('.lb__x');

  const L = { open: false, T: null, i: 0, from: 0, slides: [], vw: 0, vh: 0, closing: false, drag: null, hold: false };
  // springs: track x, FLIP (dx, dy, sx, sy, rot), swipe-to-dismiss y, backdrop
  const tx = new Spring(0, { k: 190, c: 20, eps: 0.3 });
  const fdx = new Spring(0, { k: 150, c: 15, eps: 0.2 }), fdy = new Spring(0, { k: 150, c: 15, eps: 0.2 });
  const fsx = new Spring(1, { k: 150, c: 15, eps: 0.001 }), fsy = new Spring(1, { k: 150, c: 15, eps: 0.001 });
  const frot = new Spring(0, { k: 150, c: 15, eps: 0.02 });
  const dyS = new Spring(0, { k: 400, c: 30, eps: 0.2 });
  const bgS = new Spring(0, { k: 120, c: 18, eps: 0.002 });

  function fit(P) {
    const m = META[`${L.T.t.id}/${P.p.n}`];
    const bw = Math.min(L.vw * 0.92, 1400), bh = L.vh * 0.74;
    const s = Math.min(bw / m.w, bh / m.h);
    return { w: Math.round(m.w * s), h: Math.round(m.h * s) };
  }

  function buildSlides() {
    track.innerHTML = ''; L.slides = [];
    L.T.t.photos.forEach((p, i) => {
      const s = document.createElement('div'); s.className = 'lb__slide';
      const f = document.createElement('div'); f.className = 'lb__fig';
      s.append(f); track.append(s);
      L.slides.push({ s, f, p, loaded: false, el: null });
    });
    sizeSlides();
  }

  function sizeSlides() {
    L.vw = innerWidth; L.vh = innerHeight;
    L.slides.forEach((S, i) => {
      S.s.style.left = i * L.vw + 'px'; S.s.style.width = L.vw + 'px';
      const { w, h } = fit(L.T.pols[i]);
      S.f.style.width = w + 'px'; S.f.style.height = h + 'px'; S.fw = w; S.fh = h;
    });
  }

  function ensure(i) {
    const S = L.slides[i]; if (!S || S.loaded) return; S.loaded = true;
    const p = S.p, t = L.T.t;
    if (p.video) {
      const v = document.createElement('video');
      v.src = photoSrc(t, p); v.poster = bigSrc(t, p); v.loop = true; v.muted = true; v.playsInline = true; v.controls = true; v.autoplay = true;
      S.f.append(v); S.el = v;
    } else {
      const im = new Image(); im.alt = p.zh; im.draggable = false;
      im.src = thumbSrc(t, p); // instant blur-up, then swap to the large file
      const big = new Image(); big.onload = () => { im.src = big.src; im.classList.add('is-sharp'); }; big.src = bigSrc(t, p);
      S.f.append(im); S.el = im;
    }
  }

  function setCaption(pop = true) {
    const p = L.T.t.photos[L.i];
    capB.textContent = p.zh; capI.textContent = p.en; capN.textContent = `${L.i + 1} / ${L.T.t.photos.length}`;
    btnPrev.disabled = L.i === 0; btnNext.disabled = L.i === L.slides.length - 1;
    if (pop) { lb.classList.remove('cap-pop'); void lb.offsetWidth; lb.classList.add('cap-pop'); }
    [L.i - 1, L.i, L.i + 1].forEach(ensure);
    L.slides.forEach((S, k) => { if (S.el && S.el.tagName === 'VIDEO') { if (k === L.i) S.el.play().catch(() => {}); else S.el.pause(); } });
  }

  // geometry of the polaroid image of index i, relative to the final lightbox rect
  // the element a photo flies from / back to: a polaroid on the table, or a thumbnail in the "all photos" sheet
  const homeEl = (i) => (L.grid ? L.grid[i] : L.T.pols[i].el);
  function flipFrom(i) {
    const P = L.T.pols[i];
    const img = (L.grid ? L.grid[i] : P.el.querySelector('.pol__img')).getBoundingClientRect();
    const S = L.slides[i];
    const fcx = L.vw / 2, fcy = L.vh / 2 - 34;
    const rot = L.grid ? 0 : P.tos.r.x;
    return { dx: img.left + img.width / 2 - fcx, dy: img.top + img.height / 2 - fcy, sx: img.width / S.fw, sy: img.height / S.fh, rot };
  }

  function openLB(T, i, grid = null) {
    if (L.open) return;
    L.open = true; L.closing = false; L.T = T; L.i = L.from = i; L.grid = grid;
    lb.hidden = false; document.documentElement.classList.add('lb-open');
    buildSlides();
    tx.set(-i * L.vw);
    setCaption(false);
    const f = flipFrom(i);
    fdx.set(f.dx); fdy.set(f.dy); fsx.set(f.sx); fsy.set(f.sy); frot.set(f.rot); dyS.set(0); bgS.set(0);
    fdx.t = fdy.t = 0; fsx.t = fsy.t = 1; frot.t = 0; bgS.t = 1;
    homeEl(i).style.visibility = 'hidden';
    lb.classList.add('is-open');
    btnX.focus({ preventScroll: true });
  }

  function closeLB() {
    if (!L.open || L.closing) return;
    L.closing = true;
    const T = L.T;
    (L.grid || T.pols.map((P) => P.el)).forEach((el) => { el.style.visibility = ''; });
    const dst = homeEl(L.i);
    // the polaroid we land on stays hidden until we arrive
    dst.style.visibility = 'hidden'; L.dst = dst;
    // if the user swiped to another photo, the table may have scrolled out of view: fade instead of flying
    const r = dst.getBoundingClientRect();
    const onScreen = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    // bring the track to the current slide first (in case a swipe is in flight)
    tx.t = -L.i * L.vw;
    if (onScreen) {
      const f = flipFrom(L.i);
      fdx.t = f.dx; fdy.t = f.dy - dyS.x * 0; fsx.t = f.sx; fsy.t = f.sy; frot.t = f.rot;
      Object.assign(fdx, { k: 190, c: 20 }); Object.assign(fdy, { k: 190, c: 20 });
    } else { fsx.t = fsy.t = 0.6; }
    dyS.t = 0; bgS.t = 0;
    lb.classList.add('is-closing');
  }

  function finishClose() {
    L.open = false; L.closing = false;
    lb.hidden = true; lb.classList.remove('is-open', 'is-closing');
    document.documentElement.classList.remove('lb-open');
    if (L.dst) { L.dst.style.visibility = ''; L.dst = null; }
    L.grid = null;
    L.slides.forEach((S) => { if (S.el && S.el.tagName === 'VIDEO') S.el.pause(); });
    track.innerHTML = ''; L.slides = [];
    Object.assign(fdx, { k: 150, c: 15 }); Object.assign(fdy, { k: 150, c: 15 });
  }

  function go(i, v = 0) {
    i = clamp(i, 0, L.slides.length - 1);
    if (i !== L.i) { L.i = i; setCaption(); }
    tx.t = -L.i * L.vw; tx.v = v;
  }

  btnX.addEventListener('click', closeLB);
  btnPrev.addEventListener('click', () => go(L.i - 1));
  btnNext.addEventListener('click', () => go(L.i + 1));
  addEventListener('keydown', (e) => {
    if (!L.open) { if (e.key === 'Escape' && sheet.open) closeSheet(); return; }
    if (e.key === 'Escape') closeLB();
    else if (e.key === 'ArrowRight') go(L.i + 1);
    else if (e.key === 'ArrowLeft') go(L.i - 1);
  });
  addEventListener('resize', () => { if (L.open) { sizeSlides(); tx.set(-L.i * L.vw); } });

  // gestures: horizontal swipe = navigate (rubber-banded at the ends), vertical = pull down to dismiss
  track.addEventListener('pointerdown', (e) => {
    if (L.closing || e.target.closest('video')) return;
    L.drag = { x0: e.clientX, y0: e.clientY, axis: null, base: tx.x, id: e.pointerId, t0: performance.now() };
    track.setPointerCapture(e.pointerId);
  });
  track.addEventListener('pointermove', (e) => {
    const d = L.drag; if (!d) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.axis && Math.hypot(dx, dy) > 8) d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (d.axis === 'x') {
      let off = dx; const atStart = L.i === 0 && dx > 0, atEnd = L.i === L.slides.length - 1 && dx < 0;
      if (atStart || atEnd) off = dx * 0.32;
      Object.assign(tx, { k: 700, c: 44 }); tx.t = -L.i * L.vw + off;
    } else if (d.axis === 'y') {
      Object.assign(dyS, { k: 600, c: 40 }); dyS.t = dy * 0.9; bgS.t = clamp(1 - Math.abs(dy) / (L.vh * 0.8), 0.25, 1);
    }
  });
  const endDrag = (e) => {
    const d = L.drag; if (!d) return; L.drag = null;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    Object.assign(tx, { k: 190, c: 20 }); Object.assign(dyS, { k: 400, c: 30 });
    if (d.axis === 'x') {
      const v = tx.v;
      if (dx < -70 || v < -700) go(L.i + 1, v); else if (dx > 70 || v > 700) go(L.i - 1, v); else go(L.i, v);
    } else if (d.axis === 'y') {
      if (Math.abs(dy) > 110) { dyS.t = dy > 0 ? L.vh : -L.vh; closeLB(); } else { dyS.t = 0; bgS.t = 1; }
    } else if (!e.target.closest('.lb__fig') && !e.target.closest('button')) {
      closeLB(); // tap on the backdrop
    }
  };
  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);

  J.tick((dt) => {
    if (!L.open) return;
    tx.step(dt); fdx.step(dt); fdy.step(dt); fsx.step(dt); fsy.step(dt); frot.step(dt); dyS.step(dt); bgS.step(dt);
    track.style.transform = `translate3d(${tx.x.toFixed(1)}px,0,0)`;
    bg.style.opacity = clamp(bgS.x, 0, 1).toFixed(3);
    lb.style.setProperty('--ui', clamp(bgS.x, 0, 1).toFixed(3));
    const S = L.slides[L.i];
    if (S) {
      const sq = 1 - clamp(Math.abs(dyS.x) / L.vh, 0, 0.5) * 0.35;
      S.f.style.transform = `translate(-50%,-50%) translate3d(${fdx.x.toFixed(1)}px,${(fdy.x + dyS.x).toFixed(1)}px,0) rotate(${frot.x.toFixed(2)}deg) scale(${(fsx.x * sq).toFixed(4)},${(fsy.x * sq).toFixed(4)})`;
    }
    if (L.closing && fdx.settled && fdy.settled && fsx.settled && fsy.settled && bgS.settled) finishClose();
  });

  /* ============================== "all photos" sheet ============================== */
  // a contact sheet of every photo in a trip; it springs up from the bottom, tap a thumbnail to open the lightbox from it
  const sheet = { open: false, T: null, items: [] };
  const sh = document.createElement('div');
  sh.className = 'sheet'; sh.hidden = true;
  sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = `<div class="sheet__bg"></div>
    <div class="sheet__panel">
      <header class="sheet__head">
        <div><small class="sheet__no"></small><h3 class="sheet__title"></h3><p class="sheet__meta"></p></div>
        <button type="button" class="sheet__x" aria-label="关闭">×</button>
      </header>
      <div class="sheet__scroll"><div class="sheet__grid"></div></div>
    </div>`;
  document.body.append(sh);
  const shGrid = sh.querySelector('.sheet__grid'), shScroll = sh.querySelector('.sheet__scroll'), shX = sh.querySelector('.sheet__x');

  function openSheet(T) {
    if (sheet.open) return;
    sheet.open = true; sheet.T = T;
    const t = T.t;
    sh.style.setProperty('--tbg', t.bg); sh.style.setProperty('--t1', t.colors[0]); sh.style.setProperty('--t2', t.colors[1]);
    sh.setAttribute('aria-label', `${t.zh}全部照片`);
    sh.querySelector('.sheet__no').textContent = `${t.no} / 03 · ${t.en}`;
    sh.querySelector('.sheet__title').textContent = `${t.zh} · 全部照片`;
    sh.querySelector('.sheet__meta').textContent = `${t.year} · 共 ${t.photos.length} 张 · 点一张放大`;
    shGrid.innerHTML = ''; sheet.items = [];
    t.photos.forEach((p, i) => {
      const m = META[`${t.id}/${p.n}`];
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sheet__item'; b.style.setProperty('--i', i); b.style.setProperty('--ph', m.c);
      b.setAttribute('aria-label', `${p.zh} ${p.en}`);
      b.innerHTML = `<span class="sheet__img" style="aspect-ratio:${(m.w / m.h).toFixed(3)}"><img src="${thumbSrc(t, p)}" alt="" width="${m.w}" height="${m.h}" loading="lazy" decoding="async" draggable="false">${p.video ? '<span class="pol__vid">▶ VIDEO</span>' : ''}</span><span class="sheet__cap"><b>${p.zh}</b><i>${p.en}</i></span>`;
      b.addEventListener('click', () => openLB(T, i, sheet.items.map((x) => x.querySelector('.sheet__img'))));
      shGrid.append(b); sheet.items.push(b);
    });
    shScroll.scrollTop = 0;
    sh.hidden = false; document.documentElement.classList.add('sheet-open');
    void sh.offsetWidth; sh.classList.add('is-open');
    shX.focus({ preventScroll: true });
  }
  function closeSheet() {
    if (!sheet.open) return;
    sheet.open = false; sh.classList.remove('is-open');
    setTimeout(() => {
      if (sheet.open) return;
      sh.hidden = true; document.documentElement.classList.remove('sheet-open'); shGrid.innerHTML = '';
    }, 520);
  }
  shX.addEventListener('click', closeSheet);
  sh.querySelector('.sheet__bg').addEventListener('click', closeSheet);
})();
