/**
 * ItemManager.js
 *
 * Owns all placed items for the current level.
 * Responsibilities:
 *   • Validate placement against terrain + restricted zones
 *   • Handle squirrel-item collision (platform walking + bounce)
 *   • Expose placed items as extra "platforms" to the squirrel physics
 *   • Draw placed items + placement preview while dragging
 *   • Manage selection state
 *
 * Restricted zones (no item may overlap these):
 *   • Squirrel start position  (circle, radius SQUIRREL_ZONE_R)
 *   • Nut-jar position         (circle, radius NUT_ZONE_R)
 */

import { WoodenPlank }    from './items/WoodenPlank.js';
import { getAudioManager } from './AudioManager.js';

// Half-extents of the squirrel collision used in Squirrel.js
const SQ_HALF_W = 18;
const SQ_HALF_H = 40;

// Restricted-zone radii
const SQUIRREL_ZONE_R = 80;
const NUT_ZONE_R      = 90;

// Zone overlay colours
const ZONE_RESTRICT_FILL   = 'rgba(220,60,60,0.10)';
const ZONE_RESTRICT_STROKE = 'rgba(220,60,60,0.45)';

export class ItemManager {
  /**
   * @param {import('./Terrain.js').Terrain} terrain
   * @param {{ x:number, y:number }}         squirrelSpawn
   * @param {{ x:number, y:number }}         nutJarPos
   */
  constructor(terrain, squirrelSpawn, nutJarPos) {
    this._terrain       = terrain;
    this._squirrelSpawn = squirrelSpawn;
    this._nutJarPos     = nutJarPos;

    /** All items currently placed on the level */
    this._placed = [];

    /** The item currently being dragged (null when none) */
    this._dragging = null;

    /** Current drag world position */
    this._dragX = 0;
    this._dragY = 0;

    /** True if the current drag position is a valid placement */
    this._dragValid = false;

    /** The currently selected placed item */
    this._selected = null;
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /** All placed items (read-only). */
  get placed() { return this._placed; }

  /** The item being dragged (or null). */
  get dragging() { return this._dragging; }

  /**
   * Begin dragging an item that came from the toolbar or from a placed item.
   * @param {import('./Item.js').Item} item   — item to drag
   * @param {number}                  wx, wy — initial world position
   */
  startDrag(item, wx, wy) {
    // Deselect any previously selected item
    if (this._selected) {
      this._selected.selected = false;
      this._selected = null;
    }

    // If item was placed, remove it so it re-enters drag state
    this._removePlaced(item);

    item.placed   = false;
    item.dragging = true;
    item.alpha    = 0.55;
    item.x        = wx;
    item.y        = wy;

    this._dragging  = item;
    this._dragX     = wx;
    this._dragY     = wy;
    this._dragValid = this._isValidPlacement(item, wx, wy);
  }

  /**
   * Update the drag position.
   * @param {number} wx, wy — current world pointer position
   */
  moveDrag(wx, wy) {
    if (!this._dragging) return;
    this._dragging.x = wx;
    this._dragging.y = wy;
    this._dragX      = wx;
    this._dragY      = wy;
    this._dragValid  = this._isValidPlacement(this._dragging, wx, wy);
  }

  /**
   * End the drag — place the item if valid, otherwise return it to caller
   * (caller is responsible for putting it back in the toolbar).
   *
   * @param {number} wx, wy — final drop position
   * @returns {{ placed: boolean, item: import('./Item.js').Item }}
   */
  endDrag(wx, wy) {
    if (!this._dragging) return { placed: false, item: null };

    const item = this._dragging;
    this._dragging = null;
    item.dragging  = false;
    item.alpha     = 1.0;

    const valid = this._isValidPlacement(item, wx, wy);
    if (valid) {
      item.x      = wx;
      item.y      = wy;
      item.placed = true;
      item._placeTimer = null;  // reset pop animation so it plays on each placement
      this._placed.push(item);
      getAudioManager().playItemPlace();
      console.log(`[ItemManager] placed ${item.type} at (${Math.round(wx)}, ${Math.round(wy)})`);
      return { placed: true, item };
    } else {
      item.placed = false;
      return { placed: false, item };
    }
  }

  /**
   * Try to select a placed item at (wx, wy). Deselects any current item first.
   * Returns the hit item or null.
   */
  trySelect(wx, wy) {
    if (this._selected) {
      this._selected.selected = false;
      this._selected = null;
    }

    // Hit-test in reverse order (topmost drawn item wins)
    for (let i = this._placed.length - 1; i >= 0; i--) {
      const item = this._placed[i];
      if (item.hitTest(wx, wy)) {
        item.selected  = true;
        this._selected = item;
        return item;
      }
    }
    return null;
  }

  /**
   * Try to activate a handle (rotate / remove) on the selected item.
   * Returns the handle type string or null.
   */
  tryHandleAt(wx, wy) {
    if (!this._selected) return null;
    return this._selected.hitTestHandle(wx, wy);
  }

  /** Rotate the selected item to the next rotation step. */
  rotateSelected() {
    if (!this._selected) return;
    this._selected.rotate();
  }

  /**
   * Remove the selected item from the level and return it.
   * Caller (Toolbar) adds it back to inventory.
   */
  removeSelected() {
    if (!this._selected) return null;
    const item = this._selected;
    item.selected  = false;
    this._selected = null;
    this._removePlaced(item);
    item.placed    = false;
    return item;
  }

  /** Deselect any selected item without removing. */
  deselect() {
    if (this._selected) {
      this._selected.selected = false;
      this._selected = null;
    }
  }

  /**
   * Remove ALL placed items and return them (for level reset).
   */
  clearAll() {
    const items = [...this._placed];
    this._placed  = [];
    this._selected = null;
    this._dragging = null;
    items.forEach((i) => {
      i.placed   = false;
      i.selected = false;
      i.dragging = false;
      i.alpha    = 1;
    });
    return items;
  }

  /**
   * Return collision descriptors for all placed items.
   * Each descriptor bundles the AABB box with the item reference so that
   * Squirrel._resolveVertical can call getSurfaceY() for slope-aware landing.
   *
   * @returns {Array<{box:{x,y,width,height}, item:Item}>}
   */
  getCollisionBoxes() {
    return this._placed.map((item) => ({
      box:  item.getCollisionBox(),
      item,
    }));
  }

  // ─── Squirrel collision (called by physics / GameManager in RUN) ─────────

  /**
   * Resolve squirrel interaction with all placed items using slope-aware
   * surface detection.  Must be called AFTER normal terrain collision each frame.
   *
   * @param {import('./Squirrel.js').Squirrel} squirrel
   * @param {number}                           dt
   */
  resolveSquirrel(squirrel, dt) {
    for (const item of this._placed) {
      // Update item animations
      if (typeof item.update === 'function') item.update(dt);

      const box = item.getCollisionBox();
      const sqL = squirrel.x - SQ_HALF_W + 2;
      const sqR = squirrel.x + SQ_HALF_W - 2;
      const sqB = squirrel.y; // foot y

      // Broad-phase: horizontal AABB overlap?
      if (sqR <= box.x || sqL >= box.x + box.width) continue;

      // Get the precise surface Y at the squirrel's foot centre (slope-aware)
      const surfY = item.getSurfaceY(squirrel.x) ?? box.y;

      // ── Landing on top ──
      if (squirrel.vy >= 0) {
        const distToTop = surfY - sqB;
        if (distToTop >= -6 && distToTop <= squirrel.vy * dt + 8) {
          squirrel.y  = surfY;
          squirrel.vy = 0;
          squirrel._grounded = true;
          item.onSquirrelContact(squirrel);
        }
      }

      // ── Snap grounded (wider window for slopes and walk-on transitions) ──
      // Uses a 20 px upward snap so the squirrel can walk onto a diagonal plank
      // from the lower end without first falling off the platform edge.
      // The downward snap is kept small (8 px) to avoid tunnelling.
      if (!squirrel._grounded && squirrel.vy >= 0) {
        const diff = surfY - sqB;  // positive = surface below foot, negative = above
        if (diff >= -20 && diff <= 8) {
          squirrel.y  = surfY;
          squirrel.vy = 0;
          squirrel._grounded = true;
          item.onSquirrelContact(squirrel);
        }
      }
    }
  }

  // ─── Update ──────────────────────────────────────────────────────────────

  update(dt) {
    for (const item of this._placed) {
      if (typeof item.update === 'function') item.update(dt);
    }
  }

  // ─── Rendering ────────────────────────────────────────────────────────────

  /**
   * Draw all placed items, placement preview, and zone overlays.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {boolean}                 showZones — true in BUILD phase
   * @param {number}                  [dt]      — delta time for pop animations
   */
  draw(ctx, showZones = false, dt = 0) {
    // 1. Restricted zone overlays (BUILD only)
    if (showZones && (this._dragging || this._selected)) {
      this._drawZones(ctx);
    }

    // 2. Placed items
    for (const item of this._placed) {
      item.render(ctx, dt);
    }

    // 3. Drag ghost + preview border
    if (this._dragging) {
      this._dragging.render(ctx, 0);  // no pop for dragging items
      if (typeof this._dragging.drawPlacementPreview === 'function') {
        this._dragging.drawPlacementPreview(ctx, this._dragValid);
      }
    }
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  _removePlaced(item) {
    const idx = this._placed.indexOf(item);
    if (idx !== -1) this._placed.splice(idx, 1);
  }

  /**
   * Returns true if placing `item` centred at (wx, wy) is valid:
   *   1. Not overlapping restricted zones
   *   2. Item's own canPlaceAt() passes
   *   3. Stays within virtual canvas
   */
  _isValidPlacement(item, wx, wy) {
    // Within virtual bounds (generous margin)
    if (wx < 20 || wx > 1900 || wy < 20 || wy > 1060) return false;

    // Restricted zone: squirrel spawn
    if (Math.hypot(wx - this._squirrelSpawn.x, wy - this._squirrelSpawn.y) < SQUIRREL_ZONE_R) {
      return false;
    }

    // Restricted zone: nut jar
    if (Math.hypot(wx - this._nutJarPos.x, wy - this._nutJarPos.y) < NUT_ZONE_R) {
      return false;
    }

    // Item's own constraint
    const others = this._placed.filter((p) => p !== item);
    return item.canPlaceAt(wx, wy, this._terrain, others);
  }

  _drawZones(ctx) {
    ctx.save();

    const drawZone = (cx, cy, r, label) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle   = ZONE_RESTRICT_FILL;
      ctx.strokeStyle = ZONE_RESTRICT_STROKE;
      ctx.lineWidth   = 2;
      ctx.setLineDash([6, 4]);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle    = ZONE_RESTRICT_STROKE;
      ctx.font         = '18px system-ui';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy);
    };

    drawZone(this._squirrelSpawn.x, this._squirrelSpawn.y, SQUIRREL_ZONE_R, '🐿');
    drawZone(this._nutJarPos.x,     this._nutJarPos.y,     NUT_ZONE_R,      '🥜');

    ctx.restore();
  }
}
