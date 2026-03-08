/**
 * LevelManager.js
 *
 * Manages level data, progression, and persistence for Squirrel Nut Heist.
 *
 * Responsibilities
 * ────────────────
 *   • Holds the canonical LEVELS array and exposes level-data accessors.
 *   • Tracks which level the player is currently on (0-based index internally,
 *     1-based id externally to match level definitions).
 *   • Tracks per-level completion status and best scores.
 *   • Provides helpers for advancing to the next level, retrying, and
 *     jumping to a specific level by id.
 *   • Persists progress to localStorage so the player keeps their stars
 *     between sessions (gracefully degrades if storage is unavailable).
 *
 * Usage
 * ─────
 *   const lm = new LevelManager();
 *
 *   // Query
 *   lm.currentLevel           // full level definition object
 *   lm.currentIndex           // 0-based
 *   lm.currentId              // 1-based
 *   lm.totalLevels            // 10
 *   lm.isLastLevel            // true on level 10
 *   lm.isComplete(id)         // true if level `id` has been beaten
 *   lm.bestScore(id)          // highest score achieved, or 0
 *
 *   // Transitions
 *   lm.advance()              // move to next level (no-op on last)
 *   lm.restart()              // reset to level 1
 *   lm.goTo(id)               // jump to level by 1-based id
 *
 *   // Recording results
 *   lm.recordCompletion(id, score) // mark level beaten; saves best score
 *
 *   // Events
 *   lm.onLevelChange(fn)      // fn(newLevel, oldLevel) on every level switch
 *
 * Integration with GameManager
 * ─────────────────────────────
 *   LevelManager is a pure data / state layer.  GameManager continues to own
 *   the rendering pipeline and physics objects.  Typical wiring in main.js:
 *
 *     const levelManager = new LevelManager();
 *     const gameManager  = new GameManager(backgroundRenderer, inputHandler, levelManager);
 *
 *   GameManager can then call levelManager.currentLevel to get terrain /
 *   items / spawn positions instead of indexing LEVELS directly.
 *
 *   Alternatively, LevelManager can be used standalone without touching
 *   GameManager's internals — simply replace direct LEVELS[idx] accesses
 *   with levelManager.currentLevel.
 */

import { LEVELS, getLevel } from '../data/levels.js';

// ─── LocalStorage key ─────────────────────────────────────────────────────────
const STORAGE_KEY = 'squirrel_nut_heist_progress';

// ─── Progress snapshot shape ──────────────────────────────────────────────────
/**
 * @typedef {{
 *   completed: boolean,
 *   bestScore: number,
 * }} LevelRecord
 */

// ═══════════════════════════════════════════════════════════════════════════════

export class LevelManager {
  constructor() {
    /**
     * 0-based index into the LEVELS array.
     * @type {number}
     */
    this._index = 0;

    /**
     * Per-level completion records, keyed by 1-based level id.
     * @type {Map<number, LevelRecord>}
     */
    this._records = new Map();

    /**
     * Listeners called whenever the active level changes.
     * @type {Set<Function>}
     */
    this._changeListeners = new Set();

    // Initialise records for every known level so callers never get undefined
    for (const level of LEVELS) {
      this._records.set(level.id, { completed: false, bestScore: 0 });
    }

    // Restore saved progress (silently ignores missing / corrupt data)
    this._load();

    console.log(
      `[LevelManager] initialised — ${LEVELS.length} levels, ` +
      `starting at index ${this._index} (id=${this.currentId})`
    );
  }

  // ─── Accessors ──────────────────────────────────────────────────────────────

  /** Total number of levels. */
  get totalLevels() { return LEVELS.length; }

  /** The full LEVELS array (read-only reference). */
  get levels() { return LEVELS; }

  /** Current 0-based index into LEVELS. */
  get currentIndex() { return this._index; }

  /** Current 1-based level id. */
  get currentId() { return LEVELS[this._index]?.id ?? 1; }

  /** The current level definition object, or null if out of range. */
  get currentLevel() { return LEVELS[this._index] ?? null; }

  /** True when the player is on the final level. */
  get isLastLevel() { return this._index >= LEVELS.length - 1; }

  /**
   * Return true if the level with the given 1-based id has been completed.
   * @param {number} id
   */
  isComplete(id) {
    return this._records.get(id)?.completed ?? false;
  }

  /**
   * Return the best score achieved on the level with the given 1-based id.
   * @param {number} id
   * @returns {number}
   */
  bestScore(id) {
    return this._records.get(id)?.bestScore ?? 0;
  }

  /**
   * Return the level definition for the given 1-based id.
   * Delegates to the `getLevel` helper exported from data/levels.js.
   * @param {number} id
   * @returns {object|undefined}
   */
  getLevelById(id) { return getLevel(id); }

  // ─── Transitions ────────────────────────────────────────────────────────────

  /**
   * Advance to the next level.
   * If already on the last level the index stays unchanged and the method
   * returns false so callers can transition to GAME_OVER instead.
   * @returns {boolean} true if successfully advanced, false if already last
   */
  advance() {
    if (this.isLastLevel) return false;
    this._setIndex(this._index + 1);
    return true;
  }

  /**
   * Jump back to level 1 (index 0).
   * Useful for "Play Again" from GAME_OVER.
   */
  restart() {
    this._setIndex(0);
  }

  /**
   * Jump to a specific level by its 1-based id.
   * No-ops if the id is not found.
   * @param {number} id
   * @returns {boolean} true if the level was found and switched to
   */
  goTo(id) {
    const idx = LEVELS.findIndex((l) => l.id === id);
    if (idx === -1) {
      console.warn(`[LevelManager] goTo(${id}) — level not found`);
      return false;
    }
    this._setIndex(idx);
    return true;
  }

  // ─── Recording results ──────────────────────────────────────────────────────

  /**
   * Mark a level as completed and optionally update the best score.
   * Persists to localStorage.
   * @param {number} id      — 1-based level id
   * @param {number} score   — score achieved in this run
   */
  recordCompletion(id, score = 0) {
    const rec = this._records.get(id);
    if (!rec) {
      console.warn(`[LevelManager] recordCompletion — unknown level id: ${id}`);
      return;
    }
    rec.completed = true;
    if (score > rec.bestScore) rec.bestScore = score;
    this._save();
    console.log(
      `[LevelManager] level ${id} complete — score=${score}, best=${rec.bestScore}`
    );
  }

  // ─── Events ─────────────────────────────────────────────────────────────────

  /**
   * Register a callback that fires whenever the active level changes.
   * @param {(newLevel: object, oldLevel: object) => void} fn
   */
  onLevelChange(fn) { this._changeListeners.add(fn); }

  /**
   * Remove a previously registered onLevelChange callback.
   * @param {Function} fn
   */
  offLevelChange(fn) { this._changeListeners.delete(fn); }

  // ─── Progress summary ───────────────────────────────────────────────────────

  /**
   * Returns a summary of progression suitable for a level-select screen.
   * @returns {{ id: number, name: string, completed: boolean, bestScore: number }[]}
   */
  getSummary() {
    return LEVELS.map((lvl) => {
      const rec = this._records.get(lvl.id) ?? { completed: false, bestScore: 0 };
      return {
        id:        lvl.id,
        name:      lvl.name,
        completed: rec.completed,
        bestScore: rec.bestScore,
      };
    });
  }

  /**
   * Total score summed across all best-score records.
   * @returns {number}
   */
  get totalBestScore() {
    let sum = 0;
    for (const rec of this._records.values()) sum += rec.bestScore;
    return sum;
  }

  /**
   * Count of completed levels.
   * @returns {number}
   */
  get completedCount() {
    let n = 0;
    for (const rec of this._records.values()) if (rec.completed) n++;
    return n;
  }

  // ─── Internal helpers ────────────────────────────────────────────────────────

  /**
   * Set the current index and fire change listeners.
   * @param {number} nextIndex
   */
  _setIndex(nextIndex) {
    if (nextIndex === this._index) return;
    const oldLevel = this.currentLevel;
    this._index    = Math.max(0, Math.min(nextIndex, LEVELS.length - 1));
    const newLevel = this.currentLevel;
    console.log(
      `[LevelManager] switched to index ${this._index} — ` +
      `"${newLevel?.name}" (id=${newLevel?.id})`
    );
    this._changeListeners.forEach((fn) => {
      try { fn(newLevel, oldLevel); }
      catch (e) { console.error('[LevelManager] onLevelChange listener error:', e); }
    });
  }

  // ─── Persistence ─────────────────────────────────────────────────────────────

  /**
   * Serialise progress records to localStorage.
   * Fails silently in private-browsing or sandboxed contexts.
   */
  _save() {
    try {
      const data = {};
      for (const [id, rec] of this._records) {
        data[id] = { c: rec.completed ? 1 : 0, s: rec.bestScore };
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {
      // Storage unavailable — progress is still tracked in memory this session
    }
  }

  /**
   * Restore progress records from localStorage.
   * Silently ignores missing / malformed data.
   */
  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      for (const [idStr, entry] of Object.entries(data)) {
        const id  = Number(idStr);
        const rec = this._records.get(id);
        if (!rec) continue;
        if (entry.c) rec.completed  = true;
        if (typeof entry.s === 'number' && entry.s > rec.bestScore) {
          rec.bestScore = entry.s;
        }
      }
      console.log('[LevelManager] progress restored from localStorage');
    } catch (_) {
      // Corrupt / missing data — start fresh
    }
  }

  /**
   * Wipe all saved progress from localStorage and reset in-memory records.
   * Useful for a "clear save" feature or tests.
   */
  clearProgress() {
    for (const rec of this._records.values()) {
      rec.completed = false;
      rec.bestScore = 0;
    }
    this._index = 0;
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    console.log('[LevelManager] progress cleared');
    // Fire listeners so any UI refreshes
    const cur = this.currentLevel;
    this._changeListeners.forEach((fn) => {
      try { fn(cur, cur); } catch (_) {}
    });
  }
}
