// Rival drivers: each follows the track centreline with its own lateral
// offset and cruising speed, braking early for corners by reading the
// curvature ahead. A gentle wobble keeps the field from looking glued to a
// rail, and a small rubber-band keeps the race close without teleporting.
import { pointAt, curvatureAt, TRACK_LENGTH } from './track.js';

export class Rival {
  constructor(def, pose, index) {
    this.name = def.name;
    this.color = def.color;
    this.accent = def.accent;
    this.number = def.number;
    this.cruise = def.cruise;
    this.offset = def.offset;
    this.wobble = def.wobble;
    this.index = index;
    this.x = pose.x;
    this.y = pose.y;
    this.angle = pose.angle;
    this.speed = 0;
    this.s = 0; // distance along the loop
    this.lap = 1;
    this.totalProgress = 0;
    this.finished = false;
    this.finishTime = null;
    this.phase = Math.random() * Math.PI * 2;
  }

  reset(pose) {
    this.x = pose.x;
    this.y = pose.y;
    this.angle = pose.angle;
    this.speed = 0;
    this.s = 0;
    this.lap = 1;
    this.totalProgress = 0;
    this.finished = false;
    this.finishTime = null;
  }

  step(dt, raceTime, playerProgress) {
    if (this.finished) {
      this.speed = Math.max(0, this.speed - 500 * dt);
    } else {
      // Brake early for corners: the tighter the bend ahead, the slower.
      const curve = curvatureAt(this.s, 110);
      let target = this.cruise * Math.max(0.42, 1 - curve * 0.55);
      // Mild rubber-band: fall back a touch when far ahead, push when behind.
      const gap = playerProgress - this.totalProgress;
      if (gap > 500) target *= 1.06;
      else if (gap < -500) target *= 0.94;
      const rate = target > this.speed ? 380 : 700;
      this.speed += Math.sign(target - this.speed) * Math.min(Math.abs(target - this.speed), rate * dt);
    }

    // Steer toward a point ahead on the centreline, with this car's own
    // lateral offset plus a slow sine wobble.
    const look = 90 + this.speed * 0.22;
    const ahead = pointAt(this.s + look);
    const wob = Math.sin(raceTime * this.wobble + this.phase) * 12;
    const nx = Math.cos(ahead.angle + Math.PI / 2);
    const ny = Math.sin(ahead.angle + Math.PI / 2);
    const tx = ahead.x + nx * (this.offset + wob);
    const ty = ahead.y + ny * (this.offset + wob);
    const want = Math.atan2(ty - this.y, tx - this.x);
    let diff = want - this.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const maxTurn = 3.4 * dt * Math.min(1, this.speed / 200 + 0.25);
    this.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));

    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;

    // Advance along the loop; crossing the line counts a lap.
    this.s += this.speed * dt;
    if (this.s >= TRACK_LENGTH) {
      this.s -= TRACK_LENGTH;
      this.lap += 1;
    }
    this.totalProgress = (this.lap - 1) * TRACK_LENGTH + this.s;
  }
}
