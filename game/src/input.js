/* Keyboard and pointer. A press is a "maybe" until it travels: a short one taps (pick, strap, snap)
 * and a long one lays a beam. Space holds the whole table. */
import { GRID, MATERIAL_ORDER } from './config.js';

const SAFE = 96;

export function createInput(canvas, view) {
  const keys = new Set();
  const pointer = { x: view.width / 2, y: view.height / 2, down: false };
  const press = { phase: 'idle', from: null };
  const handlers = {};
  let panFrom = null;

  const camera = () => view.camera();
  const toWorld = (x = pointer.x, y = pointer.y) => {
    const cam = camera();
    return { x: (x - view.width / 2) / cam.zoom + cam.x, y: (y - view.height / 2) / cam.zoom + cam.y };
  };

  function paletteAt(y) {
    const index = Math.floor((y - 84) / 62);
    return index >= 0 && index < MATERIAL_ORDER.length ? MATERIAL_ORDER[index] : null;
  }

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture?.(event.pointerId);
    pointer.down = true;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    const pick = pointer.x < SAFE ? paletteAt(pointer.y) : null;
    if (pick) { handlers.pick?.(pick); press.phase = 'done'; return; }
    press.from = toWorld();
    press.phase = 'maybe';
    panFrom = null;
  });

  canvas.addEventListener('pointermove', (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (!pointer.down) return;
    const world = toWorld();
    if (press.phase === 'maybe') {
      if (Math.hypot(world.x - press.from.x, world.y - press.from.y) > 7) press.phase = 'drag';
    }
    if (press.phase === 'drag') handlers.lay?.({ start: press.from, end: world, dragging: true });
    else if (press.phase === 'pan') {
      const dx = (event.clientX - panFrom.x) / camera().zoom;
      const dy = (event.clientY - panFrom.y) / camera().zoom;
      handlers.camera?.(dx, dy);
      panFrom = { x: event.clientX, y: event.clientY };
    } else handlers.lay?.(null);
  });

  canvas.addEventListener('pointerup', (event) => {
    pointer.down = false;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (press.phase === 'drag') handlers.lay?.({ start: press.from, end: toWorld(), dragging: false });
    else if (press.phase === 'maybe') handlers.tap?.(toWorld());
    press.phase = 'idle';
    panFrom = null;
  });

  canvas.addEventListener('pointercancel', () => { pointer.down = false; press.phase = 'idle'; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Middle-drag and right-drag always pan; left-drag with no room to lay is a pan on the wide scenes.
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button === 1 || event.button === 2) {
      press.phase = 'pan';
      panFrom = { x: event.clientX, y: event.clientY };
    }
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (event.repeat) return;
    if (key === ' ' || key === 'enter') event.preventDefault();
    if (key >= '1' && key <= '7') handlers.pick?.(MATERIAL_ORDER[Number(key) - 1]);
    else if (key === 'a') handlers.strapKey?.();
    else if (key === 'x') handlers.snapKey?.();
    else if (key === 'z') handlers.detachKey?.();
    else if (key === 'g') handlers.gravity?.();
    else if (key === 'r') handlers.run?.();
    else if (key === 'n') handlers.scenario?.(1);
    else if (key === 'c') handlers.clear?.();
    else if (key === 'f') handlers.center?.();
    else if (key === 'h' || key === '?') handlers.help?.();
    else if (key === 'p' || key === 'escape') handlers.pause?.();
    else if (key === ' ' || key === 'enter') handlers.action?.();
    else if (key === 'arrowleft') handlers.scenario?.(-1);
    else if (key === 'arrowright') handlers.scenario?.(1);
    if (key === 'w' || key === 's' || key === 'd' || key === 'arrowup' || key === 'arrowdown') keys.add(key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  return {
    handlers,
    pointer,
    press,
    toWorld,
    nudge() {
      let x = 0;
      let y = 0;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      if (keys.has('d')) x += 1;
      if (keys.has('a')) x -= 1;
      if (!x && !y) return null;
      const speed = 10 / camera().zoom;
      return { x: x * speed, y: y * speed };
    },
    snap(x, y) {
      return { x: Math.round(x / GRID) * GRID, y: Math.round(y / GRID) * GRID };
    },
  };
}
