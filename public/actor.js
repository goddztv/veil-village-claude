import * as THREE from 'three';

const ENERGY = { thinking: '#3f8bff', tool: '#ff3a22', waiting: '#ffb727', error: '#8d3fd6' };
const SCALE = 1.4;
const SPEED = 2.6;
const PUFFS = 22;
const SASHES = ['#a62f30', '#cfb27c', '#4a63a0'];
const SKINS = ['#d9a273', '#8a5638', '#f0c79c', '#6b4029', '#c48a5c'];
const HAIRS = ['#38241a', '#1b161c', '#cdbb9c', '#5b2a22', '#a34a2c'];
const SUITS = ['#1c2438', '#4a1a20', '#3d3a45', '#5a3f28', '#26324f'];
const SIZES = [1, 0.92, 1.05, 0.97, 1.02];
const HEADS = [['capuz', 'veu'], ['coque', 'sorriso'], ['rabo', 'veu'], ['franja', 'sorriso']];
const LOADS = ['rolo', 'cachecol', 'bolsa', 'lampiao'];
const PIECES = [...new Set([...HEADS.flat(), ...LOADS, 'chapeu'])];
/** A aparência só depende da ordem de chegada; guardas da vila são iguais entre si, de chapéu de palha. */
const lookOf = (index, guard) => (guard ? ['chapeu', 'veu', 'rolo'] : [...HEADS[index % 4], LOADS[(index + Math.floor(index / 4)) % 4]]);
const JOINTS = ['tronco', 'cabeca', 'bracoE', 'bracoD', 'pernaE', 'pernaD'];
const PROPS = ['pergaminho', 'chamado', 'exclamacao', 'selo', 'sino', 'xicara'];

const flameShader = {
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    varying vec2 u; uniform vec3 color; uniform float time, force, smoke, rim;
    float dice(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y); }
    void main(){
      float rise = time * mix(1.9, 0.6, smoke);
      float n = noise(vec2(u.x * 4.5, u.y * 3.2 - rise)) * 0.65 + noise(vec2(u.x * 9.0, u.y * 6.5 - rise * 1.6)) * 0.35;
      float x = abs(u.x - 0.5) * 2.0;
      float width = mix(1.0 - pow(u.y, 1.25), 0.55 + 0.45 * u.y, smoke);
      float body = smoothstep(0.0, 0.32, width - x - (n - 0.3) * mix(0.8, 0.6, smoke));
      float a = body * smoothstep(0.0, 0.1, u.y) * (1.0 - smoothstep(0.62, 1.0, u.y));
      vec3 c = mix(color, mix(vec3(1.0, 0.93, 0.75), color * 0.45, smoke), smoothstep(0.55, 1.0, body) * (1.0 - u.y) * mix(0.22, 0.55, smoke));
      c = mix(c, vec3(0.16, 0.05, 0.01), rim * (1.0 - smoothstep(0.35, 0.8, body)));
      gl_FragColor = vec4(c, a * force);
      #include <colorspace_fragment>
    }`,
};
const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const puff = new THREE.IcosahedronGeometry(0.09, 1);
const OUTLINE = new THREE.MeshBasicMaterial({ color: '#3a1c08', side: THREE.BackSide });
const rimDisc = new THREE.RingGeometry(0.37, 0.67, 28).rotateX(Math.PI / 2);
const disc = new THREE.RingGeometry(0.42, 0.62, 28).rotateX(-Math.PI / 2);

/** Contorno escuro: a mesma peça um pouco maior, vista pelo avesso. */
function outlineOf(object) {
  const parts = [];
  object.traverse((part) => part.isMesh && parts.push(part));
  for (const part of parts) {
    part.geometry.computeBoundingBox();
    const size = part.geometry.boundingBox.getSize(new THREE.Vector3());
    const middle = part.geometry.boundingBox.getCenter(new THREE.Vector3());
    const shell = new THREE.Mesh(part.geometry, OUTLINE);
    shell.scale.set(1 + 0.09 / size.x, 1 + 0.09 / size.y, 1 + 0.09 / size.z);
    shell.position.copy(middle).multiply(new THREE.Vector3(1, 1, 1).sub(shell.scale));
    part.add(shell);
  }
}

/** Monta a aparência: uma cabeça, um acessório e cores próprias. owned são os materiais a descartar. */
export function dress(model, index, guard = false) {
  const body = model.clone(true);
  const look = lookOf(index, guard);
  const lap = Math.floor(index / 5); // a cada volta as cores se combinam de outro jeito
  for (const name of PIECES) if (!look.includes(name)) body.getObjectByName(name)?.removeFromParent();
  const owned = [];
  body.traverse((part) => {
    const paint = { faixa: SASHES[index % 3], pele: SKINS[index % 5], cabelo: HAIRS[(index * 2 + lap) % 5], traje: SUITS[guard ? 0 : (index * 3 + lap * 2) % 5] }[part.material?.name];
    if (!paint) return;
    part.material = part.material.clone();
    part.material.vertexColors = false;
    part.material.color.set(paint);
    owned.push(part.material);
  });
  return { body, owned };
}

/** Um shinobi: caminha pelas pedras até a estação e encena o status. */
export class Actor {
  constructor({ model, props, index, scene, ring, guard = false }) {
    this.index = index;
    this.scene = scene;
    this.ring = ring;
    this.path = [];
    this.inside = null; // porta da estação em que está; null quando está nas pedras
    this.settled = 0; // segundos parado na estação atual
    this.phase = index * 1.7;
    this.tagPoint = new THREE.Vector3();
    this.strike = this.flinch = this.hop = this.cheer = 0; // impulsos que se apagam sozinhos

    this.group = new THREE.Group();
    Object.assign(this, dress(model, index, guard));
    this.body.scale.setScalar(SCALE * (guard ? 1 : SIZES[index % 5]));
    this.joint = Object.fromEntries(JOINTS.map((name) => [name, this.body.getObjectByName(name)]));
    this.home = this.joint.tronco.position.y;
    this.group.add(this.body);

    this.prop = {};
    for (const name of PROPS) {
      const prop = props.getObjectByName(name).clone(true);
      prop.visible = false;
      this.prop[name] = prop;
      this.group.add(prop);
    }
    outlineOf(this.prop.exclamacao);
    this.rim = new THREE.Mesh(rimDisc, OUTLINE);
    this.rim.position.y = 0.1;
    this.rim.visible = false;
    this.group.add(this.rim);
    this.flame = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...flameShader, transparent: true, depthWrite: false, uniforms: { color: { value: new THREE.Color() }, time: { value: 0 }, force: { value: 0 }, smoke: { value: 0 }, rim: { value: 0 } } }));
    this.flame.renderOrder = 4;
    this.puffs = new THREE.InstancedMesh(puff, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), PUFFS);
    this.puffs.frustumCulled = false;
    this.puffs.renderOrder = 5;
    this.halo = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    this.halo.position.y = 0.12;
    this.owned.push(this.flame.material, this.puffs.material, this.halo.material);
    this.group.add(this.flame, this.puffs, this.halo);
    scene.add(this.group);
    this.dummy = new THREE.Object3D();
  }

  dispose() {
    this.scene.remove(this.group);
    this.puffs.dispose();
    for (const material of this.owned) material.dispose();
  }

  onRing(angle) {
    const { center, radius } = this.ring;
    return new THREE.Vector3(center.x + Math.cos(angle) * radius, 0, center.z + Math.sin(angle) * radius);
  }

  angleOf(point) {
    return Math.atan2(point.z - this.ring.center.z, point.x - this.ring.center.x);
  }

  setGoal(status, { station, seat }, place, instant) {
    const moved = station !== this.station || seat !== this.seat;
    this.status = status;
    if (!moved) return;
    this.station = station;
    this.seat = seat;
    this.settled = 0;
    this.door = place.via;
    this.turn = place.turn;
    this.wander = station === 'arvore' ? 0.9 + seat * 1.9 + this.index * 0.3 : null;
    const goal = place.spots.length ? place.spots[seat % place.spots.length].clone() : this.onRing(this.wander);
    if (seat >= place.spots.length && place.spots.length) goal.z += 0.9 * Math.floor(seat / place.spots.length);
    if (instant) {
      this.group.position.copy(goal);
      this.group.rotation.y = this.turn;
      this.inside = place.via;
      return;
    }
    // sai pela porta da estação, segue o anel de pedras pelo lado mais curto e entra na próxima
    const leaving = this.inside;
    const start = leaving ?? this.group.position;
    const from = this.angleOf(start);
    const to = this.angleOf(place.via ?? goal);
    const arc = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    const steps = Math.max(1, Math.ceil(Math.abs(arc) / 0.35));
    this.path = leaving ? [leaving] : [];
    for (let i = 0; i <= steps; i++) this.path.push(this.onRing(from + (arc * i) / steps));
    if (place.via) this.path.push(place.via);
    this.path.push(goal);
  }

  walk(dt) {
    let left = SPEED * dt * (this.station === 'batalha' ? 2 : 1);
    const { position, rotation } = this.group;
    while (left > 0 && this.path.length) {
      const next = this.path[0];
      const distance = position.distanceTo(next);
      const heading = Math.atan2(next.x - position.x, next.z - position.z);
      if (distance > 0.05) rotation.y += Math.atan2(Math.sin(heading - rotation.y), Math.cos(heading - rotation.y)) * Math.min(1, dt * 9);
      if (distance <= left) {
        position.copy(next);
        this.path.shift();
        if (next === this.inside) this.inside = null;
        else if (next === this.door) this.inside = this.door;
        left -= distance;
      } else {
        position.lerp(next, left / distance);
        left = 0;
      }
    }
  }

  update(time, dt, camera, night, calm) {
    let walking = this.path.length > 0;
    if (!walking) this.settled += dt;
    if (walking) this.walk(dt);
    else if (this.wander !== null && !calm) {
      // ocioso: alterna passeio em volta da árvore e pausa
      if ((time + this.phase * 3) % 11 < 7) {
        this.wander += (dt * 0.75) / this.ring.radius;
        this.group.position.copy(this.onRing(this.wander));
        const heading = -this.wander;
        this.group.rotation.y += Math.atan2(Math.sin(heading - this.group.rotation.y), Math.cos(heading - this.group.rotation.y)) * Math.min(1, dt * 5);
        walking = true;
      }
    } else if (this.wander === null) this.group.rotation.y += Math.atan2(Math.sin(this.turn - this.group.rotation.y), Math.cos(this.turn - this.group.rotation.y)) * Math.min(1, dt * 6);

    for (const impulse of ['strike', 'flinch', 'hop']) this[impulse] = Math.max(0, this[impulse] - dt * 3);
    this.cheer = Math.max(0, this.cheer - dt);
    this.body.position.y = calm ? 0 : Math.sin(this.hop * Math.PI) * 0.5 + (this.cheer ? Math.abs(Math.sin(time * 7 + this.phase)) * 0.3 : 0);
    const arrived = !this.path.length;
    const fighting = this.station === 'batalha';
    const action = this.cheer ? 'cheer' : fighting ? 'fight' : this.status;
    if (this.cheer) walking = false;
    const t = calm ? this.phase : time + this.phase;
    this.pose(walking ? 'walk' : action, t, dt, this.path.length ? 1 : 0.55);
    this.effects(!arrived ? 'walk' : fighting && this.status !== 'error' ? 'fight' : this.status, t, dt, camera, night);
    this.group.getWorldPosition(this.tagPoint);
    const lifted = arrived && (this.status === 'waiting' || this.status === 'error');
    this.tagPoint.y += arrived && this.status === 'thinking' ? 2.2 : lifted ? 3.85 : 2.55;
  }

  pose(action, t, dt, pace) {
    const target = { y: 0, lean: 0, head: [0, 0, 0], bracoE: [0, 0, -0.12], bracoD: [0, 0, 0.12], pernaE: [0, 0, 0], pernaD: [0, 0, 0] };
    const breath = Math.sin(t * 1.8) * 0.03;
    if (action === 'walk') {
      const swing = Math.sin(t * 10 * pace) * 0.65 * Math.max(pace, 0.6);
      Object.assign(target, { y: Math.abs(Math.cos(t * 10 * pace)) * 0.04, lean: 0.1 * pace, bracoE: [swing, 0, -0.14], bracoD: [-swing, 0, 0.14], pernaE: [-swing, 0, 0], pernaD: [swing, 0, 0] });
    } else if (action === 'thinking') {
      Object.assign(target, { y: -0.3 + Math.sin(t * 1.4) * 0.05, head: [0.14, 0, 0], bracoE: [-0.75, 0, 0.42], bracoD: [-0.75, 0, -0.42], pernaE: [-1.45, 0, 0.75], pernaD: [-1.45, 0, -0.75] });
    } else if (action === 'tool') {
      const beat = Math.floor(t * 5) % 4; // troca de gesto rápida, sem copiar gesto de obra nenhuma
      const [a, b] = [[0.55, 0.55], [0.75, 0.3], [0.3, 0.75], [0.6, 0.6]][beat];
      Object.assign(target, { y: -0.05, lean: 0.12, bracoE: [-1.5 - (beat % 2) * 0.25, 0, a], bracoD: [-1.5 + (beat % 2) * 0.2, 0, -b], pernaE: [-0.12, 0, -0.24], pernaD: [0.12, 0, 0.24] });
    } else if (action === 'typing') {
      const write = Math.sin(t * 7);
      Object.assign(target, { head: [0.2, write * 0.06, 0], bracoE: [-1.15, 0, -0.2], bracoD: [-1.35 + Math.cos(t * 9) * 0.08, write * 0.2, 0.05 + write * 0.16] });
    } else if (action === 'waiting') {
      Object.assign(target, { y: Math.max(0, Math.sin(t * 5)) * 0.07, head: [-0.12, 0, Math.sin(t * 2.5) * 0.06], bracoE: [0, 0, -0.5], bracoD: [0, 0, 2.3 + Math.sin(t * 5) * 0.14] });
    } else if (action === 'done') {
      const sip = Math.max(0, Math.sin(t * 0.7) - 0.55) * 1.6;
      Object.assign(target, { y: -0.44, lean: -0.06, head: [-0.06 - sip * 0.1, Math.sin(t * 0.5) * 0.18, 0], bracoE: [-0.45, 0, 0.1], bracoD: [-1.1 - sip * 0.7, 0, -0.35], pernaE: [-1.5, 0, -0.08], pernaD: [-1.5, 0, 0.08] });
    } else if (action === 'fight') {
      const cut = Math.sin(this.strike * Math.PI);
      Object.assign(target, { y: -0.08, lean: 0.14 + cut * 0.35 - this.flinch * 0.4, head: [-0.05, 0, 0], bracoD: [-0.9 - cut * 1.9, 0, 0.25 - cut * 0.5], bracoE: [-1.2 + Math.sin(t * 5) * 0.12, 0, 0.35], pernaE: [-0.45 - cut * 0.3, 0, -0.12], pernaD: [0.45 + cut * 0.2, 0, 0.12] });
    } else if (action === 'cheer') {
      Object.assign(target, { head: [-0.25, 0, 0], bracoE: [0, 0, -2.6 + Math.sin(t * 9) * 0.25], bracoD: [0, 0, 2.6 - Math.sin(t * 9) * 0.25] });
    } else if (action === 'error') {
      Object.assign(target, { lean: 0.16, head: [0.25, Math.sin(t * 6) * 0.14, 0], bracoE: [-2.5, 0, 0.5], bracoD: [-2.5, 0, -0.5], pernaE: [0, 0, -0.14], pernaD: [0, 0, 0.14] });
    } else {
      Object.assign(target, { head: [-0.1, Math.sin(t * 0.8) * 0.45, 0] });
    }
    const k = Math.min(1, dt * (action === 'tool' || action === 'fight' ? 22 : 11));
    const { tronco, cabeca } = this.joint;
    tronco.position.y += (this.home + target.y - tronco.position.y) * k;
    tronco.rotation.x += (target.lean + breath * 0.4 - tronco.rotation.x) * k;
    const ease = (joint, [x, y, z]) => {
      joint.rotation.x += (x - joint.rotation.x) * k;
      joint.rotation.y += (y - joint.rotation.y) * k;
      joint.rotation.z += (z - joint.rotation.z) * k;
    };
    ease(cabeca, target.head);
    for (const name of ['bracoE', 'bracoD', 'pernaE', 'pernaD']) ease(this.joint[name], target[name]);
  }

  effects(action, t, dt, camera, night) {
    const { prop, flame, halo, puffs } = this;
    prop.pergaminho.visible = action === 'typing';
    prop.chamado.visible = prop.exclamacao.visible = action === 'waiting';
    prop.selo.visible = prop.sino.visible = action === 'error';
    prop.xicara.visible = action === 'done';

    if (action === 'typing') {
      const open = Math.min(1, ((t * 0.16) % 1) * 1.7);
      const length = 0.25 + open * 0.85;
      prop.pergaminho.position.set(0.05, 1.45, 0.85);
      prop.pergaminho.rotation.x = -0.35;
      prop.pergaminho.getObjectByName('papel').scale.y = length;
      prop.pergaminho.getObjectByName('rolo').position.y = -length;
      for (let i = 0; i < 5; i++) {
        const line = prop.pergaminho.getObjectByName(`linha${i}`);
        const shown = THREE.MathUtils.clamp(open * 6 - i - 0.6, 0, 1);
        line.scale.x = Math.max(0.001, shown * (i === 4 ? 0.36 : 0.64));
        line.visible = shown > 0 && -line.position.y < length - 0.08;
      }
    } else if (action === 'waiting') {
      this.hand(prop.chamado, 'bracoD', 0.16);
      prop.exclamacao.position.set(0, 2.88 + Math.sin(t * 4) * 0.08, 0);
      prop.exclamacao.scale.setScalar(1.35);
    } else if (action === 'error') {
      prop.selo.position.set(0, 0.09, 0.15);
      prop.selo.scale.setScalar(1.15);
      prop.sino.position.set(0, 2.85, 0);
      prop.sino.rotation.z = Math.sin(t * 9) * 0.4;
      prop.sino.scale.setScalar(1.2);
    } else if (action === 'done') this.hand(prop.xicara, 'bracoD', 0.07);

    const energy = ENERGY[action];
    const smoke = action === 'error' ? 1 : 0;
    const strength = { tool: 1, thinking: 0.6, waiting: 0.85, error: 0.85 }[action] ?? 0;
    const { uniforms } = flame.material;
    uniforms.force.value += (strength - uniforms.force.value) * Math.min(1, dt * 5);
    flame.visible = uniforms.force.value > 0.01;
    if (energy) {
      uniforms.color.value.set(energy);
      uniforms.smoke.value = smoke;
      uniforms.rim.value = action === 'waiting' ? 0.85 : 0;
      halo.material.color.set(energy);
    }
    uniforms.time.value = t;
    flame.scale.set({ tool: 3.1, error: 2.9 }[action] ?? 2.7, { tool: 3.5, error: 3.7 }[action] ?? 3.2, 1);
    // sempre de frente para a câmera e atrás do corpo, para não esconder o rosto
    flame.rotation.y = Math.atan2(camera.position.x - this.group.position.x, camera.position.z - this.group.position.z) - this.group.rotation.y;
    flame.position.set(-Math.sin(flame.rotation.y) * 0.42, 0.05, -Math.cos(flame.rotation.y) * 0.42);
    this.rim.visible = action === 'waiting';
    this.rim.scale.copy(halo.scale);
    halo.visible = Boolean(energy) && action !== 'error';
    halo.material.opacity = 0.55 + night * 0.25;
    halo.scale.setScalar(1.35 + Math.sin(t * 3) * 0.08);

    this.puffs.visible = !['walk', 'idle', 'typing', 'fight'].includes(action);
    if (!this.puffs.visible) return;
    puffs.material.color.set({ done: '#fff6e6', waiting: '#c26a00' }[action] ?? energy);
    puffs.material.opacity = { thinking: 0.95, tool: 0.9, waiting: 0.95, error: 0.5, done: 0.5 }[action];
    for (let i = 0; i < PUFFS; i++) {
      const seed = i / PUFFS;
      const { position, scale } = this.dummy;
      let life = (seed + t * 0.22) % 1;
      if (action === 'thinking') {
        const a = life * Math.PI * 5 + (i % 2) * Math.PI;
        const r = 1.05 - life * 0.3;
        position.set(Math.cos(a) * r, 0.15 + life * 2.5, Math.sin(a) * r);
        scale.setScalar(Math.sin(life * Math.PI) * 1.2 + 0.05);
      } else if (action === 'tool') {
        life = (seed * 3.7 + t * 0.9) % 1;
        const a = i * 2.4;
        position.set(Math.cos(a) * (0.75 - life * 0.3), life * 2.6, Math.sin(a) * 0.5);
        scale.setScalar((1 - life) * 0.75);
      } else if (action === 'waiting') {
        const a = i * 2.4 + t * 0.7;
        position.set(Math.cos(a) * 0.85, 0.2 + life * 2.1, Math.sin(a) * 0.85);
        scale.setScalar(Math.sin(life * Math.PI) * 0.55);
      } else if (action === 'error') {
        position.set(Math.sin(i * 2.4 + t * 0.6) * (0.3 + life * 0.8), 0.3 + life * 2.5, -0.35 + Math.cos(i * 1.9) * 0.3);
        scale.setScalar((1.2 + life * 2.6) * Math.sin(life * Math.PI));
      } else {
        const few = i < 7;
        position.copy(prop.xicara.position);
        position.x += Math.sin(t * 1.5 + i) * 0.05;
        position.y += 0.12 + life * 0.75;
        scale.setScalar(few ? Math.sin(life * Math.PI) * 0.6 : 0);
      }
      this.dummy.updateMatrix();
      puffs.setMatrixAt(i, this.dummy.matrix);
    }
    puffs.instanceMatrix.needsUpdate = true;
  }

  /** Põe um objeto na ponta do braço. */
  hand(object, arm, offset) {
    this.group.updateMatrixWorld();
    object.position.set(0.055, -0.41 - offset, 0);
    this.joint[arm].localToWorld(object.position);
    this.group.worldToLocal(object.position);
  }
}
