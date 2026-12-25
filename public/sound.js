// Sons da vila, todos sintetizados na hora: nenhum arquivo de áudio. Desligados até a pessoa ligar.
import { memory } from './i18n.js';

let noise = null;
function hiss(ctx, out, at, { from, to = from, q = 1, length, gain, attack = 0.005, type = 'bandpass' }) {
  if (noise?.sampleRate !== ctx.sampleRate) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = Object.assign(ctx.createBufferSource(), { buffer: noise, loop: true });
  const filter = Object.assign(ctx.createBiquadFilter(), { type });
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  source.connect(filter).connect(envelope(ctx, at, attack, length, gain)).connect(out);
  source.start(at, Math.random());
  source.stop(at + length + 0.05);
}
function tone(ctx, out, at, { from, to = from, length, gain, attack = 0.004, type = 'sine' }) {
  const source = Object.assign(ctx.createOscillator(), { type });
  source.frequency.setValueAtTime(from, at);
  source.frequency.exponentialRampToValueAtTime(to, at + length);
  source.connect(envelope(ctx, at, attack, length, gain)).connect(out);
  source.start(at);
  source.stop(at + length + 0.05);
}
function envelope(ctx, at, attack, length, gain) {
  const node = ctx.createGain();
  node.gain.setValueAtTime(0.0001, at);
  node.gain.exponentialRampToValueAtTime(gain, at + attack);
  node.gain.exponentialRampToValueAtTime(0.0001, at + length);
  return node;
}

const NOTES = [293.7, 349.2, 392, 440, 587.3]; // escala de cinco notas
const RECIPES = {
  rift(ctx, out, at) {
    tone(ctx, out, at, { from: 38, to: 74, length: 2.2, gain: 0.5, attack: 0.5, type: 'sawtooth' });
    hiss(ctx, out, at, { from: 180, to: 2600, q: 1.5, length: 1.5, gain: 0.5, attack: 0.9 });
    tone(ctx, out, at + 1.3, { from: 110, to: 32, length: 1.2, gain: 0.8 });
  },
  drum(ctx, out, at) {
    tone(ctx, out, at, { from: 118, to: 46, length: 0.42, gain: 0.55 });
    hiss(ctx, out, at, { from: 420, length: 0.06, gain: 0.2 });
  },
  rim(ctx, out, at) {
    hiss(ctx, out, at, { from: 1700, q: 5, length: 0.05, gain: 0.28 });
  },
  slash(ctx, out, at) {
    hiss(ctx, out, at, { from: 4200, to: 900, q: 2.2, length: 0.17, gain: 0.3, attack: 0.03 });
  },
  hit(ctx, out, at) {
    hiss(ctx, out, at, { from: 5200, to: 1600, q: 2, length: 0.14, gain: 0.25, attack: 0.02 });
    for (const [from, gain] of [[1240, 0.07], [1873, 0.05], [2711, 0.03]]) tone(ctx, out, at + 0.03, { from, length: 0.32, gain, type: 'triangle' });
  },
  fall(ctx, out, at) {
    tone(ctx, out, at, { from: 520, to: 60, length: 0.55, gain: 0.22, type: 'triangle' });
    hiss(ctx, out, at, { from: 1800, to: 240, length: 0.5, gain: 0.25 });
  },
  bolt(ctx, out, at) {
    hiss(ctx, out, at, { from: 7000, to: 500, q: 0.5, length: 0.28, gain: 0.7 });
    hiss(ctx, out, at + 0.04, { from: 240, to: 60, q: 0.6, length: 1.1, gain: 0.8, type: 'lowpass' });
  },
  victory(ctx, out, at) {
    NOTES.forEach((from, i) => tone(ctx, out, at + i * 0.13, { from, length: 0.9, gain: 0.2, type: 'triangle' }));
    tone(ctx, out, at + 0.65, { from: 90, to: 46, length: 0.7, gain: 0.6 });
  },
  bell(ctx, out, at) {
    for (const [ratio, gain] of [[1, 0.22], [2.76, 0.09], [5.4, 0.04]]) tone(ctx, out, at, { from: 587.3 * ratio, length: 1.9 / Math.sqrt(ratio), gain });
  },
  chime(ctx, out, at) {
    [2, 4].forEach((n, i) => tone(ctx, out, at + i * 0.12, { from: NOTES[n], length: 0.7, gain: 0.13 }));
  },
  tap(ctx, out, at) {
    tone(ctx, out, at, { from: 340, to: 210, length: 0.1, gain: 0.2, type: 'triangle' });
  },
  gust(ctx, out, at) {
    hiss(ctx, out, at, { from: 500, to: 1500, q: 0.8, length: 1.3, gain: 0.25, attack: 0.5 });
  },
};
export const SOUNDS = Object.keys(RECIPES);
export const play = (ctx, out, name, at = ctx.currentTime) => RECIPES[name](ctx, out, at);

/** Volume geral com limitador, para uma batalha cheia não estourar. */
export function output(ctx) {
  const volume = ctx.createGain();
  volume.gain.value = 0.55;
  volume.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  return volume;
}

export function createSound(button) {
  let on = memory.get('som') === 'sim';
  let ctx = null;
  let out = null;
  const last = {};
  const wake = () => {
    if (!on) return;
    if (!ctx) {
      ctx = new AudioContext();
      out = output(ctx);
    }
    ctx.resume();
  };
  const show = () => button.setAttribute('aria-pressed', String(on));
  button.addEventListener('click', () => {
    on = !on;
    memory.set('som', on ? 'sim' : 'nao');
    show();
    if (on) wake();
    else ctx?.suspend();
    emit('tap');
  });
  // o navegador só libera áudio depois de um clique, mesmo para quem já tinha ligado
  addEventListener('pointerdown', wake);
  show();
  const emit = (name) => {
    if (!on || ctx?.state !== 'running') return;
    if (ctx.currentTime - (last[name] ?? -1) < 0.08) return; // golpes juntos viram um som só
    last[name] = ctx.currentTime;
    play(ctx, out, name);
  };
  return emit;
}
