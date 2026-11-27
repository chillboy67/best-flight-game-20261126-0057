// Boot and the one loop: input is read every frame, the flight model advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and game over. M picks the mission on the title screen.
//
// ?shot=start|play|end (with &mission=N) stages that scene instead of running
// the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createFlight, EVENT_CRASHED, EVENT_LANDED, EVENT_RING } from './flight.js';
import { missionCount } from './missions.js';
import {
  ACTION_CONFIRM,
  ACTION_MISSION_NEXT,
  ACTION_PAUSE,
  ACTION_RESTART,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const missionParam = Number.parseInt(params.get('mission') ?? '', 10);
const missionIndex = Number.isInteger(missionParam) ? missionParam % missionCount() : 0;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let flight = createFlight(missionIndex);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, flight);
  let painted = 0;
  function paint() {
    renderer.draw(flight.state, scene.screen, scene.best, missionIndex);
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
  let mission = missionIndex;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    flight.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Flying ${flight.mission.name}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const total = flight.state.score + (flight.state.plane.landed ? Math.max(0, Math.round(600 - flight.state.elapsed)) * 2 : 0);
    if (total > best) {
      best = total;
      saveBest(best);
    }
    announce(
      flight.state.plane.landed
        ? `Mission complete. Score ${total}. Best ${best}.`
        : `Flight over. Score ${flight.state.score}. Best ${best}.`,
    );
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MISSION_NEXT && screen === SCREEN_TITLE) {
      mission = (mission + 1) % missionCount();
      flight = createFlight(mission);
      announce(`Mission: ${flight.mission.name}.`);
    } else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Flying.');
    } else if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_OVER)) {
      startGame();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const events = flight.step(STEP, input.controls());
    if (events & EVENT_RING) announce(flight.state.message);
    else if (events & EVENT_LANDED) endGame();
    else if (events & EVENT_CRASHED) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(flight.state, screen, best, mission);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Skyline Courier. Press Space or click to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
