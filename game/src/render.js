// Canvas rendering: grass, asphalt circuit with kerbs and a chequered
// start/finish line, skid marks, the four cars, and speed lines at full tilt.
// The camera follows the player without rotating, so the track stays readable.
import { centreline, pointAt, TRACK_HALF_WIDTH } from './track.js';
import { WORLD } from './config.js';

// Fixed grass tufts and tyre-worn patches, placed once from a seeded shuffle
// so the scenery is the same every run.
const DECOR = (() => {
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const items = [];
  for (let i = 0; i < 260; i++) {
    items.push({
      x: rnd() * WORLD.w,
      y: rnd() * WORLD.h,
      r: 3 + rnd() * 9,
      shade: rnd(),
      tree: rnd() < 0.16,
    });
  }
  return items;
})();

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.skids = []; // {x, y, angle, alpha}
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
  }

  addSkid(x, y, angle) {
    this.skids.push({ x, y, angle, alpha: 0.55 });
    if (this.skids.length > 240) this.skids.shift();
  }

  draw(state) {
    const { ctx } = this;
    const { player, rivals, raceTime } = state;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const camX = Math.max(0, Math.min(WORLD.w - W, player.x - W / 2));
    const camY = Math.max(0, Math.min(WORLD.h - H, player.y - H / 2));

    // Grass.
    ctx.fillStyle = '#2e7d3a';
    ctx.fillRect(0, 0, W, H);
    for (const d of DECOR) {
      const sx = d.x - camX;
      const sy = d.y - camY;
      if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
      if (d.tree) {
        ctx.fillStyle = '#1f5c2a';
        ctx.beginPath();
        ctx.arc(sx, sy, d.r + 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2f8f3e';
        ctx.beginPath();
        ctx.arc(sx - 2, sy - 2, d.r + 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = d.shade < 0.5 ? '#2a7034' : '#358a42';
        ctx.beginPath();
        ctx.arc(sx, sy, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.translate(-camX, -camY);

    // Asphalt: wide dark base, then a slightly lighter inner band.
    this.strokeCentreline(TRACK_HALF_WIDTH * 2 + 16, '#22262d');
    this.strokeCentreline(TRACK_HALF_WIDTH * 2, '#3d434e');
    // Centre dashes.
    ctx.setLineDash([26, 30]);
    this.strokeCentreline(3, '#e8e4c8');
    ctx.setLineDash([]);

    // Kerbs: red/white blocks hugging both edges near the start straight.
    this.drawKerbs();

    // Chequered start/finish line across the track at distance 0.
    this.drawFinishLine();

    // Skid marks fade slowly.
    for (const s of this.skids) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = `rgba(20, 20, 24, ${s.alpha})`;
      ctx.fillRect(-14, -2.5, 28, 5);
      ctx.restore();
      s.alpha *= 0.998;
    }
    this.skids = this.skids.filter((s) => s.alpha > 0.05);

    // Cars: rivals first, player on top.
    for (const r of rivals) this.drawCar(r, false);
    this.drawCar(player, true);

    ctx.restore();

    // Speed lines at the screen edge when flat out.
    const ratio = Math.abs(player.speed) / player.maxSpeed;
    if (ratio > 0.78) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${(ratio - 0.78) * 1.6})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + raceTime * 0.7;
        const x1 = W / 2 + Math.cos(a) * W * 0.42;
        const y1 = H / 2 + Math.sin(a) * H * 0.42;
        const x2 = W / 2 + Math.cos(a) * W * 0.52;
        const y2 = H / 2 + Math.sin(a) * H * 0.52;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }

    // Vignette so the HUD area stays calm.
    const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.75);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  strokeCentreline(width, color) {
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(centreline[0][0], centreline[0][1]);
    for (let i = 1; i < centreline.length; i++) ctx.lineTo(centreline[i][0], centreline[i][1]);
    ctx.closePath();
    ctx.stroke();
  }

  drawKerbs() {
    const { ctx } = this;
    // Red/white blocks along both edges of the start straight (first 260 px).
    for (let d = -40; d < 260; d += 40) {
      const p = pointAt(d);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      for (const side of [-1, 1]) {
        const cx = p.x + nx * side * (TRACK_HALF_WIDTH + 4);
        const cy = p.y + ny * side * (TRACK_HALF_WIDTH + 4);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.angle);
        ctx.fillStyle = Math.round(d / 40) % 2 === 0 ? '#e5484d' : '#f5f2e8';
        ctx.fillRect(-20, -8, 40, 16);
        ctx.restore();
      }
    }
  }

  drawFinishLine() {
    const { ctx } = this;
    const p = pointAt(0);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const rows = 2;
    const cols = 8;
    const cellW = (TRACK_HALF_WIDTH * 2) / cols;
    const cellH = 9;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const along = -nx * TRACK_HALF_WIDTH + nx * (c + 0.5) * cellW;
        const across = -ny * TRACK_HALF_WIDTH + ny * (c + 0.5) * cellW;
        const cx = p.x + along + Math.cos(p.angle) * (r - 0.5) * cellH;
        const cy = p.y + across + Math.sin(p.angle) * (r - 0.5) * cellH;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.angle);
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
        ctx.fillRect(-cellW / 2, -cellH / 2, cellW, cellH);
        ctx.restore();
      }
    }
  }

  drawCar(car, isPlayer) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.roundRect(-19, -11 + 3, 40, 24, 7);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-19, -11, 40, 24, 7);
    ctx.fill();
    // Nose stripe.
    ctx.fillStyle = car.accent;
    ctx.fillRect(8, -11, 11, 24);
    // Cockpit.
    ctx.fillStyle = '#1b2430';
    ctx.beginPath();
    ctx.roundRect(-6, -8, 13, 16, 4);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = car.accent;
    ctx.fillRect(-20, -13, 4, 28);
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -1, 0);
    if (isPlayer) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-22, -14, 46, 30, 8);
      ctx.stroke();
    }
    ctx.restore();
  }
}
