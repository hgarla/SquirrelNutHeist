/**
 * RunButton.js
 *
 * A large, prominent action button in the top-right corner:
 *
 *   BUILD phase → green "RUN!" button  → tapping calls gameManager.launchSimulation()
 *   RUN phase   → red   "RESET" button → tapping calls gameManager.resetToEdit()
 *
 * The button is drawn in virtual coords and hit-tested by the InputHandler.
 * It sits above the toolbar so it's never obscured.
 */

// ─── Geometry (virtual px) ────────────────────────────────────────────────────
const BTN_W  = 180;
const BTN_H  = 70;
const BTN_X  = 1920 - BTN_W - 24;  // right-aligned with margin
const BTN_Y  = 24;
const RADIUS = 18;

// ─── Palette ──────────────────────────────────────────────────────────────────
const C_RUN = {
  bg:       '#27AE60',
  bgHL:     '#2ECC71',
  bgDark:   '#1A8A48',
  border:   '#1A5C32',
  text:     '#FFFFFF',
  shadow:   'rgba(0,0,0,0.35)',
};

const C_RESET = {
  bg:       '#C0392B',
  bgHL:     '#E74C3C',
  bgDark:   '#922B21',
  border:   '#6E1E18',
  text:     '#FFFFFF',
  shadow:   'rgba(0,0,0,0.35)',
};

export class RunButton {
  /**
   * @param {import('./GameManager.js').GameManager}  gameManager
   * @param {import('./InputHandler.js').InputHandler} inputHandler
   */
  constructor(gameManager, inputHandler) {
    this._gm    = gameManager;
    this._input = inputHandler;

    /** Animation: 0 = rest, 1 = fully pressed */
    this._pressAnim = 0;
    this._pressing  = false;

    this._onTap = ({ x, y }) => {
      if (!this._hitTest(x, y)) return;
      this._triggerPress();
    };

    this._input.on('tap', this._onTap);
  }

  destroy() {
    this._input.off('tap', this._onTap);
  }

  // ─── Update ───────────────────────────────────────────────────────────────

  update(dt) {
    if (this._pressAnim > 0) {
      this._pressAnim = Math.max(0, this._pressAnim - dt * 8);
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  /**
   * Draw the button.  Call after terrain + squirrel, before toolbar.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string}  gameState
   * @param {number}  [slideProgress] — 0 to 1 for RESET button slide-in
   */
  draw(ctx, gameState, slideProgress = 1) {
    // Only show during BUILD and RUN phases
    if (gameState !== 'BUILD' && gameState !== 'RUN') return;

    const isRun   = gameState === 'BUILD';  // shows RUN button during BUILD
    const palette = isRun ? C_RUN : C_RESET;
    const label   = isRun ? 'RUN!' : 'RESET';

    const press  = this._pressAnim;
    const pressY = press * 4;

    // Slide-in: RESET button slides from right (off-screen) when RUN starts
    // RUN button is always at full position; RESET slides in from the right
    const slideOffset = isRun ? 0 : (1 - _easeOut(slideProgress)) * (BTN_W + 40);

    ctx.save();
    ctx.translate(slideOffset, 0);

    // Drop shadow
    ctx.fillStyle = palette.shadow;
    _rrect(ctx, BTN_X + 3, BTN_Y + pressY + 6, BTN_W, BTN_H, RADIUS);
    ctx.fill();

    // Button body
    ctx.fillStyle = palette.bg;
    _rrect(ctx, BTN_X, BTN_Y + pressY, BTN_W, BTN_H, RADIUS);
    ctx.fill();

    // Highlight strip (top)
    ctx.fillStyle = palette.bgHL;
    _rrect(ctx, BTN_X + 4, BTN_Y + pressY + 4, BTN_W - 8, BTN_H * 0.45, RADIUS - 2);
    ctx.fill();

    // Dark bottom edge
    ctx.fillStyle = palette.bgDark;
    _rrect(ctx, BTN_X + 4, BTN_Y + pressY + BTN_H - 12, BTN_W - 8, 12, 4);
    ctx.fill();

    // Border
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 3;
    _rrect(ctx, BTN_X, BTN_Y + pressY, BTN_W, BTN_H, RADIUS);
    ctx.stroke();

    // Label
    ctx.fillStyle    = palette.text;
    ctx.font         = `bold ${isRun ? 34 : 28}px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor  = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur   = 4;
    ctx.fillText(label, BTN_X + BTN_W / 2, BTN_Y + pressY + BTN_H / 2 + 1);
    ctx.shadowBlur   = 0;

    // Pulse ring when in BUILD (draw-attention hint)
    if (isRun) {
      const pulse = (Math.sin(Date.now() * 0.003) * 0.5 + 0.5) * 0.35;
      ctx.strokeStyle = `rgba(80,240,120,${pulse})`;
      ctx.lineWidth   = 5;
      _rrect(ctx, BTN_X - 5, BTN_Y - 5, BTN_W + 10, BTN_H + 10, RADIUS + 5);
      ctx.stroke();
    }

    ctx.restore();
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  _hitTest(wx, wy) {
    return wx >= BTN_X && wx <= BTN_X + BTN_W &&
           wy >= BTN_Y && wy <= BTN_Y + BTN_H;
  }

  _triggerPress() {
    this._pressAnim = 1;
    const st = this._gm.state;
    if (st === 'BUILD') {
      this._gm.launchSimulation();
    } else if (st === 'RUN') {
      this._gm.resetToEdit();
    }
  }

  /** Returns the button AABB for external hit-testing. */
  get bounds() {
    return { x: BTN_X, y: BTN_Y, width: BTN_W, height: BTN_H };
  }
}

// ── Utility ──────────────────────────────────────────────────────────────────

function _easeOut(t) {
  return 1 - Math.pow(1 - Math.min(t, 1), 3);
}

function _rrect(ctx, x, y, w, h, r) {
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
