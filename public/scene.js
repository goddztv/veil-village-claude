import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/loaders/GLTFLoader.js';
import { Actor } from './actor.js';
import { lang, t } from './i18n.js';
import { battleCry, emptyStation, greet } from './replies.js';
import { createPortraits } from './portrait.js';
import { createSky } from './sky.js';
import { STATUS_LABEL, byUrgency } from './labels.js';
import { stationFor } from './station.js';
import { layoutTags } from './tags.js';
import { createWar } from './war.js';

const CROWD = 12; // acima disso a vila vira multidão; o painel continua mostrando todos
const DWELL = 5; // segundos numa estação antes de trocar por outra ferramenta
const WORKING = new Set(['thinking', 'tool', 'typing']);
const FREE = new Set(['error', 'done', 'idle']); // só quem não está trabalhando larga o posto para lutar
const GUARDS = 3; // guardas da vila: garantem a defesa mesmo com um agente só
const FRAME = 1000 / 30; // 30 quadros por segundo bastam e poupam a placa de vídeo

export async function openVillage({ canvas, tags, scene: base, onSelect, onRadio, onRollCall, onWar, sound }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const response = await fetch(`${base}manifest.json`);
  if (!response.ok) throw new Error('manifesto da cena não encontrado');
  const manifest = await response.json();
  const loader = new GLTFLoader();
  const load = async (name) => (await loader.loadAsync(`${base}models/${name}.glb`)).scene;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 160);
  const glow = { luz: [], runa: [] }; // materiais que acendem à noite

  const prepare = (model) => {
    model.traverse((part) => {
      if (!part.isMesh) return;
      part.castShadow = part.receiveShadow = true;
      part.material.side = THREE.DoubleSide;
      const { name } = part.material;
      if (glow[name]) {
        part.castShadow = false;
        part.material.emissive.set(name === 'luz' ? '#ff9d3c' : '#6f9dff');
        glow[name].push(part.material);
      }
    });
    return model;
  };

  const tagList = [];
  const addTag = (className, point) => {
    const node = document.createElement('div');
    node.className = `tag ${className}`;
    tags.append(node);
    const tag = { node, point, rank: Infinity, stale: true };
    tagList.push(tag);
    return tag;
  };

  let clock = 0;
  const stations = {};
  const places = [];
  let war = null;
  let fighting = false;
  let truce = false;
  let current = [];
  const guards = [];
  const entries = Object.entries(manifest.stations);
  const { battle } = manifest;
  const [actorModel, props, sign, scenery, models, foeModel] = await Promise.all([
    load(manifest.actor),
    load(manifest.props),
    load(manifest.sign.model),
    Promise.all(manifest.scenery.map(load)),
    Promise.all(entries.map(([, s]) => load(s.model))),
    battle && load(battle.model),
  ]);
  for (const model of scenery) scene.add(prepare(model));
  prepare(sign).position.set(manifest.sign.at[0], 0, manifest.sign.at[1]);
  sign.rotation.y = manifest.sign.turn;
  scene.add(sign);
  entries.forEach(([key, info], i) => {
    const group = prepare(models[i]);
    group.position.set(info.at[0], 0, info.at[1]);
    group.rotation.y = info.turn;
    group.scale.setScalar(info.scale ?? 1);
    scene.add(group);
    group.updateMatrixWorld();
    const world = ([x, y, z]) => new THREE.Vector3(x, y, z).applyMatrix4(group.matrixWorld);
    stations[key] = { turn: info.turn, spots: info.spots.map(world), via: info.via ? world([info.via[0], 0, info.via[1]]) : null };
    group.userData.station = key;
    places.push(group);
    const label = addTag('station', world(info.tag)).node;
    label.textContent = info.label = info[`label_${lang}`] ?? info.label;
    label.addEventListener('click', () => visit(key));
  });
  if (battle) {
    war = createWar({ scene, model: prepare(foeModel), battle, sound });
    stations.batalha = { turn: -Math.PI / 2, spots: battle.spots.map((at) => new THREE.Vector3(...at)), via: new THREE.Vector3(battle.via[0], 0, battle.via[1]) };
  }
  prepare(actorModel);
  prepare(props);

  const sky = createSky(scene, glow, manifest.stations.arvore.at);
  const portrait = createPortraits(actorModel);
  const actors = new Map();
  const looks = new Map(); // id -> número de chegada: quem sai e volta mantém a aparência
  const ring = { center: new THREE.Vector3(manifest.ring.center[0], 0, manifest.ring.center[1]), radius: manifest.ring.radius };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let size = [0, 0];
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h) return;
    size = [w, h];
    for (const tag of tagList) tag.stale = true;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // em tela estreita a câmera recua para a vila caber inteira
    const reach = Math.max(1, 1.45 / camera.aspect);
    camera.position.set(0, 17.5 * reach, 30.5 * reach);
    camera.lookAt(0, 1.3, -0.6);
    camera.updateProjectionMatrix();
    scene.fog.near = 42 * reach;
    scene.fog.far = 105 * reach;
  };
  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  const projected = new THREE.Vector3();
  const placeTags = () => {
    for (const tag of tagList) {
      projected.copy(tag.point).project(camera);
      tag.x = Math.round((projected.x + 1) * 0.5 * size[0]);
      tag.y = Math.round((1 - projected.y) * 0.5 * size[1]);
      if (tag.stale) {
        tag.width = tag.node.offsetWidth;
        tag.height = tag.node.offsetHeight;
        tag.stale = false;
      }
    }
    layoutTags(tagList, size[0]);
    for (const { node, shown, left, top } of tagList) {
      node.style.visibility = shown ? 'visible' : 'hidden';
      if (shown) node.style.transform = `translate(${left}px, ${top}px)`;
    }
  };

  const say = (id, text, seconds = 3.5) => {
    const actor = actors.get(id);
    if (!actor) return;
    actor.tag.node.lastChild.textContent = text;
    actor.tag.node.classList.add('speaking');
    actor.tag.stale = true;
    actor.quiet = clock + seconds;
    placeTags(); // a etiqueta cresceu: reposiciona já, sem esperar o próximo quadro
  };
  const lookFor = (id) => {
    if (!looks.has(id)) looks.set(id, looks.size);
    return looks.get(id);
  };
  const greetFrom = (id) => {
    const actor = actors.get(id);
    if (!actor) return;
    actor.hop = 1;
    say(id, actor.station === 'batalha' ? battleCry() : greet(actor.status));
  };
  /** Clique numa estação: ela responde. */
  const visit = (key) => {
    const group = places.find((place) => place.userData.station === key);
    group.userData.bounce = 1;
    sound(key === 'arvore' ? 'gust' : key === 'quadro' ? 'bell' : 'tap');
    const here = [...actors].filter(([, actor]) => actor.station === key);
    if (key === 'arvore') sky.gust();
    if (key === 'quadro') {
      onRadio(t('Chamada geral! Todos se apresentem.'));
      onRollCall();
      [...actors.values()].forEach((actor, i) => setTimeout(() => (actor.hop = 1), i * 260));
    } else if (here.length) here.forEach(([id]) => greetFrom(id));
    else if (emptyStation(key)) onRadio(`${manifest.stations[key].label}: ${emptyStation(key)}`);
  };

  // clicar em qualquer parte do boneco vale: compara o clique com a posição dele na tela
  const closest = (list, x, y, reach) => {
    let best = null;
    for (const [key, group] of list) {
      projected.copy(group.position).setY(group.position.y + 1.1).project(camera);
      const distance = Math.hypot((projected.x + 1) * 0.5 * size[0] - x, ((1 - projected.y) * 0.5 * size[1] - y) * 0.7);
      if (distance < reach) [best, reach] = [key, distance];
    }
    return best;
  };
  const pointAt = (x, y) => {
    const foe = fighting ? closest(war.foes.filter((f) => f.group.visible).map((f) => [f, f.group]), x, y, 40) : null;
    return foe ? { foe } : { agent: closest([...actors].map(([id, actor]) => [id, actor.group]), x, y, 44) };
  };
  const ray = new THREE.Raycaster();
  let blows = 0;
  canvas.addEventListener('click', ({ offsetX, offsetY }) => {
    const { foe, agent } = pointAt(offsetX, offsetY);
    if (foe) {
      war.smite(foe);
      blows++;
      return;
    }
    if (agent) {
      greetFrom(agent);
      onSelect(agent);
      return;
    }
    ray.setFromCamera(new THREE.Vector2((offsetX / size[0]) * 2 - 1, 1 - (offsetY / size[1]) * 2), camera);
    let hit = ray.intersectObjects(places, true)[0]?.object;
    while (hit && !hit.userData.station) hit = hit.parent;
    if (hit) visit(hit.userData.station);
    else onSelect(null);
  });
  canvas.addEventListener('pointermove', ({ offsetX, offsetY }) => {
    const { foe, agent } = pointAt(offsetX, offsetY);
    canvas.style.cursor = foe ? 'crosshair' : agent ? 'pointer' : '';
  });

  const setWar = (next, victims) => {
    if (next === fighting) return;
    fighting = next;
    if (next) {
      blows = 0;
      war.start();
      for (let i = 0; i < GUARDS; i++) {
        const guard = new Actor({ model: actorModel, props, index: 20 + i, scene, ring, guard: true });
        guard.group.position.copy(guard.onRing(0.8 + i * 0.25));
        guard.setGoal('idle', { station: 'batalha', seat: battle.spots.length - 1 - i }, stations.batalha, false);
        guards.push(guard);
      }
      onRadio(t('O Véu rasgou! Erro em {names}: os Rasga-Véu invadiram.', { names: victims.map((s) => s.name).join(t(' e ')) }), 'alert');
    } else {
      war.end();
      for (const actor of [...actors.values(), ...guards]) if (actor.station === 'batalha') actor.cheer = 3;
      for (const guard of guards) guard.leaves ??= clock + 3;
      if (!truce) onRadio(t('Vitória! A fenda fechou. Invasores repelidos: {n}.', { n: war.kills }), 'victory');
    }
  };

  let before = performance.now();
  renderer.setAnimationLoop((now) => {
    if (now - before < FRAME - 2) return;
    const dt = Math.min((now - before) / 1000, 0.1);
    before = now;
    clock += dt;
    sky.update(clock, dt);
    sky.war = fighting ? 1 : 0;
    if (war) {
      war.update(clock, dt, fighting ? [...actors.values(), ...guards].filter((a) => a.station === 'batalha' && !a.leaves) : [], calm.matches);
      onWar(fighting ? { kills: war.kills, blows } : null);
    }
    for (const place of places) {
      const bounce = (place.userData.bounce = Math.max(0, (place.userData.bounce ?? 0) - dt * 2.5));
      place.scale.y = place.scale.x * (1 + Math.sin(bounce * Math.PI * 3) * bounce * 0.07);
    }
    for (const actor of actors.values()) {
      if (!actor.quiet || clock < actor.quiet) continue;
      actor.quiet = 0;
      actor.tag.node.classList.remove('speaking');
      actor.tag.node.lastChild.textContent = STATUS_LABEL[actor.status];
      actor.tag.stale = true;
    }
    for (const guard of guards.filter((g) => g.leaves < clock)) {
      guard.dispose();
      guards.splice(guards.indexOf(guard), 1);
    }
    for (const actor of [...actors.values(), ...guards]) actor.update(clock, dt, camera, sky.night, calm.matches);
    placeTags();
    renderer.render(scene, camera);
  });

  return {
    setHour: sky.setHour,
    say,
    /** Desenha o retrato num canvas do painel. */
    paintFace(face) {
      const { face: id, guard } = face.dataset;
      const pen = face.getContext('2d');
      pen.clearRect(0, 0, face.width, face.height);
      pen.drawImage(portrait(guard ? 20 + Number(id.at(-1)) : lookFor(id), Boolean(guard)), 0, 0, face.width, face.height);
    },
    rollCall: () => visit('quadro'),
    cheer(seconds = 2.5) {
      for (const actor of actors.values()) if (!actor.path.length && actor.station !== 'batalha' && !WORKING.has(actor.status)) actor.cheer = seconds;
    },
    setTruce(value) {
      truce = value;
      this.update(current);
    },
    select(id) {
      for (const [key, actor] of actors) actor.tag.node.classList.toggle('selected', key === id);
    },
    update(all) {
      current = all;
      const victims = all.filter((s) => s.status === 'error');
      if (war) setWar(victims.length > 0 && !truce, victims);
      const room = battle ? battle.spots.length - GUARDS : 0;
      const sessions = [...all].sort(byUrgency).slice(0, CROWD);
      const alive = new Set(sessions.map((s) => s.id));
      for (const [id, actor] of actors) {
        if (alive.has(id)) continue;
        actor.dispose();
        tagList.splice(tagList.indexOf(actor.tag), 1);
        actor.tag.node.remove();
        actors.delete(id);
      }
      const called = new Set(fighting ? sessions.filter((s) => FREE.has(s.status)).slice(0, room).map((s) => s.id) : []);
      // quem já está numa estação mantém o lugar; quem chega pega o primeiro livre
      const taken = new Set();
      const seats = sessions.map((s) => {
        const actor = actors.get(s.id);
        // troca rápida de ferramenta não faz o agente correr de um lado para o outro
        const busy = actor && WORKING.has(s.status) && WORKING.has(actor.status) && (actor.path.length || actor.settled < DWELL);
        const cheering = actor?.cheer > 0 && actor.station === 'batalha'; // comemora antes de voltar ao posto
        const station = called.has(s.id) || cheering ? 'batalha' : busy && actor.station !== 'batalha' ? actor.station : stationFor(s);
        const kept = actor?.station === station && !taken.has(`${station}${actor.seat}`) ? actor.seat : null;
        if (kept !== null) taken.add(`${station}${kept}`);
        return { station, seat: kept };
      });
      sessions.forEach((session, i) => {
        const seat = seats[i];
        if (seat.seat === null) {
          seat.seat = 0;
          while (taken.has(`${seat.station}${seat.seat}`)) seat.seat++;
          taken.add(`${seat.station}${seat.seat}`);
        }
        let actor = actors.get(session.id);
        const isNew = !actor;
        if (isNew) {
          actor = new Actor({ model: actorModel, props, index: lookFor(session.id), scene, ring });
          actor.tag = addTag('agent', actor.tagPoint);
          const dot = document.createElement('span');
          dot.className = 'dot';
          const name = document.createElement('b');
          name.textContent = session.name;
          actor.tag.node.append(dot, name, document.createElement('i'));
          actor.tag.node.addEventListener('click', () => {
            greetFrom(session.id);
            onSelect(session.id);
          });
          actors.set(session.id, actor);
        }
        actor.tag.rank = i;
        if (actor.tag.node.dataset.status !== session.status) {
          actor.tag.node.dataset.status = session.status;
          if (!actor.quiet) actor.tag.node.lastChild.textContent = STATUS_LABEL[session.status];
          actor.tag.stale = true;
        }
        actor.setGoal(session.status, seat, stations[seat.station], isNew);
      });
      placeTags();
    },
  };
}
