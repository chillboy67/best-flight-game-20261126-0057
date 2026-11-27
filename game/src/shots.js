// The screenshot scenes behind ?shot=start|play|end. Each one flies the real
// rules forward from a fresh flight with a simple autopilot (bank toward the
// next ring, pitch toward its height, throttle for the phase), so the frame is
// what a short game really looks like and the same seed always gives the
// same frame.

import { STEP } from './config.js';
import { EVENT_CRASHED, EVENT_LANDED } from './flight.js';
import { nextRing } from './missions.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { terrainHeight } from './terrain.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 42;
const END_LIMIT_SECONDS = 420;

function clamp(value, low, high) {
  return value < low ? low : value > high ? value : value;
}

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

/** Where the autopilot aims next: the next ring, then a staged runway approach. */
function autopilotTarget(state) {
  const ring = nextRing(state);
  if (ring) {
    const plane = state.plane;
    const dx = ring.x - plane.x;
    const dy = ring.y - plane.y;
    const dz = ring.z - plane.z;
    const near = dx * dx + dy * dy + dz * dz < 350 * 350;
    return { x: ring.x, y: ring.y, z: ring.z, throttle: near ? 0.55 : 0.68 };
  }
  const plane = state.plane;
  // A proper circuit, by position only: fly south downwind, turn back north,
  // descend on final, then follow a glide slope down the runway centreline:
  // the final target is a point 300 m ahead on the slope, never a fixed
  // point, so the plane flies straight down the runway instead of orbiting
  // one spot, and keeps descending until the wheels touch.
  if (plane.z < -1900) return { x: 0, y: 190, z: -2100, throttle: 0.5 };
  if (plane.z < -1150) return { x: 0, y: 150, z: -1150, throttle: 0.5 };
  if (plane.z < -600) return { x: 0, y: 70, z: -600, throttle: 0.48 };
  const ahead = plane.z + 300;
  const slopeY = 6 + Math.max(0, 100 - ahead) * 0.14;
  return { x: 0, y: slopeY, z: ahead, throttle: 0.45 };
}

function autopilot(state) {
  const plane = state.plane;
  const target = autopilotTarget(state);
  const dx = target.x - plane.x;
  const dz = target.z - plane.z;
  const desiredHeading = Math.atan2(dx, dz);
  const headingError = wrapAngle(desiredHeading - plane.heading);
  const bank = clamp(headingError * 1.4, -1, 1);
  let pitch = clamp((target.y - plane.y) / 100, -1, 1);
  // Terrain ahead higher than the plane means climb now, whatever the target says —
  // except on final approach over the airfield, where the glide slope itself
  // takes the plane down to the runway and a climb would spoil the landing.
  const onFinal =
    state.ringIndex >= state.mission.rings.length && Math.abs(plane.x) < 200 && plane.z > -800;
  const aheadX = plane.x + Math.sin(plane.heading) * 300;
  const aheadZ = plane.z + Math.cos(plane.heading) * 300;
  if (!onFinal && plane.y < terrainHeight(aheadX, aheadZ) + 45) pitch = 0.8;
  const throttle = plane.throttle < target.throttle ? 1 : plane.throttle > target.throttle + 0.05 ? -1 : 0;
  return { bank, pitch, throttle };
}

/**
 * Set `flight` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, flight) {
  flight.reset();
  const state = flight.state;
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      flight.step(STEP, { bank: 0, pitch: 0.05, throttle: 0 });
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  let finished = false;
  for (let index = 0; index < limit / STEP; index += 1) {
    const events = flight.step(STEP, autopilot(state));
    if (events & (EVENT_LANDED | EVENT_CRASHED)) {
      finished = true;
      break;
    }
  }
  const over = state.plane.landed || state.plane.crashed;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
