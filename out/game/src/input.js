// Keyboard and mouse input. Held keys steer the controlled player; one-shot
// presses (shoot charge, pass, pause, confirm) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost or counted twice.
// A mouse click on the pitch sets a move target; the player runs there until a
// key is pressed. Clicking also works on the title and full-time screens.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT_RELEASE = 8;
export const ACTION_MUTE = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const PASS = new Set(['KeyX', 'KeyK']);
const SHOOT = new Set(['Space']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  const keys = { up: false, down: false, left: false, right: false, sprint: false };
  let actions = 0;
  let shooting = false;
  let moveTarget = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) keys.up = true;
    else if (DOWN.has(event.code)) keys.down = true;
    else if (LEFT.has(event.code)) keys.left = true;
    else if (RIGHT.has(event.code)) keys.right = true;
    else if (SPRINT.has(event.code)) keys.sprint = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) shooting = true;
    } else return;
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) moveTarget = null;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) keys.up = false;
    else if (DOWN.has(event.code)) keys.down = false;
    else if (LEFT.has(event.code)) keys.left = false;
    else if (RIGHT.has(event.code)) keys.right = false;
    else if (SPRINT.has(event.code)) keys.sprint = false;
    else if (SHOOT.has(event.code) && shooting) {
      shooting = false;
      actions |= ACTION_SHOOT_RELEASE;
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    keys.up = keys.down = keys.left = keys.right = keys.sprint = false;
    shooting = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    moveTarget = toLogical(event);
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Steering from keys (-1..1 each axis), or null when no key is held. */
    keysVector() {
      const x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const y = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (x === 0 && y === 0) return null;
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    get sprint() {
      return keys.sprint;
    },
    get charging() {
      return shooting;
    },
    /** The mouse move target, or null when the player steers with keys. */
    get moveTarget() {
      return moveTarget;
    },
    clearMoveTarget() {
      moveTarget = null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
