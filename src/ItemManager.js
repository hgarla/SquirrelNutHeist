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

    /**
     * When the active drag was started by a touch event, this is the raw
     * finger position (no offset applied).  null for mouse drags.
     * We keep the raw finger Y so we can draw the connector line.
     */
    this._touchFingerX = null;
    this._touchFingerY = null;

    /**
     * Virtual-pixel offset applied to the dragged item's Y position when
     * dragging via touch, so the item appears above the finger.
     */
    this._TOUCH_OFFSET_Y = 90;
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /** All placed items (read-only). */
  get placed() { return this._placed; }

  /** The item being dragged (or null). */
  get dragging() { return this._dragging; }

  /** The currently selected placed item (or null). */
  get selectedItem() { return this._selected; }

  /**
   * Begin dragging an item that came from the toolbar or from a placed item.
   * @param {import('./Item.js').Item} item      — item to drag
   * @param {number}                  wx, wy    — initial world position (finger/cursor)
   * @param {boolean}                 [isTouch] — true when initiated by a touch event
   */
  startDrag(item, wx, wy, isTouch = false) {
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

    // For touch drags: position the item above the finger; track raw finger pos.
    if (isTouch) {
      this._touchFingerX = wx;
      this._touchFingerY = wy;
      item.x = wx;
      item.y = wy - this._TOUCH_OFFSET_Y;
    } else {
      this._touchFingerX = null;
      this._touchFingerY = null;
      item.x = wx;
      item.y = wy;
    }

    this._dragging  = item;
    this._dragX     = item.x;
    this._dragY     = item.y;
    this._dragValid = this._isValidPlacement(item, item.x, item.y);
  }

  /**
   * Update the drag position.
   * @param {number} wx, wy — current world pointer/finger position
   */
  moveDrag(wx, wy) {
    if (!this._dragging) return;

    if (this._touchFingerX !== null) {
      // Touch: keep the item offset above the finger
      this._touchFingerX     = wx;
      this._touchFingerY     = wy;
      this._dragging.x = wx;
      this._dragging.y = wy - this._TOUCH_OFFSET_Y;
    } else {
      this._dragging.x = wx;
      this._dragging.y = wy;
    }

    this._dragX     = this._dragging.x;
    this._dragY     = this._dragging.y;
    this._dragValid = this._isValidPlacement(this._dragging, this._dragX, this._dragY);
  }

  /**
   * End the drag — place the item if valid, otherwise return it to caller.
   * For touch drags the placement position is the OFFSET (visual) position,
   * not the raw finger position.
   *
   * @param {number} wx, wy — final raw pointer/finger position
   * @returns {{ placed: boolean, item: import('./Item.js').Item }}
   */
  endDrag(wx, wy) {
    if (!this._dragging) return { placed: false, item: null };

    const item = this._dragging;
    this._dragging = null;
    item.dragging  = false;
    item.alpha     = 1.0;

    // Resolve final placement at the visual (offset) position for touch drags
    const placeX = this._touchFingerX !== null ? wx              : wx;
    const placeY = this._touchFingerX !== null ? wy - this._TOUCH_OFFSET_Y : wy;

    this._touchFingerX = null;
    this._touchFingerY = null;

    const valid = this._isValidPlacement(item, placeX, placeY);
    if (valid) {
      item.x      = placeX;
      item.y      = placeY;
      item.placed = true;
      item._placeTimer = null;
      this._placed.push(item);
      getAudioManager().playItemPlace();
      console.log(`[ItemManager] placed ${item.type} at (${Math.round(placeX)}, ${Math.round(placeY)})`);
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
      // Generous tolerance: accept if foot is within 12 px above surface or
      // up to 20 px below (handles fast descent and large dt steps).
      if (squirrel.vy >= 0) {
        const distToTop = surfY - sqB;
        if (distToTop >= -12 && distToTop <= 20) {
          squirrel.y  = surfY;
          squirrel.vy = 0;
          squirrel._grounded = true;
          item.onSquirrelContact(squirrel);
        }
      }

      // ── Snap grounded (wider window for slopes and walk-on transitions) ──
      // 28 px upward snap: squirrel walks from low end up onto a 30° plank
      // even if the plank is placed a few pixels off the terrain edge.
      // 10 px downward snap: slightly more forgiving on gentle descent.
      if (!squirrel._grounded && squirrel.vy >= 0) {
        const diff = surfY - sqB;  // positive = surface below foot, negative = above
        if (diff >= -28 && diff <= 10) {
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

      // Touch-specific: draw a dotted connector from finger tip to item centre,
      // plus a small crosshair at the item's actual placement point.
      if (this._touchFingerX !== null) {
        this._drawTouchConnector(ctx);
      }
    }
  }

  /**
   * Draw a thin dotted line from the finger position down to the item centre,
   * and a small crosshair at the item (visual placement point).
   * @param {CanvasRenderingContext2D} ctx
   */
  _drawTouchConnector(ctx) {
    const ix = this._dragging.x;   // item centre (offset / visual position)
    const iy = this._dragging.y;
    const fx = this._touchFingerX; // raw finger position
    const fy = this._touchFingerY;

    ctx.save();

    // ── Dotted connector line ────────────────────────────────────────────────
    ctx.beginPath();
    ctx.moveTo(ix, iy);
    ctx.lineTo(fx, fy);
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth   = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    // ── Crosshair at item placement point ────────────────────────────────────
    const cr = 10;  // crosshair arm length
    const valid = this._dragValid;
    const crossColor = valid ? 'rgba(80,255,80,0.90)' : 'rgba(255,80,80,0.90)';

    // Outer glow
    ctx.beginPath();
    ctx.arc(ix, iy, cr + 3, 0, Math.PI * 2);
    ctx.strokeStyle = valid ? 'rgba(0,200,0,0.25)' : 'rgba(200,0,0,0.25)';
    ctx.lineWidth   = 6;
    ctx.stroke();

    // Circle
    ctx.beginPath();
    ctx.arc(ix, iy, cr, 0, Math.PI * 2);
    ctx.strokeStyle = crossColor;
    ctx.lineWidth   = 2;
    ctx.stroke();

    // Cross lines
    ctx.beginPath();
    ctx.moveTo(ix - cr - 4, iy);
    ctx.lineTo(ix + cr + 4, iy);
    ctx.moveTo(ix, iy - cr - 4);
    ctx.lineTo(ix, iy + cr + 4);
    ctx.strokeStyle = crossColor;
    ctx.lineWidth   = 2;
    ctx.stroke();

    // ── Small dot at fingertip ───────────────────────────────────────────────
    ctx.beginPath();
    ctx.arc(fx, fy, 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.40)';
    ctx.fill();

    ctx.restore();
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
