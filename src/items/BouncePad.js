/**
 * BouncePad.js
 *
 * A springy trampoline pad that launches the squirrel upward.
 *
 * Dimensions   : 60 × 40 px (virtual), no rotation (always upright)
 * Placement    : must rest on solid surface within 60 px below
 * Squirrel FX  : instant vy = −600 px/s + compress/release animation
 */

import { Item }             from '../Item.js';
import { getAudioManager } from '../AudioManager.js';

const W = 60;
const H = 40;
const BOUNCE_VY    = -600;
const ANIM_DUR     =  0.35; // seconds for the compress+release visual

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  padTop:    '#2ECC71',
  padTopHL:  '#58D68D',
  padTopDark:'#1A8A50',
  padRim:    '#196F3D',
  spring1:   '#7F8C8D',
  spring2:   '#AAB7B8',
  base:      '#626868',
  baseHL:    '#85929E',
  // placement
  validFill:   'rgba(60,220,80,0.18)',
  validStroke: 'rgba(60,220,80,0.70)',
  badFill:     'rgba(220,60,60,0.18)',
  badStroke:   'rgba(220,60,60,0.70)',
};

export class BouncePad extends Item {
  constructor(x = 0, y = 0) {
    super(x, y, W, H);

    /** 0 = idle; 0–1 = compress animation; >1 = reset */
    this._animTimer = 0;
    this._animating = false;

    /** Cooldown so one pass only triggers one bounce */
    this._cooldown = 0;

    /** Optional callback: fired when squirrel bounces off this pad */
    this.onBounce = null;
  }

  get type()         { return 'bounce_pad'; }
  get label()        { return 'Bounce Pad'; }
  get rotationSteps(){ return [0]; } // no rotation

  // ─── Placement validation ──────────────────────────────────────────────────

  canPlaceAt(px, py, terrain, others) {
    // Centre-bottom of the pad must have support within 60 px
    const footY = py + H / 2;
    const p = terrain.platformBelow(px, footY, 60);
    if (p) return true;

    for (const item of others) {
      if (item === this || !item.placed) continue;
      const b = item.getCollisionBox();
      if (px >= b.x && px <= b.x + b.width) {
        const dist = b.y - footY;
        if (dist >= -5 && dist <= 60) return true;
      }
    }
    return false;
  }

  // ─── Squirrel interaction ──────────────────────────────────────────────────

  onSquirrelContact(squirrel) {
    // Only fire if the squirrel is landing on top (moving downward)
    if (squirrel.vy < 0) return;                  // rising — ignore
    if (this._cooldown > 0) return;               // still in cooldown

    // Trigger bounce
    squirrel.vy = BOUNCE_VY;
    squirrel._grounded = false;
    // Force the squirrel into JUMPING state to suppress auto-FALLING transition
    squirrel._enterState('JUMPING');

    // Start visual animation
    this._animTimer  = 0;
    this._animating  = true;
    this._cooldown   = 0.5;  // 500 ms before pad can fire again

    getAudioManager().playBounce();
    this.onBounce?.({ x: this.x, y: this.y - H / 2 });
    console.log('[BouncePad] launched squirrel! vy =', BOUNCE_VY);
  }

  // ─── Update (called each frame) ───────────────────────────────────────────

  update(dt) {
    if (this._cooldown > 0) this._cooldown -= dt;
    if (this._animating) {
      this._animTimer += dt;
      if (this._animTimer >= ANIM_DUR) {
        this._animating = false;
        this._animTimer = 0;
      }
    }
  }

  // ─── Drawing ──────────────────────────────────────────────────────────────

  draw(ctx) {
    // Animation: compress 0→0.5 then release 0.5→1
    let compress = 0;
    if (this._animating) {
      const p = this._animTimer / ANIM_DUR;
      compress = p < 0.5
        ? p / 0.5           // 0→1 compress
        : (1 - p) / 0.5;    // 1→0 release
    }

    const hw     = W / 2;
    const baseH  = 10;                      // base block height
    const coilH  = 18 - compress * 10;     // coil squishes
    const padH   = 12;                      // top pad thickness

    // Total drawing origin is (0,0) = item centre

    // ── Base ──
    const baseY = H / 2 - baseH;
    ctx.fillStyle = C.base;
    ctx.fillRect(-hw, baseY, W, baseH);
    ctx.fillStyle = C.baseHL;
    ctx.fillRect(-hw, baseY, W, 3);

    // ── Spring coil ──
    const coilTop = baseY - coilH;
    ctx.strokeStyle = C.spring2;
    ctx.lineWidth   = 3;
    ctx.lineCap     = 'round';
    const coilLoops = 4;
    const loopH     = coilH / coilLoops;
    for (let i = 0; i < coilLoops; i++) {
      const y0 = coilTop + i * loopH;
      const y1 = y0 + loopH;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.55, y0);
      ctx.bezierCurveTo(-hw * 0.55, y0 + loopH * 0.25, hw * 0.55, y0 + loopH * 0.25, hw * 0.55, y0 + loopH * 0.5);
      ctx.bezierCurveTo(hw * 0.55, y0 + loopH * 0.75, -hw * 0.55, y0 + loopH * 0.75, -hw * 0.55, y1);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';

    // Coil shadow behind
    ctx.strokeStyle = C.spring1;
    ctx.lineWidth   = 2;
    ctx.globalAlpha = 0.45;
    for (let i = 0; i < coilLoops; i++) {
      const y0 = coilTop + i * loopH;
      const y1 = y0 + loopH;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.35, y0 + loopH * 0.1);
      ctx.bezierCurveTo(-hw * 0.35, y0 + loopH * 0.35, hw * 0.35, y0 + loopH * 0.35, hw * 0.35, y0 + loopH * 0.5);
      ctx.bezierCurveTo(hw * 0.35, y0 + loopH * 0.65, -hw * 0.35, y0 + loopH * 0.65, -hw * 0.35, y1 - loopH * 0.1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // ── Pad top ──
    const padY = coilTop - padH + compress * 8; // pad descends when compressed
    ctx.fillStyle = C.padRim;
    ctx.fillRect(-hw, padY, W, padH);

    ctx.fillStyle = C.padTop;
    ctx.fillRect(-hw + 2, padY + 2, W - 4, padH - 4);

    ctx.fillStyle = C.padTopHL;
    ctx.fillRect(-hw + 4, padY + 3, W - 8, 5);

    // Arrow indicating bounce direction
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, padY - 2);
    ctx.lineTo(-9, padY + 10);
    ctx.lineTo(9, padY + 10);
    ctx.closePath();
    ctx.fill();
  }

  drawPlacementPreview(ctx, valid) {
    ctx.save();
    ctx.translate(this.x, this.y);

    const hw = W / 2 + 4;
    const hh = H / 2 + 4;

    ctx.fillStyle   = valid ? C.validFill   : C.badFill;
    ctx.strokeStyle = valid ? C.validStroke : C.badStroke;
    ctx.lineWidth   = 2;
    ctx.setLineDash([6, 4]);
    ctx.fillRect(-hw, -hh, W + 8, H + 8);
    ctx.strokeRect(-hw, -hh, W + 8, H + 8);
    ctx.setLineDash([]);
    ctx.restore();
  }
}
