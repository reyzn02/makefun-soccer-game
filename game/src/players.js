// The twelve players: where they stand at kickoff, how they run, and what sprinting costs
// them. A player has a home spot from the formation, a stamina bar that sprinting drains
// and rest refills, and a tackle that can win the ball back. The user controls one player
// at a time — the one nearest the ball on Emberfield — and the game switches control to
// the next nearest when the ball changes hands.

import { FORMATION, PITCH, PITCH_CX, PITCH_CY, PLAYER, TEAMS } from './config.js';
import { clampPlayer } from './pitch.js';
import { ballReachable } from './ball.js';

export function createTeams() {
  const teams = [];
  for (let t = 0; t < 2; t += 1) {
    const players = FORMATION.map((spot, i) => {
      const fx = spot.x;
      const x = PITCH.x + (TEAMS[t].attack === 1 ? fx : 1 - fx) * PITCH.width;
      const y = PITCH.y + spot.y * PITCH.height;
      return {
        team: t, index: i, role: spot.role, number: spot.number,
        x, y, homeX: x, homeY: y,
        vx: 0, vy: 0, dirX: TEAMS[t].attack, dirY: 0,
        stamina: PLAYER.staminaMax, tackleTimer: 0, kickTimer: 0,
        diving: 0, diveX: 0, diveY: 0,
      };
    });
    teams.push({ id: t, players });
  }
  return teams;
}

/** Put both teams back in formation for a kickoff (the taking team's striker on the ball). */
export function resetFormation(teams, kickingTeam) {
  for (const team of teams) {
    for (const p of team.players) {
      p.x = p.homeX; p.y = p.homeY;
      p.vx = 0; p.vy = 0; p.tackleTimer = 0; p.kickTimer = 0; p.diving = 0;
      p.dirX = TEAMS[p.team].attack; p.dirY = 0;
    }
  }
  const striker = teams[kickingTeam].players.find((p) => p.role === 'FW');
  striker.x = PITCH_CX + (kickingTeam === 0 ? -22 : 22);
  striker.y = PITCH_CY;
}

/** The player on `team` nearest the ball — the one the user controls, or the presser. */
export function nearestToBall(teams, team, ball) {
  let best = null;
  let bestDist = Infinity;
  for (const p of teams[team].players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestDist) { bestDist = d; best = p; }
  }
  return best;
}

/**
 * Run one player toward (tx, ty) at up to `speed`, with acceleration and grass friction.
 * Sprinting spends stamina; walking or standing still refills it. Returns the speed used.
 */
export function runToward(player, tx, ty, speed, sprint, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  let top = speed;
  if (sprint && player.stamina > 1) {
    top = PLAYER.sprintSpeed;
    player.stamina = Math.max(0, player.stamina - PLAYER.staminaSprintDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRecover * dt);
  }
  if (dist > 4) {
    const want = Math.min(top, dist / dt);
    player.vx += ((dx / dist) * want - player.vx) * Math.min(1, PLAYER.accel * dt / want + 0.35);
    player.vy += ((dy / dist) * want - player.vy) * Math.min(1, PLAYER.accel * dt / want + 0.35);
  } else {
    player.vx *= PLAYER.friction;
    player.vy *= PLAYER.friction;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const clamped = clampPlayer(player.x, player.y);
  player.x = clamped.x; player.y = clamped.y;
  if (Math.hypot(player.vx, player.vy) > 12) {
    player.dirX = player.vx / Math.hypot(player.vx, player.vy);
    player.dirY = player.vy / Math.hypot(player.vx, player.vy);
  }
  return top;
}

/** Ease a player back toward a spot without sprinting (used for holding shape off the ball). */
export function driftTo(player, tx, ty, dt) {
  return runToward(player, tx, ty, PLAYER.walkSpeed * 0.62, false, dt);
}

/**
 * A tackle: the player lunges at the ball for a moment. When it connects, the ball pops
 * loose up the field — toward the tackler's attack, never into his own goal — and the
 * tackler's team owns the loose ball until someone else touches it.
 */
export function tryTackle(player, ball, dt) {
  player.tackleTimer = Math.max(0, player.tackleTimer - dt);
  if (player.tackleTimer > 0) return false;
  if (!ballReachable(ball, player.x, player.y, PLAYER.tackleRange)) return false;
  player.tackleTimer = PLAYER.tackleCooldown;
  player.stamina = Math.max(0, player.stamina - PLAYER.staminaTackleCost);
  const d = Math.hypot(ball.x - player.x, ball.y - player.y) || 1;
  const upField = player.team === 0 ? 1 : -1;
  ball.vx = upField * 280;
  ball.vy = ((ball.y - player.y) / d) * 180 + player.dirY * 60;
  ball.vz = 60;
  ball.lastTouch = player.team;
  ball.moving = true;
  // The ball is free for a moment: nobody traps it instantly, so the tackle wins it.
  ball.noTrap = 0.35;
  return true;
}

/** A goalkeeper's dive: fling toward (tx, ty) for a short burst, then recover. */
export function diveKeeper(keeper, tx, ty) {
  if (keeper.diving > 0) return;
  keeper.diving = 0.55;
  keeper.diveX = tx - keeper.x;
  keeper.diveY = ty - keeper.y;
  const d = Math.hypot(keeper.diveX, keeper.diveY) || 1;
  keeper.diveX = (keeper.diveX / d) * 520;
  keeper.diveY = (keeper.diveY / d) * 520;
}

export function updateKeeperDive(keeper, dt) {
  if (keeper.diving <= 0) return;
  keeper.diving -= dt;
  keeper.x += keeper.diveX * dt;
  keeper.y += keeper.diveY * dt;
  const clamped = clampPlayer(keeper.x, keeper.y);
  keeper.x = clamped.x; keeper.y = clamped.y;
  if (keeper.diving <= 0) { keeper.diveX = 0; keeper.diveY = 0; }
}
