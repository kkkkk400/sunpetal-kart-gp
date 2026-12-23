// items.js — pickups that create comebacks: item boxes, coins, boost pads, and the five
// items themselves (turbo, homing rocket, shield, oil slick, star). What you draw depends
// on where you run: leaders get defence, the back of the field gets the big swings.

import { pointAt, ITEM_ROWS, COIN_ARCS, BOOST_PADS, SHORTCUT_PAD } from './track.js';
import { hitKart } from './karts.js';

export const ITEMS = {
  turbo:  { label: 'TURBO',  icon: '»', colour: '#ff8c42' },
  rocket: { label: 'ROCKET', icon: '▲', colour: '#ef476f' },
  shield: { label: 'SHIELD', icon: '◉', colour: '#4cc9f0' },
  oil:    { label: 'OIL',    icon: '●', colour: '#3d405b' },
  star:   { label: 'STAR',   icon: '★', colour: '#ffd60a' },
};

export function makePickups() {
  const boxes = [], coins = [], pads = [];
  for (const arc of ITEM_ROWS) {
    for (const lane of [-56, 0, 56]) {
      const p = pointAt(arc);
      boxes.push({
        x: p.x + Math.cos(p.angle + Math.PI / 2) * lane,
        y: p.y + Math.sin(p.angle + Math.PI / 2) * lane,
        taken: 0, spin: Math.random() * Math.PI * 2,
      });
    }
  }
  for (const arc of COIN_ARCS) {
    for (let i = 0; i < 5; i++) {
      const p = pointAt(arc + i * 52);
      const lane = Math.sin(i * 1.1) * 40;
      coins.push({
        x: p.x + Math.cos(p.angle + Math.PI / 2) * lane,
        y: p.y + Math.sin(p.angle + Math.PI / 2) * lane,
        taken: 0,
      });
    }
  }
  for (const pad of BOOST_PADS) {
    const p = pointAt(pad.arc);
    pads.push({
      x: p.x + Math.cos(p.angle + Math.PI / 2) * pad.lane,
      y: p.y + Math.sin(p.angle + Math.PI / 2) * pad.lane,
      angle: p.angle,
    });
  }
  pads.push({ ...SHORTCUT_PAD });
  return { boxes, coins, pads, rockets: [], slicks: [] };
}

export function rollItem(place, fieldSize) {
  // Weighted by position: 1st draws defence, last place draws rockets and stars.
  const back = (place - 1) / Math.max(1, fieldSize - 1); // 0 leader … 1 last
  const table = [
    ['turbo', 30], ['shield', 26 - back * 16], ['oil', 22 - back * 12],
    ['rocket', 8 + back * 34], ['star', 2 + back * 16],
  ];
  let total = 0; for (const [, w] of table) total += w;
  let r = Math.random() * total;
  for (const [name, w] of table) { r -= w; if (r <= 0) return name; }
  return 'turbo';
}

export function useItem(k, race) {
  if (!k.item || k.spin > 0) return;
  const item = k.item; k.item = null;
  if (item === 'turbo') {
    k.boost = Math.max(k.boost, 1.5);
    race.events.push({ type: 'turbo', kart: k });
  } else if (item === 'shield') {
    k.shield = 14;
    race.events.push({ type: 'shield', kart: k });
  } else if (item === 'star') {
    k.star = 6.5;
    race.events.push({ type: 'star', kart: k });
  } else if (item === 'oil') {
    race.pickups.slicks.push({
      x: k.x - Math.cos(k.angle) * 44, y: k.y - Math.sin(k.angle) * 44,
      age: 0, owner: k.id,
    });
    race.events.push({ type: 'oil', kart: k });
  } else if (item === 'rocket') {
    // Homing rocket: locks the nearest kart ahead in the standings.
    const ahead = race.karts.filter(o => o !== k && !o.finished && o.total > k.total)
      .sort((a, b) => a.total - b.total)[0] || null;
    race.pickups.rockets.push({
      x: k.x + Math.cos(k.angle) * 40, y: k.y + Math.sin(k.angle) * 40,
      angle: k.angle, speed: 640, target: ahead, owner: k.id, life: 6,
    });
    race.events.push({ type: 'rocket', kart: k });
  }
}

export function stepPickups(race, dt) {
  const { boxes, coins, pads, rockets, slicks } = race.pickups;
  for (const b of boxes) { b.taken = Math.max(0, b.taken - dt); b.spin += dt * 2.4; }
  for (const c of coins) c.taken = Math.max(0, c.taken - dt);

  for (const k of race.karts) {
    if (k.finished) continue;
    for (const b of boxes) {
      if (b.taken > 0 || k.item || k.itemRoll > 0) continue;
      if (Math.hypot(k.x - b.x, k.y - b.y) < 40) {
        b.taken = 6; k.itemRoll = 0.85;
        race.events.push({ type: 'box', kart: k });
      }
    }
    if (k.itemRoll > 0) {
      k.itemRoll -= dt;
      if (k.itemRoll <= 0) {
        k.item = rollItem(k.place, race.karts.length);
        race.events.push({ type: 'item', kart: k, item: k.item });
      }
    }
    for (const c of coins) {
      if (c.taken > 0) continue;
      if (Math.hypot(k.x - c.x, k.y - c.y) < 34) {
        c.taken = 18; k.coins = Math.min(10, k.coins + 1);
        if (k.isPlayer) race.events.push({ type: 'coin', kart: k });
      }
    }
    for (const pad of pads) {
      // Boost pad: generous ellipse along its facing, triggers a clean surge.
      const dx = k.x - pad.x, dy = k.y - pad.y;
      const along = dx * Math.cos(pad.angle) + dy * Math.sin(pad.angle);
      const across = -dx * Math.sin(pad.angle) + dy * Math.cos(pad.angle);
      if (Math.abs(along) < 52 && Math.abs(across) < 44 && Math.abs(k.speed) > 60) {
        if (k.boost < 0.9) race.events.push({ type: 'pad', kart: k });
        k.boost = Math.max(k.boost, 1.05);
      }
    }
    for (const s of slicks) {
      if (s.age < 0.6 && s.owner === k.id) continue;
      if (Math.hypot(k.x - s.x, k.y - s.y) < 34 && Math.abs(k.speed) > 80) {
        if (hitKart(k, race)) s.age = 999; // one victim per slick
      }
    }
  }

  for (const s of slicks) s.age += dt;
  race.pickups.slicks = slicks.filter(s => s.age < 26);

  for (const r of rockets) {
    r.life -= dt;
    if (r.target && !r.target.finished) {
      const want = Math.atan2(r.target.y - r.y, r.target.x - r.x);
      let diff = want - r.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      r.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    }
    r.x += Math.cos(r.angle) * r.speed * dt;
    r.y += Math.sin(r.angle) * r.speed * dt;
    for (const k of race.karts) {
      if (k.id === r.owner || k.finished) continue;
      if (Math.hypot(k.x - r.x, k.y - r.y) < 40) {
        hitKart(k, race);
        race.events.push({ type: 'explosion', x: r.x, y: r.y });
        r.life = 0;
        break;
      }
    }
  }
  race.pickups.rockets = rockets.filter(r => r.life > 0);
}
