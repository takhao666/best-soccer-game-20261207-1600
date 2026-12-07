// The ball: position, velocity, height (z) for rising shots, and who has it.
// A ball is either possessed (glued to its carrier's feet), flying (after a pass
// or shot, with height), or loose (rolling on the ground, anyone may take it).
// The goal line is the only way out: the ball bounces off the touchlines and
// the end lines outside the goal mouths, so play never stops for a throw-in.

import { BALL, PITCH, PLAYER } from './config.js';
import { clampToPitch, inGoalMouth, pitchBottom, pitchLeft, pitchRight, pitchTop } from './pitch.js';

export const BALL_FREE = 0;
export const BALL_POSSESSED = 1;
export const BALL_FLYING = 2;

export function createBall() {
  return {
    x: 640,
    y: 360,
    z: 0,
    vz: 0,
    vx: 0,
    vy: 0,
    state: BALL_FREE,
    owner: null,
    grace: 0,
    lastTouch: null,
    // Seconds since the ball was last kicked: the keeper reacts to a shot
    // only after a beat, so a well-struck ball beats a dive.
    flightTime: 0,
  };
}

export function resetBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vz = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.state = BALL_FREE;
  ball.owner = null;
  ball.grace = 0;
  ball.lastTouch = null;
  ball.flightTime = 0;
}

export function giveBall(ball, player) {
  ball.state = BALL_POSSESSED;
  ball.owner = player;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  ball.grace = PLAYER.kickGrace;
  ball.lastTouch = player;
}

export function looseBall(ball) {
  ball.state = BALL_FREE;
  ball.owner = null;
  ball.grace = PLAYER.kickGrace;
}

/** Kick the ball in a direction: pass (low, on the ground) or shot (with lift). */
export function kickBall(ball, fromX, fromY, angle, speed, lift, kicker) {
  ball.state = BALL_FLYING;
  ball.owner = null;
  ball.x = fromX + Math.cos(angle) * 18;
  ball.y = fromY + Math.sin(angle) * 18;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = lift;
  ball.grace = PLAYER.kickGrace;
  ball.lastTouch = kicker;
  ball.flightTime = 0;
}

function bounceWalls(ball, onBounce) {
  const top = pitchTop();
  const bottom = pitchBottom();
  const left = pitchLeft();
  const right = pitchRight();
  // Touchlines always bounce.
  if (ball.y < top + BALL.radius) {
    ball.y = top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.7;
    onBounce();
  } else if (ball.y > bottom - BALL.radius) {
    ball.y = bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.7;
    onBounce();
  }
  // End lines bounce everywhere except inside a goal mouth, where the ball
  // has already crossed the line and a goal is about to be awarded.
  if (ball.x < left + BALL.radius && !inGoalMouth(ball.x, ball.y, left)) {
    ball.x = left + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.7;
    onBounce();
  } else if (ball.x > right - BALL.radius && !inGoalMouth(ball.x, ball.y, right)) {
    ball.x = right - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.7;
    onBounce();
  }
}

/**
 * Advance the ball one step. Returns 'goal-home' when the ball crosses the away
 * goal line (home scores), 'goal-away' for the other end, 'bounce' when it hit
 * a wall, or null. `onCatch` is called with a player when a flying ball is
 * caught by the keeper.
 */
export function stepBall(ball, dt, keepers, onBounce) {
  if (ball.grace > 0) ball.grace -= dt;
  if (ball.state === BALL_POSSESSED) {
    const owner = ball.owner;
    if (!owner) {
      ball.state = BALL_FREE;
      return null;
    }
    ball.x = owner.x + owner.faceX * (PLAYER.radius + BALL.radius + 2);
    ball.y = owner.y + owner.faceY * (PLAYER.radius + BALL.radius + 2);
    return null;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.state === BALL_FLYING) ball.flightTime += dt;
  const drag = Math.exp(-BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  // A slow rolling ball settles.
  if (Math.hypot(ball.vx, ball.vy) < 12 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
    ball.state = BALL_FREE;
  }

  // Goal? The ball must be low (a ball over the bar does not count) and inside
  // the mouth, past the line.
  const top = 360 - PITCH.goalWidth / 2;
  const bottom = 360 + PITCH.goalWidth / 2;
  const inMouth = ball.z < 46 && ball.y > top && ball.y < bottom;
  if (inMouth) {
    if (ball.x <= pitchLeft()) return 'goal-away';
    if (ball.x >= pitchRight()) return 'goal-home';
  }

  // A keeper may catch a flying ball that comes within reach.
  if (ball.state === BALL_FLYING && ball.z < 40 && ball.grace <= 0) {
    for (const keeper of keepers) {
      if (keeper.catchCooldown > 0) continue;
      const d = Math.hypot(ball.x - keeper.x, ball.y - keeper.y);
      if (d < PLAYER.radius + BALL.radius + 4) {
        keeper.catchCooldown = 1.2;
        return { caughtBy: keeper };
      }
    }
  }

  // Keep the ball on the pitch — except inside a goal mouth, where a low ball
  // is allowed past the line so the goal check above can award it. (Without
  // this the clamp bounced every shot back off the line before it crossed.)
  const clamped = inMouth
    ? {
        x: Math.min(pitchRight() + 40, Math.max(pitchLeft() - 40, ball.x)),
        y: Math.min(pitchBottom() - BALL.radius, Math.max(pitchTop() + BALL.radius, ball.y)),
      }
    : clampToPitch(ball.x, ball.y, BALL.radius);
  if (clamped.x !== ball.x || clamped.y !== ball.y) {
    const wasX = ball.x;
    const wasY = ball.y;
    ball.x = clamped.x;
    ball.y = clamped.y;
    if (ball.x !== wasX) ball.vx = -ball.vx * 0.7;
    if (ball.y !== wasY) ball.vy = -ball.vy * 0.7;
    onBounce();
  }
  bounceWalls(ball, onBounce);
  return null;
}

/** The ball's shadow on the grass, for the renderer: height lifts the ball off it. */
export function ballScreen(ball) {
  const lift = ball.z * 0.55;
  return {
    x: ball.x,
    y: ball.y - lift,
    shadowY: ball.y + 4,
    scale: 1 + (ball.z / BALL.maxZ) * 0.25,
  };
}
