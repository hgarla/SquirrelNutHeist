/**
 * ElevatorPlatform.js
 *
 * A platform that rises on vertical rails, carrying the squirrel upward.
 *
 * Dimensions   : 100 px wide platform, track extends 200 px upward.
 *                Visual bounding box for placement: 100 × 220 px.
 * Rotations    : none (always vertical)
 * Placement    : must rest on flat ground-level surfaces
 *
 * Behaviour
 * ─────────
 *   When the squirrel walks onto the platform:
 *     1. Squirrel enters RIDING state and is carried upward.
 *     2. Platform rises at 150 px/s until it reaches 200 px above placement.
 *     3. At the top the platform stops; squirrel exits RIDING and walks off.
 *   Platform stays at the top — does not return down.
 *   A second squirrel contact after reaching the top does nothing.
 */

import { Item }             from '../Item.js';
import { getAudioManager } from '../AudioManager.js';

const PLAT_W   = 100;  // platform deck width
const PLAT_H   = 14;   // platform deck thickness
const TRACK_H  = 200;  // maximum travel height
const TOTAL_H  = TRACK_H + PLAT_H;  // visual/placement height

// Elevator speed (px/s upward and downward)
const RISE_SPEED   = 150;
// Seconds the platform waits at the top before descending
const TOP_HOLD_SEC = 3;

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  track:       '#546E7A',
  trackHL:     '#78909C',
  trackDark:   '#37474F',
  rail:        '#455A64',
  gear:        '#455A64',
  gearHL:      '#607D8B',
  gearTooth:   '#37474F',
  platFace:    '#8D6E63',
  platHL:      '#A1887F',
  platDark:    '#5D4037',
  platRail:    '#6D4C41',
  platRailHL:  '#795548',
  metal:       '#90A4AE',
  metalHL:     '#B0BEC5',
  // placement
  validFill:   'rgba(60,220,80,0.18)',
  validStroke: 'rgba(60,220,80,0.70)',
  badFill:     'rgba(220,60,60,0.18)',
  badStroke:   'rgba(220,60,60,0.70)',
};

export class ElevatorPlatform extends Item {
  /**
   * @param {number} x
   * @param {number} y  — centre of the full visual bounding box (platform+track)
   */
  constructor(x = 0, y = 0) {
    // The collision box is only the platform deck, not the full track
    super(x, y, PLAT_W, TOTAL_H);

    /** Current platform Y offset from base (0 = bottom, TRACK_H = top) */
    this._riseAmount = 0;
    /** True while platform is rising */
    this._rising = false;
    /** True while platform is descending back to bottom */
    this._descending = false;
    /** True once it has reached the top (waiting to descend) */
    this._atTop  = false;
    /** Countdown timer while holding at the top (seconds) */
    this._topHoldTimer = 0;
    /** The squirrel currently riding the platform */
    this._rider   = null;
    /** Unique audio key for the elevator hum loop */
    this._audioKey = `elev_${Math.random().toString(36).slice(2, 7)}`;
  }

  get type()          { return 'elevator_platform'; }
  get label()         { return 'Elevator'; }
  get rotationSteps() { return [0]; }  // no rotation

  // ─── Platform geometry helpers ────────────────────────────────────────────

  /** Y coordinate of the TOP surface of the platform deck (world space) */
  get platformSurfaceY() {
    // Item centre y is mid-track.  Bottom of track = this.y + TOTAL_H/2.
    // Platform starts at the bottom and rises.
    const trackBottom = this.y + TOTAL_H / 2;
    return trackBottom - this._riseAmount - PLAT_H;
  }

  // ─── Collision box ────────────────────────────────────────────────────────

  /**
   * Override: return the deck's actual position (not the full track AABB).
   */
  getCollisionBox() {
    const surfY = this.platformSurfaceY;
    return {
      x:      this.x - PLAT_W / 2,
      y:      surfY,
      width:  PLAT_W,
      height: PLAT_H,
    };
  }

  getSurfaceY(wx) {
    const box = this.getCollisionBox();
    if (wx < box.x || wx > box.x + box.width) return null;
    return box.y;
  }

  // ─── Lifecycle hooks ─────────────────────────────────────────────────────

  /** Called by GameManager when a RUN phase begins. No-op for elevator. */
  startRun() {}

  /**
   * Called by GameManager when the RUN phase ends (reset or death).
   * Returns the elevator to its starting position so the next attempt
   * begins with the platform at the bottom of the track.
   */
  stopRun() {
    if (this._rising || this._descending) {
      getAudioManager().stopElevatorHum(this._audioKey);
    }
    this._riseAmount    = 0;
    this._rising        = false;
    this._descending    = false;
    this._atTop         = false;
    this._topHoldTimer  = 0;
    this._rider         = null;
  }

  // ─── Placement validation ─────────────────────────────────────────────────

  canPlaceAt(px, py, terrain, others) {
    // The bottom of the track must have solid ground
    const trackBottom = py + TOTAL_H / 2;
    const hw = PLAT_W / 2 - 5;
    const leftOk  = !!terrain.platformBelow(px - hw, trackBottom, 60);
    const rightOk = !!terrain.platformBelow(px + hw, trackBottom, 60);
    if (leftOk || rightOk) return true;

    for (const item of others) {
      if (item === this || !item.placed) continue;
      const b = item.getCollisionBox();
      for (const tx of [px - hw, px + hw]) {
        if (tx >= b.x && tx <= b.x + b.width) {
          const dist = b.y - trackBottom;
          if (dist >= -5 && dist <= 60) return true;
        }
      }
    }
    return false;
  }

  // ─── Squirrel interaction ─────────────────────────────────────────────────

  onSquirrelContact(squirrel) {
    if (this._atTop) return;           // holding at top — do nothing
    if (this._descending) return;      // going down — squirrel walks off naturally
    if (this._rider) return;           // already carrying someone
    if (squirrel.vy < 0) return;       // squirrel is rising — ignore
    if (this._rising) return;          // already in motion

    // Squirrel steps on — start rising
    this._rising = true;
    this._rider  = squirrel;
    squirrel._enterState('RIDING');
    getAudioManager().startElevatorHum(this._audioKey);
    console.log('[ElevatorPlatform] started rising');
  }

  // ─── Update ──────────────────────────────────────────────────────────────

  update(dt) {
    // ── RISING ────────────────────────────────────────────────────────────
    if (this._rising) {
      const delta = RISE_SPEED * dt;
      this._riseAmount = Math.min(this._riseAmount + delta, TRACK_H);

      // Carry the rider
      if (this._rider) {
        const surfY = this.platformSurfaceY;
        this._rider.y  = surfY;
        this._rider.vy = 0;
        this._rider._grounded = true;
      }

      // Reached the top — release squirrel, start hold timer
      if (this._riseAmount >= TRACK_H) {
        this._rising       = false;
        this._atTop        = true;
        this._topHoldTimer = 0;
        getAudioManager().stopElevatorHum(this._audioKey);

        if (this._rider) {
          const sq = this._rider;
          this._rider = null;
          if (sq.state === 'RIDING') {
            sq._enterState('WALKING');
          }
          console.log('[ElevatorPlatform] reached top — releasing squirrel');
        }
      }
      return;
    }

    // ── HOLDING AT TOP ────────────────────────────────────────────────────
    if (this._atTop) {
      this._topHoldTimer += dt;
      if (this._topHoldTimer >= TOP_HOLD_SEC) {
        // Begin descent
        this._atTop      = false;
        this._descending = true;
        getAudioManager().startElevatorHum(this._audioKey);
        console.log('[ElevatorPlatform] descending');
      }
      return;
    }

    // ── DESCENDING ────────────────────────────────────────────────────────
    if (this._descending) {
      const delta = RISE_SPEED * dt;
      this._riseAmount = Math.max(this._riseAmount - delta, 0);

      if (this._riseAmount <= 0) {
        // Back at bottom — ready to be used again
        this._descending = false;
        getAudioManager().stopElevatorHum(this._audioKey);
        console.log('[ElevatorPlatform] back at bottom — ready');
      }
    }
  }

  // ─── Drawing ──────────────────────────────────────────────────────────────

  draw(ctx) {
    const hw       = PLAT_W / 2;
    const trackTop = -TOTAL_H / 2;              // top of the track (item local)
    const trackBot = TOTAL_H / 2;               // bottom of the track

    // ── Rails (two vertical bars) ──
    const railW = 8;
    ctx.fillStyle = C.rail;
    ctx.fillRect(-hw + 4,          trackTop, railW, TOTAL_H);
    ctx.fillRect( hw - 4 - railW,  trackTop, railW, TOTAL_H);
    // Rail highlight
    ctx.fillStyle = C.trackHL;
    ctx.fillRect(-hw + 4,          trackTop, 3, TOTAL_H);
    ctx.fillRect( hw - 4 - railW,  trackTop, 3, TOTAL_H);

    // ── Gear indicators (decorative) ──
    this._drawGear(ctx, 0, trackTop + 18, 12);
    this._drawGear(ctx, 0, trackBot - 18, 12);

    // ── Platform deck (position varies with _riseAmount) ──
    // In local space trackBot = TOTAL_H/2 (already relative to item centre).
    // Platform bottom sits at trackBot when riseAmount=0, and rises upward.
    const platCentreY = trackBot - this._riseAmount - PLAT_H / 2;
    const ph = PLAT_H;

    // Deck body
    ctx.fillStyle = C.platFace;
    ctx.fillRect(-hw, platCentreY - ph / 2, PLAT_W, ph);

    // Deck top highlight
    ctx.fillStyle = C.platHL;
    ctx.fillRect(-hw, platCentreY - ph / 2, PLAT_W, 4);

    // Deck bottom shadow
    ctx.fillStyle = C.platDark;
    ctx.fillRect(-hw, platCentreY + ph / 2 - 3, PLAT_W, 3);

    // Side safety rails
    const rh = 18;  // rail post height above deck
    ctx.fillStyle = C.platRail;
    ctx.fillRect(-hw,       platCentreY - ph / 2 - rh, 5, rh);
    ctx.fillRect( hw - 5,   platCentreY - ph / 2 - rh, 5, rh);

    // Rail caps
    ctx.fillStyle = C.platRailHL;
    ctx.fillRect(-hw - 2,     platCentreY - ph / 2 - rh - 4, 9, 4);
    ctx.fillRect( hw - 5 - 2, platCentreY - ph / 2 - rh - 4, 9, 4);

    // Horizontal rail bar connecting the two posts
    ctx.strokeStyle = C.platRail;
    ctx.lineWidth   = 3;
    ctx.beginPath();
    ctx.moveTo(-hw,  platCentreY - ph / 2 - rh / 2);
    ctx.lineTo( hw,  platCentreY - ph / 2 - rh / 2);
    ctx.stroke();

    // Sliding connectors on rails
    ctx.fillStyle = C.metal;
    ctx.fillRect(-hw + 1,          platCentreY - ph / 2 - 2, 10, ph + 4);
    ctx.fillRect( hw - 11,         platCentreY - ph / 2 - 2, 10, ph + 4);
    ctx.fillStyle = C.metalHL;
    ctx.fillRect(-hw + 1,          platCentreY - ph / 2 - 2, 3,  ph + 4);
    ctx.fillRect( hw - 11,         platCentreY - ph / 2 - 2, 3,  ph + 4);
  }

  _drawGear(ctx, cx, cy, r) {
    const teeth = 8;
    ctx.save();
    ctx.translate(cx, cy);

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = C.gear;
    ctx.fill();

    // Teeth
    ctx.fillStyle = C.gearTooth;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(-2, -r - 5, 4, 6);
      ctx.restore();
    }

    // Hub
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = C.gearHL;
    ctx.fill();

    ctx.restore();
  }

  drawPlacementPreview(ctx, valid) {
    ctx.save();
    ctx.translate(this.x, this.y);
    const hw = PLAT_W / 2 + 4;
    const hh = TOTAL_H / 2 + 4;
    ctx.fillStyle   = valid ? C.validFill   : C.badFill;
    ctx.strokeStyle = valid ? C.validStroke : C.badStroke;
    ctx.lineWidth   = 2;
    ctx.setLineDash([6, 4]);
    ctx.fillRect(-hw, -hh, PLAT_W + 8, TOTAL_H + 8);
    ctx.strokeRect(-hw, -hh, PLAT_W + 8, TOTAL_H + 8);
    ctx.setLineDash([]);
    ctx.restore();
  }
}
