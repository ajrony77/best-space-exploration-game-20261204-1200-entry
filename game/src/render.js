// Everything the eye sees: the sector, the ship, the HUD and the screens.
// The renderer reads world state and paints it; it never changes the game.
import {
  MISSION,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WIN,
  SECTOR_HEIGHT,
  SECTOR_WIDTH,
  SHIP,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from './config.js';

const FONT = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";
const FONT_MONO = "'Cascadia Code', Consolas, 'Courier New', monospace";

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function shade(hex, amount) {
  const num = parseInt(hex.slice(1), 16);
  const r = clamp(((num >> 16) & 255) + amount, 0, 255);
  const g = clamp(((num >> 8) & 255) + amount, 0, 255);
  const b = clamp((num & 255) + amount, 0, 255);
  return `rgb(${r},${g},${b})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  let camera = { x: 0, y: 0 };
  let flash = 0;

  function centreCamera(ship) {
    camera.x = clamp(ship.x - VIEW_WIDTH / 2, 0, SECTOR_WIDTH - VIEW_WIDTH);
    camera.y = clamp(ship.y - VIEW_HEIGHT / 2, 0, SECTOR_HEIGHT - VIEW_HEIGHT);
  }

  function toScreen(x, y) {
    return { x: x - camera.x, y: y - camera.y };
  }

  function drawBackground(state, time) {
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
    gradient.addColorStop(0, '#050914');
    gradient.addColorStop(0.55, '#0a1024');
    gradient.addColorStop(1, '#120a24');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    // Nebula wash, fixed to the sector so it slides with the camera.
    const nebulae = [
      { x: 900, y: 800, r: 700, colour: 'rgba(64, 90, 180, 0.10)' },
      { x: 5200, y: 3200, r: 800, colour: 'rgba(150, 60, 140, 0.10)' },
      { x: 3200, y: 900, r: 600, colour: 'rgba(40, 140, 120, 0.09)' },
      { x: 1500, y: 3400, r: 650, colour: 'rgba(180, 90, 50, 0.08)' },
    ];
    for (const nebula of nebulae) {
      const pos = toScreen(nebula.x, nebula.y);
      const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, nebula.r);
      glow.addColorStop(0, nebula.colour);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(pos.x - nebula.r, pos.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    // Stars in three depths: near stars move with the camera, far ones lag.
    for (const star of state.stars) {
      const parallax = 0.35 + star.layer * 0.3;
      const x = (((star.x - camera.x * parallax) % VIEW_WIDTH) + VIEW_WIDTH) % VIEW_WIDTH;
      const y = (((star.y - camera.y * parallax) % VIEW_HEIGHT) + VIEW_HEIGHT) % VIEW_HEIGHT;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2 + star.twinkle);
      ctx.globalAlpha = twinkle * (0.5 + star.layer * 0.25);
      ctx.fillStyle = star.layer === 2 ? '#cfe4ff' : '#ffffff';
      ctx.fillRect(x, y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(planet, time) {
    const pos = toScreen(planet.x, planet.y);
    if (pos.x < -planet.radius - 140 || pos.x > VIEW_WIDTH + planet.radius + 140) return;
    if (pos.y < -planet.radius - 140 || pos.y > VIEW_HEIGHT + planet.radius + 140) return;
    // Lit sphere: bright toward the top-left sun, dark toward the edge.
    const light = ctx.createRadialGradient(
      pos.x - planet.radius * 0.35, pos.y - planet.radius * 0.35, planet.radius * 0.1,
      pos.x, pos.y, planet.radius,
    );
    light.addColorStop(0, shade(planet.colour, 70));
    light.addColorStop(0.55, planet.colour);
    light.addColorStop(1, shade(planet.colour, -70));
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface marks, turning slowly with the world.
    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.radius, 0, Math.PI * 2);
    ctx.clip();
    for (const crater of planet.craters) {
      const angle = crater.angle + planet.phase;
      const cx = pos.x + Math.cos(angle) * planet.radius * crater.dist;
      const cy = pos.y + Math.sin(angle) * planet.radius * crater.dist;
      ctx.fillStyle = shade(planet.colour, -28);
      ctx.beginPath();
      ctx.arc(cx, cy, planet.radius * crater.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // A band of weather across the lit face.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y - planet.radius * 0.25, planet.radius * 0.95, planet.radius * 0.16, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Rings, drawn as a tilted ellipse behind and in front of the sphere.
    if (planet.ring) {
      ctx.strokeStyle = 'rgba(232, 196, 120, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, planet.radius * 1.55, planet.radius * 0.34, -0.22, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 196, 120, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, planet.radius * 1.7, planet.radius * 0.4, -0.22, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    // Atmosphere rim and a soft glow.
    ctx.strokeStyle = shade(planet.colour, 60);
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.radius + 1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // The label is the chart: name, kind, and what it is worth. A dark pill
    // behind it keeps it readable over stars, the HUD and other worlds.
    ctx.fillStyle = 'rgba(4, 8, 18, 0.6)';
    ctx.fillRect(pos.x - 115, pos.y - planet.radius - 48, 230, 42);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(planet.name.toUpperCase(), pos.x, pos.y - planet.radius - 30);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = planet.surveyed ? '#8fe3a0' : '#ffd479';
    const status = planet.surveyed ? 'SURVEYED' : planet.discovered ? `${planet.resource} — hold E to scan` : 'Uncharted';
    ctx.fillText(status, pos.x, pos.y - planet.radius - 13);
    // Scan ring while a survey is running on this world.
    if (planet.scanActive) {
      ctx.strokeStyle = `rgba(120, 220, 255, ${0.5 + 0.4 * Math.sin(time * 8)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, planet.radius + 14 + planet.scanProgress * 22, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawStation(station, time) {
    const pos = toScreen(station.x, station.y);
    if (pos.x < -160 || pos.x > VIEW_WIDTH + 160 || pos.y < -160 || pos.y > VIEW_HEIGHT + 160) return;
    const blink = 0.5 + 0.5 * Math.sin(time * 3);
    // A ring station: hub, spokes, docking arms, blinking beacons.
    ctx.strokeStyle = '#9fb4d8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#6d84ad';
    ctx.lineWidth = 4;
    for (let index = 0; index < 4; index += 1) {
      const angle = (index * Math.PI) / 2 + time * 0.15;
      ctx.beginPath();
      ctx.moveTo(pos.x + Math.cos(angle) * 12, pos.y + Math.sin(angle) * 12);
      ctx.lineTo(pos.x + Math.cos(angle) * 40, pos.y + Math.sin(angle) * 40);
      ctx.stroke();
    }
    ctx.fillStyle = '#d7e4f5';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 90, 90, ${0.4 + blink * 0.6})`;
    ctx.beginPath();
    ctx.arc(pos.x + 40, pos.y - 40, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pos.x - 40, pos.y + 40, 4, 0, Math.PI * 2);
    ctx.fill();
    // Docking ring while the ship is alongside.
    if (station.docked) {
      ctx.strokeStyle = `rgba(120, 255, 160, ${0.6 + 0.3 * Math.sin(time * 6)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 58, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cfe0ff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(station.name.toUpperCase(), pos.x, pos.y + 66);
    ctx.font = `11px ${FONT}`;
    ctx.fillStyle = station.kind === 'home' ? '#8fe3a0' : '#ffd479';
    ctx.fillText(station.kind === 'home' ? 'HOME — dock to refuel & finish' : 'Dock to refuel', pos.x, pos.y + 82);
  }

  function drawAsteroid(rock) {
    const pos = toScreen(rock.x, rock.y);
    if (pos.x < -60 || pos.x > VIEW_WIDTH + 60 || pos.y < -60 || pos.y > VIEW_HEIGHT + 60) return;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(rock.angle);
    ctx.fillStyle = '#7a6a58';
    ctx.beginPath();
    const points = 8;
    for (let index = 0; index <= points; index += 1) {
      const angle = (index / points) * Math.PI * 2;
      const wobble = 1 + 0.22 * Math.sin(rock.seed + index * 2.4);
      const px = Math.cos(angle) * rock.radius * wobble;
      const py = Math.sin(angle) * rock.radius * wobble;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(-rock.radius * 0.25, -rock.radius * 0.2, rock.radius * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPod(pod, time) {
    if (pod.taken) return;
    const pos = toScreen(pod.x, pod.y);
    if (pos.x < -40 || pos.x > VIEW_WIDTH + 40 || pos.y < -40 || pos.y > VIEW_HEIGHT + 40) return;
    const bob = Math.sin(time * 2 + pod.bob) * 4;
    const glow = ctx.createRadialGradient(pos.x, pos.y + bob, 2, pos.x, pos.y + bob, 26);
    glow.addColorStop(0, 'rgba(255, 200, 80, 0.5)');
    glow.addColorStop(1, 'rgba(255, 200, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(pos.x - 26, pos.y + bob - 26, 52, 52);
    ctx.fillStyle = '#f5b942';
    ctx.fillRect(pos.x - 8, pos.y + bob - 12, 16, 24);
    ctx.fillStyle = '#7a4d00';
    ctx.font = `bold 13px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('F', pos.x, pos.y + bob + 5);
    ctx.fillStyle = '#ffd479';
    ctx.font = `11px ${FONT}`;
    ctx.fillText('FUEL', pos.x, pos.y + bob + 26);
  }

  function drawShip(state, time) {
    const ship = state.ship;
    const pos = toScreen(ship.x, ship.y);
    // Mining beam: ship to the world being mined.
    if (state.mining && state.beam > 0) {
      const target = toScreen(state.mining.x, state.mining.y);
      ctx.strokeStyle = `rgba(140, 255, 180, ${0.35 + state.beam * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220, 255, 230, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(ship.angle + Math.PI / 2);
    // Engine flame while thrusting.
    if (state.thrusting) {
      const flame = 16 + Math.random() * 10;
      const fire = ctx.createLinearGradient(0, 12, 0, 12 + flame);
      fire.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      fire.addColorStop(1, 'rgba(255, 90, 40, 0)');
      ctx.fillStyle = fire;
      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.lineTo(0, 12 + flame);
      ctx.lineTo(6, 12);
      ctx.closePath();
      ctx.fill();
    }
    // The Kestrel: a survey hull with a gold spine and blue glass.
    ctx.fillStyle = '#dfe8f5';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(11, 10);
    ctx.lineTo(5, 7);
    ctx.lineTo(0, 12);
    ctx.lineTo(-5, 7);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f5b942';
    ctx.fillRect(-2, -14, 4, 18);
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.arc(0, -6, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a97ad';
    ctx.fillRect(-13, 6, 5, 4);
    ctx.fillRect(8, 6, 5, 4);
    ctx.restore();
    // Scan progress ring around the ship.
    if (state.scanTarget) {
      ctx.strokeStyle = 'rgba(120, 220, 255, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 30, -Math.PI / 2, -Math.PI / 2 + state.scanProgress * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#bfe9ff';
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`SCANNING ${Math.floor(state.scanProgress * 100)}%`, pos.x, pos.y - 34);
    }
    // Adrift warning when the tanks are dry.
    if (ship.fuel <= 0 && !state.docked) {
      ctx.fillStyle = `rgba(255, 90, 90, ${0.6 + 0.4 * Math.sin(time * 6)})`;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('OUT OF FUEL — ADRIFT', pos.x, pos.y + 40);
    }
    // Waypoint marker.
    if (state.waypoint) {
      const wp = toScreen(state.waypoint.x, state.waypoint.y);
      ctx.strokeStyle = 'rgba(127, 212, 255, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(wp.x - 14, wp.y);
      ctx.lineTo(wp.x - 5, wp.y);
      ctx.moveTo(wp.x + 5, wp.y);
      ctx.lineTo(wp.x + 14, wp.y);
      ctx.moveTo(wp.x, wp.y - 14);
      ctx.lineTo(wp.x, wp.y - 5);
      ctx.moveTo(wp.x, wp.y + 5);
      ctx.lineTo(wp.x, wp.y + 14);
      ctx.stroke();
    }
  }

  function drawBar(x, y, width, label, value, max, colour, danger) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, y, width, 34);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 8, y + 13);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 8, y + 18, width - 16, 9);
    ctx.fillStyle = danger && value / max < 0.25 ? '#ff5a5a' : colour;
    ctx.fillRect(x + 8, y + 18, (width - 16) * clamp(value / max, 0, 1), 9);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.ceil(value)} / ${max}`, x + width - 8, y + 13);
  }

  function drawHud(state, screen) {
    const ship = state.ship;
    // Top bar: the mission at a glance.
    ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, 48);
    ctx.fillStyle = '#ffd479';
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('VELA DRIFT', 14, 30);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = `12px ${FONT}`;
    ctx.fillText('SS Kestrel — survey ship', 132, 30);
    drawBar(300, 7, 170, 'FUEL', ship.fuel, SHIP.fuelMax, '#f5b942', true);
    drawBar(480, 7, 170, 'HULL', ship.hull, SHIP.hullMax, '#7fd4ff', true);
    // Resource figures, big enough to read at a glance.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 15px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`ORE ${Math.floor(state.ore)} / ${MISSION.oreGoal}`, 668, 29);
    ctx.fillStyle = '#8fe3a0';
    ctx.fillText(`SURVEYED ${state.surveyed} / ${MISSION.planetsToSurvey}`, 830, 29);
    ctx.fillStyle = '#ffd479';
    ctx.fillText(`${Math.floor(state.credits)} cr`, 1010, 29);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = `13px ${FONT_MONO}`;
    ctx.fillText(formatTime(state.time), 1130, 29);
    // Objective line under the bar.
    ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
    ctx.fillRect(14, 56, 560, 26);
    ctx.fillStyle = '#cfe0ff';
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'left';
    const objective =
      state.surveyed < MISSION.planetsToSurvey
        ? `Objective: survey ${MISSION.planetsToSurvey - state.surveyed} more world${MISSION.planetsToSurvey - state.surveyed === 1 ? '' : 's'} (hold E near one)`
        : state.ore < MISSION.oreGoal
          ? `Objective: mine ${Math.ceil(MISSION.oreGoal - state.ore)} more ore (drift slow beside a world)`
          : 'Objective: return to Beacon Anchorage and dock';
    ctx.fillText(objective, 24, 74);

    // Discovery log, right side: the story of what was found.
    const logX = VIEW_WIDTH - 308;
    const logY = 96;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
    ctx.fillRect(logX, logY, 294, 268);
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(logX, logY, 294, 268);
    ctx.fillStyle = '#7fd4ff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('DISCOVERY LOG', logX + 12, logY + 22);
    ctx.font = `12px ${FONT}`;
    if (state.log.length === 0) {
      ctx.fillStyle = '#9fb4d8';
      ctx.fillText('Nothing found yet. Fly out and scan.', logX + 12, logY + 48);
    }
    state.log.forEach((entry, index) => {
      const y = logY + 48 + index * 26;
      if (y > logY + 258) return;
      ctx.fillStyle = '#ffd479';
      ctx.font = `11px ${FONT_MONO}`;
      ctx.fillText(entry.time, logX + 12, y);
      ctx.fillStyle = '#e8eefc';
      ctx.font = `12px ${FONT}`;
      const text = entry.text.length > 34 ? `${entry.text.slice(0, 33)}…` : entry.text;
      ctx.fillText(text, logX + 56, y);
    });

    // Sector minimap, bottom left: the whole Drift in one glance.
    const mapX = 14;
    const mapY = VIEW_HEIGHT - 138;
    const mapW = 190;
    const mapH = 124;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
    ctx.fillRect(mapX, mapY, mapW, mapH);
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
    ctx.strokeRect(mapX, mapY, mapW, mapH);
    ctx.fillStyle = '#7fd4ff';
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillText('SECTOR MAP', mapX + 8, mapY + 15);
    const scaleX = (mapW - 16) / SECTOR_WIDTH;
    const scaleY = (mapH - 26) / SECTOR_HEIGHT;
    for (const planet of state.planets) {
      ctx.fillStyle = planet.surveyed ? '#8fe3a0' : planet.colour;
      ctx.beginPath();
      ctx.arc(mapX + 8 + planet.x * scaleX, mapY + 20 + planet.y * scaleY, planet.surveyed ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const station of state.stations) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mapX + 8 + station.x * scaleX - 3, mapY + 20 + station.y * scaleY - 3, 6, 6);
    }
    // Viewport box and the ship's blip.
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.strokeRect(
      mapX + 8 + camera.x * scaleX,
      mapY + 20 + camera.y * scaleY,
      VIEW_WIDTH * scaleX,
      VIEW_HEIGHT * scaleY,
    );
    ctx.fillStyle = '#ffd479';
    ctx.beginPath();
    ctx.arc(mapX + 8 + ship.x * scaleX, mapY + 20 + ship.y * scaleY, 4, 0, Math.PI * 2);
    ctx.fill();

    // Controls hint, bottom right.
    ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
    ctx.fillRect(VIEW_WIDTH - 402, VIEW_HEIGHT - 30, 388, 22);
    ctx.fillStyle = '#cfe0ff';
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('W thrust · A/D turn · S brake · E scan · click: set course · P pause · M mute', VIEW_WIDTH - 22, VIEW_HEIGHT - 14);
    if (screen === SCREEN_PLAY && state.docked) {
      ctx.fillStyle = '#8fe3a0';
      ctx.font = `bold 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`DOCKED at ${state.docked.name} — refuelling & repairs`, VIEW_WIDTH / 2, VIEW_HEIGHT - 44);
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.66)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd479';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('VELA DRIFT', VIEW_WIDTH / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = `22px ${FONT}`;
    ctx.fillText('Chart the unmapped sector. Bring home the ore.', VIEW_WIDTH / 2, 232);
    ctx.fillStyle = '#cfe0ff';
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Survey all 7 worlds, mine 150 ore, and dock at Beacon Anchorage.', VIEW_WIDTH / 2, 268);
    ctx.fillText('Fuel is the decision: thrust burns it, stations and pods restore it.', VIEW_WIDTH / 2, 294);
    ctx.fillText('Asteroids hurt. Worlds do not — bounce off them and keep flying.', VIEW_WIDTH / 2, 320);
    ctx.fillStyle = '#7fd4ff';
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText('W / ↑ thrust    A D turn    S brake    E scan    Click: set course    P pause', VIEW_WIDTH / 2, 380);
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 4);
    ctx.fillStyle = `rgba(255, 212, 121, ${pulse})`;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('Press SPACE or click to launch', VIEW_WIDTH / 2, 448);
    if (best > 0) {
      ctx.fillStyle = '#9fb4d8';
      ctx.font = `15px ${FONT}`;
      ctx.fillText(`Best mission rating so far: ${best}`, VIEW_WIDTH / 2, 490);
    }
    ctx.fillStyle = '#7a8aa8';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('An original game. No network, no account, no downloads — just the Drift.', VIEW_WIDTH / 2, 640);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('PAUSED', VIEW_WIDTH / 2, 330);
    ctx.fillStyle = '#cfe0ff';
    ctx.font = `18px ${FONT}`;
    ctx.fillText('Press P or Space to keep flying.', VIEW_WIDTH / 2, 372);
  }

  function drawOver(state) {
    ctx.fillStyle = 'rgba(20, 4, 6, 0.78)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff7a7a';
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('MISSION LOST', VIEW_WIDTH / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = `19px ${FONT}`;
    ctx.fillText(state.overReason, VIEW_WIDTH / 2, 296);
    ctx.fillStyle = '#cfe0ff';
    ctx.font = `17px ${FONT}`;
    ctx.fillText(
      `Surveyed ${state.surveyed} / ${MISSION.planetsToSurvey} worlds · ${Math.floor(state.ore)} ore · ${Math.floor(state.credits)} credits · ${formatTime(state.time)}`,
      VIEW_WIDTH / 2,
      344,
    );
    ctx.fillStyle = '#ffd479';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press SPACE to fly again', VIEW_WIDTH / 2, 410);
  }

  function drawWin(state, rating) {
    ctx.fillStyle = 'rgba(3, 14, 8, 0.78)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fe3a0';
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('SECTOR CHARTED', VIEW_WIDTH / 2, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = `21px ${FONT}`;
    ctx.fillText('All 7 worlds surveyed. The Vela Drift is on the charts — and the ore is home.', VIEW_WIDTH / 2, 254);
    ctx.fillStyle = '#ffd479';
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`Mission rating: ${rating}`, VIEW_WIDTH / 2, 316);
    ctx.fillStyle = '#cfe0ff';
    ctx.font = `17px ${FONT}`;
    ctx.fillText(
      `${Math.floor(state.ore)} ore delivered · ${Math.floor(state.credits)} credits earned · ${formatTime(state.time)} on the clock`,
      VIEW_WIDTH / 2,
      356,
    );
    ctx.fillStyle = '#7fd4ff';
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Fly again for a faster rating — S is under six minutes.', VIEW_WIDTH / 2, 396);
    ctx.fillStyle = '#ffd479';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press SPACE to chart a new sector', VIEW_WIDTH / 2, 452);
  }

  function draw(state, screen, best, time) {
    centreCamera(state.ship);
    if (flash > 0) flash -= 1;
    // Mark the scanned world so the ring draws on it.
    for (const planet of state.planets) {
      planet.scanActive = state.scanTarget === planet;
      planet.scanProgress = state.scanProgress;
    }
    for (const station of state.stations) station.docked = state.docked === station;
    drawBackground(state, time);
    for (const planet of state.planets) drawPlanet(planet, time);
    for (const station of state.stations) drawStation(station, time);
    for (const pod of state.pods) drawPod(pod, time);
    for (const rock of state.asteroids) drawAsteroid(rock);
    drawShip(state, time);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      drawHud(state, screen);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state);
    else if (screen === SCREEN_WIN) drawWin(state, best);
    if (flash > 0) {
      ctx.fillStyle = `rgba(255, 80, 80, ${flash / 40})`;
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
  }

  return {
    draw,
    hitFlash() {
      flash = 14;
    },
  };
}
