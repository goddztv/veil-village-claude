// Gera todos os modelos da Vila do Véu. Tudo aqui é desenho próprio. Uso: node scripts/build-scene.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import {
  BoxGeometry, CapsuleGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, LatheGeometry,
  SphereGeometry, TorusGeometry, Vector2,
} from '../public/vendor/three/three.module.min.js';
import { Model, random, roof } from './glb.mjs';

const C = {
  black: '#1b161c', night: '#222d49', blue: '#3a4a70', stone: '#667089', stoneDark: '#475069',
  red: '#7a1e24', redHot: '#a62f30', redDeep: '#571519',
  sand: '#cfb27c', sandLight: '#dfc793', sandDark: '#b4955f', paper: '#efe0b9', straw: '#c79f52',
  wood: '#38241a', woodMid: '#553623', woodLight: '#7c5334', light: '#ffc46b', veil: '#8fb4ff',
};
const TILES = [C.black, '#2a2230', C.red, C.wood];
const RED_TILES = [C.red, C.redDeep, C.black, C.wood];

const box = (w, h, d) => new BoxGeometry(w, h, d);
const tube = (a, b, h, n = 8) => new CylinderGeometry(a, b, h, n);
const PI = Math.PI;
const VIOLET_GLOW = '#b673ff';
const manifest = JSON.parse(readFileSync(new URL('../scenes/vila-do-veu/manifest.json', import.meta.url), 'utf8'));

/** Símbolo da vila: um anel cortado ao meio por um fio, com as metades desencontradas. */
function emblem(m, size, color, { at = [0, 0, 0], turn = 0, thread = color, mat = 'base', node, depth = 0.4 } = {}) {
  const [x, y, z] = at;
  const place = (dx, dy, dz) => [x + dx * Math.cos(turn) + dz * Math.sin(turn), y + dy, z - dx * Math.sin(turn) + dz * Math.cos(turn)];
  const ring = size * 0.17;
  for (const side of [-1, 1]) {
    const half = new TorusGeometry(size, ring, 5, 12, PI).rotateZ(side > 0 ? -PI / 2 : PI / 2).scale(1, 1, depth);
    m.add(half, color, { at: place(side * size * 0.2, side * size * 0.24, 0), turn: [0, turn, 0], mat, node });
  }
  m.add(box(size * 0.1, size * 3.1, size * 0.1), thread, { at: place(0, 0, 0), turn: [0, turn, 0], mat, node });
}

function lantern(m, at, scale = 1) {
  const [x, y, z] = at;
  m.add(tube(0.2 * scale, 0.2 * scale, 0.42 * scale, 6), C.light, { at: [x, y, z], mat: 'luz' });
  for (const s of [-1, 1]) m.add(tube(0.15 * scale, 0.24 * scale, 0.08 * scale, 6), C.black, { at: [x, y + s * 0.25 * scale, z], turn: [s > 0 ? 0 : PI, 0, 0] });
}

function scroll(m, at, { turn = 0, length = 0.5, color = C.paper, band = C.redHot } = {}) {
  m.add(tube(0.075, 0.075, length, 7), color, { at, turn: [0, turn, PI / 2] });
  m.add(tube(0.085, 0.085, length * 0.16, 7), band, { at, turn: [0, turn, PI / 2] });
}

const models = {};

models.patio = (() => {
  const m = new Model();
  const rnd = random(7);
  m.add(tube(16.4, 15.2, 1.1, 40), C.sandDark, { at: [0, -0.57, 0] });
  m.add(tube(15.2, 11.5, 3.2, 26), C.stoneDark, { at: [0, -2.7, 0] });
  m.add(tube(11.5, 4.5, 3.6, 18), C.night, { at: [0, -6.1, 0] });
  m.add(tube(16, 16, 0.06, 40), C.sand, { at: [0, 0, 0] });
  for (let i = 0; i < 46; i++) {
    const a = rnd() * PI * 2;
    const r = Math.sqrt(rnd()) * 15;
    m.add(new CircleGeometry(0.5 + rnd() * 1.2, 7), i % 2 ? C.sandLight : '#c4a66f', { at: [Math.cos(a) * r, 0.034 + i * 0.0002, Math.sin(a) * r], turn: [-PI / 2, 0, rnd() * 6], scale: [1.5, 0.8, 1] });
  }
  // caminho de pedras em volta da árvore, com braços até as estações
  const slab = (x, z, s) => m.add(tube(s, s * 1.06, 0.09, 6), rnd() > 0.5 ? '#8a8494' : '#777488', { at: [x, 0.065, z], turn: [0, rnd() * 3, 0], scale: [1, 1, 0.72 + rnd() * 0.25] });
  const { center: [cx, cz], radius } = manifest.ring;
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * PI * 2;
    slab(cx + Math.cos(a) * (radius + (rnd() - 0.5) * 0.5), cz + Math.sin(a) * (radius + (rnd() - 0.5) * 0.5), 0.36 + rnd() * 0.1);
  }
  for (const [tx, tz] of [[-6.5, -3.6], [6.6, -3.2], [2.9, -6.6], [6.2, 3.2], [-7.6, 4.6], [4.9, 14]]) {
    const [x, z] = [tx - cx, tz - cz];
    const d = Math.hypot(x, z);
    for (let r = radius + 0.85; r < d; r += 0.82) slab(cx + (x / d) * r + (rnd() - 0.5) * 0.3, cz + (z / d) * r + (rnd() - 0.5) * 0.3, 0.34 + rnd() * 0.1);
  }
  // cerca baixa com abertura na frente
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * PI * 2;
    if (Math.abs(a - 1.19) < 0.22) continue;
    const at = (h) => [Math.cos(a) * 15.3, h, Math.sin(a) * 15.3];
    m.add(tube(0.09, 0.11, 1.05, 6), C.wood, { at: at(0.5) });
    m.add(box(1.74, 0.09, 0.07), i % 4 ? C.woodMid : C.red, { at: at(0.72), turn: [0, -a + PI / 2, 0] });
    m.add(box(1.74, 0.07, 0.06), C.woodMid, { at: at(0.36), turn: [0, -a + PI / 2, 0] });
  }
  // jardim de areia penteada
  const [gx, gz] = [-4.6, 10.6];
  m.add(tube(2.5, 2.6, 0.12, 22), C.stoneDark, { at: [gx, 0.06, gz], scale: [1.25, 1, 0.72] }).add(tube(2.3, 2.3, 0.05, 22), C.sandLight, { at: [gx, 0.12, gz], scale: [1.25, 1, 0.72] });
  for (const r of [0.75, 1.1, 1.45, 1.8, 2.12]) m.add(new TorusGeometry(r, 0.032, 3, 24), C.sandDark, { at: [gx, 0.15, gz], turn: [PI / 2, 0, 0], scale: [1.25, 0.72, 1] });
  for (const [x, z, r] of [[-0.25, 0, 0.5], [0.45, 0.15, 0.32], [0.05, -0.35, 0.26]]) m.add(new IcosahedronGeometry(r, 0), C.stone, { at: [gx + x, 0.3, gz + z], turn: [x, z * 3, 0.4], scale: [1.1, 1.2, 0.9] });
  // postes de lanterna
  for (const [x, z] of [[-4.4, 6.4], [4.7, 5], [-7.4, -1.2], [5.4, -1.8], [-3.2, -7.4], [-12.8, -1.5], [13, -1.8], [2.6, 12.6], [8.6, 11.2]]) {
    m.add(tube(0.07, 0.1, 2.1, 6), C.wood, { at: [x, 1.05, z] });
    m.add(box(0.7, 0.08, 0.08), C.wood, { at: [x, 2.02, z] });
    lantern(m, [x + 0.24, 1.62, z]);
  }
  // pedras e pinheiros escuros nas bordas
  for (let i = 0; i < 26; i++) {
    const a = PI + (i / 25 - 0.5) * PI * 1.5 + 0.5 * PI;
    const r = 13.9 + rnd() * 0.9;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (z > 9) continue;
    if (i % 3 === 0) m.add(new IcosahedronGeometry(0.4 + rnd() * 0.45, 0), C.stoneDark, { at: [x, 0.2, z], turn: [rnd(), rnd(), 0], scale: [1.2, 0.8, 1] });
    else {
      const h = 2.4 + rnd() * 1.8;
      m.add(tube(0.1, 0.15, 0.7, 5), C.wood, { at: [x, 0.35, z] });
      for (let k = 0; k < 3; k++) m.add(new ConeGeometry(0.95 - k * 0.24, h * 0.45, 7), k % 2 ? '#26334f' : C.night, { at: [x, 0.7 + h * (0.18 + k * 0.23), z], turn: [0, k + rnd(), 0] });
    }
  }
  return m;
})();

models.montanhas = (() => {
  const m = new Model();
  const rnd = random(21);
  for (let i = 0; i < 24; i++) {
    const h = 9 + rnd() * 7;
    m.add(new ConeGeometry(9 + rnd() * 6, h, 7), i % 2 ? '#5b6c93' : '#48587f', { at: [-62 + i * 5.4 + rnd() * 3, -18 + h / 2, -32 - (i % 3) * 9], turn: [0, rnd() * 3, 0] });
  }
  return m;
})();

models['sala-de-missoes'] = (() => {
  const m = new Model();
  m.add(box(6.4, 0.34, 3.4), C.woodMid, { at: [0, 0.17, -0.9] }).add(box(6.7, 0.14, 3.7), C.stoneDark, { at: [0, 0.07, -0.9] });
  for (const x of [-2.9, 2.9]) for (const z of [-2.3, 0.5]) m.add(tube(0.13, 0.15, 2.7, 7), C.red, { at: [x, 1.65, z] });
  m.add(box(5.8, 2.5, 0.14), C.wood, { at: [0, 1.6, -2.3] });
  for (let i = 0; i < 9; i++) m.add(box(0.06, 2.5, 0.05), C.woodLight, { at: [-2.6 + i * 0.65, 1.6, -2.21] });
  for (const x of [-2.9, 2.9]) m.add(box(0.12, 2.5, 1.5), C.wood, { at: [x, 1.6, -1.5] });
  m.add(box(6.1, 0.16, 0.16), C.wood, { at: [0, 2.95, 0.5] });
  m.add(roof(7.9, 5, 1.75), TILES, { at: [0, 2.98, -0.9] });
  m.add(box(4, 0.16, 0.2), C.redHot, { at: [0, 4.72, -0.9] });
  emblem(m, 0.3, C.light, { at: [0, 3.62, 1.1], thread: C.paper });
  for (const x of [-2.4, 2.4]) lantern(m, [x, 2.45, 0.7], 1.15);
  // mapa na parede e estante de pergaminhos
  m.add(box(2.5, 1.5, 0.05), C.paper, { at: [0, 1.75, -2.14] });
  for (const y of [1, 2.5]) m.add(tube(0.07, 0.07, 2.8, 6), C.red, { at: [0, y, -2.12], turn: [0, 0, PI / 2] });
  // mesa com o mapa da missão, na frente
  m.add(box(2.7, 0.14, 1.35), C.woodLight, { at: [0, 0.82, 2] });
  for (const x of [-1.15, 1.15]) for (const z of [1.5, 2.5]) m.add(box(0.14, 0.8, 0.14), C.wood, { at: [x, 0.4, z] });
  m.add(box(1.75, 0.03, 1), C.paper, { at: [0, 0.91, 2] });
  const route = [[-0.6, -0.3], [-0.25, -0.05], [0.05, -0.22], [0.35, 0.12], [0.6, 0.3]];
  route.forEach(([x, z], i) => m.add(box(0.1, 0.02, 0.1), i === 4 ? C.redHot : C.black, { at: [x, 0.935, 2 + z], turn: [0, 0.8, 0] }));
  scroll(m, [-1.12, 0.96, 2.1], { turn: 1.4 });
  scroll(m, [1.1, 0.96, 1.8], { turn: 1.8, color: C.redHot, band: C.paper });
  scroll(m, [1.12, 0.96, 2.25], { turn: 1.2 });
  return m;
})();

models['oficina-de-selos'] = (() => {
  const m = new Model();
  const rnd = random(4);
  m.add(box(5.6, 0.3, 3.2), C.woodMid, { at: [0, 0.15, -0.9] });
  for (const x of [-2.5, 2.5]) for (const z of [-2.2, 0.45]) m.add(tube(0.12, 0.14, 2.5, 7), C.wood, { at: [x, 1.5, z] });
  m.add(box(5, 2.3, 0.14), '#2b2030', { at: [0, 1.45, -2.2] });
  m.add(roof(6.9, 4.6, 1.5, { ridge: 0.35 }), RED_TILES, { at: [0, 2.75, -0.9] });
  m.add(box(2.4, 0.15, 0.18), C.black, { at: [0, 4.25, -0.9] });
  for (let i = 0; i < 5; i++) m.add(box(0.8, 0.62, 0.04), i % 2 ? C.night : C.blue, { at: [-1.76 + i * 0.88, 2.4, 0.5], turn: [0.06 * (i % 2 ? 1 : -1), 0, 0] });
  // prateleira com potes de tinta
  m.add(box(4.2, 0.1, 0.4), C.woodLight, { at: [0, 1.6, -1.95] });
  for (let i = 0; i < 8; i++) m.add(tube(0.14, 0.17, 0.3, 7), [C.redHot, C.blue, C.black, C.sand][i % 4], { at: [-1.8 + i * 0.51, 1.8, -1.95] });
  // varal de selos com marcas próprias
  for (const x of [-2.9, 2.9]) m.add(tube(0.06, 0.08, 2.3, 6), C.woodLight, { at: [x, 1.15, 1.15] });
  m.add(box(5.8, 0.035, 0.035), C.black, { at: [0, 2.2, 1.15] });
  for (let i = 0; i < 9; i++) {
    const [x, tilt] = [-2.4 + i * 0.6, (rnd() - 0.5) * 0.25];
    m.add(box(0.27, 0.62, 0.02), C.paper, { at: [x, 1.86, 1.16], turn: [0, 0, tilt] });
    m.add(box(0.15, 0.05, 0.03), C.redHot, { at: [x, 1.98, 1.17], turn: [0, 0, tilt] });
    m.add(box(0.05, 0.24, 0.03), i % 2 ? C.black : C.redHot, { at: [x, 1.8, 1.17], turn: [0, 0, tilt + (i % 3) * 0.5] });
  }
  // bancada
  m.add(box(2.6, 0.13, 1.1), C.woodLight, { at: [0, 0.8, 2.15] });
  for (const x of [-1.1, 1.1]) m.add(box(0.16, 0.76, 0.9), C.wood, { at: [x, 0.38, 2.15] });
  for (const [x, turn] of [[-0.55, 0.15], [0, -0.1], [0.5, 0.2]]) {
    m.add(box(0.34, 0.02, 0.62), C.paper, { at: [x, 0.88, 2.2], turn: [0, turn, 0] });
    m.add(new TorusGeometry(0.09, 0.022, 4, 8), C.redHot, { at: [x, 0.9, 2.2], turn: [PI / 2, 0, 0] });
  }
  m.add(tube(0.2, 0.14, 0.14, 8), C.black, { at: [1, 0.93, 2.15] });
  m.add(tube(0.13, 0.13, 0.28, 7), C.blue, { at: [-1.05, 1, 1.95] });
  for (const t of [-0.25, 0, 0.3]) m.add(tube(0.02, 0.03, 0.5, 5), C.woodLight, { at: [-1.05 + t * 0.4, 1.25, 1.95], turn: [0, 0, -t] });
  lantern(m, [-2.1, 2.2, 0.75], 1.05);
  lantern(m, [2.1, 2.2, 0.75], 1.05);
  return m;
})();

models['arena-de-treino'] = (() => {
  const m = new Model();
  m.add(tube(3.1, 3.25, 0.2, 28), C.stoneDark, { at: [0, 0.1, 0] });
  m.add(tube(2.85, 2.85, 0.06, 28), C.sandLight, { at: [0, 0.21, 0] });
  m.add(new TorusGeometry(2.35, 0.06, 4, 30), C.redHot, { at: [0, 0.25, 0], turn: [PI / 2, 0, 0] });
  for (let i = 0; i < 12; i++) m.add(box(0.36, 0.03, 0.1), C.black, { at: [Math.cos((i * PI) / 6) * 2.6, 0.25, Math.sin((i * PI) / 6) * 2.6], turn: [0, (-i * PI) / 6, 0] });
  for (const [x, z] of [[-1.5, -1.5], [0, -2], [1.5, -1.5]]) {
    m.add(tube(0.07, 0.09, 1.9, 6), C.wood, { at: [x, 1.15, z] });
    m.add(tube(0.3, 0.24, 0.8, 8), C.straw, { at: [x, 1.2, z] });
    m.add(tube(0.1, 0.1, 1.3, 7), C.straw, { at: [x, 1.42, z], turn: [0, 0, PI / 2] });
    m.add(new IcosahedronGeometry(0.25, 1), C.sandLight, { at: [x, 1.88, z] });
    for (const y of [1, 1.4]) m.add(tube(0.31, 0.31, 0.07, 8), C.red, { at: [x, y, z] });
    m.add(tube(0.42, 0.05, 0.2, 9), C.woodLight, { at: [x, 2.12, z], turn: [PI, 0, 0] });
  }
  for (const x of [-2.7, 2.7]) {
    m.add(tube(0.06, 0.08, 3.5, 6), C.wood, { at: [x, 1.75, -1.7] });
    m.add(box(0.85, 1.9, 0.05), C.red, { at: [x, 2.35, -1.64] });
    m.add(box(1, 0.08, 0.1), C.wood, { at: [x, 3.33, -1.66] });
    emblem(m, 0.22, C.paper, { at: [x, 2.5, -1.58] });
  }
  return m;
})();

models['santuario-da-barreira'] = (() => {
  const m = new Model();
  m.add(box(5.4, 0.24, 2.9), C.stoneDark, { at: [0, 0.12, 0] }).add(box(4.5, 0.24, 2.2), C.stone, { at: [0, 0.36, -0.1] });
  m.add(box(1.8, 0.16, 0.5), C.stone, { at: [0, 0.08, 1.65] });
  // portal próprio: duas colunas que se inclinam e duas vigas que não se tocam
  for (const s of [-1, 1]) {
    m.add(tube(0.17, 0.27, 3.9, 6), C.red, { at: [s * 1.75, 2.35, -0.3], turn: [0, 0, s * 0.09] });
    m.add(tube(0.33, 0.38, 0.34, 6), C.black, { at: [s * 1.92, 0.62, -0.3] });
    m.add(box(2, 0.26, 0.42), C.black, { at: [s * 1.28, 4.2 + s * 0.17, -0.3], turn: [0, 0, s * 0.12] });
    m.add(box(1.7, 0.14, 0.5), C.redHot, { at: [s * 1.32, 4.4 + s * 0.17, -0.3], turn: [0, 0, s * 0.12] });
  }
  emblem(m, 0.78, C.veil, { at: [0, 2.45, -0.3], mat: 'runa', thread: C.veil });
  // pedras com marcas inventadas: traços e pontos
  const stones = [[-2.9, 1.2, 1.25], [-2.35, 1.9, 0.8], [2.35, 1.9, 0.85], [2.95, 1.15, 1.3], [3.2, -0.6, 1.6], [-3.2, -0.6, 1.55]];
  stones.forEach(([x, z, h], i) => {
    m.add(tube(0.2, 0.36, h, 5), C.stone, { at: [x, h / 2, z], turn: [0, i, (i % 2 ? 1 : -1) * 0.06] });
    m.add(box(0.05, h * 0.36, 0.05), C.veil, { at: [x, h * 0.55, z + 0.27], mat: 'runa' });
    m.add(box(0.2, 0.05, 0.05), C.veil, { at: [x, h * (0.42 + (i % 3) * 0.12), z + 0.28], turn: [0, 0, (i % 3) * 0.5 - 0.5], mat: 'runa' });
    m.add(box(0.06, 0.06, 0.05), C.veil, { at: [x + (i % 2 ? 0.1 : -0.1), h * 0.8, z + 0.23], mat: 'runa' });
  });
  return m;
})();

models['quadro-de-missoes'] = (() => {
  const m = new Model();
  const rnd = random(12);
  for (const x of [-2.15, 2.15]) m.add(tube(0.13, 0.16, 2.7, 7), C.red, { at: [x, 1.35, 0] });
  m.add(box(4.2, 1.65, 0.14), C.woodMid, { at: [0, 1.45, 0] });
  for (let i = 0; i < 5; i++) m.add(box(4.2, 0.03, 0.16), C.wood, { at: [0, 0.8 + i * 0.33, 0] });
  for (const y of [0.62, 2.28]) m.add(box(4.5, 0.13, 0.2), C.wood, { at: [0, y, 0] });
  m.add(roof(5.3, 1.7, 0.62, { ridge: 0.75, lift: 0.22, tiles: 9 }), TILES, { at: [0, 2.5, 0] });
  const notes = [[-1.7, 1.8], [-1.1, 1.75], [-1.62, 1.1], [-1, 1.12], [1.05, 1.8], [1.65, 1.76], [1.1, 1.12], [1.72, 1.1]];
  notes.forEach(([x, y], i) => {
    const tilt = (rnd() - 0.5) * 0.25;
    m.add(box(0.44, 0.52, 0.03), i % 3 === 1 ? C.sandLight : C.paper, { at: [x, y, 0.1], turn: [0, 0, tilt] });
    for (let k = 0; k < 3; k++) m.add(box(0.28 - k * 0.05, 0.028, 0.02), C.wood, { at: [x - k * 0.02, y + 0.12 - k * 0.09, 0.125], turn: [0, 0, tilt] });
    m.add(tube(0.055, 0.055, 0.03, 7), C.redHot, { at: [x + 0.1, y - 0.17, 0.125], turn: [PI / 2, 0, 0] });
  });
  m.add(box(1.15, 1.35, 0.05), C.paper, { at: [0, 1.45, 0.1] });
  m.add(tube(0.42, 0.42, 0.06, 14), C.redHot, { at: [0, 1.45, 0.14], turn: [PI / 2, 0, 0] });
  emblem(m, 0.19, C.paper, { at: [0, 1.45, 0.19] });
  for (const x of [-2.45, 2.45]) lantern(m, [x, 2.05, 0.25], 0.95);
  return m;
})();

models['casa-de-cha'] = (() => {
  const m = new Model();
  m.add(box(5.2, 0.32, 3), C.woodMid, { at: [0, 0.16, -1] });
  for (let i = 0; i < 9; i++) m.add(box(0.03, 0.02, 3), C.wood, { at: [-2.3 + i * 0.58, 0.33, -1] });
  for (const x of [-2.3, 2.3]) for (const z of [-2.2, 0.2]) m.add(tube(0.11, 0.13, 2.2, 7), C.wood, { at: [x, 1.42, z] });
  m.add(box(4.6, 2, 0.12), C.wood, { at: [0, 1.3, -2.2] });
  for (const x of [-1.4, 0, 1.4]) {
    m.add(box(1.15, 1.45, 0.05), C.paper, { at: [x, 1.35, -2.11], mat: 'luz' });
    m.add(box(0.05, 1.45, 0.07), C.wood, { at: [x, 1.35, -2.1] }).add(box(1.15, 0.05, 0.07), C.wood, { at: [x, 1.45, -2.1] });
  }
  m.add(roof(6.5, 4.4, 1.25, { ridge: 0.6, lift: 0.3 }), TILES, { at: [0, 2.5, -1] });
  lantern(m, [-1.9, 2, 0.45], 1.05);
  lantern(m, [1.9, 2, 0.45], 1.05);
  // banco com tecido vermelho
  m.add(box(3.3, 0.1, 0.72), C.redHot, { at: [-0.35, 0.5, 1.55] });
  m.add(box(3.5, 0.08, 0.82), C.woodLight, { at: [-0.35, 0.42, 1.55] });
  for (const x of [-1.8, 1.1]) m.add(box(0.12, 0.42, 0.6), C.wood, { at: [x, 0.21, 1.55] });
  // braseiro, chaleira e xícaras
  m.add(tube(0.36, 0.28, 0.42, 9), C.black, { at: [2.15, 0.21, 1.75] });
  m.add(tube(0.27, 0.27, 0.05, 9), C.light, { at: [2.15, 0.43, 1.75], mat: 'luz' });
  m.add(new SphereGeometry(0.26, 9, 6), C.stoneDark, { at: [2.15, 0.68, 1.75], scale: [1, 0.8, 1] });
  m.add(tube(0.04, 0.06, 0.26, 6), C.stoneDark, { at: [1.89, 0.76, 1.75], turn: [0, 0, 0.9] });
  m.add(new TorusGeometry(0.2, 0.025, 4, 9, PI), C.wood, { at: [2.15, 0.82, 1.75] });
  for (const x of [0.75, 0.98]) m.add(tube(0.08, 0.06, 0.11, 8), C.paper, { at: [x, 0.6, 1.6] });
  // guarda-sol de papel
  m.add(tube(0.05, 0.05, 3, 6), C.woodLight, { at: [-2.55, 1.5, 1.5] });
  for (let i = 0; i < 12; i++) m.add(new ConeGeometry(1.45, 0.5, 1, 1, true, (i * PI) / 6, PI / 6), i % 2 ? C.red : C.redHot, { at: [-2.55, 2.9, 1.5] });
  m.add(new TorusGeometry(1.12, 0.03, 4, 12), C.paper, { at: [-2.55, 2.78, 1.5], turn: [PI / 2, 0, PI / 12] });
  return m;
})();

models['arvore-do-patio'] = (() => {
  const m = new Model();
  const rnd = random(33);
  m.add(tube(2, 2.1, 0.26, 14), C.stoneDark, { at: [0, 0.13, 0] }).add(tube(1.8, 1.8, 0.08, 14), '#4a3326', { at: [0, 0.25, 0] });
  m.add(tube(0.36, 0.6, 1.7, 7), C.woodMid, { at: [0, 1.05, 0], turn: [0, 0, 0.07] });
  m.add(tube(0.26, 0.36, 1.5, 7), C.woodMid, { at: [-0.14, 2.45, 0], turn: [0, 0.6, 0.1] });
  for (const [x, y, z, tz, tx, l] of [[0.75, 2.75, 0.1, -0.95, 0, 1.9], [-1, 3, 0, 0.9, 0, 1.9], [0, 3.2, 0.6, 0.1, 0.8, 1.6], [0, 3.1, -0.6, 0, -0.8, 1.6]]) m.add(tube(0.11, 0.2, l, 6), C.woodMid, { at: [x, y, z], turn: [tx, 0, tz] });
  for (let i = 0; i < 5; i++) m.add(tube(0.05, 0.17, 0.95, 5), C.woodMid, { at: [Math.cos(i * 1.26) * 0.6, 0.34, Math.sin(i * 1.26) * 0.6], turn: [Math.sin(i * 1.26) * 1.1, 0, -Math.cos(i * 1.26) * 1.1] });
  const leaves = [C.red, C.redHot, '#8c2529', '#b8453a', C.redDeep];
  const crown = [[0, 4.6, 0, 1.4], [1.45, 3.9, 0.2, 1.1], [-1.6, 4.1, 0.1, 1.2], [0.4, 4, 1.2, 1.05], [-0.6, 4, -1.2, 1.1], [0.9, 4.9, -0.6, 0.95], [-0.9, 5, 0.5, 0.95], [2.1, 3.45, -0.4, 0.7], [-2.35, 3.6, -0.3, 0.75]];
  crown.forEach(([x, y, z, r], i) => m.add(new IcosahedronGeometry(r, 1), leaves[i % 5], { at: [x, y, z], turn: [rnd() * 3, rnd() * 3, 0], scale: [1.08, 0.78, 1.05] }));
  for (let i = 0; i < 34; i++) {
    const a = rnd() * 6.3;
    const r = 0.7 + rnd() * 2.8;
    m.add(new CircleGeometry(0.1, 4), leaves[i % 4], { at: [Math.cos(a) * r, r < 1.75 ? 0.31 : 0.12, Math.sin(a) * r], turn: [-PI / 2, 0, rnd() * 6], scale: [1.4, 0.7, 1] });
  }
  return m;
})();

models['placa-da-vila'] = (() => {
  const m = new Model();
  for (const x of [-0.95, 0.95]) m.add(tube(0.12, 0.15, 2.2, 7), C.wood, { at: [x, 1.1, 0] });
  m.add(box(2.5, 1.15, 0.16), C.black, { at: [0, 1.45, 0] }).add(box(2.3, 0.95, 0.18), C.redDeep, { at: [0, 1.45, 0] });
  emblem(m, 0.27, C.sandLight, { at: [0, 1.45, 0.13], thread: C.paper });
  for (const s of [-1, 1]) m.add(box(0.5, 0.05, 0.04), C.sandLight, { at: [s * 0.8, 1.45, 0.11] });
  m.add(roof(3.1, 1.1, 0.42, { ridge: 0.8, lift: 0.14 }), TILES, { at: [0, 2.12, 0] });
  return m;
})();

models.shinobi = (() => {
  const m = new Model({ smooth: true });
  m.node('tronco', [0, 0.56, 0]);
  m.node('cabeca', [0, 0.6, 0], 'tronco');
  for (const [name, s] of [['bracoE', -1], ['bracoD', 1]]) m.node(name, [s * 0.25, 0.5, 0], 'tronco');
  for (const [name, s] of [['pernaE', -1], ['pernaD', 1]]) m.node(name, [s * 0.12, 0.02, 0], 'tronco');

  const lathe = (points, n = 12) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), n);
  m.add(lathe([[0.001, -0.14], [0.27, -0.14], [0.24, 0.12], [0.22, 0.3], [0.24, 0.48], [0.13, 0.58], [0.001, 0.6]]), C.night, { node: 'tronco', mat: 'traje' });
  m.add(lathe([[0.245, 0.1], [0.262, 0.14], [0.255, 0.23], [0.235, 0.25]]), C.redHot, { node: 'tronco', mat: 'faixa' });
  m.add(box(0.1, 0.3, 0.03), C.redHot, { at: [0.14, 0, 0.24], turn: [-0.08, 0, 0.12], node: 'tronco', mat: 'faixa' });
  // o que cada um carrega; a página escolhe um só (public/actor.js)
  for (const name of ['rolo', 'cachecol', 'bolsa', 'lampiao']) m.node(name, [0, 0, 0], 'tronco');
  m.add(new SphereGeometry(0.17, 12, 6), C.redHot, { at: [0, 0.53, 0], scale: [1.25, 0.5, 1.2], node: 'cachecol', mat: 'faixa' });
  for (const [x, r, l] of [[-0.12, 0.3, 0.62], [0.1, -0.22, 0.5]]) m.add(box(0.13, l, 0.03), C.redHot, { at: [x * 1.7, 0.5 - l / 2, -0.3], turn: [0.35, 0, -r], node: 'cachecol', mat: 'faixa' });
  m.add(box(0.05, 0.74, 0.03), C.wood, { at: [0, 0.24, 0.255], turn: [-0.05, 0, 0.62], node: 'bolsa' });
  m.add(box(0.05, 0.74, 0.03), C.wood, { at: [0, 0.24, -0.25], turn: [0.05, 0, 0.62], node: 'bolsa' });
  m.add(new SphereGeometry(0.15, 10, 8), C.sand, { at: [0.3, 0.0, 0.03], scale: [0.62, 1, 1.05], node: 'bolsa' });
  m.add(box(0.05, 0.12, 0.22), C.wood, { at: [0.37, 0.07, 0.03], node: 'bolsa' });
  m.add(tube(0.02, 0.025, 1.15, 6), C.wood, { at: [-0.2, 0.55, -0.28], turn: [0, 0, 0.16], node: 'lampiao' });
  m.add(tube(0.016, 0.016, 0.3, 5), C.wood, { at: [-0.41, 1.1, -0.28], turn: [0, 0, PI / 2], node: 'lampiao' });
  m.add(new SphereGeometry(0.12, 10, 8), C.paper, { at: [-0.53, 0.94, -0.28], scale: [1, 1.2, 1], node: 'lampiao', mat: 'luz' });
  for (const y of [0.8, 1.08]) m.add(tube(0.06, 0.06, 0.035, 8), C.wood, { at: [-0.53, y, -0.28], node: 'lampiao' });
  // capa curta só de um lado, presa pelo símbolo
  m.add(new SphereGeometry(0.33, 10, 6, PI * 0.95, PI * 1.25, 0.2, 1.25), C.black, { at: [0, 0.3, -0.02], scale: [1, 1.12, 0.95], node: 'rolo' });
  emblem(m, 0.05, C.sandLight, { at: [-0.13, 0.46, 0.2], node: 'tronco' });
  m.add(tube(0.075, 0.075, 0.5, 8), C.paper, { at: [0, 0.22, -0.32], turn: [0, 0, PI / 2 + 0.35], node: 'rolo' });
  m.add(tube(0.082, 0.082, 0.1, 8), C.red, { at: [0, 0.22, -0.32], turn: [0, 0, PI / 2 + 0.35], node: 'rolo' });

  const on = { node: 'cabeca' };
  m.add(new SphereGeometry(0.33, 16, 12), '#d9a273', { at: [0, 0.26, 0], scale: [1, 0.95, 0.95], ...on, mat: 'pele' });
  // uma cabeça por pessoa: capuz, coque, rabo de cavalo ou franja; o chapéu de palha é dos guardas
  for (const name of ['capuz', 'coque', 'rabo', 'franja', 'chapeu', 'veu', 'sorriso']) m.node(name, [0, 0, 0], 'cabeca');
  const open = 0.98;
  const hair = (node, length = 1.5) => {
    m.add(new SphereGeometry(0.372, 16, 8, PI / 2 + open, PI * 2 - open * 2, 0.55, length), C.wood, { at: [0, 0.27, -0.02], node, mat: 'cabelo' });
    m.add(new SphereGeometry(0.374, 16, 4, 0, PI * 2, 0, 0.74), C.wood, { at: [0, 0.27, -0.02], node, mat: 'cabelo' });
  };
  hair('coque', 1.25);
  m.add(new SphereGeometry(0.165, 10, 8), C.wood, { at: [0, 0.73, -0.1], scale: [1, 0.85, 1], node: 'coque', mat: 'cabelo' });
  m.add(tube(0.017, 0.017, 0.56, 6), C.sand, { at: [0, 0.72, -0.1], turn: [0, 0, PI / 2 - 0.3], node: 'coque' });
  m.add(new SphereGeometry(0.045, 7, 6), C.redHot, { at: [0.27, 0.8, -0.1], node: 'coque' });
  hair('rabo', 1.3);
  m.add(tube(0.075, 0.09, 0.09, 9), C.redHot, { at: [0, 0.62, -0.2], turn: [-0.6, 0, 0], node: 'rabo', mat: 'faixa' });
  for (const [y, z, r, x] of [[0.74, -0.33, 0.12, 0.04], [0.7, -0.47, 0.13, 0.09], [0.54, -0.56, 0.115, 0.13], [0.36, -0.58, 0.08, 0.15]]) m.add(new SphereGeometry(r, 9, 7), C.wood, { at: [x, y, z], node: 'rabo', mat: 'cabelo' });
  hair('franja', 1.75);
  for (const s of [-1, 1]) m.add(new CapsuleGeometry(0.075, 0.26, 3, 8), C.wood, { at: [s * 0.31, 0.12, 0.13], turn: [0, 0, s * 0.08], node: 'franja', mat: 'cabelo' });
  m.add(box(0.11, 0.05, 0.05), C.redHot, { at: [0.24, 0.47, 0.22], turn: [0, 0.6, -0.5], node: 'franja', mat: 'faixa' });
  hair('chapeu', 1.3);
  m.add(new ConeGeometry(0.55, 0.3, 18), C.sand, { at: [0, 0.67, -0.12], turn: [-0.3, 0, 0], node: 'chapeu' });
  m.add(tube(0.28, 0.38, 0.06, 18), C.redHot, { at: [0, 0.665, -0.12], turn: [-0.3, 0, 0], node: 'chapeu' });
  m.add(new SphereGeometry(0.02, 7, 5), '#5a2320', { at: [0, 0.165, 0.302], scale: [2.1, 0.7, 0.6], node: 'sorriso' });
  // capuz aberto na frente, com ponta caída, e véu cobrindo boca e nariz
  m.add(new SphereGeometry(0.385, 18, 10, PI / 2 + open, PI * 2 - open * 2, 0.55, 1.75), C.black, { at: [0, 0.27, -0.02], node: 'capuz' });
  m.add(new SphereGeometry(0.387, 18, 4, 0, PI * 2, 0, 0.72), C.black, { at: [0, 0.27, -0.02], node: 'capuz' });
  m.add(new ConeGeometry(0.16, 0.42, 8), C.black, { at: [0, 0.5, -0.36], turn: [-1.95, 0, 0], node: 'capuz' });
  m.add(new SphereGeometry(0.35, 14, 6, PI / 2 - 1.15, 2.3, 1.72, 0.85), C.redHot, { at: [0, 0.26, 0.01], scale: [1, 0.97, 0.98], node: 'veu', mat: 'faixa' });
  for (const s of [-1, 1]) {
    m.add(new SphereGeometry(0.052, 9, 8), '#120d12', { at: [s * 0.125, 0.285, 0.29], scale: [0.85, 1.35, 0.5], ...on });
    m.add(new SphereGeometry(0.017, 6, 5), '#ffffff', { at: [s * 0.125 + 0.014, 0.315, 0.318], ...on });
  }
  for (const [x, r] of [[-0.17, 0.5], [-0.06, 0.15], [0.07, -0.2], [0.18, -0.5]]) m.add(new ConeGeometry(0.075, 0.22, 5), C.wood, { at: [x, 0.455, 0.262 - Math.abs(x) * 0.25], turn: [PI - 0.35, 0, r], ...on, mat: 'cabelo' });

  for (const [node, s] of [['bracoE', -1], ['bracoD', 1]]) {
    m.add(tube(0.075, 0.125, 0.36, 9), C.night, { at: [s * 0.03, -0.17, 0], turn: [0, 0, s * 0.12], node, mat: 'traje' });
    m.add(tube(0.126, 0.126, 0.05, 9), C.redHot, { at: [s * 0.05, -0.34, 0], turn: [0, 0, s * 0.12], node, mat: 'faixa' });
    m.add(new SphereGeometry(0.075, 8, 7), '#d9a273', { at: [s * 0.055, -0.41, 0], node, mat: 'pele' });
  }
  for (const node of ['pernaE', 'pernaD']) {
    m.add(new CapsuleGeometry(0.105, 0.26, 3, 9), C.black, { at: [0, -0.24, 0], node });
    m.add(tube(0.105, 0.095, 0.16, 9), C.sand, { at: [0, -0.35, 0], node });
    m.add(new SphereGeometry(0.12, 9, 6), C.wood, { at: [0, -0.5, 0.045], scale: [0.95, 0.55, 1.35], node });
  }
  return m;
})();

models.aderecos = (() => {
  const m = new Model();
  // pergaminho aberto: o rolo de baixo desce e as linhas aparecem
  m.node('pergaminho').node('papel', [0, 0, 0], 'pergaminho').node('rolo', [0, 0, 0], 'pergaminho');
  m.add(box(0.86, 1, 0.02), C.paper, { at: [0, -0.5, 0], node: 'papel' });
  m.add(tube(0.07, 0.07, 1.04, 8), C.redHot, { at: [0, 0, 0], turn: [0, 0, PI / 2], node: 'pergaminho' });
  m.add(tube(0.07, 0.07, 1.04, 8), C.redHot, { at: [0, 0, 0], turn: [0, 0, PI / 2], node: 'rolo' });
  for (let i = 0; i < 5; i++) m.node(`linha${i}`, [-0.32, -0.2 - i * 0.17, 0.018], 'pergaminho').add(box(1, 0.05, 0.01), C.black, { at: [0.5, 0, 0], node: `linha${i}` });
  m.node('chamado');
  m.add(tube(0.1, 0.1, 0.62, 8), C.redHot, { turn: [0, 0, PI / 2], node: 'chamado' });
  for (const s of [-1, 1]) m.add(tube(0.05, 0.05, 0.1, 6), C.light, { at: [s * 0.35, 0, 0], turn: [0, 0, PI / 2], node: 'chamado' });
  m.node('exclamacao');
  m.add(tube(0.13, 0.07, 0.5, 7), '#f0b93a', { at: [0, 0.38, 0], node: 'exclamacao' }).add(new IcosahedronGeometry(0.1, 0), '#f0b93a', { node: 'exclamacao' });
  // selo rachado: disco de papel em duas metades afastadas
  m.node('selo');
  for (const s of [-1, 1]) {
    m.add(new CylinderGeometry(0.72, 0.72, 0.05, 12, 1, false, s > 0 ? 0 : PI, PI), C.paper, { at: [s * 0.09, 0, s * 0.09], node: 'selo' });
    m.add(new TorusGeometry(0.5, 0.045, 4, 9, PI), '#6b3a9c', { at: [s * 0.09, 0.04, s * 0.09], turn: [PI / 2, 0, s > 0 ? -PI / 2 : PI / 2], node: 'selo' });
  }
  m.node('sino');
  m.add(new LatheGeometry([[0.001, 0.32], [0.12, 0.3], [0.16, 0.12], [0.23, 0]].map(([x, y]) => new Vector2(x, y)), 9), '#c9923a', { node: 'sino' });
  m.add(new IcosahedronGeometry(0.06, 0), C.black, { at: [0, -0.02, 0], node: 'sino' });
  m.node('xicara').add(tube(0.08, 0.06, 0.11, 8), C.paper, { node: 'xicara' });
  return m;
})();

// Rasga-Véu: o clã invasor. Um manto rasgado sem pernas, com uma lanterna partida no lugar da cabeça.
models['rasga-veu'] = (() => {
  const m = new Model();
  const cloth = '#2b1938';
  const edge = '#4a2a63';
  m.add(tube(0.2, 0.44, 0.95, 9), cloth, { at: [0, 0.72, 0] });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    m.add(new ConeGeometry(0.15, 0.32 + (i % 3) * 0.12, 4), i % 2 ? edge : cloth, { at: [Math.sin(a) * 0.36, 0.16, Math.cos(a) * 0.36], turn: [PI, a, 0] });
  }
  for (const s of [-1, 1]) m.add(new ConeGeometry(0.2, 0.5, 5), edge, { at: [s * 0.33, 1.16, 0], turn: [0, 0, s * -1.15], scale: [1, 1, 0.8] });
  m.add(tube(0.26, 0.2, 0.1, 9), C.wood, { at: [0, 1.2, 0] });
  m.add(box(0.05, 0.6, 0.02), VIOLET_GLOW, { at: [0.04, 0.78, 0.34], turn: [-0.24, 0, 0.12], mat: 'fenda' });
  m.node('cabeca', [0, 1.3, 0]);
  const on = { node: 'cabeca' };
  m.add(tube(0.2, 0.16, 0.36, 6), VIOLET_GLOW, { at: [0, 0.24, 0], ...on, mat: 'fenda' });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + PI / 6;
    m.add(box(0.05, 0.42, 0.05), C.black, { at: [Math.sin(a) * 0.215, 0.24, Math.cos(a) * 0.215], turn: [0, a, 0], ...on });
  }
  m.add(tube(0.25, 0.19, 0.08, 6), C.black, { at: [0, 0.04, 0], ...on });
  m.add(new ConeGeometry(0.36, 0.26, 6), C.black, { at: [0.03, 0.55, 0], turn: [0, 0, -0.16], ...on });
  for (const [x, r] of [[-0.2, 0.5], [0.24, -0.75]]) m.add(new ConeGeometry(0.05, 0.34, 4), edge, { at: [x, 0.68, 0], turn: [0, 0, r], ...on });
  for (const [node, s] of [['bracoE', -1], ['bracoD', 1]]) {
    m.node(node, [s * 0.36, 1.08, 0.05]);
    m.add(tube(0.07, 0.15, 0.5, 6), cloth, { at: [s * 0.05, -0.24, 0], node });
    // lâmina em gancho
    m.add(new TorusGeometry(0.3, 0.045, 4, 9, PI * 0.85), '#8a7f9c', { at: [s * 0.05, -0.5, 0.26], turn: [0, PI / 2, 0], scale: [1, 1, 0.7], node });
    m.add(new ConeGeometry(0.05, 0.2, 4), VIOLET_GLOW, { at: [s * 0.05, -0.5, 0.56], turn: [PI, 0, 0], node, mat: 'fenda' });
  }
  return m;
})();

const out = new URL('../scenes/vila-do-veu/models/', import.meta.url);
mkdirSync(out, { recursive: true });
let total = 0;
for (const [name, model] of Object.entries(models)) {
  const bytes = model.toGlb();
  total += bytes.length;
  writeFileSync(new URL(`${name}.glb`, out), bytes);
  console.log(`${String(Math.round(bytes.length / 1024)).padStart(5)} KB  ${name}.glb`);
}
console.log(`${String(Math.round(total / 1024)).padStart(5)} KB  total`);
