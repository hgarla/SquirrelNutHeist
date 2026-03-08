/**
 * main.js — Entry point for Squirrel Nut Heist
 *
 * Responsibilities:
 *  1. Set up the canvas with virtual-resolution scaling + letterboxing
 *  2. Handle window resize (debounced)
 *  3. Drive the requestAnimationFrame game loop with capped delta time
 *  4. Wire up InputHandler → GameManager
 *  5. Signal the YouTube Playables SDK at the right lifecycle moments
 */

// Install window.ytgame stub in dev/preview.
// Remove this import when the real YouTube Playables SDK is injected by the platform.
import './ytgame-stub.js';

import { BackgroundRenderer }      from './BackgroundRenderer.js';
import { GameManager, GameState }  from './GameManager.js';
import { InputHandler }            from './InputHandler.js';
import { getAudioManager }         from './AudioManager.js';
import { updateScreenShake }       from './screenShake.js';

// Initialise the audio singleton early so the YouTube SDK hooks are in place.
const audio = getAudioManager();

// ─── Virtual resolution ────────────────────────────────────────────────────────
// The game is authored at this size; everything scales to fit the viewport.
const VIRTUAL_W = 1920;
const VIRTUAL_H = 1080;

// ─── Canvas setup ─────────────────────────────────────────────────────────────

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game-canvas'));
const ctx       = canvas.getContext('2d');

/**
 * Viewport state — updated by resize().
 * Describes how the virtual canvas maps onto the CSS/physical canvas.
 *
 * @type {{
 *   cssW: number, cssH: number,       // CSS pixel size of the canvas element
 *   scale: number,                    // virtual → CSS pixel multiplier
 *   offsetX: number, offsetY: number, // letterbox offsets (CSS px) inside canvas element
 *   dpr: number                       // device pixel ratio
 * }}
 */
let viewport = { cssW: 0, cssH: 0, scale: 1, offsetX: 0, offsetY: 0, dpr: 1 };

/**
 * Convert CSS-pixel coordinates (relative to the canvas element's top-left)
 * into virtual game coordinates.
 *
 * @param {number} cx — CSS pixels from canvas left
 * @param {number} cy — CSS pixels from canvas top
 * @returns {{ x: number, y: number }}
 */
function toVirtual(cx, cy) {
  // In cover mode, offsetX/offsetY are negative (virtual rect larger than viewport),
  // so the formula still works correctly — it maps any screen position to virtual coords.
  return {
    x: (cx - viewport.offsetX) / viewport.scale,
    y: (cy - viewport.offsetY) / viewport.scale,
  };
}

/** Recalculate canvas size & letterboxing for the current window dimensions. */
function resize() {
  const dpr  = window.devicePixelRatio || 1;
  const winW = window.innerWidth;
  const winH = window.innerHeight;

  const isMobile = winW <= 900;

  // ── Mobile layout: the right-side toolbar takes a fixed fraction of the
  // virtual canvas width (MV_W = 260 out of 1920).  We scale so the full
  // 1920-wide virtual canvas fits — game content naturally lives in the left
  // portion and the toolbar panel occupies the right portion.  Because we
  // scale to fit the full virtual width into the full window width, there is
  // no overlap: the toolbar fraction of the screen equals the toolbar fraction
  // of the virtual canvas.
  //
  // ── Desktop (contain) mode: scale so the full 1920×1080 virtual rect is
  // always visible with no clipping.  Letterbox bars fill any leftover space.

  const scaleX = winW / VIRTUAL_W;
  const scaleY = winH / VIRTUAL_H;
  const scale  = isMobile
    ? scaleX                          // stretch full width on mobile (toolbar shares canvas)
    : Math.min(scaleX, scaleY);       // contain on desktop — nothing cropped

  const cssW = Math.round(VIRTUAL_W * scale);
  const cssH = Math.round(VIRTUAL_H * scale);

  // Centre the virtual rect within the canvas element (which fills the viewport).
  const canvasCssW = winW;
  const canvasCssH = winH;
  const offsetX = isMobile ? 0 : Math.round((canvasCssW - cssW) / 2);
  const offsetY = isMobile ? Math.round((canvasCssH - cssH) / 2) : Math.round((canvasCssH - cssH) / 2);

  // Physical pixel size of the canvas — drives crispness on high-DPI displays
  canvas.width  = Math.round(canvasCssW * dpr);
  canvas.height = Math.round(canvasCssH * dpr);

  // CSS size keeps the element filling the viewport
  canvas.style.width  = `${canvasCssW}px`;
  canvas.style.height = `${canvasCssH}px`;

  // Scale context so we can draw in virtual coords directly.
  ctx.setTransform(
    dpr * scale, 0,
    0, dpr * scale,
    dpr * offsetX, dpr * offsetY
  );

  viewport = { cssW, cssH, scale, offsetX, offsetY, dpr };

  // Notify toolbar of the new viewport so it can switch layout modes.
  if (gameManager?.toolbar) {
    gameManager.toolbar.setViewport(winW, winH);
  }
  // Store viewport dimensions so GameManager can query mobile mode for HUD.
  gameManager?.setViewportSize(winW, winH);

  console.log(
    `[resize] window=${winW}×${winH}  dpr=${dpr}  mobile=${isMobile}  ` +
    `game=${cssW}×${cssH}  bars=(${offsetX}px L/R, ${offsetY}px T/B)`
  );
}

// Debounce resize so we don't thrash during window dragging
let _resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(resize, 100);
});

// ─── Subsystem init ───────────────────────────────────────────────────────────

// BackgroundRenderer is stateless (pre-computed random shapes) and is shared
// with GameManager so it can call draw() each frame.
const backgroundRenderer = new BackgroundRenderer();

// InputHandler must be created before GameManager so we can pass it in.
// GameManager uses it to wire Toolbar and RunButton each level load.
const viewportAdapter = { toVirtual };
const inputHandler = new InputHandler(canvas, viewportAdapter);

const gameManager = new GameManager(backgroundRenderer, inputHandler, undefined, audio);

// ─── Input → Game action routing ─────────────────────────────────────────────
//
// Tap behaviour depends on game state:
//   TITLE          → start game (go to BUILD)
//   BUILD          → try item handle (rotate/remove) → try select placed item
//                    RunButton + Toolbar self-subscribe to 'tap'/'drag*' internally.
//   RUN            → jump squirrel (RunButton handles its own RESET tap)
//   LEVEL_COMPLETE → next level (go to BUILD)
//   GAME_OVER      → retry (go to BUILD)

inputHandler.on('tap', ({ x, y }) => {
  // Unlock AudioContext on first user interaction (required by browser policy)
  audio.unlock();

  // Mute button — handled globally regardless of game state
  if (audio.hitTestMuteButton(x, y)) {
    audio.toggleMute();
    return;
  }

  const st = gameManager.state;

  if (st === GameState.TITLE) {
    gameManager.startGame();
    return;
  }

  if (st === GameState.BUILD) {
    const im = gameManager.itemManager;
    const tb = gameManager.toolbar;

    // RunButton gets first priority — it sits in the top-right and on mobile
    // its area overlaps the toolbar panel region.  Check it before toolbar.
    const rb = gameManager.runButton;
    if (rb?._hitTest(x, y)) {
      rb._triggerPress();
      return;
    }

    // Toolbar panel absorbs taps (Toolbar manages drag-from-slot itself).
    if (tb?.hitTest(x, y)) return;

    // Item interaction.
    if (im) {
      // 1. Try activating a handle (rotate / remove) on the selected item.
      const handle = im.tryHandleAt(x, y);
      if (handle === 'rotate') { gameManager.rotateSelectedItem(); return; }
      if (handle === 'remove') { gameManager.removeSelectedItem(); return; }

      // 2. Try selecting a placed item at this position.
      const hit = im.trySelect(x, y);
      if (hit) return;  // item is now selected, consume the tap

      // 3. If an item is currently selected, deselect it.
      //    Otherwise treat the tap as "tap anywhere to run".
      if (im.selectedItem) {
        im.deselect();
        return;
      }
    }

    // 4. Tap on empty canvas with nothing selected → launch simulation.
    gameManager.launchSimulation();
    return;
  }

  if (st === GameState.RUN) {
    gameManager.jumpSquirrel();
    // Register an undo callback so the double-tap handler can cancel this jump
    // if a second finger-down arrives within the double-tap window.
    inputHandler._cancelLastTap = () => {
      gameManager.cancelLastJump();
    };
    return;
  }


  if (st === GameState.LEVEL_COMPLETE) {
    gameManager.nextLevel();   // respects _showNextBtn guard
    return;
  }

  if (st === GameState.GAME_OVER) {
    gameManager.retry();       // Play Again → back to level 1
    return;
  }
});

// Double-tap → flip squirrel direction (only in RUN state)
inputHandler.on('doubleTap', () => {
  if (gameManager.state === GameState.RUN) {
    gameManager.flipSquirrelDirection();
  }
});

// ─── Keyboard shortcuts (dev / desktop convenience) ───────────────────────────
//
//   Space  — launch simulation (BUILD) OR jump (RUN)
//   R      — retry / reset to BUILD
//   T      — return to title
//   D      — toggle squirrel debug AABB

window.addEventListener('keydown', (e) => {
  // Unlock AudioContext on first keypress
  audio.unlock();

  switch (e.code) {
    case 'Space': {
      e.preventDefault();
      const st = gameManager.state;
      if (st === GameState.TITLE) {
        gameManager.startGame();
      } else if (st === GameState.BUILD) {
        gameManager.launchSimulation();
      } else if (st === GameState.RUN) {
        gameManager.jumpSquirrel();
      } else if (st === GameState.LEVEL_COMPLETE) {
        gameManager.nextLevel();
      } else if (st === GameState.GAME_OVER) {
        gameManager.retry();
      }
      break;
    }
    case 'KeyR':
      if (gameManager.state === GameState.RUN) gameManager.resetToEdit();
      else if (gameManager.state === GameState.GAME_OVER) gameManager.retry();
      break;
    case 'KeyT':
      if (gameManager.state === GameState.LEVEL_COMPLETE ||
          gameManager.state === GameState.GAME_OVER) {
        gameManager.returnToTitle();
      }
      break;
    case 'KeyD':
      gameManager.squirrel?.toggleDebug();
      break;
    case 'KeyF':
      if (gameManager.state === GameState.RUN) {
        gameManager.flipSquirrelDirection();
      }
      break;
  }
});

// ─── YouTube Playables SDK integration ────────────────────────────────────────

// Register pause / resume handlers so the game loop can be gated
let _isPaused = false;

window.ytgame?.system.onPause(() => {
  console.log('[ytgame] paused by platform');
  _isPaused = true;
  audio.onYTPause();
});

window.ytgame?.system.onResume(() => {
  console.log('[ytgame] resumed by platform');
  _isPaused = false;
  // Restart the loop timestamp on resume to prevent a massive dt spike
  _lastTimestamp = null;
  audio.onYTResume();
});

/**
 * Paint the letterbox regions (outside the virtual game rect) each frame so
 * they blend seamlessly with the game background rather than showing as hard
 * black or coloured bars.
 *
 * The game's sky runs top→ground (y 0→830 in virtual coords) as a gradient
 * from #5EC5F5 (top) through #87D9F8 (mid) to #C8EEFA (horizon), then the
 * ground is a near-black (#0A0604) at the very bottom.  We replicate those
 * colours in the bar regions so the eye can't find a hard edge.
 */
function clearLetterbox() {
  const { dpr, offsetX, offsetY, cssW, cssH } = viewport;
  const physW = canvas.width;
  const physH = canvas.height;

  // Nothing to paint if the game rect fills the canvas exactly.
  if (offsetX <= 0 && offsetY <= 0) return;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // ── Left / Right bars (landscape window narrower than 16:9) ──────────────
  if (offsetX > 0) {
    const leftW  = Math.ceil(offsetX * dpr);
    const rightX = Math.floor((offsetX + cssW) * dpr);
    const rightW = physW - rightX;

    // Vertical gradient matching the sky→ground colours used by BackgroundRenderer
    const grad = ctx.createLinearGradient(0, 0, 0, physH);
    // Sky top (maps to virtual y=0)
    grad.addColorStop(0,    '#5EC5F5');
    // Sky mid (virtual y ≈ 595, which is 55% of 1080)
    grad.addColorStop(0.55 * (cssH * dpr / physH), '#87D9F8');
    // Sky horizon / grass top (virtual y = 830 → 76.8% of 1080)
    const groundFrac = Math.min(1, ((offsetY * dpr) + (830 / VIRTUAL_H) * (cssH * dpr)) / physH);
    grad.addColorStop(Math.min(groundFrac, 0.98), '#4CD44A');
    // Below ground → near-black dirt
    grad.addColorStop(1, '#0A0604');

    ctx.fillStyle = grad;
    if (leftW > 0)  ctx.fillRect(0,      0, leftW,  physH);
    if (rightW > 0) ctx.fillRect(rightX, 0, rightW, physH);
  }

  // ── Top / Bottom bars (portrait window taller than 16:9) ─────────────────
  if (offsetY > 0) {
    const topH    = Math.ceil(offsetY * dpr);
    const bottomY = Math.floor((offsetY + cssH) * dpr);
    const bottomH = physH - bottomY;

    // Top bar — sky top colour
    ctx.fillStyle = '#5EC5F5';
    if (topH > 0)    ctx.fillRect(0, 0,       physW, topH);
    // Bottom bar — near-black dirt colour
    ctx.fillStyle = '#0A0604';
    if (bottomH > 0) ctx.fillRect(0, bottomY, physW, bottomH);
  }

  ctx.restore();
}

// ─── Game loop ────────────────────────────────────────────────────────────────

/** Maximum dt cap — prevents enormous physics steps after tab pause. */
const MAX_DT = 1 / 20; // 50 ms

let _lastTimestamp = null;
let _firstFrame    = true;

/**
 * Main loop tick.
 * @param {DOMHighResTimeStamp} timestamp
 */
function tick(timestamp) {
  requestAnimationFrame(tick);

  if (_isPaused) return;

  // Compute delta time (seconds), capped to prevent spiral-of-death
  const dt = _lastTimestamp === null
    ? 0
    : Math.min((timestamp - _lastTimestamp) / 1000, MAX_DT);
  _lastTimestamp = timestamp;

  // ── Render ──────────────────────────────────────────────────────────────────
  clearLetterbox();

  // Screen shake — apply a small random offset transform then restore
  const shake = updateScreenShake(dt);
  const hasShake = shake.x !== 0 || shake.y !== 0;
  if (hasShake) {
    ctx.save();
    ctx.translate(shake.x, shake.y);
  }

  gameManager.update(dt, ctx, { width: VIRTUAL_W, height: VIRTUAL_H });

  if (hasShake) {
    ctx.restore();
  }

  // ── SDK lifecycle signals ───────────────────────────────────────────────────
  if (_firstFrame) {
    _firstFrame = false;
    window.ytgame?.game.firstFrameReady();
  }
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

resize();              // Layout before first frame
requestAnimationFrame(tick);

// Signal to YouTube that the game is fully interactive.
// In a real game this fires after assets finish loading.
window.ytgame?.game.gameReady();

console.log('[main] Squirrel Nut Heist initialised. State:', gameManager.state);
