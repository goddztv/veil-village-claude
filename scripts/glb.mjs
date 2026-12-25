// Mini-modelador: junta formas simples coloridas por vértice e grava um .glb pequeno.
import { BufferGeometry, Color, Euler, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from '../public/vendor/three/three.module.min.js';

export const MATERIALS = {
  base: { roughness: 0.92 },
  luz: { roughness: 1, emissive: true }, // lanternas: acendem à noite
  fenda: { roughness: 1, emissive: true }, // brilho dos invasores
  runa: { roughness: 1, emissive: true }, // marcas do Véu
  traje: { roughness: 0.92 },
  pele: { roughness: 0.8 },
  faixa: { roughness: 0.85 },
  cabelo: { roughness: 0.9 },
};

export class Model {
  constructor({ smooth = false } = {}) {
    this.smooth = smooth;
    this.nodes = new Map(); // nome -> { at, meshes: material -> dados }
  }

  /** Cria uma peça móvel com seu próprio eixo de giro. */
  node(name, at = [0, 0, 0], parent = null) {
    this.nodes.set(name, { at, parent, meshes: new Map() });
    return this;
  }

  add(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], scale = 1, node = 'corpo', mat = 'base' } = {}) {
    if (!this.nodes.has(node)) this.node(node);
    const { meshes } = this.nodes.get(node);
    if (!meshes.has(mat)) meshes.set(mat, { position: [], normal: [], color: [], index: [] });
    const out = meshes.get(mat);
    const matrix = new Matrix4().compose(
      new Vector3(...at),
      new Quaternion().setFromEuler(new Euler(...turn)),
      typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale),
    );
    const shape = geometry.clone().applyMatrix4(matrix);
    const position = shape.getAttribute('position');
    const normal = shape.getAttribute('normal');
    const paint = Array.isArray(color) ? color.map((c) => new Color(c)) : [new Color(color)];
    const known = new Map();
    const remap = [];
    const base = out.position.length / 3;
    let count = 0;
    for (let i = 0; i < position.count; i++) {
      const tint = paint[(shape.userData.tint?.[i] ?? 0) % paint.length];
      const p = [position.getX(i), position.getY(i), position.getZ(i)];
      const n = this.smooth ? [normal.getX(i), normal.getY(i), normal.getZ(i)] : [];
      const key = [...p, ...n, tint.getHex()].map((v) => Math.round(v * 5000)).join();
      if (!known.has(key)) {
        known.set(key, base + count++);
        out.position.push(...p);
        out.normal.push(...n);
        out.color.push(tint.r, tint.g, tint.b, 1);
      }
      remap.push(known.get(key));
    }
    const source = shape.index ? [...shape.index.array] : remap.map((_, i) => i);
    for (let i = 0; i < source.length; i += 3) {
      const [a, b, c] = [remap[source[i]], remap[source[i + 1]], remap[source[i + 2]]];
      if (a !== b && b !== c && a !== c) out.index.push(a, b, c);
    }
    return this;
  }

  toGlb() {
    const chunks = [];
    let length = 0;
    const json = {
      asset: { version: '2.0', generator: 'veil-village' },
      scene: 0,
      scenes: [{ nodes: [] }],
      nodes: [],
      meshes: [],
      materials: [],
      accessors: [],
      bufferViews: [],
      buffers: [],
    };
    const push = (typed, accessor, target) => {
      const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
      const padded = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
      json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, target });
      json.accessors.push({ bufferView: json.bufferViews.length - 1, ...accessor });
      chunks.push(padded);
      length += padded.length;
      return json.accessors.length - 1;
    };
    const materials = new Map();
    const material = (name) => {
      if (!materials.has(name)) {
        const { roughness, emissive } = MATERIALS[name];
        materials.set(name, json.materials.length);
        json.materials.push({ name, pbrMetallicRoughness: { roughnessFactor: roughness, metallicFactor: 0 }, ...(emissive && { emissiveFactor: [0, 0, 0] }) });
      }
      return materials.get(name);
    };
    const ids = new Map([...this.nodes.keys()].map((name, i) => [name, i]));
    for (const [name, { at, parent, meshes }] of this.nodes) {
      const primitives = [...meshes].map(([mat, d]) => {
        const count = d.position.length / 3;
        const axis = (k) => d.position.filter((_, i) => i % 3 === k);
        const bound = (fn) => [0, 1, 2].map((k) => axis(k).reduce((a, b) => fn(a, b)));
        const position = new Float32Array(d.position);
        const attributes = {
          POSITION: push(position, { componentType: 5126, count, type: 'VEC3', min: bound(Math.min).map(Math.fround), max: bound(Math.max).map(Math.fround) }, 34962),
          COLOR_0: push(Uint16Array.from(d.color, (v) => Math.round(v * 65535)), { componentType: 5123, normalized: true, count, type: 'VEC4' }, 34962),
        };
        if (this.smooth) attributes.NORMAL = push(new Float32Array(d.normal), { componentType: 5126, count, type: 'VEC3' }, 34962);
        const wide = count > 65535;
        const indices = push(wide ? new Uint32Array(d.index) : new Uint16Array(d.index), { componentType: wide ? 5125 : 5123, count: d.index.length, type: 'SCALAR' }, 34963);
        return { attributes, indices, material: material(mat) };
      });
      const node = { name, translation: at };
      if (primitives.length) node.mesh = json.meshes.push({ name, primitives }) - 1;
      json.nodes.push(node);
      if (!parent) json.scenes[0].nodes.push(ids.get(name));
    }
    for (const [name, { parent }] of this.nodes) if (parent) (json.nodes[ids.get(parent)].children ??= []).push(ids.get(name));
    json.buffers.push({ byteLength: length });

    let text = Buffer.from(JSON.stringify(json));
    text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
    const bin = Buffer.concat(chunks);
    const header = Buffer.alloc(12);
    header.write('glTF');
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
    const chunk = (size, type) => {
      const b = Buffer.alloc(8);
      b.writeUInt32LE(size, 0);
      b.writeUInt32LE(type, 4);
      return b;
    };
    return Buffer.concat([header, chunk(text.length, 0x4e4f534a), text, chunk(bin.length, 0x004e4942), bin]);
  }
}

/** Telhado de quatro águas com curva e pontas erguidas; as telhas alternam duas cores. */
export function roof(width, depth, height, { ridge = 0.5, lift = 0.35, thick = 0.14, tiles = 7 } = {}) {
  const rim = [];
  const side = (ax, az, bx, bz, n) => {
    for (let i = 0; i < n; i++) rim.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]);
  };
  const deep = Math.max(3, Math.round((tiles * depth) / width));
  side(-1, 1, 1, 1, tiles);
  side(1, 1, 1, -1, deep);
  side(1, -1, -1, -1, tiles);
  side(-1, -1, -1, 1, deep);
  const rows = 5;
  const point = (u, v, t, drop) => {
    const corner = (Math.abs(u) * Math.abs(v)) ** 6;
    const rx = (width / 2) * ridge;
    return [u * (rx + (width / 2 - rx) * t), height * (1 - t) ** 1.55 + lift * corner * t ** 3 - drop, v * (depth / 2) * t];
  };
  const position = [];
  const tint = [];
  const quad = (a, b, c, d, color) => {
    position.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) tint.push(color);
  };
  rim.forEach(([u, v], i) => {
    const [u2, v2] = rim[(i + 1) % rim.length];
    for (let r = 0; r < rows; r++) {
      const [t, s] = [r / rows, (r + 1) / rows];
      quad(point(u, v, t, 0), point(u, v, s, 0), point(u2, v2, s, 0), point(u2, v2, t, 0), i % 2);
    }
    quad(point(u, v, 1, 0), point(u, v, 1, thick), point(u2, v2, 1, thick), point(u2, v2, 1, 0), 2);
    quad(point(u2, v2, 1, thick), point(u, v, 1, thick), point(u, v, 0, thick * 2), point(u2, v2, 0, thick * 2), 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  geometry.userData.tint = tint;
  return geometry;
}

export function random(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
