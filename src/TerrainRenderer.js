/**
 * TerrainRenderer.js
 *
 * Draws terrain platforms using pure Canvas 2D — no images.
 * Each platform type has a distinct cartoon visual style.
 *
 * Platform types and their looks:
 *   'ground'  — green grass cap with layered brown dirt sides/bottom
 *   'wood'    — warm-brown wooden planks with horizontal grain
 *   'branch'  — tapered tree branch, bark texture, knots
 *   'pipe'    — grey-blue PVC cylinder with end caps and rim highlight
 *   'stone'   — rough grey rock with irregular edge chips and cracks
 */

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  // Ground
  grassCap:    '#5DBB3F',
  grassCapHL:  '#7DD858',
  grassCapDark:'#4A9A30',
  dirt1:       '#8B6355',
  dirt2:       '#7A5442',
  dirt3:       '#6B4332',
  dirtHL:      '#A07860',

  // Wood
  woodFace:    '#C8864A',
  woodFaceHL:  '#E8A870',
  woodFaceDark:'#A06030',
  woodEdgeTop: '#DDA060',
  woodEdgeBot: '#885025',
  woodGrain:   'rgba(80,40,10,0.18)',
  woodKnot:    'rgba(80,40,10,0.35)',

  // Branch
  barkMid:     '#7A5028',
  barkDark:    '#5A3818',
  barkHL:      '#A07840',
  barkMoss:    '#6A8A30',
  barkGrain:   'rgba(40,20,5,0.2)',

  // Pipe
  pipeBody:    '#8AABB8',
  pipeBodyHL:  '#AECCDA',
  pipeBodyDark:'#607888',
  pipeRim:     '#6A9AAA',
  pipeCap:     '#A8C8D8',
  pipeCapDark: '#507080',
  pipeSeam:    'rgba(40,60,80,0.25)',

  // Stone
  stone1:      '#9AA0A6',
  stone2:      '#7A8088',
  stone3:      '#626870',
  stoneHL:     '#B8C0C8',
  stoneMoss:   '#7A9060',
  stoneCrack:  'rgba(40,40,50,0.3)',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Seeded pseudo-random.  Returns a deterministic rng function. */
function seededRng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

/**
 * Draw a rounded-rectangle path without using ctx.roundRect
 * (not available in all browser versions).
 */
function rrect(ctx, x, y, w, h, r) {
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

// ─── TerrainRenderer class ────────────────────────────────────────────────────

export class TerrainRenderer {
  /**
   * Draw all platforms in a Terrain instance.
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('./Terrain.js').Terrain} terrain
   */
  draw(ctx, terrain) {
    for (const platform of terrain.platforms) {
      ctx.save();
      switch (platform.type) {
        case 'ground': this._drawGround(ctx, platform); break;
        case 'wood':   this._drawWood(ctx, platform);   break;
        case 'branch': this._drawBranch(ctx, platform); break;
        case 'pipe':   this._drawPipe(ctx, platform);   break;
        case 'stone':  this._drawStone(ctx, platform);  break;
        default:
          // Fallback: plain grey box so unknown types are still visible
          ctx.fillStyle = '#888';
          ctx.fillRect(platform.x, platform.y, platform.width, platform.height);
      }
      ctx.restore();
    }
  }

  // ─── Type: ground ───────────────────────────────────────────────────────────

  _drawGround(ctx, { x, y, width: w, height: h }) {
    const capH = Math.min(22, h * 0.25);

    // --- Dirt body ---
    // Layered vertical gradient feel via three rects
    ctx.fillStyle = C.dirt1;
    ctx.fillRect(x, y + capH, w, h - capH);

    ctx.fillStyle = C.dirt2;
    ctx.fillRect(x, y + capH + (h - capH) * 0.4, w, (h - capH) * 0.6);

    ctx.fillStyle = C.dirt3;
    ctx.fillRect(x, y + capH + (h - capH) * 0.75, w, (h - capH) * 0.25);

    // Dirt highlight (left & top edge of dirt)
    ctx.fillStyle = C.dirtHL;
    ctx.fillRect(x, y + capH, 4, h - capH);

    // Small soil texture dots (deterministic)
    const rng = seededRng(Math.round(x + y));
    ctx.fillStyle = C.dirt3;
    for (let i = 0; i < Math.min(30, w * 0.05); i++) {
      const dx = rng() * w;
      const dy = capH + rng() * (h - capH);
      const dr = 2 + rng() * 4;
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }

    // --- Grass cap ---
    // Wavy top edge
    ctx.fillStyle = C.grassCap;
    ctx.beginPath();
    ctx.moveTo(x, y + capH);
    // Waves across the top
    const steps = Math.max(4, Math.floor(w / 30));
    for (let i = 0; i <= steps; i++) {
      const px = x + (w / steps) * i;
      const wave = Math.sin(px * 0.06) * 3;
      ctx.lineTo(px, y + wave);
    }
    ctx.lineTo(x + w, y + capH);
    ctx.closePath();
    ctx.fill();

    // Grass highlight strip
    ctx.fillStyle = C.grassCapHL;
    ctx.beginPath();
    ctx.moveTo(x, y + capH * 0.45);
    for (let i = 0; i <= steps; i++) {
      const px = x + (w / steps) * i;
      const wave = Math.sin(px * 0.06) * 3;
      ctx.lineTo(px, y + wave);
    }
    ctx.lineTo(x + w, y + capH * 0.45);
    ctx.closePath();
    ctx.fill();

    // Grass dark underside
    ctx.fillStyle = C.grassCapDark;
    ctx.beginPath();
    ctx.moveTo(x, y + capH);
    ctx.lineTo(x + w, y + capH);
    ctx.lineTo(x + w, y + capH + 5);
    ctx.lineTo(x, y + capH + 5);
    ctx.closePath();
    ctx.fill();

    // Mini grass blades
    ctx.strokeStyle = C.grassCapHL;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const rng2 = seededRng(Math.round(x * 3 + y));
    for (let i = 0; i < Math.min(w / 18, 60); i++) {
      const bx = x + rng2() * w;
      const wave = Math.sin(bx * 0.06) * 3;
      const by = y + wave;
      const bh = 6 + rng2() * 9;
      const lean = (rng2() - 0.5) * 8;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + lean, by - bh * 0.6, bx + lean * 1.5, by - bh);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  // ─── Type: wood ─────────────────────────────────────────────────────────────

  _drawWood(ctx, { x, y, width: w, height: h }) {
    const plankH = Math.max(14, Math.floor(h / Math.max(1, Math.round(h / 22))));
    const numPlanks = Math.ceil(h / plankH);

    for (let pi = 0; pi < numPlanks; pi++) {
      const py = y + pi * plankH;
      const ph = Math.min(plankH, y + h - py);
      if (ph <= 0) break;

      // Alternate planks very slightly in lightness for depth
      const shade = pi % 2 === 0 ? 0 : -12;
      ctx.fillStyle = shade === 0 ? C.woodFace : C.woodFaceDark;
      ctx.fillRect(x, py, w, ph);

      // Top highlight of each plank
      ctx.fillStyle = C.woodEdgeTop;
      ctx.fillRect(x, py, w, Math.min(4, ph * 0.25));

      // Bottom shadow of each plank
      ctx.fillStyle = C.woodEdgeBot;
      ctx.fillRect(x, py + ph - 3, w, Math.min(3, ph * 0.2));

      // Grain lines
      ctx.strokeStyle = C.woodGrain;
      ctx.lineWidth = 1.2;
      const rng = seededRng(Math.round(x + py * 7));
      const grainCount = Math.floor(w / 28);
      for (let gi = 0; gi < grainCount; gi++) {
        const gx = x + (w / grainCount) * gi + rng() * (w / grainCount);
        const skew = (rng() - 0.5) * 12;
        ctx.beginPath();
        ctx.moveTo(gx, py);
        ctx.bezierCurveTo(gx + skew * 0.3, py + ph * 0.3, gx + skew * 0.7, py + ph * 0.7, gx + skew, py + ph);
        ctx.stroke();
      }

      // Occasional knot
      const rng2 = seededRng(Math.round(x * 2 + py * 13));
      if (rng2() < 0.2) {
        const kx = x + 20 + rng2() * (w - 40);
        const ky = py + ph / 2;
        const kr = Math.min(ph * 0.35, 7);
        ctx.fillStyle = C.woodKnot;
        ctx.beginPath();
        ctx.ellipse(kx, ky, kr * 1.5, kr, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = C.woodKnot;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(kx, ky, kr * 2.5, kr * 1.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // --- Left & right bevel edges ---
    ctx.fillStyle = C.woodFaceDark;
    ctx.fillRect(x, y, 5, h);
    ctx.fillStyle = C.woodFaceHL;
    ctx.fillRect(x, y, 3, h);

    ctx.fillStyle = C.woodEdgeBot;
    ctx.fillRect(x + w - 5, y, 5, h);

    // Top face bevel
    ctx.fillStyle = C.woodFaceHL;
    ctx.fillRect(x, y, w, 3);

    // Bottom face bevel
    ctx.fillStyle = C.woodEdgeBot;
    ctx.fillRect(x, y + h - 4, w, 4);
  }

  // ─── Type: branch ───────────────────────────────────────────────────────────

  _drawBranch(ctx, { x, y, width: w, height: h }) {
    // A branch tapers: wider in the middle, narrower at both ends
    const mid = x + w / 2;
    const taper = h * 0.28;   // how many px thinner at each end vs centre

    // Shadow pass
    ctx.fillStyle = C.barkDark;
    ctx.beginPath();
    ctx.moveTo(x,     y + taper + 3);
    ctx.bezierCurveTo(mid, y + 3,     mid, y + 3,     x + w, y + taper + 3);
    ctx.bezierCurveTo(mid, y + h - 3, mid, y + h - 3, x,     y + h - taper + 3);
    ctx.closePath();
    ctx.fill();

    // Main bark body
    ctx.fillStyle = C.barkMid;
    ctx.beginPath();
    ctx.moveTo(x,     y + taper);
    ctx.bezierCurveTo(mid, y,     mid, y,     x + w, y + taper);
    ctx.bezierCurveTo(mid, y + h, mid, y + h, x,     y + h - taper);
    ctx.closePath();
    ctx.fill();

    // Top highlight
    ctx.fillStyle = C.barkHL;
    ctx.beginPath();
    ctx.moveTo(x,     y + taper);
    ctx.bezierCurveTo(mid, y,     mid, y,     x + w, y + taper);
    ctx.bezierCurveTo(mid, y + h * 0.28, mid, y + h * 0.28, x, y + taper + h * 0.22);
    ctx.closePath();
    ctx.fill();

    // Bark grain lines
    ctx.strokeStyle = C.barkGrain;
    ctx.lineWidth = 1.5;
    const rng = seededRng(Math.round(x + y * 3));
    for (let i = 0; i < Math.floor(w / 30); i++) {
      const gx = x + rng() * w;
      const gy = y + taper * 0.5 + rng() * (h - taper);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.bezierCurveTo(
        gx + 15, gy + (rng() - 0.5) * 12,
        gx + 30, gy + (rng() - 0.5) * 12,
        gx + 45, gy + (rng() - 0.5) * 6
      );
      ctx.stroke();
    }

    // Moss patches (scattered green dots near the top)
    ctx.fillStyle = C.barkMoss;
    const rng2 = seededRng(Math.round(x * 5 + y));
    for (let i = 0; i < Math.floor(w / 40); i++) {
      const mx = x + 10 + rng2() * (w - 20);
      const my = y + taper * 0.4 + rng2() * (h * 0.3);
      const mr = 3 + rng2() * 4;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ─── Type: pipe ─────────────────────────────────────────────────────────────

  _drawPipe(ctx, { x, y, width: w, height: h }) {
    const rimH = Math.min(12, h * 0.18);
    const bodyH = h - rimH * 2;

    // ── Pipe body ──
    // Main cylinder face
    const bodyGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    bodyGrad.addColorStop(0,    C.pipeBodyDark);
    bodyGrad.addColorStop(0.22, C.pipeBodyHL);
    bodyGrad.addColorStop(0.55, C.pipeBody);
    bodyGrad.addColorStop(0.82, C.pipeBodyDark);
    bodyGrad.addColorStop(1,    C.pipeBodyDark);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(x, y + rimH, w, bodyH);

    // Seam lines (PVC section joins)
    ctx.strokeStyle = C.pipeSeam;
    ctx.lineWidth = 2;
    const segW = Math.max(80, w / 3);
    for (let sx = x + segW; sx < x + w; sx += segW) {
      ctx.beginPath();
      ctx.moveTo(sx, y + rimH);
      ctx.lineTo(sx, y + rimH + bodyH);
      ctx.stroke();
    }

    // Centre highlight line
    ctx.strokeStyle = 'rgba(200,230,255,0.6)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 4, y + rimH + bodyH * 0.3);
    ctx.lineTo(x + w - 4, y + rimH + bodyH * 0.3);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // ── Rim caps (top and bottom) ──
    [y, y + rimH + bodyH].forEach((ry) => {
      // Rim body
      ctx.fillStyle = C.pipeRim;
      ctx.fillRect(x - 4, ry, w + 8, rimH);

      // Rim top highlight
      ctx.fillStyle = C.pipeCap;
      ctx.fillRect(x - 4, ry, w + 8, 4);

      // Rim bottom shadow
      ctx.fillStyle = C.pipeCapDark;
      ctx.fillRect(x - 4, ry + rimH - 4, w + 8, 4);

      // Rim vertical gradient sheen
      const rg = ctx.createLinearGradient(x - 4, 0, x + w + 4, 0);
      rg.addColorStop(0,    'rgba(80,110,130,0.5)');
      rg.addColorStop(0.25, 'rgba(200,230,250,0.4)');
      rg.addColorStop(0.6,  'rgba(80,110,130,0.2)');
      rg.addColorStop(1,    'rgba(40,70,90,0.5)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - 4, ry, w + 8, rimH);
    });
  }

  // ─── Type: stone ────────────────────────────────────────────────────────────

  _drawStone(ctx, { x, y, width: w, height: h }) {
    const rng = seededRng(Math.round(x * 3 + y * 7));

    // ── Base stone shape with slightly chipped corners ──
    const chip = Math.min(14, w * 0.06, h * 0.12);

    ctx.fillStyle = C.stone2;
    ctx.beginPath();
    ctx.moveTo(x + chip,     y);
    ctx.lineTo(x + w - chip, y);
    ctx.lineTo(x + w,        y + chip);
    ctx.lineTo(x + w,        y + h - chip);
    ctx.lineTo(x + w - chip, y + h);
    ctx.lineTo(x + chip,     y + h);
    ctx.lineTo(x,            y + h - chip);
    ctx.lineTo(x,            y + chip);
    ctx.closePath();
    ctx.fill();

    // Lighter face (top-left area)
    ctx.fillStyle = C.stone1;
    ctx.beginPath();
    ctx.moveTo(x + chip,       y);
    ctx.lineTo(x + w - chip,   y);
    ctx.lineTo(x + w,          y + chip);
    ctx.lineTo(x + w * 0.55,   y + h * 0.5);
    ctx.lineTo(x,              y + h * 0.45);
    ctx.lineTo(x,              y + chip);
    ctx.closePath();
    ctx.fill();

    // Highlight (top-left glint)
    ctx.fillStyle = C.stoneHL;
    ctx.beginPath();
    ctx.moveTo(x + chip,     y);
    ctx.lineTo(x + w * 0.4,  y);
    ctx.lineTo(x + w * 0.25, y + h * 0.22);
    ctx.lineTo(x,            y + h * 0.25);
    ctx.lineTo(x,            y + chip);
    ctx.closePath();
    ctx.fill();

    // Dark shadow bottom-right
    ctx.fillStyle = C.stone3;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.55,   y + h * 0.5);
    ctx.lineTo(x + w,          y + h * 0.45);
    ctx.lineTo(x + w,          y + h - chip);
    ctx.lineTo(x + w - chip,   y + h);
    ctx.lineTo(x + chip,       y + h);
    ctx.lineTo(x,              y + h - chip);
    ctx.lineTo(x,              y + h * 0.45);
    ctx.closePath();
    ctx.fill();

    // ── Internal rock colour variation (random blotches) ──
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = C.stone3;
    for (let i = 0; i < 6; i++) {
      const bx = x + chip + rng() * (w - chip * 2);
      const by = y + chip + rng() * (h - chip * 2);
      const br = 8 + rng() * 20;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ── Crack lines ──
    ctx.strokeStyle = C.stoneCrack;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    const crackCount = 2 + Math.floor(rng() * 2);
    for (let ci = 0; ci < crackCount; ci++) {
      const sx2 = x + chip + rng() * (w - chip * 2);
      const sy2 = y + chip + rng() * (h - chip * 2);
      ctx.beginPath();
      ctx.moveTo(sx2, sy2);
      let cx2 = sx2, cy2 = sy2;
      for (let seg = 0; seg < 3; seg++) {
        cx2 += (rng() - 0.5) * 40;
        cy2 += (rng() - 0.3) * 25;
        cx2 = Math.max(x + 2, Math.min(x + w - 2, cx2));
        cy2 = Math.max(y + 2, Math.min(y + h - 2, cy2));
        ctx.lineTo(cx2, cy2);
      }
      ctx.stroke();
    }

    // ── Moss patches (top surface) ──
    ctx.fillStyle = C.stoneMoss;
    ctx.globalAlpha = 0.55;
    const mossCount = 2 + Math.floor(rng() * 3);
    for (let mi = 0; mi < mossCount; mi++) {
      const mx = x + chip + rng() * (w - chip * 2);
      const my = y + 3 + rng() * (h * 0.25);
      const mr = 4 + rng() * 9;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
  }
}
