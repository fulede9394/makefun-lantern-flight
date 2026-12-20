// hud.js — Lantern Drift instruments: heading compass, altitude and speed tapes,
// throttle/fuel/hull bars, objective marker, mission banner, title and debrief panels.

import { headingDegrees, clamp } from './plane.js';

const INK = '#ffe9c9';
const DIM = 'rgba(255,233,201,0.62)';
const PANEL = 'rgba(24,16,44,0.62)';
const GOLD = '#ffc45e';

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');

  function panel(x, y, w, h, r = 12) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,94,0.4)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  function text(str, x, y, size, color = INK, align = 'center', weight = 'bold') {
    ctx.font = `${weight} ${size}px Georgia, serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function drawCompass(W, plane) {
    const deg = headingDegrees(plane);
    const w = Math.min(520, W * 0.52), x = W / 2 - w / 2, y = 14;
    panel(x, y, w, 44);
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = -70; d <= 70; d += 5) {
      const heading = ((Math.round(deg / 5) * 5 + d) % 360 + 360) % 360;
      const px = W / 2 + (d - (deg - Math.round(deg / 5) * 5)) * (w / 150);
      if (px < x + 8 || px > x + w - 8) continue;
      const major = heading % 45 === 0;
      ctx.strokeStyle = major ? GOLD : DIM;
      ctx.lineWidth = major ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(px, y + 30); ctx.lineTo(px, y + (major ? 16 : 22));
      ctx.stroke();
      if (major) text(names[heading], px, y + 9, 13, GOLD);
      else if (heading % 30 === 0) text(String(heading / 10).padStart(2, '0'), px, y + 9, 11, DIM);
    }
    ctx.fillStyle = '#ff8a76';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 7, y + 44); ctx.lineTo(W / 2 + 7, y + 44); ctx.lineTo(W / 2, y + 34);
    ctx.closePath(); ctx.fill();
    text(`${String(Math.round(deg)).padStart(3, '0')}°`, W / 2, y + 62, 17, INK);
  }

  function drawTape(x, y, h, value, step, label, unit, color) {
    panel(x, y, 86, h);
    text(label, x + 43, y + 16, 12, DIM);
    const midY = y + h / 2;
    const pxPerUnit = h / (step * 8);
    const base = Math.round(value / step) * step;
    for (let i = -4; i <= 4; i++) {
      const v = base + i * step;
      if (v < 0) continue;
      const py = midY - (v - value) * pxPerUnit;
      if (py < y + 30 || py > y + h - 44) continue;
      ctx.strokeStyle = DIM; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + 8, py); ctx.lineTo(x + 24, py); ctx.stroke();
      text(String(v), x + 52, py, 13, DIM);
    }
    ctx.fillStyle = 'rgba(255,138,118,0.9)';
    ctx.beginPath();
    ctx.moveTo(x + 86, midY - 9); ctx.lineTo(x + 86, midY + 9); ctx.lineTo(x + 74, midY);
    ctx.closePath(); ctx.fill();
    text(`${Math.round(value)}`, x + 43, y + h - 22, 21, color);
    text(unit, x + 43, y + h - 7, 10, DIM);
  }

  function bar(x, y, w, frac, color, label, warn) {
    text(label, x, y + 7, 11, DIM, 'left');
    ctx.fillStyle = 'rgba(255,233,201,0.16)';
    ctx.beginPath(); ctx.roundRect(x + 58, y, w, 13, 6); ctx.fill();
    ctx.fillStyle = warn ? '#ff6b5e' : color;
    ctx.beginPath(); ctx.roundRect(x + 58, y, Math.max(4, w * clamp(frac, 0, 1)), 13, 6); ctx.fill();
  }

  // game: { plane, score, timeLeft, phase, phaseLabel, ringsDone, ringsTotal, lanterns, objective }
  function drawInstruments(W, H, game, cam) {
    const p = game.plane;
    drawCompass(W, p);
    drawTape(16, H * 0.3, H * 0.42, Math.max(0, p.y), 50, 'ALT', 'metres', INK);
    drawTape(W - 102, H * 0.3, H * 0.42, p.speed * 3.6, 40, 'SPEED', 'km/h', INK);

    panel(16, H - 118, 252, 102);
    bar(30, H - 104, 150, p.throttle, GOLD, 'THR', false);
    bar(30, H - 78, 150, p.fuel / 100, '#8ad6a0', 'FUEL', p.fuel < 22);
    bar(30, H - 52, 150, p.hull / 100, '#7ec8e8', 'HULL', p.hull < 40);
    if (p.stalled) text('STALL — nose down, add power', 142, H - 28, 13, '#ff8a76');
    else if (p.fuel < 22) text('fuel low — lanterns sip +2', 142, H - 28, 12, '#ffb45e');

    panel(W - 268, H - 118, 252, 102);
    text(`SCORE ${game.score}`, W - 142, H - 96, 21, GOLD);
    const mins = Math.max(0, Math.floor(game.timeLeft / 60));
    const secs = Math.max(0, Math.floor(game.timeLeft % 60));
    text(`dusk in ${mins}:${String(secs).padStart(2, '0')}`, W - 142, H - 70, 16,
      game.timeLeft < 30 ? '#ff8a76' : INK);
    text(`rings ${game.ringsDone}/${game.ringsTotal}   lanterns ${game.lanterns}`, W - 142, H - 44, 14, DIM);
    text(game.phaseLabel, W - 142, H - 24, 13, '#ffd9a0');

    drawObjectiveMarker(W, H, game, cam);
    if (game.banner) {
      const a = clamp(game.bannerT, 0, 1);
      ctx.globalAlpha = a;
      panel(W / 2 - 270, 88, 540, 46, 14);
      text(game.banner, W / 2, 111, 20, GOLD);
      ctx.globalAlpha = 1;
    }
    if (game.message) text(game.message, W / 2, H * 0.24, 26, '#ffe9c9');
  }

  function drawObjectiveMarker(W, H, game, cam) {
    const o = game.objective;
    if (!o || !cam) return;
    const p = cam.project(o.x, o.y, o.z);
    const dist = Math.round(Math.hypot(o.x - game.plane.x, o.z - game.plane.z));
    let x, y, onScreen = false;
    if (p && p.x > 70 && p.x < W - 70 && p.y > 90 && p.y < H - 140) {
      x = p.x; y = p.y; onScreen = true;
    } else {
      // Clamp to the edge with a chevron pointing the way.
      const ang = Math.atan2(o.x - game.plane.x, o.z - game.plane.z) - game.plane.heading;
      x = W / 2 + Math.sin(ang) * (W * 0.36);
      y = H * 0.42 - Math.cos(ang) * (H * 0.2);
      x = clamp(x, 165, W - 165); y = clamp(y, 130, H - 180);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    text(`${o.label} ${dist}m`, x, y + 30, 14, GOLD);
    if (!onScreen) text('turn toward the diamond', x, y + 50, 12, DIM);
  }

  function drawTitle(W, H, best) {
    const w = Math.min(760, W * 0.86), h = Math.min(560, H * 0.86);
    const x = W / 2 - w / 2, y = H / 2 - h / 2;
    panel(x, y, w, h, 22);
    text('LANTERN DRIFT', W / 2, y + 64, 54, GOLD);
    text('a dusk harbor flight over the festival town', W / 2, y + 104, 18, INK, 'center', 'normal');
    const lines = [
      'Thread the 8 golden rings around the harbor.',
      'Gather sky lanterns for score and a sip of fuel.',
      'Then land on the buoy lane before the dusk runs out.',
      '',
      'Arrows / A D bank and pitch · W S throttle · drag mouse to steer',
      'Mind the stall, the rooftops, and your fuel gauge.',
    ];
    lines.forEach((line, i) => text(line, W / 2, y + 152 + i * 30, 17, i < 3 ? INK : DIM, 'center', 'normal'));
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 380);
    ctx.globalAlpha = pulse;
    text('Press Enter or click to fly', W / 2, y + h - 74, 24, '#ffd9a0');
    ctx.globalAlpha = 1;
    if (best > 0) text(`best sortie ${best}`, W / 2, y + h - 36, 14, DIM);
  }

  function drawDebrief(W, H, result) {
    const w = Math.min(640, W * 0.86), h = 430;
    const x = W / 2 - w / 2, y = H / 2 - h / 2;
    panel(x, y, w, h, 22);
    text(result.title, W / 2, y + 56, 36, GOLD);
    text(result.subtitle, W / 2, y + 96, 16, DIM, 'center', 'normal');
    const rows = [
      ['rings threaded', `${result.rings} / 8`],
      ['lanterns gathered', String(result.lanterns)],
      ['fuel remaining', `${Math.round(result.fuel)}%`],
      ['hull', `${Math.round(result.hull)}%`],
      ['landing', result.landing],
      ['score', String(result.score)],
    ];
    rows.forEach(([k, v], i) => {
      text(k, x + 90, y + 148 + i * 36, 17, DIM, 'left', 'normal');
      text(v, x + w - 90, y + 148 + i * 36, 19, INK, 'right');
    });
    text(`grade  ${result.grade}`, W / 2, y + h - 84, 30, GOLD);
    text('Press R or Enter to fly again', W / 2, y + h - 40, 16, '#ffd9a0');
  }

  return { drawInstruments, drawTitle, drawDebrief };
}
