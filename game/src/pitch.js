// Pitch geometry: where everything on the field is, in logical pixels.
// The pitch sits inside the stands; goals stick out past each end line.
// Home attacks to the right (+x), away attacks to the left.

import { PITCH } from './config.js';

export const GOAL_HOME = { x: PITCH.x, y: 360 - PITCH.goalWidth / 2, width: PITCH.goalWidth };
export const GOAL_AWAY = { x: PITCH.x + PITCH.width, y: 360 - PITCH.goalWidth / 2, width: PITCH.goalWidth };

export function pitchLeft() {
  return PITCH.x;
}
export function pitchRight() {
  return PITCH.x + PITCH.width;
}
export function pitchTop() {
  return PITCH.y;
}
export function pitchBottom() {
  return PITCH.y + PITCH.height;
}
export function pitchCentre() {
  return { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
}

/** True when the point is inside the goal mouth of the goal at `goalX` (left or right end). */
export function inGoalMouth(x, y, goalX) {
  const top = 360 - PITCH.goalWidth / 2;
  const bottom = 360 + PITCH.goalWidth / 2;
  if (goalX < 640) return x <= goalX && y > top && y < bottom;
  return x >= goalX && y > top && y < bottom;
}

/** The goal a team attacks: home shoots right, away shoots left. */
export function attackGoalX(side) {
  return side === 'home' ? pitchRight() : pitchLeft();
}

/** The goal a team defends. */
export function defendGoalX(side) {
  return side === 'home' ? pitchLeft() : pitchRight();
}

/** Clamp a point to the pitch (players never leave it). */
export function clampToPitch(x, y, margin) {
  return {
    x: Math.min(pitchRight() - margin, Math.max(pitchLeft() + margin, x)),
    y: Math.min(pitchBottom() - margin, Math.max(pitchTop() + margin, y)),
  };
}

/** Kick-off formation spots for one side, relative to its own half. */
export function formationSpots(side) {
  const cx = pitchCentre().x;
  const cy = 360;
  const dir = side === 'home' ? 1 : -1;
  // Keeper, two defenders, one midfielder, one striker — a 1-2-1-1 shape.
  const rel = [
    { x: -500, y: 0, role: 'keeper' },
    { x: -330, y: -120, role: 'defender' },
    { x: -330, y: 120, role: 'defender' },
    { x: -140, y: 0, role: 'midfielder' },
    { x: -30, y: 0, role: 'striker' },
  ];
  return rel.map((spot) => ({
    x: cx + dir * spot.x,
    y: cy + spot.y,
    role: spot.role,
  }));
}
