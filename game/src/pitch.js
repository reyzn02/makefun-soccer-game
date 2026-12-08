// Pitch geometry: where the lines, boxes and goals are, and the questions every other
// module asks about them — is a point on the grass, has the ball crossed a goal line,
// where does a goalkeeper stand. No drawing here, only numbers.

import {
  PITCH, PITCH_CX, PITCH_CY, GOAL,
  GOAL_LEFT_X, GOAL_RIGHT_X, GOAL_TOP, GOAL_BOTTOM,
} from './config.js';

export const BOX_DEPTH = 150;
export const BOX_HALF = 190;
export const SIX_YARD_DEPTH = 62;
export const SIX_YARD_HALF = 105;

/** True when (x, y) is inside the grass (goals included, so the ball can enter the net). */
export function onPitch(x, y) {
  return x >= PITCH.x - GOAL.depth && x <= PITCH.x + PITCH.width + GOAL.depth
    && y >= PITCH.y && y <= PITCH.y + PITCH.height;
}

/** Clamp a player's feet back onto the grass (players never enter the net). */
export function clampPlayer(x, y) {
  return {
    x: Math.min(PITCH.x + PITCH.width - 4, Math.max(PITCH.x + 4, x)),
    y: Math.min(PITCH.y + PITCH.height - 4, Math.max(PITCH.y + 4, y)),
  };
}

/**
 * Which goal, if any, the ball has crossed: the ball must be fully past the goal line and
 * inside the mouth. Returns 0 when it entered Emberfield's goal (Azure Bay scores),
 * 1 when it entered Azure Bay's goal, and -1 when it has not crossed.
 */
export function crossedGoalLine(ball) {
  if (ball.y < GOAL_TOP || ball.y > GOAL_BOTTOM) return -1;
  if (ball.x < GOAL_LEFT_X - 2) return 0;
  if (ball.x > GOAL_RIGHT_X + 2) return 1;
  return -1;
}

/** The centre of a team's own goal mouth, where its goalkeeper anchors. */
export function ownGoalCentre(team) {
  return team === 0
    ? { x: GOAL_LEFT_X, y: PITCH_CY }
    : { x: GOAL_RIGHT_X, y: PITCH_CY };
}

/** The centre of the goal a team attacks. */
export function attackGoalCentre(team) {
  return team === 0
    ? { x: GOAL_RIGHT_X, y: PITCH_CY }
    : { x: GOAL_LEFT_X, y: PITCH_CY };
}

/** The two goalposts of a team's attacked goal, for aiming a shot either side of the keeper. */
export function attackGoalPosts(team) {
  const x = team === 0 ? GOAL_RIGHT_X : GOAL_LEFT_X;
  return [{ x, y: GOAL_TOP + 14 }, { x, y: GOAL_BOTTOM - 14 }];
}

/** A spot on the halfway line for a kickoff, on the side of the team taking it. */
export function kickoffSpot(team) {
  return { x: PITCH_CX + (team === 0 ? -26 : 26), y: PITCH_CY };
}

/** The penalty spot in front of the goal a team attacks (shootout and spot kicks). */
export function penaltySpot(team) {
  const x = team === 0 ? GOAL_RIGHT_X - 165 : GOAL_LEFT_X + 165;
  return { x, y: PITCH_CY };
}
