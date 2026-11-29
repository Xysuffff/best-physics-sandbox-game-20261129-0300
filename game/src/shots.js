/* The four screenshot poses. Each stages a real scenario, lays a build with the same calls a
 * player's drags make, then runs the scene forward so the frame shows the game mid-motion. */
import { SHOT_STEP, WORLD } from './config.js';
import { stage } from './scenarios.js';

const floor = WORLD.ground - 14;

function lay(yard, list) {
  for (const [material, x1, y1, x2, y2] of list) yard.layBeam(material, x1, y1, x2, y2);
}

function pin(yard, points) {
  for (const [x, y] of points) {
    const joint = yard.nearestJoint(x, y, 20);
    if (joint) yard.pinJoint(joint);
  }
}

/**
 * Stage a named pose. Returns the scene it belongs to, the camera, and how long to settle then
 * how long to run before the frame is painted.
 */
export function stageShot(name, yard) {
  yard.clear();
  yard.paused = false;
  yard.gravity(1);

  switch (name) {
    case 'bridge': {
      stage(yard, 'ravine', 1);
      lay(yard, [
        ['steel', -430, -150, -262, -112], ['steel', -262, -112, -96, -152], ['steel', -96, -152, 74, -112],
        ['steel', 74, -112, 246, -152], ['steel', 246, -152, 430, -150],
        ['wood', -432, -150, -304, -150], ['wood', -304, -150, -176, -150], ['wood', -176, -150, -48, -150],
        ['wood', -48, -150, 80, -150], ['wood', 80, -150, 208, -150], ['wood', 208, -150, 300, -150],
        ['rope', -430, -150, -304, -56], ['rope', -304, -56, -176, -52], ['rope', -176, -52, -48, -54],
        ['rope', -48, -54, 80, -52], ['rope', 80, -52, 208, -56], ['rope', 208, -56, 300, -150],
        ['stone', -286, -56, -222, -54], ['stone', -196, -54, -132, -52],
      ]);
      pin(yard, [[-430, -150], [430, -150]]);
      lay(yard, [['crate', -70, -178, -8, -178], ['barrel', 46, -178, 92, -178]]);
      return { scenario: 'ravine', camera: { x: -30, y: -140, zoom: 0.9 }, settle: 2.8, start: false, after: 0, label: '' };
    }
    case 'collapse': {
      stage(yard, 'spire', 1);
      for (let row = 0; row < 8; row += 1) {
        const y = floor - 26 - row * 31;
        lay(yard, [
          ['wood', -62, y, -21, y], ['wood', -21, y, 21, y], ['wood', 21, y, 62, y],
          ['wood', -60, y, -60, y - 31], ['wood', 60, y, 60, y - 31],
        ]);
        if (row === 4) yard.layBeam('barrel', -36, y - 16, -6, y - 16);
        if (row === 7) yard.layBeam('barrel', 8, y - 16, 40, y - 16);
      }
      lay(yard, [['stone', -70, floor - 250, 70, floor - 250]]);
      pin(yard, [-62, -21, 21, 62].map((x) => [x, floor - 26]));
      return { scenario: 'spire', camera: { x: 30, y: floor - 210, zoom: 1.05 }, settle: 1.5, start: true, after: 1.1, label: 'Run: hold the spire' };
    }
    case 'barge': {
      stage(yard, 'ravine', 1);
      lay(yard, [
        ['steel', -430, -150, -296, -110], ['steel', -296, -110, -126, -150], ['steel', -126, -150, 54, -110],
        ['steel', 54, -110, 226, -150], ['steel', 226, -150, 430, -150],
        ['wood', -430, -150, -300, -150], ['wood', -300, -150, -140, -150], ['wood', -140, -150, 20, -150],
        ['wood', 20, -150, 180, -150], ['wood', 180, -150, 430, -150],
        ['rope', -430, -150, -228, -302], ['rope', -228, -302, 96, -302], ['rope', 96, -302, 300, -150],
        ['rope', -168, -150, -168, -104], ['rope', 148, -150, 148, -104],
      ]);
      pin(yard, [[-430, -150], [430, -150]]);
      lay(yard, [
        ['wood', -352, -150, -268, -150], ['crate', -344, -176, -306, -176], ['crate', -334, -124, -296, -124],
        ['wheel', -330, -150, -330, -149.9], ['wheel', -290, -150, -290, -149.9],
        ['barrel', 200, -178, 244, -178],
      ]);
      return { scenario: 'ravine', camera: { x: -60, y: -190, zoom: 1.0 }, settle: 0.7, start: false, after: 0, label: '' };
    }
    case 'demolition': {
      stage(yard, 'demolition', 1);
      yard.settleFor(0.4);
      return { scenario: 'demolition', camera: { x: 0, y: WORLD.ground - 140, zoom: 1.08 }, settle: 0.05, start: false, after: 0, label: '' };
    }
    default:
      return { scenario: 'free', camera: { x: 0, y: WORLD.ground - 170, zoom: 0.9 }, settle: 0.4, start: false, after: 0, label: '' };
  }
}

export { SHOT_STEP };
