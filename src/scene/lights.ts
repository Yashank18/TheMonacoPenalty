import * as THREE from 'three';

/** Monaco-at-night lighting: cool key, warm bounce, emissives do the rest. */
export function addLights(scene: THREE.Scene): void {
  scene.add(new THREE.AmbientLight(0x46507a, 1.1));

  const key = new THREE.DirectionalLight(0xbfd4ff, 1.5);
  key.position.set(-40, 70, 35);
  scene.add(key);

  const warm = new THREE.DirectionalLight(0xffd9a0, 0.4);
  warm.position.set(60, 25, -50);
  scene.add(warm);
}
