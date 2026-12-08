// The crowd in the stands: rows of supporters in the two teams' colours who bounce,
// wave and roar when the ball crosses the line. Excitement rises on a goal or a shot
// and settles back down; the renderer asks how high each seat is jumping right now.

import { FIELD, PITCH } from './config.js';

const ROWS_TOP = 2;
const ROWS_BOTTOM = 2;
const SEAT_GAP_X = 26;
const SEAT_GAP_Y = 22;

/** The colours the crowd wears: ember orange, azure teal, and neutrals between them. */
const SHIRTS = ['#ff6b35', '#ff6b35', '#1fb6c9', '#1fb6c9', '#f5f7fa', '#ffd166', '#e8b4b8', '#9fb3d1'];

export function createCrowd(rng) {
  const seats = [];
  const topY0 = 62;
  const bottomY0 = PITCH.y + PITCH.height + 8;
  for (let row = 0; row < ROWS_TOP; row += 1) {
    for (let x = 30; x < FIELD.width - 20; x += SEAT_GAP_X) {
      seats.push({ x: x + rng.range(-4, 4), y: topY0 + row * SEAT_GAP_Y, shirt: SHIRTS[Math.floor(rng.next() * SHIRTS.length)], phase: rng.next() * Math.PI * 2 });
    }
  }
  for (let row = 0; row < ROWS_BOTTOM; row += 1) {
    for (let x = 30; x < FIELD.width - 20; x += SEAT_GAP_X) {
      seats.push({ x: x + rng.range(-4, 4), y: bottomY0 + row * SEAT_GAP_Y, shirt: SHIRTS[Math.floor(rng.next() * SHIRTS.length)], phase: rng.next() * Math.PI * 2 });
    }
  }
  return { seats, excitement: 0, time: 0 };
}

/** A goal sets the stands alight; a shot on target lifts them halfway. */
export function crowdCheer(crowd, amount) {
  crowd.excitement = Math.min(1, crowd.excitement + amount);
}

export function updateCrowd(crowd, dt) {
  crowd.time += dt;
  crowd.excitement = Math.max(0, crowd.excitement - dt * 0.25);
}

/** How far a seat's supporter jumps right now, in pixels. */
export function seatJump(seat, crowd) {
  if (crowd.excitement <= 0.02) return 0;
  const wave = Math.sin(crowd.time * 9 + seat.phase + seat.x * 0.012);
  return Math.max(0, wave) * 14 * crowd.excitement;
}

/** The stand's murmur, for the status line: quiet, rising, or roaring. */
export function crowdMood(crowd) {
  if (crowd.excitement > 0.7) return 'roaring';
  if (crowd.excitement > 0.3) return 'cheering';
  if (crowd.excitement > 0.05) return 'murmuring';
  return 'quiet';
}
