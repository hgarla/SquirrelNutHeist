/**
 * RopeHook.js
 *
 * A rope with a hook that hangs vertically from an elevated platform.
 * The squirrel grabs the bottom of the rope and climbs straight up,
 * emerging on top of the platform the hook is attached to.
 *
 * Geometry
 * ────────
 *   Hook point  : (this.x, this.y)  — attached to the platform surface above
 *   Rope length : 280 px, hanging straight DOWN from the hook
 *   Rope bottom : (this.x, this.y + ROPE_LEN)
 *
 * Placement
 * ─────────
 *   The hook must be placed near the TOP surface of an elevated platform
 *   (within 50 px of the platform's y coordinate and within its x span).
 *   The rope hangs down from there.
 *
 * Behaviour
 * ─────────
 *   Squirrel enters the grab zone near the rope's bottom →
 *   grabs on → enters ZIPLINING state → climbs upward at 180 px/s →
 *   reaches the hook at the top → exits onto the platform (WALKING state).
 *
 * No rotation steps — rope is always vertical.
 */

import { Item }             from '../Item.js';
import { getAudioManager } from '../AudioManager.js';

// ─── Geometry constants ───────────────────────────────────────────────────────
const ROPE_LEN    = 280;   // px — rope hangs this far below the hook
const CLIMB_SPEED = 180;   // px/s — how fast the squirrel climbs
const GRAB_RADIUS = 50;    // px — squirrel must be this close to the bottom to grab

// Collision box dimensions
const BOX_W = 24;          // narrow horizontal box around the rope

// Rotation: ropes are always vertical, no rotation
const STEPS = [0];

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  // Hook / bracket
  hookIron:    '#4A3728',
  hookIronHL:  '#7A5A40',
  hookIronDark:'#1A0C04',
  hookBolt:    '#888888',
  hookBoltHL:  '#BBBBBB',

  // Rope
  rope:        '#9B7A1E',
  ropeLight:   '#C8A050',
  ropeDark:    '#5A4010',
  ropeShadow:  'rgba(40,25,0,0.40)',

  // Knots
  knotDark:    '#5A4010',
  knotHL:      '#D4A840',

  // Fringe / end
  fringe:      '#7A5A14',

  // Grip ring (shown while squirrel climbs)
  grip:        '#546E7A',
  gripHL:      '#90A4AE',
  gripRim:     '#263238',

  // Placement preview
  validFill:   'rgba(60,220,80,0.18)',
  validStroke: 'rgba(60,220,80,0.70)',
  badFill:     'rgba(220,60,60,0.18)',
  badStroke:   'rgba(220,60,60,0.70)',
};

export class RopeHook extends Item {
  constructor(x = 0, y = 0) {
    super(x, y, BOX_W, ROPE_LEN);

    /** How far up the rope the squirrel has climbed (px, 0 = bottom, ROPE_LEN = top) */
    this._climbProgress = 0;

    /** The squirrel currently on the rope */
    this._rider = null;

    /** True while a squirrel is climbing */
    this._active = false;

    /** Cooldown after squirrel exits (prevents immediate re-grab) */
    this._cooldown = 0;

    /** Unique audio key for this rope's loop */
    this._audioKey = `rope_${Math.random().toString(36).slice(2, 7)}`;
  }

  get type()          { return 'rope_hook'; }
  get label()         { return 'Rope'; }
  get rotationSteps() { return STEPS; }

  // ─── Geometry helpers ─────────────────────────────────────────────────────

  /** World position of the hook (top of rope, attached to platform) */
  get hookPos() {
    return { x: this.x, y: this.y };
  }

  /** World position of the bottom of the rope (grab point) */
  get ropeBottom() {
    return { x: this.x, y: this.y + ROPE_LEN };
  }

  // ─── Collision box ────────────────────────────────────────────────────────

  /**
   * Narrow vertical box spanning the full rope length.
   * Used for placement hit-testing and reposition drags.
   * The rope is NOT a walkable platform (getSurfaceY returns null).
   */
  getCollisionBox() {
    return {
      x:      this.x - BOX_W / 2,
      y:      this.y,
      width:  BOX_W,
      height: ROPE_LEN,
    };
  }

  /** Rope is not walkable — squirrel can only grab, not stand on it. */
  getSurfaceY(_wx) { return null; }

  // ─── Placement validation ─────────────────────────────────────────────────

  /**
   * Valid placement: hook point must be near the TOP surface of an elevated
   * terrain platform or placed item, so the rope hangs below it usefully.
   */
  canPlaceAt(px, py, terrain, others) {
    const snapDist = 50;  // px above/below the platform surface

    // Check terrain platforms
    for (const p of terrain.platforms) {
      // py near the top surface of the platform (p.y)?
      if (Math.abs(py - p.y) <= snapDist &&
          px >= p.x - 20 &&
          px <= p.x + p.width + 20) {
        return true;
      }
    }

    // Check other placed items
    for (const item of others) {
      if (item === this || !item.placed) continue;
      const b = item.getCollisionBox();
      if (Math.abs(py - b.y) <= snapDist &&
          px >= b.x - 20 &&
          px <= b.x + b.width + 20) {
        return true;
      }
    }

    return false;
  }

  // ─── Squirrel interaction ─────────────────────────────────────────────────

  /**
   * Called each frame by GameManager when in RUN phase.
   * Grabs the squirrel if it's near the bottom of the rope.
   * Returns true if the squirrel was grabbed.
   */
  tryGrabSquirrel(squirrel) {
    if (this._active || this._cooldown > 0) return false;
    if (squirrel.isDead || squirrel.isCelebrating) return false;
    if (squirrel.state === 'ZIPLINING') return false;

    const bot = this.ropeBottom;
    const dx  = squirrel.x - bot.x;
    const dy  = squirrel.y - bot.y;
    if (Math.hypot(dx, dy) > GRAB_RADIUS) return false;

    // Grab!
    this._active        = true;
    this._climbProgress = 0;
    this._rider         = squirrel;

    squirrel._enterState('ZIPLINING');
    squirrel.vx = 0;
    squirrel.vy = 0;
    // Snap squirrel to rope centre horizontally
    squirrel.x = this.x;
    squirrel.y = bot.y;  // start at the very bottom

    getAudioManager().startRopeClimb(this._audioKey);
    console.log('[RopeHook] squirrel grabbed rope bottom, starting climb');
    return true;
  }

  /** No contact effect when rope body is walked into — grab only at the bottom. */
  onSquirrelContact(_squirrel) {}

  // ─── Update ──────────────────────────────────────────────────────────────

  update(dt) {
    if (this._cooldown > 0) this._cooldown -= dt;

    if (!this._active || !this._rider) return;

    // Advance climb upward
    this._climbProgress += CLIMB_SPEED * dt;

    if (this._climbProgress >= ROPE_LEN) {
      // ── Reached the top — exit onto the platform ──
      const sq = this._rider;

      // Place squirrel just above the hook point (on top of the platform)
      sq.x = this.x;
      sq.y = this.y - 1;   // 1px above hook = sitting on platform surface

      // Give a small horizontal push so it walks forward immediately
      sq.vx        = sq.direction * 60;
      sq.vy        = 0;
      sq._grounded = true;
      sq._enterState('WALKING');

      getAudioManager().stopRopeClimb(this._audioKey);

      this._active        = false;
      this._rider         = null;
      this._climbProgress = 0;
      this._cooldown      = 1.5;   // prevent re-grab for 1.5 s
      console.log('[RopeHook] squirrel reached top — exiting onto platform');
      return;
    }

    // Position squirrel along the rope (y decreases as it climbs)
    // climbProgress=0 → y = hookY + ROPE_LEN (bottom)
    // climbProgress=ROPE_LEN → y = hookY (top)
    this._rider.x = this.x;
    this._rider.y = this.y + ROPE_LEN - this._climbProgress;
    this._rider.vx = 0;
    this._rider.vy = 0;
  }

  // ─── Drawing ──────────────────────────────────────────────────────────────

  /**
   * Called by Item.render() with ctx translated to (this.x, this.y)
   * and rotated by this.angle (which is always 0, so effectively no rotation).
   * Origin = hook point at top of rope.
   */
  draw(ctx) {
    const len = ROPE_LEN;

    // ── Rope shadow (slightly offset right) ──
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(3, 10);
    ctx.quadraticCurveTo(7, len * 0.5, 3, len);
    ctx.strokeStyle = C.ropeShadow;
    ctx.lineWidth   = 7;
    ctx.lineCap     = 'round';
    ctx.stroke();
    ctx.restore();

    // ── Main rope body (slightly wavy for a natural look) ──
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(5, len * 0.35, 0, len * 0.65);
    ctx.quadraticCurveTo(-4, len * 0.82, 0, len);
    ctx.strokeStyle = C.rope;
    ctx.lineWidth   = 5;
    ctx.lineCap     = 'round';
    ctx.stroke();
    ctx.restore();

    // ── Rope highlight (thin bright line left edge) ──
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-2, 10);
    ctx.quadraticCurveTo(2, len * 0.35, -2, len * 0.65);
    ctx.quadraticCurveTo(-5, len * 0.82, -2, len);
    ctx.strokeStyle = C.ropeLight;
    ctx.lineWidth   = 1.5;
    ctx.lineCap     = 'round';
    ctx.stroke();
    ctx.restore();

    // ── Knots at regular intervals ──
    ctx.save();
    const knotPositions = [Math.round(len * 0.22), Math.round(len * 0.44),
                            Math.round(len * 0.66), Math.round(len * 0.88)];
    for (const ky of knotPositions) {
      // Knot body
      ctx.beginPath();
      ctx.ellipse(0, ky, 5, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.knotDark;
      ctx.fill();
      // Knot highlight
      ctx.beginPath();
      ctx.arc(-1, ky - 1, 2, 0, Math.PI * 2);
      ctx.fillStyle = C.knotHL;
      ctx.fill();
    }
    ctx.restore();

    // ── Bottom fringe / rope end ──
    this._drawRopeEnd(ctx, 0, len);

    // ── Hook bracket at the top ──
    this._drawHook(ctx, 0, 0);

    // ── Grip ring (shown at squirrel position during climb) ──
    if (this._active && this._climbProgress > 0) {
      const gripY = ROPE_LEN - this._climbProgress;
      this._drawGrip(ctx, 0, gripY);
    } else if (!this._active) {
      // Show grip ring idle at the bottom of the rope
      this._drawGrip(ctx, 0, len - 18);
    }
  }

  /**
   * Draw the iron hook / bracket that attaches to the platform.
   * Drawn at (cx, cy) which is always the hook point (0, 0).
   */
  _drawHook(ctx, cx, cy) {
    ctx.save();

    // Mounting plate (flat bar bolted to underside of platform)
    const plateW = 28;
    const plateH = 10;
    ctx.fillStyle = C.hookIronDark;
    ctx.fillRect(cx - plateW / 2, cy - plateH, plateW, plateH);

    // Plate highlight
    const pg = ctx.createLinearGradient(cx - plateW / 2, cy - plateH, cx + plateW / 2, cy - plateH);
    pg.addColorStop(0, C.hookIronHL);
    pg.addColorStop(0.5, C.hookIron);
    pg.addColorStop(1, C.hookIronDark);
    ctx.fillStyle = pg;
    ctx.fillRect(cx - plateW / 2, cy - plateH, plateW, plateH - 2);

    // Bolts on the plate
    for (const bx of [cx - 10, cx + 10]) {
      ctx.beginPath();
      ctx.arc(bx, cy - plateH / 2, 3, 0, Math.PI * 2);
      ctx.fillStyle = C.hookBolt;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx - 0.5, cy - plateH / 2 - 0.5, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = C.hookBoltHL;
      ctx.fill();
    }

    // Hook ring (where the rope loops through)
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 8, Math.PI, Math.PI * 2);  // upper half-circle
    ctx.strokeStyle = C.hookIron;
    ctx.lineWidth   = 5;
    ctx.stroke();
    // Inner ring highlight
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 8, Math.PI, Math.PI * 2);
    ctx.strokeStyle = C.hookIronHL;
    ctx.lineWidth   = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw rope fringe / knotted end at the bottom of the rope.
   */
  _drawRopeEnd(ctx, cx, cy) {
    ctx.save();
    ctx.strokeStyle = C.fringe;
    ctx.lineWidth   = 2;
    ctx.lineCap     = 'round';
    // Short dangling strands
    const strands = [[-4, 10], [-1, 14], [3, 11], [0, 16]];
    for (const [dx, len] of strands) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy);
      ctx.lineTo(cx + dx + (dx * 0.3), cy + len);
      ctx.stroke();
    }
    // Knot ball at end
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fillStyle = C.knotDark;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - 1.5, cy - 1.5, 3, 0, Math.PI * 2);
    ctx.fillStyle = C.knotHL;
    ctx.fill();
    ctx.restore();
  }

  /**
   * Draw the grip ring (like a wooden ring the squirrel clings to).
   * Rendered at (cx, cy) relative to the rope origin.
   */
  _drawGrip(ctx, cx, cy) {
    ctx.save();

    // Outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fillStyle = C.grip;
    ctx.fill();
    ctx.strokeStyle = C.gripRim;
    ctx.lineWidth   = 2;
    ctx.stroke();

    // Inner groove
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.strokeStyle = C.gripRim;
    ctx.lineWidth   = 2;
    ctx.stroke();

    // Highlight
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 3, 3, 0, Math.PI * 2);
    ctx.fillStyle = C.gripHL;
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw a ghost / dashed rope preview while dragging.
   * Called by ItemManager — shown on top of the dragged item.
   */
  drawPlacementPreview(ctx, valid) {
    ctx.save();
    ctx.translate(this.x, this.y);

    const strokeColor = valid ? C.validStroke : C.badStroke;
    const fillColor   = valid ? C.validFill   : C.badFill;

    // Dashed vertical rope
    ctx.setLineDash([10, 6]);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth   = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, ROPE_LEN);
    ctx.stroke();
    ctx.setLineDash([]);

    // Hook circle at top
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle   = fillColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth   = 2;
    ctx.fill();
    ctx.stroke();

    // Grab-zone circle at bottom
    ctx.beginPath();
    ctx.arc(0, ROPE_LEN, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Small arrow indicating upward travel direction
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth   = 2;
    ctx.lineCap     = 'round';
    const arrowMid = ROPE_LEN * 0.55;
    ctx.beginPath();
    ctx.moveTo(0, arrowMid + 16);
    ctx.lineTo(0, arrowMid - 16);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, arrowMid - 8);
    ctx.lineTo(0, arrowMid - 16);
    ctx.lineTo(8, arrowMid - 8);
    ctx.stroke();

    ctx.restore();
  }
}
