/**
 * InputHandler.js
 *
 * Normalises mouse and touch events into a single unified pointer model.
 * All coordinates are returned in virtual canvas space (0–VIRTUAL_W, 0–VIRTUAL_H).
 *
 * Tracked events (emitted via the `on` / `off` API):
 *   'tap'        — quick press+release (no drag)  { x, y }
 *   'doubleTap'  — two taps within DOUBLE_TAP_MS  { x, y }
 *   'dragStart'  — pointer went down              { x, y }
 *   'dragMove'   — pointer moved while down       { x, y, dx, dy }
 *   'dragEnd'    — pointer released after drag    { x, y, dx, dy, totalDx, totalDy }
 *   'pointerMove'— any pointer movement           { x, y }  (fires even without button)
 */
export class InputHandler {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ toVirtual: (cx: number, cy: number) => {x: number, y: number} }} viewport
   *   A viewport object that converts CSS canvas coords → virtual game coords.
   */
  constructor(canvas, viewport) {
    this._canvas = canvas;
    this._viewport = viewport;

    // Registered event listeners  { eventName → Set<Function> }
    this._listeners = new Map();

    // Drag tracking state
    this._isDown = false;
    this._downPos = null;       // virtual coords where pointer went down
    this._lastPos = null;       // virtual coords of most recent move
    this._totalDelta = null;    // accumulated { dx, dy } since dragStart

    // Drag-vs-tap threshold in virtual pixels
    this._TAP_THRESHOLD = 12;

    // Double-tap detection — two taps within this window (ms) count as a double-tap
    this._DOUBLE_TAP_MS = 300;
    this._lastTapTime = 0;

    this._bindEvents();
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Register a listener for a named input event.
   * @param {string} eventName
   * @param {Function} fn
   */
  on(eventName, fn) {
    if (!this._listeners.has(eventName)) {
      this._listeners.set(eventName, new Set());
    }
    this._listeners.get(eventName).add(fn);
  }

  /**
   * Unregister a previously registered listener.
   * @param {string} eventName
   * @param {Function} fn
   */
  off(eventName, fn) {
    this._listeners.get(eventName)?.delete(fn);
  }

  /** Current pointer position in virtual coords (null when no pointer has moved yet). */
  get pointerPosition() {
    return this._lastPos ? { ...this._lastPos } : null;
  }

  /** Whether the pointer is currently held down. */
  get isDown() {
    return this._isDown;
  }

  /** Remove all DOM event listeners (call on teardown). */
  destroy() {
    const c = this._canvas;
    c.removeEventListener('mousedown', this._onMouseDown);
    c.removeEventListener('mousemove', this._onMouseMove);
    c.removeEventListener('mouseup', this._onMouseUp);
    c.removeEventListener('mouseleave', this._onMouseLeave);
    c.removeEventListener('touchstart', this._onTouchStart);
    c.removeEventListener('touchmove', this._onTouchMove);
    c.removeEventListener('touchend', this._onTouchEnd);
    c.removeEventListener('touchcancel', this._onTouchEnd);
    this._listeners.clear();
  }

  // ─── Internal helpers ──────────────────────────────────────────────────────

  _emit(eventName, data) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[InputHandler] ${eventName}`, data);
    }
    this._listeners.get(eventName)?.forEach((fn) => fn(data));
  }

  /**
   * Convert a CSS-pixel point on the canvas element into virtual game coords.
   * @param {number} clientX
   * @param {number} clientY
   * @returns {{ x: number, y: number }}
   */
  _toVirtual(clientX, clientY) {
    const rect = this._canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    return this._viewport.toVirtual(cx, cy);
  }

  _handleDown(clientX, clientY) {
    const pos = this._toVirtual(clientX, clientY);
    this._isDown = true;
    this._downPos = pos;
    this._lastPos = pos;
    this._totalDelta = { dx: 0, dy: 0 };
    this._emit('dragStart', { x: pos.x, y: pos.y });
  }

  _handleMove(clientX, clientY) {
    const pos = this._toVirtual(clientX, clientY);
    const prev = this._lastPos ?? pos;
    const dx = pos.x - prev.x;
    const dy = pos.y - prev.y;
    this._lastPos = pos;
    this._emit('pointerMove', { x: pos.x, y: pos.y });

    if (this._isDown) {
      this._totalDelta.dx += dx;
      this._totalDelta.dy += dy;
      this._emit('dragMove', { x: pos.x, y: pos.y, dx, dy });
    }
  }

  _handleUp(clientX, clientY) {
    if (!this._isDown) return;

    const pos = this._toVirtual(clientX, clientY);
    const { dx: totalDx, dy: totalDy } = this._totalDelta;
    const prev = this._lastPos ?? pos;
    const dx = pos.x - prev.x;
    const dy = pos.y - prev.y;
    this._lastPos = pos;
    this._isDown = false;

    const dist = Math.hypot(totalDx, totalDy);

    this._emit('dragEnd', {
      x: pos.x,
      y: pos.y,
      dx,
      dy,
      totalDx,
      totalDy,
    });

    // If the pointer barely moved, treat it as a tap (or double-tap)
    if (dist < this._TAP_THRESHOLD) {
      const now = performance.now();
      const timeSinceLast = now - this._lastTapTime;
      if (timeSinceLast < this._DOUBLE_TAP_MS) {
        // Double-tap detected — emit doubleTap instead of a second tap
        this._lastTapTime = 0; // reset so a triple-tap doesn't re-trigger
        this._emit('doubleTap', { x: pos.x, y: pos.y });
      } else {
        this._lastTapTime = now;
        this._emit('tap', { x: pos.x, y: pos.y });
      }
    }

    this._downPos = null;
    this._totalDelta = null;
  }

  // ─── Mouse handlers ────────────────────────────────────────────────────────

  _bindEvents() {
    // Arrow functions so `this` is the class instance; kept as properties so
    // they can be removed by destroy().
    this._onMouseDown = (e) => {
      e.preventDefault();
      this._handleDown(e.clientX, e.clientY);
    };

    this._onMouseMove = (e) => {
      e.preventDefault();
      this._handleMove(e.clientX, e.clientY);
    };

    this._onMouseUp = (e) => {
      e.preventDefault();
      this._handleUp(e.clientX, e.clientY);
    };

    // Treat leaving the canvas as releasing the pointer
    this._onMouseLeave = (e) => {
      if (this._isDown) this._handleUp(e.clientX, e.clientY);
    };

    // ─── Touch handlers ──────────────────────────────────────────────────────
    // We only track the first touch (single-finger interactions).

    this._onTouchStart = (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this._handleDown(t.clientX, t.clientY);
    };

    this._onTouchMove = (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this._handleMove(t.clientX, t.clientY);
    };

    this._onTouchEnd = (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this._handleUp(t.clientX, t.clientY);
    };

    const opts = { passive: false };
    const c = this._canvas;

    c.addEventListener('mousedown', this._onMouseDown, opts);
    c.addEventListener('mousemove', this._onMouseMove, opts);
    c.addEventListener('mouseup', this._onMouseUp, opts);
    c.addEventListener('mouseleave', this._onMouseLeave, opts);

    c.addEventListener('touchstart', this._onTouchStart, opts);
    c.addEventListener('touchmove', this._onTouchMove, opts);
    c.addEventListener('touchend', this._onTouchEnd, opts);
    c.addEventListener('touchcancel', this._onTouchEnd, opts);
  }
}
