// All sound is synthesised in code with WebAudio: no audio files, no network.
// Short oscillator blips; pitch climbs with the combo so chains feel earned.

export function createAudio() {
  let ctx = null;
  let muted = false;
  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function blip(freq, dur, type = 'square', vol = 0.05, slideTo = null) {
    if (muted) return;
    const c = ensure(); if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    orb(combo) { blip(420 + Math.min(combo, 24) * 22, 0.07, 'square', 0.04); },
    lumen() { blip(660, 0.12, 'sine', 0.06, 990); },
    prism() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.14, 'triangle', 0.06), i * 70)); },
    relic() { [880, 1174, 1568].forEach((f, i) => setTimeout(() => blip(f, 0.12, 'sine', 0.05), i * 60)); },
    eatHunter() { blip(220, 0.25, 'sawtooth', 0.06, 880); },
    death() { blip(320, 0.5, 'sawtooth', 0.07, 60); },
    wave() { [392, 523, 659].forEach((f, i) => setTimeout(() => blip(f, 0.16, 'triangle', 0.06), i * 90)); },
    start() { [262, 392, 523, 784].forEach((f, i) => setTimeout(() => blip(f, 0.14, 'triangle', 0.06), i * 80)); },
  };
}
