import * as THREE from 'three';

// Invasão dos Rasga-Véu: começa quando um agente está em erro e só termina quando o erro passa.
const CLAN = 7;
const SPARKS = 160;
const SPEED = 2.7;
const VIOLET = new THREE.Color('#a24dff');
const PATTERN = ['drum', null, 'rim', 'drum', null, 'drum', 'rim', 'rim']; // tambor da batalha
const BEAT = 0.26;
// como em teatro: quem luta de lado abre o corpo para a plateia, e o rosto aparece
const openUp = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle)) * 0.68;
const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

const riftShader = {
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    varying vec2 u; uniform float time, open;
    void main(){
      vec2 p = (u - 0.5) * 2.0;
      float jag = sin(p.y * 11.0 + time * 2.0) * 0.10 + sin(p.y * 23.0 - time * 3.1) * 0.06;
      float width = (1.0 - p.y * p.y) * 0.62 * open;
      float d = abs(p.x + jag * open) - width;
      float hole = smoothstep(0.02, -0.06, d);
      float rim = exp(-abs(d) * 11.0) * step(abs(p.y), 0.98) * smoothstep(0.0, 0.15, open);
      float swirl = 0.5 + 0.5 * sin(p.y * 14.0 + p.x * 9.0 - time * 4.0);
      vec3 c = mix(vec3(0.05, 0.0, 0.09), vec3(0.32, 0.08, 0.5), swirl * 0.6) * hole + vec3(0.78, 0.42, 1.0) * rim;
      gl_FragColor = vec4(c, max(hole * 0.96, rim) * (1.0 - smoothstep(0.8, 1.0, abs(p.y))));
      #include <colorspace_fragment>
    }`,
};

export function createWar({ scene, model, battle, sound }) {
  const [rx, rz] = battle.rift;
  const rift = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5.8), new THREE.ShaderMaterial({ ...riftShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, open: { value: 0 } } }));
  rift.position.set(rx, 2.8, rz);
  rift.rotation.y = 0.5;
  rift.renderOrder = 4;
  const light = new THREE.PointLight('#a24dff', 0, 16, 1.4);
  light.position.set(rx + 1.6, 2.6, rz + 0.6);
  scene.add(rift, light);

  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.16, 9, 5).translate(0, 4.5, 0), new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0, depthWrite: false }));
  scene.add(bolt);
  const arcShape = new THREE.RingGeometry(0.75, 1.02, 20, 1, -0.9, 1.8);
  const arcs = Array.from({ length: 8 }, () => {
    const arc = new THREE.Mesh(arcShape, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    arc.renderOrder = 6;
    scene.add(arc);
    return arc;
  });
  let nextArc = 0;

  const sparks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial(), SPARKS);
  sparks.frustumCulled = false;
  const bits = Array.from({ length: SPARKS }, () => ({ at: new THREE.Vector3(), go: new THREE.Vector3(), life: 0 }));
  let nextBit = 0;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < SPARKS; i++) sparks.setColorAt(i, VIOLET);
  scene.add(sparks);
  const burst = (at, count, color, force = 3) => {
    const tint = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const bit = bits[nextBit];
      bit.at.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 1.6, (Math.random() - 0.5) * 0.7));
      bit.go.set((Math.random() - 0.5) * force, 1 + Math.random() * force, (Math.random() - 0.5) * force);
      bit.life = 0.6 + Math.random() * 0.5;
      sparks.setColorAt(nextBit, tint);
      nextBit = (nextBit + 1) % SPARKS;
    }
    sparks.instanceColor.needsUpdate = true;
  };
  const slash = (at, facing, color) => {
    const arc = arcs[nextArc++ % arcs.length];
    arc.position.set(at.x, 1.25, at.z);
    arc.rotation.set((Math.random() - 0.5) * 0.9, facing - Math.PI / 2, (Math.random() - 0.5) * 1.4, 'YXZ');
    arc.material.color.set(color);
    arc.material.opacity = 1;
  };

  model.traverse((part) => {
    if (part.material?.name !== 'fenda') return;
    part.material.emissive.copy(VIOLET);
    part.material.emissiveIntensity = 1.7;
    part.castShadow = false;
  });
  const clan = Array.from({ length: CLAN }, (_, i) => {
    const group = model.clone(true);
    group.visible = false;
    scene.add(group);
    const joint = Object.fromEntries(['cabeca', 'bracoE', 'bracoD'].map((name) => [name, group.getObjectByName(name)]));
    return { group, joint, i, size: 1.25 + (i % 3) * 0.16, state: 'away', wait: i * 0.8, hp: 3, swing: 0, push: 0, cool: 1, rest: joint.cabeca.position.y };
  });

  let on = false;
  let open = 0;
  let kills = 0;
  let beat = 0;
  const fall = (foe) => {
    sound('fall');
    burst(foe.group.position, 16, '#a24dff', 4);
    foe.state = 'away';
    foe.wait = 1.5 + Math.random() * 2.5;
    foe.group.visible = false;
    kills++;
  };

  return {
    get kills() {
      return kills;
    },
    foes: clan,
    start() {
      on = true;
      beat = -7; // o tambor entra depois que a fenda abre
      sound('rift');
      kills = 0;
      clan.forEach((foe, i) => (foe.wait = 0.9 + i * 0.7));
    },
    end() {
      on = false;
      const total = kills;
      sound('victory');
      for (const foe of clan) if (foe.group.visible) fall(foe);
      kills = total;
    },
    /** Golpe de quem está assistindo: um raio derruba o invasor na hora. */
    smite(foe) {
      sound('bolt');
      bolt.position.copy(foe.group.position);
      bolt.material.opacity = 1;
      burst(foe.group.position, 14, '#ffd76a', 5);
      fall(foe);
    },
    update(time, dt, fighters, calm) {
      open += ((on ? 1 : 0) - open) * Math.min(1, dt * 2.6);
      rift.visible = open > 0.02;
      rift.material.uniforms.open.value = open;
      rift.material.uniforms.time.value = calm ? 0 : time;
      light.intensity = open * 46;
      bolt.material.opacity = Math.max(0, bolt.material.opacity - dt * 3.5);
      bolt.visible = bolt.material.opacity > 0;
      for (const arc of arcs) {
        arc.material.opacity = Math.max(0, arc.material.opacity - dt * 4.5);
        arc.visible = arc.material.opacity > 0;
        arc.scale.setScalar(1.6 - arc.material.opacity * 0.6);
      }

      if (on) {
        const step = Math.floor(beat);
        beat += dt / BEAT;
        if (Math.floor(beat) !== step && beat >= 0 && PATTERN[Math.floor(beat) % 8]) sound(PATTERN[Math.floor(beat) % 8]);
      }

      const ready = fighters.filter((f) => !f.path.length);
      for (const foe of clan) {
        const { group, joint } = foe;
        if (foe.state === 'away') {
          foe.wait -= dt;
          if (!on || foe.wait > 0 || (calm && foe.i > 2)) continue;
          foe.state = 'fight';
          foe.hp = 3;
          foe.push = 0;
          group.visible = true;
          group.position.set(rx + 0.4, 0, rz + (Math.random() - 0.5) * 1.2);
          burst(group.position, 6, '#a24dff');
        }
        // cada um encara um defensor; sobrando invasor, dois dividem o mesmo alvo
        const target = ready[foe.i % Math.max(1, ready.length)];
        const goal = target ? target.group.position : { x: battle.front[0], z: battle.front[1] + (foe.i - 3) * 0.8 };
        const side = foe.i >= ready.length && target ? 0.95 : 0;
        const gx = goal.x - (target ? 1.55 : 0);
        const gz = goal.z + (target ? 0.35 : 0) + side * (foe.i % 2 ? 1 : -1);
        const dx = gx - group.position.x;
        const dz = gz - group.position.z;
        const far = Math.hypot(dx, dz);
        foe.push = Math.max(0, foe.push - dt * 3.5);
        if (!calm) {
          const pace = foe.push > 0 ? -foe.push * 2.4 : Math.min(SPEED, far * 4);
          if (far > 0.05) {
            group.position.x += (dx / far) * pace * dt;
            group.position.z += (dz / far) * pace * dt;
          }
          if (foe.push > 0 && far <= 0.05) group.position.x -= foe.push * 2.4 * dt;
        }
        const look = Math.atan2(goal.x - group.position.x, goal.z - group.position.z);
        group.rotation.y = turnTo(group.rotation.y, target ? openUp(look) : look, Math.min(1, dt * 8));
        foe.near = Boolean(target) && far < 0.7;
        foe.cool -= dt;
        if (foe.near && foe.cool < 0 && !calm) {
          foe.cool = 1.1 + Math.random() * 0.9;
          foe.swing = 1;
          target.flinch = 1;
          slash(target.group.position, look, '#b56bff');
          sound('slash');
        }
        foe.swing = Math.max(0, foe.swing - dt * 3);
        const t = calm ? foe.i : time * 3 + foe.i * 1.7;
        group.position.y = 0.12 + Math.sin(t) * 0.09;
        group.scale.setScalar(foe.size * Math.min(1, group.scale.x / foe.size + dt * 3 || 1));
        group.rotation.x = foe.push * -0.35 + foe.swing * 0.3;
        joint.cabeca.rotation.z = Math.sin(t * 0.8) * 0.16;
        joint.cabeca.position.y = foe.rest + Math.sin(t * 1.3) * 0.04;
        joint.bracoE.rotation.x = -0.5 - Math.sin(foe.swing * Math.PI) * 1.9 + Math.sin(t) * 0.12;
        joint.bracoD.rotation.x = -0.7 - Math.sin(foe.swing * Math.PI) * 1.5 - Math.sin(t) * 0.12;
      }

      // contra-ataque: cada defensor bate no invasor mais perto
      for (const fighter of ready) {
        fighter.guard = (fighter.guard ?? Math.random()) - dt;
        let foe = null;
        let near = 3;
        for (const other of clan) {
          const d = other.group.visible ? other.group.position.distanceTo(fighter.group.position) : 99;
          if (d < near) [foe, near] = [other, d];
        }
        if (!foe) {
          fighter.turn = openUp(-Math.PI / 2);
          continue;
        }
        const aim = Math.atan2(foe.group.position.x - fighter.group.position.x, foe.group.position.z - fighter.group.position.z);
        fighter.turn = openUp(aim);
        if (fighter.guard > 0 || near > 2.2 || calm) continue;
        fighter.guard = 0.7 + Math.random() * 0.6;
        fighter.strike = 1;
        foe.push = 1;
        foe.hp--;
        slash(foe.group.position, aim, '#ffe9b8');
        sound('hit');
        burst(foe.group.position, 4, '#ffcf7a', 2.5);
        if (foe.hp <= 0) fall(foe);
      }

      bits.forEach((bit, i) => {
        if (bit.life > 0) {
          bit.life -= dt;
          bit.go.y -= dt * 7;
          bit.at.addScaledVector(bit.go, dt);
          if (bit.at.y < 0.08) bit.at.y = 0.08;
        }
        dummy.position.copy(bit.at);
        dummy.scale.setScalar(Math.max(0, bit.life) * 1.5);
        dummy.updateMatrix();
        sparks.setMatrixAt(i, dummy.matrix);
      });
      sparks.instanceMatrix.needsUpdate = true;
    },
  };
}
