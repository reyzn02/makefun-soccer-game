// The match itself: the clock, the score, kickoffs, goal celebrations, full time, and
// golden-goal extra time, plus the two other modes — a penalty shootout and a training
// kickabout. It owns no drawing and no input; the loop feeds it actions and it returns
// events (goals, the whistle) for the renderer and the crowd to react to.

import {
  BALL, CELEBRATE_SECONDS, GOLDEN_GOAL_CAP_SECONDS,
  KICKOFF_SECONDS, MATCH_SECONDS, PLAYER,
} from './config.js';
import { kickBall, resetBall, shootAtGoal, updateBall } from './ball.js';
import { attackGoalPosts, kickoffSpot, penaltySpot } from './pitch.js';
import { nearestToBall, resetFormation, runToward, tryTackle, updateKeeperDive } from './players.js';
import { bestPassTarget, penaltyAim, penaltyKeeperGuess, updateTeamAI } from './ai.js';

export const MODE_MATCH = 'match';
export const MODE_SHOOTOUT = 'shootout';
export const MODE_TRAINING = 'training';

export const PHASE_TITLE = 'title';
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_CELEBRATE = 'celebrate';
export const PHASE_FULLTIME = 'fulltime';
export const PHASE_SHOOTOUT = 'shootout';

export function createMatch(rng) {
  return {
    rng,
    mode: MODE_MATCH,
    phase: PHASE_TITLE,
    clock: MATCH_SECONDS,
    extraClock: 0,
    goldenGoal: false,
    score: [0, 0],
    kickoffTeam: 0,
    phaseTimer: 0,
    lastGoal: null,
    goalFlash: 0,
    shots: [0, 0],
    passes: [0, 0],
    winner: null,
    shootout: null,
    message: '',
  };
}

/** Begin a match in `mode` from a fresh kickoff. */
export function startMatch(match, teams, ball, mode) {
  match.mode = mode;
  match.score = [0, 0];
  match.clock = MATCH_SECONDS;
  match.extraClock = 0;
  match.goldenGoal = false;
  match.kickoffTeam = 0;
  match.lastGoal = null;
  match.goalFlash = 0;
  match.shots = [0, 0];
  match.passes = [0, 0];
  match.winner = null;
  match.message = '';
  if (mode === MODE_SHOOTOUT) {
    match.phase = PHASE_SHOOTOUT;
    match.shootout = {
      kicks: [], round: 0, turn: 'user', stage: 'aim',
      aimX: 0, aimY: 0, timer: 0, keeperGuess: 0, decided: false,
    };
    setupShootoutKick(match, teams, ball);
    return;
  }
  resetKickoff(match, teams, ball, 0);
}

function resetKickoff(match, teams, ball, kickingTeam) {
  match.kickoffTeam = kickingTeam;
  match.phase = PHASE_KICKOFF;
  match.phaseTimer = KICKOFF_SECONDS;
  resetFormation(teams, kickingTeam);
  const spot = kickoffSpot(kickingTeam);
  resetBall(ball, spot.x, spot.y);
  ball.lastTouch = kickingTeam;
  match.message = match.goldenGoal ? 'GOLDEN GOAL — next goal wins' : 'Kickoff';
}

/**
 * The player on a team currently dribbling: nearest to a slow, low, trappable ball.
 * Only the team that last touched the ball can trap it — a defender wins the ball by
 * tackling, never by standing in the dribble's way and having it stick to him.
 */
export function findOwner(teams, ball) {
  if (ball.noTrap > 0) return null;
  if (ball.z > 46 || Math.hypot(ball.vx, ball.vy) > 380) return null;
  if (ball.lastTouch < 0 || ball.lastTouch > 1) return null;
  let best = null;
  let bestDist = Infinity;
  for (const p of teams[ball.lastTouch].players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestDist) { bestDist = d; best = { player: p, team: ball.lastTouch }; }
  }
  return bestDist < 30 ? best : null;
}

/**
 * One fixed step of the match. `user` carries the human's intent for this step
 * ({ move, sprint, pass, shoot, tackle, click, aim }) or null for the autopilot.
 * Returns an event string: 'goal', 'fulltime', or ''.
 */
export function stepMatch(match, teams, ball, user, dt) {
  teams[0].opponents = teams[1].players;
  teams[1].opponents = teams[0].players;
  match.goalFlash = Math.max(0, match.goalFlash - dt);

  if (match.phase === PHASE_SHOOTOUT) {
    stepShootout(match, teams, ball, user, dt);
    return '';
  }
  if (match.phase === PHASE_FULLTIME || match.phase === PHASE_TITLE) return '';

  if (match.phase === PHASE_KICKOFF) {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) {
      match.phase = PHASE_PLAY;
      match.message = '';
    }
    return '';
  }

  if (match.phase === PHASE_CELEBRATE) {
    match.phaseTimer -= dt;
    updateBall(ball, dt);
    if (match.phaseTimer <= 0) {
      if (match.goldenGoal) return endMatch(match);
      if (match.clock <= 0) return checkFullTime(match, teams, ball);
      resetKickoff(match, teams, ball, 1 - (match.lastGoal ? match.lastGoal.team : 0));
    }
    return '';
  }

  // PHASE_PLAY: clock, control, AI, ball, goals.
  if (match.mode === MODE_MATCH) {
    match.clock -= dt;
    if (match.goldenGoal) match.extraClock += dt;
  }

  const owner = findOwner(teams, ball);
  if (owner) {
    // Dribble: the ball sticks a step ahead of its owner and slows with them.
    const p = owner.player;
    ball.vx *= 0.6;
    ball.vy *= 0.6;
    const tx = p.x + p.dirX * 20;
    const ty = p.y + p.dirY * 20;
    ball.x += (tx - ball.x) * 0.35;
    ball.y += (ty - ball.y) * 0.35;
    ball.lastTouch = owner.team;
  }

  // The user steers Emberfield's nearest player; with no user (the screenshot autopilot)
  // both teams play themselves, so a staged frame is a real match.
  const controlled = owner && owner.team === 0 ? owner.player : nearestToBall(teams, 0, ball);
  if (user) applyUser(match, teams, ball, controlled, owner, user, dt);
  for (let t = 0; t < 2; t += 1) {
    const skip = t === 0 && user ? controlled : null;
    updateTeamAI(teams[t], ball, skip, match.rng, dt);
    executeTeamRequests(match, teams[t], ball);
  }
  // A goalkeeper's dive moves the keeper; the ball can be saved off a body.
  for (const team of teams) {
    for (const p of team.players) {
      if (p.role === 'GK' && p.diving > 0) updateKeeperDive(p, dt);
    }
  }
  saveCheck(teams, ball, match.rng);

  const scored = updateBall(ball, dt);
  if (scored !== -1) return onGoal(match, teams, ball, 1 - scored);

  if (match.mode === MODE_MATCH && match.clock <= 0 && !match.goldenGoal) {
    if (match.score[0] === match.score[1]) {
      match.goldenGoal = true;
      match.message = 'GOLDEN GOAL — next goal wins';
      match.phase = PHASE_KICKOFF;
      match.phaseTimer = KICKOFF_SECONDS;
      resetFormation(teams, 0);
      const spot = kickoffSpot(0);
      resetBall(ball, spot.x, spot.y);
      return '';
    }
    return endMatch(match);
  }
  if (match.goldenGoal && match.extraClock > GOLDEN_GOAL_CAP_SECONDS) return endMatch(match);
  return '';
}

function executeTeamRequests(match, team, ball) {
  if (team.shootRequest) {
    const { player, post } = team.shootRequest;
    team.shootRequest = null;
    if (player.kickTimer > 0) return;
    player.kickTimer = 0.7;
    match.shots[player.team] += 1;
    shootAtGoal(ball, player.team, post, 0.25 + match.rng.range(0, 0.5));
  }
  if (team.passRequest) {
    const { player, target } = team.passRequest;
    team.passRequest = null;
    if (player.kickTimer > 0) return;
    player.kickTimer = 0.5;
    match.passes[player.team] += 1;
    const leadX = target.x + target.vx * 0.25;
    const leadY = target.y + target.vy * 0.25;
    kickBall(ball, leadX, leadY, BALL.passSpeed, 0, player.team);
  }
}

/** A diving or standing keeper blocks a fast ball that hits his body. */
function saveCheck(teams, ball, rng) {
  if (Math.hypot(ball.vx, ball.vy) < 300 || ball.z > 95) return;
  for (const team of teams) {
    const keeper = team.players[0];
    const d = Math.hypot(keeper.x - ball.x, keeper.y - ball.y);
    if (d < 30) {
      const deflect = team.id === 0 ? 1 : -1;
      ball.vx = deflect * Math.abs(ball.vx) * 0.45 + (ball.vx >= 0 ? 60 : -60);
      ball.vy = (ball.y - keeper.y) * 4 + rng.range(-60, 60);
      ball.vz = 180;
      ball.moving = true;
      ball.lastTouch = team.id;
      ball.noTrap = 0.3;
    }
  }
}

function onGoal(match, teams, ball, scorer) {
  match.score[scorer] += 1;
  match.lastGoal = { team: scorer, clock: match.clock };
  match.goalFlash = 1;
  match.phase = PHASE_CELEBRATE;
  match.phaseTimer = CELEBRATE_SECONDS;
  match.message = 'GOAL!';
  return 'goal';
}

function checkFullTime(match, teams, ball) {
  if (match.score[0] === match.score[1] && !match.goldenGoal) {
    match.goldenGoal = true;
    match.extraClock = 0;
    resetKickoff(match, teams, ball, 0);
    match.message = 'GOLDEN GOAL — next goal wins';
    return '';
  }
  return endMatch(match);
}

function endMatch(match) {
  match.phase = PHASE_FULLTIME;
  match.phaseTimer = 0;
  if (match.score[0] > match.score[1]) match.winner = 0;
  else if (match.score[1] > match.score[0]) match.winner = 1;
  else match.winner = -1;
  match.message = 'FULL TIME';
  return 'fulltime';
}

/** The human's intent, applied to the controlled player. */
function applyUser(match, teams, ball, controlled, owner, user, dt) {
  const hasBall = owner !== null && owner.team === 0 && owner.player === controlled;
  if (user.move && (user.move.x !== 0 || user.move.y !== 0)) {
    const tx = controlled.x + user.move.x * 120;
    const ty = controlled.y + user.move.y * 120;
    runToward(controlled, tx, ty, PLAYER.walkSpeed, user.sprint, dt);
  } else {
    runToward(controlled, controlled.x, controlled.y, PLAYER.walkSpeed, false, dt);
  }
  if (user.pass) {
    if (hasBall) userPass(match, teams, ball, controlled, user);
    else tryTackle(controlled, ball, dt);
  }
  if (user.shoot && hasBall) userShoot(match, ball, controlled, user);
  if (user.tackle) tryTackle(controlled, ball, dt);
}

/** Pass toward the best open teammate, or toward the click point. */
export function userPass(match, teams, ball, controlled, user) {
  if (controlled.kickTimer > 0) return false;
  controlled.kickTimer = 0.5;
  match.passes[0] += 1;
  let tx;
  let ty;
  if (user.click) { tx = user.click.x; ty = user.click.y; }
  else {
    const target = bestPassTarget(teams[0], controlled, ball);
    if (target) { tx = target.x + target.vx * 0.25; ty = target.y + target.vy * 0.25; }
    else { tx = ball.x + controlled.dirX * 300; ty = ball.y + controlled.dirY * 300; }
  }
  kickBall(ball, tx, ty, BALL.passSpeed, 0, 0);
  return true;
}

/** Shoot at the attacked goal — at the far post, or at the clicked aim point. */
export function userShoot(match, ball, controlled, user) {
  if (controlled.kickTimer > 0) return false;
  controlled.kickTimer = 0.8;
  match.shots[0] += 1;
  if (user.click) {
    kickBall(ball, user.click.x, user.click.y, BALL.shootSpeed, 0.9, 0);
  } else {
    const posts = attackGoalPosts(0);
    const post = Math.abs(posts[0].y - ball.y) < Math.abs(posts[1].y - ball.y) ? posts[1] : posts[0];
    shootAtGoal(ball, 0, post, 0.9);
  }
  return true;
}

// ---- Penalty shootout -------------------------------------------------------

function setupShootoutKick(match, teams, ball) {
  const s = match.shootout;
  const shootingTeam = s.turn === 'user' ? 0 : 1;
  const defendingTeam = 1 - shootingTeam;
  const takerSpot = penaltySpot(shootingTeam);
  const keeper = teams[defendingTeam].players[0];
  const taker = teams[shootingTeam].players.find((p) => p.role === 'FW');
  for (const team of teams) {
    for (const p of team.players) {
      p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; p.diving = 0;
    }
  }
  taker.x = takerSpot.x; taker.y = takerSpot.y;
  keeper.x = defendingTeam === 0 ? 70 + 10 : 1210 - 10;
  keeper.y = 380;
  resetBall(ball, takerSpot.x, takerSpot.y);
  ball.lastTouch = shootingTeam;
  s.stage = 'aim';
  s.timer = s.turn === 'ai' ? 1.1 : 0;
  s.aimX = takerSpot.x + (shootingTeam === 0 ? 1 : -1) * 165;
  s.aimY = 380;
  match.message = s.turn === 'user' ? 'Your penalty — aim with the mouse, click to shoot'
    : 'Azure Bay penalty — move the keeper!';
}

function stepShootout(match, teams, ball, user, dt) {
  const s = match.shootout;
  if (!s || s.decided) return;
  const shootingTeam = s.turn === 'user' ? 0 : 1;
  const keeper = teams[1 - shootingTeam].players[0];

  if (s.stage === 'aim') {
    if (s.turn === 'user') {
      if (user && user.aim) { s.aimX = user.aim.x; s.aimY = user.aim.y; }
      if (user && (user.shoot || user.click)) takeShootoutShot(match, teams, ball, s);
    } else {
      // The AI taker waits a beat, then shoots at a corner.
      s.timer -= dt;
      if (s.timer <= 0) {
        const aim = penaltyAim(shootingTeam, match.rng);
        s.aimX = aim.x; s.aimY = aim.y;
        s.keeperGuess = penaltyKeeperGuess(match.rng);
        takeShootoutShot(match, teams, ball, s);
      }
    }
    // The user keeper shuffles with the mouse or the arrow keys.
    if (user && user.move) {
      keeper.x = Math.max(70, Math.min(1210, keeper.x + user.move.x * 300 * dt));
      keeper.y = Math.max(302, Math.min(458, keeper.y + user.move.y * 300 * dt));
    }
    return;
  }

  if (s.stage === 'flight') {
    const scored = updateBall(ball, dt);
    saveCheck(teams, ball, match.rng);
    const keeperSave = Math.hypot(keeper.x - ball.x, keeper.y - ball.y) < 26 && ball.z < 60;
    if (scored !== -1 || keeperSave || Math.hypot(ball.vx, ball.vy) < 25) {
      const goal = scored !== -1 && !keeperSave;
      s.kicks.push({ team: shootingTeam, goal });
      if (goal) match.score[shootingTeam] += 1;
      match.goalFlash = goal ? 1 : 0;
      match.lastGoal = goal ? { team: shootingTeam, clock: match.clock } : null;
      match.message = goal ? 'GOAL!' : 'SAVED!';
      s.stage = 'done';
      s.timer = 1.4;
    }
    return;
  }

  if (s.stage === 'done') {
    s.timer -= dt;
    if (s.timer > 0) return;
    const userKicks = s.kicks.filter((k) => k.team === 0).length;
    const aiKicks = s.kicks.filter((k) => k.team === 1).length;
    const roundsDone = Math.max(userKicks, aiKicks);
    if (roundsDone >= 5 && userKicks === aiKicks) {
      if (match.score[0] !== match.score[1]) return finishShootout(match);
      // Sudden death: keep going, one kick each.
    } else if (roundsDone >= 5 && userKicks !== aiKicks) {
      // Let the other side take its kick to complete the round.
    }
    // Early decision: one side cannot be caught with the kicks left.
    const left = 5 - Math.min(userKicks, aiKicks);
    if (roundsDone >= 5 && Math.abs(match.score[0] - match.score[1]) > left) return finishShootout(match);
    s.turn = s.turn === 'user' ? 'ai' : 'user';
    s.round += 1;
    setupShootoutKick(match, teams, ball);
  }
}

function takeShootoutShot(match, teams, ball, s) {
  const shootingTeam = s.turn === 'user' ? 0 : 1;
  const keeper = teams[1 - shootingTeam].players[0];
  s.stage = 'flight';
  match.shots[shootingTeam] += 1;
  // The keeper dives at his guess: the user's own dive is where he stands.
  if (s.turn === 'ai') {
    const dir = s.keeperGuess;
    keeper.y += dir * 60;
    keeper.diving = 0.55;
    keeper.diveX = 0;
    keeper.diveY = dir * 420;
  }
  kickBall(ball, s.aimX, s.aimY, BALL.shootSpeed, 0.55, shootingTeam);
}

function finishShootout(match) {
  const s = match.shootout;
  s.decided = true;
  match.phase = PHASE_FULLTIME;
  match.winner = match.score[0] > match.score[1] ? 0 : match.score[1] > match.score[0] ? 1 : -1;
  match.message = 'FULL TIME';
}
