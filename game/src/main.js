// main.js — Lantern Drift sortie logic: rings, lanterns, fuel, the buoy-lane landing,
// title and debrief screens, and an autopilot that flies the title backdrop (and demos).

import { buildWorld, heightAt } from './world.js';
import { freshPlane, stepPlane, surfaceBelow, clamp, wrapAngle } from './plane.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';

const canvas = document.getElementById('sky');
const renderer = createRenderer(canvas);
const hud = createHud(canvas);
const input = makeInput(canvas);
const audio = makeAudio();
const world = buildWorld();

const RING_GOAL = 8;
const LANTERN_GOAL = 10;
const SORTIE_SECONDS = 300;

const game = {
  mode: 'title', // title | flying | debrief
  plane: freshPlane(),
  score: 0, lanterns: 0, ringsDone: 0, nextRing: 0,
  phase: 'rings', timeLeft: SORTIE_SECONDS,
  banner: '', bannerT: 0, message: '', messageT: 0,
  particles: [], result: null, paused: false,
  best: Number(localStorage.getItem('lantern-drift-best') || 0),
  demo: location.hash.includes('demo'),
  autopilot: false,
};

function setBanner(text) { game.banner = text; game.bannerT = 3.4; }
function setMessage(text) { game.message = text; game.messageT = 1.6; }

function resetSortie() {
  game.plane = freshPlane();
  game.score = 0; game.lanterns = 0; game.ringsDone = 0; game.nextRing = 0;
  game.phase = 'rings'; game.timeLeft = SORTIE_SECONDS;
  game.particles = []; game.result = null; game.paused = false;
  for (const ring of world.rings) ring.done = false;
  for (const lan of world.lanterns) lan.taken = false;
  setBanner('Thread the golden rings around the harbor');
}

function startFlying() {
  resetSortie();
  game.mode = 'flying';
  audio.ensure();
}

function objective() {
  if (game.phase === 'rings') {
    const ring = world.rings[game.nextRing];
    return { x: ring.x, y: ring.y, z: ring.z, label: `ring ${game.nextRing + 1}` };
  }
  if (game.phase === 'lanterns') {
    let best = null, bestD = 1e9;
    for (const lan of world.lanterns) {
      if (lan.taken) continue;
      const d = Math.hypot(lan.x - game.plane.x, lan.z - game.plane.z);
      if (d < bestD) { bestD = d; best = lan; }
    }
    if (best) return { x: best.x, y: best.y, z: best.z, label: 'lantern' };
  }
  return { x: world.lane.x, y: 14, z: (world.lane.z0 + world.lane.z1) / 2, label: 'buoy lane' };
}

function phaseLabel() {
  if (game.phase === 'rings') return `mission: rings ${game.ringsDone}/${RING_GOAL}`;
  if (game.phase === 'lanterns') return `mission: lanterns ${game.lanterns}/${LANTERN_GOAL}`;
  return 'mission: land on the buoy lane';
}

function burst(x, y, z, rgb, count = 22, speed = 16) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.28, e = (Math.random() - 0.5) * 2;
    game.particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.random(), vy: e * speed * 0.7 + 4, vz: Math.sin(a) * speed * Math.random(),
      life: 0.9, maxLife: 0.9, size: 1.6 + Math.random() * 2.2, rgb,
    });
  }
}

function checkRing(prev) {
  if (game.phase !== 'rings') return;
  const ring = world.rings[game.nextRing];
  const p = game.plane;
  // Signed distance to the ring plane, before and after this step.
  const nx = Math.sin(ring.heading), nz = Math.cos(ring.heading);
  const before = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const after = (p.x - ring.x) * nx + (p.z - ring.z) * nz;
  if (before === 0 || Math.sign(before) === Math.sign(after)) return;
  const t = before / (before - after);
  const cx = prev.x + (p.x - prev.x) * t, cy = prev.y + (p.y - prev.y) * t, cz = prev.z + (p.z - prev.z) * t;
  const off = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  if (off > ring.r) { setMessage('missed the ring — circle back'); return; }
  ring.done = true;
  game.ringsDone++;
  const centered = off < ring.r * 0.38;
  game.score += centered ? 450 : 300;
  game.timeLeft += 6;
  burst(ring.x, ring.y, ring.z, '255,205,110', 30, 20);
  audio.ringBell();
  setMessage(centered ? 'dead centre! +450' : 'ring threaded +300');
  game.nextRing = (game.nextRing + 1) % world.rings.length;
  if (game.ringsDone >= RING_GOAL) {
    game.phase = 'lanterns';
    setBanner(`Gather ${LANTERN_GOAL} sky lanterns over the festival`);
  }
}

function checkLanterns(time) {
  const p = game.plane;
  for (const lan of world.lanterns) {
    if (lan.taken) continue;
    const y = lan.y + Math.sin(time * 0.5 + lan.phase) * 6;
    if (Math.hypot(lan.x - p.x, y - p.y, lan.z - p.z) < 26) {
      lan.taken = true;
      game.lanterns++;
      game.score += 120;
      p.fuel = Math.min(100, p.fuel + 2);
      burst(lan.x, y, lan.z, '255,180,96', 20, 13);
      audio.chime();
      setMessage(`lantern gathered +120  (${game.lanterns}/${LANTERN_GOAL})`);
      if (game.phase === 'lanterns' && game.lanterns >= LANTERN_GOAL) {
        game.phase = 'landing';
        setBanner('Bring her home: land northbound on the buoy lane');
      }
    }
  }
}

function finishSortie(kind) {
  const p = game.plane;
  let landing = '—', title = 'Sortie over', subtitle = '';
  if (kind === 'landed') {
    const smooth = clamp(1 - Math.abs(p.vy) / 9, 0, 1);
    const bonus = Math.round(400 + smooth * 500 + p.fuel * 4 + p.hull * 3);
    game.score += bonus;
    landing = smooth > 0.75 ? 'silk on water' : smooth > 0.45 ? 'firm splash' : 'heavy arrival';
    title = 'Home for the festival';
    subtitle = `touchdown bonus +${bonus}`;
    audio.fanfare();
  } else if (kind === 'crashed') {
    title = 'Down in the harbor';
    subtitle = 'the festival boats will fish you out';
    audio.thud();
  } else if (kind === 'roof') {
    title = 'Rooftop landing, of a sort';
    subtitle = 'the town is kind about it, mostly';
    audio.thud();
  } else {
    title = 'Dusk caught up with you';
    subtitle = 'land sooner next sortie, pilot';
  }
  const grade = game.score >= 5200 ? 'S' : game.score >= 4200 ? 'A'
    : game.score >= 3000 ? 'B' : game.score >= 1800 ? 'C' : 'D';
  game.result = {
    title, subtitle, rings: game.ringsDone, lanterns: game.lanterns,
    fuel: p.fuel, hull: p.hull, landing, score: game.score, grade,
  };
  if (game.score > game.best) {
    game.best = game.score;
    try { localStorage.setItem('lantern-drift-best', String(game.best)); } catch { /* private mode */ }
  }
  game.mode = 'debrief';
}

function checkSurface() {
  const p = game.plane;
  const surface = surfaceBelow(p, world.buildings);
  if (surface === 'air') return;
  if (surface === 'water') {
    const inLane = Math.abs(p.x - world.lane.x) < world.lane.half + 16
      && p.z > world.lane.z0 - 60 && p.z < world.lane.z1 + 160;
    const gentle = p.speed < 46 && p.vy > -7 && Math.abs(wrapAngle(p.heading)) < 0.7;
    burst(p.x, 3, p.z, '190,225,255', 46, 22);
    if (game.phase === 'landing' && inLane && gentle) finishSortie('landed');
    else if (gentle && p.speed < 40) {
      // A forgiving splash-and-go outside the lane: bounce back up, hull pays.
      p.y = 9; p.pitch = 0.16; p.speed = Math.max(p.speed, 34); p.hull -= 12;
      setMessage('splash! climb away — the lane is marked by buoys');
      audio.thud();
      if (p.hull <= 0) finishSortie('crashed');
    } else finishSortie('crashed');
    return;
  }
  if (surface === 'roof') { p.hull -= 34; finishSortie('roof'); return; }
  // Land: scrape and bounce if slow, otherwise it ends the sortie.
  if (p.speed < 42 && p.vy > -6) {
    p.y = heightAt(p.x, p.z) + 14; p.pitch = 0.2; p.hull -= 18;
    setMessage('scraped the hillside — climb!');
    audio.thud();
    if (p.hull <= 0) finishSortie('crashed');
  } else finishSortie('crashed');
}

// Autopilot: flies the title backdrop and the demo scenes, steering for the objective.
function autopilotControls() {
  const p = game.plane;
  const o = objective();
  const want = Math.atan2(o.x - p.x, o.z - p.z);
  const err = wrapAngle(want - p.heading);
  const bank = clamp(err * 1.5, -1, 1);
  const dist = Math.hypot(o.x - p.x, o.z - p.z);
  const wantPitch = clamp(Math.atan2(o.y - p.y, Math.max(60, dist)), -0.3, 0.34);
  const pitch = clamp(wantPitch / 0.52, -1, 1);
  const ground = Math.max(0, heightAt(p.x + Math.sin(p.heading) * 160, p.z + Math.cos(p.heading) * 160));
  const safePitch = p.y < ground + 55 ? 0.75 : pitch;
  return { bank, pitch: safePitch, throttleDelta: (0.66 - p.throttle) * 1.4 };
}

function stepGame(dt, time) {
  const events = input.takeEvents();
  if (events.mute) audio.toggleMute();
  if (game.mode === 'title') {
    game.autopilot = true;
    stepPlane(game.plane, autopilotControls(), dt);
    if (game.plane.y < 60) game.plane.y = 60;
    if (events.start && !game.demo) { game.autopilot = false; startFlying(); }
    return;
  }
  if (game.mode === 'debrief') {
    if (events.restart || events.start) startFlying();
    return;
  }
  if (events.pause) game.paused = !game.paused;
  if (events.restart) { startFlying(); return; }
  if (game.paused) return;

  const prev = { x: game.plane.x, y: game.plane.y, z: game.plane.z };
  const controls = game.autopilot ? autopilotControls() : input.readControls();
  stepPlane(game.plane, controls, dt);
  game.timeLeft -= dt;
  checkRing(prev);
  checkLanterns(time);
  checkSurface();
  if (game.mode === 'flying' && game.timeLeft <= 0) finishSortie('dusk');
  audio.setEngine(game.plane.throttle, game.plane.speed, game.mode === 'flying');
}

function stepParticles(dt) {
  for (const pt of game.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= 6 * dt;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
  // Spray off the floats when skimming the water.
  const p = game.plane;
  if (game.mode === 'flying' && p.y < 16 && heightAt(p.x, p.z) < 1 && Math.random() < 0.75) {
    game.particles.push({
      x: p.x + (Math.random() - 0.5) * 9, y: 2, z: p.z + (Math.random() - 0.5) * 9,
      vx: -Math.sin(p.heading) * 12, vy: 7 + Math.random() * 7, vz: -Math.cos(p.heading) * 12,
      life: 0.65, maxLife: 0.65, size: 2.4, rgb: '205,232,255',
    });
  }
}

function cameraFor(time) {
  const p = game.plane;
  if (game.mode === 'title' && !game.demo) {
    const a = time * 0.045 + 2.6;
    const pos = [Math.sin(a) * 1050, 300 + Math.sin(time * 0.11) * 30, 700 + Math.cos(a) * 1050];
    return {
      pos,
      heading: Math.atan2(0 - pos[0], 900 - pos[2]),
      pitch: -0.16, roll: 0,
    };
  }
  const back = 52, up = 15;
  return {
    pos: [
      p.x - Math.sin(p.heading) * back,
      p.y + up - Math.sin(p.pitch) * back * 0.55,
      p.z - Math.cos(p.heading) * back,
    ],
    heading: p.heading,
    pitch: p.pitch * 0.62 - 0.045,
    roll: p.roll * 0.34,
  };
}

// Demo scenes for screenshots and the attract flight: #demo, #demo-ring, #demo-town, #demo-land.
function applyDemoScene() {
  if (!game.demo) return;
  game.mode = 'flying';
  game.autopilot = true;
  resetSortie();
  game.mode = 'flying';
  if (location.hash.includes('town')) {
    Object.assign(game.plane, { x: -330, y: 235, z: 330, heading: 0.5, speed: 56, throttle: 0.64 });
    game.ringsDone = 3; game.nextRing = 3; game.score = 1250; game.lanterns = 2;
    world.rings[0].done = world.rings[1].done = world.rings[2].done = true;
    setBanner('Gather the sky lanterns over the festival');
  } else if (location.hash.includes('land')) {
    Object.assign(game.plane, { x: 6, y: 42, z: -880, heading: 0.02, pitch: -0.1, speed: 40, throttle: 0.34 });
    game.phase = 'landing'; game.ringsDone = 8; game.lanterns = 10; game.score = 4380;
    for (const ring of world.rings) ring.done = true;
    setBanner('Bring her home: land northbound on the buoy lane');
  } else {
    Object.assign(game.plane, { x: -24, y: 118, z: -640, heading: 0.04, speed: 57, throttle: 0.66 });
    setBanner('Thread the golden rings around the harbor');
  }
}
applyDemoScene();

// Screenshot/demo freeze: #demo&f=90 flies exactly 90 fixed steps, then holds the frame.
const freezeMatch = location.hash.match(/f=(\d+)/);
let freezeSteps = freezeMatch ? Number(freezeMatch[1]) : -1;
let simTime = 0;

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  let time = now / 1000;
  if (freezeSteps >= 0) {
    if (freezeSteps > 0) {
      freezeSteps--;
      simTime += 1 / 30;
      stepGame(1 / 30, simTime);
      stepParticles(1 / 30);
      if (game.bannerT > 0) game.bannerT -= 1 / 30;
      if (game.messageT > 0) { game.messageT -= 1 / 30; if (game.messageT <= 0) game.message = ''; }
    }
    time = simTime + 2.6; // a pleasing fixed dusk moment for beams and blinkers
  } else {
    stepGame(dt, time);
    stepParticles(dt);
    if (game.bannerT > 0) game.bannerT -= dt;
    if (game.messageT > 0) { game.messageT -= dt; if (game.messageT <= 0) game.message = ''; }
  }

  const { W, H } = renderer.size();
  const cam = renderer.draw({
    world, plane: game.plane, cam: cameraFor(time),
    nextRing: game.phase === 'rings' ? game.nextRing : -1,
    particles: game.particles,
    showPlane: game.mode !== 'title' || game.demo,
    hull: game.plane.hull,
  }, time);

  if (game.mode === 'title' && !game.demo) hud.drawTitle(W, H, game.best);
  else if (game.mode === 'debrief') {
    hud.drawInstruments(W, H, hudState(), cam);
    hud.drawDebrief(W, H, game.result);
  } else hud.drawInstruments(W, H, hudState(), cam);
  if (game.paused) {
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9c9';
    ctx.fillText('paused — P to resume', W / 2, H / 2);
  }
  requestAnimationFrame(frame);
}

function hudState() {
  return {
    plane: game.plane, score: game.score, timeLeft: game.timeLeft,
    ringsDone: game.ringsDone, ringsTotal: RING_GOAL, lanterns: game.lanterns,
    phaseLabel: phaseLabel(), objective: objective(),
    banner: game.bannerT > 0 ? game.banner : '', bannerT: clamp(game.bannerT, 0, 1),
    message: game.message,
  };
}

requestAnimationFrame(frame);
