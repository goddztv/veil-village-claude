import * as THREE from 'three';

const smooth = THREE.MathUtils.smoothstep;
const DAY = { top: '#7fa3c4', low: '#e9cfa0', fog: '#c6d0d2' };
const DUSK = { top: '#4b3a5e', low: '#d9784a', fog: '#8a5a52' };
const NIGHT = { top: '#0b1022', low: '#27355c', fog: '#1a2440' };
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

/** Céu, sol, lua, lanternas, folhas e a barreira do Véu. Tudo segue a hora. */
export function createSky(scene, glow, [treeX, treeZ]) {
  const background = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, night: { value: 0 }, time: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: `
        varying vec2 p; uniform vec3 top, low; uniform float night, time;
        float dice(vec2 q){ return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5); }
        void main(){
          vec3 c = mix(low, top, smoothstep(0.05, 1.0, p.y));
          c = mix(c, top * 0.55, smoothstep(0.1, -1.0, p.y));
          vec2 grid = p * vec2(70.0, 50.0), cell = floor(grid);
          vec2 spot = vec2(0.2) + 0.6 * vec2(dice(cell + 7.0), dice(cell + 13.0));
          float star = step(0.93, dice(cell)) * smoothstep(0.16, 0.02, length(fract(grid) - spot)) * smoothstep(0.3, 0.75, p.y);
          c += night * star * (0.6 + 0.35 * sin(time * 1.4 + dice(cell + 3.0) * 40.0));
          float d = length((p - vec2(-0.62, 0.86)) * vec2(1.25, 1.0));
          c += night * vec3(0.95, 0.92, 0.8) * (smoothstep(0.066, 0.058, d) + 0.22 * exp(-d * 9.0));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  background.frustumCulled = false;
  background.renderOrder = -10;
  scene.add(background);
  scene.fog = new THREE.Fog('#ffffff', 42, 105);

  const hemisphere = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 5, far: 70 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  const fill = new THREE.DirectionalLight('#ffe9cf'); // clareia os rostos, que o capuz deixa na sombra
  fill.position.set(3, 9, 30);
  scene.add(hemisphere, sun, fill);
  const lamps = [[-7.6, 3, -3.6], [7.8, 3, -3.4], [-8.4, 3, 6.6], [0, 3.2, 8.8], [8.4, 3.2, 5.2]].map((at) => {
    const lamp = new THREE.PointLight('#ffa24d', 0, 11, 1.6);
    lamp.position.set(...at);
    scene.add(lamp);
    return lamp;
  });
  const shrine = new THREE.PointLight('#6f9dff', 0, 12, 1.5);
  shrine.position.set(2.8, 3, -7.6);
  scene.add(shrine);

  // o Véu: cortina de luz na borda do mapa, forte à noite
  const veil = new THREE.Mesh(
    new THREE.CylinderGeometry(16.1, 16.1, 5.5, 72, 1, true).translate(0, 2.6, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { time: { value: 0 }, force: { value: 0 }, war: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 u; uniform float time, force, war;
        void main(){
          float a = u.x * 6.28318;
          float fold = 0.5 + 0.5 * sin(a * 17.0 + sin(a * 5.0 + time * 0.35) * 2.2 + time * 0.25);
          float thread = pow(fold, 5.0);
          float fade = pow(1.0 - u.y, 1.45);
          vec3 c = mix(vec3(0.30, 0.46, 0.95), vec3(0.74, 0.84, 1.0), thread);
          c = mix(c, vec3(0.62, 0.22, 0.85) + thread * 0.25, war * 0.85);
          gl_FragColor = vec4(c, fade * (0.17 + 0.6 * thread) * force);
        }`,
    }),
  );
  veil.renderOrder = 3;
  scene.add(veil);

  const leafCount = 26;
  const leaves = new THREE.InstancedMesh(new THREE.CircleGeometry(0.11, 4), new THREE.MeshStandardMaterial({ color: '#a8382f', side: THREE.DoubleSide }), leafCount);
  leaves.frustumCulled = false;
  scene.add(leaves);
  const dummy = new THREE.Object3D();

  let forced = null;
  let shown = null;
  let war = 0;
  let shownWar = 0;
  let gust = 0;
  const sky = {
    night: 0,
    war: 0, // 0 a 1: quanto a invasão escurece o céu
    gust() {
      gust = 1;
    },
    setHour(hour) {
      forced = hour;
    },
    update(time, dt) {
      war += (sky.war - war) * Math.min(1, dt * 1.6);
      if (Math.abs(sky.war - war) < 0.004) war = sky.war;
      gust = Math.max(0, gust - dt * 0.5);
      const date = new Date();
      const hour = forced ?? date.getHours() + date.getMinutes() / 60;
      if (hour !== shown || war !== shownWar) {
        shown = hour;
        shownWar = war;
        const day = smooth(hour, 5.3, 7.6) * (1 - smooth(hour, 17.2, 19.4));
        const dusk = 1 - Math.abs(day * 2 - 1);
        const night = 1 - day;
        sky.night = night;
        const tone = (key) => mix(NIGHT[key], DAY[key], day).lerp(new THREE.Color(DUSK[key]), dusk * 0.8);
        background.material.uniforms.top.value.copy(tone('top'));
        background.material.uniforms.low.value.copy(tone('low'));
        background.material.uniforms.top.value.lerp(new THREE.Color('#2a0d3d'), war * 0.75);
        background.material.uniforms.low.value.lerp(new THREE.Color('#8f2f63'), war * 0.65);
        background.material.uniforms.night.value = night;
        scene.fog.color.copy(tone('fog')).lerp(new THREE.Color('#4d2359'), war * 0.7);
        hemisphere.color.copy(mix('#7f9be0', '#fff3dc', day));
        hemisphere.groundColor.copy(mix('#1b2036', '#a07c55', day));
        hemisphere.intensity = 0.95 + day * 0.75;
        sun.color.copy(mix('#8fabff', '#ffe2b0', day).lerp(new THREE.Color('#ff9a5c'), dusk * 0.7)).lerp(new THREE.Color('#d9a0ff'), war * 0.5);
        sun.intensity = (1.15 + day * 2.1) * (1 - war * 0.3);
        fill.intensity = 0.55 + day * 0.35;
        sun.position.set(-15 + dusk * -8, 26 - dusk * 12, 13);
        for (const lamp of lamps) lamp.intensity = night * 17;
        shrine.intensity = 3 + night * 26;
        for (const material of glow.luz) material.emissiveIntensity = 0.12 + night * 1.5;
        for (const material of glow.runa) material.emissiveIntensity = 0.55 + night * 1.6;
        veil.material.uniforms.force.value = 0.42 + night * 1.15 + war * 0.35;
        veil.material.uniforms.war.value = war;
      }
      background.material.uniforms.time.value = time;
      veil.material.uniforms.time.value = time;
      for (let i = 0; i < leafCount; i++) {
        const t = (time * (0.05 + (i % 5) * 0.008) + i * 0.381) % 1;
        const a = i * 2.4;
        const r = 1 + (i % 6) * 0.35 + t * 1.6 + gust * 3.2 * (0.4 + (i % 4) * 0.3);
        dummy.position.set(treeX + Math.cos(a) * r + Math.sin(time * 0.9 + i) * 0.35, 3.7 * (1 - t) + 0.12, treeZ + Math.sin(a) * r);
        dummy.rotation.set(time + i, time * 0.7 + i * 2, i);
        dummy.scale.set(1.3, 0.75, 1).multiplyScalar(Math.min(1, (1 - t) * 8, t * 12));
        dummy.updateMatrix();
        leaves.setMatrixAt(i, dummy.matrix);
      }
      leaves.instanceMatrix.needsUpdate = true;
    },
  };
  return sky;
}
