// The painter: stands and crowd, the marked pitch, the two goals, the twelve players,
// the ball with its shadow, the scoreboard and clock, and the banners and overlays for
// kickoff, goals, full time and the title screen. It draws only what the match says is
// there, so a screenshot is always a true frame of the game.

import {
  FIELD, GOAL, GOAL_BOTTOM, GOAL_LEFT_X, GOAL_RIGHT_X, GOAL_TOP,
  PALETTE, PITCH, PITCH_CX, PITCH_CY, PLAYER, TEAMS,
} from './config.js';
import { BOX_DEPTH, BOX_HALF, SIX_YARD_DEPTH, SIX_YARD_HALF } from './pitch.js';
import { crowdMood, seatJump } from './crowd.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const BOARD_H = 56;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  function resize() {
    const w = canvas.clientWidth || FIELD.width;
    const h = canvas.clientHeight || FIELD.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  function frame() {
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    return scale;
  }

  function drawStands(crowd) {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, BOARD_H, FIELD.width, PITCH.y - BOARD_H);
    ctx.fillRect(0, PITCH.y + PITCH.height, FIELD.width, FIELD.height - (PITCH.y + PITCH.height));
    for (const seat of crowd.seats) {
      const jump = seatJump(seat, crowd);
      ctx.fillStyle = seat.shirt;
      ctx.beginPath();
      ctx.arc(seat.x, seat.y - jump, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(seat.x - 4, seat.y - jump + 5, 8, 3);
    }
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line, centre circle and spot.
    ctx.beginPath();
    ctx.moveTo(PITCH_CX, PITCH.y);
    ctx.lineTo(PITCH_CX, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, penalty spots and arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * BOX_DEPTH), PITCH_CY - BOX_HALF, BOX_DEPTH, BOX_HALF * 2);
      ctx.strokeRect(Math.min(gx, gx + dir * SIX_YARD_DEPTH), PITCH_CY - SIX_YARD_HALF, SIX_YARD_DEPTH, SIX_YARD_HALF * 2);
      ctx.beginPath();
      ctx.arc(gx + dir * BOX_DEPTH, PITCH_CY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 165, PITCH_CY, 62, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        ctx.beginPath();
        ctx.arc(gx, cy, 18, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const gx = side === 0 ? GOAL_LEFT_X : GOAL_RIGHT_X;
      const dir = side === 0 ? -1 : 1;
      // Net: a pale mesh behind the line.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(Math.min(gx, gx + dir * GOAL.depth), GOAL_TOP, GOAL.depth, GOAL_BOTTOM - GOAL_TOP);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= GOAL.depth; x += 6) {
        ctx.beginPath();
        ctx.moveTo(gx + dir * x, GOAL_TOP);
        ctx.lineTo(gx + dir * x, GOAL_BOTTOM);
        ctx.stroke();
      }
      for (let y = GOAL_TOP; y <= GOAL_BOTTOM; y += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + dir * GOAL.depth, y);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = GOAL.post;
      ctx.beginPath();
      ctx.moveTo(gx, GOAL_TOP);
      ctx.lineTo(gx, GOAL_BOTTOM);
      ctx.stroke();
    }
  }

  function drawPlayer(p, controlled) {
    const team = TEAMS[p.team];
    const diving = p.diving > 0;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (diving) ctx.rotate(Math.atan2(p.diveY, p.diveX));
    // Shadow.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(0, PLAYER.radius * 0.75, PLAYER.radius * 0.9, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Kit: a circle with a dark ring, the shirt number, and a facing tick.
    ctx.fillStyle = team.kit;
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = p.role === 'GK' ? '#ffd166' : team.kitDark;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${'system-ui, sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), 0, 0.5);
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.dirX * (PLAYER.radius + 2), p.dirY * (PLAYER.radius + 2));
    ctx.lineTo(p.dirX * (PLAYER.radius + 9), p.dirY * (PLAYER.radius + 9));
    ctx.stroke();
    ctx.restore();
    if (controlled === p) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      // Stamina bar under the controlled player.
      const w = 40;
      const frac = p.stamina / 100;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 8, w, 6);
      ctx.fillStyle = frac > 0.5 ? '#7ee787' : frac > 0.25 ? '#ffd166' : '#ff6b5e';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 8, w * frac, 6);
    }
  }

  function drawBall(ball) {
    const shadowScale = Math.max(0.45, 1 - ball.z / 420);
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, 11 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z * 0.55;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, by, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#334155';
    ctx.stroke();
    ctx.fillStyle = PALETTE.ballPanel;
    ctx.beginPath();
    ctx.arc(ball.x - 2, by - 2, 3, 0, Math.PI * 2);
    ctx.fill();
    // A speed streak when the ball is flying.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 500) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / speed) * 26, by - (ball.vy / speed) * 26);
      ctx.lineTo(ball.x - (ball.vx / speed) * 6, by - (ball.vy / speed) * 6);
      ctx.stroke();
    }
  }

  function clockText(match) {
    if (match.mode === 'training') return 'TRAINING';
    if (match.goldenGoal) {
      const s = Math.floor(match.extraClock);
      return `GG ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }
    const s = Math.max(0, Math.ceil(match.clock));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function drawScoreboard(match) {
    const flash = match.goalFlash > 0.35;
    ctx.fillStyle = flash ? '#7a5b00' : PALETTE.board;
    ctx.fillRect(0, 0, FIELD.width, BOARD_H);
    ctx.fillStyle = PALETTE.boardText;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `bold 24px ${'system-ui, sans-serif'}`;
    ctx.fillText('EMBERFIELD', 24, BOARD_H / 2 + 1);
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillRect(196, BOARD_H / 2 - 9, 18, 18);
    ctx.fillStyle = PALETTE.boardText;
    ctx.font = `bold 30px ${'system-ui, sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${match.score[0]} — ${match.score[1]}`, 300, BOARD_H / 2 + 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillRect(386, BOARD_H / 2 - 9, 18, 18);
    ctx.fillStyle = PALETTE.boardText;
    ctx.font = `bold 24px ${'system-ui, sans-serif'}`;
    ctx.fillText('AZURE BAY', 412, BOARD_H / 2 + 1);
    // Clock in the middle.
    ctx.textAlign = 'center';
    ctx.font = `bold 30px ${'system-ui, sans-serif'}`;
    ctx.fillStyle = match.goldenGoal ? '#ffd166' : PALETTE.boardText;
    ctx.fillText(clockText(match), FIELD.width / 2, BOARD_H / 2 + 1);
    // Mode and crowd mood on the right.
    ctx.textAlign = 'right';
    ctx.font = `16px ${'system-ui, sans-serif'}`;
    ctx.fillStyle = PALETTE.boardMuted;
    const modeName = match.mode === 'shootout' ? 'PENALTIES' : match.mode === 'training' ? 'TRAINING' : 'FULL MATCH';
    ctx.fillText(`${modeName}  ·  crowd ${crowdMood(match.crowd)}`, FIELD.width - 24, BOARD_H / 2 + 1);
  }

  function banner(text, sub, colour) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 58px ${'system-ui, sans-serif'}`;
    const w = Math.max(420, ctx.measureText(text).width + 90);
    ctx.fillStyle = 'rgba(10,14,24,0.72)';
    ctx.beginPath();
    ctx.roundRect(FIELD.width / 2 - w / 2, PITCH_CY - 74, w, sub ? 132 : 96, 16);
    ctx.fill();
    ctx.fillStyle = colour || PALETTE.banner;
    ctx.fillText(text, FIELD.width / 2, PITCH_CY - (sub ? 30 : 8));
    if (sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${'system-ui, sans-serif'}`;
      ctx.fillText(sub, FIELD.width / 2, PITCH_CY + 30);
    }
    ctx.restore();
  }

  function drawShootout(match) {
    const s = match.shootout;
    if (!s) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Kick dots: five a side, filled gold for a goal, hollow with a cross for a miss.
    for (let t = 0; t < 2; t += 1) {
      const kicks = s.kicks.filter((k) => k.team === t);
      for (let i = 0; i < 5; i += 1) {
        const x = FIELD.width / 2 - 130 + i * 32 + (t === 1 ? 260 : 0);
        const y = 84;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        const kick = kicks[i];
        if (!kick) { ctx.strokeStyle = PALETTE.muted; ctx.lineWidth = 2; ctx.stroke(); }
        else if (kick.goal) { ctx.fillStyle = '#ffd166'; ctx.fill(); }
        else {
          ctx.strokeStyle = '#ff6b5e'; ctx.lineWidth = 3;
          ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6);
          ctx.moveTo(x + 6, y - 6); ctx.lineTo(x - 6, y + 6);
        }
      }
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 18px ${'system-ui, sans-serif'}`;
    ctx.fillText('EMBERFIELD', FIELD.width / 2 - 130 + 64, 112);
    ctx.fillText('AZURE BAY', FIELD.width / 2 + 130 + 64, 112);
    if (s.stage === 'aim' && s.turn === 'user') {
      // Aim crosshair at the mouse.
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(s.aimX, s.aimY, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.aimX - 22, s.aimY); ctx.lineTo(s.aimX + 22, s.aimY);
      ctx.moveTo(s.aimX, s.aimY - 22); ctx.lineTo(s.aimX, s.aimY + 22);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTitle(match) {
    ctx.fillStyle = 'rgba(8,12,22,0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 74px ${'system-ui, sans-serif'}`;
    ctx.fillText('EMBERFIELD CUP', FIELD.width / 2, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `24px ${'system-ui, sans-serif'}`;
    ctx.fillText('6v6 full match  ·  3 modes  ·  12 players  ·  passing, shooting, stamina, crowd', FIELD.width / 2, 248);
    ctx.font = `bold 22px ${'system-ui, sans-serif'}`;
    ctx.fillStyle = '#ff6b35';
    ctx.fillText('1 — Full Match vs AI', FIELD.width / 2, 330);
    ctx.fillStyle = '#1fb6c9';
    ctx.fillText('2 — Penalty Shootout', FIELD.width / 2, 368);
    ctx.fillStyle = '#7ee787';
    ctx.fillText('3 — Training Kickabout', FIELD.width / 2, 406);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `18px ${'system-ui, sans-serif'}`;
    ctx.fillText('Move WASD / arrows  ·  S to sprint  ·  Space to pass  ·  Shift to shoot  ·  K to tackle', FIELD.width / 2, 470);
    ctx.fillText('Mouse: click to pass toward the cursor  ·  Shift+click to shoot at it  ·  P to pause', FIELD.width / 2, 498);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 22px ${'system-ui, sans-serif'}`;
    ctx.fillText('Press 1, 2 or 3 — or click a mode — to kick off', FIELD.width / 2, 560);
    ctx.restore();
  }

  function drawOver(match) {
    ctx.fillStyle = 'rgba(8,12,22,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 64px ${'system-ui, sans-serif'}`;
    ctx.fillText('FULL TIME', FIELD.width / 2, 220);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 44px ${'system-ui, sans-serif'}`;
    ctx.fillText(`Emberfield ${match.score[0]} — ${match.score[1]} Azure Bay`, FIELD.width / 2, 300);
    ctx.font = `26px ${'system-ui, sans-serif'}`;
    const result = match.winner === 0 ? 'Emberfield lift the Emberfield Cup!'
      : match.winner === 1 ? 'Azure Bay take it — run it back?'
      : 'Dead level after golden goal — honours shared.';
    ctx.fillText(result, FIELD.width / 2, 352);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${'system-ui, sans-serif'}`;
    ctx.fillText(`Shots ${match.shots[0]} — ${match.shots[1]}   ·   Passes ${match.passes[0]} — ${match.passes[1]}`, FIELD.width / 2, 410);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 22px ${'system-ui, sans-serif'}`;
    ctx.fillText('Press Enter to play again', FIELD.width / 2, 480);
    ctx.restore();
  }

  function draw(state, screen, best) {
    const { teams, ball, match, crowd, controlled } = state;
    frame();
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    match.crowd = crowd;
    drawStands(crowd);
    drawPitch();
    drawGoals();
    for (const team of teams) {
      for (const p of team.players) drawPlayer(p, controlled);
    }
    drawBall(ball);
    drawScoreboard(match);
    if (match.mode === 'shootout' && match.phase === PHASE_SHOOTOUT) drawShootout(match);

    if (screen === SCREEN_TITLE) drawTitle(match);
    else if (screen === SCREEN_PAUSED) banner('PAUSED', 'Press P to resume', '#f5f7fa');
    else if (screen === SCREEN_OVER) drawOver(match);
    else if (match.phase === 'celebrate' && match.message === 'GOAL!') banner('GOAL!', `${TEAMS[match.lastGoal.team].name} score — ${match.score[0]} — ${match.score[1]}`, '#ffd166');
    else if (match.phase === 'kickoff' && match.goldenGoal) banner('GOLDEN GOAL', 'Next goal wins the Cup', '#ffd166');
    else if (match.phase === 'kickoff') banner('KICKOFF', match.kickoffTeam === 0 ? 'Emberfield to start' : 'Azure Bay to start', '#f5f7fa');
  }

  return { draw, resize };
}
