// input.js — keyboard and mouse steering for Lantern Drift.
// Arrows or A/D bank, arrows up/down pitch, W/S throttle, mouse drag steers too.

export function makeInput(canvas) {
  const keys = new Set();
  const state = { dragBank: 0, dragPitch: 0, dragging: false, lastX: 0, lastY: 0 };
  const events = { start: false, restart: false, pause: false, mute: false };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k);
    if (k === 'enter' || k === ' ') events.start = true;
    if (k === 'r') events.restart = true;
    if (k === 'p') events.pause = true;
    if (k === 'm') events.mute = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown', (e) => {
    state.dragging = true; state.lastX = e.clientX; state.lastY = e.clientY;
    events.start = true;
  });
  window.addEventListener('pointerup', () => {
    state.dragging = false; state.dragBank = 0; state.dragPitch = 0;
  });
  window.addEventListener('pointermove', (e) => {
    if (!state.dragging) return;
    state.dragBank = clamp((e.clientX - state.lastX) / 130, -1, 1);
    state.dragPitch = clamp((state.lastY - e.clientY) / 130, -1, 1);
  });

  function readControls() {
    let bank = state.dragBank, pitch = state.dragPitch, throttleDelta = 0;
    if (keys.has('arrowleft') || keys.has('a')) bank = -1;
    if (keys.has('arrowright') || keys.has('d')) bank = 1;
    if (keys.has('arrowup')) pitch = 1;
    if (keys.has('arrowdown')) pitch = -1;
    if (keys.has('w') || keys.has('shift')) throttleDelta = 0.55;
    if (keys.has('s') || keys.has('control')) throttleDelta = -0.55;
    if (keys.has('1')) throttleDelta = -2;      // chop to idle
    if (keys.has('2')) throttleDelta = 2;       // full festival power
    return { bank, pitch, throttleDelta };
  }

  function takeEvents() {
    const out = { ...events };
    events.start = events.restart = events.pause = events.mute = false;
    return out;
  }
  return { readControls, takeEvents };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
