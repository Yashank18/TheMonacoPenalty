import * as THREE from 'three';

/**
 * Catalunya afternoon: hard warm Spanish sun as the key (casts the car's
 * shadow), cool sky hemisphere fill, faint warm bounce off the asphalt.
 * Kept to three lights so the procedural scene stays cheap.
 */
export function addLights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0xbcd6ff, 0x4a4636, 0.95));

  const sun = new THREE.DirectionalLight(0xfff2dc, 2.4);
  sun.position.set(38, 60, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  const c = sun.shadow.camera;
  c.near = 1;
  c.far = 220;
  c.left = -60;
  c.right = 60;
  c.top = 60;
  c.bottom = -60;
  scene.add(sun);

  const bounce = new THREE.DirectionalLight(0xffd9a8, 0.35);
  bounce.position.set(-30, 12, -40);
  scene.add(bounce);
}
