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
 *   items:     ItemDef[],      // available items for this level
 *   tutorial:  string,         // hint text shown on level start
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

// ─── Level 4: "Going Up" ──────────────────────────────────────────────────────
//
// Introduces the elevator platform. A series of pipe pillars rise in steps,
// and the nut jar sits on a high wooden vault. The elevator carries the
// squirrel from the top pipe up to the final shelf.
//
//  Ground ─ Pipe1 ─ Pipe2(higher) ─ Pipe3(higher) ─ Pipe4 ─ Pipe5 ─ Ground
//                                                              [VAULT SHELF]
//

const LEVEL_4_PLATFORMS = [
  // ── Start ground (0 – 350 px) ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  350,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Pipe pillar 1 (at ground level) ──
  {
    x:      500,
    y:      GROUND_TOP,
    width:  80,
    height: GROUND_H,
    type:   'pipe',
  },

  // ── Pipe pillar 2 (80px higher than ground) ──
  {
    x:      720,
    y:      GROUND_TOP - 80,
    width:  80,
    height: GROUND_H,
    type:   'pipe',
  },

  // ── Pipe pillar 3 (160px higher — ascending) ──
  {
    x:      940,
    y:      GROUND_TOP - 160,
    width:  80,
    height: GROUND_H,
    type:   'pipe',
  },

  // ── Pipe pillar 4 (80px higher than ground — descending slightly) ──
  {
    x:      1160,
    y:      GROUND_TOP - 80,
    width:  80,
    height: GROUND_H,
    type:   'pipe',
  },

  // ── Pipe pillar 5 (back at ground level) ──
  {
    x:      1380,
    y:      GROUND_TOP,
    width:  80,
    height: GROUND_H,
    type:   'pipe',
  },

  // ── Final ground (1540 – 1920 px) ──
  {
    x:      1540,
    y:      GROUND_TOP,
    width:  380,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Vault shelf — high wooden platform (nut jar here) ──
  {
    x:      1580,
    y:      GROUND_TOP - 240,          // y=590
    width:  280,
    height: 40,
    type:   'wood',
    style:  { label: 'Vault Shelf' },
  },
];

// ─── Level 5: "Fort Knox" (max difficulty with all tools) ─────────────────────
//
// All tools available. Wide gaps, branch stepping stones, tall pipe pillar,
// and nut jar at maximum height. Requires strategic combination of every item.
//

const LEVEL_5_PLATFORMS = [
  // ── Start ground (0 – 320 px) ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  320,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Stone island 1 (gap: 320 → 560) ──
  {
    x:      560,
    y:      GROUND_TOP,
    width:  160,
    height: GROUND_H,
    type:   'stone',
  },

  // ── Stone island 2 (gap: 720 → 880) ──
  {
    x:      880,
    y:      GROUND_TOP,
    width:  160,
    height: GROUND_H,
    type:   'stone',
  },

  // ── Branch 1 (130px above ground) ──
  {
    x:      1100,
    y:      GROUND_TOP - 130,          // 700
    width:  230,
    height: 30,
    type:   'branch',
  },

  // ── Branch 2 (260px above ground) ──
  {
    x:      1400,
    y:      GROUND_TOP - 260,          // 570
    width:  230,
    height: 30,
    type:   'branch',
  },

  // ── Tall pipe (340px above ground) ──
  {
    x:      1660,
    y:      GROUND_TOP - 340,          // 490
    width:  80,
    height: GROUND_H,
    type:   'pipe',
  },

  // ── The Vault — wide wooden shelf at top (nut jar here) ──
  {
    x:      1480,
    y:      GROUND_TOP - 470,          // 360
    width:  440,
    height: 50,
    type:   'wood',
    style:  { label: 'The Vault' },
  },
];

// ─── Level 6: "Detour" ────────────────────────────────────────────────────────
//
// The squirrel must change direction MULTIPLE times.
// The path zigzags — right, then left, then right again.
// A stone wall blocks forward progress twice, forcing creative item placement.
//
//  [SQUIRREL] → ground → platform right → WALL blocks → LEFT to elevated →
//  → back RIGHT to upper platforms → WALL blocks → Final platform [NUT]
//

const LEVEL_6_PLATFORMS = [
  // ── Start area ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  400,
    height: GROUND_H,
    type:   'ground',
  },

  // ── First platform to the right ──
  {
    x:      600,
    y:      GROUND_TOP - 120,          // 710
    width:  250,
    height: 30,
    type:   'wood',
  },

  // ── Wall blocking right path (forces direction change LEFT) ──
  // Vertical stone wall: spans y=550 to y=810 (height=260)
  {
    x:      870,
    y:      550,
    width:  30,
    height: 280,
    type:   'stone',
  },

  // ── Elevated platform to the LEFT ──
  {
    x:      150,
    y:      600,
    width:  350,
    height: 30,
    type:   'wood',
  },

  // ── Upper right platform (back to the right) ──
  {
    x:      700,
    y:      450,
    width:  300,
    height: 30,
    type:   'wood',
  },

  // ── Second wall blocking right path again ──
  // Vertical stone wall: spans y=200 to y=480 (height=280)
  {
    x:      1020,
    y:      200,
    width:  30,
    height: 280,
    type:   'stone',
  },

  // ── Final platform with nut jar ──
  {
    x:      1150,
    y:      350,
    width:  350,
    height: 30,
    type:   'branch',
  },
];

// ─── Level 7: "The Gauntlet" ──────────────────────────────────────────────────
//
// A long horizontal level with many stepping platforms at varied heights.
// Some gaps are jumpable, some are not — the player must decide which
// need items and which the squirrel can cross on its own.
//

const LEVEL_7_PLATFORMS = [
  // ── Start ground ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  250,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Platform A: small gap, jumpable ──
  {
    x:      350,
    y:      GROUND_TOP - 20,           // 810
    width:  120,
    height: 25,
    type:   'wood',
  },

  // ── Platform B: slightly higher ──
  {
    x:      570,
    y:      GROUND_TOP - 60,           // 770
    width:  120,
    height: 25,
    type:   'wood',
  },

  // ── Platform C: bigger gap, NOT jumpable without help ──
  {
    x:      820,
    y:      GROUND_TOP - 100,          // 730
    width:  100,
    height: 25,
    type:   'pipe',
  },

  // ── Platform D: ascending ──
  {
    x:      1050,
    y:      GROUND_TOP - 140,          // 690
    width:  150,
    height: 25,
    type:   'wood',
  },

  // ── Platform E: small, hard to land on ──
  {
    x:      1300,
    y:      GROUND_TOP - 190,          // 640
    width:  100,
    height: 25,
    type:   'pipe',
  },

  // ── Final shelf with nut jar ──
  {
    x:      1520,
    y:      GROUND_TOP - 230,          // 600
    width:  300,
    height: 30,
    type:   'wood',
  },
];

// ─── Level 8: "Up and Over" ───────────────────────────────────────────────────
//
// Tall vertical challenge. The nut jar is high on the LEFT side, but a
// massive stone overhang blocks the direct upward path. The squirrel must
// go RIGHT to get around the overhang, climb UP, then cross LEFT on top
// of it to reach the jar. An upside-down U-shaped path.
//

const LEVEL_8_PLATFORMS = [
  // ── Full-width ground ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  1920,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Stone overhang/ceiling — blocks direct upward path on left side ──
  {
    x:      0,
    y:      500,
    width:  900,
    height: 35,
    type:   'stone',
  },

  // ── Right-side platforms for going around the overhang ──
  {
    x:      1100,
    y:      GROUND_TOP - 180,          // 650
    width:  200,
    height: 30,
    type:   'wood',
  },

  {
    x:      1000,
    y:      GROUND_TOP - 370,          // 460
    width:  250,
    height: 30,
    type:   'wood',
  },

  // ── Top right platform ──
  {
    x:      900,
    y:      GROUND_TOP - 540,          // 290
    width:  300,
    height: 30,
    type:   'branch',
  },

  // ── Top path going LEFT (on top of the overhang / above it) ──
  {
    x:      380,
    y:      GROUND_TOP - 540,          // 290
    width:  450,
    height: 25,
    type:   'wood',
  },

  // ── Nut jar platform — above where the squirrel started ──
  {
    x:      80,
    y:      GROUND_TOP - 600,          // 230
    width:  300,
    height: 30,
    type:   'branch',
  },
];

// ─── Level 9: "Split Decision" ────────────────────────────────────────────────
//
// TWO possible paths to the nut jar — upper route and lower route.
// Both are viable but require different item combinations.
// The player does NOT have enough items for both paths — they must commit.
//

const LEVEL_9_PLATFORMS = [
  // ── Start ground ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  350,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Fork platform — where paths split ──
  {
    x:      450,
    y:      GROUND_TOP - 120,          // 710
    width:  200,
    height: 30,
    type:   'wood',
  },

  // ── UPPER ROUTE ──────────────────────────────────────────────────────────

  // Upper A — high jump needed
  {
    x:      500,
    y:      580,
    width:  150,
    height: 25,
    type:   'branch',
  },

  // Upper B
  {
    x:      800,
    y:      450,
    width:  200,
    height: 25,
    type:   'branch',
  },

  // Upper C — big gap before this one
  {
    x:      1150,
    y:      350,
    width:  200,
    height: 25,
    type:   'branch',
  },

  // Upper merge
  {
    x:      1450,
    y:      300,
    width:  200,
    height: 30,
    type:   'wood',
  },

  // ── LOWER ROUTE ──────────────────────────────────────────────────────────

  // Lower A
  {
    x:      700,
    y:      GROUND_TOP - 60,           // 770
    width:  200,
    height: 30,
    type:   'pipe',
  },

  // Lower B
  {
    x:      1000,
    y:      GROUND_TOP - 40,           // 790
    width:  150,
    height: 25,
    type:   'pipe',
  },

  // Lower C
  {
    x:      1250,
    y:      GROUND_TOP - 100,          // 730
    width:  200,
    height: 30,
    type:   'wood',
  },

  // Lower D — needs vertical boost to reach merge
  {
    x:      1400,
    y:      GROUND_TOP - 260,          // 570
    width:  200,
    height: 30,
    type:   'wood',
  },

  // Lower merge (slightly lower than upper merge)
  {
    x:      1450,
    y:      400,
    width:  200,
    height: 30,
    type:   'wood',
  },

  // ── Final platform with nut jar ──
  {
    x:      1700,
    y:      250,
    width:  200,
    height: 30,
    type:   'branch',
  },
];

// ─── Level 10: "The Great Heist" ──────────────────────────────────────────────
//
// FINAL LEVEL. A sprawling multi-stage challenge:
//   Stage 1: Go right and up (step platforms)
//   Stage 2: Cross the upper bridge leftward
//   Stage 3: Controlled descent from bridge
//   Stage 4: Navigate through vault exterior
//   Stage 5: Enter the vault through the right-side gap and grab the nut
//
// The vault has a ceiling overhang (stone) protecting the nut jar area.
// The only entry is an ~100px gap on the right side between two wall pieces.
//

const LEVEL_10_PLATFORMS = [
  // ── Start ground ──
  {
    x:      0,
    y:      GROUND_TOP,
    width:  300,
    height: GROUND_H,
    type:   'ground',
  },

  // ── Step up 1 — going right ──
  {
    x:      400,
    y:      GROUND_TOP - 100,          // 730
    width:  200,
    height: 30,
    type:   'wood',
  },

  // ── Step up 2 — direction change LEFT ──
  {
    x:      250,
    y:      GROUND_TOP - 250,          // 580
    width:  200,
    height: 30,
    type:   'wood',
  },

  // ── Vertical shaft stepping platform ──
  {
    x:      500,
    y:      GROUND_TOP - 400,          // 430
    width:  150,
    height: 25,
    type:   'pipe',
  },

  // ── Upper bridge — long crossing to the right ──
  {
    x:      700,
    y:      GROUND_TOP - 510,          // 320
    width:  500,
    height: 25,
    type:   'wood',
  },

  // ── Vault exterior top (stone) — above the vault area ──
  {
    x:      1100,
    y:      GROUND_TOP - 310,          // 520
    width:  300,
    height: 30,
    type:   'stone',
  },

  // ── Vault ceiling / overhang protecting the nut jar area ──
  {
    x:      1150,
    y:      GROUND_TOP - 410,          // 420
    width:  200,
    height: 25,
    type:   'stone',
  },

  // ── Vault floor ──
  {
    x:      1150,
    y:      GROUND_TOP - 160,          // 670
    width:  280,
    height: 30,
    type:   'stone',
  },

  // ── Vault left wall ──
  {
    x:      1150,
    y:      GROUND_TOP - 410,          // top at 420, bottom at 670 → height 250
    width:  30,
    height: 250,
    type:   'stone',
  },

  // ── Vault right wall UPPER (above the gap) ──
  // Spans from vault ceiling (y=420) down to y=530 (top of the entry gap)
  {
    x:      1450,
    y:      420,
    width:  30,
    height: 110,
    type:   'stone',
  },

  // ── Vault right wall LOWER (below the gap) ──
  // Spans from y=640 (bottom of entry gap) down to vault floor top (y=670)
  {
    x:      1450,
    y:      640,
    width:  30,
    height: 60,
    type:   'stone',
  },

  // ── Inside vault platform (where squirrel lands after entering) ──
  {
    x:      1190,
    y:      GROUND_TOP - 200,          // 630
    width:  230,
    height: 25,
    type:   'wood',
  },
];

// ═══════════════════════════════════════════════════════════════════════════════
// LEVELS ARRAY
// ═══════════════════════════════════════════════════════════════════════════════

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

    tutorial: 'Drag items from the toolbar to help the squirrel reach the nuts! Tap RUN when ready.',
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

    tutorial: 'Place the fan to blow the squirrel across gaps! Point it in the right direction.',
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

    tutorial: 'Use the rope to climb! Hang it from the high shelf so the squirrel can climb up.',
  },

  // ── Level 4 ──────────────────────────────────────────────────────────────
  {
    id:        4,
    name:      'Going Up',
    platforms: LEVEL_4_PLATFORMS,

    // Nut jar sits on the vault shelf
    nutJar: {
      x: 1580 + 280 / 2,             // centre of vault shelf
      y: GROUND_TOP - 240 - 60,       // above shelf surface  (y=530)
    },

    squirrel: {
      x: 175,
      y: GROUND_TOP - 60,
    },

    par: 3,

    items: [
      { type: 'wooden_plank',    count: 2 },
      { type: 'bounce_pad',      count: 1 },
      { type: 'elevator_platform', count: 1 },
    ],

    tutorial: 'The elevator rides straight up! Place it so the squirrel can reach the high shelf.',
  },

  // ── Level 5 ──────────────────────────────────────────────────────────────
  {
    id:        5,
    name:      'Fort Knox',
    platforms: LEVEL_5_PLATFORMS,

    // Nut jar sits on The Vault shelf
    nutJar: {
      x: 1480 + 440 / 2,             // centre of the vault
      y: GROUND_TOP - 470 - 60,       // above vault surface  (y=300)
    },

    squirrel: {
      x: 160,
      y: GROUND_TOP - 60,
    },

    par: 4,

    items: [
      { type: 'wooden_plank',    count: 2 },
      { type: 'bounce_pad',      count: 1 },
      { type: 'fan',             count: 1 },
      { type: 'catapult',        count: 1 },
      { type: 'elevator_platform', count: 1 },
      { type: 'rope_hook',       count: 1 },
    ],

    tutorial: 'All tools available — crack the vault! Use everything wisely to reach the top.',
  },

  // ── Level 6 ──────────────────────────────────────────────────────────────
  {
    id:        6,
    name:      'Detour',
    platforms: LEVEL_6_PLATFORMS,

    // Nut jar sits on the final branch platform
    nutJar: {
      x: 1150 + 350 / 2,             // centre of final platform (x=1325)
      y: 350 - 60,                    // above platform surface  (y=290)
    },

    squirrel: {
      x: 80,
      y: GROUND_TOP - 60,
    },

    par: 3,

    items: [
      { type: 'fan',             count: 2 },
      { type: 'bounce_pad',      count: 2 },
      { type: 'wooden_plank',    count: 1 },
      { type: 'elevator_platform', count: 1 },
    ],

    tutorial: "Sometimes the shortest path isn't a straight line...",
  },

  // ── Level 7 ──────────────────────────────────────────────────────────────
  {
    id:        7,
    name:      'The Gauntlet',
    platforms: LEVEL_7_PLATFORMS,

    // Nut jar on final shelf
    nutJar: {
      x: 1520 + 300 / 2,             // centre of final shelf (x=1670)
      y: GROUND_TOP - 230 - 60,       // above shelf surface  (y=540)
    },

    squirrel: {
      x: 80,
      y: GROUND_TOP - 60,
    },

    par: 3,

    items: [
      { type: 'wooden_plank', count: 2 },
      { type: 'bounce_pad',   count: 1 },
      { type: 'fan',          count: 1 },
      { type: 'catapult',     count: 1 },
    ],

    tutorial: "Plan carefully — you don't have enough items for every gap!",
  },

  // ── Level 8 ──────────────────────────────────────────────────────────────
  {
    id:        8,
    name:      'Up and Over',
    platforms: LEVEL_8_PLATFORMS,

    // Nut jar on the branch platform high on the left
    nutJar: {
      x: 80 + 300 / 2,               // centre of nut jar platform (x=230)
      y: GROUND_TOP - 600 - 60,       // above platform surface  (y=170)
    },

    squirrel: {
      x: 80,
      y: GROUND_TOP - 60,
    },

    par: 3,

    items: [
      { type: 'elevator_platform', count: 2 },
      { type: 'fan',               count: 1 },
      { type: 'bounce_pad',        count: 1 },
      { type: 'catapult',          count: 1 },
      { type: 'wooden_plank',      count: 1 },
    ],

    tutorial: "You can't always go straight up... find a way around!",
  },

  // ── Level 9 ──────────────────────────────────────────────────────────────
  {
    id:        9,
    name:      'Split Decision',
    platforms: LEVEL_9_PLATFORMS,

    // Nut jar on the final branch platform
    nutJar: {
      x: 1700 + 200 / 2,             // centre of final platform (x=1800)
      y: 250 - 60,                    // above platform surface  (y=190)
    },

    squirrel: {
      x: 80,
      y: GROUND_TOP - 60,
    },

    par: 4,

    items: [
      { type: 'catapult',        count: 1 },
      { type: 'bounce_pad',      count: 2 },
      { type: 'fan',             count: 1 },
      { type: 'elevator_platform', count: 1 },
      { type: 'wooden_plank',    count: 2 },
      { type: 'rope_hook',       count: 1 },
    ],

    tutorial: 'Two paths, not enough items for both. Choose wisely!',
  },

  // ── Level 10 ─────────────────────────────────────────────────────────────
  {
    id:        10,
    name:      'The Great Heist',
    platforms: LEVEL_10_PLATFORMS,

    // Nut jar inside the vault on the wooden platform
    // Vault interior platform is at x=1190, y=630, w=230
    nutJar: {
      x: 1190 + 230 / 2,             // centre of inside vault platform (x=1305)
      y: GROUND_TOP - 200 - 60,       // above inside platform surface  (y=570)
    },

    squirrel: {
      x: 80,
      y: GROUND_TOP - 60,
    },

    par: 4,

    items: [
      { type: 'rope_hook',       count: 1 },
      { type: 'elevator_platform', count: 1 },
      { type: 'fan',             count: 2 },
      { type: 'bounce_pad',      count: 1 },
      { type: 'catapult',        count: 1 },
      { type: 'wooden_plank',    count: 2 },
    ],

    tutorial: 'The final heist. Break into Fort Knox!',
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
