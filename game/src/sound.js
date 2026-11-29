/* Synthesised sound: no files, no network. An audio context sleeps until the first gesture, then
 * each material has its own snap, powder a thump and the goal a short phrase. */
import { MATERIALS } from './config.js';

let context = null;
let master = null;

export function awaken() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  context = new Ctor();
  master = context.createGain();
  master.gain.value = 0.28;
  master.connect(context.destination);
}

function tone(freq, seconds, type = 'sine', gain = 0.5, slide = 0) {
  if (!context) return;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, context.currentTime);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), context.currentTime + seconds);
  amp.gain.setValueAtTime(gain, context.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
  osc.connect(amp).connect(master);
  osc.start();
  osc.stop(context.currentTime + seconds + 0.02);
}

function noise(seconds, gain = 0.4, lowpass = 1600) {
  if (!context) return;
  const frames = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const amp = context.createGain();
  amp.gain.value = gain;
  source.buffer = buffer;
  source.connect(filter).connect(amp).connect(master);
  source.start();
}

/** One beam going. The material sets the pitch and the bite. */
export function snapSound(materialKey) {
  const material = MATERIALS[materialKey];
  if (!material) return;
  if (materialKey === 'steel') { noise(0.16, 0.3, 3800); tone(220, 0.22, 'triangle', 0.16, -120); }
  else if (materialKey === 'stone') { noise(0.3, 0.42, 700); tone(58, 0.32, 'sine', 0.24, -18); }
  else if (materialKey === 'rope') { tone(140, 0.13, 'sawtooth', 0.12, 90); noise(0.08, 0.2, 2200); }
  else { noise(0.2, 0.32, 1300); tone(96, 0.18, 'triangle', 0.16, -40); }
}

export function blastSound(depth = 0) {
  noise(0.6, 0.55, 520);
  tone(72, 0.5, 'sine', 0.3, -30);
  if (depth < 2) setTimeout(() => noise(0.4, 0.22, 900), 110);
}

/** A thrown beam lands a heavy slap. */
export function clackSound() {
  noise(0.08, 0.18, 2400);
}

export function goalSound(ok) {
  if (ok) {
    tone(392, 0.18, 'triangle', 0.2);
    setTimeout(() => tone(523, 0.2, 'triangle', 0.2), 140);
    setTimeout(() => tone(659, 0.32, 'triangle', 0.2), 290);
  } else {
    tone(220, 0.22, 'sine', 0.2, -70);
    setTimeout(() => tone(160, 0.34, 'sine', 0.2, -40), 180);
  }
}

export function laySound() {
  tone(540, 0.05, 'square', 0.06);
}
