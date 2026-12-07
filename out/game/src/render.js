// Everything the eye sees, drawn on one canvas: the stands and crowd, the
// marked pitch, the goals with nets, the two teams in readable kits, the ball
// with its shadow, the scoreboard and clock, and the title, goal, pause and
// full-time screens. The canvas is a fixed 1280x720 logical area scaled to
// the window, so the game looks the same at any size.

import { BALL, FONT, PALETTE, PITCH, TEAM } from './config.js';
import { ballScreen } from './ball.js';
import { fanLift } from './crowd.js';
import { clockLeft, matchMinute, PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const W = 1280;
const H = 720;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const scale = Math.min(canvas.width / W, canvas.height / H);
    ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStands(crowd, excitement, time) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(PITCH.x - 40, PITCH.y - 40, PITCH.width + 80, PITCH.height + 80);
    // Advertising boards between the stands and the pitch.
    ctx.fillStyle = '#1d3a28';
    ctx.fillRect(PITCH.x - 12, PITCH.y - 12, PITCH.width + 24, 8);
    ctx.fillRect(PITCH.x - 12, PITCH.y + PITCH.height + 4, PITCH.width + 24, 8);
    ctx.fillStyle = '#e8f0e9';
    ctx.font = 'bold 7px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POCKET STRIKER CUP  •  MAKE.FUN  •  POCKET STRIKER CUP  •  MAKE.FUN', 640, PITCH.y - 8);
    for (const seat of crowd.seats) {
      const lift = fanLift(seat, crowd, excitement, time);
      ctx.fillStyle = seat.colour;
      ctx.beginPath();
      ctx.arc(seat.x, seat.y - lift, seat.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    const { x, y, width, height } = PITCH;
    // Mowed stripes.
    const stripes = 11;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(x + (width / stripes) * i, y, width / stripes + 1, height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, width, height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(x + width / 2, y);
    ctx.lineTo(x + width / 2, y + height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, PITCH.centreR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and corner arcs, both ends.
    for (const side of [0, 1]) {
      const ex = side === 0 ? x : x + width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(ex, ex + dir * PITCH.boxDepth), y + (height - PITCH.boxWidth) / 2, PITCH.boxDepth, PITCH.boxWidth);
      ctx.strokeRect(Math.min(ex, ex + dir * PITCH.sixDepth), y + (height - PITCH.sixWidth) / 2, PITCH.sixDepth, PITCH.sixWidth);
      ctx.beginPath();
      ctx.arc(x + width / 2, y + height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      // Penalty spot.
      ctx.beginPath();
      ctx.arc(ex + dir * 92, y + height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      for (const cy of [y, y + height]) {
        ctx.beginPath();
        ctx.arc(ex, cy, PITCH.cornerR, side === 0 ? 0 : Math.PI, side === 0 ? Math.PI / 2 : Math.PI * 1.5);
        ctx.stroke();
      }
    }
  }

  function drawGoal(goalX, isLeft) {
    const top = 360 - PITCH.goalWidth / 2;
    const depth = isLeft ? -PITCH.goalDepth : PITCH.goalDepth;
    const gx = isLeft ? goalX + depth : goalX;
    // Net: a pale mesh inside the frame.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(Math.min(goalX, gx), top, PITCH.goalDepth, PITCH.goalWidth);
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const ny = top + (PITCH.goalWidth / 4) * i;
      ctx.beginPath();
      ctx.moveTo(Math.min(goalX, gx), ny);
      ctx.lineTo(Math.max(goalX, gx), ny);
      ctx.stroke();
    }
    for (let i = 0; i <= 3; i += 1) {
      const nx = Math.min(goalX, gx) + (PITCH.goalDepth / 3) * i;
      ctx.beginPath();
      ctx.moveTo(nx, top);
      ctx.lineTo(nx, top + PITCH.goalWidth);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = PALETTE.post;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(goalX, top);
    ctx.lineTo(gx, top);
    ctx.lineTo(gx, top + PITCH.goalWidth);
    ctx.lineTo(goalX, top + PITCH.goalWidth);
    ctx.stroke();
  }

  function drawPlayer(p, isControlled, charge) {
    const team = p.side === 'home' ? TEAM.home : TEAM.away;
    const kit = p.role === 'keeper' ? team.keeper : team.kit;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 9, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body in the kit colour, white trim ring, number on the shirt.
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + p.faceX * 13, p.y + p.faceY * 13);
    ctx.lineTo(p.x + p.faceX * 18, p.y + p.faceY * 18);
    ctx.stroke();
    if (isControlled) {
      // Marker above the controlled player, and a stamina bar below.
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(p.x - 7, p.y - 24);
      ctx.lineTo(p.x + 7, p.y - 24);
      ctx.lineTo(p.x, p.y - 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(p.x - 16, p.y + 18, 32, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = p.stamina < 25 ? '#ff5a4e' : '#7ee081';
      roundRect(p.x - 15, p.y + 19, 30 * (p.stamina / 100), 3, 1.5);
      ctx.fill();
      // Shot charge ring while Space is held.
      if (charge > 0) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 19, -Math.PI / 2, -Math.PI / 2 + charge * Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawBall(ball) {
    const s = ballScreen(ball);
    // A fast ball leaves a short trail, so it still reads at speed.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 300) {
      const nx = -ball.vx / speed;
      const ny = -ball.vy / speed;
      for (let i = 3; i >= 1; i -= 1) {
        ctx.fillStyle = `rgba(255,255,255,${0.10 * (4 - i)})`;
        ctx.beginPath();
        ctx.arc(s.x + nx * 9 * i, s.y + ny * 9 * i, 5.5 - i * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Shadow stays on the grass; the ball lifts off it as it rises.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(s.x + 2, s.shadowY, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(s.x, s.y, BALL.radius * s.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.4 * s.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s.x - 4.5 * s.scale, s.y - 3 * s.scale, 1.4 * s.scale, 0, Math.PI * 2);
    ctx.arc(s.x + 4.5 * s.scale, s.y + 2.5 * s.scale, 1.4 * s.scale, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(match, timeLeft) {
    const minutes = Math.floor(timeLeft / 60);
    const seconds = Math.floor(timeLeft % 60);
    const clock = `${minutes}:${String(seconds).padStart(2, '0')}`;
    const minute = matchMinute(match);
    ctx.fillStyle = PALETTE.panel;
    roundRect(440, 10, 400, 52, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAM.home.kit;
    ctx.font = 'bold 22px ' + FONT;
    ctx.fillText(TEAM.home.short, 490, 30);
    ctx.fillStyle = TEAM.away.kit;
    ctx.fillText(TEAM.away.short, 790, 30);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText(`${match.scoreHome}  –  ${match.scoreAway}`, 640, 31);
    ctx.font = 'bold 15px ' + FONT;
    ctx.fillText(`${clock}   ${minute}'`, 640, 53);
  }

  function drawHint(text) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(640 - 260, 668, 520, 34, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '14px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 640, 686);
  }

  function drawBanner(text, sub) {
    ctx.fillStyle = 'rgba(6, 18, 11, 0.42)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 84px ' + FONT;
    ctx.fillText(text, 640, 330);
    if (sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 26px ' + FONT;
      ctx.fillText(sub, 640, 400);
    }
  }

  function drawTitle(match, best) {
    drawBanner('POCKET STRIKER CUP', '');
    ctx.fillStyle = PALETTE.text;
    ctx.font = '22px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('Five-a-side soccer — first to the final whistle wins the cup.', 640, 452);
    ctx.font = '17px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Move  WASD / arrows  or click the pitch  •  Hold SPACE to charge a shot, release to shoot', 640, 492);
    ctx.fillText('X  pass to the open teammate  •  SHIFT  sprint (drains stamina)  •  P  pause  •  M  mute', 640, 520);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('Press ENTER or click to kick off', 640, 566);
    if (best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '15px ' + FONT;
      ctx.fillText(`Best result here: ${best}`, 640, 600);
    }
  }

  function drawFullTime(match) {
    const homeWin = match.scoreHome > match.scoreAway;
    const draw = match.scoreHome === match.scoreAway;
    const result = draw ? 'IT’S A DRAW' : homeWin ? 'AZURE WIN THE CUP!' : 'CRIMSON WIN THE CUP!';
    drawBanner('FULL TIME', result);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 34px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(`${TEAM.home.short} ${match.scoreHome} – ${match.scoreAway} ${TEAM.away.short}`, 640, 452);
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    const s = match.stats;
    ctx.fillText(`Shots  ${s.homeShots} – ${s.awayShots}      Passes  ${s.homePasses} – ${s.awayPasses}      Tackles  ${s.tackles}      Saves  ${s.saves}`, 640, 496);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 19px ' + FONT;
    ctx.fillText('Press ENTER or click to play again', 640, 540);
  }

  return {
    resize,
    draw(match, crowd, screen, best, time) {
      resize();
      drawStands(crowd, match.crowd, time);
      drawPitch();
      drawGoal(PITCH.x, true);
      drawGoal(PITCH.x + PITCH.width, false);
      const players = [...match.teams.home, ...match.teams.away];
      // Draw the ball under the players when it is on the ground, above them when rising.
      const ballHigh = match.ball.z > 30;
      if (!ballHigh) drawBall(match.ball);
      for (const p of players) drawPlayer(p, p.controlled, match.charge);
      if (ballHigh) drawBall(match.ball);
      drawScoreboard(match, clockLeft(match));

      if (screen === SCREEN_TITLE) {
        drawTitle(match, best);
      } else if (screen === SCREEN_PAUSED) {
        drawBanner('PAUSED', 'Press P or ENTER to keep playing');
      } else if (screen === SCREEN_OVER || match.phase === PHASE_FULLTIME) {
        drawFullTime(match);
      } else if (match.phase === PHASE_GOAL) {
        const scorer = match.lastScorer === 'home' ? TEAM.home : TEAM.away;
        drawBanner('GOAL!', `${scorer.name} score — ${match.scoreHome} – ${match.scoreAway}`);
      } else if (match.phase === PHASE_KICKOFF) {
        ctx.fillStyle = PALETTE.text;
        ctx.font = 'bold 26px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(match.kickoffSide === 'home' ? 'Azure to kick off' : 'Crimson to kick off', 640, 140);
      }
      if (screen === SCREEN_PLAY && match.phase !== PHASE_GOAL && match.phase !== PHASE_FULLTIME) {
        drawHint('WASD / arrows or click to move  •  SPACE hold & release to shoot  •  X pass  •  SHIFT sprint');
      }
    },
  };
}
