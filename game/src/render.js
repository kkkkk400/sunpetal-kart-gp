// render.js — all drawing: the orchard circuit (grass, lake, kerbs, shortcut, scenery),
// detailed top-down karts, pickups and effects, plus the HUD, menu and results screens.
// The camera follows the player; the menu pulls back to show the whole circuit.

import {
  CENTRE, ROAD_HALF, WORLD, LAKE, TREES, FLOWERS, HAY, WINDMILL, BARN,
  SHORTCUT, pointAt,
} from './track.js';
import { ITEMS } from './items.js';
import { standings, formatTime } from './race.js';

export const VIEW = { w: 1280, h: 720 };
export const MENU_BUTTON = { x: 92, y: 512, w: 340, h: 72 };
export const RESULTS_BUTTON = { x: 470, y: 592, w: 340, h: 62 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(16, 42, 26, ${alpha})`;
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.stroke();
}
function text(ctx, str, x, y, size, colour = '#ffffff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

export function draw(ctx, race, view) {
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  const shakeX = race.shake > 0 ? (Math.random() - 0.5) * race.shake * 14 : 0;
  const shakeY = race.shake > 0 ? (Math.random() - 0.5) * race.shake * 14 : 0;
  ctx.translate(VIEW.w / 2 + shakeX, VIEW.h / 2 + shakeY);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-view.camX, -view.camY);
  drawWorld(ctx, race, view);
  ctx.restore();
  drawHud(ctx, race, view);
  if (race.phase === 'menu') drawMenu(ctx, race, view);
  if (race.phase === 'finished') drawResults(ctx, race);
  if (race.paused && race.phase === 'race') {
    ctx.fillStyle = 'rgba(10,30,18,0.55)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    text(ctx, 'PAUSED', VIEW.w / 2, 320, 64, '#ffffff', 'center');
    text(ctx, 'P to resume · R to restart', VIEW.w / 2, 382, 26, '#ffe9a8', 'center', 700);
  }
}

function trackPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(CENTRE[0][0], CENTRE[0][1]);
  for (let i = 1; i < CENTRE.length; i++) ctx.lineTo(CENTRE[i][0], CENTRE[i][1]);
  ctx.closePath();
}

function drawWorld(ctx, race, view) {
  const t = view.time;
  // Mown orchard grass: alternating bands, then a soft vignette of darker green.
  ctx.fillStyle = '#79b84a'; ctx.fillRect(-500, -500, WORLD.w + 1000, WORLD.h + 1000);
  ctx.fillStyle = '#71ad43';
  for (let x = -500; x < WORLD.w + 500; x += 220) ctx.fillRect(x, -500, 110, WORLD.h + 1000);
  ctx.fillStyle = 'rgba(46, 105, 45, 0.20)';
  ctx.fillRect(-500, -500, WORLD.w + 1000, 90);
  ctx.fillRect(-500, WORLD.h + 410, WORLD.w + 1000, 90);

  // Lake with a sandy rim and drifting sparkle.
  ctx.fillStyle = '#e8d29a';
  ctx.beginPath(); ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx + 22, LAKE.ry + 18, -0.12, 0, Math.PI * 2); ctx.fill();
  const lakeGrad = ctx.createRadialGradient(LAKE.x - 70, LAKE.y - 50, 40, LAKE.x, LAKE.y, LAKE.rx);
  lakeGrad.addColorStop(0, '#7fd4e8'); lakeGrad.addColorStop(1, '#2e8fb8');
  ctx.fillStyle = lakeGrad;
  ctx.beginPath(); ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, -0.12, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const y = LAKE.y - 80 + i * 42, w = 90 + Math.sin(t * 0.7 + i * 2.1) * 26;
    ctx.beginPath(); ctx.moveTo(LAKE.x - w, y); ctx.quadraticCurveTo(LAKE.x, y - 10, LAKE.x + w, y); ctx.stroke();
  }

  // Flowers under everything else.
  const flowerColours = ['#ffffff', '#ffd60a', '#ff8fab', '#c77dff'];
  for (const f of FLOWERS) {
    ctx.fillStyle = flowerColours[f.c];
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
  }

  // The dirt shortcut through the orchard, with tyre ruts.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = SHORTCUT.half * 2;
  ctx.beginPath(); ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay); ctx.lineTo(SHORTCUT.bx, SHORTCUT.by); ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 84, 40, 0.45)'; ctx.lineWidth = 9;
  for (const off of [-24, 24]) {
    const nx = Math.cos(Math.atan2(SHORTCUT.by - SHORTCUT.ay, SHORTCUT.bx - SHORTCUT.ax) + Math.PI / 2) * off;
    const ny = Math.sin(Math.atan2(SHORTCUT.by - SHORTCUT.ay, SHORTCUT.bx - SHORTCUT.ax) + Math.PI / 2) * off;
    ctx.beginPath(); ctx.moveTo(SHORTCUT.ax + nx, SHORTCUT.ay + ny); ctx.lineTo(SHORTCUT.bx + nx, SHORTCUT.by + ny); ctx.stroke();
  }
  text(ctx, 'SHORTCUT', (SHORTCUT.ax + SHORTCUT.bx) / 2, (SHORTCUT.ay + SHORTCUT.by) / 2 - 74, 30, '#fff3d6', 'center');

  // Road: kerbs (white, then red dashes), asphalt, edge lines, centre dashes.
  ctx.lineJoin = 'round';
  trackPath(ctx); ctx.strokeStyle = '#f4f1de'; ctx.lineWidth = ROAD_HALF * 2 + 30; ctx.stroke();
  trackPath(ctx); ctx.strokeStyle = '#d64545'; ctx.lineWidth = ROAD_HALF * 2 + 30;
  ctx.setLineDash([54, 54]); ctx.stroke(); ctx.setLineDash([]);
  trackPath(ctx); ctx.strokeStyle = '#454a54'; ctx.lineWidth = ROAD_HALF * 2; ctx.stroke();
  trackPath(ctx); ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = ROAD_HALF * 2 - 34; ctx.stroke();
  trackPath(ctx); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5;
  ctx.setLineDash([36, 44]); ctx.stroke(); ctx.setLineDash([]);

  drawStartLine(ctx);
  drawGrandstand(ctx, t);
  drawBarn(ctx);
  drawWindmill(ctx, t);
  drawPickups(ctx, race, t);

  for (const h of HAY) drawHay(ctx, h);
  for (const tree of TREES) drawTree(ctx, tree);

  // Particles under karts (smoke), then karts, then sparks/flames above.
  for (const p of race.particles) if (p.kind === 'smoke') drawParticle(ctx, p);
  const sorted = [...race.karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(ctx, k, t);
  for (const p of race.particles) if (p.kind !== 'smoke') drawParticle(ctx, p);
  drawRockets(ctx, race, t);
}

function drawStartLine(ctx) {
  const p = pointAt(0);
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(p.angle);
  const rows = 2, cols = 8, cellW = 22, cellH = (ROAD_HALF * 2) / cols;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#20242c' : '#ffffff';
    ctx.fillRect(-cellW / 2 + r * cellW - cellW / 2, -ROAD_HALF + c * cellH, cellW, cellH);
  }
  ctx.restore();
  // Start gantry: two posts and a banner the field drives under.
  const nx = Math.cos(p.angle + Math.PI / 2), ny = Math.sin(p.angle + Math.PI / 2);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#3d405b';
    ctx.beginPath(); ctx.arc(p.x + nx * (ROAD_HALF + 34) * side, p.y + ny * (ROAD_HALF + 34) * side, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(p.x + nx * (ROAD_HALF + 34) * side, p.y + ny * (ROAD_HALF + 34) * side, 8, 0, Math.PI * 2); ctx.fill();
  }
}

function drawGrandstand(ctx, t) {
  // Crowd stand south of the start straight.
  const x = 520, y = 1365;
  ctx.fillStyle = '#8a5a3b'; roundRect(ctx, x - 230, y - 52, 460, 104, 12); ctx.fill();
  ctx.fillStyle = '#e4572e'; roundRect(ctx, x - 246, y - 78, 492, 34, 10); ctx.fill();
  const colours = ['#ffd60a', '#4cc9f0', '#ff8fab', '#ffffff', '#06d6a0', '#f15bb5'];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 26; i++) {
    const bob = Math.sin(t * 5 + i * 1.7 + row) * 3;
    ctx.fillStyle = colours[(i + row * 2) % colours.length];
    ctx.beginPath(); ctx.arc(x - 205 + i * 16.4, y - 26 + row * 28 + bob, 7, 0, Math.PI * 2); ctx.fill();
  }
  text(ctx, 'SUNPETAL GRAND PRIX', x, y - 61, 25, '#ffffff', 'center');
}

function drawBarn(ctx) {
  ctx.save(); ctx.translate(BARN.x, BARN.y); ctx.rotate(0.18);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; roundRect(ctx, -92, -52, 200, 124, 8); ctx.fill();
  ctx.fillStyle = '#b23a48'; roundRect(ctx, -100, -62, 200, 124, 8); ctx.fill();
  ctx.fillStyle = '#7f2733';
  ctx.beginPath(); ctx.moveTo(-112, -62); ctx.lineTo(0, -118); ctx.lineTo(112, -62); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
  ctx.strokeRect(-34, -6, 68, 68);
  ctx.beginPath(); ctx.moveTo(-34, -6); ctx.lineTo(34, 62); ctx.moveTo(34, -6); ctx.lineTo(-34, 62); ctx.stroke();
  ctx.restore();
}

function drawWindmill(ctx, t) {
  ctx.save(); ctx.translate(WINDMILL.x, WINDMILL.y);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(14, 66, 62, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f1de';
  ctx.beginPath(); ctx.moveTo(-34, 68); ctx.lineTo(-18, -52); ctx.lineTo(18, -52); ctx.lineTo(34, 68); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.moveTo(-24, -52); ctx.lineTo(0, -86); ctx.lineTo(24, -52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3d405b'; roundRect(ctx, -11, 22, 22, 46, 8); ctx.fill();
  ctx.save(); ctx.translate(0, -58); ctx.rotate(t * 0.55);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(13, -16); ctx.lineTo(13, -92); ctx.lineTo(0, -104); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(61,64,91,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.arc(0, -58, 11, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawHay(ctx, h) {
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.a);
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(4, 8, 40, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.ellipse(0, 0, 40, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c79a3b'; ctx.lineWidth = 4;
  for (const r of [28, 18, 9]) { ctx.beginPath(); ctx.ellipse(0, 0, r + 8, r, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}

function drawTree(ctx, tree) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(tree.x + tree.r * 0.35, tree.y + tree.r * 0.45, tree.r, tree.r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a2b';
  ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r * 0.16, 0, Math.PI * 2); ctx.fill();
  const greens = ['#2e7d32', '#388e3c', '#43a047', '#558b2f'];
  const base = greens[Math.floor(tree.hue * greens.length) % greens.length];
  for (const [ox, oy, s] of [[0, 0, 1], [-0.45, 0.2, 0.68], [0.45, 0.18, 0.66], [0.05, -0.45, 0.7]]) {
    ctx.fillStyle = base;
    ctx.beginPath(); ctx.arc(tree.x + ox * tree.r, tree.y + oy * tree.r, tree.r * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.35, tree.r * 0.42, 0, Math.PI * 2); ctx.fill();
  if (tree.blossom) {
    ctx.fillStyle = '#ffb7c5';
    for (let i = 0; i < 7; i++) {
      const a = tree.hue * 9 + i * 2.4;
      ctx.beginPath(); ctx.arc(tree.x + Math.cos(a) * tree.r * 0.62, tree.y + Math.sin(a) * tree.r * 0.55, 5.5, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.fillStyle = '#e4572e';
    for (let i = 0; i < 5; i++) {
      const a = tree.hue * 7 + i * 2.9;
      ctx.beginPath(); ctx.arc(tree.x + Math.cos(a) * tree.r * 0.58, tree.y + Math.sin(a) * tree.r * 0.5, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawPickups(ctx, race, t) {
  const { boxes, coins, pads, slicks } = race.pickups;
  for (const pad of pads) {
    ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(t * 6) * 0.25;
    ctx.fillStyle = `rgba(255, 140, 66, ${0.32 * pulse})`;
    roundRect(ctx, -54, -46, 108, 92, 14); ctx.fill();
    ctx.fillStyle = '#ffb703';
    for (const off of [-30, 2]) {
      ctx.beginPath();
      ctx.moveTo(off, -34); ctx.lineTo(off + 30, 0); ctx.lineTo(off, 34); ctx.lineTo(off + 14, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  for (const s of slicks) {
    ctx.fillStyle = 'rgba(28, 28, 38, 0.88)';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 30, 22, s.x * 0.01, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(140, 180, 255, 0.35)';
    ctx.beginPath(); ctx.ellipse(s.x - 8, s.y - 6, 12, 6, -0.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const c of coins) {
    if (c.taken > 0) continue;
    const squash = Math.abs(Math.cos(t * 3.4 + c.x * 0.02));
    ctx.save(); ctx.translate(c.x, c.y); ctx.scale(0.35 + squash * 0.65, 1);
    ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9a400'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(-4, -5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const b of boxes) {
    if (b.taken > 0) continue;
    const bob = Math.sin(t * 3 + b.spin) * 5;
    ctx.save(); ctx.translate(b.x, b.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(0, 26 - bob, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(b.spin) * 0.16);
    const grad = ctx.createLinearGradient(-24, -24, 24, 24);
    grad.addColorStop(0, '#7bf1ff'); grad.addColorStop(0.55, '#4cc9f0'); grad.addColorStop(1, '#4361ee');
    ctx.fillStyle = grad; roundRect(ctx, -25, -25, 50, 50, 10); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
    text(ctx, '?', 0, 2, 38, '#ffffff', 'center');
    ctx.restore();
  }
}

function drawParticle(ctx, p) {
  const a = Math.max(0, p.life / p.max);
  ctx.globalAlpha = p.kind === 'smoke' ? a * 0.42 : a;
  ctx.fillStyle = p.colour;
  const size = p.kind === 'smoke' ? p.size * (1.7 - a * 0.7) : p.size * a + 2;
  ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawRockets(ctx, race, t) {
  for (const r of race.pickups.rockets) {
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.angle);
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath(); ctx.moveTo(-20, -7); ctx.lineTo(-38 - Math.sin(t * 40) * 8, 0); ctx.lineTo(-20, 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4f1de'; roundRect(ctx, -20, -9, 42, 18, 9); ctx.fill();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.moveTo(22, -9); ctx.lineTo(38, 0); ctx.lineTo(22, 9); ctx.closePath(); ctx.fill();
    ctx.fillRect(-22, -17, 12, 8); ctx.fillRect(-22, 9, 12, 8);
    ctx.fillStyle = '#118ab2'; ctx.beginPath(); ctx.arc(8, 0, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawKart(ctx, k, t) {
  ctx.save(); ctx.translate(k.x, k.y);
  // Ground shadow, then the kart body rotated to its heading.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(5, 9, 34, 24, k.angle, 0, Math.PI * 2); ctx.fill();
  if (k.star > 0) {
    ctx.fillStyle = `rgba(255, 214, 10, ${0.3 + Math.sin(t * 14) * 0.14})`;
    ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.fill();
  }
  ctx.rotate(k.angle);
  const lean = k.drift !== 0 ? k.drift * 0.14 : k.steerVis * 0.05;
  ctx.rotate(lean);
  // Wheels (front pair steers).
  ctx.fillStyle = '#1d2129';
  for (const [wx, wy, front] of [[19, -21, 1], [19, 21, 1], [-19, -22, 0], [-19, 22, 0]]) {
    ctx.save(); ctx.translate(wx, wy); if (front) ctx.rotate(k.steerVis * 0.42);
    roundRect(ctx, -10, -6.5, 20, 13, 5); ctx.fill();
    ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d2129';
    ctx.restore();
  }
  // Chassis and nose.
  ctx.fillStyle = k.trim; roundRect(ctx, -27, -19, 54, 38, 13); ctx.fill();
  ctx.fillStyle = k.body; roundRect(ctx, -24, -16, 50, 32, 12); ctx.fill();
  ctx.beginPath(); ctx.moveTo(18, -13); ctx.lineTo(40, -5); ctx.lineTo(40, 5); ctx.lineTo(18, 13); ctx.closePath();
  ctx.fillStyle = k.body; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffffff'; roundRect(ctx, 24, -4, 14, 8, 4); ctx.fill();
  // Side pods and rear spoiler.
  ctx.fillStyle = k.trim;
  roundRect(ctx, -8, -23, 24, 8, 4); ctx.fill();
  roundRect(ctx, -8, 15, 24, 8, 4); ctx.fill();
  roundRect(ctx, -34, -24, 10, 48, 4); ctx.fill();
  ctx.fillStyle = k.body; roundRect(ctx, -34, -24, 5, 48, 3); ctx.fill();
  // Seat, driver suit and helmet with visor.
  ctx.fillStyle = '#2b2f36'; roundRect(ctx, -18, -12, 24, 24, 8); ctx.fill();
  ctx.fillStyle = k.trim; ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = k.helmet; ctx.beginPath(); ctx.arc(1, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = k.body; ctx.beginPath(); ctx.arc(1, 0, 10.5, -0.65, 0.65); ctx.fill();
  ctx.fillStyle = '#17324f'; roundRect(ctx, 4, -7, 8, 14, 4); ctx.fill();
  // Racing number roundel.
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-16, 0, 8.5, 0, Math.PI * 2); ctx.fill();
  text(ctx, String(k.id + 1), -16, 0.5, 13, '#20242c', 'center');
  ctx.restore();

  if (k.shield > 0) {
    ctx.strokeStyle = `rgba(76, 201, 240, ${0.65 + Math.sin(t * 7) * 0.2})`;
    ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(76, 201, 240, 0.14)';
    ctx.beginPath(); ctx.arc(k.x, k.y, 44, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (k.spin > 0) {
    ctx.fillStyle = '#ffd60a';
    for (let i = 0; i < 3; i++) {
      const a = t * 9 + i * (Math.PI * 2 / 3);
      text(ctx, '★', k.x + Math.cos(a) * 30, k.y - 34 + Math.sin(a) * 8, 20, '#ffd60a', 'center');
    }
  }
  if (k.isPlayer) {
    const bob = Math.sin(t * 5) * 4;
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(k.x - 13, k.y - 66 + bob); ctx.lineTo(k.x + 13, k.y - 66 + bob); ctx.lineTo(k.x, k.y - 46 + bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2; ctx.stroke();
  } else {
    text(ctx, k.name, k.x, k.y - 42, 15, 'rgba(255,255,255,0.92)', 'center', 700);
  }
}

function ordinal(n) { return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`; }

function drawHud(ctx, race, view) {
  if (race.phase === 'menu') return;
  const player = race.karts[0];
  // Lap counter, top-left — big enough to read at a glance in a thumbnail.
  panel(ctx, 22, 20, 218, 92);
  text(ctx, 'LAP', 44, 48, 25, '#ffe9a8');
  text(ctx, `${Math.min(player.lap, race.totalLaps)} / ${race.totalLaps}`, 44, 88, 44, '#ffffff');
  if (player.lap === race.totalLaps && race.phase === 'race' && !player.finished) {
    text(ctx, 'FINAL LAP', 150, 48, 19, '#ff8fab', 'center');
  }
  // Position and race clock, top-right.
  panel(ctx, VIEW.w - 240, 20, 218, 92);
  text(ctx, ordinal(player.place), VIEW.w - 216, 62, 50, player.place === 1 ? '#ffd60a' : '#ffffff');
  text(ctx, `/ ${race.karts.length}`, VIEW.w - 128, 70, 26, '#cfe8c8');
  text(ctx, formatTime(race.time), VIEW.w - 216, 96, 22, '#ffe9a8');
  if (player.bestLap) text(ctx, `BEST ${formatTime(player.bestLap)}`, VIEW.w - 44, 96, 17, '#cfe8c8', 'right', 700);

  // Item slot, bottom-left, with coin count.
  panel(ctx, 22, VIEW.h - 122, 218, 100);
  text(ctx, 'ITEM  [SPACE]', 44, VIEW.h - 98, 18, '#ffe9a8');
  if (player.itemRoll > 0) {
    const names = Object.values(ITEMS);
    const shown = names[Math.floor(view.time * 12) % names.length];
    text(ctx, shown.icon, 74, VIEW.h - 56, 44, shown.colour, 'center');
    text(ctx, '···', 150, VIEW.h - 56, 30, '#ffffff', 'center');
  } else if (player.item) {
    const item = ITEMS[player.item];
    ctx.fillStyle = item.colour; roundRect(ctx, 44, VIEW.h - 84, 56, 56, 12); ctx.fill();
    text(ctx, item.icon, 72, VIEW.h - 55, 36, '#ffffff', 'center');
    text(ctx, item.label, 114, VIEW.h - 56, 27, '#ffffff');
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3;
    roundRect(ctx, 44, VIEW.h - 84, 56, 56, 12); ctx.stroke();
    text(ctx, 'grab a ? box', 114, VIEW.h - 56, 20, '#cfe8c8');
  }
  ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.arc(196, VIEW.h - 98, 11, 0, Math.PI * 2); ctx.fill();
  text(ctx, `×${player.coins}`, 212, VIEW.h - 98, 21, '#ffffff');

  // Speed and drift-boost meter, bottom-right.
  panel(ctx, VIEW.w - 240, VIEW.h - 122, 218, 100);
  const kmh = Math.round(Math.abs(player.speed) * 0.52);
  text(ctx, `${kmh}`, VIEW.w - 216, VIEW.h - 76, 46, '#ffffff');
  text(ctx, 'km/h', VIEW.w - 118, VIEW.h - 64, 20, '#cfe8c8');
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(ctx, VIEW.w - 216, VIEW.h - 46, 170, 14, 7); ctx.fill();
  const charge = player.boost > 0 ? 1 : Math.min(1, player.driftCharge / 1.1);
  ctx.fillStyle = player.boost > 0 ? '#ff8c42' : charge > 0.5 ? '#ff70a6' : '#4cc9f0';
  if (charge > 0.02) { roundRect(ctx, VIEW.w - 216, VIEW.h - 46, 170 * charge, 14, 7); ctx.fill(); }
  text(ctx, player.boost > 0 ? 'BOOST!' : 'DRIFT BOOST', VIEW.w - 131, VIEW.h - 104, 16, '#ffe9a8', 'center', 700);

  drawMinimap(ctx, race);
  drawStandings(ctx, race);

  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countdown);
    panel(ctx, VIEW.w / 2 - 330, 26, 660, 86, 0.72);
    text(ctx, 'ON THE GRID — 8 KARTS · 5 LAPS', VIEW.w / 2, 56, 27, '#ffe9a8', 'center');
    text(ctx, 'WASD drive · SHIFT drift · SPACE item', VIEW.w / 2, 90, 22, '#ffffff', 'center', 700);
    if (n >= 1 && n <= 3) text(ctx, String(n), VIEW.w / 2, 300, 150, '#ffd60a', 'center');
  }
  if (race.messageTime > 0) {
    text(ctx, race.message, VIEW.w / 2, 240, 92, '#7bf1a8', 'center');
  }
  if (race.toastTime > 0 && race.toast) {
    panel(ctx, VIEW.w / 2 - 260, 128, 520, 58, 0.8);
    text(ctx, race.toast, VIEW.w / 2, 157, 30, '#ffffff', 'center');
  }
  // Wrong-way warning, judged against the road direction at the player's arc.
  if (race.phase === 'race' && Math.abs(player.speed) > 120) {
    let diff = player.angle - pointAt(player.arc).angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 2.35) {
      text(ctx, '⚠ WRONG WAY ⚠', VIEW.w / 2, 210, 44, '#ff5964', 'center');
    }
  }
}

function drawMinimap(ctx, race) {
  const x = VIEW.w - 252, y = 128, w = 230, h = 158;
  panel(ctx, x, y, w, h, 0.66);
  const sx = (wx) => x + 14 + (wx / WORLD.w) * (w - 28);
  const sy = (wy) => y + 12 + (wy / WORLD.h) * (h - 24);
  ctx.strokeStyle = '#f4f1de'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath();
  CENTRE.forEach(([cx, cy], i) => { if (i === 0) ctx.moveTo(sx(cx), sy(cy)); else ctx.lineTo(sx(cx), sy(cy)); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#454a54'; ctx.lineWidth = 4; ctx.stroke();
  for (const k of race.karts) {
    ctx.fillStyle = k.isPlayer ? '#ffd60a' : k.body;
    ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#17351f'; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawStandings(ctx, race) {
  const x = 22, y = 128, w = 218;
  panel(ctx, x, y, w, 34 + race.karts.length * 27, 0.62);
  text(ctx, 'STANDINGS', x + 18, y + 20, 17, '#ffe9a8');
  standings(race).forEach((k, i) => {
    const ry = y + 48 + i * 27;
    ctx.fillStyle = k.body; roundRect(ctx, x + 16, ry - 9, 18, 18, 5); ctx.fill();
    text(ctx, `${i + 1}. ${k.name}`, x + 44, ry, 19, k.isPlayer ? '#ffd60a' : '#ffffff', 'left', k.isPlayer ? 800 : 700);
    if (k.finished) text(ctx, 'FIN', x + w - 16, ry, 16, '#7bf1a8', 'right');
  });
}

function drawMenu(ctx, race, view) {
  ctx.fillStyle = 'rgba(13, 38, 22, 0.42)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 56, 64, 520, 592, 0.86);
  text(ctx, 'SUNPETAL', 92, 138, 76, '#ffd60a');
  text(ctx, 'KART GP', 92, 208, 76, '#ffffff');
  text(ctx, 'Eight karts. Five laps. One orchard.', 92, 262, 26, '#cfe8c8', 'left', 700);
  const lines = [
    'Race 7 rivals around the Sunpetal circuit:',
    'drift the hairpin to charge a mini-turbo,',
    'grab ? boxes for rockets, shields and stars,',
    'and dare the dirt SHORTCUT past the lake.',
    '',
    'WASD / Arrows — drive        SHIFT — drift',
    'SPACE / E — use item         P — pause',
    'Mouse — click to start, hold sides to steer',
  ];
  lines.forEach((line, i) => text(ctx, line, 92, 308 + i * 27, 21, '#ffffff', 'left', 600));
  const hover = view.mouse && view.mouse.x >= MENU_BUTTON.x && view.mouse.x <= MENU_BUTTON.x + MENU_BUTTON.w
    && view.mouse.y >= MENU_BUTTON.y && view.mouse.y <= MENU_BUTTON.y + MENU_BUTTON.h;
  ctx.fillStyle = hover ? '#ffb703' : '#ff8c42';
  roundRect(ctx, MENU_BUTTON.x, MENU_BUTTON.y, MENU_BUTTON.w, MENU_BUTTON.h, 18); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '▶  START RACE', MENU_BUTTON.x + MENU_BUTTON.w / 2, MENU_BUTTON.y + 37, 34, '#3a2200', 'center');
  text(ctx, '5 laps · items on · shortcut open', 92, 622, 20, '#ffe9a8', 'left', 700);
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(13, 38, 22, 0.45)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 330, 66, 620, 588, 0.9);
  const place = race.playerFinishPlace;
  const headline = place === 1 ? '🏆 1st — YOU WIN!' : `${ordinal(place)} PLACE`;
  text(ctx, headline, VIEW.w / 2, 122, 56, place === 1 ? '#ffd60a' : '#ffffff', 'center');
  text(ctx, place === 1 ? 'You crossed the line first at Sunpetal!' : 'The orchard crowd applauds. Run it back?', VIEW.w / 2, 168, 24, '#cfe8c8', 'center', 700);
  race.results.forEach((r, i) => {
    const y = 222 + i * 42;
    if (r.isPlayer) { ctx.fillStyle = 'rgba(255, 214, 10, 0.2)'; roundRect(ctx, 372, y - 19, 536, 38, 10); ctx.fill(); }
    ctx.fillStyle = r.body; roundRect(ctx, 392, y - 12, 24, 24, 6); ctx.fill();
    text(ctx, `${i + 1}.`, 432, y, 26, '#ffffff');
    text(ctx, r.name, 486, y, 26, r.isPlayer ? '#ffd60a' : '#ffffff');
    text(ctx, formatTime(r.time), 760, y, 24, '#ffffff', 'right', 700);
    text(ctx, r.bestLap ? `best ${formatTime(r.bestLap)}` : '', 896, y, 19, '#cfe8c8', 'right', 600);
  });
  ctx.fillStyle = '#ff8c42';
  roundRect(ctx, RESULTS_BUTTON.x, RESULTS_BUTTON.y, RESULTS_BUTTON.w, RESULTS_BUTTON.h, 16); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '↻  RACE AGAIN  [ENTER]', VIEW.w / 2, RESULTS_BUTTON.y + 32, 27, '#3a2200', 'center');
}
