// Mission flow: which ring is next, how far away it is, and the debrief lines
// the end screen shows. The rings themselves live in config.js.

import { MISSIONS, SCORES } from './config.js';

export function missionCount() {
  return MISSIONS.length;
}

export function missionName(index) {
  return MISSIONS[index % MISSIONS.length].name;
}

export function missionBrief(index) {
  return MISSIONS[index % MISSIONS.length].brief;
}

/** The next ring to fly through, or null when the course is done. */
export function nextRing(state) {
  return state.mission.rings[state.ringIndex] ?? null;
}

/** Straight-line distance in metres from the plane to the next ring. */
export function distanceToRing(state) {
  const ring = nextRing(state);
  if (!ring) return 0;
  const dx = state.plane.x - ring.x;
  const dy = state.plane.y - ring.y;
  const dz = state.plane.z - ring.z;
  return Math.round(Math.sqrt(dx * dx + dy * dy + dz * dz));
}

/** Time bonus: the faster the sortie, the more it is worth, down to zero. */
export function timeBonus(state) {
  if (!state.plane.landed) return 0;
  return Math.max(0, Math.round(600 - state.elapsed) * SCORES.timeBonus);
}

export function debriefLines(state) {
  const lines = [
    `Rings flown ${state.ringsHit} of ${state.mission.rings.length}`,
    `Time ${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')}`,
    `Fuel left ${Math.round(state.plane.fuel)}%`,
  ];
  if (state.plane.landed) {
    lines.push(`Landing ${Math.round(state.landingQuality * 100)}% on centreline`);
    lines.push(`Time bonus +${timeBonus(state)}`);
  }
  lines.push(`Score ${state.score + timeBonus(state)}`);
  return lines;
}
