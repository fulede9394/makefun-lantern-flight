// render.js — Lantern Drift's dusk renderer: chase camera, painter-sorted low-poly harbor,
// glowing rings and sky lanterns, and the seaplane drawn in frame with its lantern string.

import { heightAt, makeRng } from './world.js';
import { clamp } from './plane.js';

const FOG = [232, 138, 92];
const SUN_AZ = -0.72; // sun sits low over the west water

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function fogged(hex, dist, alpha = 1) {
  const c = hexRgb(hex);
  const f = clamp((dist - 350) / 2100, 0, 0.82);
  const r = Math.round(c[0] + (FOG[0] - c[0]) * f);
  const g = Math.round(c[1] + (FOG[1] - c[1]) * f);
  const b = Math.round(c[2] + (FOG[2] - c[2]) * f);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, focal = 0;
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    focal = (H / 2) / Math.tan(0.54);
  }
  window.addEventListener('resize', resize);
  resize();

  const stars = [];
  const srng = makeRng(777);
  for (let i = 0; i < 190; i++) stars.push({ az: srng() * 6.283, el: 0.12 + srng() * 1.1, tw: srng() * 6.28 });
  const clouds = [];
  for (let i = 0; i < 22; i++) clouds.push({ az: srng() * 6.283, el: 0.22 + srng() * 0.5, w: 46 + srng() * 95, drift: srng() * 6.28 });
  const sparkles = [];
  for (let i = 0; i < 420; i++) sparkles.push({ x: (srng() - 0.5) * 4200, z: srng() * 4200 - 1600, ph: srng() * 6.28 });

  // Camera basis from heading/pitch/roll; project() maps world points to screen.
  function makeCamera(cam) {
    const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
    const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
    const F = [sh * cp, sp, ch * cp];
    const R = [ch, 0, -sh];
    const U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]];
    const cosR = Math.cos(cam.roll), sinR = Math.sin(cam.roll);
    return {
      pos: cam.pos, heading: cam.heading, pitch: cam.pitch,
      project(x, y, z) {
        const dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - cam.pos[2];
        const cz = dx * F[0] + dy * F[1] + dz * F[2];
        if (cz < 3) return null;
        let sx = (dx * R[0] + dy * R[1] + dz * R[2]) / cz;
        let sy = (dx * U[0] + dy * U[1] + dz * U[2]) / cz;
        const rx = sx * cosR - sy * sinR, ry = sx * sinR + sy * cosR;
        return { x: W / 2 + rx * focal, y: H / 2 - ry * focal, z: cz, s: focal / cz };
      },
      dist(x, y, z) {
        const dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - cam.pos[2];
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
      },
    };
  }

  function poly(points, fill) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawSky(cam, time) {
    const horizonY = H / 2 + Math.tan(cam.pitch) * focal * 0.92;
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(H, horizonY + 40));
    grad.addColorStop(0, '#1d1540');
    grad.addColorStop(0.42, '#4b2a63');
    grad.addColorStop(0.68, '#a34a6b');
    grad.addColorStop(0.88, '#e87f52');
    grad.addColorStop(1, '#f7b267');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Stars fade in overhead; the sun hangs over the west water.
    for (const st of stars) {
      const rel = wrapPi(st.az - cam.heading);
      if (Math.abs(rel) > 1.25) continue;
      const x = W / 2 + Math.tan(rel) * focal;
      const y = horizonY - Math.tan(st.el - cam.pitch) * focal;
      if (y < -4 || y > horizonY - 30) continue;
      const a = clamp((st.el - 0.18) * 1.4, 0, 0.85) * (0.6 + 0.4 * Math.sin(time * 2 + st.tw));
      ctx.fillStyle = `rgba(255,244,220,${a.toFixed(3)})`;
      ctx.fillRect(x, y, 1.8, 1.8);
    }
    const sunRel = wrapPi(SUN_AZ - cam.heading);
    if (Math.abs(sunRel) < 1.35) {
      const sx = W / 2 + Math.tan(sunRel) * focal;
      const sy = horizonY - Math.tan(0.045 - cam.pitch) * focal;
      const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 300);
      glow.addColorStop(0, 'rgba(255,214,150,0.95)');
      glow.addColorStop(0.18, 'rgba(255,166,88,0.55)');
      glow.addColorStop(1, 'rgba(255,140,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 300, sy - 300, 600, 600);
      ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 6.29);
      ctx.fillStyle = '#ffd9a0'; ctx.fill();
    }
    // Dusk clouds: flat warm ellipses drifting very slowly.
    for (const c of clouds) {
      const rel = wrapPi(c.az + time * 0.0016 - cam.heading);
      if (Math.abs(rel) > 1.3) continue;
      const x = W / 2 + Math.tan(rel) * focal;
      const y = horizonY - Math.tan(c.el - cam.pitch) * focal;
      const w = c.w * (0.8 + 0.2 * Math.sin(c.drift));
      ctx.fillStyle = 'rgba(80,42,84,0.42)';
      ellipse(x, y, w, w * 0.2);
      ellipse(x - w * 0.45, y + w * 0.05, w * 0.55, w * 0.15);
      ellipse(x + w * 0.48, y + w * 0.04, w * 0.6, w * 0.16);
      ctx.fillStyle = 'rgba(255,150,105,0.3)';
      ellipse(x, y + w * 0.1, w * 0.9, w * 0.1);
    }
    return horizonY;
  }

  function ellipse(x, y, rx, ry) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.29); ctx.fill();
  }

  function drawWater(cam, horizonY, time) {
    const grad = ctx.createLinearGradient(0, horizonY, 0, H);
    grad.addColorStop(0, '#9a5a68');
    grad.addColorStop(0.18, '#6b4266');
    grad.addColorStop(0.6, '#3c2c5c');
    grad.addColorStop(1, '#241c44');
    ctx.fillStyle = grad;
    ctx.fillRect(0, Math.max(0, horizonY), W, H - Math.max(0, horizonY));
    // Sun glitter path and drifting sparkles on the swell.
    const sunRel = wrapPi(SUN_AZ - cam.heading);
    if (Math.abs(sunRel) < 1.2) {
      const sx = W / 2 + Math.tan(sunRel) * focal;
      for (let i = 0; i < 46; i++) {
        const t = i / 46;
        const y = horizonY + Math.pow(t, 1.7) * (H - horizonY);
        const w = 10 + t * 120;
        const jitter = Math.sin(time * 2.6 + i * 12.9) * w * 0.22;
        ctx.fillStyle = `rgba(255,${170 + ((i * 7) % 50)},110,${(0.26 - t * 0.15).toFixed(3)})`;
        ctx.fillRect(sx - w / 2 + jitter, y, w * (0.4 + 0.3 * Math.sin(i * 7.7 + time * 3)), 2 + t * 3);
      }
    }
    ctx.fillStyle = 'rgba(255,220,190,0.5)';
    for (const sp of sparkles) {
      const p = cam.project(sp.x, 0, sp.z);
      if (!p || p.y < horizonY || p.z > 2400) continue;
      const a = 0.16 + 0.3 * Math.abs(Math.sin(time * 1.7 + sp.ph));
      ctx.globalAlpha = a;
      ctx.fillRect(p.x, p.y, Math.max(1, p.s * 2.2), 1.4);
    }
    ctx.globalAlpha = 1;
  }

  // Terrain quads are static: precompute heights and colours once, project per frame.
  const terrainQuads = [];
  {
    const cell = 62;
    for (let gx = -34; gx <= 34; gx++) {
      for (let gz = -26; gz <= 44; gz++) {
        const x = gx * cell, z = gz * cell;
        const h00 = heightAt(x, z), h10 = heightAt(x + cell, z);
        const h11 = heightAt(x + cell, z + cell), h01 = heightAt(x, z + cell);
        if (Math.max(h00, h10, h11, h01) < 0.4) continue;
        const midH = (h00 + h10 + h11 + h01) / 4;
        const shade = clamp(0.88 + (h10 + h11 - h00 - h01) / cell * 0.9, 0.62, 1.14);
        const base = midH < 2.5 ? '#b57f5e' : midH < 16 ? '#55624a' : midH < 34 ? '#47543f' : '#534458';
        const c = hexRgb(base).map((v) => Math.min(255, Math.round(v * shade)));
        terrainQuads.push({
          x, z, cell, midH, color: rgbHex(c),
          corners: [[x, Math.max(0, h00), z], [x + cell, Math.max(0, h10), z],
            [x + cell, Math.max(0, h11), z + cell], [x, Math.max(0, h01), z + cell]],
        });
      }
    }
  }

  // Collect every solid into one painter list so terrain, town and rings interleave.
  function collectSolids(cam, world, state, time) {
    const items = [];
    const push = (z, draw) => items.push({ z, draw });

    for (const q of terrainQuads) {
      const d = cam.dist(q.x + q.cell / 2, q.midH, q.z + q.cell / 2);
      if (d > 2600) continue;
      push(d, () => {
        const pts = q.corners.map(([x, y, z]) => cam.project(x, y, z));
        if (pts.some((p) => !p)) return;
        poly(pts, fogged(q.color, d));
      });
    }

    for (const b of world.buildings) {
      const d = cam.dist(b.x, b.top, b.z);
      if (d > 2500) continue;
      push(d, () => drawBuilding(cam, b, d, time));
    }
    for (const pine of world.pines) {
      const d = cam.dist(pine.x, pine.g, pine.z);
      if (d > 1900) continue;
      push(d, () => drawPine(cam, pine, d));
    }
    for (const boat of world.boats) {
      const d = cam.dist(boat.x, 4, boat.z);
      if (d > 2200) continue;
      push(d, () => drawBoat(cam, boat, d, time));
    }
    push(cam.dist(world.lighthouse.x, 40, world.lighthouse.z),
      () => drawLighthouse(cam, world.lighthouse, time));
    for (const buoy of world.buoys) {
      const d = cam.dist(buoy.x, 2, buoy.z);
      if (d > 1600) continue;
      push(d, () => drawBuoy(cam, buoy, d, time));
    }
    world.rings.forEach((ring, i) => {
      const d = cam.dist(ring.x, ring.y, ring.z);
      push(d, () => drawRing(cam, ring, i === state.nextRing, time));
    });
    for (const lan of world.lanterns) {
      if (lan.taken) continue;
      const y = lan.y + Math.sin(time * 0.5 + lan.phase) * 6;
      const d = cam.dist(lan.x, y, lan.z);
      if (d > 2300) continue;
      push(d, () => drawLantern(cam, lan.x, y, lan.z, d, time));
    }
    items.sort((a, b) => b.z - a.z);
    return items;
  }

  function rgbHex(c) {
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function drawBuilding(cam, b, d, time) {
    const hw = b.w / 2, hd = b.d / 2;
    const corners = [
      [b.x - hw, b.z - hd], [b.x + hw, b.z - hd], [b.x + hw, b.z + hd], [b.x - hw, b.z + hd],
    ];
    const top = corners.map(([x, z]) => cam.project(x, b.top, z));
    const bot = corners.map(([x, z]) => cam.project(x, b.ground - 2, z));
    if (top.some((p) => !p) || bot.some((p) => !p)) return;
    for (let f = 0; f < 4; f++) {
      const g = (f + 1) % 4;
      // Face normal vs camera: skip back faces.
      const mx = (corners[f][0] + corners[g][0]) / 2, mz = (corners[f][1] + corners[g][1]) / 2;
      const nx = mx - b.x, nz = mz - b.z;
      if (nx * (cam.pos[0] - mx) + nz * (cam.pos[2] - mz) <= 0) continue;
      const shade = f % 2 === 0 ? 0.82 : 1;
      const c = hexRgb(b.wall).map((v) => Math.round(v * shade));
      poly([bot[f], bot[g], top[g], top[f]], fogged(rgbHex(c), d));
      if (d < 820) drawWindows(bot[f], bot[g], top[g], top[f], b, time);
    }
    // Pitched festival roof with a ridge line.
    const ridgeY = b.top + Math.min(b.w, b.d) * 0.34;
    const r0 = cam.project(b.x - hw * 0.55, ridgeY, b.z);
    const r1 = cam.project(b.x + hw * 0.55, ridgeY, b.z);
    if (r0 && r1) {
      poly([top[3], top[2], r1, r0], fogged(b.roof, d));
      poly([top[1], top[0], r0, r1], fogged(shadeHex(b.roof, 0.8), d));
      poly([top[0], top[3], r0], fogged(shadeHex(b.roof, 0.65), d));
      poly([top[2], top[1], r1], fogged(shadeHex(b.roof, 0.9), d));
    }
  }

  function shadeHex(hex, k) {
    return rgbHex(hexRgb(hex).map((v) => Math.round(v * k)));
  }

  function drawWindows(b0, b1, t1, t0, b, time) {
    const rows = b.floors, cols = b.cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = b.lit[(r * cols + c) % b.lit.length];
        if (!lit) continue;
        const u = (c + 0.5) / cols, v = (r + 0.5) / rows;
        const x = lerp2(lerp2(b0.x, b1.x, u), lerp2(t0.x, t1.x, u), v);
        const y = lerp2(lerp2(b0.y, b1.y, u), lerp2(t0.y, t1.y, u), v);
        const wpx = Math.max(1.2, Math.abs(b1.x - b0.x) / cols * 0.42);
        const hpx = Math.max(1.2, Math.abs(t0.y - b0.y) / rows * 0.44);
        const flicker = 0.85 + 0.15 * Math.sin(time * 3 + b.seed * 40 + r * 3 + c);
        ctx.fillStyle = `rgba(255,${196 + ((lit * 40) | 0)},110,${(lit * flicker).toFixed(3)})`;
        ctx.fillRect(x - wpx / 2, y - hpx / 2, wpx, hpx);
      }
    }
  }
  function lerp2(a, b, t) { return a + (b - a) * t; }

  function drawPine(cam, pine, d) {
    const base = cam.project(pine.x, pine.g, pine.z);
    const tip = cam.project(pine.x, pine.g + pine.h, pine.z);
    if (!base || !tip) return;
    const w = Math.max(1.5, pine.h * 0.34 * base.s);
    ctx.fillStyle = fogged('#2e4038', d);
    for (let tier = 0; tier < 3; tier++) {
      const t0 = tier / 3, t1 = (tier + 1.25) / 3;
      const y0 = lerp2(base.y, tip.y, t0), y1 = lerp2(base.y, tip.y, t1);
      const ww = w * (1 - tier * 0.26);
      ctx.beginPath();
      ctx.moveTo(base.x - ww, y0); ctx.lineTo(base.x + ww, y0); ctx.lineTo(base.x, y1);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawBoat(cam, boat, d, time) {
    const bob = Math.sin(time * 0.9 + boat.bob) * 0.7;
    const sh = Math.sin(boat.heading), ch = Math.cos(boat.heading);
    const pt = (along, side, up) => cam.project(
      boat.x + sh * along + ch * side, up + bob, boat.z + ch * along - sh * side);
    const bow = pt(19, 0, 3.6), sternL = pt(-16, -6.4, 3.6), sternR = pt(-16, 6.4, 3.6);
    const keel = pt(0, 0, -0.8), mastTop = pt(1, 0, 25), lamp = pt(1, 0, 22);
    const sailFoot = pt(-13, 0, 5);
    if (!bow || !sternL || !sternR || !keel || !mastTop) return;
    poly([bow, sternL, keel], fogged('#5a3b34', d));
    poly([bow, keel, sternR], fogged('#6e463c', d));
    poly([bow, sternR, sternL], fogged('#8a5f4a', d));
    if (sailFoot) poly([mastTop, sailFoot, pt(1, 0, 6)], fogged('#e6d3b8', d));
    ctx.strokeStyle = fogged('#3a2a30', d);
    ctx.lineWidth = Math.max(1, 0.35 * bow.s);
    ctx.beginPath(); ctx.moveTo(keel.x, keel.y - 2 * bow.s); ctx.lineTo(mastTop.x, mastTop.y); ctx.stroke();
    if (lamp) glowDot(lamp.x, lamp.y, Math.max(2.5, 1.5 * lamp.s), '255,190,105', 0.95);
    // Lantern reflection streak on the water.
    const refl = cam.project(boat.x, 0, boat.z);
    if (refl && lamp) {
      ctx.fillStyle = 'rgba(255,180,100,0.20)';
      const w = Math.max(2, 1.1 * refl.s);
      ctx.fillRect(refl.x - w / 2, refl.y, w, Math.max(3, 7 * refl.s));
    }
  }

  function drawLighthouse(cam, lh, time) {
    const ground = heightAt(lh.x, lh.z);
    const d = cam.dist(lh.x, ground + 30, lh.z);
    const baseL = cam.project(lh.x - 7, ground, lh.z);
    const baseR = cam.project(lh.x + 7, ground, lh.z);
    const topL = cam.project(lh.x - 4.4, ground + 52, lh.z);
    const topR = cam.project(lh.x + 4.4, ground + 52, lh.z);
    const lamp = cam.project(lh.x, ground + 57, lh.z);
    if (!baseL || !baseR || !topL || !topR || !lamp) return;
    poly([baseL, baseR, topR, topL], fogged('#e8dcc8', d));
    // Red festival bands.
    for (const [v0, v1] of [[0.24, 0.4], [0.58, 0.74]]) {
      const p = (a, b, v) => ({ x: lerp2(a.x, b.x, v), y: lerp2(a.y, b.y, v) });
      poly([p(baseL, topL, v0), p(baseR, topR, v0), p(baseR, topR, v1), p(baseL, topL, v1)],
        fogged('#b03a3a', d));
    }
    glowDot(lamp.x, lamp.y, Math.max(4, 2.6 * lamp.s), '255,226,160', 1);
    // Rotating beam sweeping the harbor.
    const beamAz = time * 0.45;
    const end = cam.project(lh.x + Math.sin(beamAz) * 620, ground + 26, lh.z + Math.cos(beamAz) * 620);
    if (end) {
      const grad = ctx.createLinearGradient(lamp.x, lamp.y, end.x, end.y);
      grad.addColorStop(0, 'rgba(255,232,170,0.34)');
      grad.addColorStop(1, 'rgba(255,232,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(lamp.x, lamp.y);
      ctx.lineTo(end.x, end.y - 26 * end.s * 4);
      ctx.lineTo(end.x, end.y + 26 * end.s * 4);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawBuoy(cam, buoy, d, time) {
    const base = cam.project(buoy.x, 0, buoy.z);
    const tip = cam.project(buoy.x, 6.5, buoy.z);
    if (!base || !tip) return;
    const w = Math.max(1.6, 2.4 * base.s);
    ctx.fillStyle = fogged('#d96b35', d);
    ctx.beginPath();
    ctx.moveTo(base.x - w, base.y); ctx.lineTo(base.x + w, base.y); ctx.lineTo(tip.x, tip.y);
    ctx.closePath(); ctx.fill();
    if (Math.sin(time * 2.4 + buoy.z * 0.05) > 0.25) {
      glowDot(tip.x, tip.y, Math.max(2, 1.1 * tip.s), '255,214,140', 0.95);
    }
  }

  function drawRing(cam, ring, isNext, time) {
    const right = [Math.cos(ring.heading), 0, -Math.sin(ring.heading)];
    const pts = [];
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const p = cam.project(
        ring.x + right[0] * Math.cos(a) * ring.r,
        ring.y + Math.sin(a) * ring.r,
        ring.z + right[2] * Math.cos(a) * ring.r);
      if (!p) return;
      pts.push(p);
    }
    const center = cam.project(ring.x, ring.y, ring.z);
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(time * 4) : 1;
    const color = ring.done ? '120,255,190' : isNext ? '255,196,80' : '110,220,230';
    const tube = Math.max(1.6, 1.15 * (center ? center.s : 1));
    for (const [width, alpha] of [[tube * 3.4, 0.16 * pulse], [tube * 1.7, 0.4 * pulse], [tube, 0.95]]) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = `rgba(${color},${alpha.toFixed(3)})`;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    // Lantern beads strung around the next ring.
    if (isNext) {
      for (let i = 0; i < segs; i += 3) {
        glowDot(pts[i].x, pts[i].y, tube * 1.5, '255,220,150', 0.9);
      }
    }
  }

  function drawLantern(cam, x, y, z, d, time) {
    const p = cam.project(x, y, z);
    if (!p) return;
    const r = Math.max(1.6, 2.3 * p.s);
    glowDot(p.x, p.y, r * 2.6, '255,176,92', 0.55);
    ctx.fillStyle = fogged('#ffb45e', d);
    ellipse(p.x, p.y, r * 0.78, r);
    ctx.fillStyle = 'rgba(255,240,205,0.95)';
    ellipse(p.x, p.y, r * 0.36, r * 0.5);
    const refl = cam.project(x, 0, z);
    if (refl && y < 260) {
      ctx.fillStyle = 'rgba(255,178,100,0.16)';
      const w = Math.max(1.5, 0.9 * refl.s);
      ctx.fillRect(refl.x - w / 2, refl.y, w, Math.max(2, 9 * refl.s));
    }
  }

  function glowDot(x, y, r, rgb, alpha) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    grad.addColorStop(0, `rgba(${rgb},${alpha})`);
    grad.addColorStop(0.4, `rgba(${rgb},${(alpha * 0.4).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
  }

  // The seaplane herself, chase view: lantern string on the wing, floats below, prop disc ahead.
  function drawPlane(plane, time, state) {
    const bob = Math.sin(time * 2.1) * 3 + plane.vy * -0.12;
    const cx = W / 2, cy = H * 0.68 + bob + plane.pitch * -46;
    const scale = Math.min(W, H) / 620;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.roll * 0.82);
    ctx.scale(scale, scale);
    const u = 1; // local units ~ decimetres of wingspan art
    // Tail fin and stabiliser behind the fuselage.
    ctx.fillStyle = '#7a3b4a';
    ctx.beginPath();
    ctx.moveTo(-6 * u, -34); ctx.lineTo(6 * u, -34); ctx.lineTo(3 * u, -78); ctx.lineTo(-3 * u, -78);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#93506a';
    ctx.beginPath();
    ctx.moveTo(-52, -30); ctx.lineTo(52, -30); ctx.lineTo(40, -16); ctx.lineTo(-40, -16);
    ctx.closePath(); ctx.fill();
    // Main wing with festival lantern string.
    const wingGrad = ctx.createLinearGradient(-190, 0, 190, 0);
    wingGrad.addColorStop(0, '#a34a5e'); wingGrad.addColorStop(0.5, '#c65f6e'); wingGrad.addColorStop(1, '#a34a5e');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-196, 6); ctx.quadraticCurveTo(-120, -16, -26, -14);
    ctx.lineTo(26, -14); ctx.quadraticCurveTo(120, -16, 196, 6);
    ctx.quadraticCurveTo(120, 16, 26, 12); ctx.lineTo(-26, 12);
    ctx.quadraticCurveTo(-120, 16, -196, 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,214,160,0.85)';
    ctx.fillRect(-196, 4, 392, 3);
    for (let i = -7; i <= 7; i++) {
      if (i === 0) continue;
      const lx = i * 25, ly = 14 + Math.abs(i) * 0.7 + Math.sin(time * 3 + i) * 1.6;
      glowDot(lx, ly, 7, i % 2 ? '255,186,96' : '255,120,110', 0.95);
      ctx.fillStyle = i % 2 ? '#ffc06a' : '#ff8a76';
      ellipse(lx, ly, 4.4, 5.6);
    }
    // Fuselage, cockpit glass, engine cowling and spinning prop disc.
    const bodyGrad = ctx.createLinearGradient(0, -40, 0, 44);
    bodyGrad.addColorStop(0, '#e8b07a'); bodyGrad.addColorStop(0.55, '#c97e56'); bodyGrad.addColorStop(1, '#8a4f3e');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-17, 40); ctx.quadraticCurveTo(-21, -6, -11, -30);
    ctx.quadraticCurveTo(0, -42, 11, -30); ctx.quadraticCurveTo(21, -6, 17, 40);
    ctx.quadraticCurveTo(0, 50, -17, 40);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(160,225,255,0.85)';
    ctx.beginPath(); ctx.ellipse(0, -24, 10, 13, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-3.4, -29, 3.4, 5.4, -0.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#5a3040';
    ctx.beginPath(); ctx.ellipse(0, -38, 12, 7.5, 0, 0, 6.29); ctx.fill();
    // Prop disc seen from behind-above: a soft ellipse hugging the cowling.
    const propA = 0.1 + plane.throttle * 0.16;
    ctx.fillStyle = `rgba(240,230,220,${propA.toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(0, -39, 47, 15, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,220,0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, -39, 47, 15, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#3d2432';
    ctx.beginPath(); ctx.ellipse(0, -39, 5, 4, 0, 0, 6.29); ctx.fill();
    // Floats on struts, nav lights blinking at the wingtips.
    ctx.strokeStyle = '#4a2c38'; ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 12, 30); ctx.lineTo(side * 44, 66); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(side * 60, 8); ctx.lineTo(side * 46, 64); ctx.stroke();
      ctx.fillStyle = '#7a4458';
      ctx.beginPath(); ctx.ellipse(side * 46, 74, 30, 9, side * 0.06, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(255,205,150,0.8)';
      ctx.beginPath(); ctx.ellipse(side * 46, 70, 28, 4.6, side * 0.06, 0, 6.29); ctx.fill();
    }
    const blink = Math.sin(time * 5.2) > 0.55;
    glowDot(-196, 4, 8, '255,70,70', blink ? 1 : 0.35);
    glowDot(196, 4, 8, '90,255,160', blink ? 0.35 : 1);
    if (state.hull < 45) { // smoke trail from a hurt engine
      for (let i = 0; i < 5; i++) {
        const t = (time * 0.9 + i / 5) % 1;
        ctx.fillStyle = `rgba(40,32,44,${(0.4 * (1 - t)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(Math.sin(i * 9 + time * 2) * 8, -46 - t * 90, 6 + t * 20, 0, 6.29);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawParticles(cam, particles) {
    for (const pt of particles) {
      const p = cam.project(pt.x, pt.y, pt.z);
      if (!p) continue;
      const a = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = `rgba(${pt.rgb},${(a * 0.85).toFixed(3)})`;
      const r = Math.max(1, pt.size * p.s);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29); ctx.fill();
    }
  }

  function wrapPi(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // state: { world, plane, cam, nextRing, particles, showPlane, hull }
  function draw(state, time) {
    const cam = makeCamera(state.cam);
    const horizonY = drawSky(cam, time);
    drawWater(cam, horizonY, time);
    for (const item of collectSolids(cam, state.world, state, time)) item.draw();
    drawParticles(cam, state.particles);
    if (state.showPlane) drawPlane(state.plane, time, state);
    // Gentle vignette to seat the instruments.
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(10,6,26,0)');
    vg.addColorStop(1, 'rgba(10,6,26,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    return cam;
  }

  return { draw, size: () => ({ W, H, focal }) };
}
