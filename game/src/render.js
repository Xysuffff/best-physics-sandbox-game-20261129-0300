/* One painter for the whole yard: rock, beams, the stress readings, dust and the build screen. It
 * reads the camera and yard state and writes only to the canvas; it never decides anything. */
import { GRID, MATERIALS, TAGLINE, THICKNESS, TITLE, WORLD } from './config.js';
import { paintBeam, sparkColor } from './materials.js';
import { createBackdrop, paintLips, paintRock } from './backdrop.js';
import { clamp } from './geom.js';

export const VIEW = { width: 1280, height: 720, dpr: 1 };
const HANDLE = 26;
const PALETTE_W = 96;

/** Warm-to-hot colour of a beam under load, 0..1. */
export function stressTint(level) {
  if (level < 0.35) return null;
  if (level < 0.58) return `rgba(232, 176, 62, ${(level - 0.35) * 1.6})`;
  if (level < 0.8) return `rgba(226, 108, 44, ${(level - 0.5) * 2.2})`;
  return `rgba(238, 62, 40, ${(level - 0.7) * 2.6})`;
}

export function createRenderer(canvas, seed, design) {
  canvas.width = Math.round(VIEW.width * VIEW.dpr);
  canvas.height = Math.round(VIEW.height * VIEW.dpr);
  canvas.style.width = `${VIEW.width}px`;
  canvas.style.height = `${VIEW.height}px`;
  const ctx = canvas.getContext('2d');

  const backdrop = createBackdrop(seed, VIEW.width, VIEW.height);
  const rock = document.createElement('canvas');
  rock.width = VIEW.width;
  rock.height = VIEW.height;
  const rockCtx = rock.getContext('2d');
  const random = (() => {
    let a = seed >>> 0 || 7;
    return () => {
      a = (a * 1103515245 + 12345) >>> 0;
      return a / 4294967296;
    };
  })();
  rockCtx.scale(design.scale, design.scale);
  rockCtx.translate(design.origin.x, design.origin.y);
  paintRock(rockCtx, random);
  rockCtx.save();
  paintLips(rockCtx, random);
  rockCtx.restore();

  let camera = design.camera;
  let scene = 'build';
  let paintCount = 0;

  const renderer = {
    get camera() { return camera; },
    setCamera(next) { camera = next; },
    get scene() { return scene; },
    /** Frames drawn since boot: the shot runner waits for two before calling ready. */
    get painted() { return paintCount; },
    stepCamera(target, ease = 0.12) {
      camera.x += (target.x - camera.x) * ease;
      camera.y += (target.y - camera.y) * ease;
      camera.zoom += (target.zoom - camera.zoom) * ease;
    },
    /** Render one frame. `ui` is everything the screen paints around the yard. */
    draw(yard, ui) {
      scene = ui.scene;
      paintCount += 1;
      const { width, height } = VIEW;
      ctx.setTransform(VIEW.dpr, 0, 0, VIEW.dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (ui.scene === 'title') {
        paintTitle(ctx, width, height);
        return;
      }

      // Sky and the far ridge, parallaxed against the camera.
      ctx.drawImage(backdrop.sky, 0, 0);
      const farShift = -camera.x * backdrop.parallax * camera.zoom;
      ctx.drawImage(backdrop.far, backdrop.farRect.x + farShift + width / 2 - backdrop.farRect.w / 2, backdrop.farRect.y - 40);

      // The yard.
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-camera.x, -camera.y);
      ctx.drawImage(rock, design.origin.x - design.camera.x, design.origin.y - design.camera.y);
      drawGrid(ctx, camera);
      drawYard(ctx, yard, ui);
      ctx.restore();

      // Dust and sparks sit over the rock, still in screen space of the camera.
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-camera.x, -camera.y);
      drawMotes(ctx, yard);
      ctx.restore();

      drawHud(ctx, ui, width, height);
      if (ui.paused) drawPaused(ctx, width, height);
      if (ui.note) drawNote(ctx, ui.note, width, height);
    },
  };
  return renderer;
}

function drawGrid(ctx, camera) {
  if (camera.zoom < 0.55) return;
  const step = GRID * 2;
  const left = camera.x - VIEW.width / 2 / camera.zoom;
  const right = camera.x + VIEW.width / 2 / camera.zoom;
  const top = camera.y - VIEW.height / 2 / camera.zoom;
  const bottom = camera.y + VIEW.height / 2 / camera.zoom;
  ctx.strokeStyle = 'rgba(232, 200, 160, 0.055)';
  ctx.lineWidth = 1 / camera.zoom;
  ctx.beginPath();
  for (let x = Math.floor(left / step) * step; x < right; x += step) {
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
  }
  for (let y = Math.floor(top / step) * step; y < bottom; y += step) {
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
  }
  ctx.stroke();
}

function drawYard(ctx, yard, ui) {
  const now = performance.now();
  // Anchored nodes: a stud with its strap, so a pinned point reads as pinned.
  for (const joint of yard.joints.values()) {
    if (!joint.anchor) continue;
    ctx.strokeStyle = `rgba(240, 210, 150, ${0.5 + joint.glow * 0.5})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(joint.x, joint.y, 8 + joint.glow * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#3a2a1e';
    ctx.beginPath();
    ctx.arc(joint.x, joint.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const beam of yard.beams.values()) {
    const body = beam.body;
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    // A pressed or fresh beam lifts a touch, so an edit is visible a metre away.
    const lift = beam.tip > 0 ? 1 + beam.tip * 0.06 : 1;
    ctx.scale(lift, lift);
    paintBeam(ctx, beam.material, beam.length, beam.thickness, beam.id * 7919);
    const tint = stressTint(beam.stress);
    if (tint) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.roundRect(-beam.length / 2, -beam.thickness / 2, beam.length, beam.thickness, 3);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    if (beam.materialKey === 'barrel' && beam.fuse !== undefined) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 190, 90, ${0.4 + Math.sin(now * 0.05) * 0.4})`;
      ctx.beginPath();
      ctx.arc(0, 0, beam.thickness * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  for (const shard of yard.shards) {
    ctx.save();
    ctx.translate(shard.body.position.x, shard.body.position.y);
    ctx.rotate(shard.body.angle);
    const material = MATERIALS[shard.materialKey];
    ctx.fillStyle = material.color;
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }

  // The drag line and its ghost, then the snap handle.
  if (ui.drag && ui.drag.active) {
    const drag = ui.drag;
    ctx.strokeStyle = 'rgba(255, 232, 190, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(drag.start.x, drag.start.y);
    ctx.lineTo(drag.end.x, drag.end.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const length = Math.hypot(drag.end.x - drag.start.x, drag.end.y - drag.start.y);
    const material = MATERIALS[ui.material];
    ctx.save();
    ctx.translate((drag.start.x + drag.end.x) / 2, (drag.start.y + drag.end.y) / 2);
    ctx.rotate(Math.atan2(drag.end.y - drag.start.y, drag.end.x - drag.start.x));
    ctx.globalAlpha = 0.5;
    paintBeam(ctx, material, Math.min(length, 999), THICKNESS[ui.material], 31);
    ctx.restore();

    // The joint it will land on: a ring that reads as tied.
    const target = yard.nearestJoint(drag.end.x, drag.end.y, 20);
    if (target || yard.canAnchorAt(drag.end.x, drag.end.y)) {
      const point = target ?? drag.end;
      ctx.strokeStyle = 'rgba(255, 220, 150, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#f4e6ca';
    ctx.beginPath();
    ctx.arc(drag.end.x, drag.end.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Live joint handles within reach of the pointer.
  if (ui.hoverJoint) {
    const joint = ui.hoverJoint;
    ctx.strokeStyle = 'rgba(255, 226, 170, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(joint.x, joint.y, 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawMotes(ctx, yard) {
  for (const mote of yard.dust) {
    const life = 1 - mote.age / mote.life;
    if (mote.kind === 'spark') {
      ctx.fillStyle = mote.tone === 'ember'
        ? `rgba(255, ${Math.round(150 + 60 * life)}, 70, ${life})`
        : mote.tone === 'white' ? `rgba(255, 246, 214, ${life})` : `rgba(255, 200, 110, ${life})`;
      ctx.fillRect(mote.x - mote.size / 2, mote.y - mote.size, mote.size, mote.size * 2.4);
    } else {
      ctx.fillStyle = mote.tone === 'slate' ? `rgba(120, 110, 100, ${life * 0.5})` : `rgba(196, 164, 128, ${life * 0.45})`;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.size * (1.4 - life * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---- the build screen -------------------------------------------------------------------------

function drawHud(ctx, ui, width, height) {
  const scenario = ui.scenario;
  drawTitleStrip(ctx);
  drawPalette(ctx, ui, height);
  drawScenarioCard(ctx, ui, width);

  // Goal card and run state.
  if (ui.run) drawRun(ctx, ui.run, width);
  else if (scenario.goal) drawGoal(ctx, scenario, ui, width);

  // Bottom strip: the tallest new mark's numbers, then the yard totals.
  const stats = ui.stats;
  ctx.fillStyle = 'rgba(22, 15, 13, 0.72)';
  ctx.fillRect(0, height - 46, width - 260, 46);
  ctx.font = '600 13px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#cbb79b';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`beams ${stats.beams}`, 24, height - 23);
  ctx.fillText(`joints ${stats.joints}`, 108, height - 23);
  ctx.fillText(`snapped ${stats.destroyed}`, 196, height - 23);
  if (ui.scenario.budget !== Infinity) {
    const wallet = ui.budget;
    ctx.fillStyle = wallet < 4 ? '#f0a06a' : '#d8c39f';
    ctx.fillText(`budget ${wallet}`, 300, height - 23);
    ctx.fillStyle = 'rgba(60, 42, 30, 0.8)';
    ctx.fillRect(390, height - 31, 200, 14);
    ctx.fillStyle = wallet < 4 ? '#e28a52' : '#c9a25e';
    ctx.fillRect(392, height - 29, Math.max(0, Math.min(1, wallet / Math.max(1, ui.scenario.budget))) * 196, 10);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8d7a63';
  ctx.fillText(`${TITLE}  ·  ${ui.material}  ·  gravity ${ui.gravityLabel}  ·  G round  ·  R run  ·  N new  ·  H help`, width - 20, height - 23);
}

function drawTitleStrip(ctx) {
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = '700 21px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#f0dcbc';
  ctx.fillText(TITLE, 24, 36);
  ctx.font = '600 12px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#b39a7c';
  ctx.fillText(TAGLINE.toUpperCase(), 24, 56);
}

function drawPalette(ctx, ui, height) {
  const top = 84;
  for (let i = 0; i < ui.palette.length; i += 1) {
    const key = ui.palette[i];
    const material = MATERIALS[key];
    const y = top + i * 62;
    const active = key === ui.material;
    ctx.fillStyle = active ? 'rgba(240, 210, 158, 0.18)' : 'rgba(20, 14, 12, 0.62)';
    ctx.beginPath();
    ctx.roundRect(14, y, PALETTE_W - 22, 54, 9);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = 'rgba(255, 222, 168, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(66, y + 27);
    ctx.rotate(-0.22);
    paintBeam(ctx, material, 46, Math.min(12, THICKNESS[key] * 0.7), 77);
    ctx.restore();
    ctx.fillStyle = active ? '#f6e5c4' : '#c2ab8c';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 15px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(material.hotkey, 22, y + 22);
    ctx.font = '600 10px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(material.name.toLowerCase(), 22, y + 42);
  }
  const foot = top + ui.palette.length * 62 + 16;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8f7b62';
  ctx.font = '600 10px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText('drag to lay', 20, foot);
  ctx.fillText('W drift · G grav', 20, foot + 16);
}

function drawScenarioCard(ctx, ui, width) {
  ctx.fillStyle = 'rgba(20, 14, 12, 0.66)';
  ctx.beginPath();
  ctx.roundRect(width - 292, 20, 272, 104, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 200, 150, 0.2)';
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f0dcbc';
  ctx.font = '700 17px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(`${ui.scenario.icon}  ${ui.scenario.name}`, width - 272, 52);
  ctx.fillStyle = '#c2ab8c';
  ctx.font = '500 12px "Trebuchet MS", system-ui, sans-serif';
  wrapText(ctx, ui.scenario.blurb, width - 272, 74, 236, 16);
  ctx.fillStyle = '#8f7b62';
  ctx.font = '600 10px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText('N new scenario · arrows pick', width - 272, 112);
}

function drawGoal(ctx, scenario, ui, width) {
  const goal = ui.goalState;
  ctx.fillStyle = 'rgba(20, 14, 12, 0.7)';
  ctx.beginPath();
  ctx.roundRect(width / 2 - 170, 18, 340, 66, 12);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f1dfbf';
  ctx.font = '700 15px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(scenario.goal === 'height' ? 'Flag line: +170 m' : scenario.goal === 'cross' ? 'Get the cart across the ravine' : 'Bring the stack below the chalk line', width / 2, 44);
  ctx.fillStyle = goal.fail ? '#e28a52' : goal.done ? '#a8d08a' : '#bda78c';
  ctx.font = '600 12px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(goal.fail ? 'pressure spent: the run stands as built' : goal.done ? 'the run stands. R to run it' : 'press R to run · the scene stays buildable', width / 2, 66);
}

function drawRun(ctx, run, width) {
  ctx.fillStyle = 'rgba(20, 12, 10, 0.82)';
  ctx.beginPath();
  ctx.roundRect(width / 2 - 150, 18, 300, 74, 12);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6d9aa';
  ctx.font = '800 22px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(run.label, width / 2, 48);
  ctx.font = '600 12px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#c9ab84';
  ctx.fillText(`t ${run.clock}s`, width / 2, 74);
}

function drawPaused(ctx, width, height) {
  ctx.fillStyle = 'rgba(12, 8, 8, 0.5)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4e3c2';
  ctx.font = '700 30px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText('Paused', width / 2, height / 2 - 6);
  ctx.font = '600 14px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#c2ab8c';
  ctx.fillText('Space to pick up the tools again', width / 2, height / 2 + 26);
}

function drawNote(ctx, note, width, height) {
  ctx.fillStyle = 'rgba(24, 16, 13, 0.88)';
  ctx.beginPath();
  ctx.roundRect(width / 2 - 300, height - 150, 600, 86, 12);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2dfbc';
  ctx.font = '700 17px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(note.title, width / 2, height - 112);
  ctx.font = '500 13px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#c7b092';
  wrapText(ctx, note.body, width / 2 - 280, height - 86, 560, 17, 'center');
}

function paintTitle(ctx, width, height) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#17111a');
  gradient.addColorStop(0.55, '#3b2529');
  gradient.addColorStop(1, '#120d10');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width / 2, height * 0.42, 40, width / 2, height * 0.42, width * 0.7);
  glow.addColorStop(0, 'rgba(240, 156, 96, 0.28)');
  glow.addColorStop(1, 'rgba(240, 156, 96, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // A cast of the game's own parts, hung as a title marquee.
  const cast = [['steel', -268, 118, 0.2], ['wood', -120, 96, -0.35], ['rope', 40, 104, 0.12], ['stone', 196, 88, -0.2], ['barrel', 300, 110, 0.4]];
  for (const [key, x, y, angle] of cast) {
    ctx.save();
    ctx.translate(width / 2 + x, height * 0.62 + y);
    ctx.rotate(angle);
    paintBeam(ctx, MATERIALS[key], key === 'rope' ? 150 : 118, THICKNESS[key], x + 7);
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8e7c6';
  ctx.font = '800 78px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(TITLE, width / 2, height * 0.38);
  ctx.fillStyle = '#e3c79f';
  ctx.font = '600 22px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(TAGLINE, width / 2, height * 0.44);
  ctx.fillStyle = '#a98d6c';
  ctx.font = '500 15px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText('A beam, a joint, and the weight the run asks for. Build it, then break it.', width / 2, height * 0.5);

  ctx.fillStyle = 'rgba(246, 238, 222, 0.92)';
  ctx.beginPath();
  ctx.roundRect(width / 2 - 128, height * 0.72, 256, 46, 24);
  ctx.fill();
  ctx.fillStyle = '#2a1c17';
  ctx.font = '700 16px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText('Press Space to build', width / 2, height * 0.72 + 29);

  ctx.fillStyle = 'rgba(232, 210, 178, 0.55)';
  ctx.font = '500 13px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText('materials 1–7 · drag to lay a beam · A anchors a joint · X snaps one · G gravity · R run the scene · N new scene', width / 2, height - 54);
  ctx.fillText('the tools are yours; the physics does the arguing', width / 2, height - 32);
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, align = 'left') {
  ctx.textAlign = align;
  const words = String(text).split(/\s+/);
  let line = '';
  let cursor = y;
  for (const word of words) {
    const attempt = line ? `${line} ${word}` : word;
    if (ctx.measureText(attempt).width > maxWidth && line) {
      ctx.fillText(line, x, cursor);
      line = word;
      cursor += lineHeight;
    } else {
      line = attempt;
    }
  }
  if (line) ctx.fillText(line, x, cursor);
}

export { HANDLE, PALETTE_W };
