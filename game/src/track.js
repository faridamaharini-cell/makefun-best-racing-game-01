// NOVA RIDGE GP — track definition.
// A closed mountain-ridge circuit built from a Catmull-Rom spline through
// control points, sampled into a dense centreline polyline. Every lookup the
// game needs (point at arc length, nearest arc length, off-track test) lives
// here so physics, AI and rendering all agree on one track.

export const TRACK_HALF_WIDTH = 58;

// Control points of the ridge circuit (world units, y grows downwards).
// Bottom straight -> long sweeper -> top-right hairpin -> S-curves ->
// top-left kink -> left hairpin -> back to the start straight.
const CTRL = [
  [420, 1080],
  [900, 1160],
  [1380, 1120],
  [1780, 980],
  [2080, 780],
  [2140, 480],
  [1880, 260],
  [1520, 330],
  [1280, 160],
  [980, 300],
  [700, 180],
  [420, 380],
  [300, 700],
  [260, 900],
];

const SAMPLES_PER_SEGMENT = 24;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return { x, y };
}

function buildDensePoints() {
  const pts = [];
  const n = CTRL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CTRL[(i - 1 + n) % n];
    const p1 = CTRL[i];
    const p2 = CTRL[(i + 1) % n];
    const p3 = CTRL[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      pts.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  return pts;
}

export function buildTrack() {
  const points = buildDensePoints();
  const n = points.length;
  const cum = new Array(n + 1);
  cum[0] = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const total = cum[n];

  // Boost pads: three glowing strips at fixed fractions of the lap.
  const boostPads = [0.22, 0.55, 0.82].map((f) => ({
    s: f * total,
    halfLen: 34,
    halfWid: 42,
  }));

  function wrapS(s) {
    let v = s % total;
    if (v < 0) v += total;
    return v;
  }

  // Index of the dense point at arc length s (binary search on cum).
  function indexAt(s) {
    const w = wrapS(s);
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid + 1] < w) lo = mid + 1;
      else hi = mid;
    }
    return lo % n;
  }

  function pointAt(s) {
    const i = indexAt(s);
    const a = points[i];
    const b = points[(i + 1) % n];
    const segLen = cum[i + 1] - cum[i] || 1;
    const f = (wrapS(s) - cum[i]) / segLen;
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }

  // Nearest centreline sample to (x, y). guessS seeds a local search so the
  // result stays on the car's current lap section, not a parallel straight.
  function nearest(x, y, guessS) {
    const g = indexAt(guessS);
    const WINDOW = 60;
    let best = g;
    let bestD2 = Infinity;
    for (let k = -WINDOW; k <= WINDOW; k++) {
      const i = (g + k + n) % n;
      const p = points[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    // If the window search found nothing close (teleport / first frame),
    // fall back to a full scan.
    if (bestD2 > 220 * 220) {
      for (let i = 0; i < n; i++) {
        const p = points[i];
        const dx = p.x - x;
        const dy = p.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = i;
        }
      }
    }
    const p = points[best];
    const q = points[(best + 1) % n];
    const segLen = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    // Signed lateral offset: positive = left of the driving direction.
    const tx = (q.x - p.x) / segLen;
    const ty = (q.y - p.y) / segLen;
    const lateral = -(x - p.x) * ty + (y - p.y) * tx;
    return { s: cum[best], lateral, dist: Math.sqrt(bestD2) };
  }

  // Bounds of the whole circuit, for the minimap.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  return {
    points,
    cum,
    total,
    halfWidth: TRACK_HALF_WIDTH,
    boostPads,
    bounds: { minX, minY, maxX, maxY },
    wrapS,
    pointAt,
    nearest,
  };
}
