/**
 * Catapult.js
 *
 * A medieval-style catapult that launches the squirrel in a parabolic arc.
 *
 * Dimensions   : 100 × 80 px (virtual)
 * Rotations    : 2 steps — launches RIGHT, launches LEFT
 * Placement    : must rest on flat terrain (no rotation required on terrain check)
 *
 * Behaviour
 * ─────────
 *   When the squirrel walks onto the bucket area:
 *     1. Squirrel stops for 0.3 s (loading phase, arm cocked)
 *     2. Arm swings forward; squirrel enters LAUNCHED state
 *     3. Squirrel is given a velocity that produces a 300 px horizontal /
 *        250 px peak-height parabolic arc.
 *     4. At arc end gravity resumes (squirrel enters FALLING naturally).
 *   After firing, the catapult arm resets over 0.8 s.
 *   One-shot per placement (cooldown 2 s to avoid re-trigger).
 */

import { Item }                from '../Item.js';
import { getAudioManager }    from '../AudioManager.js';
import { triggerScreenShake } from '../screenShake.js';

const W = 100;
const H = 80;

// Rotation steps: both at angle 0 so the canvas is never flipped upside-down.
// Direction (LEFT vs RIGHT) is tracked separately via this._dir.
const STEPS = [0, 0];

// Physics of the launch — tuned so the arc reaches ~250 px peak over ~300 px
// Using vy² = 2·g·h  →  vy = sqrt(2·800·250) ≈ 632 px/s upward
// Time to peak = vy / g ≈ 0.79 s
// Horizontal speed to cover 300 px in that time: vx = 300 / 0.79 ≈ 380 px/s
const LAUNCH_VX = 380;
const LAUNCH_VY = -632;

// Load delay before arm fires (seconds)
const LOAD_DELAY = 0.3;
// Arm reset duration (seconds)
const RESET_DUR  = 0.8;
// Cooldown between fires (seconds)
const COOLDOWN   = 2.0;

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  wheel:       '#5D4037',
  wheelHL:     '#795548',
  wheelSpoke:  '#4E342E',
  axle:        '#3E2723',
  frame:       '#6D4C41',
  frameHL:     '#8D6E63',
  frameDark:   '#4E342E',
  arm:         '#8D6E63',
  armHL:       '#A1887F',
  armDark:     '#5D4037',
  bucket:      '#795548',
  bucketHL:    '#8D6E63',
  rope:        '#D7CCC8',
  counterW:    '#4E342E',
  counterWHL:  '#6D4C41',
  metal:       '#607D8B',
  metalHL:     '#90A4AE',
  // placement
  validFill:   'rgba(60,220,80,0.18)',
  validStroke: 'rgba(60,220,80,0.70)',
  badFill:     'rgba(220,60,60,0.18)',
  badStroke:   'rgba(220,60,60,0.70)',
};

export class Catapult extends Item {
  constructor(x = 0, y = 0) {
    super(x, y, W, H);

    /**
     * State machine:
     *   'idle'    — waiting for squirrel
     *   'loading' — squirrel in bucket, arm cocked
     *   'firing'  — arm swinging, squirrel launched
     *   'resetting' — arm returning to idle
     */
    this._phase      = 'idle';
    this._phaseTimer = 0;

    /** Arm angle in radians.  0 = cocked (arm up/back), 1 = fired (arm forward) */
    this._armPhase   = 0;   // 0=cocked, 1=fired

    /** Cooldown timer */
    this._cooldown   = 0;

    /** The squirrel currently being loaded (held still) */
    this._loadedSquirrel = null;

    /**
     * Launch direction: +1 = fires RIGHT, -1 = fires LEFT.
     * Toggled by rotate() instead of using canvas angle, so the
     * catapult art is never drawn upside-down.
     */
    this._dir = 1;
  }

  get type()          { return 'catapult'; }
  get label()         { return 'Catapult'; }
  get rotationSteps() { return STEPS; }

  /** Override rotate() to toggle direction instead of rotating the canvas. */
  rotate() {
    super.rotate();          // advances _rotationIndex (stays at 0 for both steps)
    this._dir *= -1;         // flip LEFT ↔ RIGHT
  }

  // ─── Placement validation ─────────────────────────────────────────────────

  canPlaceAt(px, py, terrain, others) {
    // Both bottom-left and bottom-right corners need support
    const footY = py + H / 2;
    const hw    = W / 2 - 5;
    const leftOk  = !!terrain.platformBelow(px - hw, footY, 60);
    const rightOk = !!terrain.platformBelow(px + hw, footY, 60);
    if (leftOk && rightOk) return true;

    // Also check items below
    for (const item of others) {
      if (item === this || !item.placed) continue;
      const b = item.getCollisionBox();
      for (const tx of [px - hw, px + hw]) {
        if (tx >= b.x && tx <= b.x + b.width) {
          const dist = b.y - footY;
          if (dist >= -5 && dist <= 60) return true;
        }
      }
    }
    return false;
  }

  // ─── Squirrel interaction ─────────────────────────────────────────────────

  onSquirrelContact(squirrel) {
    if (this._phase !== 'idle') return;
    if (this._cooldown > 0) return;
    if (squirrel.vy < 0) return;  // rising — ignore

    // Start loading
    this._phase          = 'loading';
    this._phaseTimer     = 0;
    this._armPhase       = 0;
    this._loadedSquirrel = squirrel;

    // Put squirrel in RIDING state so its own physics loop is passive
    squirrel._enterState('RIDING');
    squirrel.vx = 0;
    squirrel.vy = 0;
    squirrel._grounded = true;
    console.log('[Catapult] loading squirrel…');
  }

  // ─── Update ──────────────────────────────────────────────────────────────

  update(dt) {
    if (this._cooldown > 0) this._cooldown -= dt;

    switch (this._phase) {
      case 'loading': {
        this._phaseTimer += dt;
        // Keep squirrel frozen in bucket position
        if (this._loadedSquirrel) {
          const bucketPos = this._getBucketWorldPos();
          this._loadedSquirrel.x  = bucketPos.x;
          this._loadedSquirrel.y  = bucketPos.y;
          this._loadedSquirrel.vx = 0;
          this._loadedSquirrel.vy = 0;
          this._loadedSquirrel._grounded = true;
        }
        if (this._phaseTimer >= LOAD_DELAY) {
          this._fire();
        }
        break;
      }
      case 'firing': {
        // Arm swings forward quickly
        this._phaseTimer += dt;
        this._armPhase = Math.min(this._phaseTimer / 0.15, 1);
        if (this._phaseTimer >= 0.15) {
          this._phase      = 'resetting';
          this._phaseTimer = 0;
        }
        break;
      }
      case 'resetting': {
        this._phaseTimer += dt;
        // Arm returns to idle (cocked) position slowly
        this._armPhase = 1 - Math.min(this._phaseTimer / RESET_DUR, 1);
        if (this._phaseTimer >= RESET_DUR) {
          this._phase    = 'idle';
          this._armPhase = 0;
        }
        break;
      }
    }
  }

  _fire() {
    this._phase      = 'firing';
    this._phaseTimer = 0;
    this._cooldown   = COOLDOWN;

    const sq = this._loadedSquirrel;
    this._loadedSquirrel = null;

    if (!sq) return;

    getAudioManager().playCatapultLaunch();

    // Direction based on catapult rotation
    const dir = this._dir;
    sq.vx = LAUNCH_VX * dir;
    sq.vy = LAUNCH_VY;
    sq._grounded = false;
    sq._enterState('LAUNCHED');

    // Screen shake on launch (subtle)
    triggerScreenShake(3.5, 0.22);

    // Store launch direction for particle emission by squirrel.onLaunch
    this._lastLaunchDir = dir;

    console.log('[Catapult] launched! vx =', sq.vx, 'vy =', sq.vy);
  }

  /**
   * World position of the bucket (where the squirrel sits during loading).
   * The bucket is at the tip of the arm when cocked.
   */
  _getBucketWorldPos() {
    const dir = this._dir;
    // Arm tip when cocked: above and slightly behind the catapult
    return {
      x: this.x - dir * 20,
      y: this.y - H / 2 - 10,
    };
  }

  // ─── Drawing ──────────────────────────────────────────────────────────────

  draw(ctx) {
    const hw = W / 2;
    const hh = H / 2;

    // Direction: 1=right, -1=left
    const dir = this._dir;

    // ── Wheels ──
    this._drawWheel(ctx, -hw + 18, hh - 18, 18);
    this._drawWheel(ctx,  hw - 18, hh - 18, 18);

    // ── Frame / base ──
    ctx.fillStyle = C.frame;
    ctx.fillRect(-hw + 6, hh - 36, W - 12, 20);
    ctx.fillStyle = C.frameHL;
    ctx.fillRect(-hw + 6, hh - 36, W - 12, 5);

    // Frame cross-beam
    ctx.fillStyle = C.frameDark;
    ctx.fillRect(-hw + 12, hh - 52, 8, 18);  // left leg
    ctx.fillRect( hw - 20, hh - 52, 8, 18);  // right leg

    // ── Arm (pivot at centre-bottom area, rotates forward when fired) ──
    // Arm goes backward (dir<0: right, dir>0: left) when cocked,
    // forward when fired.
    ctx.save();
    // Pivot point
    const pivX = dir * 10;
    const pivY = hh - 42;
    ctx.translate(pivX, pivY);

    // arm rotates from cocked (-70°·dir) to fired (+40°·dir)
    const cockedAngle = -dir * (Math.PI * 0.5);   // pointing back
    const firedAngle  =  dir * (Math.PI * 0.22);  // pointing forward+up
    const armAngle = cockedAngle + this._armPhase * (firedAngle - cockedAngle);
    ctx.rotate(armAngle);

    // Arm beam
    const armLen = 55;
    ctx.fillStyle = C.arm;
    ctx.fillRect(-4, -armLen, 8, armLen);
    ctx.fillStyle = C.armHL;
    ctx.fillRect(-4, -armLen, 3, armLen);

    // Counterweight at bottom
    ctx.fillStyle = C.counterW;
    ctx.beginPath();
    ctx.arc(0, 10, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.counterWHL;
    ctx.beginPath();
    ctx.arc(-2, 8, 5, 0, Math.PI * 2);
    ctx.fill();

    // Rope + bucket at arm tip
    const bucketY = -armLen - 8;
    ctx.strokeStyle = C.rope;
    ctx.lineWidth   = 2;
    ctx.beginPath();
    ctx.moveTo(0, -armLen);
    ctx.lineTo(0, bucketY - 8);
    ctx.stroke();

    // Bucket
    ctx.fillStyle   = C.bucket;
    ctx.strokeStyle = C.metal;
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, bucketY - 8);
    ctx.lineTo(-14, bucketY + 4);
    ctx.lineTo( 14, bucketY + 4);
    ctx.lineTo( 12, bucketY - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.bucketHL;
    ctx.fillRect(-10, bucketY - 6, 20, 4);

    // Metal tip / pin
    ctx.fillStyle = C.metal;
    ctx.beginPath();
    ctx.arc(0, -armLen, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // ── Axle pin ──
    ctx.fillStyle = C.metal;
    ctx.beginPath();
    ctx.arc(pivX, pivY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.metalHL;
    ctx.beginPath();
    ctx.arc(pivX - 1, pivY - 1, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawWheel(ctx, cx, cy, r) {
    // Outer rim
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = C.wheel;
    ctx.fill();
    ctx.strokeStyle = C.wheelSpoke;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Highlight
    ctx.beginPath();
    ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = C.wheelHL;
    ctx.fill();

    // Spokes
    ctx.strokeStyle = C.wheelSpoke;
    ctx.lineWidth   = 1.5;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }

    // Hub
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = C.axle;
    ctx.fill();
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
