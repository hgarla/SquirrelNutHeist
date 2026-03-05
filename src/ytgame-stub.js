/**
 * ytgame-stub.js
 *
 * Drop-in ES-module mock of the YouTube Playables SDK.
 * Imported as a side-effect in main.js during development.
 *
 * When deploying to YouTube, remove this import and let the platform inject
 * the real SDK <script> tag before the game module loads.
 *
 * API surface mirrors the real SDK so game code never needs to change.
 */

// Guard: don't overwrite the real SDK if it's already present
if (!window.ytgame) {
  const TAG = '[ytgame-stub]';

  // Callbacks registered by the game
  const pauseCallbacks = [];
  const resumeCallbacks = [];

  // In-memory save slot (simulates platform persistence)
  let _savedData = null;

  window.ytgame = {
    game: {
      /** Signal that the first frame has been painted. */
      firstFrameReady() {
        console.log(`${TAG} game.firstFrameReady() called`);
      },

      /** Signal that all assets are loaded and the game is fully interactive. */
      gameReady() {
        console.log(`${TAG} game.gameReady() called`);
      },

      /**
       * Persist arbitrary JSON-serialisable game data.
       * @param {any} data
       */
      saveData(data) {
        _savedData = data;
        console.log(`${TAG} game.saveData() called`, data);
      },

      /**
       * Retrieve previously saved data.
       * @returns {any|null}
       */
      loadData() {
        console.log(`${TAG} game.loadData() called →`, _savedData);
        return _savedData;
      },
    },

    engagement: {
      /**
       * Submit the player's score to the leaderboard.
       * @param {number} score
       */
      sendScore(score) {
        console.log(`${TAG} engagement.sendScore(${score}) called`);
      },
    },

    system: {
      /**
       * Returns whether the platform currently has audio enabled.
       * @returns {boolean}
       */
      isAudioEnabled() {
        const enabled = true;
        console.log(`${TAG} system.isAudioEnabled() → ${enabled}`);
        return enabled;
      },

      /**
       * Register a callback invoked when the platform pauses the game
       * (ad break, app backgrounded, etc.).
       * @param {Function} callback
       */
      onPause(callback) {
        console.log(`${TAG} system.onPause() — callback registered`);
        pauseCallbacks.push(callback);
      },

      /**
       * Register a callback invoked when the platform resumes the game.
       * @param {Function} callback
       */
      onResume(callback) {
        console.log(`${TAG} system.onResume() — callback registered`);
        resumeCallbacks.push(callback);
      },
    },

    // ── Stub-only test helpers (not part of the real SDK) ──────────────────

    /** Simulate a platform-initiated pause (open browser console to test). */
    _triggerPause() {
      console.log(`${TAG} _triggerPause() — firing ${pauseCallbacks.length} callback(s)`);
      pauseCallbacks.forEach((cb) => cb());
    },

    /** Simulate a platform-initiated resume. */
    _triggerResume() {
      console.log(`${TAG} _triggerResume() — firing ${resumeCallbacks.length} callback(s)`);
      resumeCallbacks.forEach((cb) => cb());
    },
  };

  console.log(`${TAG} YouTube Playables SDK stub installed on window.ytgame`);
}
