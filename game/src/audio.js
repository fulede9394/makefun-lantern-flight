// audio.js — synthesized engine hum and festival chimes; no audio files, all WebAudio.

export function makeAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    return true;
  }

  function setEngine(throttle, speed, flying) {
    if (!ctx || !engine) return;
    const t = ctx.currentTime;
    engine.frequency.setTargetAtTime(52 + throttle * 74 + speed * 0.35, t, 0.08);
    engineGain.gain.setTargetAtTime(muted || !flying ? 0 : 0.028 + throttle * 0.05, t, 0.1);
  }

  function tone(freq, dur, gain, type = 'sine', when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  return {
    ensure, setEngine,
    toggleMute() { muted = !muted; return muted; },
    chime() { tone(1318, 0.5, 0.08); tone(1975, 0.7, 0.05, 'sine', 0.07); },
    ringBell() { tone(880, 0.6, 0.09, 'triangle'); tone(1320, 0.8, 0.06, 'triangle', 0.1); },
    thud() { tone(64, 0.5, 0.22, 'sine'); tone(42, 0.7, 0.18, 'triangle', 0.03); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 0.08, 'triangle', i * 0.13)); },
  };
}
