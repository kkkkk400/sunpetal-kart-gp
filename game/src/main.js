// main.js — boot, keyboard/mouse input, the fixed-step game loop, camera work,
// race-event feedback (toasts, shake, sound), and deterministic screenshot staging
// (?shot=grid|race|drift|finish) so the entry screenshots are real renders of this code.

import { newRace, startCountdown, stepRace, standings } from './race.js';
import { draw, VIEW, MENU_BUTTON, RESULTS_BUTTON } from './render.js';
import { pointAt, TRACK_LENGTH } from './track.js';
import { useItem, ITEMS } from './items.js';
import { initAudio, engineSound, sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const race = newRace();
const keys = new Set();
const mouse = { x: 0, y: 0, down: false };
let viewTime = 0;

const view = { camX: 1100, camY: 750, zoom: 0.47, time: 0, mouse };

function playerInput() {
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  let steer = (right ? 1 : 0) - (left ? 1 : 0);
  // Mouse steering: hold on the left/right third of the screen to steer that way.
  if (mouse.down && race.phase === 'race') {
    if (mouse.x < VIEW.w * 0.36) steer = -1;
    else if (mouse.x > VIEW.w * 0.64) steer = 1;
  }
  return {
    throttle: up || (mouse.down && race.phase === 'race') ? 1 : down ? -1 : 0,
    steer,
    drift: keys.has('shift'),
  };
}

function toast(msg, seconds = 2.2) { race.toast = msg; race.toastTime = seconds; }

function handleEvents() {
  const player = race.karts[0];
  for (const e of race.events) {
    if (e.type === 'count') sfx.countBeep(e.step === 0);
    if (e.type === 'box' && e.kart.isPlayer) sfx.pickup();
    if (e.type === 'item' && e.kart.isPlayer) toast(`${ITEMS[e.item].icon} ${ITEMS[e.item].label} — SPACE to use`, 1.8);
    if (e.type === 'coin') sfx.coin();
    if (e.type === 'pad' && e.kart.isPlayer) { sfx.boost(); toast('BOOST PAD!', 1.1); }
    if (e.type === 'turbo' && e.kart.isPlayer) sfx.boost();
    if (e.type === 'miniturbo' && e.kart.isPlayer) { sfx.boost(); toast('MINI-TURBO!', 1.1); }
    if (e.type === 'rocket') sfx.rocket();
    if (e.type === 'explosion') { sfx.explosion(); if (Math.hypot(e.x - player.x, e.y - player.y) < 420) race.shake = 0.7; }
    if (e.type === 'hit') {
      if (e.kart.isPlayer) { sfx.spin(); race.shake = 1; toast('SPUN OUT!', 1.6); }
      else if (e.by && e.by.isPlayer) toast(`${e.kart.name} SPUN!`, 1.6);
    }
    if (e.type === 'shield' && e.kart.isPlayer) sfx.shield();
    if (e.type === 'shieldblock' && e.kart.isPlayer) { sfx.shield(); toast('SHIELD BLOCKED IT!', 1.6); }
    if (e.type === 'star' && e.kart.isPlayer) { sfx.boost(); toast('★ STAR POWER ★', 1.8); }
    if (e.type === 'lap' && e.kart.isPlayer) {
      sfx.lap(e.lap === race.totalLaps);
      toast(e.lap === race.totalLaps ? 'FINAL LAP!' : `LAP ${e.lap} / ${race.totalLaps}`, 2.4);
    }
    if (e.type === 'finish' && e.kart.isPlayer) {
      race.message = 'FINISH!'; race.messageTime = 1.6;
    }
    if (e.type === 'results') sfx.fanfare(e.place === 1);
  }
}

function updateCamera(dt) {
  const player = race.karts[0];
  let tx, ty, tz;
  if (race.phase === 'menu') {
    tx = 1100; ty = 750; tz = 0.47;
  } else if (race.phase === 'countdown') {
    const p = pointAt(TRACK_LENGTH - 190);
    tx = p.x + 130; ty = p.y - 60; tz = 0.98;
  } else {
    tx = player.x + Math.cos(player.angle) * 130 + player.vx * 0.22;
    ty = player.y + Math.sin(player.angle) * 130 + player.vy * 0.22;
    tz = player.boost > 0 || player.star > 0 ? 0.86 : 0.94;
  }
  const k = Math.min(1, dt * (race.phase === 'menu' ? 2.2 : 4.2));
  view.camX += (tx - view.camX) * k;
  view.camY += (ty - view.camY) * k;
  view.zoom += (tz - view.zoom) * Math.min(1, dt * 3);
}

let last = performance.now(), accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  viewTime += dt; view.time = viewTime;
  accumulator += dt;
  const step = 1 / 60;
  while (accumulator >= step) {
    accumulator -= step;
    if (!shotMode) {
      stepRace(race, playerInput(), step);
      handleEvents();
    }
  }
  updateCamera(shotMode ? 10 : dt);
  const player = race.karts[0];
  engineSound(player.speed / 440, race.phase === 'race' && !race.paused);
  draw(ctx, race, view);
}

// ---- input -----------------------------------------------------------------
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * VIEW.w,
    y: (event.clientY - rect.top) / rect.height * VIEW.h,
  };
}
canvas.addEventListener('mousemove', (e) => { const p = canvasPos(e); mouse.x = p.x; mouse.y = p.y; });
canvas.addEventListener('mousedown', (e) => {
  initAudio();
  const p = canvasPos(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true;
  if (race.phase === 'menu') {
    if (p.x >= MENU_BUTTON.x && p.x <= MENU_BUTTON.x + MENU_BUTTON.w
      && p.y >= MENU_BUTTON.y && p.y <= MENU_BUTTON.y + MENU_BUTTON.h) startCountdown(race);
  } else if (race.phase === 'finished') {
    if (p.x >= RESULTS_BUTTON.x && p.x <= RESULTS_BUTTON.x + RESULTS_BUTTON.w
      && p.y >= RESULTS_BUTTON.y && p.y <= RESULTS_BUTTON.y + RESULTS_BUTTON.h) startCountdown(race);
  }
});
window.addEventListener('mouseup', () => { mouse.down = false; });

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  initAudio();
  if (e.repeat) return;
  keys.add(key === ' ' ? 'space' : key);
  if (key === 'enter') {
    if (race.phase === 'menu' || race.phase === 'finished') startCountdown(race);
  }
  if ((key === ' ' || key === 'e') && race.phase === 'race') useItem(race.karts[0], race);
  if (key === 'p' || key === 'escape') {
    if (race.phase === 'race') race.paused = !race.paused;
  }
  if (key === 'r' && race.phase !== 'menu') { race.paused = false; startCountdown(race); }
  if (key === 'm') { setMuted(!isMuted()); toast(isMuted() ? 'SOUND OFF' : 'SOUND ON', 1.2); }
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  keys.delete(key === ' ' ? 'space' : key);
});

// ---- screenshot staging ------------------------------------------------------
// Real game state, posed: the same karts, items and HUD a player sees, frozen at the
// moment that shows each part of the brief (grid, items, drift, finish).
const shotMode = new URLSearchParams(location.search).get('shot');

function placeKart(k, arc, lane, speed = 0) {
  const p = pointAt(arc);
  k.x = p.x + Math.cos(p.angle + Math.PI / 2) * lane;
  k.y = p.y + Math.sin(p.angle + Math.PI / 2) * lane;
  k.angle = p.angle;
  k.vx = Math.cos(p.angle) * speed; k.vy = Math.sin(p.angle) * speed;
  k.speed = speed; k.arc = ((arc % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  k.prevArc = k.arc; k.nearIndex = p.index;
  k.total = (k.lap - 1) * TRACK_LENGTH + k.arc;
}

function stageShot(name) {
  startCountdown(race);
  const [player, ...rivals] = race.karts;
  if (name === 'grid') {
    race.phase = 'countdown'; race.countdown = 2.4; race.countStep = 3;
    race.time = 0;
  } else if (name === 'race') {
    // Lap 2, mid-pack battle at an item row: rocket away, shield up, boxes ahead.
    race.phase = 'race'; race.time = 24.6;
    const base = 2320;
    player.lap = 2; player.item = 'rocket'; player.coins = 6;
    placeKart(player, base, -30, 305);
    rivals.forEach((k, i) => {
      k.lap = 2;
      placeKart(k, base + [210, 120, -90, -180, -270, -360, -450][i], [-44, 40, -50, 46, -20, 10, 54][i], 300);
    });
    rivals[0].shield = 9;
    race.pickups.rockets.push({
      x: player.x + Math.cos(player.angle) * 190, y: player.y + Math.sin(player.angle) * 190,
      angle: player.angle, speed: 640, target: rivals[1], owner: 0, life: 5,
    });
    toast('▲ ROCKET — SPACE to use', 99);
  } else if (name === 'drift') {
    // Final lap hairpin drift, mini-turbo charging, shortcut sign in frame.
    race.phase = 'race'; race.time = 46.2;
    const base = 2050;
    player.lap = 5; player.item = 'turbo'; player.coins = 9;
    player.drift = 1; player.driftCharge = 1.25; player.steerVis = 0.9; player.smoke = 1;
    placeKart(player, base, 18, 320);
    player.angle += 0.38;
    rivals.forEach((k, i) => {
      k.lap = 5;
      placeKart(k, base + [180, -130, -240, -350, -460, -570, -680][i], [42, -46, 30, -14, 52, -30, 18][i], 305);
    });
    rivals[1].spin = 0.7;
    for (let i = 0; i < 34; i++) {
      race.particles.push({
        x: player.x - Math.cos(player.angle) * (26 + i * 4) + (Math.random() - 0.5) * 30,
        y: player.y - Math.sin(player.angle) * (26 + i * 4) + (Math.random() - 0.5) * 30,
        vx: 0, vy: -12, life: 0.7, max: 0.7, size: i % 3 ? 10 + Math.random() * 10 : 4,
        colour: i % 3 ? '#f4f4f4' : '#4cc9f0', kind: i % 3 ? 'smoke' : 'spark',
      });
    }
    toast('FINAL LAP!', 99);
  } else if (name === 'finish') {
    // Crossing the line first on lap 3, results table over the celebration.
    race.phase = 'finished'; race.time = 58.4;
    player.lap = 5; player.finished = true; player.finishTime = 58.4;
    player.bestLap = 11.2; player.coins = 10; player.boost = 0.8;
    placeKart(player, 90, -18, 330);
    rivals.forEach((k, i) => {
      k.lap = 5; k.bestLap = 11.5 + i * 0.2; k.coins = 8 - i;
      placeKart(k, -140 - i * 130, [44, -48, 20, -24, 54, -54, 8][i], 310);
      k.total = 2 * TRACK_LENGTH + k.arc - (k.arc > TRACK_LENGTH / 2 ? TRACK_LENGTH : 0);
    });
    player.total = 5 * TRACK_LENGTH + 90;
    race.playerFinishPlace = 1;
    race.results = standings(race).map((k, i) => ({
      name: k.name, body: k.body, isPlayer: k.isPlayer,
      time: k.isPlayer ? 58.4 : 58.4 + 1.1 + i * 0.85,
      bestLap: k.bestLap || 11.6, coins: k.coins,
    }));
    race.message = 'FINISH!'; race.messageTime = 99;
  }
  standings(race).forEach((k, i) => { k.place = i + 1; });
  updateCamera(10);
  draw(ctx, race, view);
}

if (shotMode) stageShot(shotMode);
requestAnimationFrame(frame);

// Exposed for automated play-testing (headless checks drive the real race).
window.__kart = { race, startCountdown, standings, useItem, playerInput, keys };
