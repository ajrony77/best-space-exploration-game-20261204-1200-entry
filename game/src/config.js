// Vela Drift: tuning and sector constants. One place for every number the
// world, the renderer and the screenshot autopilot agree on.
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;
export const STEP = 1 / 60;
export const BEST_KEY = 'vela-drift-best';

// The sector is much bigger than one screen; the camera follows the ship.
export const SECTOR_WIDTH = 6400;
export const SECTOR_HEIGHT = 4200;

// Ship handling: thrust you can feel, drift you have to manage.
export const SHIP = {
  radius: 16,
  turnSpeed: 3.4,
  thrust: 260,
  brake: 320,
  maxSpeed: 340,
  drag: 0.12,
  fuelMax: 100,
  fuelBurn: 2.6,
  hullMax: 100,
};

// What a survey run is for: chart every world, bring home the ore.
export const MISSION = {
  planetsToSurvey: 7,
  oreGoal: 150,
  scanSeconds: 2.0,
  scanRange: 210,
  mineRange: 150,
  mineRate: 9,
  dockRange: 130,
};

// The seven worlds of the Vela Drift, in the order the chart lists them.
// Names, colours and resources are the game's own fiction.
export const PLANET_DEFS = [
  { name: 'Thren', type: 'Ember world', resource: 'Ferrite ore', ore: 60, colour: '#e2603a', ring: false, size: 74 },
  { name: 'Kaelith', type: 'Ringed gas giant', resource: 'Helium-3', ore: 80, colour: '#e8b45a', ring: true, size: 110 },
  { name: 'Voss Prime', type: 'Ocean world', resource: 'Water ice', ore: 50, colour: '#3f8fd2', ring: false, size: 82 },
  { name: 'Mirell', type: 'Jungle world', resource: 'Xenocrystals', ore: 70, colour: '#4fae62', ring: false, size: 66 },
  { name: 'Ostara', type: 'Ice world', resource: 'Titanium', ore: 55, colour: '#bcd8e8', ring: false, size: 58 },
  { name: 'Pyrros', type: 'Volcanic world', resource: 'Platinum', ore: 65, colour: '#c93b4a', ring: true, size: 70 },
  { name: 'Halcyon', type: 'Desert world', resource: 'Silica sand', ore: 45, colour: '#d8a05a', ring: false, size: 62 },
];

export const STATION_DEFS = [
  { name: 'Beacon Anchorage', kind: 'home', x: 700, y: 2100 },
  { name: 'Outpost K-7', kind: 'outpost', x: 5700, y: 900 },
];

// Asteroid belts and drifting fuel pods, placed by the seeded random.
export const ASTEROID_COUNT = 36;
export const POD_COUNT = 10;
export const POD_FUEL = 35;

// Screen ids the renderer and the main loop share.
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';
