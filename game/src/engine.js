/* The yard's laws. Matter.js does the colliding and is never let past this module: beams are laid
 * as rigid segments, their ends weld into shared joint nodes, and every joint reports the pull it
 * takes. A beam whose joints or skin outrun its strength snaps, throws its debris, and what it
 * carried falls. Powder barrels detonate on hard hits; dust settles on everything after. */
import { ANCHOR_RADIUS, MATERIALS, MAX_BEAM, MIN_BEAM, SHOT_STEP, STEP, THICKNESS, WELD_RADIUS, WORLD } from './config.js';
import { between, clamp, createRandom, pointSegment } from './geom.js';

const { Engine, Bodies, Body, Composite, Constraint, Events, Vector } = globalThis.Matter;

/** A joint's stiffness per material: how far a weld stretches before it lets go. */
const GRIP = { wood: 0.84, steel: 0.97, rope: 0.66, stone: 0.9, crate: 0.8, barrel: 0.8, wheel: 0.93 };

/** Blast reach of one powder barrel, metres, and the shove it gives nearby beams. */
const BLAST = { radius: 190, push: 0.055, hurt: 4.2 };

/** Debris and dust ceilings, so a long session cannot swamp a weak machine. */
const MAX_DUST = 520;
const MAX_SHARDS = 70;
const SHARD_LIFE = 9;
const MAX_CATCH_UP = 6;

let nextId = 1;

const rotate = (point, angle) => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
};

export function createYard(options = {}) {
  const random = createRandom(options.seed ?? 1);
  const engine = Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 6 });
  engine.gravity.scale = 0.0016;

  const world = engine.world;
  const beams = new Map();
  const joints = new Map();
  const anchors = new Map();
  const bodyToBeam = new Map();
  const dust = [];
  const shards = [];
  const listeners = { fracture: [], blast: [], settle: [] };
  const pendingFuses = new Set();

  let destroyed = 0;
  let lastImpactAt = 0;

  const yard = {
    engine, world, beams, joints, anchors, dust, shards,
    focus: null,
    paused: true,
    get destroyed() { return destroyed; },
  };

  function emit(name, payload) {
    const list = listeners[name];
    for (let i = 0; i < list.length; i += 1) list[i](payload);
  }

  yard.on = (name, fn) => {
    listeners[name].push(fn);
    return () => {
      const at = listeners[name].indexOf(fn);
      if (at >= 0) listeners[name].splice(at, 1);
    };
  };

  yard.gravity = (scale) => { engine.gravity.y = scale; };

  // ---- ground, walls, the cliff the yard hangs from -------------------------------------------

  const ground = Bodies.rectangle(0, WORLD.ground + 120, 6000, 240, { isStatic: true, friction: 0.9, label: 'ground' });
  const leftWall = Bodies.rectangle(WORLD.left - 60, 0, 120, 2600, { isStatic: true, label: 'wall' });
  const rightWall = Bodies.rectangle(WORLD.right + 60, 0, 120, 2600, { isStatic: true, label: 'wall' });
  Composite.add(world, [ground, leftWall, rightWall]);

  // ---- joints ---------------------------------------------------------------------------------

  function jointAt(x, y) {
    const near = yard.nearestJoint(x, y, WELD_RADIUS);
    if (near) return near;
    const joint = { id: nextId++, x, y, beams: new Set(), constraints: [], anchor: null, stress: 0, glow: 0 };
    joints.set(joint.id, joint);
    return joint;
  }

  yard.nearestJoint = (x, y, radius) => {
    let best = null;
    let bestDistance = radius;
    for (const joint of joints.values()) {
      const distance = Math.hypot(joint.x - x, joint.y - y);
      if (distance < bestDistance) { best = joint; bestDistance = distance; }
    }
    return best;
  };

  yard.nearestBeam = (x, y, reach = 16) => {
    let best = null;
    let bestDistance = reach;
    for (const beam of beams.values()) {
      const p = beam.body.position;
      const a = beam.body.angle;
      const half = beam.length / 2;
      const hit = pointSegment(x, y, p.x - Math.cos(a) * half, p.y - Math.sin(a) * half, p.x + Math.cos(a) * half, p.y + Math.sin(a) * half);
      const edge = Math.max(0, hit.distance - beam.thickness / 2);
      if (edge < bestDistance) { best = beam; bestDistance = edge; }
    }
    return best;
  };

  function makeAnchor(joint) {
    const body = Bodies.circle(joint.x, joint.y, ANCHOR_RADIUS / 2.4, { isStatic: true, label: 'cliff' });
    Composite.add(world, body);
    joint.anchor = body;
    anchors.set(joint.id, body);
  }

  yard.anchorJoint = (joint) => { if (!joint.anchor) makeAnchor(joint); };

  yard.canAnchorAt = (x, y) => Math.abs(x) > 470 || y < -380 || y > WORLD.ground - 40;

  yard.inWorld = (x, y) => x > WORLD.left + 10 && x < WORLD.right - 10 && y > WORLD.top && y < WORLD.bottom - 10;

  // ---- beams ----------------------------------------------------------------------------------

  /**
   * Lay a beam between two points. Returns the beam, or null when the drag is too short or off
   * the world. Ends weld to any joint within WELD_RADIUS and to any beam they cross.
   */
  yard.layBeam = (materialKey, x1, y1, x2, y2) => {
    const material = MATERIALS[materialKey];
    if (!material) return null;
    if (!yard.inWorld(x1, y1) || !yard.inWorld(x2, y2)) return null;
    const span = Math.hypot(x2 - x1, y2 - y1);
    if (span < MIN_BEAM) return null;
    const scale = Math.min(1, MAX_BEAM / span);
    const length = span * scale;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const x = (x1 + x2) / 2;
    const y = (y1 + y2) / 2;
    const thickness = THICKNESS[materialKey];

    const body = Bodies.rectangle(x, y, length, thickness, {
      density: material.density, friction: material.friction, frictionStatic: material.friction + 0.2,
      restitution: material.restitution, chamfer: { radius: 1.5 }, label: 'beam',
    });
    Body.setAngle(body, angle);

    const beam = {
      id: nextId++, materialKey, material, body, length, thickness, joints: [],
      stress: 0, tip: 0, broken: false, fuse: undefined,
    };
    const half = length / 2;
    beam.ends = [
      { x: x - Math.cos(angle) * half, y: y - Math.sin(angle) * half },
      { x: x + Math.cos(angle) * half, y: y + Math.sin(angle) * half },
    ];

    Composite.add(world, body);
    beams.set(beam.id, beam);
    bodyToBeam.set(body.id, beam);

    // Ends weld to a joint, or to any beam they cross; the beam's own body takes the constraint.
    for (let i = 0; i < beam.ends.length; i += 1) {
      const end = beam.ends[i];
      const joint = jointAt(end.x, end.y);
      joint.beams.add(beam.id);
      beam.joints.push(joint);
      const crossing = yard.nearestBeam(end.x, end.y, WELD_RADIUS + 4);
      if (crossing && crossing !== beam) {
        const local = localPoint(crossing, end.x, end.y);
        weld(body, Vector.sub(end, body.position), crossing.body, local, materialKey, joint);
      }
    }
    emit('settle', beam);
    return beam;
  };

  /** Where a world point sits in a beam's own frame. */
  function localPoint(beam, x, y) {
    return rotate({ x: x - beam.body.position.x, y: y - beam.body.position.y }, -beam.body.angle);
  }

  /** One weld (or anchor strap) tying a beam end to a body or the cliff. */
  function weld(bodyA, pointA, bodyB, pointB, materialKey, joint) {
    const constraint = Constraint.create({
      bodyA, pointA, bodyB, pointB,
      stiffness: GRIP[materialKey] ?? 0.8, damping: 0.08, length: 0,
    });
    Composite.add(world, constraint);
    if (joint) joint.constraints.push(constraint);
    return constraint;
  }

  /** Pin a joint's every beam to the cliff, the way a fixed node hangs. */
  yard.pinJoint = (joint) => {
    yard.anchorJoint(joint);
    for (const beamId of joint.beams) {
      const beam = beams.get(beamId);
      if (!beam) continue;
      // Which end of the beam sits on this joint: the nearest one.
      let index = 0;
      let best = Infinity;
      for (let i = 0; i < beam.ends.length; i += 1) {
        const distance = Math.hypot(beam.ends[i].x - joint.x, beam.ends[i].y - joint.y);
        if (distance < best) { best = distance; index = i; }
      }
      weld(beam.body, Vector.sub(beam.ends[index], beam.body.position), joint.anchor, { x: 0, y: 0 }, beam.materialKey, joint);
    }
  };

  /** Break a beam: strip it from the world, throw debris, and let the caller score it. */
  yard.breakBeam = (beam, force = 1) => {
    if (beam.broken) return;
    beam.broken = true;
    stripBeam(beam);
    destroyed += 1;
    debris(beam, beam.body.position, force);
    emit('fracture', beam);
  };

  function stripBeam(beam) {
    Composite.remove(world, beam.body);
    for (const constraint of Composite.allConstraintsOf?.(beam.body) ?? []) Composite.remove(world, constraint);
    beams.delete(beam.id);
    bodyToBeam.delete(beam.body.id);
    for (const joint of beam.joints) {
      joint.beams.delete(beam.id);
      joint.glow = 1;
    }
    for (const joint of beam.joints) {
      if (joint.beams.size === 0) {
        for (const constraint of joint.constraints) Composite.remove(world, constraint);
        joint.constraints = [];
        if (joint.anchor) { Composite.remove(world, joint.anchor); anchors.delete(joint.id); }
        joints.delete(joint.id);
      }
    }
    beam.joints = [];
  }

  yard.removeBeam = stripBeam;

  // ---- powder ---------------------------------------------------------------------------------

  /** Detonate a barrel. Blast shoves the beams around it and lights the powder near it. */
  yard.detonate = (beam, depth = 0) => {
    if (!beam || beam.broken) return;
    const at = { ...beam.body.position };
    yard.breakBeam(beam, 2.6);
    const reach = BLAST.radius * (depth === 0 ? 1 : 0.62);
    for (const other of [...beams.values()]) {
      const delta = Vector.sub(other.body.position, at);
      const distance = Vector.magnitude(delta) || 1;
      if (distance > reach) continue;
      const falloff = 1 - distance / reach;
      Body.applyForce(other.body, other.body.position, Vector.mult(Vector.normalise(delta), BLAST.push * falloff * other.body.mass));
      other.stress = Math.min(6, other.stress + (BLAST.hurt * falloff * 1400) / other.material.strength);
      if (other.materialKey === 'barrel' && depth < 3) {
        other.fuse = Math.min(other.fuse ?? 99, 0.08 + depth * 0.05 + falloff * 0.15);
      }
    }
    emit('blast', { at, reach, depth });
    for (let i = 0; i < 26; i += 1) {
      dust.push({
        x: at.x, y: at.y, vx: between(random, -3.2, 3.2), vy: between(random, -3.2, 1.6),
        life: between(random, 0.5, 1.4), age: 0, size: between(random, 1.4, 5.5), kind: 'spark', tone: 'ember',
      });
    }
  };

  // ---- the step -------------------------------------------------------------------------------

  Events.on(engine, 'collisionStart', (event) => {
    const now = performance.now();
    for (const pair of event.pairs) {
      const a = pair.bodyA;
      const b = pair.bodyB;
      const normal = pair.collision.normal;
      const speed = Math.abs((a.velocity.x - b.velocity.x) * normal.x + (a.velocity.y - b.velocity.y) * normal.y);
      if (speed < 1.1) continue;
      lastImpactAt = now;
      for (const body of [a, b]) {
        const beam = bodyToBeam.get(body.id);
        if (!beam) continue;
        const hit = Math.min(4, Math.pow(speed / 6, 1.7));
        beam.stress = Math.min(6, beam.stress + (hit * 1400) / beam.material.strength);
        const at = pair.collision.supports?.[0] ?? body.position;
        if (hit > 0.4) sparks(at, beam.material, Math.min(7, 1 + Math.round(speed / 3)));
        if (beam.materialKey === 'barrel' && speed > 0.55 && beam.fuse === undefined) beam.fuse = 0.05;
      }
    }
  });

  /** Advance the world by `dt`, ignoring the pause. Loops a fixed tick inside it. */
  yard.advance = (dt = STEP) => {
    Engine.update(engine, dt * 1000);
    yoke(dt);
  };

  /** Advance by wall-clock delta while running; the fixed step keeps every build alike. */
  yard.step = (dt = STEP) => {
    if (yard.paused) return;
    for (let i = 0; i < MAX_CATCH_UP; i += 1) yard.advance(dt);
  };

  /** One tick of bookkeeping: joint strain, tip sag, fuses, debris lifetimes. */
  function yoke(dt) {
    for (const joint of joints.values()) {
      joint.glow = Math.max(0, joint.glow - dt * 2.2);
      let pull = 0;
      for (const constraint of joint.constraints) {
        const a = constraint.bodyA;
        const b = constraint.bodyB;
        const wa = a ? Vector.add(a.position, rotate(constraint.pointA, a.angle)) : constraint.pointA;
        const wb = b ? Vector.add(b.position, rotate(constraint.pointB, b.angle)) : constraint.pointB;
        const stretch = Vector.magnitude(Vector.sub(wa, wb));
        if (stretch > pull) pull = stretch;
      }
      joint.stress += (pull - joint.stress) * Math.min(1, dt * 14);
    }

    for (const beam of [...beams.values()]) {
      beam.tip = Math.max(0, beam.tip - dt * 1.6);
      let strain = 0;
      for (const joint of beam.joints) strain = Math.max(strain, joint.stress);
      beam.stress = Math.max(0, beam.stress - dt * 5.1) + (strain * (120 / beam.material.strength) * 100) * dt;
      if (beam.stress > 1) yard.breakBeam(beam, 1 + beam.stress);
      if (beam.fuse !== undefined) {
        beam.fuse -= dt;
        if (beam.fuse <= 0) yard.detonate(beam, 1);
      }
      if (beam.body.position.y > WORLD.bottom + 160) stripBeam(beam);
    }

    for (let i = dust.length - 1; i >= 0; i -= 1) {
      const mote = dust[i];
      mote.age += dt;
      mote.x += mote.vx * 60 * dt;
      mote.y += mote.vy * 60 * dt;
      mote.vy += dt * 2.2;
      if (mote.age > mote.life) dust.splice(i, 1);
    }
    if (dust.length > MAX_DUST) dust.splice(0, dust.length - MAX_DUST);

    for (let i = shards.length - 1; i >= 0; i -= 1) {
      const shard = shards[i];
      shard.age += dt;
      if (shard.age > SHARD_LIFE || shard.body.position.y > WORLD.bottom + 200) {
        Composite.remove(world, shard.body);
        shards.splice(i, 1);
      }
    }
  }

  function sparks(at, material, count) {
    for (let i = 0; i < count; i += 1) {
      dust.push({
        x: at.x, y: at.y, vx: between(random, -1.6, 1.6), vy: between(random, -1.8, 0.5),
        life: between(random, 0.18, 0.5), age: 0, size: between(random, 0.7, 1.8), kind: 'spark',
        tone: material.key === 'steel' ? 'white' : 'amber',
      });
    }
  }

  function debris(beam, at, force) {
    const material = beam.material;
    for (let i = 0; i < 12 + Math.min(14, force * 4); i += 1) {
      dust.push({
        x: at.x + between(random, -8, 8), y: at.y + between(random, -8, 8),
        vx: between(random, -2.4, 2.4), vy: between(random, -2.6, 1), life: between(random, 0.4, 1.3),
        age: 0, size: between(random, 1, 4), kind: 'puff', tone: material.key === 'stone' ? 'slate' : 'dust',
      });
    }
    const chunks = Math.min(4, 1 + Math.floor(force));
    for (let i = 0; i < chunks && shards.length < MAX_SHARDS; i += 1) {
      const size = between(random, 4, 9);
      const shard = Bodies.rectangle(
        at.x + between(random, -10, 10), at.y + between(random, -10, 10), size, size * between(random, 0.5, 1.4),
        { density: material.density * 1.2, friction: 0.7, restitution: 0.12, label: 'shard', chamfer: { radius: 1 } },
      );
      Body.setVelocity(shard, { x: between(random, -0.09, 0.09), y: between(random, -0.11, -0.02) });
      Body.setAngularVelocity(shard, between(random, -0.2, 0.2));
      Composite.add(world, shard);
      shards.push({ body: shard, age: 0, materialKey: beam.materialKey });
    }
  }

  // ---- scenes ---------------------------------------------------------------------------------

  yard.clear = () => {
    for (const beam of [...beams.values()]) stripBeam(beam);
    for (const shard of shards) Composite.remove(world, shard.body);
    for (const constraint of [...Composite.allConstraints(world)]) Composite.remove(world, constraint);
    for (const joint of joints.values()) if (joint.anchor) Composite.remove(world, joint.anchor);
    anchors.clear();
    joints.clear();
    dust.length = 0;
    shards.length = 0;
    destroyed = 0;
  };

  /** A fixed piece of scenery (cliff lip, tower base), welded firm at both ends. */
  yard.scenery = (materialKey, x1, y1, x2, y2) => {
    const beam = yard.layBeam(materialKey, x1, y1, x2, y2);
    if (!beam) return null;
    beam.scenery = true;
    for (const joint of beam.joints) {
      joint.scenery = true;
      yard.pinJoint(joint);
    }
    return beam;
  };

  /** Pin just one end of a beam: the other end stays free but anchored at the rock. */
  yard.pinEnd = (beam, index) => {
    const joint = beam.joints[index];
    if (joint) yard.pinJoint(joint);
  };

  /** Cut every strap on a joint; the node stays, hung free. */
  yard.unpinJoint = (joint) => {
    const straps = (joint.constraints ?? []).filter((constraint) => constraint.bodyB === joint.anchor || constraint.bodyA === joint.anchor);
    for (const constraint of straps) {
      Composite.remove(world, constraint);
      const at = joint.constraints.indexOf(constraint);
      if (at >= 0) joint.constraints.splice(at, 1);
    }
    if (joint.anchor) {
      Composite.remove(world, joint.anchor);
      anchors.delete(joint.id);
      joint.anchor = null;
    }
    joint.glow = 1;
  };

  /** Strap a whole beam: both its ends pin to the rock. */
  yard.pinBeam = (beam) => {
    for (const joint of beam.joints) yard.pinJoint(joint);
  };

  /** Split a beam at a world point into two, each keeping the joints it inherits, and pin the new knee. */
  yard.snapBeam = (beam, x, y) => {
    if (beam.broken || beam.scenery) return null;
    const p = beam.body.position;
    const a = beam.body.angle;
    const half = beam.length / 2;
    const ax = p.x - Math.cos(a) * half;
    const ay = p.y - Math.sin(a) * half;
    const bx = p.x + Math.cos(a) * half;
    const by = p.y + Math.sin(a) * half;
    const hit = pointSegment(x, y, ax, ay, bx, by);
    const t = hit.t;
    if (t < 0.12 || t > 0.88) return null;
    const kx = ax + (bx - ax) * t;
    const ky = ay + (by - ay) * t;
    const first = beam.joints[0];
    const second = beam.joints[beam.joints.length - 1];
    const materialKey = beam.materialKey;
    yard.removeBeam(beam);
    const one = yard.layBeam(materialKey, ax, ay, kx, ky);
    const two = yard.layBeam(materialKey, kx, ky, bx, by);
    if (one && first) {
      one.joints[0].beams.delete(one.id);
      one.joints[0] = first;
      first.beams.add(one.id);
    }
    if (two && second) {
      two.joints[1].beams.delete(two.id);
      two.joints[1] = second;
      second.beams.add(two.id);
    }
    const knee = yard.nearestJoint(kx, ky, WELD_RADIUS + 6);
    if (knee) yard.pinJoint(knee);
    return knee;
  };

  /** A bare rig point: a joint with a strap, no beam on it yet. */
  yard.freeRig = (x, y) => {
    const joint = jointAt(x, y);
    yard.pinJoint(joint);
    return joint;
  };

  /** Run the world forward without the game loop, for stage directions and settle time. */
  yard.settleFor = (seconds) => {
    const steps = Math.max(0, Math.round(seconds / SHOT_STEP));
    for (let i = 0; i < steps; i += 1) yard.advance(SHOT_STEP);
  };

  yard.snapshot = () => ({
    beams: [...beams.values()].filter((beam) => !beam.scenery).map((beam) => ({
      materialKey: beam.materialKey, x1: beam.ends[0].x, y1: beam.ends[0].y, x2: beam.ends[1].x, y2: beam.ends[1].y,
    })),
  });

  yard.restore = (data) => {
    yard.clear();
    for (const beam of data?.beams ?? []) yard.layBeam(beam.materialKey, beam.x1, beam.y1, beam.x2, beam.y2);
  };

  yard.mass = () => {
    let mass = 0;
    for (const beam of beams.values()) if (!beam.scenery) mass += beam.body.mass;
    return mass;
  };

  return yard;
}
