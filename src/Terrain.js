/**
 * Terrain.js
 *
 * Data model for terrain platforms.
 *
 * A platform is a plain object with the shape:
 *
 *   {
 *     x:      number,   // left edge in virtual coords
 *     y:      number,   // top edge in virtual coords
 *     width:  number,
 *     height: number,
 *     type:   'ground' | 'wood' | 'branch' | 'pipe' | 'stone',
 *     style?: {}        // optional per-platform visual overrides
 *   }
 *
 * The Terrain class wraps an array of platforms for a level and provides
 * helpers used by both the renderer and the future physics system.
 */

/** All valid platform types. */
export const PlatformType = Object.freeze({
  GROUND: 'ground',
  WOOD:   'wood',
  BRANCH: 'branch',
  PIPE:   'pipe',
  STONE:  'stone',
});

export class Terrain {
  /**
   * @param {Array<object>} platforms — raw platform definitions for one level
   */
  constructor(platforms = []) {
    // Shallow-clone so the source array is never mutated
    this._platforms = platforms.map((p) => ({ ...p }));
  }

  // ─── Accessors ─────────────────────────────────────────────────────────────

  /** Iterate over all platforms (read-only). */
  get platforms() {
    return this._platforms;
  }

  /** Number of platforms in this terrain. */
  get count() {
    return this._platforms.length;
  }

  // ─── Spatial queries (used by physics in future milestones) ────────────────

  /**
   * Return all platforms whose AABB overlaps the given rectangle.
   *
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @returns {Array<object>}
   */
  query(x, y, w, h) {
    return this._platforms.filter((p) =>
      x < p.x + p.width  &&
      x + w > p.x        &&
      y < p.y + p.height &&
      y + h > p.y
    );
  }

  /**
   * Return the first platform directly below a point within `maxDist` virtual
   * pixels.  Used by the squirrel landing logic.
   *
   * @param {number} px        — x coordinate
   * @param {number} py        — y coordinate (top of falling object)
   * @param {number} maxDist   — how far below to check
   * @returns {object|null}
   */
  platformBelow(px, py, maxDist = 200) {
    let best = null;
    let bestDist = Infinity;

    for (const p of this._platforms) {
      if (px < p.x || px > p.x + p.width) continue;   // not directly below
      if (p.y < py) continue;                           // platform is above us
      const dist = p.y - py;
      if (dist <= maxDist && dist < bestDist) {
        best = p;
        bestDist = dist;
      }
    }
    return best;
  }

  /**
   * Return the AABB of the entire terrain (useful for camera framing).
   * @returns {{ minX, minY, maxX, maxY }}
   */
  bounds() {
    if (this._platforms.length === 0) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of this._platforms) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + p.width);
      maxY = Math.max(maxY, p.y + p.height);
    }
    return { minX, minY, maxX, maxY };
  }

  /**
   * Validate that every platform has required fields and a known type.
   * Throws on the first error — useful during level loading.
   */
  validate() {
    const required = ['x', 'y', 'width', 'height', 'type'];
    const validTypes = new Set(Object.values(PlatformType));

    this._platforms.forEach((p, i) => {
      required.forEach((key) => {
        if (p[key] === undefined) {
          throw new Error(`Platform[${i}] missing required field: "${key}"`);
        }
      });
      if (!validTypes.has(p.type)) {
        throw new Error(
          `Platform[${i}] unknown type "${p.type}". ` +
          `Valid: ${[...validTypes].join(', ')}`
        );
      }
    });
    return true;
  }
}
