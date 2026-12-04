// The sector itself: what is where, how the ship flies, and what a survey
// run earns. The renderer only paints this state; nothing here draws.
import {
  ASTEROID_COUNT,
  MISSION,
  PLANET_DEFS,
  POD_COUNT,
  POD_FUEL,
  SECTOR_HEIGHT,
  SECTOR_WIDTH,
  SHIP,
  STATION_DEFS,
} from './config.js';

// Event bits the main loop reads after each step.
export const EVENT_NONE = 0;
export const EVENT_SCAN = 1;
export const EVENT_MINE = 2;
export const EVENT_HIT = 4;
export const EVENT_FUEL_LOW = 8;
export const EVENT_DOCK = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function angleTo(fromX, fromY, toX, toY) {
  return Math.atan2(toY - fromY, toX - fromX);
}

function angleDifference(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Place the planets on a loose ring so no two worlds crowd each other. */
function placePlanets(random) {
  const placed = [];
  const centreX = SECTOR_WIDTH / 2;
  const centreY = SECTOR_HEIGHT / 2;
  for (let index = 0; index < PLANET_DEFS.length; index += 1) {
    const def = PLANET_DEFS[index];
    const angle = (index / PLANET_DEFS.length) * Math.PI * 2 + random.range(-0.3, 0.3);
    const radius = random.range(1150, 1850);
    let x = centreX + Math.cos(angle) * radius;
    let y = centreY + Math.sin(angle) * radius * 0.72;
    x = clamp(x, 500, SECTOR_WIDTH - 500);
    y = clamp(y, 450, SECTOR_HEIGHT - 450);
    placed.push({
      ...def,
      x,
      y,
      radius: def.size,
      surveyed: false,
      discovered: false,
      oreLeft: def.ore,
      // A slow spin and a few surface marks, so each world reads as a place.
      spin: random.range(0.02, 0.08),
      phase: random.range(0, Math.PI * 2),
      craters: Array.from({ length: 5 }, () => ({
        angle: random.range(0, Math.PI * 2),
        dist: random.range(0.2, 0.75),
        size: random.range(0.08, 0.2),
      })),
    });
  }
  return placed;
}

function placeAsteroids(random, planets) {
  const rocks = [];
  for (let index = 0; index < ASTEROID_COUNT; index += 1) {
    // Two belts: one hugging the inner sector, one out past the far worlds.
    const belt = index % 2 === 0;
    const angle = random.range(0, Math.PI * 2);
    const radius = belt ? random.range(700, 1150) : random.range(2000, 2350);
    const x = clamp(SECTOR_WIDTH / 2 + Math.cos(angle) * radius, 200, SECTOR_WIDTH - 200);
    const y = clamp(SECTOR_HEIGHT / 2 + Math.sin(angle) * radius * 0.7, 200, SECTOR_HEIGHT - 200);
    let clear = true;
    for (const planet of planets) {
      if (distance(x, y, planet.x, planet.y) < planet.radius + 160) clear = false;
    }
    if (!clear) continue;
    rocks.push({
      x,
      y,
      radius: random.range(12, 30),
      vx: random.range(-14, 14),
      vy: random.range(-10, 10),
      spin: random.range(-0.6, 0.6),
      angle: random.range(0, Math.PI * 2),
      seed: random.range(0, 100),
    });
  }
  return rocks;
}

function placePods(random, planets) {
  const pods = [];
  for (let index = 0; index < POD_COUNT; index += 1) {
    const x = random.range(400, SECTOR_WIDTH - 400);
    const y = random.range(400, SECTOR_HEIGHT - 400);
    let clear = true;
    for (const planet of planets) {
      if (distance(x, y, planet.x, planet.y) < planet.radius + 120) clear = false;
    }
    if (!clear) continue;
    pods.push({ x, y, taken: false, bob: random.range(0, Math.PI * 2) });
  }
  return pods;
}

export function createWorld(random) {
  const state = {
    ship: { x: 700, y: 1950, vx: 0, vy: 0, angle: -Math.PI / 2, fuel: SHIP.fuelMax, hull: SHIP.hullMax },
    planets: [],
    stations: [],
    asteroids: [],
    pods: [],
    stars: [],
    ore: 0,
    credits: 0,
    surveyed: 0,
    time: 0,
    scanTarget: null,
    scanProgress: 0,
    mining: null,
    docked: null,
    adrift: 0,
    fuelWarned: false,
    over: false,
    won: false,
    overReason: '',
    log: [],
    thrusting: false,
    beam: 0,
    waypoint: null,
    invulnerable: 0,
  };

  function log(message) {
    const minutes = Math.floor(state.time / 60);
    const seconds = Math.floor(state.time % 60);
    const stamp = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    state.log.unshift({ time: stamp, text: message });
    if (state.log.length > 9) state.log.length = 9;
  }

  function reset() {
    state.planets = placePlanets(random);
    state.stations = STATION_DEFS.map((def) => ({ ...def, radius: 46 }));
    state.asteroids = placeAsteroids(random, state.planets);
    state.pods = placePods(random, state.planets);
    // Three depths of stars, painted with parallax by the renderer.
    state.stars = [];
    for (let layer = 0; layer < 3; layer += 1) {
      for (let index = 0; index < 90 - layer * 20; index += 1) {
        state.stars.push({
          x: random.range(0, SECTOR_WIDTH),
          y: random.range(0, SECTOR_HEIGHT),
          layer,
          size: random.range(0.6, 1.6 + layer * 0.5),
          twinkle: random.range(0, Math.PI * 2),
        });
      }
    }
    state.ship = { x: 700, y: 1950, vx: 0, vy: 0, angle: -Math.PI / 2, fuel: SHIP.fuelMax, hull: SHIP.hullMax };
    state.ore = 0;
    state.credits = 0;
    state.surveyed = 0;
    state.time = 0;
    state.scanTarget = null;
    state.scanProgress = 0;
    state.mining = null;
    state.docked = null;
    state.adrift = 0;
    state.fuelWarned = false;
    state.over = false;
    state.won = false;
    state.overReason = '';
    state.log = [];
    state.thrusting = false;
    state.beam = 0;
    state.waypoint = null;
    state.invulnerable = 0;
    log('Mission start: chart the Vela Drift, bring home the ore.');
    log('Beacon Anchorage: fuel and repairs here. Scan worlds with E.');
  }

  /** The nearest world the ship could scan, or null when none is in range. */
  function scanCandidate() {
    let best = null;
    let bestDist = MISSION.scanRange;
    for (const planet of state.planets) {
      if (planet.surveyed) continue;
      const d = distance(state.ship.x, state.ship.y, planet.x, planet.y) - planet.radius;
      if (d < bestDist) {
        bestDist = d;
        best = planet;
      }
    }
    return best;
  }

  /** The nearest world with ore left that the mining beam can reach. */
  function mineCandidate() {
    let best = null;
    let bestDist = MISSION.mineRange;
    for (const planet of state.planets) {
      if (planet.oreLeft <= 0) continue;
      const d = distance(state.ship.x, state.ship.y, planet.x, planet.y) - planet.radius;
      if (d < bestDist) {
        bestDist = d;
        best = planet;
      }
    }
    return best;
  }

  function dockCandidate() {
    for (const station of state.stations) {
      const d = distance(state.ship.x, state.ship.y, station.x, station.y);
      if (d < MISSION.dockRange) return station;
    }
    return null;
  }

  function surveyPlanet(planet) {
    planet.surveyed = true;
    state.surveyed += 1;
    state.credits += 40;
    log(`Surveyed ${planet.name} (${planet.type}): ${planet.resource} found. +40 cr`);
    return EVENT_SCAN;
  }

  function step(dt, input, autopilot) {
    if (state.over || state.won) return EVENT_NONE;
    let events = EVENT_NONE;
    state.time += dt;
    const ship = state.ship;
    const speed = Math.hypot(ship.vx, ship.vy);

    // Steering: turn with A/D, thrust with W, brake with S; the mouse sets a
    // waypoint the autopilot steers toward while no thrust key is held.
    let thrust = input.thrust;
    let turn = input.turn;
    if (autopilot && !input.thrust && !input.turn) {
      const wanted = angleTo(ship.x, ship.y, autopilot.x, autopilot.y);
      const diff = angleDifference(wanted, ship.angle);
      turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
      const dist = distance(ship.x, ship.y, autopilot.x, autopilot.y);
      thrust = Math.abs(diff) < 0.5 && dist > 60 && speed < SHIP.maxSpeed * 0.85;
    }
    ship.angle += turn * SHIP.turnSpeed * dt;
    state.thrusting = false;
    if (thrust && ship.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
      state.thrusting = true;
    }
    if (input.brake) {
      // Brake damps velocity hard, whatever way the ship is pointing.
      ship.vx *= 1 - Math.min(0.9, 2.4 * dt);
      ship.vy *= 1 - Math.min(0.9, 2.4 * dt);
    }
    ship.vx *= 1 - SHIP.drag * dt;
    ship.vy *= 1 - SHIP.drag * dt;
    const newSpeed = Math.hypot(ship.vx, ship.vy);
    if (newSpeed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / newSpeed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / newSpeed) * SHIP.maxSpeed;
    }
    ship.x = clamp(ship.x + ship.vx * dt, 60, SECTOR_WIDTH - 60);
    ship.y = clamp(ship.y + ship.vy * dt, 60, SECTOR_HEIGHT - 60);

    // Planets turn slowly; asteroids drift and tumble.
    for (const planet of state.planets) planet.phase += planet.spin * dt;
    for (const rock of state.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < 80 || rock.x > SECTOR_WIDTH - 80) rock.vx *= -1;
      if (rock.y < 80 || rock.y > SECTOR_HEIGHT - 80) rock.vy *= -1;
    }
    for (const pod of state.pods) pod.bob += dt;

    // A world entering the scanner's edge is a discovery in its own right.
    for (const planet of state.planets) {
      if (!planet.discovered && distance(ship.x, ship.y, planet.x, planet.y) < planet.radius + 420) {
        planet.discovered = true;
        log(`New world on the scope: ${planet.name}, a ${planet.type.toLowerCase()}.`);
      }
    }

    // Scanning: hold E inside range and the survey completes.
    const candidate = scanCandidate();
    if (input.scan && candidate && ship.fuel > 0) {
      if (state.scanTarget !== candidate) {
        state.scanTarget = candidate;
        state.scanProgress = 0;
      }
      state.scanProgress += dt / MISSION.scanSeconds;
      if (state.scanProgress >= 1) {
        events |= surveyPlanet(candidate);
        state.scanTarget = null;
        state.scanProgress = 0;
      }
    } else {
      state.scanTarget = null;
      state.scanProgress = 0;
    }

    // Mining: the beam engages on its own when the ship hangs slow and close.
    const oreWorld = mineCandidate();
    state.mining = null;
    state.beam = Math.max(0, state.beam - dt * 3);
    if (oreWorld && speed < 90) {
      const mined = Math.min(MISSION.mineRate * dt, oreWorld.oreLeft);
      oreWorld.oreLeft -= mined;
      state.ore += mined;
      state.credits += mined * 0.6;
      state.mining = oreWorld;
      state.beam = 1;
      if (oreWorld.oreLeft <= 0) {
        log(`${oreWorld.name} mined out: ${oreWorld.resource} exhausted.`);
        events |= EVENT_MINE;
      }
    }

    // Fuel pods: fly through one and it tops the tanks up.
    for (const pod of state.pods) {
      if (!pod.taken && distance(ship.x, ship.y, pod.x, pod.y) < 44) {
        pod.taken = true;
        ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + POD_FUEL);
        log(`Fuel pod collected: +${POD_FUEL} fuel.`);
        events |= EVENT_MINE;
      }
    }

    // Docking: slow beside a station and it refuels and patches the hull.
    const station = dockCandidate();
    state.docked = null;
    if (station && speed < 70) {
      state.docked = station;
      if (ship.fuel < SHIP.fuelMax || ship.hull < SHIP.hullMax) {
        ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + 30 * dt);
        ship.hull = Math.min(SHIP.hullMax, ship.hull + 6 * dt);
        events |= EVENT_DOCK;
      }
      // Bringing the full survey home is how the mission ends.
      if (
        station.kind === 'home' &&
        state.surveyed >= MISSION.planetsToSurvey &&
        state.ore >= MISSION.oreGoal
      ) {
        state.won = true;
        log('Survey complete. The Vela Drift is charted — mission accomplished.');
        return events | EVENT_WIN;
      }
    }

    // Asteroid strikes: a hard knock costs hull and throws the ship off. A
    // short grace window after a hit keeps one rock from shredding the hull.
    state.invulnerable = Math.max(0, state.invulnerable - dt);
    for (const rock of state.asteroids) {
      if (state.invulnerable > 0) break;
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.radius + SHIP.radius) {
        const push = angleTo(rock.x, rock.y, ship.x, ship.y);
        ship.vx += Math.cos(push) * 190;
        ship.vy += Math.sin(push) * 190;
        ship.hull -= 10;
        state.invulnerable = 2;
        rock.vx -= Math.cos(push) * 30;
        rock.vy -= Math.sin(push) * 30;
        // Shove the ship clear so one rock cannot hit twice in a row.
        ship.x = rock.x + Math.cos(push) * (rock.radius + SHIP.radius + 2);
        ship.y = rock.y + Math.sin(push) * (rock.radius + SHIP.radius + 2);
        log('Hull strike! Asteroid impact, -10 hull.');
        events |= EVENT_HIT;
        if (ship.hull <= 0) {
          state.over = true;
          state.overReason = 'The Kestrel broke apart in the asteroid belt.';
          return events | EVENT_OVER;
        }
        break;
      }
    }

    // Planets are solid: bounce off them, gently, with no damage.
    for (const planet of state.planets) {
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      if (d < planet.radius + SHIP.radius) {
        const push = angleTo(planet.x, planet.y, ship.x, ship.y);
        ship.x = planet.x + Math.cos(push) * (planet.radius + SHIP.radius + 1);
        ship.y = planet.y + Math.sin(push) * (planet.radius + SHIP.radius + 1);
        const along = ship.vx * Math.cos(push) + ship.vy * Math.sin(push);
        if (along < 0) {
          ship.vx -= along * Math.cos(push) * 1.6;
          ship.vy -= along * Math.sin(push) * 1.6;
        }
      }
    }

    // Fuel is the route decision: warn once, then drift on empty.
    if (ship.fuel < 25 && !state.fuelWarned) {
      state.fuelWarned = true;
      log('Warning: fuel below 25. Find a station or a fuel pod.');
      events |= EVENT_FUEL_LOW;
    }
    if (ship.fuel >= 25) state.fuelWarned = false;
    if (ship.fuel <= 0 && !state.docked) {
      state.adrift += dt;
      if (state.adrift > 6) {
        state.over = true;
        state.overReason = 'Out of fuel, adrift in the dark. The rescue beacon answered too late.';
        return events | EVENT_OVER;
      }
    } else {
      state.adrift = 0;
    }
    return events;
  }

  /** Mission rating from the clock: fast charting earns the S. */
  function rating() {
    if (state.time < 360) return 'S';
    if (state.time < 540) return 'A';
    if (state.time < 780) return 'B';
    return 'C';
  }

  reset();
  return { state, reset, step, scanCandidate, mineCandidate, dockCandidate, rating };
}
