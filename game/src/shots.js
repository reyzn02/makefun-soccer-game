// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh match for a fixed number of steps, both teams steered by the same
// AI that plays the live game, so the frame is what a real match looks like and the same
// seed always gives the same frame.

import { MATCH_SECONDS, STEP } from './config.js';
import { PHASE_FULLTIME, startMatch, stepMatch } from './match.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { crowdCheer } from './crowd.js';

const PLAY_SECONDS = 38;
const SIM_LIMIT_SECONDS = MATCH_SECONDS + 150;

/**
 * Drive both teams by AI for `seconds` of match time. Returns the event of the last
 * step ('goal', 'fulltime', or '').
 */
function drive(match, teams, ball, crowd, seconds) {
  let event = '';
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    event = stepMatch(match, teams, ball, null, STEP);
    if (event === 'goal') crowdCheer(crowd, 1);
    if (event === 'fulltime') break;
  }
  return event;
}

/**
 * Set the match to the named scene (start, play, goal or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, match, teams, ball, crowd) {
  if (name === 'play') {
    startMatch(match, teams, ball, 'match');
    drive(match, teams, ball, crowd, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    startMatch(match, teams, ball, 'match');
    // Play forward until someone scores; the celebration is frozen mid-burst.
    let event = '';
    for (let t = 0; t < SIM_LIMIT_SECONDS; t += STEP) {
      event = stepMatch(match, teams, ball, null, STEP);
      if (event === 'goal') break;
      if (event === 'fulltime') break;
    }
    if (match.phase !== 'celebrate') {
      // No goal came in open play: stage one from a rising shot instead — the ball is
      // placed crossing the line, and the crowd still roars.
      forceGoalScene(match, ball, crowd);
    }
    crowdCheer(crowd, 1);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    startMatch(match, teams, ball, 'match');
    drive(match, teams, ball, crowd, SIM_LIMIT_SECONDS);
    return { screen: match.phase === PHASE_FULLTIME ? SCREEN_OVER : SCREEN_PLAY };
  }
  // start: a fresh kickoff under the title screen.
  startMatch(match, teams, ball, 'match');
  return { screen: SCREEN_TITLE };
}

/** A guaranteed goal scene: a rising shot placed just over the line, mid-celebration. */
function forceGoalScene(match, ball, crowd) {
  const scorer = 0;
  match.score[scorer] += 1;
  match.lastGoal = { team: scorer, clock: match.clock };
  match.goalFlash = 1;
  match.phase = 'celebrate';
  match.phaseTimer = 2.2;
  match.message = 'GOAL!';
  ball.x = 1210 + 14;
  ball.y = 356;
  ball.z = 26;
  ball.vx = 120;
  ball.vy = -30;
  ball.vz = 60;
  ball.lastTouch = scorer;
  ball.moving = true;
  crowdCheer(crowd, 1);
}
