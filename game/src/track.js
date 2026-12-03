// Track geometry: a closed Catmull-Rom spline through the control points,
// sampled into a dense centreline with cumulative distances. All lap,
// position and off-track logic reads from this module.
import { TRACK_POINTS, TRACK_HALF_WIDTH } from './config.js';

// Number of samples on the closed loop (dense enough that the nearest-point
// search is smooth and cheap).
const SAMPLES = 720;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const line = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const seg = Math.max(8, Math.round(SAMPLES / n));
    for (let j = 0; j < seg; j++) {
      line.push(catmullRom(p0, p1, p2, p3, j / seg));
    }
  }
  return line;
}

export const centreline = buildCentreline();
export const TRACK_LENGTH = (() => {
  let total = 0;
  for (let i = 0; i < centreline.length; i++) {
    const a = centreline[i];
    const b = centreline[(i + 1) % centreline.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return total;
})();

// Cumulative distance at each sample, for progress math.
const cumulative = (() => {
  const arr = [0];
  for (let i = 1; i < centreline.length; i++) {
    const a = centreline[i - 1];
    const b = centreline[i];
    arr.push(arr[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return arr;
})();

export function pointAt(distance) {
  const d = ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  let lo = 0;
  let hi = cumulative.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cumulative[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const j = (i + 1) % centreline.length;
  const segLen = (cumulative[j] === 0 ? TRACK_LENGTH : cumulative[j]) - cumulative[i];
  const t = segLen > 0 ? (d - cumulative[i]) / segLen : 0;
  const a = centreline[i];
  const b = centreline[j];
  const x = a[0] + (b[0] - a[0]) * t;
  const y = a[1] + (b[1] - a[1]) * t;
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return { x, y, angle, index: i, distance: d };
}

// Nearest centreline sample to (x, y). Brute force over 720 samples is fast
// enough for four cars at 60 fps, and exact enough for lap logic.
export function nearest(x, y) {
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < centreline.length; i++) {
    const dx = centreline[i][0] - x;
    const dy = centreline[i][1] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const p = centreline[best];
  const q = centreline[(best + 1) % centreline.length];
  const ex = q[0] - p[0];
  const ey = q[1] - p[1];
  const len2 = ex * ex + ey * ey || 1;
  const t = Math.max(0, Math.min(1, ((x - p[0]) * ex + (y - p[1]) * ey) / len2));
  const cx = p[0] + ex * t;
  const cy = p[1] + ey * t;
  const dist = Math.hypot(x - cx, y - cy);
  const distance = cumulative[best] + Math.hypot(cx - p[0], cy - p[1]);
  return { distance, dist, index: best, cx, cy, angle: Math.atan2(ey, ex) };
}

// Curvature ahead of a distance: 0 on a straight, up to ~1 in the hairpin.
// Used by the AI to brake early for corners.
export function curvatureAt(distance, ahead = 90) {
  const a = pointAt(distance + 10);
  const b = pointAt(distance + ahead);
  let diff = b.angle - a.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return Math.abs(diff) / (ahead / 120);
}

export function startPose(offset = 0) {
  const p = pointAt(0);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  return { x: p.x + nx * offset, y: p.y + ny * offset, angle: p.angle };
}

export { TRACK_HALF_WIDTH };
