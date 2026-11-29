/* The yard's backdrop: a canyon at dusk, painted once into a static layer. Rock strata, a far
 * ridge, hazy light and a haul road are all seeded, so the same seed paints the same canyon; the
 * world never looks the same twice. The far layer parallaxes slowly under the camera. */
import { WORLD } from './config.js';
import { between, createRandom } from './geom.js';

const FAR = { x: -2200, y: -1400, w: 4400, h: 2400 };

export const SKY = ['#1b1418', '#2a1d24', '#4a2f33', '#6f4038', '#9a5a44', '#c47a55', '#e0a068'];

export function createBackdrop(seed, width, height) {
  const random = createRandom(seed ^ 0x51ab);
  const sky = document.createElement('canvas');
  sky.width = width;
  sky.height = height;
  paintSky(sky.getContext('2d'), width, height, random);

  const far = document.createElement('canvas');
  far.width = FAR.w;
  far.height = FAR.h;
  paintFarRidge(far.getContext('2d'), random);

  return { sky, far, parallax: 0.06, farRect: FAR };
}

function paintSky(ctx, width, height, random) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  SKY.forEach((color, index) => gradient.addColorStop(index / (SKY.length - 1), color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // The last of the sun, low and behind the far ridge.
  const glow = ctx.createRadialGradient(width * 0.62, height * 0.66, 20, width * 0.62, height * 0.66, height * 0.62);
  glow.addColorStop(0, 'rgba(255, 196, 128, 0.55)');
  glow.addColorStop(0.35, 'rgba(240, 140, 86, 0.18)');
  glow.addColorStop(1, 'rgba(240, 140, 86, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // A few high thinned clouds catching the light.
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 16; i += 1) {
    const x = random() * width;
    const y = between(random, 0, height * 0.42);
    const w = between(random, 160, 520);
    const h = between(random, 8, 26);
    const cloud = ctx.createLinearGradient(x, y, x + w, y);
    cloud.addColorStop(0, 'rgba(255, 210, 170, 0)');
    cloud.addColorStop(0.5, 'rgba(255, 220, 184, 0.9)');
    cloud.addColorStop(1, 'rgba(255, 210, 170, 0)');
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintFarRidge(ctx, random) {
  ctx.clearRect(0, 0, FAR.w, FAR.h);
  const baseY = FAR.h * 0.74;
  const passes = [
    { color: '#3d2a2e', amp: 84, step: 190, alpha: 0.85 },
    { color: '#33232a', amp: 130, step: 150, alpha: 0.95 },
  ];
  for (const pass of passes) {
    ctx.globalAlpha = pass.alpha;
    ctx.fillStyle = pass.color;
    ctx.beginPath();
    ctx.moveTo(0, FAR.h);
    ctx.lineTo(0, baseY);
    let x = 0;
    let y = baseY;
    while (x < FAR.w) {
      const nextX = x + between(random, pass.step * 0.5, pass.step);
      const nextY = baseY + between(random, -pass.amp, pass.amp * 0.35);
      ctx.lineTo(nextX, nextY);
      x = nextX;
      y = nextY;
    }
    ctx.lineTo(FAR.w, y);
    ctx.lineTo(FAR.w, FAR.h);
    ctx.closePath();
    ctx.fill();
  }
  // A haul road cuts a pale shelf along the nearest ridge.
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#e0b083';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = 0; x <= FAR.w; x += 40) {
    const y = baseY + 40 + Math.sin(x * 0.004) * 16 + Math.sin(x * 0.011) * 6;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Paint the near rock: the canyon walls and floor, with strata and scree, straight into the layer. */
export function paintRock(ctx, random) {
  const layers = [
    { depth: 0, color: '#2d2320' },
    { depth: 34, color: '#3a2c27' },
    { depth: 78, color: '#4a3830' },
    { depth: 130, color: '#58433a' },
  ];
  const strata = [];
  for (let i = 0; i < 46; i += 1) {
    strata.push({
      y: between(random, WORLD.top - 200, WORLD.bottom + 40),
      lift: between(random, 4, 22),
      wobble: between(random, 2, 9),
      tone: random() > 0.5 ? 'rgba(216, 170, 120, 0.10)' : 'rgba(20, 12, 10, 0.22)',
    });
  }

  ctx.fillStyle = '#231a18';
  ctx.fillRect(WORLD.left - 900, WORLD.top - 900, (WORLD.right - WORLD.left) + 1800, (WORLD.bottom - WORLD.top) + 1400);

  // The two walls, drawn as stepped columns so they read as cut rock, not blobs.
  for (const side of [-1, 1]) {
    const face = side * 470;
    ctx.fillStyle = layers[0].color;
    ctx.beginPath();
    ctx.moveTo(face + side * 900, WORLD.top - 700);
    ctx.lineTo(face, WORLD.top - 700);
    let y = WORLD.top - 700;
    while (y < WORLD.bottom + 400) {
      const drop = between(random, 40, 120);
      const ledge = between(random, -26, 26);
      ctx.lineTo(face + ledge, y + drop);
      y += drop;
      const back = between(random, 10, 60);
      ctx.lineTo(face + side * back + ledge, y);
    }
    ctx.lineTo(face + side * 900, y);
    ctx.closePath();
    ctx.fill();

    // Beard of screed at the wall's foot.
    ctx.fillStyle = '#2a201d';
    ctx.beginPath();
    ctx.moveTo(face, WORLD.ground - 40);
    ctx.lineTo(face + side * 220, WORLD.ground - 10);
    ctx.lineTo(face + side * 240, WORLD.ground + 60);
    ctx.lineTo(face - side * 30, WORLD.ground + 30);
    ctx.closePath();
    ctx.fill();
  }

  // Light falling across the floor, dust motes in it.
  const floor = ctx.createLinearGradient(0, WORLD.ground - 340, 0, WORLD.ground + 120);
  floor.addColorStop(0, 'rgba(120, 84, 64, 0)');
  floor.addColorStop(1, 'rgba(150, 104, 74, 0.32)');
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.moveTo(WORLD.left, WORLD.ground - 340);
  for (let x = WORLD.left; x <= WORLD.right; x += 60) {
    ctx.lineTo(x, WORLD.ground - 340 + Math.sin(x * 0.01) * 20 + between(random, -6, 6));
  }
  ctx.lineTo(WORLD.right, WORLD.ground + 120);
  ctx.lineTo(WORLD.left, WORLD.ground + 120);
  ctx.closePath();
  ctx.fill();

  // The floor itself: broken slate slabs, some tilted, a light dusting of scree between.
  for (let x = WORLD.left - 400; x < WORLD.right + 400; x += between(random, 26, 64)) {
    const w = between(random, 30, 90);
    const h = between(random, 8, 20);
    const tilt = between(random, -0.18, 0.18);
    const shade = between(random, 0.7, 1);
    ctx.save();
    ctx.translate(x, WORLD.ground + between(random, 2, 24));
    ctx.rotate(tilt);
    ctx.fillStyle = `rgb(${Math.round(82 * shade)}, ${Math.round(70 * shade)}, ${Math.round(60 * shade)})`;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 12, 10, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 420; i += 1) {
    const x = between(random, WORLD.left - 300, WORLD.right + 300);
    const y = between(random, WORLD.ground - 6, WORLD.ground + 90);
    ctx.fillStyle = random() > 0.5 ? 'rgba(190, 150, 110, 0.5)' : 'rgba(40, 30, 26, 0.6)';
    ctx.fillRect(x, y, between(random, 1, 3.5), between(random, 1, 2.4));
  }

  for (const stratum of strata) {
    ctx.strokeStyle = stratum.tone;
    ctx.lineWidth = stratum.wobble;
    ctx.beginPath();
    for (let x = WORLD.left - 500; x <= WORLD.right + 500; x += 50) {
      const y = stratum.y + Math.sin(x * 0.008 + stratum.wobble) * stratum.lift;
      if (x === WORLD.left - 500) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

/** Paint the cliff lips the anchors hang from: the two high shelves the yard is rigged off. */
export function paintLips(ctx, random) {
  for (const side of [-1, 1]) {
    const lip = side * 500;
    ctx.fillStyle = '#4d3a31';
    ctx.beginPath();
    ctx.moveTo(lip + side * 240, -760);
    ctx.lineTo(lip, -760);
    let x = lip;
    let y = -760;
    while (y < -420) {
      x += side * between(random, 6, 30);
      y += between(random, 22, 60);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(x + side * 60, -392);
    ctx.lineTo(lip + side * 240, -430);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(22, 14, 12, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // A few cracks running up the lip face.
    ctx.strokeStyle = 'rgba(20, 13, 11, 0.45)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 7; i += 1) {
      let cx = lip + side * between(random, 8, 70);
      let cy = between(random, -740, -470);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s += 1) {
        cx += side * between(random, -8, 12);
        cy += between(random, 6, 18);
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }
  // The bridge-head posts where an anchored beam meets the cliff: four dark studs a side.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = '#241a16';
      ctx.beginPath();
      ctx.arc(side * (505 + between(random, 10, 40)), -520 + i * 44 + between(random, -10, 10), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
