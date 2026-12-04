// Keyboard and mouse, read fresh every frame. The ship flies with W/A/S/D
// or the arrow keys, scans with E, and follows a mouse waypoint: click
// anywhere in space and the autopilot steers there until a key takes over.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas) {
  const keys = new Set();
  let waypoint = null;
  let actions = 0;
  let mouse = { x: 0, y: 0 };

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    const key = keyName(event);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'enter') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'escape') actions |= ACTION_PAUSE;
    if (key === 'm') actions |= ACTION_MUTE;
    if (key === 'r') waypoint = null;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyName(event));
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    waypoint = { ...mouse, fresh: true };
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });

  return {
    /** Thrust / turn / brake for this frame, from the keys held down. */
    controls() {
      const thrust = keys.has('w') || keys.has('arrowup');
      const brake = keys.has('s') || keys.has('arrowdown');
      const turn = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
      return { thrust, brake, turn, scan: keys.has('e') };
    },
    /** One-shot actions since the last read: confirm, pause, mute. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The mouse waypoint, in screen pixels; the loop turns it into sector space. */
    takeWaypoint() {
      const taken = waypoint;
      waypoint = null;
      return taken;
    },
    mouse() {
      return mouse;
    },
  };
}
