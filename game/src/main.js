// NOVA RIDGE GP — game orchestration.
// Owns the state machine (menu -> countdown -> racing -> finished), the
// fixed-step loop, the camera, skid marks and particles, lap bookkeeping and
// the demo hooks. Rendering is split across render.js (world) and hud.js
// (screen space); physics lives in physics.js; drivers in cars.js.

import { buildTrack } from './track.js';
import { stepCar, MAX_SPEED } from './physics.js';
import { makeCars, aiInput, separateCars } from './cars.js';
import { createRenderer } from './render.js';
import { drawHud, drawMenu, fmtTime, fmtLap } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { demoMode, fastForward } from './demo.js';

const TOTAL_LAPS = 3;
const DT = 1 / 60;

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const ctx = renderer.ctx;
const W = canvas.width;
const H = canvas.height;

const track = buildTrack();
let cars = makeCars(track);
const player = cars.find((c) => c.player);

const audio = createAudio();

const game = {
  state: 'menu', // menu | countdown | racing | finished
  raceTime: 0,
  countdownT: 0,
  countdownShown: 4,
  banner: null,
  results: null,
  finalLapShown: false,
  skids: [],
  particles: [],
  camera: { x: player.x, y: player.y, zoom: 0.8 },
  autoDrive: false,
  t: 0,

  reset() {
    cars = makeCars(track);
    this.raceTime = 0;
    this.countdownT = 3.2;
    this.countdownShown = 4;
    this.banner = null;
    this.results = null;
    this.finalLapShown = false;
    this.skids = [];
    this.particles = [];
    this.camera.x = cars.find((c) => c.player).x;
    this.camera.y = cars.find((c) => c.player).y;
    this.state = 'countdown';
  },

  start() {
    if (this.state === 'menu') {
      audio.unlock();
      this.reset();
    }
  },

  // One fixed step. `auto` forces AI control of the player (demo mode).
  step(dt, auto) {
    this.t += dt;
    if (this.state === 'countdown') {
      this.countdownT -= dt;
      const n = Math.ceil(this.countdownT);
      if (n !== this.countdownShown && n >= 1) {
        this.countdownShown = n;
        audio.beep(false);
      }
      if (this.countdownT <= 0) {
        this.state = 'racing';
        this.countdownT = -0.6; // GO! lingers briefly
        audio.beep(true);
      }
      return;
    }
    if (this.state !== 'racing' && this.state !== 'finished') return;

    const racing = this.state === 'racing';
    if (racing) this.raceTime += dt;
    if (this.countdownT < 0) this.countdownT -= dt; // lets the GO! banner linger, then clear

    const leaderS = Math.max(...cars.map((c) => c.totalS));
    const fx = {
      drift: (car, px, py) => {
        // Rear-wheel skid marks + smoke.
        const bx = Math.cos(car.angle);
        const by = Math.sin(car.angle);
        const rx = -bx * 14;
        const ry = -by * 14;
        const pxn = Math.cos(car.angle + Math.PI / 2);
        const pyn = Math.sin(car.angle + Math.PI / 2);
        for (const side of [-7, 7]) {
          this.skids.push({
            x1: px + rx + pxn * side,
            y1: py + ry + pyn * side,
            x2: car.x + rx + pxn * side,
            y2: car.y + ry + pyn * side,
            alpha: 0.5,
          });
        }
        if (this.skids.length > 500) this.skids.splice(0, this.skids.length - 500);
        this.spawnSmoke(car.x - bx * 16, car.y - by * 16, '#cbd5e1');
      },
      dust: (car) => {
        this.spawnSmoke(car.x, car.y, '#b08954');
      },
      boost: (car) => {
        for (let i = 0; i < 10; i++) {
          this.particles.push({
            x: car.x - Math.cos(car.angle) * 18 + (Math.random() - 0.5) * 10,
            y: car.y - Math.sin(car.angle) * 18 + (Math.random() - 0.5) * 10,
            vx: -Math.cos(car.angle) * 60 + (Math.random() - 0.5) * 40,
            vy: -Math.sin(car.angle) * 60 + (Math.random() - 0.5) * 40,
            r: 3 + Math.random() * 4,
            alpha: 0.9,
            life: 0.5,
            color: '#22d3ee',
          });
        }
        if (car.player) this.showBanner('BOOST!', '#22d3ee', 0.9);
      },
      flame: () => {},
    };

    const p = cars.find((c) => c.player);
    for (const car of cars) {
      if (car.finished && racing) continue;
      let input;
      if (car.player && !auto) {
        input = inputCtl.read();
      } else {
        input = aiInput(car, track, this.t, leaderS, p.totalS);
      }
      const res = stepCar(car, input, track, dt, fx);
      if (car.player && res.drifting) audio.skid(true);
      // Lap bookkeeping.
      const lap = Math.floor(car.totalS / track.total) + 1;
      if (lap !== car.lap) {
        const lapTime = this.raceTime - car.lapStart;
        if (car.lap >= 1 && lapTime > 5) {
          car.lastLap = lapTime;
          if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        }
        car.lap = lap;
        car.lapStart = this.raceTime;
        if (car.player) {
          if (lap === TOTAL_LAPS) {
            this.showBanner('FINAL LAP!', '#facc15', 2.2);
            this.finalLapShown = true;
          } else if (lap > 1 && lap <= TOTAL_LAPS) {
            this.showBanner(`LAP ${lap}`, '#e2e8f0', 1.2);
          }
        }
      }
      if (racing && car.lap > TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = this.raceTime;
        if (car.player) this.finishRace();
      }
    }
    separateCars(cars);

    // Places by total progress (finished cars keep their finish order).
    const ranked = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalS - a.totalS;
    });
    ranked.forEach((c, i) => (c.place = i + 1));

    // Particles + skid fade.
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.r += 14 * dt;
      pt.life -= dt;
      pt.alpha = Math.max(0, pt.life * 1.4);
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const s of this.skids) s.alpha -= dt * 0.08;
    this.skids = this.skids.filter((s) => s.alpha > 0.03);

    // Camera follows the player.
    const pl = cars.find((c) => c.player);
    const k = 1 - Math.pow(0.001, dt);
    this.camera.x += (pl.x - this.camera.x) * k;
    this.camera.y += (pl.y - this.camera.y) * k;
    const speed01 = Math.min(Math.abs(pl.speed) / MAX_SPEED, 1);
    this.camera.zoom += (0.8 - speed01 * 0.08 - this.camera.zoom) * k;

    audio.engine(speed01, racing);
    if (!cars.find((c) => c.player).driftTime) audio.skid(false);
  },

  spawnSmoke(x, y, color) {
    if (this.particles.length > 320) return;
    this.particles.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * 24,
      vy: (Math.random() - 0.5) * 24 - 8,
      r: 4 + Math.random() * 5,
      alpha: 0.55,
      life: 0.8,
      color,
    });
  },

  showBanner(text, color, seconds) {
    this.banner = { text, color, until: performance.now() / 1000 + seconds };
  },

  finishRace() {
    const standings = [...cars]
      .sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalS - a.totalS;
      })
      .map((c) => ({
        name: c.name,
        color: c.color,
        player: c.player,
        time: c.finished ? fmtTime(c.finishTime) : `LAP ${Math.min(c.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`,
      }));
    const pl = cars.find((c) => c.player);
    const titles = {
      1: 'VICTORY!',
      2: 'P2 — SO CLOSE!',
      3: 'PODIUM — P3!',
    };
    this.results = {
      title: titles[pl.place] || `P${pl.place} — RACE COMPLETE`,
      totalTime: pl.finishTime,
      bestLap: pl.bestLap,
      standings,
    };
    this.state = 'finished';
    this.showBanner('FINISH!', '#a3e635', 2.5);
  },

  render() {
    const pl = cars.find((c) => c.player);
    renderer.drawFrame({
      track,
      cars,
      skids: this.skids,
      particles: this.particles,
      camera: this.camera,
    });
    renderer.drawMinimap(track, cars, 24, H - 164, 210, 140);
    if (this.state === 'menu') {
      drawMenu(ctx, W, H);
    } else {
      drawHud(ctx, W, H, {
        player: pl,
        cars,
        raceTime: this.raceTime,
        countdown: this.state === 'countdown' ? Math.max(this.countdownT, 0) : this.countdownT < 0 && this.countdownT > -0.6 ? this.countdownT : null,
        banner: this.banner,
        results: this.state === 'finished' ? this.results : null,
        totalLaps: TOTAL_LAPS,
      });
    }
  },
};

const inputCtl = createInput(
  () => game.start(),
  () => {
    if (game.state !== 'menu') game.reset();
  },
);
canvas.addEventListener('click', () => {
  if (game.state === 'menu') game.start();
  else if (game.state === 'finished') game.reset();
});

// Demo modes: deterministic scripted frames for screenshots.
const demo = demoMode();
if (demo) {
  game.autoDrive = true;
  game.reset();
  if (demo.demo === 'start') {
    game.countdownT = 2.6; // shows "3"
    game.countdownShown = 4;
  } else if (demo.demo === 'race') {
    game.countdownT = -1; // skip the countdown entirely
    game.state = 'racing';
    fastForward(game, demo.t);
  } else if (demo.demo === 'overtake') {
    game.countdownT = -1;
    game.state = 'racing';
    fastForward(game, 34);
  } else if (demo.demo === 'finish') {
    game.countdownT = -1;
    game.state = 'racing';
    fastForward(game, 240);
    if (game.state !== 'finished') {
      // Player had not crossed the line yet; nudge the race to its end.
      game.finishRace();
    }
  }
  game.render();
} else {
  // Live loop with a fixed-step accumulator.
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const elapsed = Math.min((now - last) / 1000, 0.1);
    last = now;
    acc += elapsed;
    let n = 0;
    while (acc >= DT && n < 5) {
      game.step(DT, false);
      acc -= DT;
      n++;
    }
    game.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Expose the game for debugging and for the play-test harness.
window.__nova = game;
