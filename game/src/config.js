// Skyline Courier: every tuning number and colour in one place.
// The world is metres: x east, z north, y altitude above datum. Heading 0 flies north (+z).
// The game is a chase-view flight game: fly the rings, mind fuel, land on the runway.

export const VIEW = { width: 1280, height: 720, fov: 1.22 };

export const PLANE = {
  maxSpeed: 92,
  minSpeed: 24,
  accel: 26,
  drag: 0.12,
  maxBank: 0.96,
  bankRate: 2.4,
  pitchUp: 0.26,
  pitchDown: -0.21,
  pitchRate: 1.6,
  climbFactor: 1.0,
  stallSpeed: 30,
  gearSpeed: 55,
  fuelBurn: 0.32,
  crashVs: 7,
};

export const RUNWAY = {
  x: 0,
  zMin: -600,
  zMax: 600,
  halfWidth: 30,
  height: 4,
};

/** Ring radius in metres; a ring counts when the plane passes within it. */
export const RING_RADIUS = 42;

export const MISSIONS = [
  {
    id: 'harbor-loop',
    name: 'Harbor Loop',
    brief: 'Eight rings around the airfield, then put her down on runway 36.',
    fuel: 100,
    start: { x: 0, y: 300, z: -1900, heading: 0, speed: 62 },
    rings: [
      { x: 280, y: 260, z: -1100 },
      { x: 620, y: 290, z: -300 },
      { x: 480, y: 250, z: 500 },
      { x: -120, y: 230, z: 950 },
      { x: -640, y: 270, z: 450 },
      { x: -620, y: 290, z: -450 },
      { x: -280, y: 250, z: -1100 },
      { x: 0, y: 160, z: -1500 },
    ],
  },
  {
    id: 'canyon-slalom',
    name: 'Canyon Slalom',
    brief: 'Seven low rings through the western hills. Stay low, stay alive.',
    fuel: 100,
    start: { x: -500, y: 170, z: -1400, heading: 0, speed: 58 },
    rings: [
      { x: -700, y: 150, z: -700 },
      { x: -950, y: 170, z: 0 },
      { x: -750, y: 140, z: 700 },
      { x: -420, y: 160, z: 1100 },
      { x: -650, y: 130, z: 500 },
      { x: -900, y: 150, z: -200 },
      { x: -350, y: 140, z: -900 },
    ],
  },
  {
    id: 'dawn-delivery',
    name: 'Dawn Delivery',
    brief: 'Ten rings east across the river, on a tight tank. Land before the fuel gauge does.',
    fuel: 72,
    start: { x: 0, y: 300, z: -1900, heading: 0, speed: 62 },
    rings: [
      { x: 350, y: 270, z: -1200 },
      { x: 800, y: 280, z: -500 },
      { x: 1100, y: 260, z: 200 },
      { x: 900, y: 240, z: 900 },
      { x: 500, y: 250, z: 1300 },
      { x: 100, y: 230, z: 900 },
      { x: 550, y: 260, z: 300 },
      { x: 1000, y: 270, z: -300 },
      { x: 600, y: 240, z: -1000 },
      { x: 0, y: 160, z: -1500 },
    ],
  },
];

export const SCORES = { ring: 100, landing: 400, timeBonus: 2, centreBonus: 150 };

export const PALETTE = {
  skyTop: '#2b5d8a',
  skyMid: '#7fb2d9',
  skyLow: '#d9e8ef',
  sun: '#ffe9a8',
  cloud: 'rgba(255,255,255,0.85)',
  field: ['#6a8f3c', '#7ba24a', '#5d8438', '#8aa653', '#b59a4e', '#a8873f', '#74994d'],
  water: '#3f6f8e',
  rock: '#8a8378',
  sand: '#c2b280',
  road: '#5a5a58',
  runway: '#33373d',
  runwayLine: '#e8e6da',
  ringNext: '#ffb02e',
  ringDone: '#58d68d',
  ringFar: '#9fb6c6',
  panel: '#171c22',
  panelEdge: '#2e3844',
  text: '#eef1f5',
  muted: '#9aa5b1',
  amber: '#ffb02e',
  red: '#e5534b',
  green: '#58d68d',
  cyan: '#4fc3f7',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'skyline-courier.best';
export const STEP = 1 / 60;
