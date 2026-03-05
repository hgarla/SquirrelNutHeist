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
];

/**
 * Look up a level by its 1-based id.
 * @param {number} id
 * @returns {object|undefined}
 */
export function getLevel(id) {
  return LEVELS.find((l) => l.id === id);
}
