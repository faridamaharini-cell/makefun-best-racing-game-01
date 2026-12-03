// NOVA RIDGE GP — cars and AI drivers.
// Eight cars on the grid: the player (violet, starts last for the comeback)
// and seven AI rivals with distinct colours, skill and racing lines. The AI
// steers toward a look-ahead point on the centreline, lifts for tight
// corners, and gets a small rubber-band so the pack stays a race, not a
// procession.

// Seeded RNG so demo screenshots are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROSTER = [
  { name: 'YOU', color: '#8b5cf6', dark: '#5b21b6', skill: 1.0, player: true },
  { name: 'VEX', color: '#f43f5e', dark: '#9f1239', skill: 0.985 },
  { name: 'ORIN', color: '#f59e0b', dark: '#92400e', skill: 0.97 },
  { name: 'MIRA', color: '#22d3ee', dark: '#155e75', skill: 0.955 },
  { name: 'JUNO', color: '#a3e635', dark: '#3f6212', skill: 0.94 },
  { name: 'KAI', color: '#fb7185', dark: '#881337', skill: 0.925 },
  { name: 'SOL', color: '#facc15', dark: '#854d0e', skill: 0.91 },
  { name: 'REX', color: '#e2e8f0', dark: '#475569', skill: 0.895 },
];

// Grid order: the seven AI rivals line up by skill, fastest at the front;
// the player starts last (P8) so the race is a comeback.
const GRID_ORDER = [1, 2, 3, 4, 5, 6, 7, 0];

export function makeCars(track) {
  const rng = mulberry32(20261203);
  const cars = GRID_ORDER.map((rosterIdx, i) => {
    const spec = ROSTER[rosterIdx];
    // Grid: two columns behind the start line, player last.
    const row = Math.floor(i / 2);
    const col = i % 2;
    const s = track.wrapS(-46 - row * 42);
    const at = track.pointAt(s);
    const lateral = (col === 0 ? -30 : 30) + (rng() - 0.5) * 8;
    const nx = Math.cos(at.angle + Math.PI / 2);
    const ny = Math.sin(at.angle + Math.PI / 2);
    return {
      index: i,
      name: spec.name,
      color: spec.color,
      dark: spec.dark,
      player: !!spec.player,
      skill: spec.skill,
      topSpeed: 430 * spec.skill,
      x: at.x + nx * lateral,
      y: at.y + ny * lateral,
      angle: at.angle,
      speed: 0,
      s,
      totalS: -46 - row * 42,
      lateral,
      lap: 1,
      lapStart: 0,
      lastLap: null,
      bestLap: null,
      finished: false,
      finishTime: null,
      laneOffset: (rng() - 0.5) * 56,
      wanderPhase: rng() * Math.PI * 2,
      boostCooldown: 0,
      boostFlash: 0,
      driftTime: 0,
      place: i + 1,
    };
  });
  // Initial places follow the grid: furthest forward on the grid is P1.
  [...cars].sort((a, b) => b.totalS - a.totalS).forEach((c, i) => (c.place = i + 1));
  return cars;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// One AI decision per car per step. `leaderS` is the furthest totalS in the
// field, used for the rubber-band.
export function aiInput(car, track, t, leaderS, playerS) {
  const speed = Math.abs(car.speed);
  const lookahead = 70 + speed * 0.5;
  const lane =
    car.laneOffset * 0.7 + Math.sin(t * 0.35 + car.wanderPhase) * 14;
  const target = track.pointAt(car.s + lookahead);
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * lane;
  const ty = target.y + ny * lane;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(desired, car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.1));

  // Corner ahead? Look further down the line and lift off.
  const ahead = track.pointAt(car.s + lookahead * 2.4);
  const curve = Math.abs(angleDiff(ahead.angle, target.angle));
  let throttle = 1;
  let brake = 0;
  if (Math.abs(diff) > 1.15) {
    throttle = 0.15;
    brake = 0.7;
  } else if (Math.abs(diff) > 0.55 || curve > 0.55) {
    throttle = 0.45;
  } else if (curve > 0.28) {
    throttle = 0.75;
  }

  // Rubber-band: stragglers gain a little top speed, the leader loses a
  // little, so the pack never strings out into a parade.
  const gap = leaderS - car.totalS;
  if (gap > 500) car.topSpeed = 430 * car.skill * 1.07;
  else if (gap < -60) car.topSpeed = 430 * car.skill * 0.96;
  else car.topSpeed = 430 * car.skill;

  // The player (when auto-driven in demo mode) gets a touch more fight.
  if (car.player) car.topSpeed = 430 * 1.0;

  return { throttle, brake, steer };
}

// Gentle bumper-to-bumper push so cars never sit exactly on top of each
// other. Positional only — no spin-outs from a tap.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 30;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = avg;
        b.speed = avg;
      }
    }
  }
}

export { angleDiff };
