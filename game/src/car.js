// Player car physics: arcade handling with speed-sensitive steering, a
// drift slip when turning hard at speed, grass drag off the track, and a soft
// wall at the track edge. Deterministic: no randomness, fixed step in main.
import { nearest, TRACK_HALF_WIDTH, TRACK_LENGTH } from './track.js';

export class Car {
  constructor(def, pose) {
    this.name = def.name;
    this.color = def.color;
    this.accent = def.accent;
    this.number = def.number;
    this.maxSpeed = def.maxSpeed;
    this.accel = def.accel;
    this.brake = def.brake;
    this.x = pose.x;
    this.y = pose.y;
    this.angle = pose.angle;
    this.speed = 0;
    this.slip = 0; // lateral velocity while drifting
    this.offTrack = false;
    this.skidding = false;
    this.lap = 1;
    this.progress = 0; // distance along the loop this lap
    this.totalProgress = 0; // lap-aware distance, for race position
    this.checkpoints = [false, false, false];
    this.finished = false;
    this.finishTime = null;
    this.bestLap = null;
    this.lapStart = 0;
    this.lastS = 0;
    this.wallCooldown = 0;
  }

  reset(pose) {
    this.x = pose.x;
    this.y = pose.y;
    this.angle = pose.angle;
    this.speed = 0;
    this.slip = 0;
    this.lap = 1;
    this.progress = 0;
    this.totalProgress = 0;
    this.checkpoints = [false, false, false];
    this.finished = false;
    this.finishTime = null;
    this.bestLap = null;
    this.lapStart = 0;
    this.lastS = 0;
    this.wallCooldown = 0;
  }

  // input: { up, down, left, right } booleans. dt in seconds.
  step(input, dt, raceTime) {
    if (this.finished) {
      this.speed = Math.max(0, this.speed - 500 * dt);
    } else if (input.up) {
      this.speed += this.accel * dt;
    } else if (input.down) {
      this.speed += this.speed > 20 ? -this.brake * dt : -this.accel * 0.45 * dt;
    } else {
      // Coast: gentle rolling drag.
      this.speed -= Math.sign(this.speed) * 60 * dt;
      if (Math.abs(this.speed) < 5) this.speed = 0;
    }

    const near = nearest(this.x, this.y);
    this.offTrack = near.dist > TRACK_HALF_WIDTH;
    const topSpeed = this.offTrack ? 230 : this.maxSpeed;
    if (this.speed > topSpeed) this.speed = Math.max(topSpeed, this.speed - 700 * dt);
    if (this.speed < -170) this.speed = -170;
    if (this.offTrack) this.speed -= Math.sign(this.speed) * 140 * dt;

    // Steering bites harder the faster you go, up to a point; at very low
    // speed the car barely turns. Drifting: hard steering at speed builds
    // lateral slip, which bleeds speed and leaves skid marks.
    const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    const grip = Math.min(1, Math.abs(this.speed) / 200);
    const turnRate = 2.9 * grip * (this.speed >= 0 ? 1 : -1);
    this.angle += steer * turnRate * dt;
    const wantSlip = steer !== 0 && Math.abs(this.speed) > 320 ? steer * 150 : 0;
    this.slip += (wantSlip - this.slip) * Math.min(1, 6 * dt);
    this.skidding = Math.abs(this.slip) > 60 && Math.abs(this.speed) > 300;
    if (this.skidding) this.speed -= Math.sign(this.speed) * 55 * dt;

    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const nx = -fy;
    const ny = fx;
    this.x += (fx * this.speed + nx * this.slip) * dt;
    this.y += (fy * this.speed + ny * this.slip) * dt;

    // Soft wall with a bounce: push back inside the edge, reflect the
    // heading off the wall and scrub some speed, so a mistake costs time
    // but never traps the car grinding along the barrier.
    const after = nearest(this.x, this.y);
    const limit = TRACK_HALF_WIDTH + 14;
    this.wallCooldown = Math.max(0, (this.wallCooldown || 0) - dt);
    if (after.dist > limit) {
      const dx = (this.x - after.cx) / after.dist;
      const dy = (this.y - after.cy) / after.dist;
      if (this.wallCooldown <= 0) {
        const hx = Math.cos(this.angle);
        const hy = Math.sin(this.angle);
        const dot = hx * dx + hy * dy;
        const rx = hx - 2 * dot * dx;
        const ry = hy - 2 * dot * dy;
        this.angle = Math.atan2(ry, rx);
        this.speed *= 0.7;
        this.slip = 0;
        this.wallCooldown = 0.3;
      }
      const push = after.dist - limit;
      this.x -= dx * push;
      this.y -= dy * push;
    }

    this.updateLap(raceTime);
  }

  // Lap counting: progress along the loop, three checkpoints, then the
  // start/finish line. Cutting the loop cannot skip a lap.
  updateLap(raceTime) {
    const near = nearest(this.x, this.y);
    const s = near.distance;
    let delta = s - this.lastS;
    const half = TRACK_LENGTH / 2; // wrap guard
    if (delta < -half) delta += TRACK_LENGTH;
    if (delta > half) delta -= TRACK_LENGTH;
    if (Math.abs(delta) < 200) this.progress += delta;
    this.lastS = s;
    const frac = this.progress / TRACK_LENGTH;
    if (frac > 0.25) this.checkpoints[0] = true;
    if (frac > 0.5) this.checkpoints[1] = true;
    if (frac > 0.75) this.checkpoints[2] = true;
    if (this.progress >= TRACK_LENGTH && this.checkpoints.every(Boolean)) {
      const lapTime = raceTime - this.lapStart;
      if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
      this.lap += 1;
      this.progress = 0;
      this.checkpoints = [false, false, false];
      this.lapStart = raceTime;
    }
    this.totalProgress = (this.lap - 1) * TRACK_LENGTH + Math.max(0, this.progress);
  }
}
