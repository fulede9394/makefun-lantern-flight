// world.js — Lantern Drift's harbor: seeded terrain, town, boats, rings, lanterns.
// Everything is generated from one seed so every sortie flies the same festival night.

export function makeRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Land masses: the town peninsula plus three low islands. heightAt blends them.
const LAND = [
  { x: 0, z: 1050, r: 780, h: 46 },     // main peninsula the town sits on
  { x: -1150, z: 250, r: 430, h: 34 },  // west island with the lighthouse point
  { x: 1250, z: 420, r: 500, h: 40 },   // east island, pine ridge
  { x: 350, z: 2050, r: 650, h: 58 },   // far north hills behind the town
  { x: -700, z: -850, r: 380, h: 26 },  // south-west islet
];

export function heightAt(x, z) {
  let h = -6; // seabed
  for (const m of LAND) {
    const dx = x - m.x, dz = z - m.z;
    const d = Math.sqrt(dx * dx + dz * dz) / m.r;
    if (d < 1) {
      const fall = Math.cos(d * Math.PI * 0.5);
      const bump = 1 + 0.16 * Math.sin(x * 0.011 + z * 0.007) + 0.1 * Math.sin(x * 0.031 - z * 0.017);
      h = Math.max(h, m.h * fall * fall * bump - 4);
    }
  }
  return h;
}

const WALLS = ['#8a5a44', '#9c6b4f', '#7c4f3e', '#a8765a', '#6f5a52', '#96604a'];
const ROOFS = ['#4a2f3a', '#5a3540', '#3d2c44', '#63393a'];

export function buildWorld() {
  const rng = makeRng(20261220);
  const buildings = [];
  // Town streets: two arcs of houses climbing the peninsula, windows lit for the festival.
  for (let i = 0; i < 210; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 90 + Math.pow(rng(), 0.7) * 560;
    const x = Math.cos(ang) * rad * 1.15;
    const z = 1050 + Math.sin(ang) * rad * 0.82;
    const ground = heightAt(x, z);
    if (ground < 3) continue;
    const w = 16 + rng() * 22, d = 16 + rng() * 22;
    const hgt = 15 + rng() * 34 + Math.max(0, 26 - rad * 0.05);
    const floors = Math.max(2, Math.round(hgt / 9));
    const cols = Math.max(2, Math.round(w / 8));
    const lit = [];
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) lit.push(rng() < 0.62 ? 0.55 + rng() * 0.45 : 0);
    }
    buildings.push({
      x, z, w, d, top: ground + hgt, ground,
      wall: WALLS[(rng() * WALLS.length) | 0],
      roof: ROOFS[(rng() * ROOFS.length) | 0],
      floors, cols, lit, seed: rng(),
    });
  }
  // Pine trees on the islands and the town's upper slopes.
  const pines = [];
  for (let i = 0; i < 260; i++) {
    const m = LAND[(rng() * LAND.length) | 0];
    const ang = rng() * Math.PI * 2, rad = Math.sqrt(rng()) * m.r * 0.92;
    const x = m.x + Math.cos(ang) * rad, z = m.z + Math.sin(ang) * rad;
    const g = heightAt(x, z);
    if (g < 5) continue;
    pines.push({ x, z, g, h: 13 + rng() * 15, sway: rng() * 6.28 });
  }
  // Fishing boats at anchor, each with a festival lantern on the mast.
  const boats = [];
  for (let i = 0; i < 26; i++) {
    const ang = rng() * Math.PI * 2, rad = 520 + rng() * 900;
    const x = Math.cos(ang) * rad, z = 500 + Math.sin(ang) * rad * 0.8;
    if (heightAt(x, z) > -2) continue;
    boats.push({ x, z, heading: rng() * 6.28, hue: rng(), bob: rng() * 6.28 });
  }
  // The ring course: a loop around the harbor, climbing over the town.
  const rings = [];
  const ringSpots = [
    [0, 120, -350], [-420, 150, 60], [-760, 190, 520], [-480, 240, 980],
    [0, 285, 1180], [520, 250, 1010], [820, 205, 560], [560, 160, 90],
  ];
  for (let i = 0; i < ringSpots.length; i++) {
    const [x, y, z] = ringSpots[i];
    const [nx, , nz] = ringSpots[(i + 1) % ringSpots.length];
    rings.push({ x, y, z, r: 34, heading: Math.atan2(nx - x, nz - z), done: false });
  }
  // Sky lanterns drifting up from the festival — collect them for score and a sip of fuel.
  const lanterns = [];
  for (let i = 0; i < 40; i++) {
    const ang = rng() * Math.PI * 2, rad = 150 + rng() * 1050;
    lanterns.push({
      x: Math.cos(ang) * rad, z: 600 + Math.sin(ang) * rad * 0.85,
      y: 70 + rng() * 230, phase: rng() * 6.28, taken: false,
    });
  }
  // Water landing lane: two rows of buoys south of the town, heading north into the harbor.
  const lane = { x: 0, z0: -620, z1: -60, half: 42 };
  const buoys = [];
  for (let z = lane.z0; z <= lane.z1; z += 70) {
    buoys.push({ x: lane.x - lane.half, z }, { x: lane.x + lane.half, z });
  }
  return {
    buildings, pines, boats, rings, lanterns, buoys, lane,
    lighthouse: { x: -880, z: 430 },
  };
}
