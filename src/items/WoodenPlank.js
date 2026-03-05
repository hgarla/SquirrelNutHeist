/**
 * WoodenPlank.js
 *
 * A placeable wooden plank the squirrel can walk across.
 *
 * Dimensions   : 180 × 20 px (virtual)
 * Rotations    : 0° (horizontal), +30°, -30°
 * Placement    : both ends must rest on terrain/items OR it bridges a gap
 *                (we check that the drop point has something below within
 *                 a generous 60 px so floating planks are blocked, but gap-
 *                 bridging where the ends overhang terrain is still allowed)
 * Squirrel FX  : acts as a solid platform — handled by ItemManager collision
 */

import { Item } from '../Item.js';

const W = 180;
const H = 20;

// Rotation steps: horizontal, angled-right (+30°), angled-left (−30°)
const STEPS = [0, Math.PI / 6, -Math.PI / 6];

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  face:    '#C8864A',
  faceHL:  '#E8A870',
  faceDark:'#A06030',
  edgeTop: '#DDA060',
  edgeBot: '#885025',
  grain:   'rgba(80,40,10,0.18)',
  knot:    'rgba(80,40,10,0.35)',
  // placement overlays
  validFill:   'rgba(60,220,80,0.18)',
  validStroke: 'rgba(60,220,80,0.70)',
  badFill:     'rgba(220,60,60,0.18)',
  badStroke:   'rgba(220,60,60,0.70)',
};

export class WoodenPlank extends Item {
  constructor(x = 0, y = 0) {
    super(x, y, W, H);
    this._rng = seededRng(Math.round(x * 3 + y));
  }

  get type()  { return 'wooden_plank'; }
  get label() { return 'Plank'; }
  get rotationSteps() { return STEPS; }

  // ─── Placement validation ─────────────────────────────────────────────────

  canPlaceAt(px, py, terrain, others) {
    // Compute rotated endpoints of the plank in world space
    const a   = this.angle;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const hw  = W / 2 - 10; // slightly inset from actual end

    const leftX  = px - cos * hw;
    const leftY  = py - sin * hw;
    const rightX = px + cos * hw;
    const rightY = py + sin * hw;

    // At least ONE end must have support within 80 px below it
    const maxDrop = 80;
    const leftOk  = this._hasSupportBelow(leftX,  leftY,  maxDrop, terrain, others);
    const rightOk = this._hasSupportBelow(rightX, rightY, maxDrop, terrain, others);

    return leftOk || rightOk;
  }

  _hasSupportBelow(wx, wy, maxDrop, terrain, others) {
    // Check terrain
    const p = terrain.platformBelow(wx, wy, maxDrop);
    if (p) return true;

    // Check other placed items
    for (const item of others) {
      if (item === this || !item.placed) continue;
      const b = item.getCollisionBox();
      if (wx >= b.x && wx <= b.x + b.width) {
        const dist = b.y - wy;
        if (dist >= -5 && dist <= maxDrop) return true;
      }
    }
    return false;
  }

  // ─── Slope-aware surface query ────────────────────────────────────────────

  /**
   * Returns the Y of the plank's top surface directly above world-X `wx`,
   * or null if `wx` is outside the plank's horizontal span.
   *
   * For a rotated plank the top edge is a sloped line between the two
   * top-corner points of the plank rectangle (before the AABB is taken).
   * We interpolate along that line so the squirrel rides the slope smoothly.
   *
   * Plank rect corners in local space (centre = 0,0), half-extents hw/hh:
   *   TL = (−hw, −hh)   TR = (+hw, −hh)   (top surface in local space)
   *
   * Rotated to world space:
   *   topLeft  = centre + rotate(−hw, −hh, angle)
   *   topRight = centre + rotate(+hw, −hh, angle)
   *
   * The walkable surface is the line between topLeft and topRight.
   *
   * @param {number} wx
   * @returns {number|null}
   */
  getSurfaceY(wx) {
    const a   = this.angle;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const hw  = W / 2;
    const hh  = H / 2;

    // World-space coordinates of the two top corners
    const tlX = this.x + (-hw) * cos - (-hh) * sin;
    const tlY = this.y + (-hw) * sin + (-hh) * cos;
    const trX = this.x + ( hw) * cos - (-hh) * sin;
    const trY = this.y + ( hw) * sin + (-hh) * cos;

    // Ensure left → right ordering
    const lx = Math.min(tlX, trX);
    const rx = Math.max(tlX, trX);
    const ly = (tlX < trX) ? tlY : trY;
    const ry = (tlX < trX) ? trY : tlY;

    // wx must be within the horizontal span of the plank
    if (wx < lx || wx > rx) return null;

    // Horizontal extent is zero only for a perfectly vertical plank (never
    // happens with ±30° steps, but guard against divide-by-zero).
    const spanX = rx - lx;
    if (spanX < 0.001) return Math.min(ly, ry);

    // Linear interpolation along the top edge
    const t  = (wx - lx) / spanX;
    return ly + t * (ry - ly);
  }

  // ─── Squirrel interaction ─────────────────────────────────────────────────

  /**
   * WoodenPlank acts as a solid platform — collision is handled in
   * ItemManager._resolveSquirrelItems(), not here.  This is a no-op but left
   * for future effects (creak sound, wobble animation, etc.).
   */
  onSquirrelContact(_squirrel) {}

  // ─── Drawing ─────────────────────────────────────────────────────────────

  draw(ctx) {
    const hw = W / 2;
    const hh = H / 2;

    // ── Body ──
    ctx.fillStyle = C.face;
    ctx.fillRect(-hw, -hh, W, H);

    // Top highlight
    ctx.fillStyle = C.edgeTop;
    ctx.fillRect(-hw, -hh, W, 4);

    // Bottom shadow
    ctx.fillStyle = C.edgeBot;
    ctx.fillRect(-hw, hh - 4, W, 4);

    // Left edge shadow
    ctx.fillStyle = C.faceDark;
    ctx.fillRect(-hw, -hh, 4, H);

    // Right edge shadow
    ctx.fillStyle = C.edgeBot;
    ctx.fillRect(hw - 4, -hh, 4, H);

    // Grain lines
    ctx.strokeStyle = C.grain;
    ctx.lineWidth   = 1.2;
    const rng = seededRng(42);
    const numGrain = 7;
    for (let i = 0; i < numGrain; i++) {
      const gx   = -hw + (W / numGrain) * i + rng() * (W / numGrain);
      const skew = (rng() - 0.5) * 8;
      ctx.beginPath();
      ctx.moveTo(gx, -hh);
      ctx.bezierCurveTo(gx + skew * 0.3, -hh + H * 0.3, gx + skew * 0.7, -hh + H * 0.7, gx + skew, hh);
      ctx.stroke();
    }

    // Occasional knot
    const rng2 = seededRng(99);
    if (rng2() < 0.45) {
      const kx = -hw + 28 + rng2() * (W - 56);
      ctx.fillStyle   = C.knot;
      ctx.strokeStyle = C.knot;
      ctx.lineWidth   = 1.2;
      ctx.beginPath(); ctx.ellipse(kx, 0, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(kx, 0, 13, 7, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }

  /**
   * Draw a ghost / preview overlay when dragging.
   * Called by ItemManager — item's own render() already handles alpha.
   * @param {CanvasRenderingContext2D} ctx
   * @param {boolean} valid
   */
  drawPlacementPreview(ctx, valid) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    const hw = W / 2;
    const hh = H / 2 + 4;

    ctx.fillStyle   = valid ? C.validFill   : C.badFill;
    ctx.strokeStyle = valid ? C.validStroke : C.badStroke;
    ctx.lineWidth   = 2;
    ctx.setLineDash([6, 4]);
    ctx.fillRect(-hw - 4, -hh, W + 8, H + 8);
    ctx.strokeRect(-hw - 4, -hh, W + 8, H + 8);
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function seededRng(seed) {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}
