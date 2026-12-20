// plane.js — the lantern seaplane's flight model: throttle, bank, pitch, stall, fuel.
// Units are metres and seconds; heading 0 is north (+z), growing clockwise seen from above.

import { heightAt } from './world.js';

export const PLANE = {
  minSpeed: 20, maxSpeed: 92, cruise: 52,
  maxBank: 1.05, maxPitch: 0.52,
};

export function freshPlane() {
  return {
    x: 0, y: 128, z: -980,          // south of the harbor, lined up on the first ring
    heading: 0, pitch: 0.02, roll: 0,
    speed: 54, throttle: 0.62,
    fuel: 100, hull: 100,
    vy: 0, stalled: false, splashed: false,
  };
}

// controls: { bank: -1..1, pitch: -1..1, throttleDelta: per-second change }
export function stepPlane(p, controls, dt) {
  p.throttle = clamp(p.throttle + controls.throttleDelta * dt, 0, 1);
  const targetRoll = controls.bank * PLANE.maxBank;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.2);
  const targetPitch = controls.pitch * PLANE.maxPitch;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.4);

  // Throttle discipline: climbing bleeds speed, diving buys it back, hard bank drags.
  const thrust = p.throttle * PLANE.maxSpeed;
  const gravityTrade = -Math.sin(p.pitch) * 26;
  const bankDrag = Math.abs(Math.sin(p.roll)) * 7;
  p.speed += (thrust - p.speed + gravityTrade - bankDrag) * dt * 0.55;
  p.speed = clamp(p.speed, 8, 118);

  p.stalled = p.speed < PLANE.minSpeed;
  if (p.stalled) p.pitch += (-0.34 - p.pitch) * dt * 1.6; // nose drops until speed returns

  const turnRate = Math.tan(p.roll) * 9.8 / Math.max(26, p.speed) * 1.9;
  p.heading = wrapAngle(p.heading + turnRate * dt);

  const lift = p.stalled ? 0.35 : 1;
  p.vy = Math.sin(p.pitch) * p.speed * lift - (p.stalled ? 9 : 0);
  const flat = Math.cos(p.pitch) * p.speed;
  p.x += Math.sin(p.heading) * flat * dt;
  p.z += Math.cos(p.heading) * flat * dt;
  p.y += p.vy * dt;
  if (p.y > 620) { p.y = 620; p.pitch = Math.min(p.pitch, 0); }

  p.fuel = Math.max(0, p.fuel - dt * (0.32 + p.throttle * 1.05));
  if (p.fuel <= 0) p.throttle = Math.max(0, p.throttle - dt * 0.5);
  return p;
}

// What the surface under the floats says: 'air', 'water', 'land', or 'roof'.
export function surfaceBelow(p, buildings) {
  const ground = heightAt(p.x, p.z);
  if (p.y <= Math.max(2.2, ground + 2.2)) return ground > 1 ? 'land' : 'water';
  for (const b of buildings) {
    if (Math.abs(p.x - b.x) < b.w / 2 + 3 && Math.abs(p.z - b.z) < b.d / 2 + 3 && p.y < b.top + 2) {
      return 'roof';
    }
  }
  return 'air';
}

export function headingDegrees(p) {
  return ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
