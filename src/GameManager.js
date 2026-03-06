/**
 * GameManager.js
 *
 * Central state machine for the game lifecycle.
 *
 * States
 * ──────
 *   TITLE          — splash / main menu shown before any level starts
 *   BUILD          — player places objects in the scene (puzzle-building phase)
 *   RUN            — physics simulation runs; squirrel tries to grab the nut
 *   LEVEL_COMPLETE — nut collected; show score / next-level prompt
 *   GAME_OVER      — all levels beaten (congratulations) OR fatal fall
 *
 * Valid transitions
 * ─────────────────
 *   TITLE          → BUILD          (player taps "Play")
 *   BUILD          → RUN            (player taps RUN button)
 *   RUN            → BUILD          (player taps RESET OR squirrel dies)
 *   RUN            → LEVEL_COMPLETE (nut collected)
 *   RUN            → GAME_OVER      (unused — death auto-returns to BUILD)
 *   LEVEL_COMPLETE → BUILD          (next level loaded)
 *   LEVEL_COMPLETE → GAME_OVER      (all 5 levels done → congratulations)
 *   GAME_OVER      → BUILD          (retry level 1 / play again)
 *   GAME_OVER      → TITLE          (quit to menu)
 */

import { Terrain }          from './Terrain.js';
import { TerrainRenderer }  from './TerrainRenderer.js';
import { LEVELS }           from '../data/levels.js';
import { LevelManager }     from './LevelManager.js';
import { Squirrel }         from './Squirrel.js';
import { SquirrelRenderer } from './SquirrelRenderer.js';
import { ItemManager }      from './ItemManager.js';
import { Toolbar }          from './Toolbar.js';
import { RunButton }        from './RunButton.js';
import { NutJar }           from './NutJar.js';
import { TitleScreen }      from './TitleScreen.js';
import { Fan }              from './items/Fan.js';
import { RopeHook }         from './items/RopeHook.js';
import { getAudioManager }  from './AudioManager.js';
import { ParticleSystem }   from './particles.js';
import { triggerScreenShake } from './screenShake.js';

/** Enumeration of all possible game states. */
export const GameState = Object.freeze({
  TITLE:          'TITLE',
  BUILD:          'BUILD',
  RUN:            'RUN',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER:      'GAME_OVER',
});

// Legal state transitions: source → Set of valid targets
const TRANSITIONS = {
  [GameState.TITLE]:          new Set([GameState.BUILD]),
  [GameState.BUILD]:          new Set([GameState.RUN]),
  [GameState.RUN]:            new Set([GameState.BUILD, GameState.LEVEL_COMPLETE, GameState.GAME_OVER]),
  [GameState.LEVEL_COMPLETE]: new Set([GameState.BUILD, GameState.GAME_OVER]),
  [GameState.GAME_OVER]:      new Set([GameState.BUILD, GameState.TITLE]),
};

// ─── Confetti particle ────────────────────────────────────────────────────────
const CONFETTI_COLOURS = [
  '#FFD54F', '#FF7043', '#66BB6A', '#29B6F6', '#EC407A',
  '#AB47BC', '#26C6DA', '#D4E157', '#FF8A65', '#42A5F5',
];

class Confetti {
  constructor(vw, vh) {
    this.x     = Math.random() * vw;
    this.y     = -20;
    this.vx    = (Math.random() - 0.5) * 120;
    this.vy    = 180 + Math.random() * 200;
    this.rot   = Math.random() * Math.PI * 2;
    this.rotV  = (Math.random() - 0.5) * 6;
    this.w     = 10 + Math.random() * 10;
    this.h     = 6  + Math.random() * 6;
    this.color = CONFETTI_COLOURS[Math.floor(Math.random() * CONFETTI_COLOURS.length)];
    this.life  = 1.0;
    this.decay = 0.12 + Math.random() * 0.08;
  }

  update(dt) {
    this.x    += this.vx * dt;
    this.y    += this.vy * dt;
    this.rot  += this.rotV * dt;
    this.vx   *= 0.99;
    this.life -= this.decay * dt;
  }

  draw(ctx) {
    if (this.life <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life);
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.fillStyle = this.color;
    ctx.fillRect(-this.w / 2, -this.h / 2, this.w, this.h);
    ctx.restore();
  }
}

// ─── Main class ──────────────────────────────────────────────────────────────

export class GameManager {
  /**
   * @param {import('./BackgroundRenderer.js').BackgroundRenderer} backgroundRenderer
   * @param {import('./InputHandler.js').InputHandler}             inputHandler
   * @param {LevelManager} [levelManager]  — optional; a new one is created if omitted
   * @param {import('./AudioManager.js').AudioManager} [audioManager] — optional; uses singleton if omitted
   */
  constructor(backgroundRenderer, inputHandler, levelManager, audioManager) {
    this._state = GameState.TITLE;

    /** @type {import('./AudioManager.js').AudioManager} */
    this._audio = audioManager ?? getAudioManager();

    // ── LevelManager ────────────────────────────────────────────────────────
    /** @type {LevelManager} */
    this._levelManager = levelManager ?? new LevelManager();

    // Keep _levelIndex in sync with LevelManager (legacy code still reads it)
    this._levelIndex = this._levelManager.currentIndex;
    this._levelManager.onLevelChange(() => {
      this._levelIndex = this._levelManager.currentIndex;
    });

    // Renderers
    this._bgRenderer       = backgroundRenderer;
    this._terrainRenderer  = new TerrainRenderer();
    this._squirrelRenderer = new SquirrelRenderer();
    this._titleScreen      = new TitleScreen();

    // Active terrain for the current level (null on TITLE)
    this._terrain  = null;

    // Active squirrel instance (null until BUILD phase)
    this._squirrel = null;

    // Active nut jar (null until BUILD phase)
    this._nutJar   = null;

    // Item system — created per level load
    this._itemManager = null;
    this._toolbar     = null;
    this._runButton   = null;

    // InputHandler reference (needed to create Toolbar / RunButton per level)
    this._input = inputHandler;

    // Squirrel death → auto-reset to BUILD after this delay (seconds)
    this._DEATH_DELAY  = 1.5;

    // Level complete → show Next button after this delay (seconds)
    this._COMPLETE_SHOW_DELAY = 2.0;

    // How long we wait on GAME_OVER (all-levels-done) before enabling tap
    this._GAMEOVER_DELAY = 1.5;

    // Shared end-state timer
    this._endStateTimer = 0;

    // Latched true once the squirrel reaches the nut in the current run
    this._nutReached = false;

    // True once the "Next Level" button should appear on LEVEL_COMPLETE
    this._showNextBtn = false;

    // Confetti particles (spawned on LEVEL_COMPLETE)
    this._confetti = [];

    // ── Particle system (dust, sparkles, wind, spring, wood chips) ──────────
    this._particles = new ParticleSystem();

    // ── UI polish state ──────────────────────────────────────────────────────

    // Level name banner shown briefly at BUILD start
    this._bannerTimer    = 0;
    this._BANNER_DUR     = 2.5;   // seconds until it fades
    this._showBanner     = false;

    // "Tap anywhere to run" hint — counts up while in BUILD phase
    this._tapToRunTimer  = 0;

    // "TAP TO JUMP" reminder shown for first 2s of RUN
    this._tapHintTimer   = 0;
    this._TAP_HINT_DUR   = 2.5;
    this._showTapHint    = false;

    // Death overlay: red flash + "Oh no!"
    this._deathFlashTimer = 0;
    this._DEATH_FLASH_DUR = 0.6;  // seconds for red flash
    this._showDeathFlash  = false;

    // Reset button slide-in
    this._resetSlideTimer = 0;
    this._RESET_SLIDE_DUR = 0.35; // seconds for slide in

    // NutJar wobble state — activated when squirrel is within ~200px
    this._nutWobble = 0;

    // Total elapsed time (used for idle animations in HUD)
    this._time = 0;

    // Listeners
    this._enterListeners  = new Map();
    this._exitListeners   = new Map();
    this._changeListeners = new Set();

    // Score and progress
    this._score = 0;

    // Viewport CSS dimensions — updated by main.js on resize
    this._vpW = window.innerWidth  || 1920;
    this._vpH = window.innerHeight || 1080;

    console.log(`[GameManager] initialised in state: ${this._state}`);
  }

  // ─── Accessors ───────────────────────────────────────────────────────────────

  get state()        { return this._state; }
  get score()        { return this._score; }
  get levelIndex()   { return this._levelManager.currentIndex; }
  get terrain()      { return this._terrain; }
  get squirrel()     { return this._squirrel; }
  get nutJar()       { return this._nutJar; }
  get itemManager()  { return this._itemManager; }
  get toolbar()      { return this._toolbar; }
  /** Direct access to the LevelManager instance. */
  get levelManager() { return this._levelManager; }

  /** true when the viewport is narrow enough to use the mobile vertical toolbar */
  get isMobile()     { return this._vpW <= 900; }

  /**
   * Called by main.js on every resize so HUD elements can adapt.
   * @param {number} cssW
   * @param {number} cssH
   */
  setViewportSize(cssW, cssH) {
    this._vpW = cssW;
    this._vpH = cssH;
  }

  // ─── Transition API ──────────────────────────────────────────────────────────

  transition(nextState, payload = {}) {
    const legal = TRANSITIONS[this._state];
    if (!legal || !legal.has(nextState)) {
      throw new Error(`[GameManager] Illegal transition: ${this._state} → ${nextState}`);
    }
    const prevState = this._state;
    console.log(`[GameManager] ${prevState} → ${nextState}`, payload);

    this._exitListeners.get(prevState)?.forEach((fn) => fn(payload, prevState));
    this._state = nextState;
    this._enterListeners.get(nextState)?.forEach((fn) => fn(payload, prevState));
    this._changeListeners.forEach((fn) => fn(nextState, prevState, payload));
  }

  // ─── Convenience helpers ─────────────────────────────────────────────────────

  /** TITLE → BUILD  (level 1, fresh start) */
  startGame() {
    this._audio.playButtonTap();
    this._levelManager.restart();       // resets index to 0
    this._levelIndex = this._levelManager.currentIndex;
    this._score      = 0;
    this._loadLevel(this._levelIndex);
    this.transition(GameState.BUILD, { levelIndex: this._levelIndex });
  }

  /** BUILD → RUN */
  launchSimulation() {
    this._audio.playButtonTap();
    this._spawnSquirrel();
    this._endStateTimer = 0;
    this._nutReached    = false;
    this._showTapHint   = true;
    this._tapHintTimer  = 0;
    this._showDeathFlash = false;
    this._resetSlideTimer = 0;
    this.transition(GameState.RUN);
    this._squirrel?.startRun();
    // Notify fans to start spinning
    this._notifyItemsRunStart();
  }

  /** Squirrel jump request — safe to call in any state. */
  jumpSquirrel() {
    const wasGrounded = this._squirrel?.isGrounded;
    this._squirrel?.jump();
    if (wasGrounded) this._audio.playSquirrelJump();
  }

  /**
   * Cancel the most recent jump — called by the double-tap handler to undo
   * the jump that the first tap triggered before the second tap arrived.
   * Safe to call at any time; Squirrel.cancelJump() is a no-op if not jumping.
   */
  cancelLastJump() {
    this._squirrel?.cancelJump();
  }

  /** Double-tap: flip the squirrel's walking direction. */
  flipSquirrelDirection() { this._squirrel?.flipDirection(); }

  /** RUN → BUILD  (RESET pressed — items stay on level) */
  resetToEdit() {
    this._audio.playButtonTap();
    this._audio.stopAllGameLoops();
    this._notifyItemsRunStop();
    this._squirrel = null;
    this._spawnSquirrel(/* idleOnly= */ true);
    this.transition(GameState.BUILD, { levelIndex: this._levelIndex });
  }

  /** RUN → BUILD  (squirrel died — auto-called after _DEATH_DELAY) */
  _autoResetAfterDeath() {
    this._audio.stopAllGameLoops();
    this._notifyItemsRunStop();
    this._squirrel = null;
    this._spawnSquirrel(/* idleOnly= */ true);
    this.transition(GameState.BUILD, { levelIndex: this._levelIndex });
  }

  /** RUN → LEVEL_COMPLETE */
  completeLevel(levelScore = 0) {
    this._audio.stopAllGameLoops();
    this._audio.playLevelComplete();
    this._score += levelScore;
    window.ytgame?.engagement.sendScore(this._score);
    this._endStateTimer = 0;
    this._showNextBtn   = false;
    this._spawnConfetti();

    // Record completion in LevelManager (updates best score + persists)
    this._levelManager.recordCompletion(this._levelManager.currentId, this._score);

    this.transition(GameState.LEVEL_COMPLETE, { levelScore, totalScore: this._score });
    this._nutJar?.collect();
  }

  /** LEVEL_COMPLETE → BUILD  (next level) or GAME_OVER (all done) */
  nextLevel() {
    if (!this._showNextBtn) return;  // button not yet revealed
    this._audio.playButtonTap();

    const advanced = this._levelManager.advance();  // moves index forward
    if (!advanced) {
      // All levels complete → congratulations game over
      this._levelManager.restart();  // reset index to 0 for "Play Again"
      this._levelIndex = 0;
      this.transition(GameState.GAME_OVER, { allDone: true, totalScore: this._score });
    } else {
      this._levelIndex = this._levelManager.currentIndex;
      this._loadLevel(this._levelIndex);
      this.transition(GameState.BUILD, { levelIndex: this._levelIndex });
    }
  }

  /** GAME_OVER → BUILD  (Play Again — level 1) */
  retry() {
    this._audio.playButtonTap();
    this._levelManager.restart();      // resets index to 0
    this._levelIndex = 0;
    this._score      = 0;
    this._loadLevel(this._levelIndex);
    this.transition(GameState.BUILD, { levelIndex: this._levelIndex });
  }

  /** LEVEL_COMPLETE | GAME_OVER → TITLE */
  returnToTitle() {
    this._squirrel = null;
    this._terrain  = null;
    this._nutJar   = null;
    this._destroyItemSystem();
    this.transition(GameState.TITLE);
  }

  // ─── Item system helpers ─────────────────────────────────────────────────────

  removeSelectedItem() {
    if (!this._itemManager || !this._toolbar) return;
    const item = this._itemManager.removeSelected();
    if (item) this._toolbar.returnItem(item);
  }

  rotateSelectedItem() {
    if (!this._itemManager) return;
    this._itemManager.rotateSelected();
    this._audio.playItemRotate();
  }

  // ─── Level loading ────────────────────────────────────────────────────────────

  _loadLevel(idx) {
    // Sync LevelManager index if caller passed an explicit index
    if (idx !== this._levelManager.currentIndex) {
      // Use goTo with the level's 1-based id (LEVELS[idx].id)
      const targetLevel = LEVELS[idx];
      if (targetLevel) this._levelManager.goTo(targetLevel.id);
    }

    const levelDef = this._levelManager.currentLevel;
    if (!levelDef) {
      console.warn(`[GameManager] No level at index ${idx}`);
      this._terrain = null;
      return;
    }

    this._terrain = new Terrain(levelDef.platforms);
    this._terrain.validate();

    // Nut jar
    this._nutJar = new NutJar(levelDef.nutJar.x, levelDef.nutJar.y);

    // Item system
    this._destroyItemSystem();
    this._itemManager = new ItemManager(
      this._terrain,
      levelDef.squirrel,
      levelDef.nutJar,
    );
    this._toolbar   = new Toolbar(this._itemManager, this._input);
    this._runButton = new RunButton(this, this._input);

    // Tell toolbar the current viewport so it picks the right layout immediately
    this._toolbar.setViewport(this._vpW, this._vpH);

    if (levelDef.items) {
      this._toolbar.loadInventory(levelDef.items);
    }

    this._spawnSquirrel(/* idleOnly= */ true);
    this._confetti = [];
    this._particles.clear();

    // Show level name banner
    this._showBanner    = true;
    this._bannerTimer   = 0;
    this._tapToRunTimer = 0;

    console.log(
      `[GameManager] Loaded level ${levelDef.id} "${levelDef.name}" ` +
      `(${this._terrain.count} platforms)`
    );
  }

  _destroyItemSystem() {
    this._toolbar?.destroy();
    this._runButton?.destroy();
    this._toolbar   = null;
    this._runButton = null;
  }

  /** Notify all placed items that the RUN phase has started. */
  _notifyItemsRunStart() {
    if (!this._itemManager) return;
    for (const item of this._itemManager.placed) {
      if (typeof item.startRun === 'function') item.startRun();
      // Wire bounce pad particles
      if (item.onBounce === null || item.onBounce === undefined) {
        // Check if it has the callback slot
        if ('onBounce' in item) {
          item.onBounce = ({ x, y }) => {
            this._particles.spawnSpring(x, y, 10);
          };
        }
      }
    }
  }

  /** Notify all placed items that RUN phase ended (reset/death). */
  _notifyItemsRunStop() {
    if (!this._itemManager) return;
    for (const item of this._itemManager.placed) {
      if (typeof item.stopRun === 'function') item.stopRun();
    }
  }

  /**
   * Run per-frame special-item logic that needs access to the squirrel
   * but lives outside normal onSquirrelContact (e.g. fan wind, zip line grab).
   * Called during the RUN update loop after item collision resolution.
   * @param {number} dt
   */
  _updateSpecialItems(dt) {
    if (!this._itemManager || !this._squirrel) return;
    for (const item of this._itemManager.placed) {
      // Fan — apply wind force if squirrel is inside wind zone
      if (item instanceof Fan) {
        item.applyWindToSquirrel(this._squirrel, dt);
      }
      // RopeHook — attempt to grab squirrel at the rope bottom each frame
      if (item instanceof RopeHook) {
        item.tryGrabSquirrel(this._squirrel);
      }
    }
  }

  _spawnSquirrel(idleOnly = false) {
    const levelDef = this._levelManager.currentLevel;
    if (!levelDef) return;

    const { x, y } = levelDef.squirrel;
    this._squirrel  = new Squirrel(x, y, 1);

    // Wire up nut jar as target
    const nj = levelDef.nutJar;
    this._squirrel.setNutJar(nj.x, nj.y, 70);

    this._squirrel.onReachNut = () => {
      // Guard: only start the celebration timer once.
      if (this._state === GameState.RUN && !this._nutReached) {
        this._nutReached = true;
        this._endStateTimer = 0;
        this._audio.playCelebration();
        // completeLevel() is called by update() after the celebration delay elapses.
      }
    };

    this._squirrel.onDeath = () => {
      if (this._state === GameState.RUN) {
        this._endStateTimer = 0;
        this._audio.playSquirrelDeath();
      }
    };

    // Landing sound — fired when squirrel transitions to BOUNCING state
    this._squirrel.onLand = () => {
      this._audio.playSquirrelLand();
      // Dust particles on landing
      this._particles.spawnDust(this._squirrel.x, this._squirrel.y, 6);
    };

    this._squirrel.onHardLand = () => {
      // More dust + screen shake for catapult landing
      this._particles.spawnDust(this._squirrel.x, this._squirrel.y, 10);
      triggerScreenShake(2, 0.15);
    };

    this._squirrel.onLaunch = () => {
      // Wood chip particles at the squirrel's position (which is at the catapult bucket)
      const dir = this._squirrel.direction;
      this._particles.spawnWoodChips(this._squirrel.x, this._squirrel.y, dir, 14);
    };
  }

  _spawnConfetti() {
    const VW = 1920;
    const VH = 1080;
    this._confetti = [];
    // Burst of confetti from top of screen
    const count = 120;
    for (let i = 0; i < count; i++) {
      this._confetti.push(new Confetti(VW, VH));
    }
  }

  // ─── Event listener API ──────────────────────────────────────────────────────

  onEnter(stateName, fn) {
    if (!this._enterListeners.has(stateName)) this._enterListeners.set(stateName, new Set());
    this._enterListeners.get(stateName).add(fn);
  }

  onExit(stateName, fn) {
    if (!this._exitListeners.has(stateName)) this._exitListeners.set(stateName, new Set());
    this._exitListeners.get(stateName).add(fn);
  }

  onChange(fn) { this._changeListeners.add(fn); }

  offEnter(stateName, fn) { this._enterListeners.get(stateName)?.delete(fn); }
  offExit(stateName, fn)  { this._exitListeners.get(stateName)?.delete(fn); }
  offChange(fn)           { this._changeListeners.delete(fn); }

  // ─── Per-frame update ─────────────────────────────────────────────────────────

  /**
   * @param {number} dt — delta time in seconds
   * @param {CanvasRenderingContext2D} ctx
   * @param {{ width: number, height: number }} virtualSize
   */
  update(dt, ctx, virtualSize) {
    const st      = this._state;
    const isBuild = st === GameState.BUILD;
    const isRun   = st === GameState.RUN;

    this._time += dt;

    // ── 1. Background ────────────────────────────────────────────────────────
    this._bgRenderer.draw(ctx, dt);

    // ── 2. Title screen overlay (TITLE state only) ───────────────────────────
    if (st === GameState.TITLE) {
      this._titleScreen.update(dt);
      this._titleScreen.draw(ctx);
      this._audio.drawMuteButton(ctx);
      return;  // nothing else to draw on title
    }

    // ── 3. Terrain ───────────────────────────────────────────────────────────
    if (this._terrain) {
      this._terrainRenderer.draw(ctx, this._terrain);
    }

    // ── 4. Nut jar (build + run + level_complete) ────────────────────────────
    if (this._nutJar) {
      // Spawn sparkle particles periodically around the jar
      if (!this._nutJar.isCollected && Math.random() < 0.12) {
        this._particles.spawnSparkle(this._nutJar.x, this._nutJar.y - 80);
      }

      // Wobble nut jar when squirrel gets close (within ~200px)
      let wobbleMag = 0;
      if (isRun && this._squirrel && !this._nutJar.isCollected) {
        const dx = Math.abs(this._squirrel.x - this._nutJar.x);
        const dy = Math.abs(this._squirrel.y - this._nutJar.y);
        const dist = Math.hypot(dx, dy);
        if (dist < 200) {
          const proximity = 1 - dist / 200;
          wobbleMag = proximity * 0.06;  // max wobble 6%
          this._nutWobble += dt * 8;
        }
      }
      if (wobbleMag < 0.001) this._nutWobble = 0;

      this._nutJar.update(dt, wobbleMag, this._nutWobble);
      this._nutJar.draw(ctx);
    }

    // ── 5. Placed items ──────────────────────────────────────────────────────
    if (this._itemManager) {
      this._itemManager.draw(ctx, isBuild, dt);
      if (isBuild) this._itemManager.update(dt);
    }

    // ── 6. Squirrel ──────────────────────────────────────────────────────────
    if (this._squirrel) {
      if (isRun) {
        // Supply item platform boxes so the squirrel can resolve collisions
        // with placed items (e.g. wooden planks) during its own update.
        if (this._itemManager) {
          this._squirrel.setItemBoxes(this._itemManager.getCollisionBoxes());
        }
        this._squirrel.update(dt, this._terrain);

        // Item collision
        if (this._itemManager) {
          this._itemManager.resolveSquirrel(this._squirrel, dt);
        }

        // Special per-item behaviours (fans, zip lines) that run every frame
        this._updateSpecialItems(dt);

        // Wind particles for fans
        if (this._itemManager) {
          for (const item of this._itemManager.placed) {
            if (item instanceof Fan && item._running && Math.random() < 0.25) {
              const z = item.getWindZone();
              // Spawn near the fan opening
              const sx = z.dirX > 0 ? item.x + 35 : (z.dirX < 0 ? item.x - 35 : item.x + (Math.random() - 0.5) * 60);
              const sy = z.dirY < 0 ? item.y - 35 : item.y + (Math.random() - 0.5) * 60;
              this._particles.spawnWind(sx, sy, z.dirX, z.dirY);
            }
          }
        }

        // Check nut jar proximity (NutJar.overlaps is more precise than squirrel's own check)
        if (this._nutJar && !this._nutJar.isCollected) {
          if (this._nutJar.overlaps(this._squirrel.x, this._squirrel.y)) {
            this._squirrel.onReachNut?.();
          }
        }

        // Celebration → complete after delay
        if (this._squirrel.isCelebrating) {
          this._endStateTimer += dt;
          if (this._endStateTimer >= 2.0) {
            this.completeLevel(this._calcScore());
          }
        }

        // Death → auto-reset to BUILD after short delay (items preserved)
        if (this._squirrel.isDead) {
          if (!this._showDeathFlash) {
            this._showDeathFlash  = true;
            this._deathFlashTimer = 0;
          }
          this._endStateTimer += dt;
          if (this._endStateTimer >= this._DEATH_DELAY) {
            this._autoResetAfterDeath();
          }
        }

        // Tap hint timer
        if (this._showTapHint) {
          this._tapHintTimer += dt;
          if (this._tapHintTimer >= this._TAP_HINT_DUR) {
            this._showTapHint = false;
          }
        }
      }

      this._squirrel.draw(ctx, this._squirrelRenderer);
    }

    // ── 6b. Particles (drawn on top of squirrel but under HUD) ──────────────
    this._particles.update(dt);
    this._particles.draw(ctx);

    // ── 7. Run button ────────────────────────────────────────────────────────
    if (this._runButton) {
      // Slide in the RESET button
      if (isRun) {
        this._resetSlideTimer = Math.min(this._resetSlideTimer + dt, this._RESET_SLIDE_DUR);
      }
      this._runButton.update(dt);
      this._runButton.draw(ctx, st, this._resetSlideTimer / this._RESET_SLIDE_DUR);
    }

    // ── 8. Toolbar (BUILD only) ──────────────────────────────────────────────
    if (isBuild && this._toolbar) {
      this._toolbar.draw(ctx, dt);
      this._tapToRunTimer += dt;
    }

    // ── 9. Confetti (LEVEL_COMPLETE) ─────────────────────────────────────────
    if (st === GameState.LEVEL_COMPLETE && this._confetti.length > 0) {
      this._confetti = this._confetti.filter((c) => {
        c.update(dt);
        if (c.life > 0) { c.draw(ctx); return true; }
        return false;
      });
      // Continuously spawn more confetti for 3 seconds
      if (this._endStateTimer < 3.0 && Math.random() < 0.4) {
        this._confetti.push(new Confetti(virtualSize.width, virtualSize.height));
      }
    }

    // ── 10. LEVEL_COMPLETE: timer for "Next Level" button ───────────────────
    if (st === GameState.LEVEL_COMPLETE) {
      this._endStateTimer += dt;
      if (!this._showNextBtn && this._endStateTimer >= this._COMPLETE_SHOW_DELAY) {
        this._showNextBtn = true;
      }
    }

    // ── 11. State-specific HUD overlays ──────────────────────────────────────
    switch (st) {
      case GameState.BUILD:          this._drawBuildHUD(ctx, virtualSize);             break;
      case GameState.RUN:            this._drawRunHUD(ctx, virtualSize);               break;
      case GameState.LEVEL_COMPLETE: this._drawLevelCompleteOverlay(ctx, virtualSize); break;
      case GameState.GAME_OVER:      this._drawGameOverOverlay(ctx, virtualSize);      break;
    }

    // ── 11b. Death flash overlay ──────────────────────────────────────────────
    if (this._showDeathFlash) {
      this._deathFlashTimer += dt;
      const flashProgress = this._deathFlashTimer / this._DEATH_FLASH_DUR;
      if (flashProgress < 1) {
        const alpha = Math.max(0, (1 - flashProgress) * 0.45);
        ctx.save();
        ctx.fillStyle = `rgba(220,30,30,${alpha})`;
        ctx.fillRect(0, 0, virtualSize.width, virtualSize.height);
        ctx.restore();

        // "Oh no!" text fades in then out
        if (flashProgress < 0.7) {
          const textAlpha = Math.min(flashProgress / 0.3, 1) * (1 - flashProgress / 0.7);
          ctx.save();
          ctx.globalAlpha   = textAlpha;
          ctx.font          = `bold ${Math.round(virtualSize.height * 0.09)}px system-ui, sans-serif`;
          ctx.textAlign     = 'center';
          ctx.textBaseline  = 'middle';
          ctx.strokeStyle   = '#5C0000';
          ctx.lineWidth     = 8;
          ctx.strokeText('Oh no!', virtualSize.width / 2, virtualSize.height * 0.38);
          ctx.fillStyle     = '#FFD0D0';
          ctx.fillText('Oh no!', virtualSize.width / 2, virtualSize.height * 0.38);
          ctx.restore();
        }
      } else {
        this._showDeathFlash = false;
      }
    }

    // ── 11c. Level banner (top of screen, fades after BUILD start) ─────────
    if (this._showBanner && (isBuild || isRun)) {
      if (isBuild) this._bannerTimer += dt;
      const fadeStart = this._BANNER_DUR * 0.6;
      const alpha = this._bannerTimer < fadeStart
        ? 1
        : Math.max(0, 1 - (this._bannerTimer - fadeStart) / (this._BANNER_DUR - fadeStart));
      if (alpha > 0) {
        this._drawLevelBanner(ctx, virtualSize, alpha);
      } else {
        this._showBanner = false;
      }
    }

    // ── 11d. TAP TO JUMP hint (first 2.5s of RUN) — subtle animated nudge ──
    if (isRun && this._showTapHint) {
      const elapsed = this._tapHintTimer;
      const alpha = elapsed < 0.4
        ? elapsed / 0.4
        : Math.max(0, 1 - (elapsed - this._TAP_HINT_DUR * 0.6) / (this._TAP_HINT_DUR * 0.4));
      if (alpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = alpha;
        const { width: vw, height: vh } = virtualSize;

        // Animated bounce arrow above the squirrel (or centred if no squirrel)
        const sx = this._squirrel ? this._squirrel.x : vw / 2;
        const sy = this._squirrel ? this._squirrel.y - 90 : vh * 0.45;
        // Gentle vertical bob
        const bob = Math.sin(this._tapHintTimer * 6) * 5;

        // Arrow + label badge
        const badgeW = 200;
        const badgeH = 44;
        const bx = Math.max(10, Math.min(vw - badgeW - 10, sx - badgeW / 2));
        const by = sy - badgeH / 2 + bob;

        this._panel(ctx, bx, by, badgeW, badgeH, 14, 'rgba(10,10,30,0.76)');
        ctx.strokeStyle = 'rgba(255,220,80,0.50)';
        ctx.lineWidth   = 1.5;
        _rrectPath(ctx, bx, by, badgeW, badgeH, 14);
        ctx.stroke();

        // Bouncing arrow
        ctx.fillStyle    = '#F4D03F';
        ctx.font         = `bold ${Math.round(vh * 0.034)}px system-ui, sans-serif`;
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('↑', bx + 28, by + badgeH / 2 + 1);

        // "Tap to jump" label
        ctx.fillStyle    = '#DDEEFF';
        ctx.font         = `${Math.round(vh * 0.026)}px system-ui, sans-serif`;
        ctx.textAlign    = 'left';
        ctx.fillText('Tap to jump', bx + 48, by + badgeH / 2 + 1);

        ctx.restore();
      }
    }

    // ── 12. Mute button (always visible except title) ─────────────────────
    this._audio.drawMuteButton(ctx);
  }

  // ─── Score calculation ────────────────────────────────────────────────────────

  /** Simple score: 100 base + bonus for unused items */
  _calcScore() {
    const levelDef = this._levelManager.currentLevel;
    if (!levelDef) return 100;
    const placed  = this._itemManager?.placed.length ?? 0;
    const parVal  = levelDef.par ?? 2;
    const bonus   = Math.max(0, (parVal - placed) * 50);
    return 100 + bonus;
  }

  // ─── HUD / Overlay drawing ────────────────────────────────────────────────────

  _drawBuildHUD(ctx, { width, height }) {
    const levelDef  = this._levelManager.currentLevel;
    const levelName = levelDef ? levelDef.name : `Level ${this._levelIndex + 1}`;
    const mobile    = this.isMobile;

    ctx.save();

    // Top-left level badge — hidden while the level banner is animating in
    if (!this._showBanner) {
      this._panel(ctx, 20, 20, 420, 64, 14, 'rgba(20,40,10,0.78)');
      ctx.fillStyle = '#F4D03F';
      ctx.fillRect(20, 20, 5, 64);
      ctx.fillStyle    = '#F4D03F';
      ctx.font         = `bold ${Math.round(height * 0.034)}px system-ui, sans-serif`;
      ctx.textAlign    = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`LEVEL ${this._levelIndex + 1}`, 38, 40);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font      = `${Math.round(height * 0.026)}px system-ui, sans-serif`;
      ctx.fillText(levelName, 38, 66);
    }

    if (!mobile) {
      // Desktop: hint text inside the bottom toolbar strip
      const hintY    = height - 22;
      const hintSize = Math.round(height * 0.022);

      ctx.fillStyle    = 'rgba(255,240,200,0.55)';
      ctx.font         = `${hintSize}px system-ui, sans-serif`;
      ctx.textAlign    = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('↕ drag to place', 28, hintY);

      ctx.textAlign    = 'right';
      // Keep hint text left of the run button area — stop before right edge
      ctx.fillText('tap placed item to rotate / remove ↩', width - 28, hintY);
    } else {
      // Mobile: single compact hint near the bottom-left (away from right toolbar)
      const hintY    = height - 28;
      const hintSize = Math.round(height * 0.024);

      ctx.fillStyle    = 'rgba(255,240,200,0.60)';
      ctx.font         = `${hintSize}px system-ui, sans-serif`;
      ctx.textAlign    = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('↕ drag to place  •  tap item to edit', 20, hintY);
    }

    // ── "Tap anywhere to run" badge ──────────────────────────────────────────
    // Fades in after 1 s (so it doesn't compete with the level banner).
    // Breathes in/out continuously so the eye is drawn to it.
    const t         = this._tapToRunTimer;
    const FADE_IN_S = 1.0;   // start fading in after 1 s
    const FADE_DUR  = 0.5;   // fade-in duration

    // Clamp to 0–1 fade-in envelope
    const fadeIn    = Math.min(Math.max((t - FADE_IN_S) / FADE_DUR, 0), 1);
    if (fadeIn > 0) {
      // Gentle breathing: alpha oscillates between 0.55 and 1.0
      const breath = 0.55 + 0.45 * (Math.sin(t * 2.2) * 0.5 + 0.5);
      const alpha  = fadeIn * breath;

      const cx     = mobile ? (width - 160) / 2 : width / 2;
      const cy     = height / 2 + 200;
      const badgeW = 420;
      const badgeH = 62;
      const badgeR = 18;
      const bx     = cx - badgeW / 2;
      const by     = cy - badgeH / 2;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Soft drop-shadow
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      _rrectPath(ctx, bx + 3, by + 5, badgeW, badgeH, badgeR);
      ctx.fill();

      // Badge background
      this._panel(ctx, bx, by, badgeW, badgeH, badgeR, 'rgba(10,30,10,0.82)');

      // Gold border — brightness pulses with the breath
      ctx.strokeStyle = `rgba(255,210,50,${0.4 + 0.35 * breath})`;
      ctx.lineWidth   = 2;
      _rrectPath(ctx, bx, by, badgeW, badgeH, badgeR);
      ctx.stroke();

      // Triangle play icon
      const iconX = bx + 30;
      const iconY = cy;
      const iconS = 14;
      ctx.fillStyle = '#F4D03F';
      ctx.beginPath();
      ctx.moveTo(iconX,          iconY - iconS);
      ctx.lineTo(iconX + iconS * 1.6, iconY);
      ctx.lineTo(iconX,          iconY + iconS);
      ctx.closePath();
      ctx.fill();

      // Label
      ctx.fillStyle    = '#DDEEFF';
      ctx.font         = `bold ${Math.round(height * 0.034)}px system-ui, sans-serif`;
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Tap anywhere to run!', cx + 14, cy + 1);

      ctx.restore();
    }

    ctx.restore();
  }

  _drawRunHUD(ctx, { width, height }) {
    ctx.save();

    // Score pill — top LEFT (RunButton owns top-right)
    this._panel(ctx, 20, 20, 250, 62, 14, 'rgba(20,40,10,0.72)');
    ctx.fillStyle    = '#F4D03F';
    ctx.font         = `bold ${Math.round(height * 0.038)}px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⭐ ${this._score}`, 145, 51);

    // ── Control hint chips — two small pill badges side-by-side at bottom ──
    // Each chip: [icon] label
    const chipY  = height - 48;
    const chipH  = 44;
    const chipR  = 14;
    const iconSz = Math.round(height * 0.030);
    const lblSz  = Math.round(height * 0.026);

    // Left chip: TAP → JUMP
    const chipL_W = 210;
    const chipL_X = width / 2 - chipL_W - 10;
    this._panel(ctx, chipL_X, chipY - chipH / 2, chipL_W, chipH, chipR, 'rgba(10,30,10,0.72)');
    // Icon circle
    ctx.beginPath();
    ctx.arc(chipL_X + 26, chipY, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,220,80,0.20)';
    ctx.fill();
    ctx.strokeStyle = '#F4D03F';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle    = '#F4D03F';
    ctx.font         = `bold ${iconSz}px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('↑', chipL_X + 26, chipY + 1);
    // Label
    ctx.fillStyle    = 'rgba(220,255,220,0.88)';
    ctx.font         = `${lblSz}px system-ui, sans-serif`;
    ctx.textAlign    = 'left';
    ctx.fillText('Tap to jump', chipL_X + 48, chipY + 1);

    // Right chip: DOUBLE TAP → FLIP
    const chipR_W = 260;
    const chipR_X = width / 2 + 10;
    this._panel(ctx, chipR_X, chipY - chipH / 2, chipR_W, chipH, chipR, 'rgba(10,30,10,0.72)');
    // Icon circle
    ctx.beginPath();
    ctx.arc(chipR_X + 26, chipY, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(100,200,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = '#AED6F1';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle    = '#AED6F1';
    ctx.font         = `bold ${iconSz}px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('↔', chipR_X + 26, chipY + 1);
    // Label
    ctx.fillStyle    = 'rgba(220,255,220,0.88)';
    ctx.font         = `${lblSz}px system-ui, sans-serif`;
    ctx.textAlign    = 'left';
    ctx.fillText('Double-tap to flip', chipR_X + 48, chipY + 1);

    ctx.restore();
  }

  _drawLevelCompleteOverlay(ctx, { width, height }) {
    const cx = width / 2;
    const cy = height * 0.42;

    ctx.save();

    // Main banner
    this._panel(ctx, cx - 520, cy - 120, 1040, 240, 28, 'rgba(10,50,10,0.88)');

    ctx.font         = `bold ${Math.round(height * 0.088)}px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle  = '#2D6A2D';
    ctx.lineWidth    = 6;
    ctx.strokeText('LEVEL COMPLETE! 🎉', cx, cy - 34);
    ctx.fillStyle    = '#F4D03F';
    ctx.fillText('LEVEL COMPLETE! 🎉', cx, cy - 34);

    ctx.fillStyle    = '#ABEBC6';
    ctx.font         = `${Math.round(height * 0.042)}px system-ui, sans-serif`;
    ctx.fillText(`Score: ${this._score}`, cx, cy + 50);

    // "Next Level" button (appears after delay)
    if (this._showNextBtn) {
      const isLast = this._levelManager.isLastLevel;
      const label  = isLast ? 'Finish! 🏆' : 'Next Level →';
      this._drawActionButton(ctx, cx, cy + 128, label, '#27AE60', '#2ECC71');
    } else {
      // Countdown dots
      const progress = Math.min(this._endStateTimer / this._COMPLETE_SHOW_DELAY, 1);
      ctx.fillStyle   = 'rgba(255,255,255,0.25)';
      ctx.font        = `${Math.round(height * 0.028)}px system-ui, sans-serif`;
      ctx.fillText('Get ready…', cx, cy + 128);
    }

    ctx.restore();
  }

  _drawGameOverOverlay(ctx, { width, height }) {
    const cx = width / 2;
    const cy = height * 0.42;

    ctx.save();

    this._panel(ctx, cx - 480, cy - 130, 960, 280, 28, 'rgba(10,40,60,0.90)');

    ctx.font         = `bold ${Math.round(height * 0.088)}px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle  = '#1A4C7A';
    ctx.lineWidth    = 6;
    ctx.strokeText('Congratulations! 🏆', cx, cy - 44);
    ctx.fillStyle    = '#F4D03F';
    ctx.fillText('Congratulations! 🏆', cx, cy - 44);

    ctx.fillStyle    = '#AED6F1';
    ctx.font         = `${Math.round(height * 0.040)}px system-ui, sans-serif`;
    ctx.fillText(`All levels complete!  Total: ${this._score} pts`, cx, cy + 28);

    this._drawActionButton(ctx, cx, cy + 120, 'Play Again 🐿', '#8E44AD', '#9B59B6');

    ctx.restore();
  }

  /**
   * Draw a wide action button centred at (cx, cy).
   */
  _drawActionButton(ctx, cx, cy, label, bg, bgHL) {
    const bw = 380, bh = 72, br = 18;
    const bx = cx - bw / 2;
    const by = cy - bh / 2;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    _rrectPath(ctx, bx + 3, by + 6, bw, bh, br);
    ctx.fill();

    // Body
    ctx.fillStyle = bg;
    _rrectPath(ctx, bx, by, bw, bh, br);
    ctx.fill();

    // Highlight
    ctx.fillStyle = bgHL;
    _rrectPath(ctx, bx + 5, by + 5, bw - 10, bh * 0.45, br - 2);
    ctx.fill();

    // Label
    ctx.fillStyle    = '#FFFFFF';
    ctx.font         = `bold 32px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor  = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur   = 4;
    ctx.fillText(label, cx, cy + 2);
    ctx.shadowBlur   = 0;
  }

  // ─── Level banner ────────────────────────────────────────────────────────────
  //
  // The banner is the sole level name display during BUILD.  It slides in from
  // the top, stays for ~1.5 s, then fades out.  Once it's gone the smaller
  // top-left badge (drawn in _drawBuildHUD) takes over.

  _drawLevelBanner(ctx, { width, height }, alpha) {
    const levelDef  = this._levelManager.currentLevel;
    const levelName = levelDef ? levelDef.name : `Level ${this._levelIndex + 1}`;
    const cx = width / 2;

    // ── Animation curves ──────────────────────────────────────────────────────
    // 0 → 0.35s : slide in from top (-100 → 0)
    // 0.35 → 1.5s: hold at top (y = 0)
    // 1.5 → 2.5s : fade out (handled by alpha param from caller)
    const slideIn = Math.min(this._bannerTimer / 0.35, 1);
    // Ease-out cubic
    const ease    = 1 - Math.pow(1 - slideIn, 3);
    const slideY  = (1 - ease) * -100;

    // Target y for the banner centre when fully in
    const cy = 60;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(0, slideY);

    // ── Banner panel ──────────────────────────────────────────────────────────
    const bw = 700;
    const bh = 78;
    const bx = cx - bw / 2;
    const by = cy - bh / 2;

    // Drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    _rrectPath(ctx, bx + 4, by + 6, bw, bh, 22);
    ctx.fill();

    // Main panel
    this._panel(ctx, bx, by, bw, bh, 22, 'rgba(12,50,12,0.92)');

    // Gold border
    ctx.strokeStyle = 'rgba(255,210,50,0.65)';
    ctx.lineWidth   = 2.5;
    _rrectPath(ctx, bx, by, bw, bh, 22);
    ctx.stroke();

    // Left gold accent bar
    ctx.fillStyle = '#F4D03F';
    _rrectPath(ctx, bx, by, 6, bh, 3);
    ctx.fill();

    // ── "LEVEL N" label ───────────────────────────────────────────────────────
    const lvFontSize = Math.round(height * 0.044);
    ctx.fillStyle    = '#F4D03F';
    ctx.font         = `bold ${lvFontSize}px system-ui, sans-serif`;
    ctx.textAlign    = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`LEVEL ${this._levelIndex + 1}`, bx + 26, cy - 8);

    // ── Level name (smaller, below level number) ──────────────────────────────
    ctx.fillStyle    = 'rgba(255,255,255,0.88)';
    ctx.font         = `${Math.round(height * 0.030)}px system-ui, sans-serif`;
    ctx.fillText(levelName, bx + 26, cy + 20);

    // ── Decorative squirrel emoji on the right ────────────────────────────────
    ctx.font         = `${Math.round(height * 0.056)}px system-ui, sans-serif`;
    ctx.textAlign    = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('🐿', bx + bw - 22, cy + 2);

    ctx.restore();
  }

  // ─── Utility ──────────────────────────────────────────────────────────────────

  /** Draw a filled rounded rectangle. */
  _panel(ctx, x, y, w, h, r, color) {
    r = Math.min(r, w / 2, h / 2);
    ctx.fillStyle = color;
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
    ctx.fill();
  }
}

// ─── Module-level rounded rect path helper (used by _drawActionButton) ────────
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
