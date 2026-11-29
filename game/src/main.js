/* Boot, the one loop and the tools' wiring. The screen is a build table: a camera over the yard,
 * a palette, and a run button. Physics is fixed-step at 120 Hz; the loop catches up at most six
 * ticks a frame and reads input between them. ?shot=<name>&seed=<n> stages a screenshot instead. */
import { MATERIALS, MATERIAL_ORDER, SCENARIOS, STEP, TITLE, WORLD } from './config.js';
import { clamp } from './geom.js';
import { createYard, snapPoint } from './engine.js';
import { createRenderer, VIEW } from './render.js';
import { createInput } from './input.js';
import { createRun } from './run.js';
import { stage, stageExample } from './scenarios.js';
import { stageShot } from './shots.js';
import { awaken, blastSound, goalSound, laySound, snapSound } from './sound.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const readout = document.getElementById('readout');

const yard = createYard({ seed });
const renderer = createRenderer(canvas, seed, { scale: 1, origin: { x: 0, y: 0 }, camera: { x: 0, y: -120, zoom: 0.85 } });
const input = createInput(canvas, { width: VIEW.width, height: VIEW.height, camera: () => renderer.camera });
const run = createRun();

const SCENARIO_KEYS = SCENARIOS.map((s) => s.key);

let scenario = SCENARIOS[0];
let sceneIndex = 0;
let material = 'wood';
let gravity = 1;
let mode = 'build'; // build | run | paused
let budget = Infinity;
let cart = null;
let note = null;
let noteUntil = 0;
let help = false;
let runTimer = 0;
let frame = 0;

const drag = { start: null, end: null, active: false };

function say(title, body, seconds = 4) {
  note = { title, body };
  noteUntil = performance.now() + seconds * 1000;
}

function stageScene(key) {
  yard.clear();
  run.stop();
  sceneIndex = Math.max(0, SCENARIO_KEYS.indexOf(key));
  scenario = SCENARIOS[sceneIndex];
  budget = scenario.budget;
  cart = null;
  mode = 'build';
  yard.paused = false;
  const staged = stage(yard, scenario.key, seed);
  if (scenario.key === 'free' && !staged.example) stageExample(yard);
  if (scenario.key === 'ravine') cart = findCart();
  renderer.setCamera(staged.focus);
  readout && (readout.textContent = `${scenario.name}. ${scenario.blurb}`);
}

function findCart() {
  for (const beam of yard.beams.values()) if (beam.cart) return beam;
  return null;
}

function canAfford(key) {
  if (budget === Infinity) return true;
  return MATERIALS[key].cost <= budget;
}

function charge(key) {
  if (budget === Infinity) return;
  budget -= MATERIALS[key].cost;
}

function refund(key) {
  if (budget === Infinity) return;
  budget = Math.min(scenario.budget, budget + MATERIALS[key].cost);
}

// ---- the tools ---------------------------------------------------------------------------------

function layBeam(start, end) {
  if (mode === 'run') return false;
  if (!canAfford(material)) {
    say('The wallet is light', 'That material costs more than the budget has left. Pick something cheaper.');
    return false;
  }
  const a = snapPoint(start.x, start.y);
  const b = snapPoint(end.x, end.y);
  const beam = yard.layBeam(material, a.x, a.y, b.x, b.y);
  if (!beam) return false;
  charge(material);
  laySound();
  return true;
}

input.handlers.lay = (dragState) => {
  if (!dragState) {
    drag.active = false;
    return;
  }
  drag.start = snapPoint(dragState.start.x, dragState.start.y);
  drag.end = snapPoint(dragState.end.x, dragState.end.y);
  if (dragState.dragging) drag.active = true;
  else if (mode !== 'run') {
    drag.active = false;
    layBeam(dragState.start, dragState.end);
  }
};

input.handlers.tapJoint = (joint, world) => {
  if (mode === 'run') return;
  if (joint) {
    if (joint.anchor) {
      yard.unpinJoint(joint);
      say('Strap cut', 'The node hangs free again. X snaps a beam, A straps a node.');
    } else {
      yard.pinJoint(joint);
      say('Node strapped', `Held by a strap in the rock. Strength left on the node: ${Math.round((1 - joint.stress) * 100)}%.`);
    }
    return;
  }
  const beam = yard.nearestBeam(world.x, world.y, 18);
  if (beam) {
    const joint = yard.snapBeam(beam, world.x, world.y);
    if (joint) say('Knee snapped in', 'The beam is split and the new knee strapped down.');
    return;
  }
  if (yard.canAnchorAt(world.x, world.y)) {
    yard.freeRig(world.x, world.y);
    say('Rig point set', 'A strap in the rock. Beams laid here will hold under load.');
  } else {
    say('Nothing to hang on', 'Rig points go in the rock: the walls, the lip, the floor.');
  }
};

input.handlers.pick = (key) => {
  if (!MATERIALS[key]) return;
  material = key;
  help = false;
};

input.handlers.gravity = () => {
  gravity = gravity === 1 ? 0.4 : 1;
  yard.gravity(gravity);
  say('Hand of the moon', gravity === 1 ? 'Weight is back.' : 'Weight thinned out: every load falls slow.');
};

input.handlers.action = () => {
  if (note) { note = null; return; }
  if (mode === 'paused') { mode = 'build'; yard.paused = false; return; }
  if (mode === 'run') { endRun(false, 'run stopped'); return; }
  startRun();
};

input.handlers.pause = () => {
  if (mode === 'paused') { mode = 'build'; yard.paused = false; }
  else { mode = 'paused'; yard.paused = true; }
};

input.handlers.run = () => {
  if (mode === 'run') { endRun(false, 'run stopped'); return; }
  startRun();
};

input.handlers.clear = () => {
  if (mode === 'run') return;
  for (const beam of [...yard.beams.values()]) {
    if (beam.scenery) continue;
    refund(beam.materialKey);
    yard.removeBeam(beam);
  }
  budget = scenario.budget;
  run.stop();
  say('Table cleared', 'The scenery stays; the beams are yours to lay again.');
};

input.handlers.reset = () => stageScene(scenario.key);

input.handlers.scenario = (step) => {
  const next = (sceneIndex + step + SCENARIOS.length) % SCENARIOS.length;
  stageScene(SCENARIOS[next].key);
  say(`${SCENARIOS[next].icon} ${SCENARIOS[next].name}`, SCENARIOS[next].blurb, 4);
};

input.handlers.help = () => { help = !help; };

input.handlers.detach = () => {
  if (mode === 'run') return;
  const world = input.toWorld();
  const joint = yard.nearestJoint(world.x, world.y, 26);
  if (joint) { yard.unpinJoint(joint); say('Strap cut', 'That node hangs free.'); }
};

// ---- runs --------------------------------------------------------------------------------------

function startRun() {
  if (!scenario.goal) {
    mode = 'build';
    yard.paused = false;
    say('The free yard just lives', 'Nothing to fail here: poke the build, or press N for a scene with a goal.');
    return;
  }
  if (yard.beams.size === 0) {
    say('Nothing built to run', 'Lay some beams first, then press R.');
    return;
  }
  mode = 'run';
  yard.paused = false;
  runTimer = 0;
  run.start(scenario.goal);
  drag.active = false;
}

function endRun(ok, noteText) {
  mode = 'build';
  yard.paused = false;
  run.finish(ok, noteText);
  goalSound(ok);
  say(ok ? 'Done: the scene holds' : 'The scene gave out', noteText, 5);
}

// ---- boot ---------------------------------------------------------------------------------------

yard.on('fracture', (beam) => snapSound(beam.materialKey));
yard.on('blast', ({ depth }) => blastSound(depth));

if (shotName) window.__startShot = () => runShot(shotName);
else boot();

function boot() {
  stageScene('free');
  let last = performance.now();
  let accumulator = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const delta = Math.min(0.1, (now - last) / 1000);
    last = now;
    step(delta);
    paint();
  }
  requestAnimationFrame(loop);
  window.addEventListener('pointerdown', awaken, { once: true });
  window.addEventListener('keydown', awaken, { once: true });
  say(`${TITLE}: drag to lay a beam`, '1–7 pick a material · A straps a node · X snaps a knee · G thins gravity · R runs the scene · H help', 7);
}

function step(delta) {
  if (mode === 'paused') { accumulate(0); return; }
  if (mode === 'run') {
    runTimer += delta;
    run.tick(delta, yard, scenario, cart);
    if (run.status === 'done') {
      mode = 'build';
      runTimer += 0;
      goalSound(run.report?.ok);
      say(run.report?.ok ? 'Done: the scene holds' : 'The scene gave out', run.report?.note ?? '', 5);
      run.stop();
    }
  }
  const nudge = input.nudge();
  if (nudge) {
    const camera = renderer.camera;
    renderer.setCamera({ x: camera.x + nudge.dx, y: camera.y + nudge.dy, zoom: camera.zoom });
    clampCamera();
  }
  if (frame % 30 === 0) clampCamera();
  frame += 1;
  accumulator += delta;
  let ticks = 0;
  while (accumulator >= STEP && ticks < 6) {
    yard.advance(STEP);
    accumulator -= STEP;
    ticks += 1;
  }
  if (accumulator > STEP * 6) accumulator = STEP * 6;
}

function accumulate(value) {
  if (value === 0) return;
  void value;
}

function clampCamera() {
  const camera = renderer.camera;
  renderer.setCamera({
    x: clamp(camera.x, -520, 520),
    y: clamp(camera.y, WORLD.top + 260, WORLD.bottom - 200),
    zoom: clamp(camera.zoom, 0.55, 1.6),
  });
}

function paint() {
  const world = input.toWorld();
  renderer.draw(yard, {
    scene: 'build',
    palette: MATERIAL_ORDER,
    material,
    budget,
    scenario,
    goalState: {
      done: Boolean(run.report?.ok),
      fail: Boolean(run.report) && !run.report.ok,
    },
    stats: { beams: yard.beams.size, joints: yard.joints.size, destroyed: yard.destroyed },
    drag: mode === 'run' ? { active: false } : drag,
    hoverJoint: mode === 'run' ? null : yard.nearestJoint(world.x, world.y, 22),
    run: mode === 'run'
      ? { label: scenario.goal === 'cross' ? 'Run: get the cart across' : scenario.goal === 'height' ? 'Run: hold the spire' : 'Run: drop the stack', clock: Math.round(runTimer) }
      : null,
    paused: mode === 'paused',
    gravityLabel: gravity === 1 ? 'normal' : 'moon',
    note: note && performance.now() < noteUntil ? note : null,
    help,
  });
}

// ---- shots -------------------------------------------------------------------------------------

const SHOT_CAMERA = {
  bridge: { x: -40, y: -140, zoom: 0.92 },
  collapse: { x: 20, y: WORLD.ground - 300, zoom: 1.02 },
  barge: { x: -20, y: -190, zoom: 1.0 },
  demolition: { x: 0, y: WORLD.ground - 150, zoom: 1.1 },
};

function runShot(name) {
  const plan = stageShot(name, yard);
  scenario = SCENARIOS.find((s) => s.key === plan.scenario) ?? SCENARIOS[0];
  budget = scenario.budget;
  renderer.setCamera(SHOT_CAMERA[name] ?? plan.camera);
  cart = findCart();
  let left = plan.settle;
  const settleStep = () => {
    const slice = Math.min(1 / 60, left);
    yard.advance(slice);
    left -= slice;
    if (left > 0) return requestAnimationFrame(settleStep);
    if (plan.start && plan.after > 0) return requestAnimationFrame(afterStep);
    paintShot();
  };
  let after = plan.after ?? 0;
  const afterStep = () => {
    yard.advance(1 / 60);
    after -= 1 / 60;
    if (after > 0) return requestAnimationFrame(afterStep);
    paintShot();
  };
  function paintShot() {
    const ui = {
      scene: 'build', palette: MATERIAL_ORDER, material: 'wood', budget: scenario.budget, scenario,
      goalState: { done: false, fail: false }, stats: { beams: yard.beams.size, joints: yard.joints.size, destroyed: yard.destroyed },
      drag: { active: false }, hoverJoint: null,
      run: plan.start ? { label: plan.label ?? 'Run', clock: Math.round(plan.after ?? 0) } : null,
      paused: false, gravityLabel: 'normal', note: null, help: false,
    };
    renderer.draw(yard, ui);
    renderer.draw(yard, ui);
    window.__shotReady = true;
  }
  requestAnimationFrame(settleStep);
}
