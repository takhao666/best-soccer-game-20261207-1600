// The crowd: the dots in the stands around the pitch. Each fan has a seat, a
// shirt colour (home, away or neutral) and a jump phase; how high they jump
// follows the match's excitement, so a goal makes the whole stand erupt and a
// quiet spell leaves them sitting. A slow wave rolls around the stands.

import { PITCH } from './config.js';

const STAND_DEPTH = 34;

function seatRings(random, count) {
  const seats = [];
  const left = PITCH.x - STAND_DEPTH;
  const right = PITCH.x + PITCH.width + STAND_DEPTH;
  const top = PITCH.y - STAND_DEPTH;
  const bottom = PITCH.y + PITCH.height + STAND_DEPTH;
  const perimeter = 2 * (right - left) + 2 * (bottom - top);
  for (let i = 0; i < count; i += 1) {
    const d = random.next() * perimeter;
    let x;
    let y;
    if (d < right - left) {
      x = left + d;
      y = top + random.next() * STAND_DEPTH;
    } else if (d < right - left + (bottom - top)) {
      x = right - STAND_DEPTH + random.next() * STAND_DEPTH;
      y = top + (d - (right - left));
    } else if (d < 2 * (right - left) + (bottom - top)) {
      x = left + (d - (right - left) - (bottom - top));
      y = bottom - STAND_DEPTH + random.next() * STAND_DEPTH;
    } else {
      x = left + random.next() * STAND_DEPTH;
      y = top + (d - 2 * (right - left) - (bottom - top));
    }
    const roll = random.next();
    const colour = roll < 0.38 ? '#2f7fe0' : roll < 0.72 ? '#e04a3a' : random.pick(['#f2c94c', '#f4f7f2', '#37b24d', '#ff8fab']);
    seats.push({ x, y, colour, phase: random.next() * Math.PI * 2, size: 2.4 + random.next() * 1.8 });
  }
  return seats;
}

export function createCrowd(random) {
  return {
    seats: seatRings(random, 620),
    waveTime: 0,
  };
}

export function stepCrowd(crowd, dt, excitement) {
  crowd.waveTime += dt * (0.6 + excitement * 1.6);
}

/** How high a fan jumps right now: excitement plus the travelling wave. */
export function fanLift(seat, crowd, excitement, time) {
  const wave = Math.sin(crowd.waveTime * 2 + seat.x * 0.012 + seat.y * 0.012);
  const jump = Math.max(0, Math.sin(time * 9 + seat.phase)) * excitement;
  return jump * 7 + Math.max(0, wave) * excitement * 3;
}
