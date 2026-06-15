import * as THREE from 'three';

interface Stone {
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** launch delay so the burst staggers */
  delay: number;
  /** arc apex height */
  arc: number;
  spin: THREE.Vector3;
}

/**
 * The flung-gravel burst: a fan of stones launched from the trap toward
 * the car's kill switch. Driven by a 0..1 *progress* (not wall-clock) so
 * scrubbing the scroll back and forth stays perfectly consistent —
 * progress 0 = stones at rest in the trap, 1 = all have struck the car.
 */
export class GravelBurst {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private stones: Stone[] = [];
  private dust: THREE.Mesh;
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private readonly count = 36;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private scale = new THREE.Vector3(1, 1, 1);

  constructor() {
    const geo = new THREE.IcosahedronGeometry(0.1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xa68d5a, roughness: 1 });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.count);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    this.dust = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({
        map: makeDustTexture(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    this.group.add(this.dust);

    this.group.visible = false;
  }

  /** Aim the burst: stones launch from `from` (gravel) toward `to` (switch). */
  arm(from: THREE.Vector3, to: THREE.Vector3): void {
    this.from.copy(from);
    this.to.copy(to);
    this.stones = [];
    for (let i = 0; i < this.count; i++) {
      // deterministic spread around the target (no Math.random)
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 0.15 + ((i * 7) % 9) * 0.06;
      const spreadFrom = from.clone();
      spreadFrom.x += Math.cos(a) * (1.5 + (i % 5) * 0.4);
      spreadFrom.z += Math.sin(a) * (1.2 + (i % 4) * 0.4);
      spreadFrom.y += 0.05;
      const spreadTo = to.clone();
      spreadTo.x += Math.cos(a) * r;
      spreadTo.y += Math.sin(a) * r;
      spreadTo.z += ((i % 3) - 1) * 0.12;
      this.stones.push({
        from: spreadFrom,
        to: spreadTo,
        delay: ((i % 8) / 8) * 0.35,
        arc: 1.4 + ((i * 5) % 7) * 0.18,
        spin: new THREE.Vector3((i % 3) + 1, (i % 5) + 1, (i % 4) + 1),
      });
    }
    this.group.visible = true;
  }

  /**
   * Pose the whole burst at story progress `p` (0..1). Each stone flies a
   * parabolic arc from its source to its target; `impact` (0..1) is how
   * much of the burst has already landed — the director uses it to gate
   * the car's shutdown.
   */
  setProgress(p: number): number {
    if (!this.stones.length) return 0;
    let landed = 0;
    const span = 0.6; // fraction of p over which a single stone flies
    for (let i = 0; i < this.count; i++) {
      const st = this.stones[i];
      const local = THREE.MathUtils.clamp((p - st.delay) / span, 0, 1);
      if (local >= 1) landed++;
      this.p.lerpVectors(st.from, st.to, local);
      this.p.y += st.arc * Math.sin(Math.PI * local); // ballistic arc
      const spin = local * 12;
      this.q.setFromEuler(new THREE.Euler(st.spin.x * spin, st.spin.y * spin, st.spin.z * spin));
      // shrink to nothing once landed so it doesn't litter the switch
      const sc = local >= 1 ? 0 : 1;
      this.scale.setScalar(sc);
      this.m.compose(this.p, this.q, this.scale);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;

    // dust puff at the impact point, peaking just after the lead stones land
    const impact = landed / this.count;
    const puff = THREE.MathUtils.clamp((p - 0.45) / 0.25, 0, 1);
    const fade = THREE.MathUtils.clamp(1 - (p - 0.7) / 0.3, 0, 1);
    const dustMat = this.dust.material as THREE.MeshBasicMaterial;
    dustMat.opacity = puff * fade * 0.8;
    this.dust.position.copy(this.to);
    this.dust.scale.setScalar(0.5 + puff * 1.6);
    this.dust.lookAt(this.to.x, this.to.y + 0.0001, this.to.z + 30); // roughly face camera arc

    return impact;
  }

  hide(): void {
    this.group.visible = false;
  }
}

function makeDustTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(200,178,130,0.9)');
  g.addColorStop(0.4, 'rgba(180,158,110,0.4)');
  g.addColorStop(1, 'rgba(180,158,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
