// The screenshot scenes behind ?shot=cover|scan|mine|win. Each one plays the
// real rules forward from a fresh sector, steered by a simple autopilot that
// flies to a world, scans it, mines it or finishes the whole mission, so the
// frame is what real play looks like and the same seed always gives the same
// frame. Nothing here is drawn by hand: the renderer paints the live state.
import { MISSION, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, SHIP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';

const STEP = 1 / 60;
const SCAN_HOLD = 0.55;
const MINE_ORE = 45;
const WIN_LIMIT_SECONDS = 900;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function angleDifference(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Steer toward (x, y) and arrive, not orbit: the wanted velocity points at
 * the target and shrinks as the ship closes in, so the ship brakes itself
 * into a stop instead of rushing past at full speed. Returns the frame's
 * input. `arriveDist` is the distance from the target to hold at.
 */
function steerTo(state, x, y, arriveDist) {
  const ship = state.ship;
  const dx = x - ship.x;
  const dy = y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < 1) return { thrust: false, brake: speed > 40, turn: 0, scan: false };
  // Wanted velocity: toward the target, fast far away, a crawl up close.
  const wantedSpeed = Math.min(SHIP.maxSpeed * 0.7, Math.max(0, dist - arriveDist) * 0.9 + 20);
  const errorX = (dx / dist) * wantedSpeed - ship.vx;
  const errorY = (dy / dist) * wantedSpeed - ship.vy;
  const error = Math.hypot(errorX, errorY);
  if (error < 8) return { thrust: false, brake: dist < arriveDist + 40 && speed > 50, turn: 0, scan: false };
  const wanted = Math.atan2(errorY, errorX);
  const diff = angleDifference(wanted, ship.angle);
  const turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  const thrust = Math.abs(diff) < 0.7 && error > 25;
  const brake = error < 25 && dist < arriveDist + 40 && speed > 60;
  return { thrust, brake, turn, scan: false };
}

function nearestUnsurveyed(state) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of state.planets) {
    if (planet.surveyed) continue;
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
    if (d < bestDist) {
      bestDist = d;
      best = planet;
    }
  }
  return best;
}

function nearestOreWorld(state) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of state.planets) {
    if (planet.oreLeft <= 0) continue;
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
    if (d < bestDist) {
      bestDist = d;
      best = planet;
    }
  }
  return best;
}

function nearestStation(state) {
  let best = null;
  let bestDist = Infinity;
  for (const station of state.stations) {
    const d = distance(state.ship.x, state.ship.y, station.x, station.y);
    if (d < bestDist) {
      bestDist = d;
      best = station;
    }
  }
  return best;
}

/** Fly to a world and hold E until its survey completes. */
function flyAndScan(world, planet, maxSeconds) {
  const state = world.state;
  for (let index = 0; index < maxSeconds / STEP; index += 1) {
    const input = steerTo(state, planet.x, planet.y, planet.radius + 120);
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y) - planet.radius;
    if (d < MISSION.scanRange && !planet.surveyed) input.scan = true;
    const events = world.step(STEP, input, null);
    if (planet.surveyed || events & EVENT_OVER) return planet.surveyed;
  }
  return planet.surveyed;
}

/** Fly to a world, hang slow beside it and let the beam work. */
function flyAndMine(world, planet, oreTarget, maxSeconds) {
  const state = world.state;
  const startOre = state.ore;
  for (let index = 0; index < maxSeconds / STEP; index += 1) {
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y) - planet.radius;
    let input;
    if (d > MISSION.mineRange - 20) {
      input = steerTo(state, planet.x, planet.y, planet.radius + 90);
    } else {
      // Close and slow: kill speed and let the beam engage.
      input = { thrust: false, brake: true, turn: 0, scan: false };
    }
    const events = world.step(STEP, input, null);
    if (state.ore - startOre >= oreTarget || events & EVENT_OVER) return state.ore - startOre;
  }
  return state.ore - startOre;
}

/** Dock at a station until the tanks are full again. */
function flyAndRefuel(world, station, maxSeconds) {
  const state = world.state;
  for (let index = 0; index < maxSeconds / STEP; index += 1) {
    const input = steerTo(state, station.x, station.y, 60);
    const events = world.step(STEP, input, null);
    if (state.ship.fuel >= SHIP.fuelMax - 1 || events & EVENT_OVER) return true;
  }
  return state.ship.fuel >= SHIP.fuelMax - 1;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best rating to show. Cover: mid-flight at the ringed giant, one world
 * surveyed and the log filling. Scan: a survey half done. Mine: the beam
 * pulling ore. Win: the whole mission, played through.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  const giant = state.planets.find((planet) => planet.ring) ?? state.planets[0];

  if (name === 'scan') {
    flyAndScan(world, giant, 90);
    // Re-open the survey and freeze it half done: the ring shows mid-scan.
    const planet = state.planets.find((p) => p.name === giant.name);
    if (planet && planet.surveyed) {
      // Un-survey it for the shot, and take the reward and the log line
      // back with it, so the frame stays honest: 0 surveyed, mid-scan.
      planet.surveyed = false;
      state.surveyed -= 1;
      state.credits -= 40;
      state.log = state.log.filter((entry) => !entry.text.startsWith(`Surveyed ${planet.name}`));
      state.scanTarget = planet;
      state.scanProgress = SCAN_HOLD;
    }
    return { screen: SCREEN_PLAY, best: '' };
  }

  if (name === 'mine') {
    flyAndScan(world, giant, 90);
    flyAndMine(world, giant, MINE_ORE, 120);
    return { screen: SCREEN_PLAY, best: '' };
  }

  if (name === 'win') {
    const home = state.stations.find((station) => station.kind === 'home');
    const startedAt = state.time;
    for (let index = 0; index < WIN_LIMIT_SECONDS / STEP; index += 1) {
      if (state.won || state.over) break;
      if (state.time - startedAt > WIN_LIMIT_SECONDS) break;
      if (state.ship.fuel < 50) {
        flyAndRefuel(world, nearestStation(state), 120);
        continue;
      }
      const next = nearestUnsurveyed(state);
      if (next) {
        flyAndScan(world, next, 120);
        continue;
      }
      if (state.ore < MISSION.oreGoal) {
        const oreWorld = nearestOreWorld(state);
        if (oreWorld) flyAndMine(world, oreWorld, MISSION.oreGoal - state.ore, 150);
        continue;
      }
      // Full tanks before the long flight home: running dry on the last
      // leg is how a finished survey is lost.
      if (state.ship.fuel < 70) {
        flyAndRefuel(world, nearestStation(state), 120);
        continue;
      }
      flyAndRefuel(world, home, 150);
    }
    if (state.won) return { screen: SCREEN_WIN, best: world.rating() };
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: '' };
  }

  // Cover: survey the ringed giant, then hold a vantage point beside it, so
  // the frame shows the rings, the ship, the log and the full HUD at once.
  flyAndScan(world, giant, 90);
  const vantageX = giant.x + giant.radius + 230;
  const vantageY = giant.y + 130;
  for (let index = 0; index < 8 / STEP; index += 1) {
    const input = steerTo(state, vantageX, vantageY, 40);
    if (world.step(STEP, input, null) & EVENT_OVER) break;
  }
  for (let index = 0; index < 2 / STEP; index += 1) {
    world.step(STEP, { thrust: false, brake: true, turn: 0, scan: false }, null);
  }
  return { screen: SCREEN_PLAY, best: '' };
}
