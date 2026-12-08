// The ball: position on the grass plus a height, so a pass travels flat along the ground
// and a shot rises, hangs, and drops. Ground friction slows a rolling ball; a ball in the
// air keeps its speed until gravity brings it down and it bounces.

import { BALL, PITCH } from './config.js';
import { crossedGoalLine, onPitch } from './pitch.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2,
    z: 0, vx: 0, vy: 0, vz: 0,
    lastTouch: -1, moving: false,
    /** Seconds during which nobody can trap the ball (after a tackle or a save). */
    noTrap: 0,
  };
}

export function resetBall(ball, x, y) {
  ball.x = x; ball.y = y; ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0;
  ball.lastTouch = -1; ball.moving = false;
  ball.noTrap = 0;
}

/**
 * Kick the ball toward (tx, ty) at `speed`, optionally lifting it: a pass stays flat
 * (lift 0) while a shot rises (lift 1 gives the chip that clears a sliding tackle and
 * dips under the bar). Returns nothing; the caller owns the cooldown.
 */
export function kickBall(ball, tx, ty, speed, lift, team) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  const v = Math.min(speed, BALL.maxSpeed);
  ball.vx = (dx / dist) * v;
  ball.vy = (dy / dist) * v;
  ball.vz = lift > 0 ? 240 + lift * 320 : 0;
  ball.lastTouch = team;
  ball.moving = true;
}

/** A shot at the goal a team attacks, aimed a little inside the nearer post. */
export function shootAtGoal(ball, team, post, lift) {
  kickBall(ball, post.x, post.y, BALL.shootSpeed, lift, team);
}

/**
 * Advance the ball one fixed step. Returns the team whose goal it entered this step,
 * or -1. The ball bounces off the touchlines and the goal frame, and off the back of
 * the net once it is in.
 */
export function updateBall(ball, dt) {
  ball.noTrap = Math.max(0, ball.noTrap - dt);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = -ball.vz * BALL.bounce;
      if (Math.abs(ball.vz) < 90) ball.vz = 0;
    }
  }
  const friction = ball.z > 0 ? BALL.airFriction : BALL.friction;
  ball.vx *= friction;
  ball.vy *= friction;
  if (Math.hypot(ball.vx, ball.vy) < 8) { ball.vx = 0; ball.vy = 0; }
  ball.moving = Math.hypot(ball.vx, ball.vy) > 20 || ball.z > 0;

  const scored = crossedGoalLine(ball);
  if (scored !== -1) return scored;

  // Touchlines and the goal frame bounce the ball back; the net's back wall stops it.
  const left = PITCH.x, right = PITCH.x + PITCH.width;
  const top = PITCH.y, bottom = PITCH.y + PITCH.height;
  const inMouth = ball.y > PITCH.y + PITCH.height / 2 - 78 && ball.y < PITCH.y + PITCH.height / 2 + 78;
  if (!inMouth) {
    if (ball.x < left) { ball.x = left; ball.vx = Math.abs(ball.vx) * 0.6; }
    if (ball.x > right) { ball.x = right; ball.vx = -Math.abs(ball.vx) * 0.6; }
  } else {
    if (ball.x < left - 24) { ball.x = left - 24; ball.vx = Math.abs(ball.vx) * 0.25; }
    if (ball.x > right + 24) { ball.x = right + 24; ball.vx = -Math.abs(ball.vx) * 0.25; }
  }
  if (ball.y < top) { ball.y = top; ball.vy = Math.abs(ball.vy) * 0.6; }
  if (ball.y > bottom) { ball.y = bottom; ball.vy = -Math.abs(ball.vy) * 0.6; }
  if (!onPitch(ball.x, ball.y)) { ball.vx *= 0.5; ball.vy *= 0.5; }
  return -1;
}

/** True when the ball is close enough, and low enough, for a player to touch it. */
export function ballReachable(ball, x, y, reach) {
  return ball.z < 46 && Math.hypot(ball.x - x, ball.y - y) < reach;
}
