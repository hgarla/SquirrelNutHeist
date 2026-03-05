/**
 * TitleScreen.js
 *
 * Draws the full TITLE phase overlay:
 *   • Game title "SQUIRREL NUT HEIST" in bold cartoon letters (canvas-drawn)
 *   • Subtitle "The Great Obstacle Challenge!"
 *   • A squirrel that runs across the screen from left to right, looping
 *   • Pulsing "Tap to Play" prompt at the bottom
 *
 * The background (backyard scene) is drawn by BackgroundRenderer before
 * TitleScreen.draw() is called, so we only paint the overlay + animations.
 *
 * All drawing is in virtual coords (1920 × 1080).
 */

import { SquirrelRenderer, SquirrelAnim } from './SquirrelRenderer.js';

// ─── Layout constants ─────────────────────────────────────────────────────────
const VW = 1920;
const VH = 1080;

// Title block — centred horizontally, upper-third vertically
const TITLE_CY   = VH * 0.30;  // centre y of the title text
const TITLE_SIZE = 118;         // font size (px, virtual)

// Subtitle
const SUB_CY   = TITLE_CY + 90;
const SUB_SIZE = 44;

// "Tap to Play" prompt
const PROMPT_CY = VH * 0.82;
const PROMPT_SIZE = 52;

// Running squirrel
const SQUIRREL_Y   = 880;   // foot y (sits on ground level ~830 + scale adjust)
const SQUIRREL_SPD = 420;   // px/s
const SQUIRREL_SCALE = 1.8; // larger than in-game for visibility

export class TitleScreen {
  constructor() {
    this._renderer = new SquirrelRenderer();

    /** Running squirrel x position (starts off left edge) */
    this._sqX = -120;

    /** Running animation timer */
    this._sqT = 0;

    /** Global animation timer */
    this._t = 0;

    /** Whether to draw the title panel at all (always true here) */
    this._visible = true;
  }

  /**
   * Update animation state.
   * @param {number} dt — delta time in seconds
   */
  update(dt) {
    this._t    += dt;
    this._sqT  += dt;

    // Advance squirrel position; loop when it exits the right edge
    this._sqX  += SQUIRREL_SPD * dt;
    if (this._sqX > VW + 160) {
      this._sqX = -160;
    }
  }

  /**
   * Draw the title screen overlay (call after BackgroundRenderer.draw).
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    const t = this._t;

    // ── Semi-transparent dark panel behind text ──────────────────────────────
    ctx.save();
    const panelW = 1160;
    const panelH = 260;
    const panelX = (VW - panelW) / 2;
    const panelY = TITLE_CY - 90;

    // Warm brownish overlay
    ctx.fillStyle = 'rgba(18, 32, 8, 0.78)';
    _rrect(ctx, panelX, panelY, panelW, panelH, 32);
    ctx.fill();

    // Golden border
    ctx.strokeStyle = 'rgba(255,200,60,0.55)';
    ctx.lineWidth   = 3;
    ctx.stroke();
    ctx.restore();

    // ── Title letters ─────────────────────────────────────────────────────────
    const cx = VW / 2;
    this._drawTitle(ctx, cx, TITLE_CY);

    // ── Subtitle ──────────────────────────────────────────────────────────────
    this._drawSubtitle(ctx, cx, SUB_CY, t);

    // ── Running squirrel ──────────────────────────────────────────────────────
    this._drawRunningSquirrel(ctx);

    // ── "Tap to Play" prompt ──────────────────────────────────────────────────
    this._drawPrompt(ctx, cx, PROMPT_CY, t);
  }

  // ─── Private drawing helpers ─────────────────────────────────────────────────

  _drawTitle(ctx, cx, cy) {
    const text = 'SQUIRREL NUT HEIST';

    ctx.save();

    // Drop shadow
    ctx.font         = `bold ${TITLE_SIZE}px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';

    ctx.shadowColor  = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur   = 0;
    ctx.shadowOffsetX = 5;
    ctx.shadowOffsetY = 7;

    // Dark outline strokes — layer several for cartoon thickness
    ctx.strokeStyle  = '#3B1F08';
    ctx.lineWidth    = 14;
    ctx.lineJoin     = 'round';
    ctx.strokeText(text, cx, cy);

    // Mid-shadow stroke
    ctx.strokeStyle  = '#6B3A1A';
    ctx.lineWidth    = 8;
    ctx.strokeText(text, cx, cy);

    ctx.shadowColor  = 'transparent';
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // Main fill — warm golden gradient
    const grd = ctx.createLinearGradient(cx, cy - TITLE_SIZE * 0.5, cx, cy + TITLE_SIZE * 0.5);
    grd.addColorStop(0.00, '#FFF176');
    grd.addColorStop(0.35, '#FFD54F');
    grd.addColorStop(0.65, '#FFA000');
    grd.addColorStop(1.00, '#E65100');
    ctx.fillStyle = grd;
    ctx.fillText(text, cx, cy);

    // Bright highlight on top edge
    const grd2 = ctx.createLinearGradient(cx, cy - TITLE_SIZE * 0.5, cx, cy - TITLE_SIZE * 0.1);
    grd2.addColorStop(0, 'rgba(255,255,255,0.45)');
    grd2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd2;
    ctx.fillText(text, cx, cy);

    ctx.restore();
  }

  _drawSubtitle(ctx, cx, cy, t) {
    ctx.save();

    // Gentle bob
    const bob = Math.sin(t * 1.2) * 3;

    ctx.font         = `${SUB_SIZE}px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';

    // Outline
    ctx.strokeStyle = 'rgba(20,60,10,0.7)';
    ctx.lineWidth   = 5;
    ctx.lineJoin    = 'round';
    ctx.strokeText('The Great Obstacle Challenge!', cx, cy + bob);

    // Fill
    ctx.fillStyle = '#ABEBC6';
    ctx.fillText('The Great Obstacle Challenge!', cx, cy + bob);

    ctx.restore();
  }

  _drawRunningSquirrel(ctx) {
    ctx.save();
    ctx.translate(this._sqX, SQUIRREL_Y);
    ctx.scale(SQUIRREL_SCALE, SQUIRREL_SCALE);

    this._renderer.draw(
      ctx,
      SquirrelAnim.WALKING,
      this._sqT,
      0,          // phase
      1           // direction: right
    );
    ctx.restore();
  }

  _drawPrompt(ctx, cx, cy, t) {
    // Pulsing scale + alpha
    const pulse  = 0.85 + 0.15 * Math.sin(t * 3.2);
    const alpha  = 0.75 + 0.25 * Math.sin(t * 3.2);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);

    // Background capsule
    const pw = 440;
    const ph = 72;
    ctx.fillStyle = 'rgba(18,32,8,0.72)';
    _rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(171,235,198,0.55)';
    ctx.lineWidth   = 2.5;
    ctx.stroke();

    ctx.font         = `bold ${PROMPT_SIZE}px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';

    // Outline
    ctx.strokeStyle = '#1A5C32';
    ctx.lineWidth   = 5;
    ctx.lineJoin    = 'round';
    ctx.strokeText('Tap to Play!', 0, 0);

    // Fill
    ctx.fillStyle = '#ABEBC6';
    ctx.fillText('Tap to Play!', 0, 0);

    ctx.restore();
  }
}

// ── Utility ───────────────────────────────────────────────────────────────────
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
