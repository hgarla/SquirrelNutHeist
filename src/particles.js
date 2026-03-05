/**
 * particles.js
 *
 * Reusable particle system utility for Squirrel Nut Heist.
 *
 * Particle types:
 *   DustParticle    — small grey puffs when squirrel lands on ground
 *   SparkleParticle — golden dots floating upward around nut jar
 *   WindParticle    — small white dots blown in wind direction (fan)
 *   SpringParticle  — circles popping out on bounce pad bounce
 *   WoodChipParticle — brown chips on catapult launch
 *
 * Usage:
 *   import { ParticleSystem } from './particles.js';
 *   const ps = new ParticleSystem();
 *   ps.spawnDust(x, y);
 *   ps.update(dt);
 *   ps.draw(ctx);
 */

// ─── Helpers ────────────────────────────────────────────────────────────────

function rand(min, max) { return min + Math.random() * (max - min); }
function randSign()     { return Math.random() < 0.5 ? 1 : -1; }

// ─── Base particle ───────────────────────────────────────────────────────────

class Particle {
  constructor() {
    this.x    = 0;
    this.y    = 0;
    this.vx   = 0;
    this.vy   = 0;
    this.life = 1;      // 1 → 0
    this.decay= 1;      // life units per second
    this.dead = false;
  }

  update(dt) {
    this.x    += this.vx * dt;
    this.y    += this.vy * dt;
    this.life -= this.decay * dt;
    if (this.life <= 0) { this.life = 0; this.dead = true; }
  }

  /** @param {CanvasRenderingContext2D} _ctx */
  draw(_ctx) {}
}

// ─── Dust particle (squirrel landing) ────────────────────────────────────────

class DustParticle extends Particle {
  constructor(x, y) {
    super();
    this.x     = x + rand(-10, 10);
    this.y     = y;
    this.vx    = rand(-55, 55);
    this.vy    = rand(-60, -20);
    this.r     = rand(4, 10);
    this.decay = rand(1.5, 2.5);
    this.color = `rgba(${180 + (Math.random()*30)|0},${160 + (Math.random()*20)|0},${120 + (Math.random()*20)|0},`;
    // ay = slight gravity to pull puffs down gently
    this.ay    = 40;
  }

  update(dt) {
    this.vy += this.ay * dt;
    super.update(dt);
    this.r *= (1 - dt * 0.8);  // shrinks over time
  }

  draw(ctx) {
    if (this.dead) return;
    ctx.save();
    ctx.globalAlpha = this.life * 0.65;
    ctx.fillStyle = this.color + '1)';
    ctx.beginPath();
    ctx.arc(this.x, this.y, Math.max(0.5, this.r), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ─── Sparkle particle (nut jar) ──────────────────────────────────────────────

class SparkleParticle extends Particle {
  constructor(x, y) {
    super();
    this.x     = x + rand(-35, 35);
    this.y     = y + rand(-10, 10);
    this.vx    = rand(-18, 18);
    this.vy    = rand(-55, -25);   // float upward
    this.size  = rand(2.5, 6);
    this.rot   = rand(0, Math.PI * 2);
    this.rotV  = rand(-3, 3);
    this.decay = rand(0.8, 1.4);
    this.hue   = 40 + rand(0, 20);  // gold range
  }

  update(dt) {
    this.rot += this.rotV * dt;
    super.update(dt);
  }

  draw(ctx) {
    if (this.dead) return;
    ctx.save();
    ctx.globalAlpha = this.life;
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    // 4-pointed star
    const s = this.size;
    ctx.fillStyle = `hsl(${this.hue},100%,65%)`;
    ctx.strokeStyle = `hsl(${this.hue},100%,85%)`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const ax = Math.cos(a) * s;
      const ay = Math.sin(a) * s;
      ctx.moveTo(0, 0);
      ctx.lineTo(ax, ay);
    }
    ctx.lineWidth = s * 0.6;
    ctx.lineCap   = 'round';
    ctx.strokeStyle = `hsl(${this.hue},100%,72%)`;
    ctx.stroke();
    // centre dot
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF8C0';
    ctx.fill();
    ctx.restore();
  }
}

// ─── Wind particle (fan) ─────────────────────────────────────────────────────

class WindParticle extends Particle {
  /**
   * @param {number} x — spawn x
   * @param {number} y — spawn y
   * @param {number} dx — wind direction x (-1, 0, or 1)
   * @param {number} dy — wind direction y (-1, 0, or 1)
   */
  constructor(x, y, dx, dy) {
    super();
    const spd  = rand(120, 280);
    this.x     = x;
    this.y     = y;
    this.vx    = dx * spd + rand(-20, 20);
    this.vy    = dy * spd + rand(-20, 20);
    this.r     = rand(1.5, 4);
    this.decay = rand(1.2, 2.5);
    this.trail = [];  // last few positions for trail effect
    this._trailMax = 4;
  }

  update(dt) {
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > this._trailMax) this.trail.shift();
    super.update(dt);
  }

  draw(ctx) {
    if (this.dead) return;
    ctx.save();
    ctx.globalAlpha = this.life * 0.65;

    // Draw trail
    if (this.trail.length > 1) {
      for (let i = 1; i < this.trail.length; i++) {
        const a = (i / this.trail.length) * this.life * 0.4;
        ctx.strokeStyle = `rgba(220,240,255,${a})`;
        ctx.lineWidth   = this.r * (i / this.trail.length);
        ctx.lineCap     = 'round';
        ctx.beginPath();
        ctx.moveTo(this.trail[i - 1].x, this.trail[i - 1].y);
        ctx.lineTo(this.trail[i].x, this.trail[i].y);
        ctx.stroke();
      }
    }

    // Dot
    ctx.fillStyle = 'rgba(220,240,255,0.9)';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

// ─── Spring particle (bounce pad) ───────────────────────────────────────────

class SpringParticle extends Particle {
  constructor(x, y) {
    super();
    const angle = rand(-Math.PI * 0.9, -Math.PI * 0.1);  // mostly upward fan
    const spd   = rand(80, 220);
    this.x     = x + rand(-12, 12);
    this.y     = y;
    this.vx    = Math.cos(angle) * spd;
    this.vy    = Math.sin(angle) * spd;
    this.ay    = 350;  // gravity pulls them back down
    this.r     = rand(3, 8);
    this.decay = rand(1.4, 2.2);
    // Colour cycles between green (spring) and white
    this.colorH = rand(100, 150);
  }

  update(dt) {
    this.vy += this.ay * dt;
    super.update(dt);
  }

  draw(ctx) {
    if (this.dead) return;
    ctx.save();
    ctx.globalAlpha = this.life * 0.85;
    ctx.fillStyle   = `hsl(${this.colorH},75%,60%)`;
    ctx.strokeStyle = `hsl(${this.colorH},75%,80%)`;
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.arc(this.x, this.y, Math.max(0.5, this.r * this.life), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

// ─── Wood chip particle (catapult) ───────────────────────────────────────────

class WoodChipParticle extends Particle {
  constructor(x, y, launchDir) {
    super();
    // Chips scatter mostly in the launch direction and upward
    const spread = rand(-0.8, 0.8);
    const spd    = rand(100, 320);
    const angle  = -Math.PI * 0.5 + spread + launchDir * 0.3;
    this.x     = x + rand(-15, 15);
    this.y     = y + rand(-20, 5);
    this.vx    = Math.cos(angle) * spd;
    this.vy    = Math.sin(angle) * spd;
    this.ay    = 500;  // gravity
    this.w     = rand(4, 10);
    this.h     = rand(2, 5);
    this.rot   = rand(0, Math.PI * 2);
    this.rotV  = rand(-8, 8);
    this.decay = rand(0.9, 1.8);
    // Wood colours
    const lightness = 35 + (Math.random() * 20) | 0;
    this.color = `hsl(25,65%,${lightness}%)`;
  }

  update(dt) {
    this.vy  += this.ay * dt;
    this.rot += this.rotV * dt;
    super.update(dt);
  }

  draw(ctx) {
    if (this.dead) return;
    ctx.save();
    ctx.globalAlpha = this.life * 0.9;
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.fillStyle   = this.color;
    ctx.strokeStyle = 'rgba(50,20,0,0.4)';
    ctx.lineWidth   = 0.8;
    ctx.fillRect(-this.w / 2, -this.h / 2, this.w, this.h);
    ctx.strokeRect(-this.w / 2, -this.h / 2, this.w, this.h);
    ctx.restore();
  }
}

// ─── ParticleSystem ──────────────────────────────────────────────────────────

export class ParticleSystem {
  constructor() {
    /** @type {Particle[]} */
    this._particles = [];
  }

  // ─── Spawn helpers ────────────────────────────────────────────────────────

  /**
   * Spawn dust puffs (squirrel landing on ground).
   * @param {number} x — squirrel foot x
   * @param {number} y — squirrel foot y
   * @param {number} [count=6]
   */
  spawnDust(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      this._particles.push(new DustParticle(x, y));
    }
  }

  /**
   * Spawn a single sparkle near the nut jar.
   * @param {number} x — jar centre x
   * @param {number} y — jar centre y (top of jar area)
   */
  spawnSparkle(x, y) {
    this._particles.push(new SparkleParticle(x, y));
  }

  /**
   * Spawn a single wind particle for the fan effect.
   * @param {number} x   — fan opening x
   * @param {number} y   — fan opening y
   * @param {number} dx  — wind direction x
   * @param {number} dy  — wind direction y
   */
  spawnWind(x, y, dx, dy) {
    this._particles.push(new WindParticle(x, y, dx, dy));
  }

  /**
   * Spawn spring particles on bounce pad activation.
   * @param {number} x — bounce pad centre x
   * @param {number} y — bounce pad top y
   * @param {number} [count=8]
   */
  spawnSpring(x, y, count = 8) {
    for (let i = 0; i < count; i++) {
      this._particles.push(new SpringParticle(x, y));
    }
  }

  /**
   * Spawn wood chip particles on catapult launch.
   * @param {number} x          — catapult centre x
   * @param {number} y          — catapult centre y
   * @param {number} launchDir  — 1 = right, -1 = left
   * @param {number} [count=12]
   */
  spawnWoodChips(x, y, launchDir, count = 12) {
    for (let i = 0; i < count; i++) {
      this._particles.push(new WoodChipParticle(x, y, launchDir));
    }
  }

  // ─── Per-frame ────────────────────────────────────────────────────────────

  /**
   * @param {number} dt
   */
  update(dt) {
    let i = this._particles.length;
    while (i--) {
      const p = this._particles[i];
      p.update(dt);
      if (p.dead) this._particles.splice(i, 1);
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    for (const p of this._particles) {
      p.draw(ctx);
    }
  }

  /** Remove all active particles (e.g. on state reset). */
  clear() {
    this._particles.length = 0;
  }

  get count() { return this._particles.length; }
}
