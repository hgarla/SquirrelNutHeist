/**
 * SquirrelRenderer.js
 *
 * Draws a fully procedural cartoon squirrel in any of its animation states.
 * All dimensions are in virtual coords.  The squirrel is drawn centred at
 * the origin; callers should ctx.translate(x, y) and ctx.scale(dir, 1)
 * before calling draw().
 *
 * Canonical body dimensions (virtual px):
 *   body   ≈ 40 wide × 50 tall
 *   tail   ≈ 60 wide × 80 tall (curves upward/backward)
 *   total  ≈ 100 wide × 100 tall at rest
 *
 * Animation is driven by an external `t` clock (seconds, always increasing)
 * and a `phase` value (0-1) for state-specific progress (e.g. walk cycle).
 */

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  // Body
  bodyMain:    '#B5651D',
  bodyHL:      '#D2844A',
  bodyDark:    '#8B4513',
  bellyLight:  '#F4A460',
  nose:        '#D2691E',

  // Tail
  tailBase:    '#C8752D',
  tailMid:     '#E8954D',
  tailTip:     '#FFF8DC',
  tailDark:    '#A0521A',

  // Face
  eyeWhite:    '#FFFFFF',
  eyePupil:    '#1A1A1A',
  eyeShine:    '#FFFFFF',
  cheekFlush:  'rgba(220,100,80,0.35)',
  smileCol:    '#7B3F00',

  // Limbs
  armCol:      '#A0521A',
  legCol:      '#8B4513',
  pawCol:      '#D2691E',

  // Helmet
  helmetMain:  '#7F8C8D',
  helmetHL:    '#AAB7B8',
  helmetDark:  '#5D6D7E',
  helmetStrap: '#4A4A4A',
  goggleFrame: '#2C3E50',
  goggleLens:  '#AED6F1',
  goggleLensHL:'#D6EAF8',
  goggleRefl:  'rgba(255,255,255,0.6)',

  // Acorn (celebrating)
  acornCap:    '#8B6914',
  acornBody:   '#C8A832',
  acornStem:   '#5C4A00',
};

// ─── Drawing helpers ──────────────────────────────────────────────────────────

function circle(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function ellipse(ctx, cx, cy, rx, ry, angle, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// ─── SquirrelRenderer ─────────────────────────────────────────────────────────

export class SquirrelRenderer {

  /**
   * Draw the squirrel.
   *
   * The squirrel is drawn centred at (0, 0) in the current transform.
   * Pass ctx already translated to the squirrel's foot/centre position.
   * direction: 1 = facing right (default), -1 = facing left (flip via scale).
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {string}  animState  — one of the ANIM_* constants below
   * @param {number}  t          — total elapsed seconds (for looping anims)
   * @param {number}  phase      — 0-1 progress within the current state
   * @param {number}  direction  — 1 or -1
   */
  draw(ctx, animState, t, phase, direction = 1) {
    ctx.save();

    // Flip horizontally when facing left
    ctx.scale(direction, 1);

    switch (animState) {
      case 'IDLE':        this._drawIdle(ctx, t);          break;
      case 'WALKING':     this._drawWalking(ctx, t);       break;
      case 'JUMPING':     this._drawJumping(ctx, t);       break;
      case 'FALLING':     this._drawFalling(ctx, t);       break;
      case 'BOUNCING':    this._drawBouncing(ctx, phase);  break;
      case 'LAUNCHED':    this._drawLaunched(ctx, t);      break;
      case 'RIDING':      this._drawRiding(ctx, t);        break;
      case 'ZIPLINING':   this._drawZiplining(ctx, t);     break;
      case 'CELEBRATING': this._drawCelebrating(ctx, t);   break;
      case 'DEATH':       this._drawDeath(ctx, phase);     break;
      default:            this._drawIdle(ctx, t);
    }

    ctx.restore();
  }

  // ─── Core body parts (reused across states) ────────────────────────────────

  /**
   * Draw tail.
   * tailAngle: base angle in radians from vertical (positive = leaning back)
   * fluffiness: 0-1 scales the puff
   */
  _drawTail(ctx, tailAngle = 0.3, fluffiness = 1.0, curlT = 0) {
    ctx.save();
    ctx.rotate(tailAngle);

    // Tail is a large fluffy curve sweeping up from behind the body
    // We draw it as a thick bezier stroke then overlay lighter puffs
    const tx = -10, ty = -5;   // tail base relative to body centre

    // Dark underside
    ctx.strokeStyle = C.tailDark;
    ctx.lineWidth = 28 * fluffiness;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.bezierCurveTo(
      tx - 30 + curlT * 5, ty - 40,
      tx - 10 + curlT * 8, ty - 85,
      tx + 18,              ty - 100 * fluffiness
    );
    ctx.stroke();

    // Mid layer
    ctx.strokeStyle = C.tailBase;
    ctx.lineWidth = 22 * fluffiness;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.bezierCurveTo(
      tx - 28 + curlT * 5, ty - 38,
      tx - 8  + curlT * 8, ty - 82,
      tx + 18,              ty - 98 * fluffiness
    );
    ctx.stroke();

    // Bright mid-highlight
    ctx.strokeStyle = C.tailMid;
    ctx.lineWidth = 14 * fluffiness;
    ctx.beginPath();
    ctx.moveTo(tx - 2, ty - 5);
    ctx.bezierCurveTo(
      tx - 20 + curlT * 4, ty - 40,
      tx - 5  + curlT * 7, ty - 78,
      tx + 15,              ty - 95 * fluffiness
    );
    ctx.stroke();

    // Tip puff (cream/white)
    circle(ctx, tx + 18, ty - 100 * fluffiness, 14 * fluffiness, C.tailTip);
    circle(ctx, tx + 12, ty - 93  * fluffiness, 9  * fluffiness, C.tailMid);

    ctx.lineCap = 'butt';
    ctx.restore();
  }

  /**
   * Draw the main body + head.
   * bodyScaleY: 1 = normal, <1 = squished (bounce), >1 = stretched
   * headTilt: radians
   */
  _drawBody(ctx, bodyScaleY = 1, headTilt = 0) {
    ctx.save();
    ctx.scale(1, bodyScaleY);

    // ── Belly / body ──
    ellipse(ctx, 0, -20, 20, 26, 0, C.bodyMain);
    ellipse(ctx, 2, -16, 13, 19, 0.05, C.bellyLight);  // belly patch
    // Highlight
    ellipse(ctx, -6, -32, 7, 10, -0.2, C.bodyHL);

    ctx.restore();

    // ── Head (not scaled with body) ──
    ctx.save();
    ctx.translate(0, -52 * bodyScaleY + (bodyScaleY < 1 ? 8 : 0));
    ctx.rotate(headTilt);

    // Head base
    circle(ctx, 0, 0, 18, C.bodyMain);
    circle(ctx, 3, 2, 11, C.bellyLight); // face patch
    // Head highlight
    ellipse(ctx, -7, -8, 6, 8, -0.3, C.bodyHL);

    // Ears
    this._drawEar(ctx, -14, -14, -0.4);
    this._drawEar(ctx,  8,  -16,  0.3);

    // Eyes
    this._drawEye(ctx, -7, -4);
    this._drawEye(ctx,  7, -2);

    // Nose
    ellipse(ctx, 4, 5, 4, 3, 0, C.nose);
    circle(ctx, 5, 4, 1.5, '#3A1800');  // nostril

    // Smile
    ctx.strokeStyle = C.smileCol;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(4, 7, 4, 0.1, Math.PI - 0.1);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // Cheek blush
    ellipse(ctx, -9, 4, 5, 3, 0, C.cheekFlush);
    ellipse(ctx,  11, 5, 5, 3, 0, C.cheekFlush);

    // Helmet
    this._drawHelmet(ctx);

    ctx.restore();
  }

  _drawEar(ctx, ex, ey, angle) {
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(angle);
    // Outer ear
    ellipse(ctx, 0, 0, 5, 7, 0, C.bodyDark);
    // Inner ear
    ellipse(ctx, 0, 1, 3, 4.5, 0, C.bellyLight);
    ctx.restore();
  }

  _drawEye(ctx, ex, ey) {
    // White
    circle(ctx, ex, ey, 5.5, C.eyeWhite);
    // Pupil
    circle(ctx, ex + 1, ey + 0.5, 3.5, C.eyePupil);
    // Shine
    circle(ctx, ex + 2.2, ey - 1.2, 1.4, C.eyeShine);
  }

  _drawHelmet(ctx) {
    // Dome
    ctx.fillStyle = C.helmetMain;
    ctx.beginPath();
    ctx.ellipse(0, -6, 17, 13, 0, Math.PI, 0);
    ctx.fill();

    // Highlight strip
    ctx.fillStyle = C.helmetHL;
    ctx.beginPath();
    ctx.ellipse(-3, -10, 8, 5, -0.3, Math.PI, 0);
    ctx.fill();

    // Brim
    ctx.fillStyle = C.helmetDark;
    ctx.beginPath();
    ctx.ellipse(0, -5, 18, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chin strap
    ctx.strokeStyle = C.helmetStrap;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, -5);
    ctx.quadraticCurveTo(-18, 4, -10, 7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, -5);
    ctx.quadraticCurveTo(16, 4, 9, 7);
    ctx.stroke();

    // Goggles
    this._drawGoggles(ctx);
  }

  _drawGoggles(ctx) {
    const gy = -3;
    // Frames
    ctx.fillStyle = C.goggleFrame;
    ctx.beginPath();
    ctx.ellipse(-6, gy, 7, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(6, gy, 7, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Bridge
    ctx.strokeStyle = C.goggleFrame;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-1, gy);
    ctx.lineTo(1, gy);
    ctx.stroke();

    // Lenses
    ctx.fillStyle = C.goggleLens;
    ctx.beginPath();
    ctx.ellipse(-6, gy, 5.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(6, gy, 5.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lens highlight
    ctx.fillStyle = C.goggleRefl;
    ctx.beginPath();
    ctx.ellipse(-7.5, gy - 1.5, 2.5, 1.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(4.5, gy - 1.5, 2.5, 1.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Draw a simple arm at (ax, ay) with the given angle. */
  _drawArm(ctx, ax, ay, angle) {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.strokeStyle = C.armCol;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 14);
    ctx.stroke();
    // Paw
    circle(ctx, 0, 16, 4, C.pawCol);
    ctx.lineCap = 'butt';
    ctx.restore();
  }

  /** Draw a leg at (lx, ly) with the given angles. */
  _drawLeg(ctx, lx, ly, upperAngle, lowerAngle) {
    ctx.save();
    ctx.translate(lx, ly);

    // Upper leg
    ctx.rotate(upperAngle);
    ctx.strokeStyle = C.legCol;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 14);
    ctx.stroke();

    // Lower leg (knee joint)
    ctx.translate(0, 14);
    ctx.rotate(lowerAngle);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 12);
    ctx.stroke();

    // Foot
    ctx.translate(0, 12);
    ctx.fillStyle = C.pawCol;
    ctx.beginPath();
    ctx.ellipse(3, 0, 7, 4, 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineCap = 'butt';
    ctx.restore();
  }

  // ─── Animation state renderers ─────────────────────────────────────────────

  _drawIdle(ctx, t) {
    // Gentle breathing: body scales up/down slightly
    const breath = Math.sin(t * 1.4) * 0.03;
    const tailSway = Math.sin(t * 1.2) * 0.12;
    const bobY = Math.sin(t * 1.4) * 2;

    ctx.save();
    ctx.translate(0, bobY);

    this._drawTail(ctx, 0.3 + tailSway, 1.0);
    // Arms at sides
    this._drawArm(ctx, -18, -30, 0.15);
    this._drawArm(ctx,  16, -28, -0.2);
    // Legs slightly apart
    this._drawLeg(ctx, -10, -8,  0.05, 0.05);
    this._drawLeg(ctx,  10, -8, -0.05, 0.05);
    this._drawBody(ctx, 1 + breath);

    ctx.restore();
  }

  _drawWalking(ctx, t) {
    // Walk cycle: 2Hz
    const cycle = t * 2 * Math.PI * 1.8;
    const bob = Math.abs(Math.sin(cycle)) * -3;

    const legLA = Math.sin(cycle) * 0.5;
    const legRA = -legLA;
    const armLA =  legRA * 0.6;
    const armRA = -armLA;

    ctx.save();
    ctx.translate(0, bob);

    this._drawTail(ctx, 0.4 + Math.sin(cycle * 0.5) * 0.1, 1.0);
    this._drawArm(ctx, -18, -30, armLA);
    this._drawArm(ctx,  16, -28, armRA);
    this._drawLeg(ctx, -10, -8, legLA, Math.max(0, -legLA) * 0.4);
    this._drawLeg(ctx,  10, -8, legRA, Math.max(0, -legRA) * 0.4);
    this._drawBody(ctx, 1.0, Math.sin(cycle) * 0.04);

    ctx.restore();
  }

  _drawJumping(ctx, t) {
    // Legs tucked, arms slightly up, tail streams back
    const tuck = 0.6;
    this._drawTail(ctx, -0.5, 0.85, 1); // tail streams back (negative angle)
    this._drawArm(ctx, -18, -36, -0.7); // arms up
    this._drawArm(ctx,  16, -34, -0.9);
    this._drawLeg(ctx, -8, -6,  tuck,  tuck);   // legs tucked
    this._drawLeg(ctx,  8, -6, -tuck, -tuck * 0.8);
    this._drawBody(ctx, 0.94, -0.12); // slight head tilt back
  }

  _drawFalling(ctx, t) {
    // Arms spread wide, surprised look, tail up
    const wobble = Math.sin(t * 6) * 0.06;
    this._drawTail(ctx, 0.1, 1.1);
    this._drawArm(ctx, -18, -32, -1.2 + wobble); // arms wide
    this._drawArm(ctx,  16, -30,  1.1 - wobble);
    this._drawLeg(ctx, -8, -6,  0.3, 0.15);
    this._drawLeg(ctx,  8, -6, -0.3, 0.15);
    // Surprised: larger eyes are baked into the body draw; we tilt head
    this._drawBody(ctx, 1.0, 0.15);
  }

  _drawBouncing(ctx, phase) {
    // phase 0 = just landed (squish), phase 1 = stretched back up
    // Squish 0→0.3 then stretch 0.3→1
    let scaleY;
    if (phase < 0.3) {
      scaleY = 1 - (0.3 - phase) / 0.3 * 0.35;  // squish to 0.65
    } else {
      const t2 = (phase - 0.3) / 0.7;
      scaleY = 0.65 + Math.sin(t2 * Math.PI) * 0.4; // bounce back
    }

    this._drawTail(ctx, 0.2, scaleY);
    this._drawArm(ctx, -18, -28, 0.3);
    this._drawArm(ctx,  16, -26, -0.3);
    this._drawLeg(ctx, -10, -6,  0.1, 0.2);
    this._drawLeg(ctx,  10, -6, -0.1, 0.2);
    this._drawBody(ctx, scaleY);
  }

  _drawLaunched(ctx, t) {
    // Curled into a ball — body curls, tail wraps around
    const spin = t * 5; // fast spinning implied by drawing
    ctx.save();
    ctx.rotate(Math.sin(t * 8) * 0.15);

    // Everything tucked in tight
    this._drawTail(ctx, -1.2, 0.7, 2);
    this._drawArm(ctx, -10, -26, 0.8);
    this._drawArm(ctx,   8, -24, -0.8);
    this._drawLeg(ctx, -6, -6,  1.0, 1.0);
    this._drawLeg(ctx,  6, -6, -1.0, -0.8);
    this._drawBody(ctx, 0.85, 0.3);

    ctx.restore();
  }

  _drawRiding(ctx, t) {
    // Standing upright on a moving platform, looking around
    const lookTilt = Math.sin(t * 0.8) * 0.12;
    const legBend = Math.sin(t * 2) * 0.05;
    this._drawTail(ctx, 0.25 + Math.sin(t) * 0.08, 1.0);
    this._drawArm(ctx, -18, -32, 0.2);   // arms slightly raised for balance
    this._drawArm(ctx,  16, -30, -0.25);
    this._drawLeg(ctx, -10, -8, legBend, 0.05);
    this._drawLeg(ctx,  10, -8, -legBend, 0.05);
    this._drawBody(ctx, 1.0, lookTilt);
  }

  _drawZiplining(ctx, t) {
    // Hanging from a line — body below, legs dangling
    const swing = Math.sin(t * 2) * 0.08;
    ctx.save();
    ctx.rotate(swing);

    // Arms straight up (grabbing the line above)
    this._drawArm(ctx, -12, -42,  1.4); // arms angled up toward line
    this._drawArm(ctx,  10, -40, -1.5);

    // Legs dangling freely
    const dangle = Math.sin(t * 3) * 0.2;
    this._drawLeg(ctx, -10, -4,  0.3 + dangle, 0.2);
    this._drawLeg(ctx,  10, -4, -0.3 - dangle, 0.2);

    this._drawTail(ctx, 0.5, 1.0);
    this._drawBody(ctx, 1.0, -0.2); // slight head tilt up (looking at line)

    ctx.restore();
  }

  _drawCelebrating(ctx, t) {
    // Jumps, arms raised, tail puffed — with acorn floating above
    const jump = Math.abs(Math.sin(t * 4)) * -18;
    const armWave = Math.sin(t * 4) * 0.3;

    ctx.save();
    ctx.translate(0, jump);

    this._drawTail(ctx, 0.1 + Math.sin(t * 3) * 0.2, 1.2);

    // Arms raised high in celebration
    this._drawArm(ctx, -18, -36, -1.3 + armWave);
    this._drawArm(ctx,  16, -34, -1.5 - armWave);

    this._drawLeg(ctx, -10, -8, Math.sin(t * 4) * 0.3, 0.1);
    this._drawLeg(ctx,  10, -8, -Math.sin(t * 4) * 0.3, 0.1);
    this._drawBody(ctx, 1.0 + Math.sin(t * 4) * 0.05);

    ctx.restore();

    // Floating acorn above the squirrel
    const acornY = -130 + Math.sin(t * 3) * 8 + jump;
    this._drawAcorn(ctx, 0, acornY, t);
  }

  _drawDeath(ctx, phase) {
    // phase 0-1: squirrel spins and falls with a shocked face
    const spinAngle = phase * Math.PI * 4;  // two full spins
    const fallY     = phase * 60;

    ctx.save();
    ctx.translate(0, fallY);
    ctx.rotate(spinAngle);

    // Shocked expression — wide eyes, no smile (just draw default body
    // with extra-open eyes; the wide-eyes effect comes from the larger
    // pupil position offset)
    this._drawTail(ctx, 0.5, 0.8);
    this._drawArm(ctx, -18, -32, -0.5);
    this._drawArm(ctx,  16, -30,  0.5);
    this._drawLeg(ctx, -10, -8, -0.3, -0.1);
    this._drawLeg(ctx,  10, -8,  0.3, -0.1);

    // Body with shocked head tilt
    ctx.save();
    ctx.scale(1, 1);

    ellipse(ctx, 0, -20, 20, 26, 0, C.bodyMain);
    ellipse(ctx, 2, -16, 13, 19, 0.05, C.bellyLight);

    ctx.translate(0, -52);
    circle(ctx, 0, 0, 18, C.bodyMain);
    circle(ctx, 3, 2, 11, C.bellyLight);

    this._drawEar(ctx, -14, -14, -0.4);
    this._drawEar(ctx,  8, -16,  0.3);

    // Wide shocked eyes (pupils centered = surprised look)
    ctx.fillStyle = C.eyeWhite;
    ctx.beginPath(); ctx.arc(-7, -4, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc( 7, -2, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.eyePupil;
    ctx.beginPath(); ctx.arc(-7, -4, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc( 7, -2, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.eyeShine;
    circle(ctx, -5.5, -5.5, 1.8, C.eyeShine);
    circle(ctx,  8.5, -3.5, 1.8, C.eyeShine);

    // Shocked "O" mouth
    ctx.strokeStyle = C.smileCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(4, 7, 4, 0, Math.PI * 2);
    ctx.stroke();

    ellipse(ctx, 4, 5, 4, 3, 0, C.nose);
    this._drawHelmet(ctx);

    ctx.restore();
    ctx.restore();
  }

  // ─── Acorn (for CELEBRATING) ───────────────────────────────────────────────

  _drawAcorn(ctx, ax, ay, t) {
    const r = 12 + Math.sin(t * 5) * 1;
    ctx.save();
    ctx.translate(ax, ay);

    // Stem
    ctx.strokeStyle = C.acornStem;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(3, -r - 8);
    ctx.stroke();

    // Cap
    ctx.fillStyle = C.acornCap;
    ctx.beginPath();
    ctx.ellipse(0, -r + 2, r * 0.9, r * 0.45, 0, Math.PI, 0);
    ctx.fill();

    // Body
    circle(ctx, 0, 0, r, C.acornBody);
    // Highlight
    ellipse(ctx, -r * 0.3, -r * 0.35, r * 0.3, r * 0.2, -0.3, 'rgba(255,240,150,0.55)');

    ctx.lineCap = 'butt';
    ctx.restore();
  }
}

// ─── Animation state constants (exported for use by Squirrel.js) ──────────────
export const SquirrelAnim = Object.freeze({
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
