// The match: clock, score, kick-offs, goal celebrations, full time, and the
// crowd's mood. The match owns the ball and the teams and advances them one
// fixed step at a time; the human's pass and shot are executed here, with the
// charge power the main loop measured.

import { BALL, MATCH_SECONDS, TEAM } from './config.js';
import { createBall, giveBall, kickBall, resetBall, stepBall } from './ball.js';
import { createTeams, keepers, pickControlled, resetPositions, stepPlayers } from './players.js';
import { attackGoalX, pitchCentre } from './pitch.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_TACKLE = 4;
export const EVENT_FULLTIME = 8;
export const EVENT_KICK = 16;

export function createMatch(random) {
  const teams = createTeams();
  const ball = createBall();
  return {
    random,
    teams,
    ball,
    phase: PHASE_KICKOFF,
    phaseTime: 0,
    clock: 0,
    scoreHome: 0,
    scoreAway: 0,
    kickoffSide: 'home',
    lastScorer: null,
    stats: { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0, tackles: 0, saves: 0 },
    // 0 = calm, 1 = roaring. Rises on goals and near misses, decays slowly.
    crowd: 0.25,
    crowdTarget: 0.25,
    charge: 0,
  };
}

export function resetMatch(match) {
  match.phase = PHASE_KICKOFF;
  match.phaseTime = 0;
  match.clock = 0;
  match.scoreHome = 0;
  match.scoreAway = 0;
  match.kickoffSide = 'home';
  match.lastScorer = null;
  match.stats = { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0, tackles: 0, saves: 0 };
  match.crowd = 0.25;
  match.crowdTarget = 0.25;
  match.charge = 0;
  resetPositions(match.teams, 'home');
  const centre = pitchCentre();
  resetBall(match.ball, centre.x, centre.y);
  giveBall(match.ball, match.teams.home[4]);
}

function startKickoff(match, side) {
  match.phase = PHASE_KICKOFF;
  match.phaseTime = 0;
  match.kickoffSide = side;
  resetPositions(match.teams, side);
  const centre = pitchCentre();
  resetBall(match.ball, centre.x, centre.y);
  giveBall(match.ball, match.teams[side][4]);
}

/** The best pass target: the mate most open, ahead of the carrier. */
export function bestPassTarget(match, carrier) {
  const mates = carrier.side === 'home' ? match.teams.home : match.teams.away;
  const foes = carrier.side === 'home' ? match.teams.away : match.teams.home;
  const attackX = attackGoalX(carrier.side);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    if (m === carrier || m.role === 'keeper') continue;
    let nearestFoe = Infinity;
    for (const f of foes) nearestFoe = Math.min(nearestFoe, Math.hypot(f.x - m.x, f.y - m.y));
    const forward = (m.x - carrier.x) * (attackX > 640 ? 1 : -1);
    const dist = Math.hypot(m.x - carrier.x, m.y - carrier.y);
    const score = nearestFoe * 1.4 + forward * 0.5 - dist * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

export function doPass(match, carrier) {
  const target = bestPassTarget(match, carrier);
  if (!target) return false;
  // Lead the target slightly so the ball arrives at their feet.
  const lead = 0.18;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const dist = Math.hypot(tx - carrier.x, ty - carrier.y);
  const speed = Math.min(BALL.passSpeed, 380 + dist * 0.9);
  const angle = Math.atan2(ty - carrier.y, tx - carrier.x);
  kickBall(match.ball, carrier.x, carrier.y, angle, speed, 0, carrier);
  if (carrier.side === 'home') match.stats.homePasses += 1;
  else match.stats.awayPasses += 1;
  return true;
}

export function doShoot(match, carrier, power, aimX, aimY) {
  const goalX = attackGoalX(carrier.side);
  const goalTop = 360 - 58;
  const goalBottom = 360 + 58;
  // Aim at the far post by default; the mouse or the movement keys shift it.
  // Corner placement beats a keeper standing on his line.
  const targetY = aimY !== undefined ? Math.max(goalTop + 8, Math.min(goalBottom - 8, aimY)) : 360 + (carrier.y > 360 ? -52 : 52);
  const targetX = goalX + (carrier.side === 'home' ? 6 : -6);
  const angle = Math.atan2(targetY - carrier.y, targetX - carrier.x);
  const gassed = carrier.stamina < 25 ? 0.8 : 1;
  const speed = BALL.shootSpeed * (0.7 + power * 0.5) * gassed;
  // A charged shot climbs: lift grows with power, so the ball visibly rises —
  // but not so much that it is still over the bar when it reaches the goal.
  const lift = 30 + power * 200;
  kickBall(match.ball, carrier.x, carrier.y, angle, speed, lift, carrier);
  if (carrier.side === 'home') match.stats.homeShots += 1;
  else match.stats.awayShots += 1;
  match.crowdTarget = Math.max(match.crowdTarget, 0.55);
  return true;
}

/** Seconds left on the clock, and the match minute (0'–90') it stands for. */
export function clockLeft(match) {
  return Math.max(0, MATCH_SECONDS - match.clock);
}
export function matchMinute(match) {
  return Math.min(90, Math.floor((match.clock / MATCH_SECONDS) * 90) + 1);
}

export function scoreLine(match) {
  return `${TEAM.home.short} ${match.scoreHome} – ${match.scoreAway} ${TEAM.away.short}`;
}

/**
 * Advance the match one fixed step. `input` is the human input (may be null
 * for an autopilot-driven simulation). Returns an event bitmask for sounds
 * and announcements.
 */
export function stepMatch(match, dt, input) {
  let events = EVENT_NONE;
  const ball = match.ball;

  if (match.phase === PHASE_FULLTIME) {
    match.crowd += (0.2 - match.crowd) * dt * 0.5;
    return events;
  }

  if (match.phase === PHASE_KICKOFF) {
    match.phaseTime += dt;
    if (match.phaseTime > 0.9) {
      match.phase = PHASE_PLAY;
      match.phaseTime = 0;
    }
    return events;
  }

  if (match.phase === PHASE_GOAL) {
    match.phaseTime += dt;
    match.crowd += (1 - match.crowd) * dt * 2.2;
    if (match.phaseTime > 2.6) {
      startKickoff(match, match.lastScorer === 'home' ? 'away' : 'home');
    }
    return events;
  }

  // PHASE_PLAY
  match.clock += dt;
  match.crowd += (match.crowdTarget - match.crowd) * dt * 0.8;
  match.crowdTarget = Math.max(0.25, match.crowdTarget - dt * 0.05);

  // The human's shot charge builds while Space is held with the ball.
  const controlled = pickControlled(match.teams, ball);
  if (input && ball.owner === controlled) {
    if (input.charging) match.charge = Math.min(1, match.charge + dt / BALL.shootChargeMax);
    else if (match.charge > 0) match.charge = 0;
  } else {
    match.charge = 0;
  }

  const intents = [];
  const tackles = stepPlayers(match.teams, ball, dt, input ?? {
    keysVector: () => null,
    sprint: false,
    moveTarget: null,
    clearMoveTarget: () => {},
  }, intents);

  for (const intent of intents) {
    if (intent.type === 'shoot' && ball.owner === intent.player) {
      doShoot(match, intent.player, intent.power);
      events |= EVENT_KICK;
    } else if (intent.type === 'pass' && ball.owner === intent.player) {
      if (doPass(match, intent.player)) events |= EVENT_KICK;
    }
  }
  for (const tackle of tackles) {
    match.stats.tackles += 1;
    events |= EVENT_TACKLE;
  }

  const result = stepBall(ball, dt, keepers(match.teams), () => {
    events |= EVENT_KICK;
  });
  if (result && typeof result === 'object' && result.caughtBy) {
    const keeper = result.caughtBy;
    giveBall(ball, keeper);
    match.stats.saves += 1;
    match.crowdTarget = Math.max(match.crowdTarget, 0.6);
    events |= EVENT_SAVE;
  } else if (result === 'goal-home' || result === 'goal-away') {
    const homeScored = result === 'goal-home';
    if (homeScored) match.scoreHome += 1;
    else match.scoreAway += 1;
    match.lastScorer = homeScored ? 'home' : 'away';
    match.phase = PHASE_GOAL;
    match.phaseTime = 0;
    match.crowd = 1;
    match.crowdTarget = 1;
    events |= EVENT_GOAL;
  }

  if (match.clock >= MATCH_SECONDS && match.phase === PHASE_PLAY) {
    match.phase = PHASE_FULLTIME;
    match.phaseTime = 0;
    events |= EVENT_FULLTIME;
  }
  return events;
}

/** The human's one-shot actions, taken by the main loop each frame. */
export function applyHumanAction(match, action, input) {
  const ball = match.ball;
  const controlled = pickControlled(match.teams, ball);
  if (match.phase !== PHASE_PLAY || ball.owner !== controlled) return EVENT_NONE;
  if (action === 'pass') {
    return doPass(match, controlled) ? EVENT_KICK : EVENT_NONE;
  }
  if (action === 'shoot') {
    const target = input.moveTarget;
    const power = Math.max(0.25, match.charge);
    match.charge = 0;
    const aimY = target ? target.y : undefined;
    doShoot(match, controlled, power, undefined, aimY);
    return EVENT_KICK;
  }
  return EVENT_NONE;
}
