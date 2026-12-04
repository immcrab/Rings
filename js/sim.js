// Pure simulation: a ball ricocheting inside concentric rings, escaping one at a time.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

export function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Arena {
  constructor(S) {
    this.S = S;
    this.seed = (Math.random() * 2147483647) | 0;
    this.run = mulberry32(this.seed ^ 0x5f3759df);
    this.events = [];
    this.build();
    this.reset();
  }

  build() {
    const S = this.S;
    const target = Math.round(clamp(S.target, 2, 1000));
    const spacing = clamp(S.spacing, 26, 140);
    if (target === this.target && spacing === this.spacing) return false;

    this.target = target;
    this.spacing = spacing;
    this.base = 200;
    const rnd = mulberry32(this.seed);
    this.rings = [];
    for (let i = 0; i < target; i++) {
      const radius = this.base + i * spacing;
      const g = rnd() * TAU;
      this.rings.push({
        i,
        radius,
        gapAngle: g,
        phase: rnd() * TAU,
        spinDir: rnd() < 0.5 ? -1 : 1,
        offset: (rnd() * 2 - 1) * 1.1,
        cleared: false,
        flash: 0,
        locked: false,
      });
    }
    this.totalRadius = this.base + (target - 1) * spacing + spacing;
    this.reset();
    return true;
  }

  reset() {
    const S = this.S;
    this.level = 0;
    this.time = 0;
    this.sinceEscape = 0;
    this.finished = false;
    this.events.length = 0;
    this.sharedAngle = 0;
    // Every run gets a fresh ring layout so “Run it back” is a new puzzle.
    const rnd = mulberry32((this.seed = (Math.random() * 2147483647) | 0));
    for (const ring of this.rings) {
      ring.cleared = false;
      ring.flash = 0;
      ring.locked = false;
      ring.gapAngle = rnd() * TAU;
      ring.phase = rnd() * TAU;
      ring.spinDir = rnd() < 0.5 ? -1 : 1;
      ring.offset = (rnd() * 2 - 1) * 1.1;
    }
    const a = this.run() * TAU;
    const b = this.ball || (this.ball = { x: 0, y: 0, vx: 0, vy: 0, r: 12 });
    b.x = 0;
    b.y = 0;
    b.r = clamp(S.ballSize, 4, this.spacing * 0.4);
    const speed = clamp(S.ballSpeed, 60, 2400);
    b.vx = Math.cos(a) * speed;
    b.vy = Math.sin(a) * speed;
    if (this.rings[0]) {
      const off = (this.run() * 2 - 1) * 0.7;
      this.rings[0].gapAngle = a + off;
    }
    this.ballAngle = a;
  }

  sync() {
    const S = this.S;
    const n = Math.round(clamp(S.target, 2, 1000));
    const sp = clamp(S.spacing, 26, 140);
    if (n !== this.target || sp !== this.spacing) {
      this.build();
      return true;
    }
    this.ball.r = clamp(S.ballSize, 4, this.spacing * 0.4);
    return false;
  }

  gapHalf(ring) {
    const half = (clamp(this.S.gapSize, 4, 178) * Math.PI) / 360;
    const fit = Math.asin(clamp((this.ball.r * 1.1) / ring.radius, 0, 1)) + 0.012;
    return Math.max(half, fit);
  }

  update(dt) {
    const S = this.S;
    if (this.finished) {
      this.decay(dt);
      return;
    }
    this.time += dt;
    this.sinceEscape += dt;
    const b = this.ball;
    this.ballAngle = Math.atan2(b.y, b.x);
    this.updateGaps(dt);
    const speed = Math.hypot(b.vx, b.vy) || 1;
    const steps = clamp(Math.ceil((speed * dt) / Math.max(6, b.r * 0.8)), 1, 10);
    const sub = dt / steps;
    for (let i = 0; i < steps; i++) this.step(sub);
    this.decay(dt);
  }

  updateGaps(dt) {
    const S = this.S;
    const spin = clamp(S.spin, -4, 4);
    const wobble = clamp(S.wobble, 0, 2);
    const active = this.rings[this.level];
    const mode = S.gapAim;

    // Aligned and spiral layouts are absolute: every gap is derived from one
    // shared rotation, so the corridor really does line up (or wind outward).
    if (mode === 'aligned' || mode === 'spiral') {
      this.sharedAngle += spin * dt;
      // One shared sway keeps the corridor aligned while Wobble does something.
      const sway = wobble > 0.001 ? Math.cos(this.time * 1.6) * wobble * 0.6 : 0;
      for (const ring of this.rings) {
        if (ring.locked) continue;
        ring.gapAngle = 0.55 + this.sharedAngle + sway + (mode === 'spiral' ? ring.i * 0.62 : 0);
      }
      return;
    }

    if (active && mode === 'follow') active.offset *= Math.exp(-dt / 1.1);
    const chasing = this.sinceEscape > 2.2;
    for (const ring of this.rings) {
      if (ring.locked) continue;
      let d = ring.spinDir * spin * dt;
      if (wobble > 0.001) d += Math.cos(this.time * 1.6 + ring.phase) * wobble * 0.6 * dt;
      ring.gapAngle += d;
      if (ring === active && (mode === 'follow' || this.sinceEscape > 8)) {
        const k = 1 - Math.exp(-dt * (chasing ? 9 : 3.1));
        const target = this.ballAngle + (chasing || mode !== 'follow' ? 0 : ring.offset);
        ring.gapAngle += angDiff(target, ring.gapAngle) * k;
      }
    }
  }

  step(dt) {
    const S = this.S;
    const b = this.ball;
    let ax = 0;
    let ay = clamp(S.gravity, -3000, 3000);
    const drag = clamp(S.drag, 0, 2);
    ax -= b.vx * drag;
    ay -= b.vy * drag;
    const seek = clamp(S.seeker, 0, 2);
    const wall = this.rings[this.level];
    if (wall) {
      const ang = Math.atan2(b.y, b.x);
      if (seek > 0) {
        const d = clamp(angDiff(wall.gapAngle, ang) * 2.2, -1, 1);
        ax += -Math.sin(ang) * d * seek * 780;
        ay += Math.cos(ang) * d * seek * 780;
      }
      // stall rescue: never let a run dead-lock in a periodic orbit
      const stallStart = S.gapAim === 'follow' ? 2.4 : 4.5;
      if (this.sinceEscape > stallStart) {
        const k = clamp((this.sinceEscape - stallStart) / 1.4, 0, 1);
        const d = clamp(angDiff(wall.gapAngle, ang) * 2.4, -1, 1);
        const tx = -Math.sin(ang);
        const ty = Math.cos(ang);
        ax += tx * Math.sign(d || 1) * 1700 * k;
        ay += ty * Math.sign(d || 1) * 1700 * k;
        const outward = clamp(1 - Math.abs(d) * 1.6, 0, 1);
        ax += Math.cos(ang) * 1400 * k * outward;
        ay += Math.sin(ang) * 1400 * k * outward;
      }
    }
    b.vx += ax * dt;
    b.vy += ay * dt;

    let sp = Math.hypot(b.vx, b.vy);
    const minS = clamp(S.minSpeed, 0, 2000);
    if (minS > 0 && sp > 1e-3 && sp < minS) {
      const k = minS / sp;
      b.vx *= k;
      b.vy *= k;
      sp = minS;
    }
    const maxS = Math.max(clamp(S.ballSpeed, 60, 2400) * 1.7, 760);
    if (sp > maxS) {
      const k = maxS / sp;
      b.vx *= k;
      b.vy *= k;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    this.collide();
  }

  collide() {
    const S = this.S;
    const b = this.ball;
    let r = Math.hypot(b.x, b.y);
    if (r < 1e-4) {
      b.x = 0.0001;
      r = 0.0001;
    }
    const a = Math.atan2(b.y, b.x);
    const wall = this.rings[this.level];
    if (!wall) return;

    const prev = this.level > 0 ? this.rings[this.level - 1] : null;
    if (prev && r - b.r < prev.radius) {
      const pr = prev.radius;
      const nx = b.x / r;
      const ny = b.y / r;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        const e = clamp(S.bounce, 0.1, 1.2);
        b.vx -= (1 + e) * vn * nx;
        b.vy -= (1 + e) * vn * ny;
        this.events.push({ type: 'bounce', impact: Math.abs(vn), x: b.x, y: b.y, angle: a, ring: prev.i, level: this.level });
      }
      b.x = nx * (pr + b.r);
      b.y = ny * (pr + b.r);
      r = pr + b.r;
    }

    const R = wall.radius;
    const gh = this.gapHalf(wall);
    const gapDist = Math.abs(angDiff(a, wall.gapAngle));
    const fit = Math.asin(clamp(b.r / R, 0, 1));
    const inGap = gapDist < Math.max(0, gh - fit);
    wall.locked = inGap && Math.abs(r - R) < b.r * 3;

    if (r < R) {
      if (r + b.r > R && !inGap) this.hitWall(wall, a, true);
    } else {
      if (r - b.r < R && !inGap) this.hitWall(wall, a, false);
      if (r - b.r >= R) this.escape(wall);
    }
  }

  hitWall(wall, a, inside) {
    const b = this.ball;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    const R = wall.radius;
    const target = inside ? R - b.r : R + b.r;
    b.x = nx * target;
    b.y = ny * target;

    const vn = b.vx * nx + b.vy * ny;
    if ((inside && vn > 0) || (!inside && vn < 0)) {
      const e = clamp(this.S.bounce, 0.1, 1.2);
      b.vx -= (1 + e) * vn * nx;
      b.vy -= (1 + e) * vn * ny;
      const impact = Math.abs(vn);
      const tx = -ny;
      const ty = nx;
      const vt = b.vx * tx + b.vy * ty;
      b.vx -= vt * 0.015 * tx;
      b.vy -= vt * 0.015 * ty;
      const jitter = Math.min(28, impact * 0.03);
      b.vx += (Math.random() * 2 - 1) * jitter;
      b.vy += (Math.random() * 2 - 1) * jitter;
      if (impact > 26) {
        wall.flash = Math.min(1, wall.flash + impact / 1400 + 0.3);
        this.events.push({ type: 'bounce', impact, x: b.x, y: b.y, angle: a, ring: wall.i, level: this.level });
      }
    }
  }

  escape(ring) {
    if (ring.cleared) return;
    ring.cleared = true;
    ring.flash = 1;
    ring.locked = false;
    this.level += 1;
    this.sinceEscape = 0;
    this.events.push({
      type: 'escape',
      level: this.level,
      ring: ring.i,
      angle: Math.atan2(this.ball.y, this.ball.x),
      x: this.ball.x,
      y: this.ball.y,
      time: this.time,
    });
    if (this.level >= this.target) {
      this.finished = true;
      this.events.push({ type: 'win', level: this.level, time: this.time });
    } else if (this.level % 10 === 0) {
      this.events.push({ type: 'milestone', level: this.level });
    }
  }

  extend(extra) {
    const add = Math.max(1, Math.round(extra));
    const start = this.rings.length;
    const rnd = this.run;
    for (let i = 0; i < add; i++) {
      const index = start + i;
      const g = rnd() * TAU;
      this.rings.push({
        i: index,
        radius: this.base + index * this.spacing,
        gapAngle: g,
        phase: rnd() * TAU,
        spinDir: rnd() < 0.5 ? -1 : 1,
        offset: (rnd() * 2 - 1) * 1.1,
        cleared: false,
        flash: 0,
        locked: false,
      });
    }
    this.target = this.rings.length;
    this.totalRadius = this.base + (this.target - 1) * this.spacing + this.spacing;
    this.finished = false;
    this.events.push({ type: 'extended', total: this.target });
    return this.target;
  }

  nudge(wx, wy) {
    const b = this.ball;
    let dx = b.x - wx;
    let dy = b.y - wy;
    const d = Math.hypot(dx, dy);
    if (d < 1e-3) {
      const a = this.run() * TAU;
      dx = Math.cos(a);
      dy = Math.sin(a);
    } else {
      dx /= d;
      dy /= d;
    }
    const kick = 220;
    b.vx += dx * kick;
    b.vy += dy * kick;
    this.events.push({ type: 'nudge', x: wx, y: wy, angle: Math.atan2(wy, wx) });
  }

  decay(dt) {
    for (const ring of this.rings) {
      if (ring.flash > 0) ring.flash = Math.max(0, ring.flash - dt * 2.2);
    }
  }
}
