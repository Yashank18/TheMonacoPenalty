import * as THREE from 'three';
import { ribbonGeometry, type PitLane } from './pitLane';

const BLUE = new THREE.Color(0x3a8fe8);

interface Ring {
  mesh: THREE.Mesh;
  age: number;
}

/**
 * The two timing loops: emissive strips across the road with cheap
 * layered-plane glow (no postprocessing), transponder ping rings,
 * and arc-length crossing detection.
 */
export class TimingLoops {
  readonly group = new THREE.Group();
  readonly loopS: [number, number];

  private strips: THREE.MeshBasicMaterial[][] = [];
  private rings: Ring[] = [];
  private pulse = [0, 0];
  private ringGeo = new THREE.RingGeometry(0.4, 0.55, 32);
  private reducedMotion: boolean;

  constructor(lane: PitLane, s1: number, s2: number) {
    this.loopS = [s1, s2];
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    for (const s of this.loopS) {
      const layers: THREE.MeshBasicMaterial[] = [];
      // core strip + two widening glow layers
      const specs: Array<[number, number, number]> = [
        [0.5, 0.9, 1],     // depth, opacity, width scale
        [1.3, 0.22, 1.04],
        [2.4, 0.1, 1.08],
      ];
      for (const [depth, opacity, widthScale] of specs) {
        const mat = new THREE.MeshBasicMaterial({
          color: BLUE.clone(),
          transparent: true,
          opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(
          ribbonGeometry(
            lane.curve,
            lane.length,
            s - depth / 2,
            s + depth / 2,
            0,
            (lane.roadWidth - 1.2) * widthScale,
            0.03,
            4,
          ),
          mat,
        );
        layers.push(mat);
        this.group.add(mesh);
      }
      this.strips.push(layers);
    }
  }

  setColor(hex: number): void {
    const c = new THREE.Color(hex);
    for (const layers of this.strips) for (const mat of layers) mat.color.copy(c);
  }

  /** Loops crossed when moving prevS → newS (handles scrolling backwards too). */
  checkCrossing(prevS: number, newS: number): number[] {
    const lo = Math.min(prevS, newS);
    const hi = Math.max(prevS, newS);
    const crossed: number[] = [];
    this.loopS.forEach((s, i) => {
      if (s > lo && s <= hi) crossed.push(i);
    });
    return crossed;
  }

  /** Transponder ping: pulse the strip and spawn an expanding ring at the car. */
  ping(loopIndex: number, carPosition: THREE.Vector3): void {
    this.pulse[loopIndex] = 1;
    if (this.reducedMotion) return;

    const mesh = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(carPosition.x, 0.08, carPosition.z);
    this.group.add(mesh);
    this.rings.push({ mesh, age: 0 });
  }

  update(dt: number): void {
    // strip pulse decay
    for (let i = 0; i < 2; i++) {
      if (this.pulse[i] <= 0) continue;
      this.pulse[i] = Math.max(0, this.pulse[i] - dt * 2.2);
      const boost = this.pulse[i];
      const base = [0.9, 0.22, 0.1];
      this.strips[i].forEach((mat, j) => {
        mat.opacity = base[j] + boost * 0.6 * (1 - j * 0.3);
      });
    }

    // expanding ping rings
    const RING_LIFE = 0.7;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      ring.age += dt;
      const t = ring.age / RING_LIFE;
      if (t >= 1) {
        this.group.remove(ring.mesh);
        (ring.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const scale = 1 + t * 10;
      ring.mesh.scale.setScalar(scale);
      (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
    }
  }
}
