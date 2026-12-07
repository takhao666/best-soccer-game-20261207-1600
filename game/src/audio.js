// All sound is synthesized live with WebAudio: no audio files, no network.
// A kick is a low thump, a whistle is two square tones, a cheer is filtered noise
// that swells, and a save is a soft glove thud. The context is created on the
// first user gesture, so nothing plays before the player has touched the game.

export function createAudio() {
  let context = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (context) return context;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    return context;
  }

  function tone(freq, seconds, type, gainValue, slideTo) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.02);
  }

  function noise(seconds, gainValue, filterFreq, swell) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    if (swell) {
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainValue, now + seconds * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    } else {
      gain.gain.setValueAtTime(gainValue, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    }
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    source.stop(now + seconds + 0.02);
  }

  return {
    /** Call from any real gesture so the browser lets audio start. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') void ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (muted && cheerNodes) {
        try { cheerNodes.gain.gain.setTargetAtTime(0, context.currentTime, 0.05); } catch { /* already stopped */ }
        cheerNodes = null;
      }
      return muted;
    },
    get muted() {
      return muted;
    },
    kick(power) {
      tone(150 + power * 60, 0.12, 'sine', 0.5, 55);
      noise(0.06, 0.25, 900, false);
    },
    pass() {
      tone(210, 0.07, 'sine', 0.22, 120);
    },
    bounce() {
      tone(95, 0.08, 'sine', 0.3, 60);
    },
    save() {
      noise(0.12, 0.3, 500, false);
      tone(120, 0.1, 'sine', 0.3, 70);
    },
    whistle(long) {
      tone(2350, long ? 0.9 : 0.28, 'square', 0.12);
      if (long) {
        window.setTimeout(() => tone(2350, 0.7, 'square', 0.12), 1000);
        window.setTimeout(() => tone(2350, 1.1, 'square', 0.12), 1900);
      }
    },
    cheer() {
      noise(2.6, 0.5, 1100, true);
      tone(660, 0.5, 'triangle', 0.06, 880);
    },
    click() {
      tone(520, 0.05, 'triangle', 0.15);
    },
  };
}
