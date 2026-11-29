/* Slate Yard — a 2D beam-and-joint physics sandbox.
 *
 * Nothing here is a library: the sim wraps Matter.js (vendored, MIT) with its own laws, the
 * painters draw with canvas primitives, the sounds are synthesised. The build is a grid of beams
 * between welded joints; the runs test what the build carries.
 */
export const TITLE = 'Slate Yard';
export const TAGLINE = 'Rig it. Stress it. Break it.';

/** Fixed simulation step, seconds: every machine gets the same fall. */
export const STEP = 1 / 120;

/** Step the shot staging runs at (a touch coarser, so a pose settles in a few hundred ticks). */
export const SHOT_STEP = 1 / 60;

/** World extents in metres. The yard is wide; the canyon runs deeper than the eye needs. */
export const WORLD = { left: -1400, right: 1400, top: -900, bottom: 620, ground: 620 };

/** Build grid: everything snaps to it, so a joint lands where the player sees it. */
export const GRID = 25;

/** Longest beam a single drag may lay, in metres, and the shortest that is not a tap. */
export const MAX_BEAM = 260;
export const MIN_BEAM = 22;
/** How near two ends must be to weld into one joint node. */
export const WELD_RADIUS = 14;
/** Fixed nodes fuse a beam this near the cliff into it. */
export const ANCHOR_RADIUS = 26;

/** Materials: what the palette offers and how the sim treats it. */
export const MATERIALS = {
  wood: {
    key: 'wood', name: 'Pine', hotkey: '1', density: 0.0016, friction: 0.55, restitution: 0.04,
    strength: 1900, color: '#b07b45', grain: '#8d5f34', cost: 1, blurb: 'Light and cheap. Bends far, snaps loud.',
  },
  steel: {
    key: 'steel', name: 'Steel', hotkey: '2', density: 0.0078, friction: 0.5, restitution: 0.02,
    strength: 9000, color: '#8f9baa', grain: '#69737f', cost: 3, blurb: 'Heavy and stubborn. Holds, until it does not.',
  },
  rope: {
    key: 'rope', name: 'Rope', hotkey: '3', density: 0.0009, friction: 0.7, restitution: 0.01,
    strength: 2600, color: '#c9a86a', grain: '#a2844e', cost: 1, blurb: 'Pulls, never pushes. Ties what hangs.',
  },
  stone: {
    key: 'stone', name: 'Slate', hotkey: '4', density: 0.0052, friction: 0.7, restitution: 0.06,
    strength: 5200, color: '#7d7468', grain: '#5d564d', cost: 2, blurb: 'Dead weight. Good under, bad above.',
  },
  crate: {
    key: 'crate', name: 'Crate', hotkey: '5', density: 0.0022, friction: 0.6, restitution: 0.08,
    strength: 1400, color: '#c79a4e', grain: '#9a7538', cost: 2, blurb: 'The cargo the runs want moved.',
  },
  barrel: {
    key: 'barrel', name: 'Powder', hotkey: '6', density: 0.0028, friction: 0.5, restitution: 0.1,
    strength: 900, color: '#c05a3c', grain: '#8e3f28', cost: 3, blurb: 'Goes off when hit hard enough.',
  },
  wheel: {
    key: 'wheel', name: 'Wheel', hotkey: '7', density: 0.0021, friction: 0.95, restitution: 0.18,
    strength: 2400, color: '#5d6673', grain: '#3d444e', cost: 2, blurb: 'Rolls under a frame. Needs an axle.',
  },
};

export const MATERIAL_ORDER = ['wood', 'steel', 'rope', 'stone', 'crate', 'barrel', 'wheel'];

/** Thickness of a laid beam, metres, per material. */
export const THICKNESS = { wood: 12, steel: 10, rope: 7, stone: 18, crate: 26, barrel: 22, wheel: 44 };

/** Scenarios: each stages a place, a goal and a budget rather than a blank yard. */
export const SCENARIOS = [
  {
    key: 'free', name: 'Free Yard', icon: '◌', blurb: 'A worked example and nothing to fail: build, poke, break.',
    budget: Infinity, goal: null,
  },
  {
    key: 'ravine', name: 'Ravine Run', icon: '▭', blurb: 'Bridge the chasm and get the cart across intact.',
    budget: 46, goal: 'cross',
  },
  {
    key: 'spire', name: 'Sky Spire', icon: '▲', blurb: 'Raise a tower past the flag line and hold it 8 s.',
    budget: 54, goal: 'height',
  },
  {
    key: 'demolition', name: 'Rubble Line', icon: '✸', blurb: 'Bring the red stack below the chalk line on 18 powder.',
    budget: 18, goal: 'demolish',
  },
];
