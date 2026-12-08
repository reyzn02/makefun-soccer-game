// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.

import { FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createBall } from './ball.js';
import { createTeams, nearestToBall } from './players.js';
import { createCrowd, crowdCheer, updateCrowd } from './crowd.js';
import {
  ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_TACKLE,
  createInput,
} from './input.js';
import {
  MODE_MATCH, MODE_SHOOTOUT, MODE_TRAINING,
  PHASE_FULLTIME, PHASE_TITLE,
  createMatch, findOwner, startMatch, stepMatch,
} from './match.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const rng = createRandom(seed);
const teams = createTeams();
const ball = createBall();
const match = createMatch(rng);
const crowd = createCrowd(rng);
const renderer = createRenderer(canvas);

/** The player the renderer rings: Emberfield's ball carrier, else the nearest to the ball. */
function controlledPlayer() {
  const owner = findOwner(teams, ball);
  return owner && owner.team === 0 ? owner.player : nearestToBall(teams, 0, ball);
}

function state() {
  return { teams, ball, match, crowd, controlled: controlledPlayer() };
}

function runShot(name) {
  const scene = stageShot(name, match, teams, ball, crowd);
  let painted = 0;
  function paint() {
    renderer.draw(state(), scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  /** Which mode row a title-screen click landed on, if any. */
  function clickedMode(click) {
    if (!click) return null;
    if (Math.abs(click.x - FIELD.width / 2) > 260) return null;
    if (Math.abs(click.y - 330) < 16) return MODE_MATCH;
    if (Math.abs(click.y - 368) < 16) return MODE_SHOOTOUT;
    if (Math.abs(click.y - 406) < 16) return MODE_TRAINING;
    return null;
  }

  function startMode(mode) {
    startMatch(match, teams, ball, mode);
    screen = SCREEN_PLAY;
    const names = { match: 'Full Match', shootout: 'Penalty Shootout', training: 'Training Kickabout' };
    announce(`${names[mode]}. Emberfield versus Azure Bay.`);
  }

  function endToTitle() {
    match.phase = PHASE_TITLE;
    screen = SCREEN_TITLE;
    announce('Emberfield Cup. Press 1, 2 or 3 to choose a mode.');
  }

  function handleTitle() {
    const digit = input.takeDigit();
    if (digit === '1') startMode(MODE_MATCH);
    else if (digit === '2') startMode(MODE_SHOOTOUT);
    else if (digit === '3') startMode(MODE_TRAINING);
    const click = input.takeClick();
    const mode = clickedMode(click);
    if (mode) startMode(mode);
    input.takeActions();
  }

  function handleOver() {
    const actions = input.takeActions();
    input.takeClick();
    if (actions & ACTION_CONFIRM) endToTitle();
  }

  function handlePlay() {
    const actions = input.takeActions();
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return null;
    }
    const click = input.takeClick();
    const user = {
      move: input.direction(),
      sprint: input.sprinting(),
      pass: Boolean(actions & ACTION_PASS),
      shoot: Boolean(actions & ACTION_SHOOT),
      tackle: Boolean(actions & ACTION_TACKLE),
      click: click && !click.shift ? { x: click.x, y: click.y } : null,
      aim: { x: input.state.mouseX, y: input.state.mouseY },
    };
    if (click && click.shift) user.shoot = true;
    return user;
  }

  function step(user) {
    const event = stepMatch(match, teams, ball, user, STEP);
    if (event === 'goal') {
      crowdCheer(crowd, 1);
      announce(`Goal! Emberfield ${match.score[0]}, Azure Bay ${match.score[1]}.`);
    } else if (event === 'fulltime') {
      screen = SCREEN_OVER;
      announce(`Full time. Emberfield ${match.score[0]}, Azure Bay ${match.score[1]}.`);
    }
    updateCrowd(crowd, STEP);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_TITLE) {
      handleTitle();
    } else if (screen === SCREEN_OVER) {
      handleOver();
    } else if (screen === SCREEN_PAUSED) {
      const actions = input.takeActions();
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      input.takeClick();
    } else {
      while (accumulator >= STEP) {
        const user = handlePlay();
        if (screen !== SCREEN_PLAY) break;
        if (user) step(user);
        accumulator -= STEP;
        if (match.phase === PHASE_FULLTIME) break;
      }
    }
    renderer.draw(state(), screen, 0);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfield Cup. Press 1, 2 or 3 to choose a mode.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
