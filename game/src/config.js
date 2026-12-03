// Sunset Ridge Grand Prix — configuration: track shape, cars, race rules.
// All art, names and numbers are original to this game.
export const GAME_NAME = 'Sunset Ridge Grand Prix';
export const LAPS = 3;
export const TRACK_HALF_WIDTH = 70;

// World size (pixels). The camera follows the player; the whole circuit is
// bigger than one screen so the track has to be learned.
export const WORLD = { w: 2600, h: 1700 };

// Control points of the closed circuit, in world coordinates. The loop runs
// clockwise: a long bottom straight, a fast right sweeper, an S through the
// top, and a tight left hairpin back to the start/finish straight.
export const TRACK_POINTS = [
  [420, 1380],
  [900, 1500],
  [1500, 1520],
  [2080, 1440],
  [2360, 1120],
  [2260, 720],
  [1880, 460],
  [1500, 620],
  [1180, 380],
  [700, 420],
  [380, 780],
  [460, 1120],
];

// Player car and the three rivals. Each rival has its own colour, silhouette
// accent and cruising speed so the field plays differently.
export const PLAYER = {
  name: 'You',
  color: '#ffd23f',
  accent: '#1c1c22',
  number: 7,
  maxSpeed: 560,
  accel: 400,
  brake: 640,
};

export const RIVALS = [
  { name: 'Mara', color: '#e5484d', accent: '#ffffff', number: 12, cruise: 505, offset: -34, wobble: 0.9 },
  { name: 'Kito', color: '#3e8ef7', accent: '#ffffff', number: 23, cruise: 488, offset: 30, wobble: 1.3 },
  { name: 'Iris', color: '#7dd069', accent: '#1c1c22', number: 41, cruise: 470, offset: 0, wobble: 0.7 },
];

// Speed shown on the HUD: world pixels per second mapped to km/h.
export const KMH_PER_PX = 0.34;

// Countdown timing (seconds per light).
export const COUNTDOWN_STEP = 0.9;
