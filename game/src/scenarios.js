/* The scenes: each one stages a place, not a blank grid. A scenario owns its scenery, its props,
 * its goal test and its starting camera, and staging is the same for a seed every time. */
import { WORLD } from './config.js';

/** A cart the runs push across the ravine: a bed, a load, and two wheels it rolls on. */
function stageCart(yard, x, y) {
  const bed = yard.layBeam('wood', x - 52, y, x + 52, y);
  yard.layBeam('crate', x - 40, y - 26.3, x - 4, y - 26.3);
  yard.layBeam('crate', x + 4, y - 26.3, x + 40, y - 26.3);
  yard.layBeam('wheel', x - 34, y + 24, x - 34, y + 24.01);
  yard.layBeam('wheel', x + 34, y + 24, x + 34, y + 24.01);
  if (bed) bed.cart = true;
  return bed;
}

export function stage(yard, key, seed) {
  switch (key) {
    case 'ravine': {
      // Two ravine heads the bridge must reach, and the cart it carries.
      yard.scenery('steel', -560, -150, -430, -150);
      yard.scenery('steel', 430, -150, 560, -150);
      for (const [x, y] of [[-430, -150], [430, -150], [-430, -170], [430, -170]]) {
        const joint = yard.nearestJoint(x, y, 26);
        if (joint) yard.pinJoint(joint);
      }
      stageCart(yard, -330, -176);
      yard.settleFor(0.35);
      return { example: true, focus: { x: 0, y: -140, zoom: 0.86 }, cart: 'cart' };
    }
    case 'spire': {
      // A footing plate on the floor and a flag pole that marks the line.
      yard.scenery('stone', -80, WORLD.ground - 16, 80, WORLD.ground - 16);
      for (const x of [-80, -26, 26, 80]) {
        const joint = yard.nearestJoint(x, WORLD.ground - 16, 12);
        if (joint) yard.pinJoint(joint);
      }
      return { example: true, focus: { x: 0, y: WORLD.ground - 320, zoom: 0.8 }, flag: { x: 96, y: WORLD.ground - 170 } };
    }
    case 'demolition': {
      // A tower of crates and stone with powder at its foot, and a chalk line on the cliff.
      for (let level = 0; level < 5; level += 1) {
        const y = WORLD.ground - 28 - level * 29;
        yard.layBeam(level % 2 ? 'crate' : 'stone', -62 + level * 7, y, 62 - level * 7, y);
        if (level % 2 === 0) {
          yard.layBeam('barrel', -62 + level * 7, y - 27, -32 + level * 7, y - 27);
          yard.layBeam('barrel', 32 - level * 7, y - 27, 62 - level * 7, y - 27);
        }
      }
      return { example: true, focus: { x: 0, y: WORLD.ground - 140, zoom: 1.02 }, line: { y: WORLD.ground - 128 } };
    }
    default:
      return { example: false, focus: { x: 0, y: WORLD.ground - 170, zoom: 0.92 } };
  }
}

/** A worked example laid in the free yard: a footbridge, a hanging gantry, two loads of powder. */
export function stageExample(yard) {
  const floor = WORLD.ground - 14;
  yard.scenery('steel', -600, floor, -520, floor);
  const outer = yard.nearestJoint(-600, floor, 14);
  if (outer) yard.pinJoint(outer);

  yard.layBeam('wood', -520, floor, -380, floor - 92);
  yard.layBeam('wood', -380, floor - 92, -230, floor - 92);
  yard.layBeam('wood', -230, floor - 92, -120, floor);
  yard.layBeam('steel', -380, floor - 92, -276, floor - 92);
  yard.layBeam('crate', -350, floor - 27, -284, floor - 27);
  yard.layBeam('crate', -350, floor - 53.3, -284, floor - 53.3);
  yard.layBeam('barrel', -104, floor - 24, -64, floor - 24);

  yard.layBeam('rope', 120, -330, 300, -330);
  yard.layBeam('rope', 300, -330, 300, floor);
  yard.layBeam('wood', 220, floor - 64, 430, floor - 64);
  yard.layBeam('crate', 268, floor - 90.3, 380, floor - 90.3);
  yard.layBeam('barrel', 372, floor - 112, 414, floor - 112);
  for (const [x, y] of [[120, -330], [300, -330]]) {
    const joint = yard.nearestJoint(x, y, 16);
    if (joint) yard.pinJoint(joint);
  }
  yard.settleFor(0.5);
}
