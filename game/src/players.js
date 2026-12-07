// The two teams: five players each (a keeper, two defenders, a midfielder, a
// striker), their formation anchors, stamina, tackling, and the AI that runs
// everyone the human is not controlling. The human always controls the home
// player nearest the ball; the AI presses, supports, marks, and — for the away
// side — dribbles, passes and shoots on its own.

import { BALL, PLAYER, STAMINA, TEAM } from './config.js';
import { attackGoalX, clampToPitch, defendGoalX, formationSpots, pitchCentre } from './pitch.js';
import { BALL_FLYING, giveBall, kickBall, looseBall } from './ball.js';

const NUMBERS = [1, 4, 5, 8, 10];

function makePlayer(side, index, spot) {
  return {
    id: `${side}-${index}`,
    side,
    role: spot.role,
    number: NUMBERS[index],
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    faceX: side === 'home' ? 1 : -1,
    faceY: 0,
    stamina: STAMINA.max,
    anchorX: spot.x,
    anchorY: spot.y,
    pressTime: 0,
    presser: null,
    tackleCooldown: 0,
    catchCooldown: 0,
    puntTimer: 0,
    // The keeper's dive error for the current shot: he guesses a side, and a
    // corner shot beats the guess. Reset whenever the ball stops flying.
    diveError: 0,
    diving: false,
    controlled: false,
    moving: false,
  };
}

export function createTeams() {
  const home = formationSpots('home').map((spot, i) => makePlayer('home', i, spot));
  const away = formationSpots('away').map((spot, i) => makePlayer('away', i, spot));
  return { home, away };
}

export function resetPositions(teams, kickingOff) {
  for (const side of ['home', 'away']) {
    formationSpots(side).forEach((spot, i) => {
      const p = teams[side][i];
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.faceX = side === 'home' ? 1 : -1;
      p.faceY = 0;
      p.stamina = STAMINA.max;
      p.pressTime = 0;
      p.presser = null;
      p.tackleCooldown = 0;
      p.catchCooldown = 0;
      p.puntTimer = 0;
      p.diving = false;
      p.diveError = 0;
      p.controlled = false;
    });
  }
  // The kick-off side's striker takes the ball at the centre spot.
  const striker = teams[kickingOff][4];
  striker.x = pitchCentre().x + (kickingOff === 'home' ? -24 : 24);
  striker.y = 360;
}

export function allPlayers(teams) {
  return [...teams.home, ...teams.away];
}

export function keepers(teams) {
  return [teams.home[0], teams.away[0]];
}

/** The home outfield player nearest the ball: the one the human controls. */
export function pickControlled(teams, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of teams.home) {
    if (p.role === 'keeper') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function movePlayer(p, tx, ty, dt, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    p.vx *= Math.exp(-PLAYER.friction * dt);
    p.vy *= Math.exp(-PLAYER.friction * dt);
    p.moving = false;
    return;
  }
  const gassed = p.stamina < STAMINA.gassedBelow;
  const top = (sprint ? PLAYER.sprintSpeed : PLAYER.maxSpeed) * (gassed ? STAMINA.gassedSpeedFactor : 1);
  const nx = dx / dist;
  const ny = dy / dist;
  p.vx += nx * PLAYER.accel * dt;
  p.vy += ny * PLAYER.accel * dt;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > top) {
    p.vx = (p.vx / speed) * top;
    p.vy = (p.vy / speed) * top;
  }
  p.faceX = nx;
  p.faceY = ny;
  p.moving = speed > 40;
  if (sprint && speed > 60) {
    p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
  }
}

function restPlayer(p, dt) {
  const rate = p.moving ? STAMINA.regenMoving : STAMINA.regen;
  p.stamina = Math.min(STAMINA.max, p.stamina + rate * dt);
}

function separate(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function keeperTarget(keeper, ball, dt) {
  const goalX = defendGoalX(keeper.side);
  const inward = keeper.side === 'home' ? 26 : -26;
  const lineX = goalX + inward;
  // Stand on the line between the ball and the middle of the goal.
  const goalY = 360;
  const t = Math.min(1, Math.abs(ball.x - goalX) / 600);
  const targetY = goalY + (ball.y - goalY) * (0.35 + 0.45 * t);
  const clampedY = Math.max(360 - 66, Math.min(360 + 66, targetY));
  // A shot flying at our goal: dive at its line — but only after a reaction
  // beat, and toward a guessed spot, so a well-placed shot to the corner
  // beats the keeper. A slow ball gives him time; a struck one does not.
  if (ball.state === BALL_FLYING && ball.vx !== 0 && ball.flightTime > 0.12) {
    const toward = keeper.side === 'home' ? ball.vx < 0 : ball.vx > 0;
    const dist = Math.abs(ball.x - goalX);
    if (toward && dist < 300) {
      if (!keeper.diving) {
        keeper.diving = true;
        keeper.diveError = (Math.random() - 0.5) * 56;
      }
      const time = Math.max(0.05, dist / Math.max(60, Math.abs(ball.vx)));
      const interceptY = ball.y + ball.vy * time + keeper.diveError;
      movePlayer(keeper, lineX + (keeper.side === 'home' ? 14 : -14), interceptY, dt, false);
      return;
    }
  }
  if (ball.state !== BALL_FLYING) {
    keeper.diving = false;
    keeper.diveError = 0;
  }
  movePlayer(keeper, lineX, clampedY, dt, false);
}

/** Where an outfield player wants to be when their team does not have the ball. */
function supportSpot(p, ball, attacking) {
  const cx = pitchCentre().x;
  const shiftX = (ball.x - cx) * 0.32;
  const shiftY = (ball.y - 360) * 0.25;
  const push = attacking ? 70 : -30;
  const dir = p.side === 'home' ? 1 : -1;
  return {
    x: p.anchorX + shiftX + dir * push,
    y: p.anchorY + shiftY,
  };
}

function nearestOpponent(p, opponents) {
  let best = null;
  let bestD = Infinity;
  for (const o of opponents) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return { player: best, dist: bestD };
}

/**
 * Step every player one tick. `input` is the human input (only the controlled
 * home player uses it); `intents` collects away-side decisions (pass / shoot)
 * for the match to execute. Returns tackle events for the match to announce.
 */
export function stepPlayers(teams, ball, dt, input, intents) {
  const players = allPlayers(teams);
  const controlled = pickControlled(teams, ball);
  for (const p of teams.home) p.controlled = p === controlled;

  const ownerSide = ball.owner ? ball.owner.side : null;
  const ballLoose = !ball.owner;

  for (const p of players) {
    if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
    if (p.catchCooldown > 0) p.catchCooldown -= dt;

    if (p.role === 'keeper') {
      keeperTarget(p, ball, dt);
      // A keeper who caught the ball punts it upfield after a beat.
      if (ball.owner === p) {
        p.puntTimer += dt;
        if (p.puntTimer > 1.0) {
          p.puntTimer = 0;
          const target = p.side === 'home' ? teams.home[3] : teams.away[3];
          const angle = Math.atan2(target.y - p.y, target.x - p.x);
          kickBall(ball, p.x, p.y, angle, 640, 90, p);
          intents.push({ type: 'punt', player: p });
        }
      } else {
        p.puntTimer = 0;
      }
      continue;
    }

    if (p.controlled) {
      const keys = input.keysVector();
      if (keys) {
        movePlayer(p, p.x + keys.x * 60, p.y + keys.y * 60, dt, input.sprint);
        input.clearMoveTarget();
      } else if (input.moveTarget) {
        const t = input.moveTarget;
        movePlayer(p, t.x, t.y, dt, input.sprint);
      } else {
        p.vx *= Math.exp(-PLAYER.friction * dt);
        p.vy *= Math.exp(-PLAYER.friction * dt);
        p.moving = Math.hypot(p.vx, p.vy) > 40;
      }
      if (input.sprint && p.moving) p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
      else restPlayer(p, dt);
      continue;
    }

    // --- AI ---
    const opponents = p.side === 'home' ? teams.away : teams.home;
    const mates = p.side === 'home' ? teams.home : teams.away;
    const hasBall = ownerSide === p.side;
    const isCarrier = ball.owner === p;

    if (isCarrier) {
      // Dribble at the goal, steering around the nearest defender.
      const goalX = attackGoalX(p.side);
      const goalY = 360;
      const near = nearestOpponent(p, opponents);
      let tx = goalX;
      let ty = goalY + (p.y > 360 ? -30 : 30);
      if (near.player && near.dist < 90) {
        // Swerve away from the defender.
        const away = Math.atan2(p.y - near.player.y, p.x - near.player.x);
        tx = p.x + Math.cos(away) * 120 + (goalX - p.x) * 0.4;
        ty = p.y + Math.sin(away) * 120;
      }
      const distGoal = Math.hypot(goalX - p.x, goalY - p.y);
      const pressured = near.player && near.dist < 46;
      if (distGoal < 280 && !pressured) {
        intents.push({ type: 'shoot', player: p, power: 0.75 + Math.random() * 0.25 });
      } else if (pressured) {
        // Pass to the mate furthest from any opponent.
        let bestMate = null;
        let bestScore = -Infinity;
        for (const m of mates) {
          if (m === p || m.role === 'keeper') continue;
          const foe = nearestOpponent(m, opponents);
          const score = foe.dist - Math.hypot(m.x - p.x, m.y - p.y) * 0.4;
          if (score > bestScore) {
            bestScore = score;
            bestMate = m;
          }
        }
        if (bestMate) intents.push({ type: 'pass', player: p, target: bestMate });
        else movePlayer(p, tx, ty, dt, true);
      } else {
        movePlayer(p, tx, ty, dt, distGoal < 320);
      }
      restPlayer(p, dt);
      continue;
    }

    if (hasBall || ballLoose) {
      // Chase the ball when nearest to it; otherwise hold a support spot.
      let nearest = true;
      for (const m of mates) {
        if (m === p || m.role === 'keeper' || m.controlled) continue;
        if (Math.hypot(m.x - ball.x, m.y - ball.y) < Math.hypot(p.x - ball.x, p.y - ball.y) - 12) {
          nearest = false;
          break;
        }
      }
      if (nearest) {
        const lead = 0.12;
        movePlayer(p, ball.x + ball.vx * lead, ball.y + ball.vy * lead, dt, true);
      } else {
        const spot = supportSpot(p, ball, hasBall);
        movePlayer(p, spot.x, spot.y, dt, false);
      }
    } else {
      // Opponent has it: press if nearest, else drop goal-side.
      let nearest = true;
      for (const m of mates) {
        if (m === p || m.role === 'keeper' || m.controlled) continue;
        if (Math.hypot(m.x - ball.x, m.y - ball.y) < Math.hypot(p.x - ball.x, p.y - ball.y) - 12) {
          nearest = false;
          break;
        }
      }
      if (nearest) {
        movePlayer(p, ball.x, ball.y, dt, true);
      } else {
        const spot = supportSpot(p, ball, false);
        movePlayer(p, spot.x, spot.y, dt, false);
      }
    }
    restPlayer(p, dt);
  }

  // Integrate positions.
  for (const p of players) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const clamped = clampToPitch(p.x, p.y, PLAYER.radius + 2);
    if (clamped.x !== p.x) p.vx = 0;
    if (clamped.y !== p.y) p.vy = 0;
    p.x = clamped.x;
    p.y = clamped.y;
    if (Math.hypot(p.vx, p.vy) > 20) {
      p.faceX = p.vx / Math.hypot(p.vx, p.vy);
      p.faceY = p.vy / Math.hypot(p.vx, p.vy);
    }
  }
  separate(players);

  // Tackling: an opponent glued to the carrier pops the ball loose.
  const tackles = [];
  if (ball.owner) {
    const carrier = ball.owner;
    let presser = null;
    let bestD = Infinity;
    const foes = carrier.side === 'home' ? teams.away : teams.home;
    for (const f of foes) {
      if (f.role === 'keeper' || f.tackleCooldown > 0) continue;
      const d = Math.hypot(f.x - carrier.x, f.y - carrier.y);
      if (d < PLAYER.radius * 2 + 6 && d < bestD) {
        bestD = d;
        presser = f;
      }
    }
    if (presser) {
      if (carrier.presser !== presser) {
        carrier.presser = presser;
        carrier.pressTime = 0;
      }
      carrier.pressTime += dt;
      if (carrier.pressTime >= PLAYER.tackleTime) {
        carrier.pressTime = 0;
        carrier.presser = null;
        presser.tackleCooldown = PLAYER.tackleCooldown;
        const angle = Math.atan2(carrier.y - presser.y, carrier.x - presser.x) + (Math.random() - 0.5);
        looseBall(ball);
        ball.vx = Math.cos(angle) * 260;
        ball.vy = Math.sin(angle) * 260;
        ball.x = carrier.x + Math.cos(angle) * 22;
        ball.y = carrier.y + Math.sin(angle) * 22;
        tackles.push({ tackler: presser, carrier });
      }
    } else {
      carrier.pressTime = 0;
      carrier.presser = null;
    }
  }

  // Pickups: anyone touching a loose, low, settled ball takes it.
  if (!ball.owner && ball.z < 18 && ball.grace <= 0) {
    for (const p of players) {
      if (Math.hypot(p.x - ball.x, p.y - ball.y) < PLAYER.radius + BALL.radius + 4) {
        giveBall(ball, p);
        break;
      }
    }
  }

  return tackles;
}

export { TEAM };
