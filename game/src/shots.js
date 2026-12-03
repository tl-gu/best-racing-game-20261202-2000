// Screenshot scenes: ?shot=title|race|finish|results drives the game into a
// readable, deterministic state for each screenshot. These are only scene
// setters for the maker's own screenshots; the game itself is fully playable.
import { pointAt, TRACK_LENGTH } from './track.js';
import { LAPS } from './config.js';

export function setupShotScene(game, startCountdown, finishRace) {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (!shot) return;

  const placeOnTrack = (distance, offset = 0) => {
    const p = pointAt(distance);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    game.player.x = p.x + nx * offset;
    game.player.y = p.y + ny * offset;
    game.player.angle = p.angle;
    game.player.speed = 430;
    game.player.lastS = distance;
    game.player.progress = distance;
  };

  if (shot === 'title') {
    // Title screen over the track: park the field on the start straight.
    const p = pointAt(120);
    game.player.x = p.x;
    game.player.y = p.y;
    game.player.angle = p.angle;
    return;
  }

  if (shot === 'race') {
    startCountdown();
    game.auto = true;
    // Skip the lights: straight into lap 2, mid-pack, at speed on a bend.
    game.state = 'racing';
    document.getElementById('ov-count').classList.add('hidden');
    game.player.lap = 2;
    game.player.lapStart = 0;
    game.player.lastS = TRACK_LENGTH * 0.32;
    game.player.progress = TRACK_LENGTH * 0.32;
    placeOnTrack(TRACK_LENGTH * 0.32, -20);
    game.raceTime = 74.5;
    game.rivals[0].s = TRACK_LENGTH * 0.32 + 260;
    game.rivals[0].lap = 2;
    game.rivals[1].s = TRACK_LENGTH * 0.32 - 90;
    game.rivals[1].lap = 2;
    game.rivals[2].s = TRACK_LENGTH * 0.32 - 320;
    game.rivals[2].lap = 2;
    // Put the rivals on the track at their own progress marks.
    game.rivals.forEach((r, i) => {
      const p = pointAt(r.s);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      r.x = p.x + nx * r.offset;
      r.y = p.y + ny * r.offset;
      r.angle = p.angle;
      r.speed = 440 + i * 12;
    });
    return;
  }

  if (shot === 'finish') {
    startCountdown();
    game.auto = true;
    game.state = 'racing';
    document.getElementById('ov-count').classList.add('hidden');
    // Final lap, on the start straight, about to cross the chequered line:
    // park the car ~1800 px before it so the screenshot catches the run-in.
    game.player.lap = LAPS;
    game.player.lapStart = 0;
    game.player.lastS = TRACK_LENGTH - 1800;
    game.player.progress = TRACK_LENGTH - 1800;
    game.player.checkpoints = [true, true, true];
    placeOnTrack(TRACK_LENGTH - 1800, 10);
    game.raceTime = 168.2;
    game.rivals[0].s = TRACK_LENGTH - 1100;
    game.rivals[0].lap = LAPS;
    {
      const p = pointAt(game.rivals[0].s);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      game.rivals[0].x = p.x + nx * 30;
      game.rivals[0].y = p.y + ny * 30;
      game.rivals[0].angle = p.angle;
      game.rivals[0].speed = 450;
    }
    return;
  }

  if (shot === 'results') {
    startCountdown();
    game.auto = true;
    game.state = 'racing';
    document.getElementById('ov-count').classList.add('hidden');
    game.player.lap = LAPS;
    game.player.checkpoints = [true, true, true];
    game.player.progress = TRACK_LENGTH - 5;
    game.player.lastS = TRACK_LENGTH - 5;
    game.player.bestLap = 52.41;
    game.raceTime = 171.85;
    placeOnTrack(TRACK_LENGTH - 5, 0);
    game.player.speed = 480;
    // Let the next frame cross the line and open the results panel.
  }
}
