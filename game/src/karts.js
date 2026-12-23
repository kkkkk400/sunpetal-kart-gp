// karts.js — the eight racers: arcade kart physics (grip, drift, boost) and rival AI steering.
// A kart is a point with a heading and a velocity vector; grip pulls velocity toward the
// heading, drifting loosens that pull and charges a mini-turbo, exactly the feel the
// screenshots promise: drift with intent, boost that reads, one spin per hit.

import { pointAt, nearestOnTrack, surfaceAt, ROAD_HALF, TRACK_LENGTH } from './track.js';

export const RACERS = [
  { name: 'YOU',   body: '#ffcf3f', trim: '#e4572e', helmet: '#fff3d6', skill: 1.0 },
  { name: 'PIPPA', body: '#ef476f', trim: '#8e2450', helmet: '#ffe3ec', skill: 0.985 },
  { name: 'BRAM',  body: '#118ab2', trim: '#073b4c', helmet: '#d9f4ff', skill: 0.975 },
  { name: 'JUNIPER', body: '#06d6a0', trim: '#046a50', helmet: '#e2fff5', skill: 0.965 },
  { name: 'OTTO',  body: '#9b5de5', trim: '#4c1d95', helmet: '#efe6ff', skill: 0.955 },
  { name: 'MABEL', body: '#f15bb5', trim: '#8a2a67', helmet: '#ffe6f4', skill: 0.945 },
  { name: 'RUE',   body: '#00bbf9', trim: '#005f7a', helmet: '#e0f7ff', skill: 0.935 },
  { name: 'CASPER', body: '#f4f1de', trim: '#3d405b', helmet: '#ffffff', skill: 0.925 },
];

export function makeKart(i, gridSlot) {
  // Two-column starting grid just behind the start line (arc 0), player in slot 4.
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  const back = 70 + row * 78;
  const p = pointAt(TRACK_LENGTH - back);
  const lane = col === 0 ? -42 : 42;
  return {
    id: i, ...RACERS[i], isPlayer: i === 0,
    x: p.x + Math.cos(p.angle + Math.PI / 2) * lane,
    y: p.y + Math.sin(p.angle + Math.PI / 2) * lane,
    angle: p.angle, vx: 0, vy: 0, speed: 0,
    steerVis: 0, drift: 0, driftCharge: 0, boost: 0,
    spin: 0, invuln: 0, shield: 0, star: 0, offroad: false, surface: 'road',
    lap: 1, checkpoint: false, arc: TRACK_LENGTH - back, prevArc: TRACK_LENGTH - back,
    total: -back, nearIndex: p.index, place: gridSlot + 1,
    item: null, itemRoll: 0, coins: 0, finished: false, finishTime: 0, bestLap: 0, lapStart: 0,
    aiLane: lane, aiWobble: Math.random() * Math.PI * 2, aiItemTimer: 4 + Math.random() * 7,
    smoke: 0, wheelSpin: 0,
  };
}

const BASE_TOP = 308; // world units / second on asphalt

export function stepKart(k, input, dt, race) {
  // input: {throttle -1..1, steer -1..1, drift bool}
  const near = nearestOnTrack(k.x, k.y, k.nearIndex);
  k.nearIndex = near.index;
  k.surface = surfaceAt(k.x, k.y, near);
  k.offroad = k.surface === 'grass';
  k.prevArc = k.arc; k.arc = near.arc;

  if (k.spin > 0) {
    k.spin -= dt;
    k.angle += dt * 11 * (k.spin > 0.55 ? 1 : 0.35); // one full, readable spin
    input = { throttle: 0, steer: 0, drift: false };
  }
  k.invuln = Math.max(0, k.invuln - dt);
  k.shield = Math.max(0, k.shield - dt);
  k.star = Math.max(0, k.star - dt);
  k.boost = Math.max(0, k.boost - dt);

  const forwardX = Math.cos(k.angle), forwardY = Math.sin(k.angle);
  const fSpeed = k.vx * forwardX + k.vy * forwardY;
  k.speed = fSpeed;

  // Steering: sharper while drifting, gentle at a crawl so the kart never pirouettes.
  const speedFactor = Math.min(1, Math.abs(fSpeed) / 140);
  const drifting = input.drift && Math.abs(fSpeed) > 150 && input.steer !== 0 && k.spin <= 0;
  if (drifting) {
    if (k.drift === 0) k.drift = Math.sign(input.steer);
    k.driftCharge = Math.min(1.6, k.driftCharge + dt);
  } else {
    if (k.drift !== 0 && k.driftCharge > 0.55) {
      k.boost = Math.max(k.boost, 0.55 + k.driftCharge * 0.55); // mini-turbo release
      if (k.isPlayer) race.events.push({ type: 'miniturbo', kart: k });
    }
    k.drift = 0; k.driftCharge = 0;
  }
  const turnRate = (drifting ? 2.55 : 1.95) * speedFactor;
  k.angle += input.steer * turnRate * dt * (fSpeed < -4 ? -1 : 1);
  k.steerVis += ((input.steer || 0) - k.steerVis) * Math.min(1, dt * 10);

  // Engine / brake / reverse.
  let top = BASE_TOP * (k.isPlayer ? 1 : k.skill * (1 + (k.skillBoost || 0)));
  if (k.surface === 'grass' && k.star <= 0) top *= 0.46;
  if (k.surface === 'dirt' && k.star <= 0) top *= 0.78;
  if (k.boost > 0) top *= 1.42;
  if (k.star > 0) top *= 1.3;
  top *= 1 + Math.min(10, k.coins) * 0.006; // coins are worth a whisper of pace
  const accel = k.boost > 0 || k.star > 0 ? 440 : 305;
  if (input.throttle > 0 && fSpeed < top) {
    k.vx += forwardX * accel * dt; k.vy += forwardY * accel * dt;
  } else if (input.throttle < 0) {
    if (fSpeed > 30) { k.vx -= forwardX * 620 * dt; k.vy -= forwardY * 620 * dt; }
    else if (fSpeed > -150) { k.vx -= forwardX * 260 * dt; k.vy -= forwardY * 260 * dt; }
  }

  // Grip: bleed sideways velocity. Drifting keeps a slide; grass is slippery and slow.
  const sideX = -forwardY, sideY = forwardX;
  const sideSpeed = k.vx * sideX + k.vy * sideY;
  const grip = drifting ? 2.1 : (k.surface === 'grass' ? 4.2 : 8.5);
  k.vx -= sideX * sideSpeed * Math.min(1, grip * dt);
  k.vy -= sideY * sideSpeed * Math.min(1, grip * dt);

  // Drag toward the surface top speed, then integrate.
  const drag = k.surface === 'grass' && k.star <= 0 ? 1.15 : 0.32;
  const damp = Math.exp(-drag * dt);
  k.vx *= damp; k.vy *= damp;
  k.x += k.vx * dt; k.y += k.vy * dt;
  k.x = Math.max(36, Math.min(2164, k.x));
  k.y = Math.max(36, Math.min(1464, k.y));
  k.wheelSpin += fSpeed * dt * 0.09;
  k.smoke = drifting || (k.offroad && Math.abs(fSpeed) > 160) ? 1 : Math.max(0, k.smoke - dt * 3);

  // Lap bookkeeping: must cross the far checkpoint before the line counts again.
  const half = TRACK_LENGTH / 2;
  if (k.prevArc < half && k.arc >= half && k.arc - k.prevArc < TRACK_LENGTH / 2) k.checkpoint = true;
  if (k.prevArc > TRACK_LENGTH - 400 && k.arc < 400 && race.phase === 'race' && !k.finished) {
    if (k.checkpoint) {
      k.checkpoint = false;
      const lapTime = race.time - k.lapStart;
      if (k.lap >= 1 && lapTime > 8) k.bestLap = k.bestLap ? Math.min(k.bestLap, lapTime) : lapTime;
      k.lapStart = race.time;
      if (k.lap >= race.totalLaps) {
        k.finished = true; k.finishTime = race.time;
        race.events.push({ type: 'finish', kart: k });
      } else {
        k.lap += 1;
        if (k.isPlayer) race.events.push({ type: 'lap', kart: k, lap: k.lap });
      }
    }
  }
  k.total = (Math.min(k.lap, race.totalLaps) - 1) * TRACK_LENGTH + k.arc + (k.finished ? TRACK_LENGTH : 0);
}

export function aiInput(k, race, dt) {
  // Steer toward a point ahead on the centreline, offset by a personal lane that
  // drifts slowly; lift off when the road bends hard or a kart blocks the way.
  k.aiWobble += dt * 0.35;
  const lookAhead = 150 + Math.abs(k.speed) * 0.55;
  const target = pointAt(k.arc + lookAhead);
  const lane = k.aiLane * 0.55 + Math.sin(k.aiWobble) * 34;
  const tx = target.x + Math.cos(target.angle + Math.PI / 2) * lane;
  const ty = target.y + Math.sin(target.angle + Math.PI / 2) * lane;
  let want = Math.atan2(ty - k.y, tx - k.x) - k.angle;
  while (want > Math.PI) want -= Math.PI * 2;
  while (want < -Math.PI) want += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, want * 2.4));
  const bend = Math.abs(want);
  let throttle = bend > 0.85 ? 0.25 : bend > 0.5 ? 0.65 : 1;
  if (k.offroad) throttle = 1; // get back to the road, fast
  // Rubber-banding, gentle and honest: rivals far behind get a little pace, leaders ease.
  const player = race.karts[0];
  const gap = player.total - k.total;
  k.skillBoost = Math.max(-0.035, Math.min(0.05, gap / 26000));
  const drift = bend > 0.62 && Math.abs(k.speed) > 215;
  return { throttle, steer, drift };
}

export function collideKarts(karts, race) {
  // Soft body contact: push apart, trade a little speed. A star kart shoves rivals aside.
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    if (d === 0 || d > 46) continue;
    const push = (46 - d) / 2, nx = dx / d, ny = dy / d;
    a.x -= nx * push; a.y -= ny * push;
    b.x += nx * push; b.y += ny * push;
    if (a.star > 0 && b.spin <= 0 && b.invuln <= 0) hitKart(b, race, a);
    if (b.star > 0 && a.spin <= 0 && a.invuln <= 0) hitKart(a, race, b);
  }
}

export function hitKart(k, race, by = null) {
  // Exactly one spin per hit, then brief invulnerability so hits never chain.
  if (k.spin > 0 || k.invuln > 0 || k.finished) return false;
  if (k.shield > 0) {
    k.shield = 0; k.invuln = 1.2;
    race.events.push({ type: 'shieldblock', kart: k });
    return false;
  }
  if (k.star > 0) return false;
  k.spin = 1.05; k.invuln = 2.4; k.boost = 0; k.drift = 0; k.driftCharge = 0;
  k.vx *= 0.25; k.vy *= 0.25;
  race.events.push({ type: 'hit', kart: k, by });
  return true;
}
