/**
 * Squirrel.js
 *
 * Physics + state machine for the squirrel character.
 *
 * ─── Physics model ────────────────────────────────────────────────────────────
 *   Walk speed  : 200 px/s horizontal (constant, direction-aware)
 *   Gravity     : 800 px/s² downward
 *   Max fall    : 600 px/s downward
 *   Jump        : instant vy = -400 px/s
 *   Landing     : vy zeroed, grounded flag set, y snapped to platform top
 *   Wall stop   : vx zeroed when hitting a platform's left/right edge
 *
 * ─── State machine ────────────────────────────────────────────────────────────
 *   IDLE        ← waiting in BUILD phase (squirrel shown but frozen)
 *   WALKING     ← moves horizontally on terrain
 *   JUMPING     ← ascending after a tap/jump trigger
 *   FALLING     ← airborne (after jump peak OR walked off edge)
 *   BOUNCING    ← brief landing animation (transitions to WALKING)
 *   LAUNCHED    ← catapult / high-speed launch (set by item)
 *   RIDING      ← on a moving platform
 *   ZIPLINING   ← climbing a rope (or any ride item)
 *   CELEBRATING ← reached the nut jar
 *   DEATH       ← fell below screen
 *
 * State auto-transitions:
 *   IDLE    → WALKING   (startRun() called)
 *   WALKING → JUMPING   (jump() called)
 *   WALKING → FALLING   (no ground beneath)
 *   JUMPING → FALLING   (vy >= 0, peak reached)
 *   FALLING → BOUNCING  (lands on terrain)
 *   BOUNCING→ WALKING   (bounce animation complete)
 *   WALKING → CELEBRATING (reached nut jar AABB)
 *   WALKING/FALLING → DEATH (y > KILL_Y)
 */

import { SquirrelAnim } from './SquirrelRenderer.js';

// ─── Physics constants ────────────────────────────────────────────────────────
const WALK_SPEED   = 200;   // px/s
const GRAVITY      = 800;   // px/s²
const MAX_FALL_SPD = 600;   // px/s
const JUMP_VY      = -400;  // px/s (negative = upward)
const KILL_Y       = 1080 + 100; // squirrel death threshold

// Half-extents of the squirrel collision box (virtual px)
const HALF_W = 18;
const HALF_H = 40; // foot to head centre

// Bounce animation duration (seconds) — purely visual squish, no movement freeze
const BOUNCE_DUR = 0.10;

export const SquirrelState = Object.freeze({
  IDLE:        'IDLE',
  WALKING:     'WALKING',
  JUMPING:     'JUMPING',
  FALLING:     'FALLING',
  BOUNCING:    'BOUNCING',
  LAUNCHED:    'LAUNCHED',
  RIDING:      'RIDING',
  ZIPLINING:   'ZIPLINING',
  CELEBRATING: 'CELEBRATING',
  DEATH:       'DEATH',
});

export class Squirrel {
  /**
   * @param {number} x   — initial x (virtual coords, squirrel foot centre)
   * @param {number} y   — initial y (virtual coords, squirrel foot level)
   * @param {number} dir — initial direction: 1=right, -1=left
   */
  constructor(x, y, dir = 1) {
    // Position: foot-centre of the squirrel in virtual coords
    this.x  = x;
    this.y  = y;
    this.vx = 0;
    this.vy = 0;

    /** Facing direction: 1 = right, -1 = left */
    this.direction = dir;

    /** Current physics/AI state */
    this.state = SquirrelState.IDLE;

    /** Animation state (often mirrors physics state) */
    this.animState = SquirrelAnim.IDLE;

    /** Total elapsed time (seconds) — used to drive looping animations */
    this.t = 0;

    /** State-local timer — used for timed transitions (e.g. bounce duration) */
    this._stateTimer = 0;

    /** Whether the squirrel is currently touching a platform below */
    this._grounded = false;

    /** Reference to the last platform stood on (for edge detection) */
    this._groundPlatform = null;

    /** Set to true when we've already triggered death this frame */
    this._dead = false;

    // Callback hooks — wired by GameManager
    /** Called when the squirrel reaches the nut jar */
    this.onReachNut  = null;
    /** Called when the squirrel dies */
    this.onDeath     = null;
    /** Called when the squirrel lands (enters BOUNCING state) */
    this.onLand      = null;
    /** Called when the squirrel enters LAUNCHED state */
    this.onLaunch    = null;
    /** Called when the squirrel enters BOUNCING from LAUNCHED (hard landing) */
    this.onHardLand  = null;

    /** Track previous state to detect transitions in external systems */
    this._prevState  = SquirrelState.IDLE;

    /**
     * Coyote-time counter (seconds).
     * When the squirrel walks off a ledge into FALLING, this counts up from 0.
     * While it's below COYOTE_TIME the squirrel can still jump as if grounded.
     */
    this._coyoteTimer = 0;
    /** How long (seconds) after leaving the ground a jump is still allowed */
    this._COYOTE_TIME = 0.10;

    // Target nut jar AABB (set by GameManager before startRun())
    this._nutJar = null;  // { x, y, r }  — radius-based proximity check

    /**
     * Extra platform boxes supplied by ItemManager each frame.
     * Each entry: { x, y, width, height }  (y = top of surface)
     * Set via setItemBoxes() before update() each frame.
     */
    this._itemBoxes = [];

    console.log(`[Squirrel] spawned at (${x}, ${y})`);
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Supply extra platform boxes (from placed items) for this frame's collision.
   * Called by GameManager before update() each frame during RUN.
   * @param {Array<{x:number, y:number, width:number, height:number}>} boxes
   */
  setItemBoxes(boxes) {
    this._itemBoxes = boxes;
  }

  /** Called when the RUN phase begins — transitions IDLE → WALKING. */
  startRun() {
    if (this.state !== SquirrelState.IDLE) return;
    this._enterState(SquirrelState.WALKING);
  }

  /**
   * Cancel a jump that was triggered this frame (or very recently) before
   * physics has processed significant movement.  Called by InputHandler when
   * a second touch-down arrives within the double-tap window, allowing the
   * game to undo the first-tap jump before flipDirection() runs.
   *
   * Only cancels if the squirrel is currently in JUMPING state (i.e. the jump
   * hasn't yet peaked into FALLING).  If we're already past the peak, the
   * cancel is a no-op to avoid mid-air weirdness.
   */
  cancelJump() {
    if (this._dead) return;
    if (this.state !== SquirrelState.JUMPING) return;

    // Restore the pre-jump velocity and re-enter WALKING (or FALLING if somehow
    // not grounded — the normal state machine will handle the transition).
    this.vy = 0;
    this._coyoteTimer = 0; // re-open coyote window so the flip-then-jump still works
    this._enterState(SquirrelState.WALKING);
    console.log('[Squirrel] jump cancelled (double-tap)');
  }

  /**
   * Double-tap — immediately reverses the squirrel's walking direction.
   * Works in any active (non-dead, non-celebrating) state.
   */
  flipDirection() {
    if (this._dead) return;
    if (this.state === SquirrelState.CELEBRATING) return;
    this.direction *= -1;
    console.log(`[Squirrel] direction flipped → ${this.direction > 0 ? 'right' : 'left'}`);
  }

  /** Player tap — triggers a jump if grounded, in bounce, or within coyote window. */
  jump() {
    if (this._dead) return;

    const jumpable = (
      this.state === SquirrelState.WALKING  ||
      this.state === SquirrelState.BOUNCING ||
      // Coyote time: just walked off a ledge but player reacted fast enough
      (this.state === SquirrelState.FALLING && this._coyoteTimer < this._COYOTE_TIME)
    );
    if (!jumpable) return;

    this.vy = JUMP_VY;
    this._grounded      = false;
    this._groundPlatform = null;
    this._coyoteTimer    = this._COYOTE_TIME; // consume coyote window immediately
    this._enterState(SquirrelState.JUMPING);
    console.log('[Squirrel] jump!');
  }

  /**
   * Set the nut jar target position.  The squirrel celebrates when it
   * walks within `r` virtual pixels of (nx, ny).
   */
  setNutJar(nx, ny, r = 60) {
    this._nutJar = { x: nx, y: ny, r };
  }

  /**
   * Per-frame update.
   * @param {number} dt — delta time in seconds
   * @param {import('./Terrain.js').Terrain} terrain
   */
  update(dt, terrain) {
    if (this._dead) return;

    this.t += dt;
    this._stateTimer += dt;

    switch (this.state) {
      case SquirrelState.IDLE:        this._updateIdle(dt, terrain);       break;
      case SquirrelState.WALKING:     this._updateWalking(dt, terrain);    break;
      case SquirrelState.JUMPING:     this._updateJumping(dt, terrain);    break;
      case SquirrelState.FALLING:     this._updateFalling(dt, terrain);    break;
      case SquirrelState.BOUNCING:    this._updateBouncing(dt, terrain);   break;
      case SquirrelState.LAUNCHED:    this._updateLaunched(dt, terrain);   break;
      case SquirrelState.RIDING:      this._updateRiding(dt, terrain);     break;
      case SquirrelState.ZIPLINING:   this._updateZiplining(dt, terrain);  break;
      case SquirrelState.CELEBRATING: /* frozen */                          break;
      case SquirrelState.DEATH:       this._updateDeath(dt);               break;
    }

    // Death-by-falling check (runs for most active states)
    if (!this._dead && this.y > KILL_Y) {
      this._triggerDeath();
    }
  }

  // ─── State updaters ─────────────────────────────────────────────────────────

  _updateIdle(dt, terrain) {
    // Stay on ground, no movement
    this._applyGravity(dt);
    this._resolveVertical(terrain);
  }

  _updateWalking(dt, terrain) {
    // Horizontal movement
    this.vx = WALK_SPEED * this.direction;
    this.x += this.vx * dt;

    // Gravity (handles walking off edges)
    this._applyGravity(dt);

    // Collision resolution
    this._resolveHorizontal(terrain);
    this._resolveVertical(terrain);

    // Reset coyote timer while grounded
    this._coyoteTimer = 0;

    // Fell off an edge?
    if (!this._grounded) {
      this._enterState(SquirrelState.FALLING);
      return;
    }

    // Check nut jar proximity
    this._checkNutJar();
  }

  _updateJumping(dt, terrain) {
    this.vx = WALK_SPEED * this.direction;
    this.x += this.vx * dt;

    this._applyGravity(dt);
    this._resolveHorizontal(terrain);
    this._resolveVertical(terrain);

    // Check nut jar — squirrel can reach it mid-jump (e.g. elevated jars)
    this._checkNutJar();

    // Peak of jump → transition to FALLING
    if (this.vy >= 0) {
      this._enterState(SquirrelState.FALLING);
    }

    // Hit a ceiling?
    if (this._grounded) {
      this._enterState(SquirrelState.WALKING);
    }
  }

  _updateFalling(dt, terrain) {
    this.vx = WALK_SPEED * this.direction;
    this.x += this.vx * dt;

    this._applyGravity(dt);
    this._resolveHorizontal(terrain);
    this._resolveVertical(terrain);

    // Tick the coyote-time counter so it runs out after COYOTE_TIME seconds
    this._coyoteTimer += dt;

    // Check nut jar — squirrel can pass through jar zone while falling
    this._checkNutJar();

    if (this._grounded) {
      this._enterState(SquirrelState.BOUNCING);
      this.onLand?.();
    }
  }

  _updateBouncing(dt, terrain) {
    // Keep walking horizontally during the brief landing squish — no freeze.
    this.vx = WALK_SPEED * this.direction;
    this.x += this.vx * dt;

    this._applyGravity(dt);
    this._resolveHorizontal(terrain);
    this._resolveVertical(terrain);

    // Grounded again after landing — reset coyote counter
    this._coyoteTimer = 0;

    // Check nut jar during bounce — jar might be right at landing spot
    this._checkNutJar();

    if (this._stateTimer >= BOUNCE_DUR) {
      this._enterState(SquirrelState.WALKING);
    }
  }

  _updateLaunched(dt, terrain) {
    // Full physics control — velocity set externally by item
    this.x += this.vx * dt;
    this._applyGravity(dt);
    this._resolveHorizontal(terrain);
    this._resolveVertical(terrain);

    // Check nut jar — catapult can launch squirrel directly to elevated jars
    this._checkNutJar();

    if (this._grounded) {
      this._enterState(SquirrelState.BOUNCING);
      this.onLand?.();
    }
  }

  _updateRiding(_dt, _terrain) {
    // Position and grounded state are managed externally by ElevatorPlatform.update().
    // The squirrel just stays put — no self-driven physics while riding.
    // ElevatorPlatform transitions us back to WALKING when it reaches the top.
    this.vx = 0;
    this.vy = 0;
    // Check nut jar — elevator may carry squirrel up to jar height
    this._checkNutJar();
  }

  _updateZiplining(_dt, _terrain) {
    // Position is driven entirely by the active rope/ride item (RopeHook, etc.) each frame.
    // The item transitions us to WALKING (rope top) or FALLING when interaction ends.
    // No self-driven physics while in this state.
    this.vx = 0;
    this.vy = 0;
    // Check nut jar — zip line may pass through jar zone
    this._checkNutJar();
  }

  _updateDeath(dt) {
    // Death spin + fall handled by SquirrelRenderer via phase
    // _stateTimer acts as phase (capped at 1)
  }

  // ─── Physics helpers ────────────────────────────────────────────────────────

  _applyGravity(dt) {
    this.vy = Math.min(this.vy + GRAVITY * dt, MAX_FALL_SPD);
    this.y  += this.vy * dt;
  }

  /**
   * Resolve horizontal collisions (wall stops).
   * Checks the squirrel's bounding box against all platforms.
   */
  _resolveHorizontal(terrain) {
    const left   = this.x - HALF_W;
    const right  = this.x + HALF_W;
    const top    = this.y - HALF_H * 2;
    const bottom = this.y;

    for (const p of terrain.platforms) {
      // Vertical overlap?
      if (bottom <= p.y || top >= p.y + p.height) continue;

      const pRight = p.x + p.width;

      // Moving right, hitting left wall of platform
      if (this.vx > 0 && right > p.x && left < p.x) {
        this.x  = p.x - HALF_W;
        this.vx = 0;
        // Reverse direction when hitting a wall
        this.direction *= -1;
      }
      // Moving left, hitting right wall of platform
      else if (this.vx < 0 && left < pRight && right > pRight) {
        this.x  = pRight + HALF_W;
        this.vx = 0;
        this.direction *= -1;
      }
    }
  }

  /**
   * Resolve vertical collisions (land on top, bump ceiling).
   * Sets this._grounded and this._groundPlatform.
   */
  _resolveVertical(terrain) {
    this._grounded = false;
    this._groundPlatform = null;

    const left   = this.x - HALF_W + 2;   // slight inset to avoid corner pop
    const right  = this.x + HALF_W - 2;

    for (const p of terrain.platforms) {
      // Horizontal overlap?
      if (right <= p.x || left >= p.x + p.width) continue;

      const pBottom = p.y + p.height;

      // Falling down — land on top of platform
      if (this.vy >= 0 && this.y <= p.y + 4 && this.y + this.vy * (1/60) >= p.y) {
        // Only land if the foot was above (or at) the surface last frame
        if (this.y <= p.y + 8) {
          this.y  = p.y;
          this.vy = 0;
          this._grounded = true;
          this._groundPlatform = p;
          break;
        }
      }

      // Rising up — bump ceiling
      if (this.vy < 0) {
        const headY = this.y - HALF_H * 2;
        if (headY <= pBottom && headY + 8 >= p.y) {
          this.y  = pBottom + HALF_H * 2;
          this.vy = 0;
          break;
        }
      }
    }

    // Continuous grounded check: is there still a platform directly under us?
    if (this._grounded) return;

    // Snap check for cases where tiny dt keeps us just off the platform
    for (const p of terrain.platforms) {
      if (right <= p.x || left >= p.x + p.width) continue;
      if (Math.abs(this.y - p.y) <= 3 && this.vy >= 0) {
        this.y  = p.y;
        this.vy = 0;
        this._grounded = true;
        this._groundPlatform = p;
        break;
      }
    }

    if (this._grounded) return;

    // ── Item platform boxes (wooden planks, etc.) ───────────────────────────
    // _itemBoxes entries are { box, item } descriptors supplied by ItemManager.
    // We use item.getSurfaceY(x) for slope-aware landing so diagonal planks
    // work correctly — the squirrel snaps to the actual sloped surface rather
    // than the flat AABB top.
    for (const descriptor of this._itemBoxes) {
      const box  = descriptor.box  ?? descriptor; // back-compat if plain box
      const item = descriptor.item ?? null;

      // Broad-phase: horizontal AABB overlap?
      if (right <= box.x || left >= box.x + box.width) continue;

      // Slope-aware surface Y at the squirrel's foot centre.
      // If getSurfaceY returns null (wx outside plank span), fall back to AABB top.
      const surfY = (item?.getSurfaceY(this.x)) ?? box.y;

      // Falling down — land on top of item.
      // Use a generous tolerance so that approaching from the side at walking
      // speed (200 px/s) across even a steep 30° plank is caught reliably.
      if (this.vy >= 0) {
        const distToTop = surfY - this.y;
        // Accept landing if foot is within 12 px above the surface or up to
        // 20 px below it (accounts for fast descent or large dt steps).
        if (distToTop >= -12 && distToTop <= 20) {
          this.y  = surfY;
          this.vy = 0;
          this._grounded = true;
          this._groundPlatform = box;
          break;
        }
      }
    }

    if (this._grounded) return;

    // Snap check for item boxes (keeps squirrel glued while walking the slope).
    //
    // Snap-UP window is 28 px (was 20): allows the squirrel to be pulled up
    // onto the raised end of a 30° plank when it approaches from the low side,
    // even if the plank was placed a few pixels off from the terrain edge.
    //
    // Snap-DOWN window is 10 px (was 8): a little more forgiving on descent so
    // the squirrel doesn't pop off the surface on small bumps.
    for (const descriptor of this._itemBoxes) {
      const box  = descriptor.box  ?? descriptor;
      const item = descriptor.item ?? null;

      if (right <= box.x || left >= box.x + box.width) continue;
      const surfY = (item?.getSurfaceY(this.x)) ?? box.y;

      // diff > 0  → surface is below foot (snap down)
      // diff < 0  → surface is above foot (snap up onto slope)
      const diff = surfY - this.y;
      if (diff >= -28 && diff <= 10 && this.vy >= 0) {
        this.y  = surfY;
        this.vy = 0;
        this._grounded = true;
        this._groundPlatform = box;
        break;
      }
    }
  }

  // ─── State transitions ───────────────────────────────────────────────────────

  _enterState(newState) {
    const prev = this.state;
    this._prevState = prev;
    this.state = newState;
    this._stateTimer = 0;

    // Map physics state → animation state
    const animMap = {
      [SquirrelState.IDLE]:        SquirrelAnim.IDLE,
      [SquirrelState.WALKING]:     SquirrelAnim.WALKING,
      [SquirrelState.JUMPING]:     SquirrelAnim.JUMPING,
      [SquirrelState.FALLING]:     SquirrelAnim.FALLING,
      [SquirrelState.BOUNCING]:    SquirrelAnim.BOUNCING,
      [SquirrelState.LAUNCHED]:    SquirrelAnim.LAUNCHED,
      [SquirrelState.RIDING]:      SquirrelAnim.RIDING,
      [SquirrelState.ZIPLINING]:   SquirrelAnim.ZIPLINING,
      [SquirrelState.CELEBRATING]: SquirrelAnim.CELEBRATING,
      [SquirrelState.DEATH]:       SquirrelAnim.DEATH,
    };
    this.animState = animMap[newState] ?? SquirrelAnim.IDLE;

    // Fire callbacks for externally-interesting transitions
    if (newState === SquirrelState.LAUNCHED) {
      this.onLaunch?.();
    }
    if (newState === SquirrelState.BOUNCING && prev === SquirrelState.LAUNCHED) {
      this.onHardLand?.();
    }

    console.log(`[Squirrel] ${prev} → ${newState}`);
  }

  _triggerDeath() {
    if (this._dead) return;
    this._dead = true;
    this._enterState(SquirrelState.DEATH);
    this.vx = 0;
    this.vy = 0;
    console.log('[Squirrel] DEATH triggered');
    this.onDeath?.();
  }

  _checkNutJar() {
    if (!this._nutJar) return;
    const dx = this.x - this._nutJar.x;
    const dy = this.y - this._nutJar.y;
    if (Math.hypot(dx, dy) <= this._nutJar.r) {
      this._enterState(SquirrelState.CELEBRATING);
      this.vx = 0;
      this.vy = 0;
      console.log('[Squirrel] reached nut jar — CELEBRATING');
      this.onReachNut?.();
    }
  }

  // ─── Draw (delegates to SquirrelRenderer) ────────────────────────────────────

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('./SquirrelRenderer.js').SquirrelRenderer} renderer
   */
  draw(ctx, renderer) {
    // ── Drop shadow (drawn before the squirrel, so it appears beneath) ──────
    // Shadow shrinks and fades as squirrel rises above ground (830)
    const GROUND_Y    = 830;
    const heightAbove = Math.max(0, GROUND_Y - this.y);
    const shadowScale = Math.max(0, 1 - heightAbove / 400);
    const shadowAlpha = shadowScale * 0.30;

    if (shadowAlpha > 0.01 && !this._dead) {
      ctx.save();
      // Shadow projected onto the ground directly below the squirrel
      const shadowY = Math.min(this.y, GROUND_Y - 2);
      ctx.translate(this.x, shadowY);
      ctx.scale(shadowScale, 0.25);  // flatten vertically into an oval
      ctx.fillStyle = `rgba(0,0,0,${shadowAlpha})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();

    // Translate so (0,0) is at the squirrel's foot centre
    ctx.translate(this.x, this.y);

    // Compute phase for state-timed animations
    let phase = 0;
    if (this.state === SquirrelState.BOUNCING) {
      phase = Math.min(this._stateTimer / BOUNCE_DUR, 1);
    } else if (this.state === SquirrelState.DEATH) {
      phase = Math.min(this._stateTimer / 1.2, 1); // 1.2s death spin
    }

    renderer.draw(ctx, this.animState, this.t, phase, this.direction);

    // Debug AABB overlay
    if (this._showDebug) {
      ctx.strokeStyle = 'rgba(255,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-HALF_W, -HALF_H * 2, HALF_W * 2, HALF_H * 2);
    }

    ctx.restore();
  }

  /** Toggle collision AABB debug overlay. */
  toggleDebug() {
    this._showDebug = !this._showDebug;
  }

  // ─── Getters useful for external systems ─────────────────────────────────────

  get isDead()        { return this._dead; }
  get isCelebrating() { return this.state === SquirrelState.CELEBRATING; }
  get isGrounded()    { return this._grounded; }

  /** Foot-level bounding box in virtual coords */
  get aabb() {
    return {
      x: this.x - HALF_W,
      y: this.y - HALF_H * 2,
      width:  HALF_W * 2,
      height: HALF_H * 2,
    };
  }
}
