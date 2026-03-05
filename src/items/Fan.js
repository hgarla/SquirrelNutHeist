/**
 * Fan.js
 *
 * A desk fan that blows the squirrel in its facing direction.
 *
 * Dimensions   : 70 × 70 px (virtual)
 * Rotations    : 3 steps — faces RIGHT (0°), faces LEFT (180°), faces UP (270°)
 * Placement    : must rest on a solid surface within 60 px below
 *
 * Behaviour
 * ─────────
 *   Wind zone: 200 px rectangle extending from the fan's front face.
 *   • Horizontal fan (right/left): overrides squirrel vx with fan force while
 *     inside the zone.  On exit the squirrel continues walking in the blown
 *     direction.
 *   • Upward fan: applies upward force that cancels gravity, causing the
 *     squirrel to float slowly upward while inside the zone.
 *   Fan activates automatically when RUN phase starts (blades spin, wind
 *   lines animate).
 */

import { Item }             from '../Item.js';
import { getAudioManager } from '../AudioManager.js';

const W = 70;
const H = 70;

// Wind zone length (px) extending from the fan front
const WIND_LEN      = 200;
// Horizontal wind force (px/s) — replaces walk speed
const WIND_FORCE_H  = 280;
// Upward wind force (px/s²) — counters gravity (gravity is 800)
const WIND_FORCE_UP = 900;  // slightly more than gravity so squirrel rises

// Rotation steps: RIGHT (0), LEFT (π), UP (-π/2)
const STEPS = [0, Math.PI, -Math.PI / 2];

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  base:        '#2C3E50',
  baseHL:      '#3D5166',
  body:        '#2980B9',
  bodyHL:      '#3498DB',
  bodyDark:    '#1A5276',
  grille:      'rgba(255,255,255,0.15)',
  bladeFill:   '#AED6F1',
  bladeStroke: '#5DADE2',
  hub:         '#1A5276',
  hubHL:       '#2E86C1',
  wind:        'rgba(100,180,255,0.35)',
  windStroke:  'rgba(100,180,255,0.55)',
  // placement
  validFill:   'rgba(60,220,80,0.18)',
  validStroke: 'rgba(60,220,80,0.70)',
  badFill:     'rgba(220,60,60,0.18)',
  badStroke:   'rgba(220,60,60,0.70)',
};

export class Fan extends Item {
  constructor(x = 0, y = 0) {
    super(x, y, W, H);
    /** Blade spin angle in radians (driven by _runTimer) */
    this._bladeAngle = 0;
    /** Elapsed time since RUN started — drives animations */
    this._runTimer   = 0;
    /** True once the RUN phase has started (set by GameManager via update) */
    this._running    = false;
    /** Animated wind phase offset */
    this._windPhase  = 0;
    /** Unique audio key for this fan's loop */
    this._audioKey   = `fan_${Math.random().toString(36).slice(2, 7)}`;
  }

  get type()          { return 'fan'; }
  get label()         { return 'Fan'; }
  get rotationSteps() { return STEPS; }

  // ─── Placement validation ─────────────────────────────────────────────────

  canPlaceAt(px, py, terrain, others) {
    const footY = py + H / 2;
    if (terrain.platformBelow(px, footY, 60)) return true;
    for (const item of others) {
      if (item === this || !item.placed) continue;
      const b = item.getCollisionBox();
      if (px >= b.x && px <= b.x + b.width) {
        const dist = b.y - footY;
        if (dist >= -5 && dist <= 60) return true;
      }
    }
    return false;
  }

  // ─── Wind zone ───────────────────────────────────────────────────────────

  /**
   * Returns the wind-zone rectangle { x, y, width, height } in world coords,
   * oriented in the fan's blow direction.
   *
   * The zone is intentionally tall/wide enough to envelope the squirrel
   * (whose foot y can be up to ~80 px below the fan centre when both sit
   * on the same ground surface).
   */
  getWindZone() {
    const a   = this.angle;
    const cos = Math.cos(a);
    const sin = Math.sin(a);

    if (Math.abs(cos) > Math.abs(sin)) {
      // ── Horizontal fan (right or left) ───────────────────────────────────
      const dir    = cos > 0 ? 1 : -1;
      // Zone spans from the fan face to WIND_LEN ahead.
      const startX = dir > 0 ? this.x + W / 2 : this.x - W / 2 - WIND_LEN;
      // Height: covers from well above the fan to well below so squirrel feet
      // (at ground level) are always inside even when fan rests on ground.
      const zoneH  = 120;          // tall enough for the squirrel's full body
      return {
        x:      startX,
        y:      this.y - zoneH / 2,
        width:  WIND_LEN,
        height: zoneH,
        dirX:   dir,
        dirY:   0,
      };
    } else {
      // ── Upward fan ────────────────────────────────────────────────────────
      const zoneW  = 80;           // wide enough for the squirrel (36 px body)
      const startY = this.y - H / 2 - WIND_LEN;
      return {
        x:      this.x - zoneW / 2,
        y:      startY,
        width:  zoneW,
        height: WIND_LEN,
        dirX:   0,
        dirY:   -1,
      };
    }
  }

  /**
   * Returns true if the squirrel at (wx, footY) is inside the wind zone.
   * We test both the foot position and the body centre (foot - 40 px) so
   * the squirrel is fully captured even when running on the same surface.
   */
  isInWindZone(wx, footY) {
    const z    = this.getWindZone();
    const midY = footY - 40;   // approximate body centre
    const inX  = wx    >= z.x && wx    <= z.x + z.width;
    const inYf = footY >= z.y && footY <= z.y + z.height;
    const inYm = midY  >= z.y && midY  <= z.y + z.height;
    return inX && (inYf || inYm);
  }

  // ─── Squirrel interaction ─────────────────────────────────────────────────

  /**
   * Called by GameManager each frame during RUN to apply wind physics.
   * (Not the standard onSquirrelContact — that handles landing only.)
   * @param {import('../Squirrel.js').Squirrel} squirrel
   * @param {number} dt
   */
  applyWindToSquirrel(squirrel, dt) {
    if (!this._running) return;
    if (squirrel.isDead || squirrel.isCelebrating) return;
    if (squirrel.state === 'ZIPLINING' || squirrel.state === 'RIDING') return;

    const z = this.getWindZone();
    if (!this.isInWindZone(squirrel.x, squirrel.y)) return;

    if (z.dirX !== 0) {
      // Horizontal wind — push the squirrel directly so the boost is visible
      // even though _updateWalking() re-sets vx each frame.
      // We move x directly by the extra speed above normal walk speed.
      const extraSpeed = WIND_FORCE_H - 200; // 200 = WALK_SPEED
      squirrel.x += z.dirX * extraSpeed * dt;
      // Force direction so the squirrel faces (and walks) the right way on exit
      squirrel.direction = z.dirX;
    } else if (z.dirY < 0) {
      // Upward wind — apply upward acceleration each frame.
      // At WIND_FORCE_UP > GRAVITY the squirrel will float upward.
      squirrel.vy -= WIND_FORCE_UP * dt;
      // Clamp so it doesn't rocket past the top of the screen
      if (squirrel.vy < -300) squirrel.vy = -300;
    }
  }

  onSquirrelContact(_squirrel) {
    // Fan is not a landing platform — squirrel lands on the base via the
    // normal collision AABB.  Wind is applied separately via applyWindToSquirrel.
  }

  // ─── Update ──────────────────────────────────────────────────────────────

  update(dt) {
    if (this._running) {
      this._runTimer  += dt;
      this._bladeAngle = (this._bladeAngle + dt * 12) % (Math.PI * 2);  // ~2 rps
      this._windPhase  = (this._windPhase  + dt * 3)  % (Math.PI * 2);
    }
  }

  /** Called by GameManager when RUN phase begins. */
  startRun() {
    this._running = true;
    getAudioManager().startFanLoop(this._audioKey);
  }

  /** Called by GameManager when returning to BUILD. */
  stopRun() {
    this._running = false;
    this._runTimer = 0;
    this._bladeAngle = 0;
    this._windPhase  = 0;
    getAudioManager().stopFanLoop(this._audioKey);
  }

  // ─── Drawing ──────────────────────────────────────────────────────────────

  draw(ctx) {
    const hw = W / 2;
    const hh = H / 2;

    // ── Base / Stand ──
    ctx.fillStyle = C.base;
    ctx.fillRect(-hw, hh - 16, W, 16);
    ctx.fillStyle = C.baseHL;
    ctx.fillRect(-hw, hh - 16, W, 4);

    // Neck
    ctx.fillStyle = C.base;
    ctx.fillRect(-6, -10, 12, hh - 4);

    // ── Fan body (circular housing) ──
    ctx.beginPath();
    ctx.arc(0, -8, 26, 0, Math.PI * 2);
    ctx.fillStyle = C.body;
    ctx.fill();

    // Body highlight
    ctx.beginPath();
    ctx.arc(-6, -14, 20, -Math.PI * 0.8, 0.1);
    ctx.strokeStyle = C.bodyHL;
    ctx.lineWidth   = 4;
    ctx.stroke();

    // Grille rings
    for (let r = 8; r <= 22; r += 7) {
      ctx.beginPath();
      ctx.arc(0, -8, r, 0, Math.PI * 2);
      ctx.strokeStyle = C.grille;
      ctx.lineWidth   = 1.5;
      ctx.stroke();
    }
    // Grille spokes
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(Math.cos(a) * 22, -8 + Math.sin(a) * 22);
      ctx.strokeStyle = C.grille;
      ctx.lineWidth   = 1;
      ctx.stroke();
    }

    // ── Spinning blades ──
    ctx.save();
    ctx.translate(0, -8);
    ctx.rotate(this._bladeAngle);
    const numBlades = 4;
    for (let i = 0; i < numBlades; i++) {
      ctx.save();
      ctx.rotate((i / numBlades) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(4, -4, 14, -2, 18, -8);
      ctx.bezierCurveTo(20, -12, 10, -16, 4, -14);
      ctx.bezierCurveTo(0, -12, -2, -6, 0, 0);
      ctx.fillStyle   = C.bladeFill;
      ctx.fill();
      ctx.strokeStyle = C.bladeStroke;
      ctx.lineWidth   = 1;
      ctx.stroke();
      ctx.restore();
    }
    // Hub
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fillStyle = C.hub;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-1, -1, 2, 0, Math.PI * 2);
    ctx.fillStyle = C.hubHL;
    ctx.fill();
    ctx.restore();

    // ── Wind zone indicator (animated wavy lines) ──
    if (this._running) {
      this._drawWindLines(ctx);
    }
  }

  _drawWindLines(ctx) {
    // draw() is called with ctx already translated to item centre (0,0).
    const numLines = 5;
    ctx.save();
    ctx.globalAlpha = 0.50;

    if (Math.abs(Math.cos(this.angle)) > Math.abs(Math.sin(this.angle))) {
      // Horizontal fan — lines spread across zone height (120 px → -60 to +60)
      const dir    = Math.cos(this.angle) > 0 ? 1 : -1;
      const startX = dir > 0 ? W / 2 : -W / 2;
      for (let i = 0; i < numLines; i++) {
        const yOff  = -50 + i * 25;      // spread over ~100 px (zone is 120 px)
        const phase = this._windPhase + i * 0.8;
        ctx.beginPath();
        for (let s = 0; s <= 10; s++) {
          const px = startX + dir * (s / 10) * WIND_LEN;
          const py = yOff + Math.sin(phase + s * 0.7) * 4;
          s === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.strokeStyle = C.windStroke;
        ctx.lineWidth   = 1.5;
        ctx.stroke();
      }
    } else {
      // Upward fan — lines spread horizontally across zone width (80 px)
      const startY = -H / 2;
      for (let i = 0; i < numLines; i++) {
        const xOff  = -40 + i * 20;      // spread over 80 px (zone width)
        const phase = this._windPhase + i * 0.8;
        ctx.beginPath();
        for (let s = 0; s <= 10; s++) {
          const px = xOff + Math.sin(phase + s * 0.7) * 4;
          const py = startY - (s / 10) * WIND_LEN;
          s === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.strokeStyle = C.windStroke;
        ctx.lineWidth   = 1.5;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  drawPlacementPreview(ctx, valid) {
    ctx.save();
    ctx.translate(this.x, this.y);
    const hw = W / 2 + 4;
    const hh = H / 2 + 4;
    ctx.fillStyle   = valid ? C.validFill   : C.badFill;
    ctx.strokeStyle = valid ? C.validStroke : C.badStroke;
    ctx.lineWidth   = 2;
    ctx.setLineDash([6, 4]);
    ctx.fillRect(-hw, -hh, W + 8, H + 8);
    ctx.strokeRect(-hw, -hh, W + 8, H + 8);
    ctx.setLineDash([]);
    ctx.restore();
  }
}
