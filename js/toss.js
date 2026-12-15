/* ------------------------------------------------------------------
   Tossable: grab it, drag it, fling it — it keeps its momentum, bounces off
   the walls of its container, and wobbles to rest. "Tidy" springs it home.
   Used by the polaroids on the travel tables and the stickers on the cover.
------------------------------------------------------------------- */
(() => {
  'use strict';
  const J = window.Jelly;
  const { Spring, clamp } = J;

  let Z = 20;
  const active = new Set();

  class Tossable {
    constructor(el, o = {}) {
      this.el = el;
      this.o = Object.assign({
        home: { x: 0, y: 0, r: 0 },
        bounds: null,           // () => {minX,maxX,minY,maxY}
        onTap: null,
        tilt: true,
      }, o);
      const h = this.o.home;
      this.home = { ...h };
      this.x = new Spring(h.x, { k: 110, c: 10, eps: 0.05 });
      this.y = new Spring(h.y, { k: 110, c: 10, eps: 0.05 });
      this.r = new Spring(h.r, { k: 150, c: 9, eps: 0.02 });
      this.s = new Spring(1, { k: 260, c: 16, eps: 0.0008 });
      this.q = new Spring(0, { k: 320, c: 11, eps: 0.002 });
      this.tx = new Spring(0, { k: 200, c: 15, eps: 0.02 });
      this.ty = new Spring(0, { k: 200, c: 15, eps: 0.02 });
      this.mode = 'rest';
      this.hover = false;
      this.hold = null;
      this.down = null;
      this.dirty = true;
      el.style.touchAction = 'auto';
      el.addEventListener('pointerdown', (e) => this.onDown(e));
      el.addEventListener('pointerup', (e) => this.onUp(e));
      el.addEventListener('pointercancel', (e) => this.onUp(e, true));
      el.addEventListener('pointerenter', () => { this.hover = true; this.wake(); });
      el.addEventListener('pointerleave', () => { this.hover = false; this.wake(); });
      el.addEventListener('contextmenu', (e) => { if (J.ptr.type === 'touch') e.preventDefault(); });
      el.addEventListener('dragstart', (e) => e.preventDefault());
      el.addEventListener('touchmove', (e) => { if (this.mode === 'drag') e.preventDefault(); }, { passive: false });
      this.wake();
    }

    wake() { active.add(this); }

    bounds() {
      return this.o.bounds ? this.o.bounds(this) : { minX: -1e5, maxX: 1e5, minY: -1e5, maxY: 1e5 };
    }

    setHome(x, y, r, seek = true) {
      this.home = { x, y, r };
      if (seek && this.mode !== 'drag') this.seek();
    }

    seek() {
      this.mode = 'seek';
      Object.assign(this.x, { k: 110, c: 10 }); Object.assign(this.y, { k: 110, c: 10 });
      this.x.t = this.home.x; this.y.t = this.home.y; this.r.t = this.home.r;
      if (J.reduced) { this.x.c = this.y.c = 2 * Math.sqrt(110); }
      this.wake();
    }

    snap() {
      this.mode = 'rest';
      this.x.set(this.home.x); this.y.set(this.home.y); this.r.set(this.home.r);
      this.dirty = true; this.wake();
    }

    toss(vx, vy, spin = 0) {
      this.mode = 'free';
      Object.assign(this.x, { k: 0, c: 2.3 }); Object.assign(this.y, { k: 0, c: 2.3 });
      this.x.v = vx; this.y.v = vy; this.r.v += spin;
      this.wake();
    }

    onDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      this.down = { x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType, id: e.pointerId, moved: false };
      this.el.style.zIndex = ++Z;
      if (e.pointerType === 'touch') {
        // hold ~170ms to pick a card up (a quick swipe still scrolls the page)
        this.hold = setTimeout(() => { this.hold = null; this.grab(e.pointerId, J.ptr.x, J.ptr.y); }, 170);
      } else {
        this.grab(e.pointerId, e.clientX, e.clientY);
      }
    }

    grab(id, px, py) {
      if (!this.down) return;
      try { this.el.setPointerCapture(id); } catch (_) { /* ignore */ }
      this.mode = 'drag';
      // use the coordinates of the event itself: J.ptr may still hold the previous position (no pointermove on touch)
      J.ptr.x = px; J.ptr.y = py;
      this.d0 = { x: this.x.x, y: this.y.x, px, py };
      Object.assign(this.x, { k: 560, c: 38 }); Object.assign(this.y, { k: 560, c: 38 });
      this.s.t = 1.08;
      this.el.classList.add('is-held');
      this.wake();
    }

    onUp(e, cancelled = false) {
      if (this.hold) { clearTimeout(this.hold); this.hold = null; }
      const d = this.down; this.down = null;
      if (!d) return;
      const dist = Math.hypot(e.clientX - d.x, e.clientY - d.y);
      const wasDrag = this.mode === 'drag';
      this.el.classList.remove('is-held');
      this.s.t = 1;
      if (!cancelled && dist < 7 && performance.now() - d.t < 420) {
        if (wasDrag) { this.mode = 'rest'; this.x.k = 110; this.y.k = 110; this.settleRest(); }
        if (this.o.onTap) this.o.onTap(this, e);
        return;
      }
      if (wasDrag) {
        const vx = clamp(this.x.v, -2800, 2800), vy = clamp(this.y.v, -2800, 2800);
        this.toss(vx, vy, vx * 0.04);
      }
    }

    settleRest() {
      this.mode = 'seek';
      this.x.t = this.x.x; this.y.t = this.y.x; this.r.t = this.home.r;
      this.wake();
    }

    step(dt) {
      const P = J.ptr;
      const b = this.bounds();
      if (this.mode === 'drag') {
        this.x.t = this.d0.x + (P.x - this.d0.px);
        this.y.t = this.d0.y + (P.y - this.d0.py);
        this.x.t = clamp(this.x.t, b.minX - 40, b.maxX + 40);
        this.y.t = clamp(this.y.t, b.minY - 40, b.maxY + 40);
        this.r.t = this.home.r * 0.3 + clamp(this.x.v * 0.012, -16, 16);
      } else if (this.mode === 'free') {
        this.r.t = this.home.r;
      }
      // abort touch hold if the finger moves (the user is scrolling)
      if (this.hold && this.down && Math.hypot(P.x - this.down.x, P.y - this.down.y) > 9) {
        clearTimeout(this.hold); this.hold = null;
      }

      this.x.step(dt); this.y.step(dt); this.r.step(dt); this.s.step(dt); this.q.step(dt);

      if (!this.noWalls && (this.mode === 'free' || this.mode === 'seek')) {
        // walls
        const e = 0.5;
        if (this.x.x < b.minX) { this.x.x = b.minX; if (this.x.v < 0) { this.q.kick(Math.min(10, -this.x.v * 0.01)); this.x.v *= -e; } }
        if (this.x.x > b.maxX) { this.x.x = b.maxX; if (this.x.v > 0) { this.q.kick(Math.min(10, this.x.v * 0.01)); this.x.v *= -e; } }
        if (this.y.x < b.minY) { this.y.x = b.minY; if (this.y.v < 0) { this.q.kick(Math.min(10, -this.y.v * 0.01)); this.y.v *= -e; } }
        if (this.y.x > b.maxY) { this.y.x = b.maxY; if (this.y.v > 0) { this.q.kick(Math.min(10, this.y.v * 0.01)); this.y.v *= -e; } }
      }
      if (this.mode === 'free' && Math.hypot(this.x.v, this.y.v) < 14) {
        this.x.v = this.y.v = 0;
        this.mode = 'rest'; this.x.k = 110; this.y.k = 110;
        this.x.t = this.x.x; this.y.t = this.y.x; this.r.t = this.home.r;
      }

      // hover tilt
      if (this.o.tilt && this.hover && this.mode !== 'drag' && P.type !== 'touch') {
        const r = this.el.getBoundingClientRect();
        const nx = clamp((P.x - (r.left + r.width / 2)) / (r.width / 2), -1, 1);
        const ny = clamp((P.y - (r.top + r.height / 2)) / (r.height / 2), -1, 1);
        this.tx.t = -ny * 9; this.ty.t = nx * 11;
        if (this.mode === 'rest') this.s.t = 1.045;
      } else {
        this.tx.t = 0; this.ty.t = 0;
        if (this.mode !== 'drag') this.s.t = 1;
      }
      this.tx.step(dt); this.ty.step(dt);
      this.render();

      const calm = this.x.settled && this.y.settled && this.r.settled && this.s.settled && this.q.settled && this.tx.settled && this.ty.settled;
      if (calm && (this.mode === 'rest' || this.mode === 'seek') && !this.hover) {
        this.mode = 'rest';
        return false;
      }
      return true;
    }

    render() {
      const q = this.q.x, s = this.s.x;
      const sq = J.squashTransform(this.x.v, this.y.v, 0.1, 9000);
      this.el.style.transform =
        `translate3d(${this.x.x.toFixed(2)}px,${this.y.x.toFixed(2)}px,0) perspective(900px) rotateX(${this.tx.x.toFixed(2)}deg) rotateY(${this.ty.x.toFixed(2)}deg) rotate(${this.r.x.toFixed(2)}deg) ${sq} scale(${(s * (1 + q * 0.04)).toFixed(4)},${(s * (1 - q * 0.04)).toFixed(4)})`;
      this.el.style.setProperty('--lift', clamp((s - 1) / 0.08, 0, 1.4).toFixed(3));
    }
  }

  J.tick((dt) => {
    for (const t of active) {
      if (!t.step(dt)) active.delete(t);
    }
  });

  J.Tossable = Tossable;
})();
