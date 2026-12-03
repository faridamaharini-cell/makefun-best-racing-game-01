// NOVA RIDGE GP — arcade car physics.
// One step function shared by the player and every AI car: throttle, brake,
// steering with speed-sensitive turn rate, drift slide, off-track drag and
// boost pads. Deterministic for a fixed dt, so the demo fast-forward matches
// live play frame for frame.

export const MAX_SPEED = 430; // world units / s (~250 km/h on the HUD)
export const MAX_REVERSE = 140;

const ACCEL = 310;
const BRAKE = 540;
const REVERSE_ACCEL = 220;
const ROLL_DRAG = 0.22; // per second, no throttle
const AERO_DRAG = 0.00045; // * v^2 per second

export function stepCar(car, input, track, dt, fx) {
  // input: { throttle 0..1, brake 0..1, steer -1..1 }
  const onTrack = Math.abs(car.lateral) <= track.halfWidth;
  const offTrack = !onTrack;

  let top = car.topSpeed;
  let accel = ACCEL;
  if (offTrack) {
    top = Math.min(top, 155);
    accel *= 0.32;
  }

  if (input.throttle > 0) {
    car.speed += accel * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (car.speed > 12) {
      car.speed -= BRAKE * input.brake * dt;
    } else {
      car.speed -= REVERSE_ACCEL * input.brake * dt;
      if (car.speed < -MAX_REVERSE) car.speed = -MAX_REVERSE;
    }
  }
  // Drag.
  car.speed -= car.speed * ROLL_DRAG * dt;
  car.speed -= Math.sign(car.speed) * AERO_DRAG * car.speed * car.speed * dt;
  if (car.speed > top) car.speed = top;
  if (car.speed < -MAX_REVERSE) car.speed = -MAX_REVERSE;
  if (Math.abs(car.speed) < 2 && input.throttle === 0 && input.brake === 0) {
    car.speed = 0;
  }

  // Steering: sharper at low speed, calmer at full speed.
  const speed01 = Math.min(Math.abs(car.speed) / MAX_SPEED, 1);
  const steerAuthority = 2.5 - 1.35 * speed01;
  const grip = offTrack ? 0.75 : 1;
  let turnRate = input.steer * steerAuthority * grip;

  // Drift: hard steering at high speed slides the rear out — extra yaw,
  // speed bleed, smoke and skid marks.
  const drifting =
    Math.abs(input.steer) > 0.72 && Math.abs(car.speed) > 265 && !offTrack;
  if (drifting) {
    turnRate += input.steer * 0.85;
    car.speed -= 46 * dt;
    car.driftTime = (car.driftTime || 0) + dt;
  } else {
    car.driftTime = 0;
  }
  const dirSign = car.speed >= 0 ? 1 : -1;
  car.angle += turnRate * Math.min(Math.abs(car.speed) / 130, 1) * dirSign * dt;

  // Move.
  const prevX = car.x;
  const prevY = car.y;
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Track progress: nearest centreline point near the previous arc length.
  const near = track.nearest(car.x, car.y, car.s);
  let ds = near.s - car.s;
  const half = track.total / 2;
  if (ds > half) ds -= track.total;
  if (ds < -half) ds += track.total;
  // A single step can never move the car this far; a jump means the search
  // snapped to a parallel straight — ignore it.
  const maxStep = Math.abs(car.speed) * dt + 30;
  if (Math.abs(ds) <= maxStep) {
    car.s = track.wrapS(car.s + ds);
    car.totalS += ds;
  }
  car.lateral = near.lateral;

  // Boost pads.
  car.boostCooldown = Math.max(0, (car.boostCooldown || 0) - dt);
  if (car.boostCooldown <= 0) {
    for (const pad of track.boostPads) {
      const dsPad = Math.abs(track.wrapS(car.s - pad.s + track.total / 2) - track.total / 2);
      if (dsPad < pad.halfLen && Math.abs(car.lateral) < pad.halfWid) {
        car.speed = Math.min(car.speed + 170, MAX_SPEED + 110);
        car.boostCooldown = 3;
        car.boostFlash = 0.6;
        if (fx) fx.boost(car);
        break;
      }
    }
  }
  car.boostFlash = Math.max(0, (car.boostFlash || 0) - dt);

  // Effects.
  if (fx) {
    if (drifting) fx.drift(car, prevX, prevY);
    else if (offTrack && Math.abs(car.speed) > 60) fx.dust(car);
    if (car.boostFlash > 0) fx.flame(car);
  }
  return { drifting, offTrack };
}
