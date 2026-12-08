// The brains: what every player without the ball does, and what the player with it
// does when nobody is steering. Teammates spread out to offer a pass, opponents press
// the carrier and mark the nearest threat, goalkeepers hold the line between ball and
// goal and dive when a shot is coming. The same module also steers both teams for the
// screenshot autopilot, so a staged frame is a real game playing itself.

import { BALL, PLAYER, PITCH_CY } from './config.js';
import {
  attackGoalCentre, attackGoalPosts, ownGoalCentre, penaltySpot,
} from './pitch.js';
import { ballReachable } from './ball.js';
import { driftTo, diveKeeper, runToward, tryTackle } from './players.js';

const SHOOT_RANGE = 300;
const PASS_LEAD = 0.35;

/** Pick the best teammate to receive a pass: open, ahead of the carrier, in range. */
export function bestPassTarget(team, carrier, ball) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of team.players) {
    if (p === carrier) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d > PLAYER.passRange) continue;
    const ahead = (p.x - ball.x) * (team.id === 0 ? 1 : -1);
    let score = ahead * 0.8 - d * 0.4;
    // Prefer a teammate with space: penalise each nearby opponent.
    for (const opp of team.opponents) {
      const od = Math.hypot(opp.x - p.x, opp.y - p.y);
      if (od < 90) score -= (90 - od) * 0.5;
    }
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

/**
 * What the ball carrier does on its own: dribble toward goal, pass when a teammate is
 * open and the lane is crowded, shoot when close enough to threaten. Returns
 * { pass: player|null, shoot: boolean, move: {x, y} } for the caller to execute.
 */
export function carrierDecision(team, carrier, ball, rng) {
  const goal = attackGoalCentre(team.id);
  const distGoal = Math.hypot(goal.x - ball.x, goal.y - ball.y);
  const posts = attackGoalPosts(team.id);
  const nearestPost = Math.abs(posts[0].y - ball.y) < Math.abs(posts[1].y - ball.y) ? posts[0] : posts[1];
  let pressure = 0;
  for (const opp of team.opponents) {
    const d = Math.hypot(opp.x - ball.x, opp.y - ball.y);
    if (d < 80) pressure += 1;
  }
  const target = bestPassTarget(team, carrier, ball);
  // This decision is only asked once the carrier's setup delay has run out (see
  // updateTeamAI), so the chance here is per decision, not per frame.
  if (distGoal < SHOOT_RANGE && (pressure > 0 || rng.chance(0.5))) {
    return { pass: null, shoot: true, post: nearestPost, move: { x: goal.x, y: goal.y } };
  }
  if (target && (pressure > 0 || rng.chance(0.12))) {
    return { pass: target, shoot: false, move: { x: goal.x, y: goal.y } };
  }
  return { pass: null, shoot: false, move: { x: goal.x, y: goal.y } };
}

/** Where a player without the ball should be: hold shape, shifted toward the play. */
export function supportSpot(player, ball) {
  const teamDir = player.team === 0 ? 1 : -1;
  const shift = (ball.x - (player.team === 0 ? 70 : 1210)) * 0.12 * teamDir;
  const tx = player.homeX + shift * 0.6 + teamDir * 30;
  const ty = player.homeY + (ball.y - PITCH_CY) * 0.18;
  return { x: tx, y: ty };
}

/**
 * One AI step for a whole team. `controlled` is the player the user steers (skipped here);
 * every other player moves, presses, tackles or shoots by the rules above. `team.opponents`
 * must be set to the other team's players before calling.
 */
export function updateTeamAI(team, ball, controlled, rng, dt) {
  const carrier = ball.lastTouch === team.id
    ? team.players.reduce((best, p) => {
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      return d < best.d ? { p, d } : best;
    }, { p: null, d: Infinity }).p
    : null;
  const hasBall = carrier !== null && ballReachable(ball, carrier.x, carrier.y, 26);

  for (const p of team.players) {
    if (p === controlled) continue;
    p.kickTimer = Math.max(0, p.kickTimer - dt);
    if (p.role === 'GK') {
      updateKeeperAI(p, team, ball, dt);
      continue;
    }
    if (hasBall && p === carrier) {
      // The carrier sizes up the shot: a setup delay runs out before any decision is
      // taken, so attacks build instead of shooting the instant they are in range.
      p.aiShootDelay = Math.max(0, (p.aiShootDelay ?? 0) - dt);
      const distGoal = Math.hypot(attackGoalCentre(team.id).x - ball.x, attackGoalCentre(team.id).y - ball.y);
      if (p.aiShootDelay > 0) {
        runToward(p, attackGoalCentre(team.id).x, attackGoalCentre(team.id).y, PLAYER.walkSpeed, false, dt);
        continue;
      }
      const decision = carrierDecision(team, p, ball, rng);
      if (decision.shoot && p.kickTimer <= 0) {
        team.shootRequest = { player: p, post: decision.post };
        p.aiShootDelay = rng.range(0.8, 1.6);
      } else if (decision.pass && p.kickTimer <= 0) {
        team.passRequest = { player: p, target: decision.pass };
        p.aiShootDelay = rng.range(0.5, 1.0);
      } else if (distGoal < SHOOT_RANGE) {
        // Close in, decide quickly; further out, take a touch and look up.
        p.aiShootDelay = distGoal < 140 ? rng.range(0.1, 0.35) : rng.range(0.3, 0.8);
      }
      runToward(p, decision.move.x, decision.move.y, PLAYER.walkSpeed, false, dt);
      continue;
    }
    if (!hasBall && ball.lastTouch !== team.id) {
      // Defending: the nearest outfield player presses the carrier, the rest mark up.
      const dist = Math.hypot(p.x - ball.x, p.y - ball.y);
      const nearest = team.players
        .filter((q) => q.role !== 'GK' && q !== controlled)
        .reduce((best, q) => (Math.hypot(q.x - ball.x, q.y - ball.y) < Math.hypot(best.x - ball.x, best.y - ball.y) ? q : best));
      if (p === nearest) {
        runToward(p, ball.x, ball.y, PLAYER.walkSpeed * 1.06, dist > 120, dt);
        if (dist < PLAYER.tackleRange + 6) tryTackle(p, ball, dt);
      } else {
        const spot = supportSpot(p, ball);
        driftTo(p, spot.x, spot.y, dt);
      }
      continue;
    }
    const spot = supportSpot(p, ball);
    driftTo(p, spot.x, spot.y, dt);
  }
}

/** Goalkeeper: hold the line, shuffle with the ball, dive at a shot on target. */
export function updateKeeperAI(keeper, team, ball, dt) {
  const goal = ownGoalCentre(team.id);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const distGoal = Math.hypot(ball.x - goal.x, ball.y - goal.y);
  // A dribbler walking the ball in gets rushed: the keeper comes out and tackles.
  if (ball.lastTouch !== team.id && ballSpeed < 380 && ball.z < 46 && distGoal < 130 && keeper.diving <= 0) {
    runToward(keeper, ball.x, ball.y, PLAYER.walkSpeed * 1.15, true, dt);
    if (Math.hypot(keeper.x - ball.x, keeper.y - ball.y) < PLAYER.tackleRange + 6) {
      tryTackle(keeper, ball, dt);
    }
    return;
  }
  const ballComing = ball.lastTouch !== team.id && ballSpeed > 420;
  const towardGoal = ballComing
    && ((team.id === 0 && ball.vx < 0) || (team.id === 1 && ball.vx > 0));
  if (towardGoal && keeper.diving <= 0) {
    const t = (goal.x - ball.x) / (ball.vx || 1);
    const crossY = ball.y + ball.vy * t;
    if (t > 0 && t < 1.2 && Math.abs(crossY - PITCH_CY) < 150) {
      // Dive at the line where the ball will cross, not at the ball itself.
      diveKeeper(keeper, goal.x, crossY);
      return;
    }
  }
  // Shuffle along the goal line, a step out when the ball is near — never far off it.
  const depth = 12 + Math.min(16, distGoal * 0.05);
  const dir = team.id === 0 ? 1 : -1;
  const tx = goal.x + dir * depth;
  const ty = goal.y + (ball.y - goal.y) * 0.42;
  runToward(keeper, tx, ty, PLAYER.walkSpeed * 0.8, false, dt);
}

/**
 * The screenshot autopilot: both teams play themselves, so ?shot=play and ?shot=goal
 * are frames of a real match. The controlled side is steered exactly like a human
 * would steer it — chase the ball, pass when pressed, shoot when close.
 */
export function autopilotTeam(team, ball, rng, dt) {
  team.opponents = team.opponents || [];
  updateTeamAI(team, ball, null, rng, dt);
}

/** A penalty taker picks a corner; the keeper guesses one. Both use the seeded rng. */
export function penaltyAim(team, rng) {
  const posts = attackGoalPosts(team);
  const post = rng.chance(0.5) ? posts[0] : posts[1];
  return { x: post.x, y: post.y + rng.range(-8, 8) };
}

export function penaltyKeeperGuess(rng) {
  return rng.chance(0.5) ? -1 : 1;
}

/** Where a shootout taker stands, and where the defending keeper waits. */
export function penaltySetup(team) {
  return { taker: penaltySpot(team), keeper: ownGoalCentre(team === 0 ? 1 : 0) };
}
