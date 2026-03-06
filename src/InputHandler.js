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

    /**
     * true when the current (or most recently completed) drag was initiated by
     * a touch event rather than a mouse event.  Consumers can use this to apply
     * a finger-offset so the dragged item appears above the fingertip.
     */
    this._isTouchDrag = false;

    // Drag-vs-tap threshold in virtual pixels
    this._TAP_THRESHOLD = 12;

    /**
     * Double-tap detection window (ms).
     * Strategy:
     *   finger-up  (small move) → emit 'tap' IMMEDIATELY, record _lastTapTime,
     *                             start a cleanup timer to clear _lastTapTime
     *                             after _DOUBLE_TAP_MS.
     *   finger-down (touch only, within window) → cancel cleanup timer,
     *                             call _cancelLastTap() to undo the just-fired
     *                             tap's game effect, emit 'doubleTap'.
     *
     * Because 'tap' is emitted with ZERO delay, jumps feel instant.
     * The doubleTap path calls _cancelLastTap() BEFORE the next physics frame
     * so the jump triggered by the first tap is rolled back.
     * Mouse double-click detection is intentionally omitted (touch-only feature).
     */
    this._DOUBLE_TAP_MS = 300;

    /**
     * Timestamp (from performance.now()) of the most recent qualifying tap.
     * Reset to 0 after _DOUBLE_TAP_MS has elapsed.
     */
    this._lastTapTime = 0;

    /**
     * setTimeout handle used only to clear _lastTapTime after the double-tap
     * window expires.  This is a cleanup timer, NOT a delay — the tap fires
     * immediately, this just closes the detection window afterwards.
     */
    this._pendingTapTimer = null;

    /**
     * Optional function registered by consumers (main.js) to undo the game
     * effect of the most recent tap (e.g. cancel a just-triggered jump).
     * Called when a second finger-down arrives within _DOUBLE_TAP_MS.
     * Set to null after being consumed or after the window expires.
     */
    this._cancelLastTap = null;

    /**
     * Set to true when a double-tap is detected in _handleDown so that the
     * second finger-up's tap event is suppressed (otherwise the second lift
     * would fire another jump immediately after the direction flip).
     */
    this._suppressNextTap = false;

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
    if (this._pendingTapTimer !== null) {
      clearTimeout(this._pendingTapTimer);
      this._pendingTapTimer = null;
    }
    this._cancelLastTap = null;
    this._lastTapTime   = 0;

    const c = this._canvas;
    c.removeEventListener('mousedown',   this._onMouseDown);
    c.removeEventListener('mousemove',   this._onMouseMove);
    c.removeEventListener('mouseup',     this._onMouseUp);
    c.removeEventListener('mouseleave',  this._onMouseLeave);
    c.removeEventListener('touchstart',  this._onTouchStart);
    c.removeEventListener('touchmove',   this._onTouchMove);
    c.removeEventListener('touchend',    this._onTouchEnd);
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

  /**
   * Called on every pointer-down (mouse or touch).
   * For TOUCH: also checks if this is the second tap of a double-tap sequence.
   * @param {boolean} isTouch — true only for touchstart events
   */
  _handleDown(clientX, clientY, isTouch = false) {
    const pos = this._toVirtual(clientX, clientY);

    // ── Double-tap detection (touch only) ────────────────────────────────────
    // If a previous tap was recorded within _DOUBLE_TAP_MS, this finger-down
    // is the start of a double-tap.  Cancel the cleanup timer, undo the last
    // tap's game effect, and emit doubleTap instead.
    if (this._lastTapTime > 0) {
      const elapsed = performance.now() - this._lastTapTime;
      if (elapsed <= this._DOUBLE_TAP_MS) {
        // Cancel the window-cleanup timer
        if (this._pendingTapTimer !== null) {
          clearTimeout(this._pendingTapTimer);
          this._pendingTapTimer = null;
        }
        // Undo the game effect of the first tap (e.g. cancel the jump)
        this._cancelLastTap?.();
        this._cancelLastTap = null;
        this._lastTapTime   = 0;

        // Emit doubleTap
        this._emit('doubleTap', { x: pos.x, y: pos.y });

        // Suppress the tap that the second finger-up would otherwise emit
        this._suppressNextTap = true;

        // Still set up drag state so the second finger-up is handled correctly
        this._isDown      = true;
        this._isTouchDrag = isTouch;
        this._downPos     = pos;
        this._lastPos     = pos;
        this._totalDelta  = { dx: 0, dy: 0 };
        this._emit('dragStart', { x: pos.x, y: pos.y, isTouch });
        return;
      }
    }

    // Normal pointer-down
    this._isDown      = true;
    this._isTouchDrag = isTouch;
    this._downPos     = pos;
    this._lastPos     = pos;
    this._totalDelta  = { dx: 0, dy: 0 };
    this._emit('dragStart', { x: pos.x, y: pos.y, isTouch });
  }

  _handleMove(clientX, clientY, isTouch = false) {
    const pos = this._toVirtual(clientX, clientY);
    const prev = this._lastPos ?? pos;
    const dx = pos.x - prev.x;
    const dy = pos.y - prev.y;
    this._lastPos = pos;
    this._emit('pointerMove', { x: pos.x, y: pos.y });

    if (this._isDown) {
      this._totalDelta.dx += dx;
      this._totalDelta.dy += dy;
      this._emit('dragMove', { x: pos.x, y: pos.y, dx, dy, isTouch: this._isTouchDrag });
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
    this._isDown  = false;

    const dist = Math.hypot(totalDx, totalDy);

    this._emit('dragEnd', {
      x: pos.x,
      y: pos.y,
      dx,
      dy,
      totalDx,
      totalDy,
      isTouch: this._isTouchDrag,
    });

    // If the pointer barely moved, it's a tap.
    //
    // Single-tap is emitted IMMEDIATELY with zero delay so jumps feel instant.
    // We also open a _DOUBLE_TAP_MS window: if a second finger-down arrives
    // within that window, _handleDown() will cancel the tap's game effect and
    // emit doubleTap instead.
    if (dist < this._TAP_THRESHOLD) {
      // Clear any stale pending window from a previous tap
      if (this._pendingTapTimer !== null) {
        clearTimeout(this._pendingTapTimer);
        this._pendingTapTimer = null;
      }

      // Suppress the tap from the second lift of a double-tap sequence
      if (this._suppressNextTap) {
        this._suppressNextTap = false;
      } else {
        // Emit tap instantly — zero latency
        this._emit('tap', { x: pos.x, y: pos.y });

        // Open the double-tap detection window
        this._lastTapTime = performance.now();

        // Schedule cleanup of the window after _DOUBLE_TAP_MS
        this._pendingTapTimer = setTimeout(() => {
          this._pendingTapTimer = null;
          this._cancelLastTap   = null;
          this._lastTapTime     = 0;
        }, this._DOUBLE_TAP_MS);
      }
    }

    this._isTouchDrag = false;
    this._downPos     = null;
    this._totalDelta  = null;
  }

  // ─── Mouse handlers ────────────────────────────────────────────────────────

  _bindEvents() {
    // Arrow functions so `this` is the class instance; kept as properties so
    // they can be removed by destroy().
    this._onMouseDown = (e) => {
      e.preventDefault();
      this._handleDown(e.clientX, e.clientY, false);  // isTouch = false
    };

    this._onMouseMove = (e) => {
      e.preventDefault();
      this._handleMove(e.clientX, e.clientY, false);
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
      this._handleDown(t.clientX, t.clientY, true);   // isTouch = true
    };

    this._onTouchMove = (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this._handleMove(t.clientX, t.clientY, true);
    };

    this._onTouchEnd = (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this._handleUp(t.clientX, t.clientY);
    };

    const opts = { passive: false };
    const c = this._canvas;

    c.addEventListener('mousedown',   this._onMouseDown,  opts);
    c.addEventListener('mousemove',   this._onMouseMove,  opts);
    c.addEventListener('mouseup',     this._onMouseUp,    opts);
    c.addEventListener('mouseleave',  this._onMouseLeave, opts);

    c.addEventListener('touchstart',  this._onTouchStart, opts);
    c.addEventListener('touchmove',   this._onTouchMove,  opts);
    c.addEventListener('touchend',    this._onTouchEnd,   opts);
    c.addEventListener('touchcancel', this._onTouchEnd,   opts);
  }
}
