// The island the game flies over: a deterministic heightfield, a river, a road,
// patchwork fields and one flat airfield with a runway. Nothing here draws;
// the renderer asks for a height and a ground colour at any (x, z).

import { PALETTE, RUNWAY } from './config.js';
import { hash2 } from './random.js';

/** Fixed hills: [x, z, radius, height]. */
const HILLS = [
  [-900, 300, 520, 120],
  [1000, 800, 620, 140],
  [-400, 1500, 460, 100],
  [1400, -900, 560, 110],
  [-1300, -1100, 500, 95],
  [300, 1900, 700, 120],
];

function riverX(z) {
  return 900 + 300 * Math.sin(z * 0.0006);
}

function smooth(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function terrainHeight(x, z) {
  let h = 42;
  h += 34 * Math.sin(x * 0.0011 + 1.7) * Math.cos(z * 0.0009);
  h += 24 * Math.sin(x * 0.0023) * Math.sin(z * 0.0016 + 0.6);
  h += 12 * Math.sin((x + z) * 0.0041 + 2.0);
  for (let i = 0; i < HILLS.length; i += 1) {
    const hill = HILLS[i];
    const dx = (x - hill[0]) / hill[2];
    const dz = (z - hill[1]) / hill[2];
    const d2 = dx * dx + dz * dz;
    if (d2 < 1) h += hill[3] * (1 - d2) * (1 - d2);
  }
  // The river carves a low channel.
  const riverDistance = Math.abs(x - riverX(z));
  if (riverDistance < 90) h = Math.min(h, 3 + riverDistance * 0.25);
  // The airfield is flat ground around the runway.
  const airfield = smooth(1 - Math.max(Math.abs(x - RUNWAY.x) / 320, Math.abs(z - 0) / 950));
  h = h * (1 - airfield) + RUNWAY.height * airfield;
  return h;
}

export function isWater(x, z) {
  return Math.abs(x - riverX(z)) < 55;
}

export function isRunway(x, z) {
  return (
    Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth &&
    z >= RUNWAY.zMin &&
    z <= RUNWAY.zMax
  );
}

/** Ground colour at a point: fields, water, rock on the high hills, road, runway. */
export function groundColour(x, z) {
  if (isRunway(x, z)) {
    if (Math.abs(x - RUNWAY.x) < 2.5 && ((z % 60) + 60) % 60 < 34) return PALETTE.runwayLine;
    if (z > RUNWAY.zMin + 10 && z < RUNWAY.zMin + 60 && Math.abs(x) > 8 && Math.abs(x) < 26) return PALETTE.runwayLine;
    return PALETTE.runway;
  }
  if (isWater(x, z)) return PALETTE.water;
  const h = terrainHeight(x, z);
  if (h > 118) return PALETTE.rock;
  if (Math.abs(x - riverX(z)) < 80) return PALETTE.sand;
  if (Math.abs(x - 450) < 7 && z > -1800 && z < 1800) return PALETTE.road;
  const cell = hash2(Math.floor(x / 230), Math.floor(z / 230));
  return PALETTE.field[Math.floor(cell * PALETTE.field.length)];
}

/** Distance to the runway centreline, for the landing-quality bonus. */
export function runwayOffset(x) {
  return Math.abs(x - RUNWAY.x);
}
