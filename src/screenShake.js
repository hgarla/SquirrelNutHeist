/**
 * screenShake.js
 *
 * Shared module for triggering a screen-shake effect.
 * main.js reads the shake state each frame and applies the transform offset.
 * Any game system (GameManager, Catapult, etc.) can import and call
 * triggerScreenShake() without creating a circular dependency.
 */

let _shakeTimer     = 0;
let _shakeDuration  = 0.001;  // avoid divide-by-zero
let _shakeIntensity = 0;

/**
 * Request a screen shake effect.
 * @param {number} intensity — max pixel offset in virtual coords
 * @param {number} duration  — duration in seconds
 */
export function triggerScreenShake(intensity, duration) {
  // Only replace if the new shake is stronger
  if (intensity >= _shakeIntensity || _shakeTimer <= 0) {
    _shakeTimer     = duration;
    _shakeDuration  = Math.max(duration, 0.001);
    _shakeIntensity = intensity;
  }
}

/**
 * Advance the shake timer. Called once per frame from main.js.
 * @param {number} dt
 * @returns {{ x: number, y: number }} — offset to apply to the canvas transform
 */
export function updateScreenShake(dt) {
  if (_shakeTimer <= 0) return { x: 0, y: 0 };

  _shakeTimer = Math.max(0, _shakeTimer - dt);
  const progress = _shakeTimer / _shakeDuration;
  const mag = _shakeIntensity * progress;

  return {
    x: (Math.random() - 0.5) * 2 * mag,
    y: (Math.random() - 0.5) * 2 * mag,
  };
}
