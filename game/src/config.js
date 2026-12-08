// Emberfield Cup: every tuning number, colour and piece of pitch geometry in one place.
// The play area is a fixed 1280x720 logical field; the renderer scales it to the window,
// so no rule below depends on the screen size. Teams are original: Emberfield (ember orange,
// attacks right) vs Azure Bay (teal blue, attacks left).

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts 3 minutes on the clock; golden-goal extra time decides a draw. */
export const MATCH_SECONDS = 180;
export const GOLDEN_GOAL_CAP_SECONDS = 120;

/** Seconds a goal celebration holds the game before the next kickoff. */
export const CELEBRATE_SECONDS = 2.6;
/** Seconds the kickoff countdown shows before play resumes. */
export const KICKOFF_SECONDS = 1.2;

// Pitch geometry: the grass sits between two stands, with the scoreboard bar above it.
export const PITCH = {
  x: 70, y: 108, width: 1140, height: 540,
};
export const GOAL = {
  depth: 26, mouthHalf: 78, post: 5,
};
// Derived pitch landmarks, computed once here so every module agrees on them.
export const PITCH_CX = PITCH.x + PITCH.width / 2;
export const PITCH_CY = PITCH.y + PITCH.height / 2;
export const GOAL_LEFT_X = PITCH.x;
export const GOAL_RIGHT_X = PITCH.x + PITCH.width;
export const GOAL_TOP = PITCH_CY - GOAL.mouthHalf;
export const GOAL_BOTTOM = PITCH_CY + GOAL.mouthHalf;

export const PLAYER = {
  radius: 15,
  walkSpeed: 235,
  sprintSpeed: 330,
  accel: 1500,
  friction: 0.86,
  staminaMax: 100,
  staminaSprintDrain: 26,
  staminaRecover: 15,
  staminaTackleCost: 12,
  tackleRange: 34,
  tackleCooldown: 0.9,
  passRange: 460,
};

export const BALL = {
  radius: 9,
  friction: 0.985,
  airFriction: 0.995,
  gravity: 1500,
  bounce: 0.55,
  passSpeed: 620,
  shootSpeed: 880,
  maxSpeed: 1050,
};

export const TEAMS = [
  {
    id: 0, name: 'Emberfield', short: 'EMB', attack: 1,
    kit: '#ff6b35', kitDark: '#c24a1d', trim: '#ffd166', socks: '#7a2d12',
  },
  {
    id: 1, name: 'Azure Bay', short: 'AZR', attack: -1,
    kit: '#1fb6c9', kitDark: '#0e7d8c', trim: '#eafcff', socks: '#0a4d57',
  },
];

// 6v6: one goalkeeper, two defenders, two midfielders, one striker per side.
// Spots are fractions of the pitch, measured from the team's own goal line.
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5, number: 1 },
  { role: 'DF', x: 0.22, y: 0.28, number: 2 },
  { role: 'DF', x: 0.22, y: 0.72, number: 3 },
  { role: 'MF', x: 0.45, y: 0.32, number: 7 },
  { role: 'MF', x: 0.45, y: 0.68, number: 8 },
  { role: 'FW', x: 0.66, y: 0.5, number: 9 },
];

export const PALETTE = {
  grassA: '#3f9e4d', grassB: '#379245',
  line: 'rgba(255,255,255,0.92)',
  stand: '#232a3d', standSeat: '#2e3852',
  board: '#101527', boardText: '#f5f7fa', boardMuted: '#9aa5bd',
  ball: '#f8fafc', ballPanel: '#1f2937',
  text: '#f5f7fa', muted: '#c3cbdb',
  banner: '#ffd166', bannerText: '#241a04',
  shadow: 'rgba(0,0,0,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'emberfield-cup.best';
