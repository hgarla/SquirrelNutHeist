/**
 * Item.js
 *
 * Abstract base class for all placeable game items.
 *
 * Coordinate conventions
 * ─────────────────────
 *   x, y  — centre of the item's bounding box in virtual coords (1920×1080)
 *   rotation — index into this.rotationSteps[] (not raw radians)
 *
 * Lifecycle
 * ─────────
 *   toolbar  → dragging → placed (on level)
 *              dragging → toolbar (dropped on invalid spot)
 *   placed   → selected → dragging | removed → toolbar
 *
 * Sub-classes must override:
 *   draw(ctx)
 *   onSquirrelContact(squirrel)
 *   get rotationSteps()   — array of angle values (radians), e.g. [0, π/6, -π/6]
 *   get type()            — string identifier, e.g. 'wooden_plank'
 *   get label()           — human-readable name
 */

export class Item {
  /**
   * @param {number} x       — initial centre x (virtual)
   * @param {number} y       — initial centre y (virtual)
   * @param {number} w       — bounding-box width
   * @param {number} h       — bounding-box height
   */
  constructor(x, y, w, h) {
    /** Centre position in virtual coords */
    this.x = x;
    this.y = y;

    /** Bounding-box dimensions (axis-aligned, before rotation) */
    this.width  = w;
    this.height = h;

    /** Index into this.rotationSteps */
    this._rotationIndex = 0;

    /** Whether the item has been placed on the level (vs. in toolbar / dragging) */
    this.placed = false;

    /** True while the player is dragging this item */
    this.dragging = false;

    /** True when the item is the currently selected placed item */
    this.selected = false;

    /** Opacity override — 0.5 while dragging, 1.0 otherwise */
    this.alpha = 1.0;

    /**
     * Bounce-pad specific: compress phase timer (set externally).
     * Base class keeps the field so GameManager/ItemManager can poke it
     * without casting.
     */
    this._contactPhase = 0;

    /** Pop-in animation timer (seconds since placement). */
    this._placeTimer = null;  // null = not yet placed; number = seconds since place
    this._POP_DUR    = 0.25;  // duration of the pop animation
  }

  // ─── Sub-class overrides ───────────────────────────────────────────────────

  /** @returns {string} */
  get type()  { return 'item'; }

  /** @returns {string} */
  get label() { return 'Item'; }

  /**
   * Array of rotation angles (radians) the item cycles through.
   * Override to provide item-specific rotations.
   * @returns {number[]}
   */
  get rotationSteps() { return [0]; }

  /**
   * Draw the item centred at (0, 0) in the current transform.
   * Callers apply ctx.translate(this.x, this.y) + ctx.rotate(currentAngle).
   * @param {CanvasRenderingContext2D} _ctx
   */
  // eslint-disable-next-line no-unused-vars
  draw(_ctx) {}

  /**
   * Called each frame the squirrel's AABB overlaps this item's collision box.
   * @param {import('./Squirrel.js').Squirrel} _squirrel
   */
  // eslint-disable-next-line no-unused-vars
  onSquirrelContact(_squirrel) {}

  // ─── Rotation ──────────────────────────────────────────────────────────────

  /** Current rotation angle in radians. */
  get angle() {
    return this.rotationSteps[this._rotationIndex] ?? 0;
  }

  /** Advance to the next rotation step (cycles). */
  rotate() {
    this._rotationIndex = (this._rotationIndex + 1) % this.rotationSteps.length;
  }

  // ─── Collision box ─────────────────────────────────────────────────────────

  /**
   * Returns the axis-aligned bounding box used for placement validation
   * and squirrel collision.  For non-zero rotations this is the AABB of the
   * rotated rect (conservative over-estimate — good enough for our use-case).
   *
   * @returns {{ x: number, y: number, width: number, height: number }}
   */
  getCollisionBox() {
    const a   = this.angle;
    const cos = Math.abs(Math.cos(a));
    const sin = Math.abs(Math.sin(a));
    const rw  = this.width  * cos + this.height * sin;
    const rh  = this.width  * sin + this.height * cos;
    return {
      x:      this.x - rw / 2,
      y:      this.y - rh / 2,
      width:  rw,
      height: rh,
    };
  }

  /**
   * Returns the Y coordinate of the item's walkable top surface at a given
   * world X position, or null if X lies outside the item's horizontal span.
   *
   * Base implementation returns the top of the AABB (flat surface).
   * Sub-classes with rotated geometry (e.g. WoodenPlank) should override
   * this to return the interpolated slope Y so the squirrel rides the angle.
   *
   * @param {number} wx  — world X of the squirrel's foot centre
   * @returns {number|null}
   */
  getSurfaceY(wx) {
    const box = this.getCollisionBox();
    if (wx < box.x || wx > box.x + box.width) return null;
    return box.y;
  }

  /**
   * Check whether placing this item at (px, py) with the current rotation
   * is valid.  Base implementation returns true; sub-classes add constraints.
   *
   * @param {number}                           px      — proposed centre x
   * @param {number}                           py      — proposed centre y
   * @param {import('./Terrain.js').Terrain}   terrain
   * @param {Item[]}                           others  — already-placed items
   * @returns {boolean}
   */
  // eslint-disable-next-line no-unused-vars
  canPlaceAt(px, py, terrain, others) { return true; }

  // ─── Render helper (shared by all sub-classes) ─────────────────────────────

  /**
   * Draw the item at its current world position and rotation,
   * with selection/drag chrome.  Sub-classes implement draw() for the body.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} [dt] — delta time in seconds for updating pop animation
   */
  render(ctx, dt = 0) {
    // ── Pop-in animation ─────────────────────────────────────────────────────
    // When an item is first placed, it scales from 0.8 → 1.0 over _POP_DUR seconds
    if (this.placed && this._placeTimer === null) {
      this._placeTimer = 0;  // start the animation
    }
    let popScale = 1;
    if (this._placeTimer !== null && this._placeTimer < this._POP_DUR) {
      this._placeTimer += dt;
      const t = Math.min(this._placeTimer / this._POP_DUR, 1);
      // Ease out: starts at 0.8, overshoots slightly to 1.05, settles at 1
      if (t < 0.7) {
        popScale = 0.8 + (t / 0.7) * 0.3;     // 0.8 → 1.1
      } else {
        popScale = 1.1 - ((t - 0.7) / 0.3) * 0.1;  // 1.1 → 1.0
      }
    }

    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(this.x, this.y);
    if (popScale !== 1) ctx.scale(popScale, popScale);
    ctx.rotate(this.angle);

    this.draw(ctx);

    ctx.restore();
    ctx.globalAlpha = 1;

    // Selection highlight (drawn without rotation so handles stay upright)
    if (this.selected && this.placed) {
      this._drawSelectionChrome(ctx);
    }
  }

  /**
   * Draw a dashed selection border + rotate / remove handle positions.
   * Handles are rendered in world space (not rotated) so they are always
   * easy to tap.
   */
  _drawSelectionChrome(ctx) {
    const box = this.getCollisionBox();
    const pad = 10;

    ctx.save();
    ctx.strokeStyle = '#FFD700';
    ctx.lineWidth   = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(
      box.x - pad, box.y - pad,
      box.width + pad * 2, box.height + pad * 2
    );
    ctx.setLineDash([]);

    // Rotate button (top-right of AABB)
    const rx = box.x + box.width  + pad;
    const ry = box.y - pad;
    this._drawHandle(ctx, rx, ry, '↻', '#4CAF50');

    // Remove button (top-left of AABB)
    const dx = box.x - pad;
    const dy = box.y - pad;
    this._drawHandle(ctx, dx, dy, '✕', '#E74C3C');

    ctx.restore();
  }

  _drawHandle(ctx, hx, hy, icon, color) {
    const r = 18;
    ctx.beginPath();
    ctx.arc(hx, hy, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, hx, hy + 1);
  }

  // ─── Handle hit-testing (world coords) ────────────────────────────────────

  /**
   * Returns 'rotate', 'remove', or null depending on whether (wx, wy) hits
   * one of the selection handles.
   */
  hitTestHandle(wx, wy) {
    if (!this.selected || !this.placed) return null;
    const box = this.getCollisionBox();
    const pad = 10;
    const r   = 18;

    const rotateX = box.x + box.width + pad;
    const rotateY = box.y - pad;
    if (Math.hypot(wx - rotateX, wy - rotateY) <= r) return 'rotate';

    const removeX = box.x - pad;
    const removeY = box.y - pad;
    if (Math.hypot(wx - removeX, wy - removeY) <= r) return 'remove';

    return null;
  }

  /**
   * Returns true if (wx, wy) is inside the item's collision box.
   */
  hitTest(wx, wy) {
    const b = this.getCollisionBox();
    return wx >= b.x && wx <= b.x + b.width &&
           wy >= b.y && wy <= b.y + b.height;
  }
}
