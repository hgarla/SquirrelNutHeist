/**
 * NutJar.js
 *
 * The goal object for each level — a glowing glass jar full of golden acorns
 * labelled "FORT KNOX".
 *
 * Responsibilities:
 *   • Draw the jar + glow + sparkle animation at (x, y) each frame
 *   • Maintain a collision radius for squirrel proximity checking
 *   • Play a "collected" burst animation (acorns fly out) when triggered
 *
 * Coordinate convention: (x, y) is the base-centre of the jar (foot level).
 * The jar is drawn upward from that point.
 */

// ─── Geometry (virtual px) ────────────────────────────────────────────────────
const JAR_W       = 80;   // jar body width
const JAR_H       = 90;   // jar body height (without lid)
const LID_W       = 90;
const LID_H       = 16;
const COLLECT_R   = 70;   // proximity radius for squirrel to trigger collection

// ─── Colours ─────────────────────────────────────────────────────────────────
const C = {
  glassBody:   'rgba(180,220,255,0.30)',
  glassShine:  'rgba(255,255,255,0.55)',
  glassStroke: 'rgba(120,190,255,0.80)',
  lid:         '#7B4F2E',
  lidHL:       '#A0693E',
  lidDark:     '#5A3820',
  acorn1:      '#C8860A',
  acorn2:      '#E8A020',
  acornCap:    '#5A3820',
  label:       '#2C1A0A',
  labelBg:     'rgba(255,240,180,0.85)',
  glow:        'rgba(255,210,50,',  // suffix with alpha + ')'
  sparkle:     '#FFE44D',
};

// ─── Flying acorn particle ────────────────────────────────────────────────────
class AcornParticle {
  constructor(ox, oy) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 180 + Math.random() * 280;
    this.x  = ox;
    this.y  = oy;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed - 200;  // slightly upward bias
    this.ay = 600; // gravity
    this.life = 1.0;
    this.decay = 0.7 + Math.random() * 0.5;
    this.size  = 6 + Math.random() * 8;
    this.rot   = Math.random() * Math.PI * 2;
    this.rotV  = (Math.random() - 0.5) * 8;
  }

  update(dt) {
    this.vx   *= 0.98;
    this.vy   += this.ay * dt;
    this.x    += this.vx * dt;
    this.y    += this.vy * dt;
    this.rot  += this.rotV * dt;
    this.life -= this.decay * dt;
  }

  draw(ctx) {
    if (this.life <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life);
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    // Body
    ctx.fillStyle = C.acorn1;
    ctx.beginPath();
    ctx.ellipse(0, this.size * 0.15, this.size * 0.55, this.size * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cap
    ctx.fillStyle = C.acornCap;
    ctx.beginPath();
    ctx.ellipse(0, -this.size * 0.35, this.size * 0.60, this.size * 0.30, 0, 0, Math.PI);
    ctx.fill();
    ctx.restore();
  }
}

export class NutJar {
  /**
   * @param {number} x   — base-centre x (virtual coords)
   * @param {number} y   — base-centre y (virtual coords, sits on shelf top)
   */
  constructor(x, y) {
    this.x = x;
    this.y = y;

    /** Whether the jar has been collected (triggers burst + collected state). */
    this._collected = false;

    /** Elapsed time (seconds) — drives looping glow/sparkle animations. */
    this._t = 0;

    /** Sparkle positions (random, seeded during construction). */
    this._sparkles = this._buildSparkles();

    /** Flying acorn particles (populated on collection). */
    this._particles = [];

    /** Scale factor for collection pop animation (0→1.2→1). */
    this._collectScale = 1;

    /** How long the collection burst has been running. */
    this._collectTimer = 0;

    /** Wobble state set by external update() call. */
    this._wobbleMag   = 0;
    this._wobblePhase = 0;
  }

  // ─── Accessors ──────────────────────────────────────────────────────────────

  /** Radius of the collection zone in virtual px. */
  get collectRadius() { return COLLECT_R; }

  /** True once collect() has been called. */
  get isCollected() { return this._collected; }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Check whether the squirrel's foot-centre is within the collect radius.
   * @param {number} sx  — squirrel x
   * @param {number} sy  — squirrel y (foot)
   * @returns {boolean}
   */
  overlaps(sx, sy) {
    if (this._collected) return false;
    return Math.hypot(sx - this.x, sy - this.y) <= COLLECT_R;
  }

  /**
   * Trigger the collection burst.  Safe to call multiple times (idempotent).
   */
  collect() {
    if (this._collected) return;
    this._collected = true;
    this._collectTimer = 0;
    this._collectScale = 1;

    // Spawn flying acorn particles from jar centre
    const jarCentreY = this.y - JAR_H / 2;
    for (let i = 0; i < 18; i++) {
      this._particles.push(new AcornParticle(this.x, jarCentreY));
    }
  }

  /**
   * Per-frame update.  Call every frame regardless of collected state.
   * @param {number} dt          — seconds
   * @param {number} [wobbleMag] — wobble magnitude (0-1, when squirrel is near)
   * @param {number} [wobblePhase] — running phase for wobble oscillation
   */
  update(dt, wobbleMag = 0, wobblePhase = 0) {
    this._t += dt;
    this._wobbleMag   = wobbleMag;
    this._wobblePhase = wobblePhase;

    if (this._collected) {
      this._collectTimer += dt;
      // Pop scale: 1 → 1.25 in first 0.12s, then back to 0
      if (this._collectTimer < 0.12) {
        this._collectScale = 1 + (this._collectTimer / 0.12) * 0.25;
      } else {
        this._collectScale = Math.max(0, 1.25 - (this._collectTimer - 0.12) / 0.25);
      }

      // Update particles
      this._particles = this._particles.filter((p) => {
        p.update(dt);
        return p.life > 0;
      });
    }
  }

  /**
   * Draw the jar (and particles if collected).
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    // Draw particles behind jar
    for (const p of this._particles) p.draw(ctx);

    // After fully disappeared, nothing more to draw
    if (this._collected && this._collectScale <= 0) return;

    ctx.save();
    ctx.translate(this.x, this.y);

    // Apply wobble when squirrel is nearby
    if (this._wobbleMag && this._wobbleMag > 0) {
      const wobbleAngle = Math.sin(this._wobblePhase) * this._wobbleMag;
      ctx.rotate(wobbleAngle);
    }

    if (this._collected) {
      ctx.scale(this._collectScale, this._collectScale);
    }

    // 1. Outer glow (pulsing)
    if (!this._collected) {
      const glowAlpha = 0.18 + 0.12 * Math.sin(this._t * 2.8);
      const glowSize  = JAR_W * 0.9 + 12 * Math.sin(this._t * 1.4);
      const grd = ctx.createRadialGradient(0, -JAR_H / 2, 4, 0, -JAR_H / 2, glowSize);
      grd.addColorStop(0, C.glow + (glowAlpha + 0.18) + ')');
      grd.addColorStop(1, C.glow + '0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.ellipse(0, -JAR_H / 2, glowSize, glowSize * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Jar body (rounded rect)
    this._drawJarBody(ctx);

    // 3. Jar lid
    this._drawLid(ctx);

    // 4. Sparkles
    if (!this._collected) {
      this._drawSparkles(ctx);
    }

    ctx.restore();
  }

  // ─── Private drawing helpers ──────────────────────────────────────────────

  _drawJarBody(ctx) {
    const x  = -JAR_W / 2;
    const y0 = -JAR_H;          // top of jar body (below lid)
    const r  = 14;

    // Fill — slightly tinted glass
    ctx.save();
    // Clip to jar shape so internal elements stay inside
    _rrectPath(ctx, x, y0, JAR_W, JAR_H, r);
    ctx.fillStyle = C.glassBody;
    ctx.fill();

    // Golden acorn pile at the bottom of the jar
    this._drawAcornPile(ctx, x, y0);

    // Glass shine strips
    ctx.fillStyle = C.glassShine;
    // Left shine
    _rrectPath(ctx, x + 8, y0 + 8, 14, JAR_H - 16, 7);
    ctx.fill();
    // Small right shine
    _rrectPath(ctx, x + JAR_W - 18, y0 + 12, 7, JAR_H * 0.4, 3);
    ctx.fill();

    ctx.restore();

    // Jar outline
    ctx.strokeStyle = C.glassStroke;
    ctx.lineWidth   = 3;
    _rrectPath(ctx, x, y0, JAR_W, JAR_H, r);
    ctx.stroke();

    // "FORT KNOX" label
    this._drawLabel(ctx, y0);
  }

  _drawAcornPile(ctx, jarX, jarY) {
    // Three rows of golden acorn ellipses
    const rows = [
      { count: 4, rowY: -12, scale: 0.95 },
      { count: 3, rowY: -28, scale: 0.80 },
      { count: 2, rowY: -42, scale: 0.65 },
    ];

    for (const row of rows) {
      const spacing = (JAR_W - 8) / row.count;
      for (let i = 0; i < row.count; i++) {
        const ax = jarX + 4 + spacing * (i + 0.5);
        const ay = row.rowY;
        const aw = 9 * row.scale;
        const ah = 11 * row.scale;

        // Body
        ctx.fillStyle = C.acorn1;
        ctx.beginPath();
        ctx.ellipse(ax, ay + ah * 0.3, aw, ah * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        // Shimmer
        ctx.fillStyle = C.acorn2;
        ctx.beginPath();
        ctx.ellipse(ax - aw * 0.15, ay + ah * 0.1, aw * 0.35, ah * 0.3, -0.3, 0, Math.PI * 2);
        ctx.fill();
        // Cap
        ctx.fillStyle = C.acornCap;
        ctx.beginPath();
        ctx.ellipse(ax, ay - ah * 0.28, aw * 0.85, ah * 0.28, 0, 0, Math.PI);
        ctx.fill();
      }
    }
  }

  _drawLid(ctx) {
    const lx = -LID_W / 2;
    const ly = -JAR_H - LID_H;

    // Dark base of lid
    ctx.fillStyle = C.lidDark;
    _rrectPath(ctx, lx, ly + LID_H * 0.55, LID_W, LID_H * 0.45, 4);
    ctx.fill();

    // Lid top
    ctx.fillStyle = C.lid;
    _rrectPath(ctx, lx, ly, LID_W, LID_H * 0.6, 5);
    ctx.fill();

    // Lid highlight
    ctx.fillStyle = C.lidHL;
    _rrectPath(ctx, lx + 5, ly + 3, LID_W - 10, LID_H * 0.22, 3);
    ctx.fill();

    // Lid knob
    ctx.fillStyle = C.lid;
    ctx.beginPath();
    ctx.ellipse(0, ly - 7, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.lidHL;
    ctx.beginPath();
    ctx.ellipse(-2, ly - 9, 5, 3.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawLabel(ctx, jarY) {
    // Small label band in the middle of the jar
    const lw = JAR_W - 14;
    const lh = 22;
    const lx = -lw / 2;
    const ly = jarY + JAR_H / 2 - lh / 2 - 6;

    ctx.fillStyle = C.labelBg;
    _rrectPath(ctx, lx, ly, lw, lh, 4);
    ctx.fill();

    ctx.fillStyle    = C.label;
    ctx.font         = 'bold 11px system-ui, sans-serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FORT KNOX', 0, ly + lh / 2 + 1);
  }

  _drawSparkles(ctx) {
    const t = this._t;
    for (const sp of this._sparkles) {
      const phase  = (t * sp.speed + sp.offset) % 1;
      const alpha  = Math.max(0, Math.sin(phase * Math.PI));
      const scale  = 0.5 + alpha * 0.8;
      const jx     = this.x + sp.dx - this.x; // relative to translate
      const jy     = sp.dy - JAR_H * 0.5;

      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.translate(sp.dx, jy);
      ctx.scale(scale, scale);
      _drawStar(ctx, 0, 0, sp.size, C.sparkle);
      ctx.restore();
    }
  }

  _buildSparkles() {
    // 8 sparkles scattered around the jar area
    const sparkles = [];
    const rng = mulberry32(0xABCD1234);
    for (let i = 0; i < 8; i++) {
      sparkles.push({
        dx:     (rng() - 0.5) * (JAR_W + 30),
        dy:     -(rng() * 0.85 + 0.05) * (JAR_H + LID_H),
        size:   4 + rng() * 6,
        speed:  0.4 + rng() * 0.6,
        offset: rng(),
      });
    }
    return sparkles;
  }
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function _rrectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function _drawStar(ctx, cx, cy, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const ox = Math.cos(angle) * size;
    const oy = Math.sin(angle) * size;
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + ox, cy + oy);
  }
  ctx.lineWidth   = size * 0.5;
  ctx.strokeStyle = color;
  ctx.lineCap     = 'round';
  ctx.stroke();

  // Centre dot
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.35, 0, Math.PI * 2);
  ctx.fill();
}

/** Fast seeded PRNG (mulberry32) for deterministic sparkle positions. */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
