# Vela Drift — Chart the Unmapped Sector

A complete, original space exploration game for the make.fun bounty
**best-space-exploration-game-20261204-1200**. It runs offline in a desktop
browser from static files: serve `game/` and open it, no network, no build.

## The game

You fly the survey ship **SS Kestrel** through the unmapped Vela Drift. Chart
all **7 worlds**, mine **150 ore**, and dock at **Beacon Anchorage** to bring
the survey home.

- **Fly** with W / ↑ to thrust, A / D to turn, S to brake — thrust has real
  drift, so every burn is a decision. Or click anywhere in space and the
  autopilot steers a course there.
- **Scan** a world by holding E near it: the survey completes, the discovery
  log records it, and the chart pays 40 credits.
- **Mine** by drifting slow beside a world: the beam pulls ore aboard.
- **Fuel is the route decision**: thrust burns it; stations and floating fuel
  pods restore it. Run dry far from help and you drift until the rescue
  beacon answers too late.
- **Asteroids hurt** (hull damage, and a knock that throws you off course);
  planets are solid but harmless — bounce off and keep flying.
- **The log tells the story**: every discovery, strike, pod and survey is
  timestamped in the Discovery Log, and the sector minimap shows the whole
  Drift at a glance.
- **Win** by docking at Beacon Anchorage with the full survey and the ore.
  Your mission rating (S/A/B/C) depends on the clock — S is under six
  minutes.

Sound is synthesized live with WebAudio (engine hum, scan pings, survey
chimes, alarms); M mutes. P pauses. Space restarts after a mission ends.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Files

- `game/index.html` — the page; `game/styles.css` — page chrome.
- `game/src/config.js` — tuning, the sector constants, the seven worlds.
- `game/src/random.js` — seeded random, so one seed charts one sector.
- `game/src/world.js` — the sector: flight, scanning, mining, docking, fuel.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesized sound, no audio files.
- `game/src/render.js` — everything drawn: sector, ship, HUD, log, screens.
- `game/src/shots.js` — the screenshot scenes: real play, autopilot-flown.
- `game/src/main.js` — boot and the one loop.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `shots.json` — how each screenshot was staged (`?shot=…&seed=7`).

Screenshots are real renders of the game's own code, taken in headless
Chromium from the staged scenes in `shots.js`.

## License

MIT — see `LICENSE`.
