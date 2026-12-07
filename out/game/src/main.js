// Boot and the one loop: input is read every frame, the match advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and full time.
//
// ?seed=N fixes the crowd and kick-off jitter. ?shot=title|action|goal|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT_RELEASE, createInput } from './input.js';
import { createMatch, applyHumanAction, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_SAVE, EVENT_TACKLE, PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, resetMatch, scoreLine, stepMatch } from './match.js';
import { createCrowd, stepCrowd } from './crowd.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const audio = createAudio();
const match = createMatch(random);
const crowd = createCrowd(random);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match, crowd, scene.screen, scene.best, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    resetMatch(match);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Azure versus Crimson. Two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const margin = match.scoreHome - match.scoreAway;
    if (margin > 0) {
      const result = `won ${match.scoreHome}–${match.scoreAway}`;
      const bestMargin = Number.parseInt((best.match(/won (\d+)–(\d+)/) ?? [])[1] ?? '0', 10) - Number.parseInt((best.match(/won (\d+)–(\d+)/) ?? [])[2] ?? '0', 10);
      if (Number.isNaN(bestMargin) || margin > bestMargin) {
        best = result;
        saveBest(best);
      }
    }
    announce(`Full time. ${scoreLine(match)}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.cheer();
      announce(`Goal! ${scoreLine(match)}.`);
    }
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_TACKLE) audio.bounce();
    if (events & EVENT_KICK) audio.kick(match.charge);
    if (events & EVENT_FULLTIME) {
      audio.whistle(true);
      endGame();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen === SCREEN_PLAY && match.phase === PHASE_PLAY) {
      if (actions & ACTION_PASS) handleEvents(applyHumanAction(match, 'pass', input));
      if (actions & ACTION_SHOOT_RELEASE) handleEvents(applyHumanAction(match, 'shoot', input));
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const events = stepMatch(match, STEP, input);
    stepCrowd(crowd, STEP, match.crowd);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += 1 / 60;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // The crowd still breathes on the title and full-time screens.
      stepCrowd(crowd, 1 / 60, match.crowd);
    }
    renderer.draw(match, crowd, screen, best, time);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A debug handle for automated play-testing: the match state and the
  // current screen, readable from the console. It changes nothing in play.
  window.__pocketStriker = {
    match,
    get screen() {
      return screen;
    },
  };

  announce('Pocket Striker Cup. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
