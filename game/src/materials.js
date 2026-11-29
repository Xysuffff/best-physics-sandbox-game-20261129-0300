/* Looks for each material. Every painter draws in beam-local space: x runs along the beam,
 * y across it, and the caller has already moved and turned the canvas. */
import { createRandom } from './geom.js';

/** Paint one beam face. Deterministic: the same node and index always give the same marks. */
export function paintBeam(ctx, material, length, thickness, seed) {
  const random = createRandom(seed);
  const half = thickness / 2;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(-length / 2, -half, length, thickness, Math.min(4, thickness / 3))
    : ctx.rect(-length / 2, -half, length, thickness);
  ctx.fillStyle = material.color;
  ctx.fill();

  if (material.key === 'wood') {
    ctx.strokeStyle = material.grain;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.4;
    const grains = Math.max(2, Math.floor(length / 22));
    for (let i = 0; i < grains; i += 1) {
      const y = -half + 3 + random() * (thickness - 6);
      ctx.beginPath();
      ctx.moveTo(-length / 2 + 3, y);
      ctx.bezierCurveTo(-length / 6, y + random() * 4 - 2, length / 6, y + random() * 4 - 2, length / 2 - 3, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#6c4525';
    ctx.beginPath();
    ctx.arc(length / 2 - 5, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (material.key === 'steel') {
    ctx.strokeStyle = material.grain;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-length / 2 + 4, -half + 2);
    ctx.lineTo(length / 2 - 4, -half + 2);
    ctx.stroke();
    const rivets = Math.max(2, Math.floor(length / 38));
    ctx.fillStyle = '#4c545f';
    for (let i = 0; i < rivets; i += 1) {
      const x = -length / 2 + 8 + (i + 0.5) * ((length - 16) / rivets);
      for (const y of [-half + 3.5, half - 3.5]) {
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (material.key === 'stone') {
    ctx.strokeStyle = material.grain;
    ctx.lineWidth = 1;
    const chips = Math.max(2, Math.floor(length / 16));
    for (let i = 0; i < chips; i += 1) {
      const x = -length / 2 + 4 + random() * (length - 8);
      const y = -half + 3 + random() * (thickness - 6);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + random() * 5 + 2, y + random() * 4 - 2);
      ctx.stroke();
    }
  } else if (material.key === 'rope') {
    ctx.strokeStyle = material.grain;
    ctx.lineWidth = 1.6;
    const twists = Math.max(2, Math.floor(length / 7));
    for (let i = 0; i < twists; i += 1) {
      const x = -length / 2 + i * (length / twists) + 2;
      ctx.beginPath();
      ctx.moveTo(x, -half);
      ctx.lineTo(x + 3.5, half);
      ctx.stroke();
    }
  } else if (material.key === 'crate') {
    ctx.strokeStyle = material.grain;
    ctx.lineWidth = 2;
    ctx.strokeRect(-length / 2 + 3, -half + 3, length - 6, thickness - 6);
    ctx.beginPath();
    ctx.moveTo(-length / 2 + 3, -half + 3);
    ctx.lineTo(length / 2 - 3, half - 3);
    ctx.moveTo(length / 2 - 3, -half + 3);
    ctx.lineTo(-length / 2 + 3, half - 3);
    ctx.stroke();
  } else if (material.key === 'barrel') {
    ctx.fillStyle = '#e3c08a';
    ctx.fillRect(-length / 2 + 5, -half + 1, length - 10, thickness - 2);
    ctx.fillStyle = material.grain;
    ctx.fillRect(-length / 2 + 5, -half + 1, length - 10, thickness - 2);
    ctx.fillStyle = '#e3c08a';
    for (const band of [-0.3, 0.3]) {
      ctx.fillRect(band * length - 2, -half + 1, 4, thickness - 2);
    }
  } else if (material.key === 'wheel') {
    ctx.fillStyle = '#2f343b';
    ctx.beginPath();
    ctx.arc(0, 0, thickness / 2 + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = material.color;
    ctx.beginPath();
    ctx.arc(0, 0, thickness / 2 - 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8cfd8';
    for (let i = 0; i < 4; i += 1) {
      const angle = (i * Math.PI) / 4;
      ctx.save();
      ctx.rotate(angle);
      ctx.fillRect(-thickness / 2 + 4, -1.7, thickness - 8, 3.4);
      ctx.restore();
    }
    ctx.fillStyle = '#8c98a6';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20, 14, 10, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(-length / 2, -half, length, thickness, 3) : ctx.rect(-length / 2, -half, length, thickness);
  ctx.stroke();
}

/** A spark burst at a point, drawn by the effects painter. */
export function sparkColor(material) {
  return material.key === 'steel' ? '#ffe8b0' : material.key === 'stone' ? '#d9d2c4' : '#ffbf73';
}
