import * as THREE from 'three';
import type { PitLane } from './pitLane';

const ALPINE_BLUE = 0x1565c0;
const ALPINE_PINK = 0xff4fc8;

/**
 * Procedural low-poly Alpine F1 car built from primitives,
 * nose pointing +Z so Object3D.lookAt(pos + tangent) steers it.
 */
export class F1Car {
  readonly group = new THREE.Group();
  /** current arc-length position along the lane */
  s = 0;

  private wheels: THREE.Mesh[] = [];
  private readonly wheelRadius = 0.44;
  private lookTarget = new THREE.Vector3();

  constructor() {
    const body = new THREE.MeshStandardMaterial({
      color: ALPINE_BLUE,
      roughness: 0.35,
      metalness: 0.25,
      emissive: ALPINE_BLUE,
      emissiveIntensity: 0.12,
    });
    const pink = new THREE.MeshStandardMaterial({
      color: ALPINE_PINK,
      roughness: 0.4,
      emissive: ALPINE_PINK,
      emissiveIntensity: 0.35,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14151c, roughness: 0.7 });
    const tyre = new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.95 });

    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return mesh;
    };

    // monocoque + floor
    add(new THREE.BoxGeometry(1.35, 0.42, 3.1), body, 0, 0.45, 0.2);
    add(new THREE.BoxGeometry(1.9, 0.1, 4.6), dark, 0, 0.16, 0);
    // nose
    const nose = add(new THREE.BoxGeometry(0.5, 0.26, 1.9), body, 0, 0.42, 2.2);
    nose.scale.set(1, 1, 1);
    add(new THREE.BoxGeometry(0.52, 0.1, 0.7), pink, 0, 0.58, 1.7); // pink nose stripe
    // front wing
    add(new THREE.BoxGeometry(1.95, 0.07, 0.75), dark, 0, 0.22, 3.0);
    add(new THREE.BoxGeometry(1.95, 0.05, 0.2), pink, 0, 0.3, 3.2);
    // sidepods
    add(new THREE.BoxGeometry(0.5, 0.4, 1.7), body, 0.68, 0.45, -0.35);
    add(new THREE.BoxGeometry(0.5, 0.4, 1.7), body, -0.68, 0.45, -0.35);
    add(new THREE.BoxGeometry(0.52, 0.12, 1.2), pink, 0.68, 0.65, -0.3);
    add(new THREE.BoxGeometry(0.52, 0.12, 1.2), pink, -0.68, 0.65, -0.3);
    // engine cover
    add(new THREE.BoxGeometry(0.5, 0.5, 1.7), body, 0, 0.82, -0.95);
    // rear wing
    add(new THREE.BoxGeometry(1.7, 0.07, 0.55), pink, 0, 1.08, -2.35);
    add(new THREE.BoxGeometry(0.07, 0.5, 0.6), dark, 0.85, 0.85, -2.35);
    add(new THREE.BoxGeometry(0.07, 0.5, 0.6), dark, -0.85, 0.85, -2.35);
    // halo
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 14, Math.PI), dark);
    halo.position.set(0, 0.82, 0.62);
    halo.rotation.set(0, 0, 0);
    this.group.add(halo);

    // wheels (cylinders, axis across the car)
    const wheelGeo = new THREE.CylinderGeometry(this.wheelRadius, this.wheelRadius, 0.38, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [x, z] of [
      [0.88, 1.62],
      [-0.88, 1.62],
      [0.92, -1.62],
      [-0.92, -1.62],
    ] as const) {
      const wheel = new THREE.Mesh(wheelGeo, tyre);
      wheel.position.set(x, this.wheelRadius, z);
      this.wheels.push(wheel);
      this.group.add(wheel);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.4, 10).rotateZ(Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x8a90a8, roughness: 0.3, metalness: 0.8 }),
      );
      hub.position.copy(wheel.position);
      this.group.add(hub);
    }

    // fake contact shadow — grounds the car without shadow maps
    const shadowTex = makeRadialShadowTexture();
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.group.add(shadow);
  }

  /** Place the car at arc length s along the lane; spins wheels by the distance moved. */
  place(lane: PitLane, s: number): void {
    const clamped = THREE.MathUtils.clamp(s, 0, lane.length);
    const moved = clamped - this.s;
    this.s = clamped;

    const u = clamped / lane.length;
    lane.curve.getPointAt(u, this.group.position);
    lane.curve.getTangentAt(u, this.lookTarget);
    this.lookTarget.add(this.group.position);
    this.group.lookAt(this.lookTarget);

    const angle = moved / this.wheelRadius;
    for (const wheel of this.wheels) wheel.rotation.x += angle;
  }
}

function makeRadialShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
