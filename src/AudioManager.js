/**
 * AudioManager.js
 *
 * Procedural audio system for Squirrel Nut Heist.
 * Generates ALL sounds via Web Audio API — zero external files.
 *
 * YouTube Playables compliance:
 *   • Checks ytgame.system.isAudioEnabled() before every sound.
 *   • Responds to YouTube pause/resume events (suspends/resumes AudioContext).
 *   • Starts muted; unlocks on first user interaction.
 *   • Exposes a mute toggle (toggled via toggleMute() and drawn via drawMuteButton).
 *
 * Singleton pattern: import { audio } from './AudioManager.js'
 */

// ─── Singleton instance ───────────────────────────────────────────────────────

let _instance = null;

export function getAudioManager() {
  if (!_instance) _instance = new AudioManager();
  return _instance;
}

// ─── Constants ────────────────────────────────────────────────────────────────

// Mute button geometry (virtual px — sits just left of the RunButton)
// RunButton occupies x=1716..1896 (width=180, margin=24).
// We place the mute button at x=1646 (10px gap to RunButton's left edge).
const MUTE_BTN_X = 1646;
const MUTE_BTN_Y = 24;
const MUTE_BTN_W = 60;
const MUTE_BTN_H = 60;
const MUTE_BTN_R = 12;

// ─── AudioManager class ───────────────────────────────────────────────────────

class AudioManager {
  constructor() {
    /** @type {AudioContext|null} */
    this._ctx = null;

    /** Master gain node — all sounds route through this */
    this._masterGain = null;

    /** Whether the user has explicitly muted */
    this._muted = false;

    /** Whether the AudioContext has been unlocked (needs user gesture) */
    this._unlocked = false;

    /** Active looping sound nodes (fan, elevator, zipline) */
    this._loops = new Map();  // key → { source, gain }

    /** Is the game currently YouTube-paused? */
    this._ytPaused = false;

    this._init();
  }

  // ─── Init ─────────────────────────────────────────────────────────────────

  _init() {
    // AudioContext starts suspended until user interaction
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this._ctx = new Ctx();
      this._masterGain = this._ctx.createGain();
      this._masterGain.gain.value = 0.7;
      this._masterGain.connect(this._ctx.destination);
    } catch (e) {
      console.warn('[AudioManager] Could not create AudioContext:', e);
    }
  }

  /**
   * Called on first user interaction to resume the AudioContext.
   * Must be called from a user-gesture handler (tap, click, keydown).
   */
  unlock() {
    if (this._unlocked || !this._ctx) return;
    if (this._ctx.state === 'suspended') {
      this._ctx.resume().then(() => {
        this._unlocked = true;
        console.log('[AudioManager] AudioContext unlocked');
      });
    } else {
      this._unlocked = true;
    }
  }

  // ─── YouTube Playables integration ───────────────────────────────────────

  /** Called when YouTube platform pauses the game */
  onYTPause() {
    this._ytPaused = true;
    if (this._ctx && this._ctx.state === 'running') {
      this._ctx.suspend();
    }
    this._stopAllLoops();
  }

  /** Called when YouTube platform resumes the game */
  onYTResume() {
    this._ytPaused = false;
    if (this._ctx && this._ctx.state === 'suspended' && this._unlocked) {
      this._ctx.resume();
    }
  }

  /** Returns true if audio should play */
  _canPlay() {
    if (this._muted) return false;
    if (this._ytPaused) return false;
    if (!this._ctx || !this._unlocked) return false;
    if (this._ctx.state !== 'running') return false;
    // YouTube SDK check
    if (window.ytgame?.system?.isAudioEnabled() === false) return false;
    return true;
  }

  // ─── Mute toggle ─────────────────────────────────────────────────────────

  get isMuted() { return this._muted; }

  toggleMute() {
    this._muted = !this._muted;
    if (this._masterGain) {
      this._masterGain.gain.value = this._muted ? 0 : 0.7;
    }
    if (this._muted) {
      this._stopAllLoops();
    }
    console.log(`[AudioManager] muted=${this._muted}`);
  }

  /**
   * Draw the mute toggle button in the top-right HUD corner.
   * @param {CanvasRenderingContext2D} ctx
   */
  drawMuteButton(ctx) {
    const x = MUTE_BTN_X;
    const y = MUTE_BTN_Y;
    const w = MUTE_BTN_W;
    const h = MUTE_BTN_H;
    const r = MUTE_BTN_R;

    ctx.save();

    // Panel background
    ctx.fillStyle = 'rgba(20,40,10,0.72)';
    _rrectPath(ctx, x, y, w, h, r);
    ctx.fill();

    // Icon
    const cx = x + w / 2;
    const cy = y + h / 2;

    ctx.fillStyle = this._muted ? '#E74C3C' : '#ABEBC6';
    ctx.font = 'bold 28px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this._muted ? '🔇' : '🔊', cx, cy + 2);

    ctx.restore();
  }

  /**
   * Hit-test for the mute button (virtual coords).
   * @param {number} wx
   * @param {number} wy
   * @returns {boolean}
   */
  hitTestMuteButton(wx, wy) {
    return (
      wx >= MUTE_BTN_X &&
      wx <= MUTE_BTN_X + MUTE_BTN_W &&
      wy >= MUTE_BTN_Y &&
      wy <= MUTE_BTN_Y + MUTE_BTN_H
    );
  }

  // ─── Low-level audio helpers ──────────────────────────────────────────────

  /** Create and return a GainNode connected to master. */
  _makeGain(value = 1.0) {
    const g = this._ctx.createGain();
    g.gain.value = value;
    g.connect(this._masterGain);
    return g;
  }

  /**
   * Fill a buffer with white noise.
   * @param {number} sampleRate
   * @param {number} duration  seconds
   * @returns {AudioBuffer}
   */
  _makeNoiseBuffer(duration = 1.0) {
    const sr     = this._ctx.sampleRate;
    const frames = Math.ceil(sr * duration);
    const buf    = this._ctx.createBuffer(1, frames, sr);
    const data   = buf.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  /**
   * Schedule a gain ramp (attack then decay) on a GainNode.
   * @param {GainNode} gainNode
   * @param {number}   peak       peak gain value
   * @param {number}   attack     attack duration (s)
   * @param {number}   decay      decay duration (s)
   * @param {number}   startTime  AudioContext time to begin
   */
  _adsr(gainNode, peak, attack, decay, startTime) {
    const g = gainNode.gain;
    g.setValueAtTime(0, startTime);
    g.linearRampToValueAtTime(peak, startTime + attack);
    g.exponentialRampToValueAtTime(0.0001, startTime + attack + decay);
  }

  // ─── Sound effects ────────────────────────────────────────────────────────

  /**
   * BOUNCE — springy "boing".
   * Quick sine wave sweeping from 300 Hz → 800 Hz, 0.15 s.
   */
  playBounce() {
    if (!this._canPlay()) return;
    const ctx = this._ctx;
    const now = ctx.currentTime;
    const dur = 0.15;

    const osc  = ctx.createOscillator();
    const gain = this._makeGain(0);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(800, now + dur);

    osc.connect(gain);
    osc.start(now);
    osc.stop(now + dur + 0.01);

    this._adsr(gain, 0.55, 0.01, dur - 0.01, now);
  }

  /**
   * FAN_WHOOSH — continuous filtered white noise, loops while fan is active.
   * @param {string} key  unique identifier for the loop (e.g. 'fan_0')
   */
  startFanLoop(key) {
    if (!this._canPlay()) return;
    if (this._loops.has(key)) return;   // already running

    const ctx  = this._ctx;
    const buf  = this._makeNoiseBuffer(2.0);

    const src  = ctx.createBufferSource();
    src.buffer = buf;
    src.loop   = true;

    const bpf  = ctx.createBiquadFilter();
    bpf.type            = 'bandpass';
    bpf.frequency.value = 800;
    bpf.Q.value         = 1.2;

    const gain = this._makeGain(0);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.3);

    src.connect(bpf);
    bpf.connect(gain);
    src.start();

    this._loops.set(key, { source: src, gain, extra: bpf });
  }

  stopFanLoop(key) {
    if (!this._loops.has(key)) return;
    const { source, gain } = this._loops.get(key);
    const ctx = this._ctx;
    if (ctx) {
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    }
    setTimeout(() => {
      try { source.stop(); } catch (_) {}
      this._loops.delete(key);
    }, 350);
  }

  /**
   * CATAPULT_LAUNCH — wooden creak + whoosh, 0.4 s.
   */
  playCatapultLaunch() {
    if (!this._canPlay()) return;
    const ctx = this._ctx;
    const now = ctx.currentTime;

    // ── Part 1: wooden creak (low noise burst 0–0.12 s) ─────────────────────
    const creakBuf = this._makeNoiseBuffer(0.15);
    const creak    = ctx.createBufferSource();
    creak.buffer   = creakBuf;

    const lpf = ctx.createBiquadFilter();
    lpf.type            = 'lowpass';
    lpf.frequency.value = 320;

    const creakGain = this._makeGain(0);
    creak.connect(lpf);
    lpf.connect(creakGain);
    creak.start(now);
    creak.stop(now + 0.15);
    this._adsr(creakGain, 0.45, 0.02, 0.12, now);

    // ── Part 2: whoosh (filtered noise sweep 0.12–0.4 s) ────────────────────
    const whooshBuf = this._makeNoiseBuffer(0.3);
    const whoosh    = ctx.createBufferSource();
    whoosh.buffer   = whooshBuf;

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(200,  now + 0.12);
    bpf.frequency.exponentialRampToValueAtTime(2000, now + 0.4);
    bpf.Q.value = 1.5;

    const whooshGain = this._makeGain(0);
    whoosh.connect(bpf);
    bpf.connect(whooshGain);
    whoosh.start(now + 0.12);
    whoosh.stop(now + 0.42);
    this._adsr(whooshGain, 0.50, 0.04, 0.24, now + 0.12);
  }

  /**
   * ELEVATOR_HUM — low sine at 80 Hz with slight warble, loops while moving.
   * @param {string} key  unique identifier (e.g. 'elev_0')
   */
  startElevatorHum(key) {
    if (!this._canPlay()) return;
    if (this._loops.has(key)) return;

    const ctx = this._ctx;
    const now = ctx.currentTime;

    // Main hum oscillator
    const osc  = ctx.createOscillator();
    osc.type   = 'sine';
    osc.frequency.value = 80;

    // LFO for warble (± 3 Hz at 3 Hz rate)
    const lfo     = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value  = 3.0;
    lfoGain.gain.value   = 3.0;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start(now);

    const gain = this._makeGain(0);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.3);

    osc.connect(gain);
    osc.start(now);

    this._loops.set(key, { source: osc, gain, extra: [lfo, lfoGain] });
  }

  stopElevatorHum(key) {
    if (!this._loops.has(key)) return;
    const { source, gain, extra } = this._loops.get(key);
    const ctx = this._ctx;
    if (ctx) {
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
    }
    setTimeout(() => {
      try { source.stop(); } catch (_) {}
      if (Array.isArray(extra)) extra.forEach(n => { try { n.stop?.(); } catch (_) {} });
      this._loops.delete(key);
    }, 400);
  }

  /**
   * ZIPLINE_SLIDE — high metallic whine, sawtooth at 2000 Hz descending,
   * loops while sliding.
   * @param {string} key  unique identifier (e.g. 'zip_0')
   */
  startZiplineSlide(key) {
    if (!this._canPlay()) return;
    if (this._loops.has(key)) return;

    const ctx = this._ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type  = 'sawtooth';
    osc.frequency.setValueAtTime(2000, now);
    osc.frequency.linearRampToValueAtTime(1400, now + 1.5); // slow descent

    const gain = this._makeGain(0);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.08);

    osc.connect(gain);
    osc.start(now);

    this._loops.set(key, { source: osc, gain });
  }

  stopZiplineSlide(key) {
    if (!this._loops.has(key)) return;
    const { source, gain } = this._loops.get(key);
    const ctx = this._ctx;
    if (ctx) {
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.15);
    }
    setTimeout(() => {
      try { source.stop(); } catch (_) {}
      this._loops.delete(key);
    }, 200);
  }

  /**
   * ROPE_CLIMB — ascending triangle tone 300→500 Hz, soft and rhythmic,
   * loops while the squirrel climbs the rope.
   * @param {string} key  unique identifier (e.g. 'rope_abc12')
   */
  startRopeClimb(key) {
    if (!this._canPlay()) return;
    if (this._loops.has(key)) return;

    const ctx = this._ctx;
    const now = ctx.currentTime;

    // Triangle oscillator — softer than sawtooth, gives a woody/rope feel
    const osc = ctx.createOscillator();
    osc.type  = 'triangle';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.linearRampToValueAtTime(520, now + 1.8);  // rises as squirrel climbs

    const gain = this._makeGain(0);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.12);

    osc.connect(gain);
    osc.start(now);

    this._loops.set(key, { source: osc, gain });
  }

  stopRopeClimb(key) {
    if (!this._loops.has(key)) return;
    const { source, gain } = this._loops.get(key);
    const ctx = this._ctx;
    if (ctx) {
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.15);
    }
    setTimeout(() => {
      try { source.stop(); } catch (_) {}
      this._loops.delete(key);
    }, 200);
  }

  /**
   * SQUIRREL_JUMP — soft "hup", very short noise burst with quick pitch up.
   * 0.05 s.
   */
  playSquirrelJump() {
    if (!this._canPlay()) return;
    const ctx = this._ctx;
    const now = ctx.currentTime;
    const dur = 0.05;

    const buf  = this._makeNoiseBuffer(dur + 0.01);
    const src  = ctx.createBufferSource();
    src.buffer = buf;

    const hpf = ctx.createBiquadFilter();
    hpf.type            = 'highpass';
    hpf.frequency.value = 600;

    // Pitch-like sweep via an additional bandpass riding up
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(400, now);
    bpf.frequency.linearRampToValueAtTime(900, now + dur);
    bpf.Q.value = 3;

    const gain = this._makeGain(0);
    src.connect(hpf);
    hpf.connect(bpf);
    bpf.connect(gain);

    src.start(now);
    src.stop(now + dur + 0.01);
    this._adsr(gain, 0.28, 0.005, dur, now);
  }

  /**
   * SQUIRREL_LAND — soft thud, low sine at 100 Hz, very short decay.
   * 0.05 s.
   */
  playSquirrelLand() {
    if (!this._canPlay()) return;
    const ctx = this._ctx;
    const now = ctx.currentTime;
    const dur = 0.07;

    // Sub thud
    const osc  = ctx.createOscillator();
    osc.type   = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + dur);

    // Noise transient
    const noiseBuf = this._makeNoiseBuffer(dur);
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const lpf = ctx.createBiquadFilter();
    lpf.type            = 'lowpass';
    lpf.frequency.value = 250;

    const gain      = this._makeGain(0);
    const noiseGain = this._makeGain(0);

    osc.connect(gain);
    noiseSrc.connect(lpf);
    lpf.connect(noiseGain);

    osc.start(now);
    osc.stop(now + dur + 0.01);
    noiseSrc.start(now);
    noiseSrc.stop(now + dur + 0.01);

    this._adsr(gain,      0.30, 0.004, dur - 0.004, now);
    this._adsr(noiseGain, 0.18, 0.003, dur - 0.003, now);
  }

  /**
   * SQUIRREL_DEATH — descending whistle, sine from 800 Hz → 200 Hz over 0.5 s,
   * then silence.
   */
  playSquirrelDeath() {
    if (!this._canPlay()) return;
    const ctx = this._ctx;
    const now = ctx.currentTime;
    const dur = 0.55;

    const osc  = ctx.createOscillator();
    osc.type   = 'sine';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.5);

    const gain = this._makeGain(0);
    this._adsr(gain, 0.40, 0.01, 0.52, now);

    osc.connect(gain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  /**
   * LEVEL_COMPLETE — ascending arpeggio: C5, E5, G5 (0.1 s apart) + final chord.
   */
  playLevelComplete() {
    if (!this._canPlay()) return;
    const ctx = this._ctx;
    const now = ctx.currentTime;

    // Note frequencies
    const C5 = 523.25;
    const E5 = 659.25;
    const G5 = 783.99;

    const noteDur    = 0.18;
    const noteFade   = 0.25;
    const noteSpread = 0.10;

    // Individual arpeggio notes
    [C5, E5, G5].forEach((freq, i) => {
      const t   = now + i * noteSpread;
      const osc = ctx.createOscillator();
      osc.type  = 'sine';
      osc.frequency.value = freq;

      const gain = this._makeGain(0);
      this._adsr(gain, 0.35, 0.01, noteDur + noteFade, t);
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + noteDur + noteFade + 0.05);
    });

    // Final chord (all three together at t + 3 * spread)
    const chordStart = now + 3 * noteSpread + 0.05;
    const chordDur   = 0.8;
    [C5, E5, G5].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type  = 'sine';
      osc.frequency.value = freq;

      const gain = this._makeGain(0);
      this._adsr(gain, 0.30, 0.02, chordDur, chordStart);
      osc.connect(gain);
      osc.start(chordStart);
      osc.stop(chordStart + chordDur + 0.05);
    });
  }

  /**
   * ITEM_PLACE — soft click, single sine blip at 600 Hz, 0.02 s.
   */
  playItemPlace() {
    if (!this._canPlay()) return;
    const ctx = this._ctx;
    const now = ctx.currentTime;
    const dur = 0.02;

    const osc  = ctx.createOscillator();
    osc.type   = 'sine';
    osc.frequency.value = 600;

    const gain = this._makeGain(0);
    this._adsr(gain, 0.28, 0.003, dur, now);

    osc.connect(gain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  /**
   * ITEM_ROTATE — mechanical click, noise burst + sine at 400 Hz, 0.05 s.
   */
  playItemRotate() {
    if (!this._canPlay()) return;
    const ctx = this._ctx;
    const now = ctx.currentTime;
    const dur = 0.05;

    // Noise click
    const noiseBuf = this._makeNoiseBuffer(dur);
    const noise    = ctx.createBufferSource();
    noise.buffer   = noiseBuf;

    const bpf = ctx.createBiquadFilter();
    bpf.type            = 'bandpass';
    bpf.frequency.value = 2000;
    bpf.Q.value         = 4;

    const noiseGain = this._makeGain(0);
    noise.connect(bpf);
    bpf.connect(noiseGain);
    noise.start(now);
    noise.stop(now + dur + 0.01);
    this._adsr(noiseGain, 0.22, 0.004, dur - 0.004, now);

    // Tone click
    const osc  = ctx.createOscillator();
    osc.type   = 'sine';
    osc.frequency.value = 400;

    const toneGain = this._makeGain(0);
    this._adsr(toneGain, 0.20, 0.003, dur, now);
    osc.connect(toneGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  /**
   * BUTTON_TAP — UI click, sine at 800 Hz, 0.03 s.
   */
  playButtonTap() {
    if (!this._canPlay()) return;
    const ctx = this._ctx;
    const now = ctx.currentTime;
    const dur = 0.03;

    const osc  = ctx.createOscillator();
    osc.type   = 'sine';
    osc.frequency.value = 800;

    const gain = this._makeGain(0);
    this._adsr(gain, 0.30, 0.003, dur, now);

    osc.connect(gain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  /**
   * CELEBRATION — repeating happy jingle, short ascending pattern looping ~2 s.
   */
  playCelebration() {
    if (!this._canPlay()) return;
    const ctx     = this._ctx;
    const now     = ctx.currentTime;
    const pattern = [523.25, 587.33, 659.25, 783.99]; // C5 D5 E5 G5
    const step    = 0.09;
    const noteDur = 0.12;
    const repeats = 4;   // ~2 s total

    for (let rep = 0; rep < repeats; rep++) {
      pattern.forEach((freq, i) => {
        const t   = now + (rep * pattern.length + i) * step;
        const osc = ctx.createOscillator();
        osc.type  = 'triangle';
        osc.frequency.value = freq;

        const gain = this._makeGain(0);
        this._adsr(gain, 0.28, 0.005, noteDur, t);
        osc.connect(gain);
        osc.start(t);
        osc.stop(t + noteDur + 0.01);
      });
    }
  }

  // ─── Loop management ──────────────────────────────────────────────────────

  /** Stop and clean up all active loops (used on YT pause / level reset). */
  _stopAllLoops() {
    for (const [key, { source, extra }] of this._loops.entries()) {
      try { source.stop(); } catch (_) {}
      if (Array.isArray(extra)) {
        extra.forEach(n => { try { n.stop?.(); } catch (_) {} });
      }
    }
    this._loops.clear();
  }

  /**
   * Call when leaving a RUN phase to clean up all positional loops.
   * Items register loops by key; this blanket-stops everything.
   */
  stopAllGameLoops() {
    this._stopAllLoops();
  }
}

// ─── Utility ─────────────────────────────────────────────────────────────────

function _rrectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
