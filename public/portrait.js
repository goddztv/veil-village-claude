import * as THREE from 'three';
import { dress } from './actor.js';

/** Fotografa o rosto de cada personagem uma vez; painel e conversa reaproveitam o retrato. */
export function createPortraits(model) {
  const SIZE = 112;
  const ready = new Map();
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff4dc', '#a08c86', 4.2));
  const sun = new THREE.DirectionalLight('#ffffff', 3.4);
  sun.position.set(1.5, 3, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(25, 1, 0.1, 10);
  camera.position.set(0.45, 1.62, 2.25);
  camera.lookAt(0, 1.47, 0);
  let renderer = null;
  let rest = 0;

  return (index, guard) => {
    const key = `${index}${guard}`;
    if (ready.has(key)) return ready.get(key);
    renderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(SIZE, SIZE, false);
    const { body, owned } = dress(model, index, guard);
    scene.add(body);
    renderer.render(scene, camera);
    scene.remove(body);
    owned.forEach((material) => material.dispose());
    const photo = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
    photo.getContext('2d').drawImage(renderer.domElement, 0, 0);
    ready.set(key, photo);
    // o segundo contexto 3D só existe enquanto há retrato novo para tirar
    clearTimeout(rest);
    rest = setTimeout(() => {
      renderer.dispose();
      renderer.forceContextLoss();
      renderer = null;
    }, 4000);
    return photo;
  };
}
