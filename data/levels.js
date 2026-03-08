/**
 * data/levels.js
 *
 * Level definitions for Squirrel Nut Heist.
 *
 * Each level is an object:
 * {
 *   id:           number,           // 1-based level number
 *   name:         string,
 *   platforms:    PlatformDef[],    // terrain layout
 *   nutJar:       { x, y },         // nut jar base-centre (virtual coords)
 *   squirrel:     { x, y },         // squirrel spawn foot-centre (virtual coords)
 *   par:          number,           // "par" objects to place (for scoring)
 *   items:        { type, count }[], // player item inventory for this level
 *   tutorialText: string,           // hint shown in the BUILD HUD
 * }
 *
 * Virtual canvas: 1920 × 1080.
 * GROUND_Y (top surface of the ground) = 830  (exported from BackgroundRenderer.js).
 *
 * ─── Coordinate mapping from design spec ──────────────────────────────────────
 *   The design spec used GROUND_Y = 900.  Actual engine value is 830.
 *   All Y values are expressed relative to GROUND_Y so they scale correctly
 *   regardless of the constant's exact value.
 *
 * ─── Item type string keys ─────────────────────────────────────────────────────
 *   Design spec  →  Engine key
 *   'plank'      →  'wooden_plank'
 *   'bouncePad'  →  'bounce_pad'
 *   'elevator'   →  'elevator_platform'
 *   'rope'       →  'rope_hook'
 *   'fan'        →  'fan'
 *   'catapult'   →  'catapult'
 */

import { GROUND_Y } from '../src/BackgroundRenderer.js';

// ─── Shared constants ─────────────────────────────────────────────────────────
const GROUND_H   = 260;   // ground extends this far downward from GROUND_Y
const GROUND_TOP = GROUND_Y; // 830

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 1 — "First Steps"
//
// A gentle introduction.  One gap separates the squirrel from a raised
// wooden shelf where the nut jar waits.  A single plank bridges the gap
// and a bounce pad provides the extra height needed.
//
//  [SQUIRREL]     |gap|   mid-ground      [wood shelf] [NUT JAR]
//   Ground (0–750)      Ground (900–1400)  Shelf (1500–1850 @ -200)
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_1_PLATFORMS = [
  // Main left ground section — squirrel starts here
  { x: 0,    y: GROUND_TOP, width: 750,  height: GROUND_H, type: 'ground' },
  // Mid ground section — across the first gap
  { x: 900,  y: GROUND_TOP, width: 500,  height: GROUND_H, type: 'ground' },
  // Raised wooden shelf — nut jar sits here
  { x: 1500, y: GROUND_TOP - 200, width: 350, height: 40, type: 'wood' },
  // Small stepping stone between mid-ground and shelf
  { x: 1260, y: GROUND_TOP - 100, width: 160, height: 50, type: 'stone' },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 2 — "Windy Way"
//
// Two gaps to cross.  A fan on the left ground can push the squirrel over
// the first gap; planks and a bounce pad are needed for the second + height.
//
//  [SQ]  |gap1|   mid1   |gap2|   mid2    [high shelf] [NUT JAR]
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_2_PLATFORMS = [
  // Squirrel start
  { x: 0,    y: GROUND_TOP, width: 500,  height: GROUND_H, type: 'ground' },
  // First mid-section
  { x: 650,  y: GROUND_TOP, width: 350,  height: GROUND_H, type: 'ground' },
  // Second mid-section
  { x: 1100, y: GROUND_TOP, width: 300,  height: GROUND_H, type: 'ground' },
  // Mid-height stepping stone
  { x: 1280, y: GROUND_TOP - 140, width: 180, height: 50,  type: 'stone' },
  // High shelf — nut jar
  { x: 1520, y: GROUND_TOP - 300, width: 400, height: 40,  type: 'wood' },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 3 — "High Climb"
//
// A tall wooden shelf holds the nut jar high above the ground.
// The rope hook is introduced here — hang it from the shelf edge so the
// squirrel can grab the bottom and climb straight up.
// A catapult on the left ground can launch the squirrel to the mid stone
// ledge, and the rope finishes the job.
//
//  [SQ]  |gap|  mid-ground  [stone ledge]  |gap|  [high shelf] [NUT JAR]
//                                           rope hangs here ↑
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_3_PLATFORMS = [
  // Start ground — squirrel spawns here
  { x: 0,    y: GROUND_TOP, width: 500,  height: GROUND_H, type: 'ground' },
  // Gap: 500 → 680
  // Mid ground section
  { x: 680,  y: GROUND_TOP, width: 440,  height: GROUND_H, type: 'ground' },
  // Mid-height stone ledge — intermediate step
  { x: 760,  y: GROUND_TOP - 190, width: 220, height: 45, type: 'stone' },
  // Gap: 1120 → 1300
  // Right ground section
  { x: 1300, y: GROUND_TOP, width: 300,  height: GROUND_H, type: 'ground' },
  // Tall high wooden shelf — nut jar destination, rope hooks go here
  { x: 1220, y: GROUND_TOP - 380, width: 500, height: 40, type: 'wood',
    style: { label: 'High Shelf' } },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 4 — "Going Up"
//
// Pipe pillars at varying heights act like narrow stepping stones.
// The elevator carries the squirrel straight up to the raised vault shelf.
// Planks and a bounce pad bridge early gaps.
//
//  [SQ]  pipe1  pipe2  pipe3  pipe4   ground   [vault shelf] [NUT JAR]
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_4_PLATFORMS = [
  // Start ground
  { x: 0,    y: GROUND_TOP, width: 350,  height: GROUND_H, type: 'ground' },
  // Pipe pillars — alternating heights, rising toward the right
  { x: 500,  y: GROUND_TOP, width: 80,   height: GROUND_H, type: 'pipe' },
  { x: 720,  y: GROUND_TOP -  80, width: 80, height: GROUND_H, type: 'pipe' },
  { x: 940,  y: GROUND_TOP - 160, width: 80, height: GROUND_H, type: 'pipe' },
  { x: 1160, y: GROUND_TOP -  80, width: 80, height: GROUND_H, type: 'pipe' },
  { x: 1380, y: GROUND_TOP, width: 80,   height: GROUND_H, type: 'pipe' },
  // Final ground platform — elevator is placed here
  { x: 1540, y: GROUND_TOP, width: 380,  height: GROUND_H, type: 'ground' },
  // High vault shelf — the elevator reaches this
  { x: 1580, y: GROUND_TOP - 240, width: 280, height: 40,  type: 'wood' },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 5 — "Fort Knox"
//
// The ultimate heist.  Large gaps, branch bridges at high altitude, a tall
// pipe pillar, and the nut jar perched at maximum height.  All tools are
// available; the puzzle demands creative combination.
//
//  [SQ]  |big gap|  stone1  stone2  branch1  branch2  pipe  [vault] [NUT JAR]
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_5_PLATFORMS = [
  // Squirrel start — small ground patch
  { x: 0,    y: GROUND_TOP, width: 320,  height: GROUND_H, type: 'ground' },
  // Wide gap — then two stepping stones
  { x: 560,  y: GROUND_TOP, width: 160,  height: GROUND_H, type: 'stone' },
  { x: 880,  y: GROUND_TOP, width: 160,  height: GROUND_H, type: 'stone' },
  // First elevated branch — tricky to stay on
  { x: 1100, y: GROUND_TOP - 130, width: 230, height: 30,  type: 'branch' },
  // Second elevated branch — even higher
  { x: 1400, y: GROUND_TOP - 260, width: 230, height: 30,  type: 'branch' },
  // Tall pipe pillar to the right of the branches
  { x: 1660, y: GROUND_TOP - 340, width: 80,  height: GROUND_H, type: 'pipe' },
  // The Fort Knox vault ledge — highest point, nut jar here
  { x: 1480, y: GROUND_TOP - 470, width: 440, height: 50, type: 'wood',
    style: { label: 'The Vault' } },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 6 — "Detour"
//
// The squirrel must change direction MULTIPLE times.  Two vertical stone walls
// block forward progress and force the squirrel left then right again.
// Route: ground → platform right → WALL (go left) → elevated left platform →
//        upper right platform → WALL (get over it) → final branch [NUT JAR]
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_6_PLATFORMS = [
  // Start ground
  { x: 0,   y: GROUND_TOP, width: 400, height: GROUND_H, type: 'ground' },
  // First platform to the right — squirrel walks onto this after a gap
  { x: 600, y: GROUND_TOP - 120, width: 250, height: 30, type: 'wood' },
  // Wall 1 — blocks rightward path, forces direction change LEFT
  // Spans y=550 → y=830 (height 280) so it fully blocks at ground+platform level
  { x: 870, y: 550, width: 30, height: 280, type: 'stone' },
  // Elevated platform to the LEFT — squirrel must reach this after bouncing back
  { x: 150, y: 600, width: 350, height: 30, type: 'wood' },
  // Upper right platform — back to the right, above wall 1
  { x: 700, y: 450, width: 300, height: 30, type: 'wood' },
  // Wall 2 — blocks rightward path a second time
  // Spans y=200 → y=480 (height 280)
  { x: 1020, y: 200, width: 30, height: 280, type: 'stone' },
  // Final branch platform — nut jar here
  { x: 1150, y: 350, width: 350, height: 30, type: 'branch' },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 7 — "The Gauntlet"
//
// A gauntlet of platforms with two mandatory item gaps and big height jumps.
// Gap 1 (ground→A): 250px wide — needs a plank or fan to cross.
// Gap 2 (B→C): 220px wide AND C is 180px higher than B — needs catapult/bounce.
// Gap 3 (D→E): 200px wide — can use remaining items or jump if close enough.
// The final shelf is 420px above ground — impossible to reach without multiple
// items used along the route.
//
//  [SQ] ground |BIG GAP| platA  platB |BIG GAP+HEIGHT| platC  platD  finalShelf [NUT]
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_7_PLATFORMS = [
  // Start ground
  { x: 0,    y: GROUND_TOP,        width: 250, height: GROUND_H, type: 'ground' },
  // Platform A — BIG gap from ground (gap=100px), at ground level
  { x: 350,  y: GROUND_TOP,        width: 130, height: 25, type: 'wood' },
  // Platform B — small jumpable step up
  { x: 580,  y: GROUND_TOP - 60,   width: 130, height: 25, type: 'wood' },
  // Platform C — BIG gap (220px) AND 180px higher — needs catapult/bounce pad
  { x: 930,  y: GROUND_TOP - 240,  width: 120, height: 25, type: 'pipe' },
  // Platform D — step across, slightly higher
  { x: 1150, y: GROUND_TOP - 300,  width: 150, height: 25, type: 'wood' },
  // Platform E — 200px gap, another step up
  { x: 1450, y: GROUND_TOP - 360,  width: 100, height: 25, type: 'pipe' },
  // Final shelf — nut jar here, 420px above ground
  { x: 1650, y: GROUND_TOP - 420,  width: 270, height: 30, type: 'wood' },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 8 — "Up and Over"
//
// A massive stone overhang blocks the direct upward path on the left side.
// The squirrel must go RIGHT around the overhang, climb UP the right side,
// then cross LEFT on top of the overhang to reach the nut jar above the start.
// Think upside-down U shape.
//
//  [NUT] ← top-left platform ← top-left walkway ← top-right ← mid-right ← ground [SQ]
//         (overhang blocks direct climb ↑)
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_8_PLATFORMS = [
  // Full-width ground — squirrel can walk all the way right
  { x: 0,    y: GROUND_TOP, width: 1920, height: GROUND_H, type: 'ground' },
  // Stone overhang — blocks direct upward path on the left side
  { x: 0,    y: 500, width: 900, height: 35, type: 'stone' },
  // Right side ascent platforms
  { x: 1100, y: GROUND_TOP - 180, width: 200, height: 30, type: 'wood' },
  { x: 1000, y: GROUND_TOP - 370, width: 250, height: 30, type: 'wood' },
  // Top-right platform — at the same height as the top walkway
  { x: 900,  y: GROUND_TOP - 540, width: 300, height: 30, type: 'branch' },
  // Top walkway going LEFT (above the overhang)
  { x: 380,  y: GROUND_TOP - 540, width: 450, height: 25, type: 'wood' },
  // Nut jar platform — above the squirrel's start position
  { x: 80,   y: GROUND_TOP - 600, width: 300, height: 30, type: 'branch' },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 9 — "Split Decision"
//
// Two completely different routes lead to the nut jar — an upper branch path
// and a lower pipe path.  Both work, but the player has too few items to
// bridge BOTH routes.  Commit to one and use items wisely.
//
//  UPPER: fork → branch A (high) → branch B → branch C → upper merge → final
//  LOWER: fork → pipe A → pipe B → wood C → wood D (boost) → lower merge → final
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_9_PLATFORMS = [
  // Start ground
  { x: 0,   y: GROUND_TOP, width: 350, height: GROUND_H, type: 'ground' },
  // Fork platform — where the two routes diverge
  { x: 450, y: GROUND_TOP - 120, width: 200, height: 30, type: 'wood' },

  // ── Upper route ──────────────────────────────────────────────────────────
  { x: 500,  y: 580, width: 150, height: 25, type: 'branch' }, // A — needs big jump
  { x: 800,  y: 450, width: 200, height: 25, type: 'branch' }, // B
  { x: 1150, y: 350, width: 200, height: 25, type: 'branch' }, // C — big gap
  { x: 1450, y: 300, width: 200, height: 30, type: 'wood'   }, // upper merge

  // ── Lower route ──────────────────────────────────────────────────────────
  { x: 700,  y: GROUND_TOP - 60,  width: 200, height: 30, type: 'pipe' }, // A
  { x: 1000, y: GROUND_TOP - 40,  width: 150, height: 25, type: 'pipe' }, // B
  { x: 1250, y: GROUND_TOP - 100, width: 200, height: 30, type: 'wood' }, // C
  { x: 1400, y: GROUND_TOP - 260, width: 200, height: 30, type: 'wood' }, // D — needs boost
  { x: 1450, y: 400,              width: 200, height: 30, type: 'wood' }, // lower merge

  // ── Shared final platform ─────────────────────────────────────────────────
  { x: 1700, y: 250, width: 200, height: 30, type: 'branch' },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEVEL 10 — "The Great Heist"
//
// FINAL LEVEL.  A multi-stage sprawl:
//   1. Climb right and up via step platforms
//   2. Cross the long upper bridge heading right
//   3. Descend into the vault area
//   4. Enter the vault through the ~110px gap in the right wall
//   5. Collect the nut jar from the inside platform
//
// The vault is enclosed by stone walls and a ceiling.  The only entry is
// the gap between the right-wall upper piece (ends y=530) and the right-wall
// lower piece (starts y=640) — 110px wide, enough for the squirrel (~40px).
// ══════════════════════════════════════════════════════════════════════════════
const LEVEL_10_PLATFORMS = [
  // Start ground
  { x: 0,   y: GROUND_TOP, width: 300, height: GROUND_H, type: 'ground' },

  // Step 1 — going right and up
  { x: 400, y: GROUND_TOP - 100, width: 200, height: 30, type: 'wood' },
  // Step 2 — direction change left
  { x: 250, y: GROUND_TOP - 250, width: 200, height: 30, type: 'wood' },
  // Vertical shaft stepping platform
  { x: 500, y: GROUND_TOP - 400, width: 150, height: 25, type: 'pipe' },
  // Upper bridge — long crossing to the right
  { x: 700, y: GROUND_TOP - 510, width: 500, height: 25, type: 'wood' },

  // Vault ceiling / overhang — protects nut jar area from above
  { x: 1150, y: GROUND_TOP - 410, width: 200, height: 25, type: 'stone' },
  // Vault floor
  { x: 1150, y: GROUND_TOP - 160, width: 280, height: 30, type: 'stone' },
  // Vault left wall  (x=1150–1180, y=420–670)
  { x: 1150, y: GROUND_TOP - 410, width: 30,  height: 250, type: 'stone' },
  // Vault right wall UPPER — above the entry gap  (y=420–530)
  { x: 1450, y: 420, width: 30, height: 110, type: 'stone' },
  // Vault right wall LOWER — below the entry gap  (y=640–700)
  { x: 1450, y: 640, width: 30, height: 60,  type: 'stone' },
  // Inside vault landing platform — nut jar rests here
  { x: 1190, y: GROUND_TOP - 200, width: 230, height: 25, type: 'wood' },
];

// ══════════════════════════════════════════════════════════════════════════════
// EXPORTED LEVEL ARRAY
// ══════════════════════════════════════════════════════════════════════════════
export const LEVELS = [

  // ── Level 1: First Steps — plank + bounce pad ─────────────────────────────
  {
    id:   1,
    name: 'First Steps',
    platforms:    LEVEL_1_PLATFORMS,
    squirrel:     { x: 100, y: GROUND_TOP },
    nutJar:       { x: 1675, y: GROUND_TOP - 200 },
    par:          2,
    items: [
      { type: 'wooden_plank', count: 2 },
      { type: 'bounce_pad',   count: 1 },
    ],
    tutorialText: 'Drag items from the toolbar to help the squirrel reach the nuts! Tap RUN when ready.',
  },

  // ── Level 2: Windy Way — introduces the fan ───────────────────────────────
  {
    id:   2,
    name: 'Windy Way',
    platforms:    LEVEL_2_PLATFORMS,
    squirrel:     { x: 100, y: GROUND_TOP },
    nutJar:       { x: 1720, y: GROUND_TOP - 300 },
    par:          3,
    items: [
      { type: 'wooden_plank', count: 2 },
      { type: 'bounce_pad',   count: 1 },
      { type: 'fan',          count: 1 },
    ],
    tutorialText: 'Place the fan to blow the squirrel across gaps! Point it in the right direction.',
  },

  // ── Level 3: High Climb — catapult + rope hook ────────────────────────────
  {
    id:   3,
    name: 'High Climb',
    platforms:    LEVEL_3_PLATFORMS,
    squirrel:     { x: 100, y: GROUND_TOP },
    nutJar:       { x: 1470, y: GROUND_TOP - 380 - 60 },
    par:          3,
    items: [
      { type: 'wooden_plank', count: 2 },
      { type: 'catapult',     count: 1 },
      { type: 'rope_hook',    count: 1 },
    ],
    tutorialText: 'Use the catapult to launch the squirrel up! Hang the rope from the high shelf so it can climb up.',
  },

  // ── Level 4: Going Up — elevator platform ────────────────────────────────
  {
    id:   4,
    name: 'Going Up',
    platforms:    LEVEL_4_PLATFORMS,
    squirrel:     { x: 175, y: GROUND_TOP },
    nutJar:       { x: 1720, y: GROUND_TOP - 240 },
    par:          3,
    items: [
      { type: 'wooden_plank',      count: 2 },
      { type: 'bounce_pad',        count: 1 },
      { type: 'elevator_platform', count: 1 },
    ],
    tutorialText: 'The elevator rides straight up! Place it so the squirrel can reach the high shelf.',
  },

  // ── Level 5: Fort Knox — all tools, maximum challenge ────────────────────
  {
    id:   5,
    name: 'Fort Knox',
    platforms:    LEVEL_5_PLATFORMS,
    squirrel:     { x: 160, y: GROUND_TOP },
    nutJar:       { x: 1700, y: GROUND_TOP - 470 },
    par:          4,
    items: [
      { type: 'wooden_plank',      count: 2 },
      { type: 'bounce_pad',        count: 1 },
      { type: 'fan',               count: 1 },
      { type: 'catapult',          count: 1 },
      { type: 'elevator_platform', count: 1 },
      { type: 'rope_hook',         count: 1 },
    ],
    tutorialText: 'All tools available — crack the vault! Use everything wisely to reach the top.',
  },

  // ── Level 6: Detour — zigzag path with direction-forcing walls ───────────
  {
    id:   6,
    name: 'Detour',
    platforms:    LEVEL_6_PLATFORMS,
    squirrel:     { x: 80, y: GROUND_TOP },
    nutJar:       { x: 1325, y: 350 - 60 },
    par:          3,
    items: [
      { type: 'fan',               count: 2 },
      { type: 'bounce_pad',        count: 2 },
      { type: 'wooden_plank',      count: 1 },
      { type: 'elevator_platform', count: 1 },
    ],
    tutorialText: "Sometimes the shortest path isn't a straight line...",
  },

  // ── Level 7: The Gauntlet — ascending stepping-stone marathon ────────────
  {
    id:   7,
    name: 'The Gauntlet',
    platforms:    LEVEL_7_PLATFORMS,
    squirrel:     { x: 80, y: GROUND_TOP },
    nutJar:       { x: 1785, y: GROUND_TOP - 420 - 60 },
    par:          3,
    items: [
      { type: 'wooden_plank', count: 2 },
      { type: 'bounce_pad',   count: 1 },
      { type: 'fan',          count: 1 },
      { type: 'catapult',     count: 1 },
    ],
    tutorialText: "Plan carefully — you don't have enough items for every gap!",
  },

  // ── Level 8: Up and Over — navigate around a massive overhang ────────────
  {
    id:   8,
    name: 'Up and Over',
    platforms:    LEVEL_8_PLATFORMS,
    squirrel:     { x: 80, y: GROUND_TOP },
    nutJar:       { x: 230, y: GROUND_TOP - 600 - 60 },
    par:          3,
    items: [
      { type: 'elevator_platform', count: 2 },
      { type: 'fan',               count: 1 },
      { type: 'bounce_pad',        count: 1 },
      { type: 'catapult',          count: 1 },
      { type: 'wooden_plank',      count: 1 },
    ],
    tutorialText: "You can't always go straight up... find a way around!",
  },

  // ── Level 9: Split Decision — two viable routes, not enough items ─────────
  {
    id:   9,
    name: 'Split Decision',
    platforms:    LEVEL_9_PLATFORMS,
    squirrel:     { x: 80, y: GROUND_TOP },
    nutJar:       { x: 1800, y: 250 - 60 },
    par:          4,
    items: [
      { type: 'catapult',          count: 1 },
      { type: 'bounce_pad',        count: 2 },
      { type: 'fan',               count: 1 },
      { type: 'elevator_platform', count: 1 },
      { type: 'wooden_plank',      count: 2 },
      { type: 'rope_hook',         count: 1 },
    ],
    tutorialText: 'Two paths, not enough items for both. Choose wisely!',
  },

  // ── Level 10: The Great Heist — final multi-stage vault break-in ─────────
  {
    id:   10,
    name: 'The Great Heist',
    platforms:    LEVEL_10_PLATFORMS,
    squirrel:     { x: 80, y: GROUND_TOP },
    nutJar:       { x: 1305, y: GROUND_TOP - 200 - 60 },
    par:          4,
    items: [
      { type: 'rope_hook',         count: 1 },
      { type: 'elevator_platform', count: 1 },
      { type: 'fan',               count: 2 },
      { type: 'bounce_pad',        count: 1 },
      { type: 'catapult',          count: 1 },
      { type: 'wooden_plank',      count: 2 },
    ],
    tutorialText: 'The final heist. Break into Fort Knox!',
  },
];

/**
 * Look up a level by its 1-based id.
 * @param {number} id
 * @returns {object|undefined}
 */
export function getLevel(id) {
  return LEVELS.find((l) => l.id === id);
}
