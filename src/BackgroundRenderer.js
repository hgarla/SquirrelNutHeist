/**
 * BackgroundRenderer.js
 *
 * Draws the game background.  Supports two modes:
 *
 *   IMAGE MODE  — If a background image is found at /assets/background.png
 *                 (or .jpg / .webp), it is drawn stretched to fill the full
 *                 1920×1080 virtual canvas.  Animated grass tufts and flowers
 *                 are drawn on top so the scene stays lively.
 *
 *   PROCEDURAL  — Fully Canvas-2D cartoon backyard (sky, sun, clouds, trees,
 *                 house, fence, ground).  Used automatically if the image has
 *                 not loaded yet or is absent.
 *
 * To switch to IMAGE MODE: drop your background file into the
 *   public/assets/  folder and name it  background.png  (or .jpg / .webp).
 *   Vite serves public/ at the web root, so the path /assets/background.png
 *   will resolve correctly in both dev and the built dist/.
 *
 * All coordinates are in the virtual 1920×1080 space.
 */

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  // Sky
  skyTop:          '#5EC5F5',
  skyMid:          '#87D9F8',
  skyHorizon:      '#C8EEFA',

  // Sun
  sunGlow:         '#FFF176',
  sunCore:         '#FFE03A',
  sunRay:          'rgba(255,230,80,0.22)',

  // Clouds
  cloud:           '#FFFFFF',
  cloudShadow:     '#BFE4F7',
  cloudOutline:    'rgba(140,185,220,0.45)',

  // Distant tree line
  treeFarBack:     '#2A6629',
  treeFarMid:      '#3A8C3A',
  treeFarFront:    '#4DB84D',
  treeFarHL:       '#72D672',

  // House
  houseWall:       '#FFF3DC',
  houseWallGrad:   '#F2D89A',
  houseWallShadow: '#D4B06A',
  houseOutline:    '#3A2808',
  houseRoof:       '#D63C2B',
  houseRoofLight:  '#E8614F',
  houseRoofDark:   '#8C2018',
  houseWindow:     '#A8D8F0',
  houseWindowSky:  '#D4EEFA',
  houseWindowFr:   '#4A5568',
  houseWindowOut:  '#2D3748',
  houseDoor:       '#6B3A10',
  houseDoorLight:  '#8B5230',
  houseTrim:       '#FFF8E6',
  houseTrimOut:    '#A07840',
  houseChimney:    '#9E9E9E',
  houseChimneyHL:  '#BDBDBD',
  houseChimneyOut: '#4A4A4A',
  houseShadow:     'rgba(60,30,0,0.18)',

  // Oak tree (right)
  treeTrunk:       '#7A4A2A',
  treeTrunkLight:  '#A0683A',
  treeTrunkDark:   '#3E2010',
  treeTrunkHL:     '#C08050',
  treeTrunkOut:    '#2A1008',
  treeCanopyBack:  '#1A6B30',
  treeCanopyMid:   '#28A048',
  treeCanopyFront: '#36C858',
  treeCanopyHL:    '#5EE070',
  treeCanopyOut:   '#0A3818',

  // Fence
  fencePost:       '#9E7755',
  fencePostLight:  '#C49A6A',
  fencePostDark:   '#5C3A1A',
  fencePostOut:    '#3A2008',
  fencePlank:      '#B8895A',
  fencePlankLight: '#D4AA78',
  fencePlankDark:  '#6B4420',
  fencePlankOut:   '#3A2008',

  // Ground
  grassBright:     '#4CD44A',
  grassMid:        '#38B038',
  grassDark:       '#268C26',
  grassEdge:       '#1A6A1A',
  grassHL:         '#7AE870',
  dirtTop:         '#A0784A',
  dirtMid:         '#8A6035',
  dirtDark:        '#6A4820',

  // Flowers
  flowerYellow:    '#FFE030',
  flowerRed:       '#FF4040',
  flowerPink:      '#FF80A0',
  flowerWhite:     '#FFFFFF',
  flowerCentre:    '#FFA020',
  flowerStem:      '#28A028',

  // General outline
  outline:         '#1A1A1A',
};

// ─── Seeded pseudo-random (for deterministic procedural shapes) ───────────────
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ─── Drawing helpers ──────────────────────────────────────────────────────────

/** Draw a rounded rectangle path. */
function rrect(ctx, x, y, w, h, r) {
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

/** Fill a circle. */
function circle(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

/** Stroke a circle. */
function circleStroke(ctx, x, y, r, color, lw) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/**
 * Draw a cartoon blob (cluster of overlapping circles) and stroke its outline.
 * pts: array of [cx, cy, r]
 */
function blob(ctx, pts, fill, outlineColor, outlineW) {
  // Fill all circles
  ctx.fillStyle = fill;
  pts.forEach(([cx, cy, r]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  });
  // Outline — drawn separately at higher line-width for a consistent border
  if (outlineColor && outlineW) {
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth   = outlineW;
    pts.forEach(([cx, cy, r]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
}

// ─── Scene constants ──────────────────────────────────────────────────────────
const VW = 1920;
const VH = 1080;

/** Y coordinate of the top of the visible ground / grass strip. */
export const GROUND_Y = 830;

// ─── BackgroundRenderer class ─────────────────────────────────────────────────

// ─── Background image path ────────────────────────────────────────────────────
// Change this constant to match your file name if you use .jpg or .webp.
const BG_IMAGE_SRC = '/assets/background.jpg';

export class BackgroundRenderer {
  constructor() {
    this._clouds     = this._genClouds();
    this._farTrees   = this._genFarTrees();
    this._flowers    = this._genFlowers();
    this._grassTufts = this._genGrassTufts();

    /** Total elapsed time — drives parallax and sway animations */
    this._t = 0;

    // ── Background image (IMAGE MODE) ──────────────────────────────────────
    // Attempt to load the custom background.  If the file is absent the Image
    // element's onerror fires and we fall back to the procedural scene.
    this._bgImage  = null;   // set to HTMLImageElement once loaded
    this._bgFailed = false;  // true if the image 404'd or failed to decode

    const img = new Image();
    img.onload  = () => { this._bgImage = img; };
    img.onerror = () => { this._bgFailed = true; };
    img.src = BG_IMAGE_SRC;
  }

  // ─── Public ────────────────────────────────────────────────────────────────

  /**
   * Render the full background.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} [dt=0] — delta time for animations
   */
  draw(ctx, dt = 0) {
    this._t += dt;

    if (this._bgImage) {
      // ── IMAGE MODE ──────────────────────────────────────────────────────
      // Draw the custom photo/illustration scaled to fill the entire virtual
      // canvas (1920×1080).  The image covers everything including the sky.
      ctx.drawImage(this._bgImage, 0, 0, VW, VH);

      // Still draw the animated ground, grass tufts and flowers on top so
      // the scene feels alive and the gameplay surface is consistent.
      this._drawGround(ctx);
      this._drawGrassTufts(ctx);
      this._drawFlowers(ctx);
    } else {
      // ── PROCEDURAL MODE ─────────────────────────────────────────────────
      this._drawSky(ctx);
      this._drawSun(ctx);
      this._drawClouds(ctx);
      this._drawFarTrees(ctx);
      this._drawHouse(ctx);
      this._drawFence(ctx);
      this._drawBigTree(ctx);
      this._drawGround(ctx);
      this._drawGrassTufts(ctx);
      this._drawFlowers(ctx);
    }
  }

  // ─── Layer: Sky ────────────────────────────────────────────────────────────

  _drawSky(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    grad.addColorStop(0,    C.skyTop);
    grad.addColorStop(0.55, C.skyMid);
    grad.addColorStop(1,    C.skyHorizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VW, GROUND_Y + 10);
  }

  // ─── Layer: Sun ────────────────────────────────────────────────────────────

  _drawSun(ctx) {
    const sx = 240;
    const sy = 120;

    // Glow halo
    const halo = ctx.createRadialGradient(sx, sy, 30, sx, sy, 130);
    halo.addColorStop(0,   'rgba(255,230,60,0.35)');
    halo.addColorStop(0.5, 'rgba(255,220,40,0.12)');
    halo.addColorStop(1,   'rgba(255,220,40,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, sy, 130, 0, Math.PI * 2);
    ctx.fill();

    // Sun rays (behind disc)
    ctx.save();
    ctx.translate(sx, sy);
    const numRays = 12;
    for (let i = 0; i < numRays; i++) {
      const a = (i / numRays) * Math.PI * 2;
      ctx.fillStyle = C.sunRay;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 35, Math.sin(a) * 35);
      ctx.lineTo(Math.cos(a - 0.12) * 110, Math.sin(a - 0.12) * 110);
      ctx.lineTo(Math.cos(a + 0.12) * 110, Math.sin(a + 0.12) * 110);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Sun disc gradient
    const disc = ctx.createRadialGradient(sx - 8, sy - 8, 2, sx, sy, 40);
    disc.addColorStop(0,   '#FFF9C4');
    disc.addColorStop(0.5, C.sunGlow);
    disc.addColorStop(1,   C.sunCore);
    ctx.beginPath();
    ctx.arc(sx, sy, 40, 0, Math.PI * 2);
    ctx.fillStyle = disc;
    ctx.fill();

    // Sun outline
    circleStroke(ctx, sx, sy, 40, 'rgba(200,140,0,0.50)', 3);

    // Shine dot
    circle(ctx, sx - 12, sy - 12, 8, 'rgba(255,255,255,0.55)');
  }

  // ─── Layer: Clouds ─────────────────────────────────────────────────────────

  _genClouds() {
    return [
      { x:  160, y:  85, sx: 1.55, sy: 1.00 },
      { x:  540, y:  58, sx: 2.00, sy: 0.90 },
      { x:  870, y: 105, sx: 1.30, sy: 0.85 },
      { x: 1220, y:  68, sx: 1.75, sy: 0.95 },
      { x: 1560, y:  95, sx: 1.40, sy: 0.90 },
      { x: 1840, y:  75, sx: 1.10, sy: 0.85 },
    ];
  }

  _drawCloud(ctx, cx, cy, sx, sy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);

    // Puff definitions [x, y, r]
    const puffs = [
      [0, 0, 60], [-78, 14, 46], [78, 10, 44],
      [-40, -10, 40], [42, -8, 38],
      [-108, 24, 32], [106, 22, 30],
    ];

    // Bottom shadow (offset down + right slightly)
    ctx.save();
    ctx.translate(6, 10);
    ctx.globalAlpha = 0.20;
    ctx.fillStyle = '#90BFDA';
    puffs.forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.restore();

    // Main cloud — bottom-shadow tint strip
    ctx.fillStyle = C.cloudShadow;
    puffs.forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.arc(x, y + r * 0.25, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
    });

    // Main cloud — white body
    ctx.fillStyle = C.cloud;
    puffs.forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });

    // Soft outline
    ctx.strokeStyle = C.cloudOutline;
    ctx.lineWidth   = 2.5;
    puffs.forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Shine highlight on top-left
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(-20, -22, 28, 14, -0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawClouds(ctx) {
    this._clouds.forEach(({ x, y, sx, sy }, i) => {
      // Subtle parallax: clouds drift slowly; each has slightly different speed
      const speed = 8 + i * 2.5;   // px/s — slower in back, faster in front
      const px = (x + this._t * speed) % (VW + 300) - 150;
      this._drawCloud(ctx, px, y, sx, sy);
    });
  }

  // ─── Layer: Distant tree-line ──────────────────────────────────────────────

  _genFarTrees() {
    const rng = mulberry32(99);
    const trees = [];
    let x = -30;
    while (x < VW + 60) {
      const type = Math.floor(rng() * 3);
      trees.push({ x, type, h: 90 + rng() * 130, w: 55 + rng() * 85 });
      x += 55 + rng() * 95;
    }
    return trees;
  }

  _drawFarTrees(ctx) {
    const baseY = GROUND_Y - 5;
    ctx.save();

    this._farTrees.forEach(({ x, type, h, w }) => {
      const cx  = x + w / 2;
      const top = baseY - h;

      if (type === 0) {
        // ── Pine / triangle ──
        // Shadow
        ctx.fillStyle = 'rgba(0,40,0,0.15)';
        ctx.beginPath();
        ctx.moveTo(cx + 8, top + 12);
        ctx.lineTo(cx + w * 0.55 + 8, baseY);
        ctx.lineTo(cx - w * 0.45 + 8, baseY);
        ctx.closePath();
        ctx.fill();

        // Dark back
        ctx.fillStyle = C.treeFarBack;
        ctx.beginPath();
        ctx.moveTo(cx, top);
        ctx.lineTo(cx + w * 0.5,  baseY);
        ctx.lineTo(cx - w * 0.5,  baseY);
        ctx.closePath();
        ctx.fill();

        // Light front
        ctx.fillStyle = C.treeFarMid;
        ctx.beginPath();
        ctx.moveTo(cx - 5, top + 10);
        ctx.lineTo(cx + w * 0.32, baseY);
        ctx.lineTo(cx - w * 0.48, baseY);
        ctx.closePath();
        ctx.fill();

        // Highlight tip
        ctx.fillStyle = C.treeFarHL;
        ctx.beginPath();
        ctx.moveTo(cx - 8, top + 8);
        ctx.lineTo(cx + 2,  top + h * 0.30);
        ctx.lineTo(cx - w * 0.18, top + h * 0.30);
        ctx.closePath();
        ctx.fill();

        // Outline
        ctx.strokeStyle = '#0A2A0A';
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.moveTo(cx, top);
        ctx.lineTo(cx + w * 0.5, baseY);
        ctx.lineTo(cx - w * 0.5, baseY);
        ctx.closePath();
        ctx.stroke();

      } else if (type === 1) {
        // ── Round deciduous ──
        const r  = w * 0.52;
        const ty = top + r;

        // Drop shadow
        ctx.fillStyle = 'rgba(0,40,0,0.15)';
        ctx.beginPath();
        ctx.arc(cx + 10, ty + 8, r, 0, Math.PI * 2);
        ctx.fill();

        circle(ctx, cx, ty, r + 2,       C.treeFarBack);
        circle(ctx, cx - r * 0.22, ty - r * 0.08, r * 0.82, C.treeFarMid);
        circle(ctx, cx + r * 0.22, ty + r * 0.12, r * 0.62, C.treeFarFront);
        // Highlight
        ctx.fillStyle = C.treeFarHL;
        ctx.beginPath();
        ctx.ellipse(cx - r * 0.28, ty - r * 0.30, r * 0.28, r * 0.18, -0.4, 0, Math.PI * 2);
        ctx.fill();
        // Outline
        circleStroke(ctx, cx, ty, r + 2, '#0A2A0A', 2.5);

      } else {
        // ── Bush ──
        const r = w * 0.42;
        const by = baseY - r * 0.65;

        ctx.fillStyle = 'rgba(0,40,0,0.15)';
        ctx.beginPath(); ctx.arc(cx + 8, by + 8, r * 1.05, 0, Math.PI * 2); ctx.fill();

        circle(ctx, cx,            by,           r,        C.treeFarBack);
        circle(ctx, cx - r * 0.48, by + r * 0.1, r * 0.72, C.treeFarMid);
        circle(ctx, cx + r * 0.48, by + r * 0.1, r * 0.62, C.treeFarMid);
        circle(ctx, cx,            by - r * 0.1, r * 0.55, C.treeFarFront);
        circleStroke(ctx, cx, by, r, '#0A2A0A', 2);
      }
    });

    ctx.restore();
  }

  // ─── Layer: House ──────────────────────────────────────────────────────────

  _drawHouse(ctx) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap  = 'round';

    const hx      = 80;
    const hw      = 350;
    const wallH   = 290;
    const wallTop = GROUND_Y - wallH;

    // ── Drop shadow ──
    ctx.fillStyle = C.houseShadow;
    ctx.fillRect(hx + 18, wallTop + 18, hw, wallH);

    // ── Main wall gradient ──
    const wallGrad = ctx.createLinearGradient(hx, wallTop, hx + hw, wallTop);
    wallGrad.addColorStop(0,    C.houseWall);
    wallGrad.addColorStop(0.65, C.houseWallGrad);
    wallGrad.addColorStop(1,    C.houseWallShadow);
    ctx.fillStyle = wallGrad;
    ctx.fillRect(hx, wallTop, hw, wallH);

    // Wall outline
    ctx.strokeStyle = C.houseOutline;
    ctx.lineWidth   = 3;
    ctx.strokeRect(hx, wallTop, hw, wallH);

    // ── Roof ──
    const overhang = 22;
    const peak     = wallTop - 155;

    // Drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.moveTo(hx - overhang + 12, wallTop + 12);
    ctx.lineTo(hx + hw / 2 + 12,  peak + 12);
    ctx.lineTo(hx + hw + overhang + 12, wallTop + 12);
    ctx.closePath();
    ctx.fill();

    // Lit side (left)
    const roofGradL = ctx.createLinearGradient(hx - overhang, peak, hx + hw / 2, wallTop);
    roofGradL.addColorStop(0,   C.houseRoofLight);
    roofGradL.addColorStop(1,   C.houseRoof);
    ctx.fillStyle = roofGradL;
    ctx.beginPath();
    ctx.moveTo(hx - overhang, wallTop);
    ctx.lineTo(hx + hw / 2,   peak);
    ctx.lineTo(hx + hw / 2,   wallTop);
    ctx.closePath();
    ctx.fill();

    // Dark side (right)
    const roofGradR = ctx.createLinearGradient(hx + hw / 2, peak, hx + hw + overhang, wallTop);
    roofGradR.addColorStop(0,   C.houseRoof);
    roofGradR.addColorStop(1,   C.houseRoofDark);
    ctx.fillStyle = roofGradR;
    ctx.beginPath();
    ctx.moveTo(hx + hw / 2,        peak);
    ctx.lineTo(hx + hw + overhang, wallTop);
    ctx.lineTo(hx + hw / 2,        wallTop);
    ctx.closePath();
    ctx.fill();

    // Roof outline
    ctx.strokeStyle = C.houseOutline;
    ctx.lineWidth   = 3.5;
    ctx.beginPath();
    ctx.moveTo(hx - overhang, wallTop);
    ctx.lineTo(hx + hw / 2,   peak);
    ctx.lineTo(hx + hw + overhang, wallTop);
    ctx.stroke();

    // Roof shine (highlight stroke along left slope)
    ctx.strokeStyle = 'rgba(255,200,180,0.45)';
    ctx.lineWidth   = 4;
    ctx.beginPath();
    ctx.moveTo(hx - overhang + 12, wallTop - 4);
    ctx.lineTo(hx + hw / 2 - 10,  peak + 10);
    ctx.stroke();

    // Fascia trim bar
    ctx.fillStyle = C.houseTrim;
    ctx.fillRect(hx - overhang, wallTop - 10, hw + overhang * 2, 16);
    ctx.strokeStyle = C.houseTrimOut;
    ctx.lineWidth   = 2;
    ctx.strokeRect(hx - overhang, wallTop - 10, hw + overhang * 2, 16);

    // ── Chimney ──
    const chx  = hx + hw * 0.68;
    const chw  = 42;
    const chtop = peak + 10;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.fillRect(chx + 6, chtop + 6, chw, wallTop - chtop - 10);

    // Body gradient
    const chGrad = ctx.createLinearGradient(chx, 0, chx + chw, 0);
    chGrad.addColorStop(0,   C.houseChimneyHL);
    chGrad.addColorStop(0.6, C.houseChimney);
    chGrad.addColorStop(1,   '#707070');
    ctx.fillStyle = chGrad;
    ctx.fillRect(chx, chtop, chw, wallTop - chtop - 10);

    // Cap
    ctx.fillStyle = '#616161';
    ctx.fillRect(chx - 6, chtop - 12, chw + 12, 14);
    ctx.strokeStyle = C.houseChimneyOut;
    ctx.lineWidth   = 2.5;
    ctx.strokeRect(chx - 6, chtop - 12, chw + 12, 14);
    ctx.strokeRect(chx, chtop, chw, wallTop - chtop - 10);

    // ── Windows ──
    this._drawWindow(ctx, hx + 38,  wallTop + 48, 82, 78);
    this._drawWindow(ctx, hx + 205, wallTop + 48, 82, 78);

    // ── Door ──
    const dx = hx + 118;
    const dy = wallTop + wallH - 128;
    const dw = 82;
    const dh = 128;

    // Door shadow
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    rrect(ctx, dx + 5, dy + 5, dw, dh, 10);
    ctx.fill();

    // Door body gradient
    const doorGrad = ctx.createLinearGradient(dx, 0, dx + dw, 0);
    doorGrad.addColorStop(0,   C.houseDoorLight);
    doorGrad.addColorStop(1,   C.houseDoor);
    ctx.fillStyle = doorGrad;
    rrect(ctx, dx, dy, dw, dh, 10);
    ctx.fill();

    // Door outline
    ctx.strokeStyle = C.houseOutline;
    ctx.lineWidth   = 3;
    rrect(ctx, dx, dy, dw, dh, 10);
    ctx.stroke();

    // Door panel inset
    ctx.strokeStyle = 'rgba(255,180,100,0.30)';
    ctx.lineWidth   = 1.5;
    rrect(ctx, dx + 8, dy + 8, dw - 16, dh * 0.42, 5);
    ctx.stroke();
    rrect(ctx, dx + 8, dy + dh * 0.42 + 14, dw - 16, dh * 0.42, 5);
    ctx.stroke();

    // Door knob
    circle(ctx, dx + dw - 14, dy + dh * 0.55, 7, '#F5CFA0');
    circleStroke(ctx, dx + dw - 14, dy + dh * 0.55, 7, '#8B6020', 2);

    ctx.restore();
  }

  _drawWindow(ctx, wx, wy, ww, wh) {
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    rrect(ctx, wx + 5, wy + 5, ww + 14, wh + 14, 7);
    ctx.fill();

    // Frame
    ctx.fillStyle = C.houseWindowFr;
    rrect(ctx, wx - 7, wy - 7, ww + 14, wh + 14, 7);
    ctx.fill();
    ctx.strokeStyle = C.houseWindowOut;
    ctx.lineWidth   = 2.5;
    rrect(ctx, wx - 7, wy - 7, ww + 14, wh + 14, 7);
    ctx.stroke();

    // Pane gradient (sky reflection)
    const paneGrad = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
    paneGrad.addColorStop(0,   C.houseWindowSky);
    paneGrad.addColorStop(1,   C.houseWindow);
    ctx.fillStyle = paneGrad;
    ctx.fillRect(wx, wy, ww, wh);

    // Cross dividers
    ctx.fillStyle = C.houseWindowFr;
    ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
    ctx.fillRect(wx, wy + wh / 2 - 3, ww, 6);

    // Pane outline
    ctx.strokeStyle = C.houseWindowOut;
    ctx.lineWidth   = 1.5;
    ctx.strokeRect(wx, wy, ww, wh);

    // Glint highlight
    ctx.fillStyle = 'rgba(255,255,255,0.60)';
    ctx.beginPath();
    ctx.ellipse(wx + 12, wy + 10, 14, 7, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // ─── Layer: Wooden fence ───────────────────────────────────────────────────

  _drawFence(ctx) {
    ctx.save();
    ctx.lineJoin = 'round';

    const fenceTop   = GROUND_Y - 115;
    const fenceH     = 125;
    const postW      = 20;
    const postH      = fenceH + 24;
    const plankH     = 30;
    const plankGap   = 7;
    const postSpacing = 140;

    const plankY1 = fenceTop + 10;
    const plankY2 = fenceTop + 10 + plankH + plankGap;

    // ── Planks (drawn behind posts) ──
    [plankY1, plankY2].forEach((py, pi) => {
      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, py + 6, VW, plankH);

      // Plank gradient (light on top)
      const pg = ctx.createLinearGradient(0, py, 0, py + plankH);
      pg.addColorStop(0,   C.fencePlankLight);
      pg.addColorStop(0.35, C.fencePlank);
      pg.addColorStop(1,   C.fencePlankDark);
      ctx.fillStyle = pg;
      ctx.fillRect(0, py, VW, plankH);

      // Plank outline (top + bottom edges)
      ctx.strokeStyle = C.fencePlankOut;
      ctx.lineWidth   = 2.5;
      ctx.beginPath();
      ctx.moveTo(0,  py); ctx.lineTo(VW, py);
      ctx.moveTo(0,  py + plankH); ctx.lineTo(VW, py + plankH);
      ctx.stroke();

      // Wood grain
      ctx.strokeStyle = 'rgba(80,40,0,0.12)';
      ctx.lineWidth   = 1.5;
      for (let gx = 10; gx < VW; gx += 24) {
        ctx.beginPath();
        ctx.moveTo(gx,     py + 2);
        ctx.lineTo(gx + 9, py + plankH - 2);
        ctx.stroke();
      }
    });

    // ── Posts ──
    for (let px = 0; px <= VW + postW; px += postSpacing) {
      const pl = px - postW / 2;
      const pt = fenceTop - 2;

      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(pl + 5, pt + 5, postW, postH);

      // Post gradient
      const postGrad = ctx.createLinearGradient(pl, 0, pl + postW, 0);
      postGrad.addColorStop(0,    C.fencePostLight);
      postGrad.addColorStop(0.45, C.fencePost);
      postGrad.addColorStop(1,    C.fencePostDark);
      ctx.fillStyle = postGrad;
      ctx.fillRect(pl, pt, postW, postH);

      // Pointed cap shadow
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.moveTo(pl + postW + 5, pt + 5);
      ctx.lineTo(px + 5,         pt - 26 + 5);
      ctx.lineTo(pl + 5,         pt + 5);
      ctx.closePath();
      ctx.fill();

      // Pointed cap
      const capGrad = ctx.createLinearGradient(pl, pt - 26, pl + postW, pt);
      capGrad.addColorStop(0, C.fencePostLight);
      capGrad.addColorStop(1, C.fencePost);
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.moveTo(pl,       pt);
      ctx.lineTo(px,       pt - 26);
      ctx.lineTo(pl + postW, pt);
      ctx.closePath();
      ctx.fill();

      // Post outline
      ctx.strokeStyle = C.fencePostOut;
      ctx.lineWidth   = 3;
      // Body
      ctx.beginPath();
      ctx.moveTo(pl, pt + postH);
      ctx.lineTo(pl, pt);
      ctx.lineTo(px, pt - 26);
      ctx.lineTo(pl + postW, pt);
      ctx.lineTo(pl + postW, pt + postH);
      ctx.stroke();

      // Nail dots at plank intersections
      [plankY1 + plankH / 2, plankY2 + plankH / 2].forEach((ny) => {
        circle(ctx, px, ny, 3.5, C.fencePostDark);
        circleStroke(ctx, px, ny, 3.5, C.fencePostOut, 1);
      });
    }

    ctx.restore();
  }

  // ─── Layer: Large oak tree (right side) ────────────────────────────────────

  _drawBigTree(ctx) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap  = 'round';

    const tx    = 1700;
    const tBase = GROUND_Y;
    const tTop  = tBase - 640;
    const trW   = 72;

    // ── Drop shadow under canopy ──
    ctx.fillStyle = 'rgba(0,50,0,0.12)';
    ctx.beginPath();
    ctx.ellipse(tx + 30, tBase - 2, 260, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    // ── Root flares ──
    const roots = [
      { ox: -60, ow: 40 },
      {  ox: 55, ow: 36 },
      {  ox:  0, ow: 22 },
    ];
    roots.forEach(({ ox, ow }) => {
      // Shadow
      ctx.fillStyle = C.treeTrunkDark;
      ctx.beginPath();
      ctx.moveTo(tx + ox - ow + 6, tBase + 4);
      ctx.quadraticCurveTo(tx + ox + 6, tBase - 55, tx + 6, tBase - 115);
      ctx.lineTo(tx + 8,            tBase - 75);
      ctx.quadraticCurveTo(tx + ox * 0.5 + 6, tBase - 26, tx + ox + ow + 6, tBase + 4);
      ctx.closePath();
      ctx.fill();

      // Root body
      const rg = ctx.createLinearGradient(tx + ox - ow, tBase - 80, tx + ox + ow, tBase - 80);
      rg.addColorStop(0,   C.treeTrunk);
      rg.addColorStop(0.5, C.treeTrunkLight);
      rg.addColorStop(1,   C.treeTrunkDark);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(tx + ox - ow, tBase);
      ctx.quadraticCurveTo(tx + ox, tBase - 55, tx, tBase - 115);
      ctx.lineTo(tx,            tBase - 75);
      ctx.quadraticCurveTo(tx + ox * 0.5, tBase - 26, tx + ox + ow, tBase);
      ctx.closePath();
      ctx.fill();
    });

    // ── Main trunk ──
    // Trunk shadow offset shape
    ctx.fillStyle = C.treeTrunkDark;
    ctx.beginPath();
    ctx.moveTo(tx - trW / 2 + 10, tBase);
    ctx.bezierCurveTo(
      tx - trW * 0.55 + 10, tBase - 210,
      tx - trW * 0.35 + 10, tBase - 420,
      tx - trW * 0.25 + 10, tTop
    );
    ctx.lineTo(tx + trW * 0.45 + 10, tTop);
    ctx.bezierCurveTo(
      tx + trW * 0.65 + 10, tBase - 410,
      tx + trW * 0.65 + 10, tBase - 205,
      tx + trW / 2 + 10, tBase
    );
    ctx.closePath();
    ctx.fill();

    // Trunk gradient fill
    const trunkGrad = ctx.createLinearGradient(tx - trW, tBase - 300, tx + trW, tBase - 300);
    trunkGrad.addColorStop(0,    C.treeTrunkDark);
    trunkGrad.addColorStop(0.25, C.treeTrunk);
    trunkGrad.addColorStop(0.55, C.treeTrunkLight);
    trunkGrad.addColorStop(1,    C.treeTrunkDark);

    ctx.beginPath();
    ctx.moveTo(tx - trW / 2, tBase);
    ctx.bezierCurveTo(
      tx - trW * 0.55, tBase - 210,
      tx - trW * 0.35, tBase - 420,
      tx - trW * 0.25, tTop
    );
    ctx.lineTo(tx + trW * 0.35, tTop);
    ctx.bezierCurveTo(
      tx + trW * 0.55, tBase - 410,
      tx + trW * 0.55, tBase - 205,
      tx + trW / 2, tBase
    );
    ctx.closePath();
    ctx.fillStyle = trunkGrad;
    ctx.fill();

    // Trunk highlight strip (lit left-centre)
    ctx.fillStyle = C.treeTrunkHL;
    ctx.beginPath();
    ctx.moveTo(tx - 6, tBase - 15);
    ctx.bezierCurveTo(tx - 14, tBase - 200, tx - 4, tBase - 420, tx, tTop);
    ctx.lineTo(tx + 16, tTop);
    ctx.bezierCurveTo(tx + 12, tBase - 410, tx + 8, tBase - 195, tx + 8, tBase - 15);
    ctx.closePath();
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Trunk outline
    ctx.strokeStyle = C.treeTrunkOut;
    ctx.lineWidth   = 4;
    ctx.beginPath();
    ctx.moveTo(tx - trW / 2, tBase);
    ctx.bezierCurveTo(
      tx - trW * 0.55, tBase - 210,
      tx - trW * 0.35, tBase - 420,
      tx - trW * 0.25, tTop
    );
    ctx.moveTo(tx + trW * 0.35, tTop);
    ctx.bezierCurveTo(
      tx + trW * 0.55, tBase - 410,
      tx + trW * 0.55, tBase - 205,
      tx + trW / 2, tBase
    );
    ctx.stroke();

    // Bark texture
    ctx.strokeStyle = 'rgba(30,10,0,0.20)';
    ctx.lineWidth   = 2;
    for (let i = 0; i < 14; i++) {
      const fy = tBase - 50 - i * 44;
      ctx.beginPath();
      ctx.moveTo(tx - trW * 0.28, fy);
      ctx.bezierCurveTo(tx, fy - 10, tx + trW * 0.12, fy + 7, tx + trW * 0.32, fy - 3);
      ctx.stroke();
    }

    // ── Branches ──
    const branches = [
      { sy: tBase - 290, dir: -1, len: 230, thick: 26 },
      { sy: tBase - 390, dir:  1, len: 190, thick: 22 },
      { sy: tBase - 470, dir: -1, len: 155, thick: 18 },
      { sy: tBase - 545, dir:  1, len: 135, thick: 15 },
    ];

    branches.forEach(({ sy, dir, len, thick }) => {
      const bx = tx + dir * trW * 0.28;
      const ex = bx + dir * len;
      const ey = sy - 85;

      // Branch shadow
      ctx.strokeStyle = C.treeTrunkDark;
      ctx.lineWidth   = thick + 6;
      ctx.beginPath();
      ctx.moveTo(bx + 6, sy + 6);
      ctx.quadraticCurveTo(bx + dir * len * 0.5 + 6, sy - 16 + 6, ex + 6, ey + 6);
      ctx.stroke();

      // Branch dark base
      ctx.strokeStyle = C.treeTrunkDark;
      ctx.lineWidth   = thick + 2;
      ctx.beginPath();
      ctx.moveTo(bx, sy);
      ctx.quadraticCurveTo(bx + dir * len * 0.5, sy - 16, ex, ey);
      ctx.stroke();

      // Branch main
      const bGrad = ctx.createLinearGradient(bx, sy, ex, ey);
      bGrad.addColorStop(0, C.treeTrunk);
      bGrad.addColorStop(1, C.treeTrunkLight);
      ctx.strokeStyle = bGrad;
      ctx.lineWidth   = thick;
      ctx.beginPath();
      ctx.moveTo(bx, sy);
      ctx.quadraticCurveTo(bx + dir * len * 0.5, sy - 16, ex, ey);
      ctx.stroke();

      // Branch highlight
      ctx.strokeStyle = C.treeTrunkHL;
      ctx.lineWidth   = thick * 0.3;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(bx - dir * 3, sy - 5);
      ctx.quadraticCurveTo(bx + dir * len * 0.45, sy - 30, ex - dir * 8, ey - 12);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });

    ctx.lineCap = 'butt';

    // ── Canopy — layered blob clusters ──
    // Draw back (darkest) → mid → front (lightest + highlights)

    // Back / shadow blobs
    const backBlobs = [
      [tx,       tTop - 95,  200],
      [tx - 130, tTop +  5,  160],
      [tx + 140, tTop - 10,  150],
      [tx - 180, tTop + 75,  110],
      [tx + 185, tTop + 65,  105],
    ];
    blob(ctx, backBlobs, C.treeCanopyBack, C.treeCanopyOut, 3.5);

    // Mid blobs
    const midBlobs = [
      [tx,       tTop - 80,  185],
      [tx - 115, tTop + 18,  148],
      [tx + 120, tTop + 10,  138],
      [tx - 90,  tTop + 60,  120],
      [tx + 95,  tTop + 52,  115],
      [tx - 170, tTop + 95,  100],
      [tx + 175, tTop + 85,   95],
    ];
    blob(ctx, midBlobs, C.treeCanopyMid, C.treeCanopyOut, 2.5);

    // Front / bright blobs
    const frontBlobs = [
      [tx,       tTop - 55,  160],
      [tx - 75,  tTop + 32,  118],
      [tx + 80,  tTop + 25,  112],
      [tx - 55,  tTop + 85,   95],
      [tx + 60,  tTop + 78,   90],
    ];
    blob(ctx, frontBlobs, C.treeCanopyFront, null, 0);

    // Highlight blobs (top-left lit areas, no outline)
    ctx.fillStyle = C.treeCanopyHL;
    ctx.globalAlpha = 0.55;
    [
      [tx - 40,  tTop - 60,  65],
      [tx - 110, tTop + 30,  48],
      [tx + 30,  tTop - 30,  42],
    ].forEach(([cx, cy, r]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Light specular dots
    ctx.fillStyle = 'rgba(200,255,180,0.40)';
    [
      [tx - 60,  tTop - 55, 22],
      [tx - 120, tTop + 22, 16],
      [tx + 25,  tTop - 28, 18],
    ].forEach(([cx, cy, r]) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.55, -0.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Leaf rustling — subtle animated shimmers in the canopy
    const rustlePositions = [
      [tx - 50,  tTop - 50, 30],
      [tx + 20,  tTop - 20, 24],
      [tx - 100, tTop + 30, 20],
      [tx + 80,  tTop + 40, 22],
    ];
    rustlePositions.forEach(([rcx, rcy, rr], ri) => {
      const rustle = Math.sin(this._t * 2.2 + ri * 1.1) * 0.5 + 0.5;
      ctx.globalAlpha = rustle * 0.20;
      ctx.fillStyle = C.treeCanopyHL;
      ctx.beginPath();
      ctx.arc(rcx, rcy, rr, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  // ─── Layer: Ground & grass ─────────────────────────────────────────────────

  _drawGround(ctx) {
    ctx.save();

    // ── Bright top grass strip (wavy edge) ──
    const grassGrad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 55);
    grassGrad.addColorStop(0,    C.grassBright);
    grassGrad.addColorStop(0.40, C.grassMid);
    grassGrad.addColorStop(0.75, C.grassDark);
    grassGrad.addColorStop(1,    C.grassEdge);
    ctx.fillStyle = grassGrad;

    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 4);
    for (let x = 0; x <= VW; x += 40) {
      const wave = Math.sin(x * 0.010) * 5 + Math.sin(x * 0.025) * 2;
      ctx.lineTo(x, GROUND_Y + wave);
    }
    ctx.lineTo(VW, VH);
    ctx.lineTo(0,  VH);
    ctx.closePath();
    ctx.fill();

    // Grass top edge highlight stroke (bright rim)
    ctx.strokeStyle = C.grassHL;
    ctx.lineWidth   = 4;
    ctx.beginPath();
    for (let x = 0; x <= VW; x += 40) {
      const wave = Math.sin(x * 0.010) * 5 + Math.sin(x * 0.025) * 2;
      x === 0 ? ctx.moveTo(x, GROUND_Y + wave) : ctx.lineTo(x, GROUND_Y + wave);
    }
    ctx.stroke();

    // Grass top dark outline
    ctx.strokeStyle = C.grassEdge;
    ctx.lineWidth   = 2;
    ctx.beginPath();
    for (let x = 0; x <= VW; x += 40) {
      const wave = Math.sin(x * 0.010) * 5 + Math.sin(x * 0.025) * 2;
      x === 0 ? ctx.moveTo(x, GROUND_Y + wave) : ctx.lineTo(x, GROUND_Y + wave);
    }
    ctx.stroke();

    // ── Dirt band ──
    // Fades to near-black at the bottom so gaps in terrain (where the ground
    // falls away) look like they drop into a dark void rather than showing
    // flat brownish dirt all the way to the screen edge.
    const dirtGrad = ctx.createLinearGradient(0, GROUND_Y + 48, 0, VH);
    dirtGrad.addColorStop(0,    C.dirtTop);
    dirtGrad.addColorStop(0.25, C.dirtMid);
    dirtGrad.addColorStop(0.55, C.dirtDark);
    dirtGrad.addColorStop(1,    '#0A0604');
    ctx.fillStyle = dirtGrad;
    ctx.fillRect(0, GROUND_Y + 48, VW, VH - GROUND_Y - 48);

    ctx.restore();
  }

  // ─── Grass tufts ───────────────────────────────────────────────────────────

  _genGrassTufts() {
    const rng = mulberry32(777);
    const tufts = [];
    for (let i = 0; i < 70; i++) {
      tufts.push({
        x: rng() * VW,
        h: 12 + rng() * 20,
        s: 0.8 + rng() * 0.65,
        c: rng() > 0.5 ? C.grassHL : C.grassBright,
      });
    }
    return tufts;
  }

  _drawGrassTufts(ctx) {
    ctx.save();
    ctx.lineWidth = 2.5;
    ctx.lineCap   = 'round';
    this._grassTufts.forEach(({ x, h, s, c }, i) => {
      const base = GROUND_Y + 6;
      // Gentle sway: each tuft uses its index as a phase offset for variety
      const swayPhase = this._t * 1.8 + i * 0.42;
      const sway = Math.sin(swayPhase) * 0.22 + Math.sin(swayPhase * 1.7) * 0.08;
      const sS = s + sway;  // modified lean scale

      ctx.strokeStyle = C.grassEdge;
      ctx.lineWidth   = 3.5;
      [-1, 0, 1].forEach((lean) => {
        ctx.beginPath();
        ctx.moveTo(x + lean * 4, base);
        ctx.quadraticCurveTo(x + lean * 9 * sS, base - h * 0.55, x + lean * 13 * sS, base - h);
        ctx.stroke();
      });
      // Bright top
      ctx.strokeStyle = c;
      ctx.lineWidth   = 2;
      [-1, 0, 1].forEach((lean) => {
        ctx.beginPath();
        ctx.moveTo(x + lean * 4, base);
        ctx.quadraticCurveTo(x + lean * 9 * sS, base - h * 0.55, x + lean * 13 * sS, base - h);
        ctx.stroke();
      });
    });
    ctx.lineCap = 'butt';
    ctx.restore();
  }

  // ─── Flowers ───────────────────────────────────────────────────────────────

  _genFlowers() {
    const rng    = mulberry32(321);
    const colors = [C.flowerYellow, C.flowerRed, C.flowerPink, C.flowerWhite];
    const flowers = [];
    for (let i = 0; i < 26; i++) {
      flowers.push({
        x:     rng() * VW,
        color: colors[Math.floor(rng() * colors.length)],
        s:     0.75 + rng() * 0.55,
      });
    }
    return flowers;
  }

  _drawFlower(ctx, x, y, color, s) {
    const r = 6 * s;

    // Petal shadow
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
      ctx.beginPath();
      ctx.ellipse(
        x + Math.cos(a) * r * 1.65 + 2,
        y + Math.sin(a) * r * 1.65 + 2,
        r, r * 0.62, a, 0, Math.PI * 2
      );
      ctx.fill();
    }

    // Petals
    ctx.fillStyle = color;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
      ctx.beginPath();
      ctx.ellipse(
        x + Math.cos(a) * r * 1.65,
        y + Math.sin(a) * r * 1.65,
        r, r * 0.62, a, 0, Math.PI * 2
      );
      ctx.fill();
    }

    // Petal outline
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth   = 1;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
      ctx.beginPath();
      ctx.ellipse(
        x + Math.cos(a) * r * 1.65,
        y + Math.sin(a) * r * 1.65,
        r, r * 0.62, a, 0, Math.PI * 2
      );
      ctx.stroke();
    }

    // Centre
    circle(ctx, x, y, r * 0.95, C.flowerCentre);
    circleStroke(ctx, x, y, r * 0.95, 'rgba(0,0,0,0.30)', 1.5);
    // Centre shine
    circle(ctx, x - r * 0.25, y - r * 0.25, r * 0.28, 'rgba(255,255,200,0.65)');
  }

  _drawFlowers(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    this._flowers.forEach(({ x, color, s }) => {
      const stemTop = GROUND_Y - 22 * s;
      const base    = GROUND_Y + 5;

      // Stem shadow
      ctx.strokeStyle = C.grassEdge;
      ctx.lineWidth   = 3.5;
      ctx.beginPath();
      ctx.moveTo(x + 2, base + 2);
      ctx.lineTo(x + 2, stemTop + 2);
      ctx.stroke();

      // Stem
      ctx.strokeStyle = C.flowerStem;
      ctx.lineWidth   = 2.5;
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.lineTo(x, stemTop);
      ctx.stroke();

      this._drawFlower(ctx, x, stemTop, color, s);
    });
    ctx.restore();
  }
}
