/**
 * data/levels.js
 *
 * Level definitions for Squirrel Nut Heist.
 *
 * Each level is an object:
 * {
 *   id:        number,          // 1-based level number
 *   name:      string,
 *   platforms: PlatformDef[],  // terrain layout
 *   nutJar:    { x, y },       // where the nut jar starts (virtual coords)
 *   squirrel:  { x, y },       // squirrel spawn point
 *   par:       number,         // "par" number of objects to place (scoring)
 * }
 *
 * Virtual canvas is 1920 × 1080.
 * GROUND_Y (top of the ground surface) = 830.
 */

import { GROUND_Y } from '../BackgroundRenderer.js';

// ─── Shared ground platform constants ─────────────────────────────────────────

/** How thick the ground platforms are (extends downward from GROUND_Y). */
const GROUND_H = 260;

/** The lowest the squirrel or nut jar can sit on ground level. */
const GROUND_TOP = GROUND_Y; // 830

// ─── Level 1: "The First Heist" ───────────────────────────────────────────────
//
// Layout (left → right, all x values in virtual px):
//
//  ┌──────────────────────────────────────────────────────────────────────────┐
//  │  Sky / Background                                                         │
//  │                                                                           │
//  │                                          ┌──────────────┐ ←wood shelf    │
//  │                                          │  [NUT JAR]   │ y=630, h=40    │
//  │                                                                           │
//  │  [SQUIRREL]                                                               │
//  ├────────────────────────────────┐   ┌────────────         (gap ends)       │
//  │ Ground left (0–768px)          │   │ Ground mid (918–1302px)              │
//  │ 40% of 1920 = 768              │   │ 20% of 1920 = 384px wide            │
//  └────────────────────────────────┘   └──────────────────────────────────── │
//
//  Gap: 768 → 918  (150 px wide)
//  Raised wood shelf: x=1440, width=480, y=630 (≈200px above ground)
//

const LEVEL_1_PLATFORMS = [
  // ── Left ground chunk (0 – 768 px) ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  768,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Gap (768 → 918, 150 px wide) — no platform here ──

  // ── Mid ground chunk (918 – 1302 px) ──
  {
    x:      918,
    y:      GROUND_TOP,
    width:  384,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Raised wooden shelf on the right ──
  {
    x:      1440,
    y:      GROUND_TOP - 200,          // 630
    width:  480,
    height: 40,
    type:   'wood',
    style:  { label: 'Nut Jar Stand' },
  },

  // ── Stepping-stone on the mid section ──
  {
    x:      1050,
    y:      GROUND_TOP - 95,
    width:  160,
    height: 55,
    type:   'stone',
  },

  // ── Tree branch bridging mid-ground toward the shelf ──
  {
    x:      1250,
    y:      GROUND_TOP - 155,
    width:  200,
    height: 30,
    type:   'branch',
  },
];

// ─── Level 2: "Double Gap" ────────────────────────────────────────────────────
//
// Two gaps to cross. Nut jar is on an elevated stone ledge in the middle.
// Player must bridge both gaps — a bounce pad or planks can help.
//
//  ┌──────────────────────────────────────────────────────────────────────────┐
//  │                                                                           │
//  │                        ┌────────┐ ←stone ledge  [NUT JAR]               │
//  │                        │        │ y=660, h=50                            │
//  │  [SQUIRREL]            │        │                                        │
//  ├──────────────┐   ┌─────┘        └──────┐   ┌──────────────────────────  │
//  │ Left ground  │   │  Mid island          │   │  Right ground              │
//  └──────────────┘   └──────────────────────┘   └────────────────────────── │
//
//  Gap 1: 480 → 640  (160 px)
//  Gap 2: 1100 → 1280 (180 px)
//  Stone ledge: x=700, width=400, y=660 (170px above ground)
//

const LEVEL_2_PLATFORMS = [
  // ── Left ground (0 – 480 px) ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  480,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Gap 1: 480 → 640 ──

  // ── Mid island (640 – 1100 px) ──
  {
    x:      640,
    y:      GROUND_TOP,
    width:  460,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Gap 2: 1100 → 1280 ──

  // ── Right ground (1280 – 1920 px) ──
  {
    x:      1280,
    y:      GROUND_TOP,
    width:  640,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Elevated stone ledge in the middle (nut jar here) ──
  {
    x:      700,
    y:      GROUND_TOP - 170,          // 660
    width:  340,
    height: 50,
    type:   'stone',
  },

  // ── Low branch on the right side as a stepping point ──
  {
    x:      1310,
    y:      GROUND_TOP - 110,
    width:  200,
    height: 28,
    type:   'branch',
  },
];

// ─── Level 3: "High Rise" ─────────────────────────────────────────────────────
//
// The nut jar is on a tall wooden platform high above the ground.
// A rope is available — players must hang it from the high shelf and
// have the squirrel climb up to reach the nut.
//
//  ┌──────────────────────────────────────────────────────────────────────────┐
//  │                                                                           │
//  │                    ┌──────────────────┐ ← high wood shelf  [NUT JAR]    │
//  │                    │                  │ y=450, h=40  (380px above ground)│
//  │                    │                  │                                   │
//  │                    │                  │                                   │
//  │                    │  ┌──────────┐    │ ← mid stone ledge y=640          │
//  │  [SQUIRREL]        │  │          │    │                                   │
//  ├──────────────────  │  └──────────┘    └─────────────────────────────     │
//  │ Left ground chunk  │    Mid chunk (gap between left and mid)             │
//  └────────────────────┘                                                      │
//
//  Left ground: 0 – 700 px
//  Gap: 700 → 880 px (180 px wide)
//  Mid ground: 880 – 1380 px
//  Gap: 1380 → 1560 px (180 px wide)
//  Right ground: 1560 – 1920 px
//  High shelf: x=820, width=560, y=450 (380px above ground)
//  Mid stone: x=920, width=220, y=640 (190px above ground)
//

const LEVEL_3_PLATFORMS = [
  // ── Left ground (0 – 700 px) ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  700,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Gap 1: 700 → 880 ──

  // ── Mid ground (880 – 1380 px) ──
  {
    x:      880,
    y:      GROUND_TOP,
    width:  500,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Gap 2: 1380 → 1560 ──

  // ── Right ground (1560 – 1920 px) ──
  {
    x:      1560,
    y:      GROUND_TOP,
    width:  360,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Tall high wooden shelf (nut jar lives here) ──
  {
    x:      820,
    y:      GROUND_TOP - 380,          // 450
    width:  560,
    height: 40,
    type:   'wood',
    style:  { label: 'High Shelf' },
  },

  // ── Mid stone ledge — intermediate stepping point ──
  {
    x:      920,
    y:      GROUND_TOP - 190,          // 640
    width:  220,
    height: 45,
    type:   'stone',
  },

  // ── Low branch on right side for variety ──
  {
    x:      1580,
    y:      GROUND_TOP - 120,
    width:  180,
    height: 28,
    type:   'branch',
  },
];

export const LEVELS = [
  // ── Level 1 ──────────────────────────────────────────────────────────────
  {
    id:        1,
    name:      'The First Heist',
    platforms: LEVEL_1_PLATFORMS,

    nutJar: {
      x: 1440 + 480 / 2,             // centre of the shelf
      y: GROUND_TOP - 200 - 60,       // ~60 px above the shelf surface
    },

    squirrel: {
      x: 200,
      y: GROUND_TOP - 60,
    },

    par: 2,

    items: [
      { type: 'wooden_plank', count: 2 },
      { type: 'bounce_pad',   count: 1 },
    ],
  },

  // ── Level 2 ──────────────────────────────────────────────────────────────
  {
    id:        2,
    name:      'Double Gap',
    platforms: LEVEL_2_PLATFORMS,

    // Nut jar sits on top of the elevated stone ledge
    nutJar: {
      x: 700 + 340 / 2,              // centre of stone ledge
      y: GROUND_TOP - 170 - 60,       // above ledge surface
    },

    squirrel: {
      x: 200,
      y: GROUND_TOP - 60,
    },

    par: 2,

    items: [
      { type: 'wooden_plank', count: 2 },
      { type: 'bounce_pad',   count: 1 },
      { type: 'fan',          count: 1 },
    ],
  },

  // ── Level 3 ──────────────────────────────────────────────────────────────
  {
    id:        3,
    name:      'High Rise',
    platforms: LEVEL_3_PLATFORMS,

    // Nut jar sits on the high wooden shelf
    nutJar: {
      x: 820 + 560 / 2,              // centre of the high shelf
      y: GROUND_TOP - 380 - 60,       // above shelf surface
    },

    squirrel: {
      x: 200,
      y: GROUND_TOP - 60,
    },

    par: 3,

    // Rope hook introduced here — key mechanic to climb the high shelf
    items: [
      { type: 'wooden_plank', count: 2 },
      { type: 'bounce_pad',   count: 1 },
      { type: 'rope_hook',    count: 2 },
    ],
  },
];

/**
 * Get a level definition by 1-based level number.
 * Returns undefined if the level doesn't exist.
 * @param {number} levelNumber
 */
export function getLevel(levelNumber) {
  return LEVELS.find((l) => l.id === levelNumber);
}
