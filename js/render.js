// Canvas renderer: rings, ball, trail, particles, background and camera.
import { clamp, lerp, mulberry32, TAU } from './sim.js';

// In a wide 1,000-ring view, rings sit under a pixel apart. Sampling every
// DENSE_SKIP_PX and skipping the glow passes keeps the overview smooth.
const DENSE_SKIP_PX = 3.6;
const DENSE_GLOW_PX = 2.6;

const hexToRgb = (hex) => {
  const h = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#ffffff';
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
};
export const rgba = (hex, a) => {
  const [r, g, b] = hexToRgb(hex);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
};
export const luminance = (hex) => {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
export const mixHex = (a, b, t) => {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(lerp(v, B[i], clamp(t, 0, 1))));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
};
const rainbow = (t, a = 1, l = 62) => 'hsla(' + (((t * 360) % 360) + 360) % 360 + ',90%,' + l + '%,' + a + ')';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.bg = null;
    this.bgKey = '';
    this.parts = [];
    this.ripples = [];
    this.trail = [];
    this.cam = { scale: 0.4, cx: 0, cy: 0, ready: false };
    this.shake = 0;
    this.countPop = 0;
    this.lastCount = -1;
    this.squash = 0;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(320, window.innerHeight);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.bgKey = '';
  }

  view() {
    return Math.hypot(this.w, this.h) * 0.56;
  }

  updateCamera(arena, S, dt) {
    const w = this.w;
    const h = this.h;
    const open = document.body.classList.contains('panel-open');
    const wideScreen = w > 900;
    const cx = w / 2 - (open && wideScreen ? 180 : 0);
    const cy = h / 2 - (open && !wideScreen ? h * 0.17 : 0);
    this.cam.cx = cx;
    this.cam.cy = cy;

    const level = clamp(arena.level, 0, arena.target - 1);
    let fitR;
    if (S.camera === 'wide' || arena.finished) fitR = arena.totalRadius * 1.04;
    else fitR = arena.base + (level + 1.8) * arena.spacing;
    const room = Math.min(w, h) * 0.46;
    let target = (room / fitR) * clamp(S.zoom, 0.4, 2.2);

    if (!this.cam.ready) {
      this.cam.scale = target;
      this.cam.ready = true;
    } else {
      const tau = 0.06 + clamp(S.cameraSmooth, 0, 0.95) * 1.1;
      this.cam.scale += (target - this.cam.scale) * (1 - Math.exp(-dt / tau));
    }
  }

  toScreen(wx, wy) {
    return { x: this.cam.cx + wx * this.cam.scale, y: this.cam.cy + wy * this.cam.scale };
  }

  draw(arena, S, dt, now) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.resize();
    this.updateCamera(arena, S, dt);
    this.buildBackground(S, now);
    this.hue = (now * clamp(S.hueSpeed, 0, 1) * 0.35) % 1;
    this.light = luminance(S.bg1) > 0.55;
    this.countPop = Math.max(0, this.countPop - dt * 3.2);
    this.squash = Math.max(0, this.squash - dt * 2.5);
    this.shake = Math.min(1.4, this.shake);
    this.shake *= Math.exp(-dt * 5.5);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.bg, 0, 0, this.w, this.h);

    const view = this.view();
    const amp = this.shake * Math.min(this.w, this.h) * 0.008;
    ctx.save();
    if (amp > 0.1) ctx.translate((Math.random() * 2 - 1) * amp, (Math.random() * 2 - 1) * amp);

    this.drawCore(arena, S);
    this.drawRings(arena, S);
    this.pushTrail(arena, S);
    this.drawTrail(arena, S);
    this.drawParticles(dt);
    this.drawBall(arena, S);
    ctx.restore();

    this.drawVignette(S);
    if (S.showCenterCount) this.drawWatermark(arena, S);
  }

  colorFor(i, S, arena, alpha) {
    if (S.rainbow) return rainbow(i * 0.055 + (this.hue || 0), alpha);
    if (!S.gradientRings) return rgba(i === arena.level ? S.accent : S.ringColor, alpha);
    const t = arena.target > 1 ? Math.pow(i / (arena.target - 1), 0.4) : 0;
    return rgba(mixHex(S.ringColor, S.ringColor2, t), alpha);
  }

  drawCore(arena, S) {
    const ctx = this.ctx;
    const sc = this.cam.scale;
    const active = arena.rings[arena.level];
    const screenR = active ? active.radius * sc : 200;
    const r = Math.max(60, Math.min(screenR * 1.15, this.view()));
    const grad = ctx.createRadialGradient(this.cam.cx, this.cam.cy, 0, this.cam.cx, this.cam.cy, r);
    grad.addColorStop(0, rgba(S.accent, 0.1 + 0.06 * clamp(S.glow, 0, 2)));
    grad.addColorStop(0.55, rgba(S.ringColor, 0.05));
    grad.addColorStop(1, rgba(S.ringColor, 0));
    ctx.save();
    ctx.globalCompositeOperation = this.light ? 'source-over' : 'lighter';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();

    if (active) {
      const gh = arena.gapHalf(active);
      const sr = active.radius * sc;
      if (sr < this.view() * 2) {
        const a0 = active.gapAngle - gh;
        const a1 = active.gapAngle + gh;
        const beam = ctx.createRadialGradient(this.cam.cx, this.cam.cy, sr * 0.18, this.cam.cx, this.cam.cy, sr);
        beam.addColorStop(0, rgba(S.accent, 0));
        beam.addColorStop(0.65, rgba(S.accent, 0.012 + 0.012 * clamp(S.glow, 0, 2)));
        beam.addColorStop(1, rgba(S.accent, 0.05 + 0.04 * clamp(S.glow, 0, 2)));
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(this.cam.cx, this.cam.cy);
        ctx.arc(this.cam.cx, this.cam.cy, sr, a0, a1);
        ctx.closePath();
        ctx.fillStyle = beam;
        ctx.fill();
        ctx.restore();
      }
    }
  }

  strokeArc(cx, cy, r, a0, a1, width, color, alpha, dash) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    if (dash) ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();
  }

  drawRings(arena, S) {
    const ctx = this.ctx;
    const sc = this.cam.scale;
    const spacingPx = arena.spacing * sc;
    const view = this.view();
    const skip = Math.max(1, Math.ceil(DENSE_SKIP_PX / Math.max(spacingPx, 0.0001)));
    const baseWidth = clamp(spacingPx * S.ringThickness, 0.7, 22);
    const dense = spacingPx < DENSE_GLOW_PX;
    const style = S.ringStyle;
    const glow = clamp(S.glow, 0, 2);

    const levels = arena.level;
    let maxIndex = arena.rings.length - 1;
    for (let i = 0; i <= maxIndex; i++) {
      if (arena.rings[i].radius * sc > view * 1.25) {
        maxIndex = i;
        break;
      }
    }

    for (let i = maxIndex; i >= 0; i--) {
      if (skip > 1 && i % skip !== 0 && i !== levels) continue;
      const ring = arena.rings[i];
      const sr = ring.radius * sc;
      if (sr < 2.5) continue;
      const isActive = i === levels;
      const cleared = ring.cleared;
      const gh = this.gapHalfFor(arena, ring, S);
      const a0 = ring.gapAngle + gh;
      const a1 = ring.gapAngle + TAU - gh;
      if (a1 - a0 < 0.02) continue;

      let alpha;
      if (cleared && arena.finished) alpha = 0.34 + 0.45 * clamp(1 - (levels - i) / 50, 0, 1);
      else if (cleared) alpha = (S.fadeCleared ? 0.13 : 0.2) + 0.06 * clamp(1 - (levels - i) / 14, 0, 1);
      else if (isActive) alpha = 1;
      else {
        const d = i - levels;
        alpha = lerp(0.62, 0.16, clamp((d - 1) / 16, 0, 1));
      }
      const color = this.colorFor(i, S, arena, 1);
      const bright = mixHex(color.startsWith('#') ? color : S.ringColor, '#ffffff', 0.32);
      const width = baseWidth * (isActive ? 1.25 : cleared ? (arena.finished ? 1 : 0.8) : 1);
      const flash = ring.flash || 0;

      ctx.save();
      if (isActive) ctx.globalCompositeOperation = 'source-over';

      if (!cleared && glow > 0.02 && !dense) {
        const gAlpha = alpha * (style === 'neon' ? 0.22 : 0.1) * Math.min(glow, 1.4) * (1 + flash);
        if (style === 'neon' || isActive) {
          this.strokeArc(this.cam.cx, this.cam.cy, sr, a0, a1, width * 3.4, color, gAlpha, null);
          this.strokeArc(this.cam.cx, this.cam.cy, sr, a0, a1, width * 1.7, color, gAlpha * 1.5, null);
        }
      }

      if (style === 'double') {
        this.strokeArc(this.cam.cx, this.cam.cy, sr - width * 0.85, a0, a1, Math.max(0.6, width * 0.38), color, alpha * 0.9, null);
        this.strokeArc(this.cam.cx, this.cam.cy, sr + width * 0.85, a0, a1, Math.max(0.6, width * 0.38), color, alpha * 0.9, null);
      } else if (style === 'dashed') {
        this.strokeArc(this.cam.cx, this.cam.cy, sr, a0, a1, width, color, alpha, [width * 2.2, width * 2]);
      } else if (style === 'dotted') {
        this.strokeArc(this.cam.cx, this.cam.cy, sr, a0, a1, width, color, alpha, [width * 0.5, width * 2.1]);
      } else {
        this.strokeArc(this.cam.cx, this.cam.cy, sr, a0, a1, width, isActive ? bright : color, alpha, null);
      }

      if (isActive && !cleared) {
        const edgeR = Math.max(1.6, Math.min(width * 0.8, 4.5));
        for (const ang of [ring.gapAngle + gh, ring.gapAngle - gh]) {
          const x = this.cam.cx + Math.cos(ang) * sr;
          const y = this.cam.cy + Math.sin(ang) * sr;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.beginPath();
          ctx.arc(x, y, edgeR * (1 + flash * 1.5), 0, TAU);
          ctx.fillStyle = rgba(S.accent, 0.55 + flash * 0.45);
          ctx.fill();
          ctx.restore();
        }
      }

      if (flash > 0.02 && !cleared) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        this.strokeArc(this.cam.cx, this.cam.cy, sr, a0, a1, width * (2 + flash * 2), bright, alpha * flash * 0.35, null);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  gapHalfFor(arena, ring, S) {
    const half = (clamp(S.gapSize, 4, 178) * Math.PI) / 360;
    const fit = Math.asin(clamp((arena.ball.r * 1.1) / ring.radius, 0, 1)) + 0.012;
    return Math.max(half, fit);
  }

  pushTrail(arena, S) {
    if (S.trailStyle === 'off' || S.trailLength < 1) {
      this.trail.length = 0;
      return;
    }
    const b = arena.ball;
    this.trail.push(b.x, b.y);
    const max = Math.round(clamp(S.trailLength, 0, 90)) * 2;
    while (this.trail.length > max) this.trail.splice(0, 2);
  }

  drawTrail(arena, S) {
    const pts = this.trail;
    const n = pts.length / 2;
    if (n < 2 || S.trailStyle === 'off') return;
    const ctx = this.ctx;
    const sc = this.cam.scale;
    const base = Math.max(1.6, arena.ball.r * sc);
    const style = S.trailStyle;
    ctx.save();
    ctx.globalCompositeOperation = this.light ? 'source-over' : 'lighter';
    ctx.lineCap = 'round';
    if (style === 'line') {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = this.cam.cx + pts[i * 2] * sc;
        const y = this.cam.cy + pts[i * 2 + 1] * sc;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineWidth = Math.max(1, base * 0.55);
      ctx.strokeStyle = rgba(S.trailColor, 0.3);
      ctx.stroke();
    } else if (style === 'comet') {
      for (let i = 0; i < n; i += 2) {
        const t = i / n;
        const x = this.cam.cx + pts[i * 2] * sc;
        const y = this.cam.cy + pts[i * 2 + 1] * sc;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.6, base * 0.55 * t), 0, TAU);
        ctx.fillStyle = rgba(S.trailColor, 0.4 * t * t);
        ctx.fill();
      }
    } else {
      const screen = [];
      for (let i = 0; i < n; i++) {
        screen.push({ x: this.cam.cx + pts[i * 2] * sc, y: this.cam.cy + pts[i * 2 + 1] * sc });
      }
      const left = [];
      const right = [];
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n;
        const p = screen[i];
        const a = screen[Math.max(0, i - 1)];
        const b = screen[Math.min(n - 1, i + 1)];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        const w = Math.max(0.5, base * 1.8 * t * t);
        left.push({ x: p.x - dy * w, y: p.y + dx * w });
        right.push({ x: p.x + dy * w, y: p.y - dx * w });
      }
      ctx.beginPath();
      ctx.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
      ctx.closePath();
      const head = screen[n - 1];
      const tail = screen[0];
      const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      grad.addColorStop(0, rgba(S.trailColor, 0));
      grad.addColorStop(0.25, rgba(S.trailColor, 0.28));
      grad.addColorStop(0.7, rgba(S.trailColor, 0.5));
      grad.addColorStop(1, rgba(S.trailColor, 0.72));
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.restore();
  }

  drawBall(arena, S) {
    const ctx = this.ctx;
    const sc = this.cam.scale;
    const b = arena.ball;
    const x = this.cam.cx + b.x * sc;
    const y = this.cam.cy + b.y * sc;
    const r = clamp(b.r * sc, 3.2, 64);
    const v = Math.hypot(b.vx, b.vy) || 1;
    const stretch = clamp(v / 3200, 0, 0.4) + this.squash * 0.25;
    const angle = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(1 + stretch, 1 - stretch * 0.75);
    ctx.globalCompositeOperation = this.light ? 'source-over' : 'lighter';
    const glow = clamp(S.glow, 0, 2);
    if (glow > 0.02) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * (3.2 + glow));
      g.addColorStop(0, rgba(S.ballColor, 0.5));
      g.addColorStop(0.35, rgba(S.trailColor, 0.18));
      g.addColorStop(1, rgba(S.trailColor, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * (3.2 + glow), 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    const sphere = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
    sphere.addColorStop(0, '#ffffff');
    sphere.addColorStop(0.45, S.ballColor);
    sphere.addColorStop(1, rgba(S.ballColor, 0.55));
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(S.accent, 0.7);
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  spawnImpact(e, S, arena, strength) {
    const p = this.toScreen(e.x, e.y);
    const color = this.colorFor(e.ring, S, arena, 1).startsWith('#') ? this.colorFor(e.ring, S, arena, 1) : S.ringColor;
    const amount = clamp(S.particleAmount, 0, 1.5);
    if (S.particles) {
      const count = Math.min(16, Math.round((3 + e.impact / 220) * amount));
      for (let i = 0; i < count; i++) {
        const a = e.angle + Math.PI + (Math.random() - 0.5) * 1.9;
        const sp = 60 + Math.random() * 260 * (0.5 + strength);
        this.parts.push({
          x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0, max: 0.28 + Math.random() * 0.45,
          size: 0.8 + Math.random() * 2.2, color, spark: Math.random() > 0.35,
        });
      }
    }
    if (S.ripples) {
      this.ripples.push({ x: p.x, y: p.y, r: 4, life: 0, max: 0.45, color, width: 2 });
    }
    this.shake = Math.min(1.4, this.shake + (e.impact / 2200) * S.shake);
    this.squash = Math.min(0.8, this.squash + e.impact / 1600);
  }

  spawnEscape(e, S, arena) {
    const p = this.toScreen(e.x, e.y);
    const colors = [S.ringColor, S.ringColor2, S.accent, '#ffffff'];
    const color = colors[(e.level || 0) % colors.length];
    const count = Math.round(20 + 26 * clamp(S.particleAmount, 0, 1.5));
    if (S.particles) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU;
        const sp = 40 + Math.random() * 320;
        this.parts.push({
          x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0, max: 0.4 + Math.random() * 0.7,
          size: 1 + Math.random() * 2.4, color: colors[i % colors.length], spark: Math.random() > 0.5,
        });
      }
    }
    this.ripples.push({ x: p.x, y: p.y, r: 6, life: 0, max: 0.7, color, width: 3 });
    this.shake = Math.min(1.4, this.shake + 0.25 * S.shake);
    this.countPop = 1;
  }

  spawnWin(S) {
    const w = this.w;
    const colors = [S.ringColor, S.ringColor2, S.accent, S.ballColor, '#ffffff'];
    for (let i = 0; i < 160; i++) {
      this.parts.push({
        x: w * (0.2 + Math.random() * 0.6), y: this.h * (0.55 + Math.random() * 0.2),
        vx: (Math.random() - 0.5) * 420, vy: -140 - Math.random() * 460,
        life: 0, max: 1.4 + Math.random() * 1.4,
        size: 1.6 + Math.random() * 3.2, color: colors[i % colors.length], spark: false, gravity: 380,
      });
    }
  }

  onEvents(events, S, arena) {
    for (const e of events) {
      if (e.type === 'bounce') this.spawnImpact(e, S, arena, clamp(e.impact / 900, 0.2, 1));
      else if (e.type === 'escape') this.spawnEscape(e, S, arena);
      else if (e.type === 'win') this.spawnWin(S);
      else if (e.type === 'nudge') {
        const p = this.toScreen(e.x, e.y);
        this.ripples.push({ x: p.x, y: p.y, r: 2, life: 0, max: 0.5, color: S.accent, width: 2 });
      }
    }
  }

  drawParticles(dt) {
    const ctx = this.ctx;
    if (!this.parts.length && !this.ripples.length) return;
    ctx.save();
    ctx.globalCompositeOperation = this.light ? 'source-over' : 'lighter';
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life += dt;
      if (p.life >= p.max) { this.parts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
      const damp = Math.pow(0.06, dt);
      p.vx *= damp; p.vy *= damp;
      const t = 1 - p.life / p.max;
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.fillStyle = p.color;
      if (p.spark) {
        const len = clamp(Math.hypot(p.vx, p.vy) * 0.02, 1, 9);
        const a = Math.atan2(p.vy, p.vx);
        ctx.beginPath();
        ctx.lineWidth = p.size * 0.8;
        ctx.strokeStyle = p.color;
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(a) * len, p.y - Math.sin(a) * len);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + t * 0.8), 0, TAU);
        ctx.fill();
      }
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life += dt;
      if (r.life >= r.max) { this.ripples.splice(i, 1); continue; }
      const t = r.life / r.max;
      ctx.globalAlpha = (1 - t) * 0.5;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - t * 0.7);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r + t * 90, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawVignette(S) {
    const v = clamp(S.vignette, 0, 1);
    if (v < 0.01) return;
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.28, this.w / 2, this.h / 2, Math.hypot(this.w, this.h) * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,' + 0.85 * v + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  drawWatermark(arena, S) {
    const ctx = this.ctx;
    const n = arena.level;
    if (n !== this.lastCount) {
      this.lastCount = n;
      this.countPop = Math.min(1, this.countPop + 0.6);
    }
    const size = Math.min(this.w, this.h) * 0.17;
    const pop = 1 + this.countPop * 0.05;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.round(size * pop) + 'px "Space Grotesk", system-ui, sans-serif';
    ctx.fillStyle = this.light ? rgba(mixHex(S.ringColor, '#211a2e', 0.3), 0.14) : rgba(S.ringColor, 0.1);
    ctx.fillText(String(n), this.cam.cx, this.cam.cy);
    ctx.font = '600 ' + Math.max(9, Math.round(size * 0.055)) + 'px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = this.light ? rgba(mixHex(S.accent, '#211a2e', 0.35), 0.45) : rgba(S.accent, 0.3);
    ctx.letterSpacing = '0.4em';
    ctx.fillText('ESCAPED', this.cam.cx, this.cam.cy + size * 0.42);
    ctx.restore();
  }

  buildBackground(S, now) {
    const key = [this.w, this.h, S.bgStyle, S.bg1, S.bg2, S.accent, S.ringColor, S.starDensity].join('|');
    if (key === this.bgKey && this.bg) return;
    this.bgKey = key;
    if (!this.bg) this.bg = document.createElement('canvas');
    this.bg.width = Math.round(this.w * this.dpr);
    this.bg.height = Math.round(this.h * this.dpr);
    const g = this.bg.getContext('2d');
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = S.bg1;
    g.fillRect(0, 0, this.w, this.h);
    const w = this.w;
    const h = this.h;
    const cx = w * 0.5;
    const cy = h * 0.46;

    const haze = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.75);
    haze.addColorStop(0, S.bg2);
    haze.addColorStop(0.55, rgba(S.bg2, 0.55));
    haze.addColorStop(1, rgba(S.bg1, 0));
    g.fillStyle = haze;
    g.fillRect(0, 0, w, h);

    if (S.bgStyle === 'grid') {
      g.fillStyle = rgba(S.ringColor, 0.16);
      const step = 34;
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          g.fillRect(x, y, 1.2, 1.2);
        }
      }
    } else if (S.bgStyle === 'scanlines') {
      g.fillStyle = 'rgba(0,0,0,0.28)';
      for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
      g.fillStyle = rgba(S.accent, 0.035);
      for (let y = 1; y < h; y += 6) g.fillRect(0, y, w, 1);
    } else if (S.bgStyle === 'rings') {
      const step = Math.max(34, Math.min(w, h) * 0.055);
      for (let i = 1; i < 26; i++) {
        g.strokeStyle = rgba(S.ringColor, 0.055);
        g.lineWidth = 1;
        g.beginPath();
        g.arc(cx, cy, i * step, 0, TAU);
        g.stroke();
      }
    } else if (S.bgStyle === 'stars') {
      const rnd = mulberry32(1337);
      const count = Math.round(260 * clamp(S.starDensity, 0, 1));
      for (let i = 0; i < count; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const r = 0.3 + rnd() * 1.5;
        const a = 0.16 + rnd() * 0.6;
        g.fillStyle = i % 9 === 0 ? rgba(S.accent, a) : 'rgba(255,255,255,' + a + ')';
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
      }
      for (let i = 0; i < 3; i++) {
        const bx = w * (0.2 + rnd() * 0.6);
        const by = h * (0.15 + rnd() * 0.6);
        const br = Math.max(w, h) * (0.16 + rnd() * 0.2);
        const neb = g.createRadialGradient(bx, by, 0, bx, by, br);
        neb.addColorStop(0, rgba(i % 2 ? S.accent : S.ringColor, 0.08));
        neb.addColorStop(1, rgba(S.bg1, 0));
        g.fillStyle = neb;
        g.fillRect(0, 0, w, h);
      }
    }
  }

  snapshot() {
    try {
      const url = this.canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const d = new Date();
      const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + String(d.getSeconds()).padStart(2, '0');
      a.href = url;
      a.download = 'ring-escape-' + stamp + '.png';
      a.click();
      return true;
    } catch (err) {
      return false;
    }
  }
}
