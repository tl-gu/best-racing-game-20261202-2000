// Sunset Ridge Grand Prix — game loop, input, race states, HUD and the
// window.GAME hooks the playtest and screenshots drive.
import { GAME_NAME, LAPS, PLAYER, RIVALS, KMH_PER_PX, COUNTDOWN_STEP } from './config.js';
import { Car } from './car.js';
import { Rival } from './ai.js';
import { Renderer } from './render.js';
import { Sound } from './audio.js';
import { startPose, TRACK_LENGTH, pointAt } from './track.js';
import { setupShotScene } from './shots.js';

const canvas = document.getElementById('game');
const hud = {
  lap: document.getElementById('hud-lap'),
  time: document.getElementById('hud-time'),
  best: document.getElementById('hud-best'),
  pos: document.getElementById('hud-pos'),
  speed: document.getElementById('hud-speed'),
  warn: document.getElementById('hud-warn'),
};
const overlay = {
  title: document.getElementById('ov-title'),
  count: document.getElementById('ov-count'),
  result: document.getElementById('ov-result'),
  resultTitle: document.getElementById('result-title'),
  resultLines: document.getElementById('result-lines'),
  resultPos: document.getElementById('result-pos'),
};
const statusEl = document.getElementById('status');

const renderer = new Renderer(canvas);
const sound = new Sound();

const game = {
  state: 'title', // title | countdown | racing | finished
  raceTime: 0,
  countT: 0,
  countStep: 3,
  player: null,
  rivals: [],
  keys: {},
  lastTs: 0,
  results: null,
};

function gridPoses() {
  // Player starts at the back of the grid; rivals ahead, staggered.
  return [
    startPose(-34),
    startPose(34),
    startPose(-34),
    startPose(34),
  ];
}

function resetRace() {
  const poses = gridPoses();
  const p0 = startPose(0);
  game.player = new Car(PLAYER, { x: p0.x - Math.cos(p0.angle) * 150, y: p0.y - Math.sin(p0.angle) * 150, angle: p0.angle });
  game.player.lapStart = 0;
  game.player.lastS = 0;
  game.rivals = RIVALS.map((def, i) => {
    const pose = poses[i + 1];
    const back = 55 + i * 55;
    return new Rival(def, {
      x: pose.x - Math.cos(pose.angle) * back,
      y: pose.y - Math.sin(pose.angle) * back,
      angle: pose.angle,
    }, i);
  });
  // Rivals start ahead on the loop so their `s` matches their grid spot.
  game.rivals.forEach((r, i) => { r.s = Math.max(0, TRACK_LENGTH - (55 + i * 55)); });
  game.raceTime = 0;
  game.results = null;
  renderer.skids = [];
}

function fmtTime(t) {
  if (t === null || t === undefined) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function positionOf(car) {
  const all = [game.player, ...game.rivals];
  const sorted = [...all].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  return sorted.indexOf(car) + 1;
}

function startCountdown() {
  resetRace();
  game.state = 'countdown';
  game.countT = 0;
  game.countStep = 3;
  overlay.title.classList.add('hidden');
  overlay.result.classList.add('hidden');
  overlay.count.classList.remove('hidden');
  overlay.count.textContent = '3';
  sound.unlock();
  sound.countBeep(false);
  statusEl.textContent = 'Race starting. 3, 2, 1, go.';
}

function finishRace() {
  game.state = 'finished';
  const pos = positionOf(game.player);
  game.results = {
    position: pos,
    total: game.raceTime,
    bestLap: game.player.bestLap,
  };
  overlay.resultTitle.textContent = pos === 1 ? 'You win the Grand Prix!' : `Finished P${pos} of 4`;
  overlay.resultPos.textContent = `P${pos}`;
  overlay.resultLines.innerHTML =
    `<div>Total time <b>${fmtTime(game.raceTime)}</b></div>` +
    `<div>Best lap <b>${fmtTime(game.player.bestLap)}</b></div>` +
    `<div>Laps <b>${LAPS}</b> · Track <b>Sunset Ridge</b></div>` +
    `<div class="dim">Press R to race again</div>`;
  overlay.result.classList.remove('hidden');
  sound.fanfare();
  sound.engine(0, false);
  statusEl.textContent = `Finished position ${pos} of 4 in ${fmtTime(game.raceTime)}.`;
}

function updateHud() {
  const p = game.player;
  hud.lap.textContent = `LAP ${Math.min(p.lap, LAPS)}/${LAPS}`;
  hud.time.textContent = fmtTime(game.raceTime);
  hud.best.textContent = `BEST ${fmtTime(p.bestLap)}`;
  hud.pos.textContent = `P${positionOf(p)}`;
  hud.pos.className = 'pos' + (positionOf(p) === 1 ? ' first' : '');
  const kmh = Math.round(Math.abs(p.speed) * KMH_PER_PX);
  hud.speed.textContent = `${kmh}`;
  hud.warn.classList.toggle('hidden', !p.offTrack || game.state !== 'racing');
}

function step(dt) {
  if (game.state === 'countdown') {
    game.countT += dt;
    const shown = 3 - Math.floor(game.countT / COUNTDOWN_STEP);
    if (shown !== game.countStep) {
      game.countStep = shown;
      if (shown > 0) {
        overlay.count.textContent = String(shown);
        sound.countBeep(false);
      } else {
        overlay.count.textContent = 'GO!';
        sound.countBeep(true);
        game.state = 'racing';
        setTimeout(() => overlay.count.classList.add('hidden'), 600);
      }
    }
    return;
  }
  if (game.state !== 'racing') return;

  game.raceTime += dt;
  const input = {
    up: !!(game.keys.ArrowUp || game.keys.KeyW),
    down: !!(game.keys.ArrowDown || game.keys.KeyS),
    left: !!(game.keys.ArrowLeft || game.keys.KeyA),
    right: !!(game.keys.ArrowRight || game.keys.KeyD),
  };
  if (game.auto) {
    // Autopilot: steer toward a point ahead on the centreline and hold the
    // throttle. Used by the screenshot scenes and the playtest so the car
    // follows the circuit instead of driving straight off it.
    const ahead = pointAt(game.player.lastS + 130 + Math.abs(game.player.speed) * 0.25);
    const want = Math.atan2(ahead.y - game.player.y, ahead.x - game.player.x);
    let diff = want - game.player.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    input.up = true;
    input.left = diff < -0.06;
    input.right = diff > 0.06;
  }
  const beforeX = game.player.x;
  const beforeY = game.player.y;
  game.player.step(input, dt, game.raceTime);
  if (game.player.skidding) {
    renderer.addSkid((beforeX + game.player.x) / 2, (beforeY + game.player.y) / 2, game.player.angle);
    sound.skid(Math.abs(game.player.slip) / 150);
  }
  for (const r of game.rivals) r.step(dt, game.raceTime, game.player.totalProgress);
  sound.engine(Math.abs(game.player.speed) / game.player.maxSpeed, true);

  if (game.player.lap > LAPS && !game.player.finished) {
    game.player.finished = true;
    game.player.finishTime = game.raceTime;
    finishRace();
  }
  for (const r of game.rivals) {
    if (r.lap > LAPS && !r.finished) {
      r.finished = true;
      r.finishTime = game.raceTime;
    }
  }
  updateHud();
}

function frame(ts) {
  const dt = Math.min(0.05, (ts - game.lastTs) / 1000 || 0.016);
  game.lastTs = ts;
  step(dt);
  // Always draw, even on the title screen, so the circuit shows behind it.
  renderer.draw(game);
  requestAnimationFrame(frame);
}

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', resize);
window.addEventListener('keydown', (e) => {
  game.keys[e.code] = true;
  sound.unlock();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'Enter' || e.code === 'Space') {
    if (game.state === 'title') startCountdown();
    else if (game.state === 'finished') startCountdown();
  }
  if (e.code === 'KeyR' && (game.state === 'finished' || game.state === 'racing')) startCountdown();
  if (e.code === 'KeyM') sound.muted = !sound.muted;
});
window.addEventListener('keyup', (e) => { game.keys[e.code] = false; });
document.getElementById('btn-start').addEventListener('click', () => startCountdown());
document.getElementById('btn-again').addEventListener('click', () => startCountdown());

// ---- hooks for the playtest and the screenshot scenes ----
window.GAME = {
  get state() { return game.state; },
  get player() { return game.player; },
  get rivals() { return game.rivals; },
  get raceTime() { return game.raceTime; },
  get results() { return game.results; },
  start() { startCountdown(); },
  teleport(distance, offset = 0) {
    const p = pointAt(distance);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    game.player.x = p.x + nx * offset;
    game.player.y = p.y + ny * offset;
    game.player.angle = p.angle;
    game.player.lastS = distance;
    game.player.progress = distance;
    return distance;
  },
  trackLength() { return TRACK_LENGTH; },
  set auto(v) { game.auto = !!v; },
  get auto() { return !!game.auto; },
  press(code) {
    // Map a bare letter to its KeyboardEvent code (KeyR, Space, ...).
    let c = code;
    if (/^[a-z]$/.test(code)) c = 'Key' + code.toUpperCase();
    else if (code === ' ') c = 'Space';
    window.dispatchEvent(new KeyboardEvent('keydown', { code: c }));
    setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: c })), 60);
  },
  snapshot() {
    return {
      state: game.state,
      lap: game.player ? game.player.lap : 0,
      speed: game.player ? Math.round(Math.abs(game.player.speed) * KMH_PER_PX) : 0,
      position: game.player ? positionOf(game.player) : 0,
      time: game.raceTime,
      offTrack: game.player ? game.player.offTrack : false,
    };
  },
};

resetRace();
resize();
setupShotScene(game, startCountdown, finishRace);
requestAnimationFrame(frame);
