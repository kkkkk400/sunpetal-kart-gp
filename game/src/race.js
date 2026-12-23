// race.js — race state and flow: menu, countdown on the grid, five laps against seven
// rivals, live standings, item timing for the AI, and the finish / results order.

import { TOTAL_LAPS } from './track.js';
import { makeKart, stepKart, aiInput, collideKarts } from './karts.js';
import { makePickups, useItem, stepPickups } from './items.js';

// Grid slots: player starts 5th, with two rivals to chase and three in the mirrors.
const GRID = [4, 0, 1, 2, 3, 5, 6, 7];

export function newRace() {
  const karts = GRID.map((slot, i) => makeKart(i, slot));
  return {
    phase: 'menu',           // menu | countdown | race | finished
    paused: false,
    time: 0, countdown: 0, countStep: 4,
    totalLaps: TOTAL_LAPS,
    karts,
    pickups: makePickups(),
    events: [],
    particles: [],
    toast: '', toastTime: 0,
    message: '', messageTime: 0,
    shake: 0,
    results: [],
    playerFinishPlace: 0,
  };
}

export function startCountdown(race) {
  const fresh = newRace();
  race.karts = fresh.karts; race.pickups = fresh.pickups;
  race.particles = []; race.results = []; race.playerFinishPlace = 0;
  race.time = 0; race.phase = 'countdown'; race.countdown = 3.6; race.countStep = 4;
  race.toast = ''; race.message = '';
}

export function standings(race) {
  return [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
}

export function stepRace(race, playerInput, dt) {
  race.events.length = 0;
  race.toastTime = Math.max(0, race.toastTime - dt);
  race.messageTime = Math.max(0, race.messageTime - dt);
  race.shake = Math.max(0, race.shake - dt * 2.2);
  stepParticles(race, dt);
  if (race.paused) return;

  if (race.phase === 'countdown') {
    race.countdown -= dt;
    const step = Math.ceil(race.countdown);
    if (step !== race.countStep && step >= 0) {
      race.countStep = step;
      race.events.push({ type: 'count', step });
    }
    if (race.countdown <= 0) {
      race.phase = 'race'; race.time = 0;
      for (const k of race.karts) k.lapStart = 0;
      race.message = 'GO!'; race.messageTime = 0.9;
    }
    return;
  }
  if (race.phase !== 'race' && race.phase !== 'finished') return;

  race.time += dt;
  const order = standings(race);
  order.forEach((k, i) => { k.place = i + 1; });

  for (const k of race.karts) {
    let input;
    if (k.isPlayer && race.phase === 'race') input = playerInput;
    else input = aiInput(k, race, dt);
    if (k.finished) input = { throttle: 0.55, steer: input.steer, drift: false };
    stepKart(k, input, dt, race);
    // Rivals use what they pick up after a beat, so items visibly change the race.
    if (!k.isPlayer && k.item && !k.finished) {
      k.aiItemTimer -= dt;
      if (k.aiItemTimer <= 0) { useItem(k, race); k.aiItemTimer = 3.5 + Math.random() * 6; }
    }
  }
  collideKarts(race.karts, race);
  stepPickups(race, dt);
  spawnKartParticles(race, dt);

  const player = race.karts[0];
  if (player.finished && race.phase === 'race') {
    race.phase = 'finished';
    race.playerFinishPlace = standings(race).indexOf(player) + 1;
    race.results = standings(race).map(k => ({
      name: k.name, body: k.body, isPlayer: k.isPlayer,
      time: k.finished ? k.finishTime : race.time + Math.max(0, (player.total - k.total)) / 380,
      bestLap: k.bestLap, coins: k.coins,
    }));
    race.events.push({ type: 'results', place: race.playerFinishPlace });
  }
}

function spawnKartParticles(race, dt) {
  for (const k of race.karts) {
    const backX = k.x - Math.cos(k.angle) * 30, backY = k.y - Math.sin(k.angle) * 30;
    if (k.boost > 0 || k.star > 0) {
      race.particles.push({
        x: backX, y: backY, vx: -Math.cos(k.angle) * 260 + (Math.random() - 0.5) * 60,
        vy: -Math.sin(k.angle) * 260 + (Math.random() - 0.5) * 60,
        life: 0.34, max: 0.34, size: 13 + Math.random() * 9,
        colour: k.star > 0 ? '#ffd60a' : '#ff8c42', kind: 'flame',
      });
    }
    if (k.smoke > 0 && Math.random() < dt * 46) {
      race.particles.push({
        x: backX + (Math.random() - 0.5) * 26, y: backY + (Math.random() - 0.5) * 26,
        vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40 - 14,
        life: 0.7, max: 0.7, size: 10 + Math.random() * 13,
        colour: k.offroad ? '#c9a86a' : '#f4f4f4', kind: 'smoke',
      });
    }
    if (k.driftCharge > 0.55 && Math.random() < dt * 60) {
      race.particles.push({
        x: backX, y: backY, vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.5) * 150,
        life: 0.3, max: 0.3, size: 4.5, colour: k.driftCharge > 1.1 ? '#ff70a6' : '#4cc9f0', kind: 'spark',
      });
    }
  }
  for (const e of race.events) {
    if (e.type === 'explosion') {
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 300;
        race.particles.push({
          x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0.55, max: 0.55, size: 6 + Math.random() * 12,
          colour: ['#ffd60a', '#ff8c42', '#ef476f'][i % 3], kind: 'flame',
        });
      }
    }
  }
}

function stepParticles(race, dt) {
  for (const p of race.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.exp(-2.4 * dt); p.vy *= Math.exp(-2.4 * dt);
  }
  race.particles = race.particles.filter(p => p.life > 0).slice(-420);
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
