// The screenshot scenes behind ?shot=title|action|goal|end. Each one plays the
// real rules forward from a fresh match, steered by a simple autopilot that
// plays the home side (chase the ball, dribble at goal, pass when pressed,
// shoot in range), so every frame is what a real game looks like and the same
// seed always gives the same frame.

import { attackGoalX } from './pitch.js';
import { giveBall } from './ball.js';
import { doPass, doShoot, PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, resetMatch, stepMatch } from './match.js';
import { pickControlled } from './players.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const ACTION_SECONDS = 45;
const GOAL_LIMIT_SECONDS = 240;
const END_LIMIT_SECONDS = 400;

/** The autopilot's input for one step: a steering vector for the controlled player. */
function autoInput(match) {
  const ball = match.ball;
  const controlled = pickControlled(match.teams, ball);
  let vec = null;
  let sprint = false;
  if (match.phase === PHASE_PLAY && controlled) {
    if (ball.owner === controlled) {
      const goalX = attackGoalX('home');
      const dx = goalX - controlled.x;
      const dy = 360 - controlled.y;
      const dist = Math.hypot(dx, dy);
      // Nearest opponent: pass if one is breathing down the carrier's neck.
      let nearestFoe = Infinity;
      for (const f of match.teams.away) {
        if (f.role === 'keeper') continue;
        nearestFoe = Math.min(nearestFoe, Math.hypot(f.x - controlled.x, f.y - controlled.y));
      }
      if (dist < 300) {
        doShoot(match, controlled, 0.85);
      } else if (nearestFoe < 42) {
        doPass(match, controlled);
      } else {
        const swerve = controlled.y > 360 ? -26 : 26;
        vec = { x: dx / dist, y: (dy + swerve) / Math.hypot(dx, dy + swerve) };
        sprint = dist > 200;
      }
    } else if (!ball.owner || ball.owner.side === 'away') {
      const dx = ball.x - controlled.x;
      const dy = ball.y - controlled.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) vec = { x: dx / dist, y: dy / dist };
      sprint = dist > 120;
    } else {
      // A teammate has it: run into space upfield.
      const tx = controlled.anchorX + 120;
      const ty = controlled.anchorY + (ball.y - 360) * 0.3;
      const dx = tx - controlled.x;
      const dy = ty - controlled.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 10) vec = { x: dx / dist, y: dy / dist };
    }
  }
  return {
    keysVector: () => vec,
    sprint,
    moveTarget: null,
    clearMoveTarget() {},
    charging: false,
  };
}

const BALL_STEP = 1 / 60;

function simulate(match, seconds, stopWhen) {
  const steps = Math.floor(seconds / BALL_STEP);
  for (let i = 0; i < steps; i += 1) {
    stepMatch(match, BALL_STEP, autoInput(match));
    if (stopWhen && stopWhen(match)) return true;
  }
  return false;
}

/**
 * Set `match` to the named scene and return the screen to draw over it and
 * the best result to show.
 */
export function stageShot(name, match) {
  resetMatch(match);
  if (name === 'goal') {
    // A few seconds of real play first, so the frame is lived-in, then a
    // set-piece: the home striker shoots from the edge of the box at the far
    // corner, the keeper a half-step off his line. The shot still goes through
    // the real physics and goal check; a save just means another corner.
    simulate(match, 6, null);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const striker = match.teams.home[4];
      const keeper = match.teams.away[0];
      striker.x = 960 + (attempt % 3) * 24;
      striker.y = 330 + (attempt % 4) * 18;
      striker.vx = 0;
      striker.vy = 0;
      keeper.x = 1170;
      keeper.y = 360 + (attempt % 2 === 0 ? -28 : 28);
      giveBall(match.ball, striker);
      doShoot(match, striker, 0.95, undefined, attempt % 2 === 0 ? 412 : 308);
      simulate(match, 1.6, null);
      if (match.phase === PHASE_GOAL && match.lastScorer === 'home') {
        simulate(match, 0.9, null);
        return { screen: SCREEN_PLAY, best: '' };
      }
      resetMatch(match);
      simulate(match, 4, null);
    }
    // No goal in ten corners: show the play as it stands instead.
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'end') {
    simulate(match, END_LIMIT_SECONDS, (m) => m.phase === PHASE_FULLTIME);
    return { screen: SCREEN_OVER, best: '' };
  }
  if (name === 'action') {
    // Play until the ball is deep in the away half with a home player on it,
    // or a shot is flying at a goal from the final third — the liveliest
    // frame the game offers. (A kick-off pass does not count.)
    simulate(match, 45, (m) => (m.ball.x > 900 && m.ball.owner && m.ball.owner.side === 'home')
      || (m.ball.state === 2 && Math.abs(m.ball.vx) > 500 && (m.ball.x > 850 || m.ball.x < 430)));
    return { screen: SCREEN_PLAY, best: '' };
  }
  // Title: the fresh kick-off formation, untouched.
  return { screen: SCREEN_TITLE, best: '' };
}
