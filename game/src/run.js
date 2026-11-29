/* The runs: what a scene asks of the yard, and how it grades the answer. A run locks the tools,
 * lets the build live, and watches a goal rather than a scoreboard; every scene keeps its proof
 * to itself so the next run starts from a build, not from wreckage. */
import { WORLD } from './config.js';
import { clamp } from './geom.js';

const RUN_SECONDS = 20;

export function createRun() {
  let state = {
    key: null, status: 'idle', clock: 0, best: null, hold: 0, armed: false, peak: 0,
    startY: 0, cartX: 0, cartStart: 0,
  };

  const run = {
    get status() { return state.status; },
    get active() { return state.status === 'running'; },
    get report() { return state.best; },
    get clock() { return Math.round(state.clock); },
    start(key) {
      state = {
        key, status: 'running', clock: 0, best: null, hold: 0, armed: false, peak: 0,
        startY: 0, cartX: 0, cartStart: 0,
      };
    },
    stop() { state.status = 'idle'; },
    finish(ok, note) {
      state.status = 'done';
      state.best = { ok, note };
    },
    fail(note) {
      state.status = 'done';
      state.best = { ok: false, note };
    },
    /** Advance the clock and grade the goal after `settle` seconds, once per tick. */
    tick(dt, yard, scenario, cart) {
      if (state.status !== 'running') return;
      state.clock += dt;
      state.armed = state.clock > 0.6;
      if (state.armed) grade(yard, scenario, cart, dt, state);
      if (state.status === 'running' && state.clock > RUN_SECONDS) {
        run.finish(false, `the ${RUN_SECONDS} s ran out`);
      }
    },
  };

  function grade(yard, scenario, cart, dt, s) {
    if (scenario.goal === 'cross' && cart) {
      const body = cart.bed?.body;
      if (!body || cart.bed.broken) { run.fail('the cart fell apart'); return; }
      s.cartX = clamp(body.position.x, -700, 700);
      if (s.cartStart === 0) s.cartStart = s.cartX;
      if (s.cartX >= 505) { run.finish(true, 'the cart crossed intact'); return; }
      const drop = body.position.y - (WORLD.ground - 40);
      if (body.position.y > WORLD.bottom) { run.fail('the cart went into the dark'); return; }
      if (drop > 60) { run.fail('the cart tipped off the bridge'); return; }
    }

    if (scenario.goal === 'height') {
      let top = Infinity;
      for (const beam of yard.beams.values()) {
        if (beam.scenery) continue;
        const y = Math.min(beam.ends[0].y, beam.ends[1].y);
        if (y < top) top = y;
      }
      if (top === Infinity) { run.fail('nothing stands to reach the flag'); return; }
      const reached = WORLD.ground - top;
      s.peak = Math.max(s.peak, reached);
      if (reached >= 170) {
        s.hold += dt;
        if (s.hold >= 8) run.finish(true, `the tower held the line ${Math.round(reached)} m up`);
      } else if (s.peak >= 170) {
        run.finish(false, `the top fell back from ${Math.round(s.peak)} m`);
      } else if (s.clock > 6 && s.peak < 40) {
        run.fail('nothing lifted off the footing');
      }
    }

    if (scenario.goal === 'demolish' && scenario.line) {
      let height = 0;
      let count = 0;
      let low = Infinity;
      for (const beam of yard.beams.values()) {
        if (beam.scenery) continue;
        count += 1;
        const top = Math.min(beam.ends[0].y, beam.ends[1].y);
        height = Math.max(height, WORLD.ground - top);
        low = Math.min(low, top);
      }
      s.peak = Math.max(s.peak, height);
      if (count === 0) { run.finish(true, 'the stack is off the slab'); return; }
      if (low > scenario.line.y) {
        s.hold += dt;
        if (s.hold > 1.2) run.finish(true, 'the stack sits below the chalk line');
      } else if (s.peak > 0 && height < 40) {
        s.hold += dt;
        if (s.hold > 1.5) run.finish(true, 'the stack fell below the line');
      }
    }
  }

  return run;
}
