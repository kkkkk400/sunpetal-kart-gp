// track.js — the Sunpetal orchard circuit: centreline geometry, surface tests and scenery anchors.
// The track is a closed Catmull-Rom loop. Every other system asks this file where the road is,
// how far along it a kart has travelled, and whether a point is on asphalt, dirt or grass.

export const WORLD = { w: 2200, h: 1500 };
export const ROAD_HALF = 96;          // half the asphalt width, in world units
export const TOTAL_LAPS = 5;

// Control points of the loop, clockwise from the start straight (bottom, heading east).
const CONTROL = [
  [340, 1180], [820, 1180], [1260, 1140], [1600, 1010], [1790, 800],
  [1740, 540], [1480, 400], [1200, 470], [1010, 330], [720, 290],
  [470, 400], [320, 640], [330, 920],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sampled centreline with cumulative arc length, built once at load.
export const CENTRE = [];
{
  const n = CONTROL.length, per = 36;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i], p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) CENTRE.push(catmullRom(p0, p1, p2, p3, j / per));
  }
}
export const SEG_LEN = [];
export let TRACK_LENGTH = 0;
for (let i = 0; i < CENTRE.length; i++) {
  const a = CENTRE[i], b = CENTRE[(i + 1) % CENTRE.length];
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  SEG_LEN.push(d); TRACK_LENGTH += d;
}
export const ARC = [0];
for (let i = 0; i < CENTRE.length; i++) ARC.push(ARC[i] + SEG_LEN[i]);

export function pointAt(distance) {
  // Point and heading on the centreline at an arc-length distance (wraps).
  let d = ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  let lo = 0, hi = CENTRE.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (ARC[mid + 1] < d) lo = mid + 1; else hi = mid; }
  const a = CENTRE[lo], b = CENTRE[(lo + 1) % CENTRE.length];
  const t = SEG_LEN[lo] > 0 ? (d - ARC[lo]) / SEG_LEN[lo] : 0;
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
    index: lo,
  };
}

export function nearestOnTrack(x, y, hintIndex = -1) {
  // Nearest centreline point. With a hint we only search a window around the kart's last
  // index, which keeps progress honest where the road passes near itself.
  const n = CENTRE.length;
  let best = { dist: Infinity, index: 0, x: 0, y: 0, arc: 0 };
  const scan = (i) => {
    const a = CENTRE[i], b = CENTRE[(i + 1) % n];
    const abx = b[0] - a[0], aby = b[1] - a[1];
    const len2 = abx * abx + aby * aby || 1;
    let t = ((x - a[0]) * abx + (y - a[1]) * aby) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a[0] + abx * t, py = a[1] + aby * t;
    const dist = Math.hypot(x - px, y - py);
    if (dist < best.dist) best = { dist, index: i, x: px, y: py, arc: ARC[i] + SEG_LEN[i] * t };
  };
  if (hintIndex >= 0) {
    for (let k = -70; k <= 70; k++) scan(((hintIndex + k) % n + n) % n);
  } else {
    for (let i = 0; i < n; i++) scan(i);
  }
  return best;
}

// The orchard shortcut: a dirt chord that cuts the northern hairpin. It is slower per metre
// than asphalt but much shorter — and there is a boost pad halfway along it.
export const SHORTCUT = { ax: 1420, ay: 415, bx: 1030, by: 345, half: 52 };
export function distToShortcut(x, y) {
  const { ax, ay, bx, by } = SHORTCUT;
  const abx = bx - ax, aby = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * abx + (y - ay) * aby) / (abx * abx + aby * aby)));
  return Math.hypot(x - (ax + abx * t), y - (ay + aby * t));
}

export function surfaceAt(x, y, near) {
  // 'road' | 'dirt' | 'grass' — drives grip, top speed and rumble.
  if (near && near.dist <= ROAD_HALF) return 'road';
  if (distToShortcut(x, y) <= SHORTCUT.half) return 'dirt';
  return 'grass';
}

// Boost pads: arc-length positions on the road, plus one on the shortcut.
export const BOOST_PADS = [
  { arc: 220, lane: 0 }, { arc: 1500, lane: -38 }, { arc: 2700, lane: 34 }, { arc: 3350, lane: 0 },
];
export const SHORTCUT_PAD = { x: 1225, y: 380, angle: Math.atan2(SHORTCUT.by - SHORTCUT.ay, SHORTCUT.bx - SHORTCUT.ax) };

// Item-box rows and coin trails, placed by arc length so they always sit on the road.
export const ITEM_ROWS = [850, 1750, 2550, 3450];
export const COIN_ARCS = [350, 1300, 2150, 3000, 3800];

// Deterministic scenery (seeded, so screenshots and every run look the same orchard).
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export const TREES = [];
export const FLOWERS = [];
export const HAY = [];
{
  const rnd = seededRandom(20261223);
  let guard = 0;
  while (TREES.length < 150 && guard++ < 4000) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    if (nearestOnTrack(x, y).dist < ROAD_HALF + 70) continue;
    if (distToShortcut(x, y) < SHORTCUT.half + 46) continue;
    if (Math.hypot(x - 1080, y - 760) < 300) continue; // keep the lake clear
    TREES.push({ x, y, r: 26 + rnd() * 30, hue: rnd(), blossom: rnd() < 0.34 });
  }
  for (let i = 0; i < 420; i++) {
    const x = 30 + rnd() * (WORLD.w - 60), y = 30 + rnd() * (WORLD.h - 60);
    if (nearestOnTrack(x, y).dist < ROAD_HALF + 12) continue;
    FLOWERS.push({ x, y, c: Math.floor(rnd() * 4), r: 3 + rnd() * 4 });
  }
  for (const arc of [300, 1400, 2250, 3100, 3900]) {
    const p = pointAt(arc);
    const side = arc % 2 ? 1 : -1;
    HAY.push({ x: p.x + Math.cos(p.angle + Math.PI / 2) * (ROAD_HALF + 52) * side, y: p.y + Math.sin(p.angle + Math.PI / 2) * (ROAD_HALF + 52) * side, a: p.angle });
  }
}
export const LAKE = { x: 1080, y: 760, rx: 270, ry: 165 };
export const WINDMILL = { x: 620, y: 700 };
export const BARN = { x: 1560, y: 760 };
