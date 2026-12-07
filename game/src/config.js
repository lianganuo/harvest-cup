// Harvest Cup — shared tuning: pitch, teams, match rules and controls.
// One job: every number the rest of the game agrees on lives here.

export const CANVAS_W = 1142;
export const CANVAS_H = 772;

// The pitch sits inside a ring of stands; the scoreboard hangs above it.
export const PITCH = { x: 96, y: 108, w: 950, h: 564 };
export const GOAL_DEPTH = 34;
export const GOAL_HALF = 78; // goal-mouth half height, in pixels

export const MATCH_SECONDS = 120;
export const TEAM_SIZE = 6;

export const TEAMS = {
  gold: {
    key: 'gold',
    name: 'Harvest Gold',
    short: 'HAR',
    shirt: '#f2b705',
    trim: '#7c4a03',
    socks: '#7c4a03',
    attack: 1, // attacks the right-hand goal
  },
  teal: {
    key: 'teal',
    name: 'Riverbank Teal',
    short: 'RIV',
    shirt: '#0ea5a5',
    trim: '#083f4a',
    socks: '#083f4a',
    attack: -1, // attacks the left-hand goal
  },
};

// Formation spots, in "attacking right" coordinates: x 0..1 from own goal,
// y 0..1 across the pitch. The teal side mirrors them.
export const FORMATION = [
  { role: 'GK', num: 1, x: 0.045, y: 0.5 },
  { role: 'DF', num: 2, x: 0.27, y: 0.2 },
  { role: 'DF', num: 3, x: 0.27, y: 0.8 },
  { role: 'MF', num: 4, x: 0.52, y: 0.24 },
  { role: 'MF', num: 5, x: 0.52, y: 0.76 },
  { role: 'FW', num: 9, x: 0.74, y: 0.5 },
];

export const PLAYER_R = 13;
export const BALL_R = 7;

// Movement, in pixels per second.
export const WALK_SPEED = 168;
export const SPRINT_SPEED = 242;
export const GK_SPEED = 185;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 34; // per second while sprinting
export const STAMINA_REST = 20; // per second while not sprinting

// Ball behaviour.
export const BALL_FRICTION = 0.9; // velocity kept per second while rolling
export const PASS_SPEED = 430;
export const SHOT_SPEED_MIN = 480;
export const SHOT_SPEED_MAX = 720;
export const SHOT_RISE = 200; // vertical speed that makes a shot climb
export const DRIBBLE_AHEAD = 16; // ball sits this far ahead of its carrier

// How long each phase lasts, in seconds.
export const PHASE = {
  kickoff: 1.1,
  goal: 2.8,
  end: 9999,
};

export const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pass: ['KeyJ'],
  shoot: ['KeyK', 'Space'],
  restart: ['KeyR'],
};

export const HINT =
  'WASD move · Shift sprint · J pass · K shoot · click aim · R restart';
