import * as THREE from 'three';

export interface CamKey {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

const smoothstep = (t: number) => t * t * (3 - 2 * t);

/**
 * Damped camera: scroll sets goals, the render loop eases the actual
 * camera toward them with frame-rate-independent damping. This is what
 * makes hand-rolled scroll scrubbing feel cinematic instead of jittery.
 */
export class CameraRig {
  private goalPos = new THREE.Vector3();
  private goalTarget = new THREE.Vector3();
  private goalFov = 50;

  private curPos = new THREE.Vector3();
  private curTarget = new THREE.Vector3();
  private curFov = 50;

  private initialized = false;
  private damping: number;
  private keys: Record<string, CamKey>;

  constructor(keys: Record<string, CamKey>) {
    this.keys = keys;
    this.damping = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1000 : 3.0;
  }

  key(name: string): CamKey {
    const k = this.keys[name];
    if (!k) throw new Error(`unknown camera key: ${name}`);
    return k;
  }

  setGoal(pos: THREE.Vector3, target: THREE.Vector3, fov: number): void {
    this.goalPos.copy(pos);
    this.goalTarget.copy(target);
    this.goalFov = fov;
    if (!this.initialized) {
      this.curPos.copy(pos);
      this.curTarget.copy(target);
      this.curFov = fov;
      this.initialized = true;
    }
  }

  /** Goal = smoothstep blend between two named keys. */
  setGoalLerp(a: string, b: string, t: number): void {
    const ka = this.key(a);
    const kb = this.key(b);
    const e = smoothstep(THREE.MathUtils.clamp(t, 0, 1));
    this.setGoal(
      new THREE.Vector3().lerpVectors(ka.pos, kb.pos, e),
      new THREE.Vector3().lerpVectors(ka.target, kb.target, e),
      THREE.MathUtils.lerp(ka.fov, kb.fov, e),
    );
  }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.initialized) return;
    const k = 1 - Math.exp(-this.damping * dt);
    this.curPos.lerp(this.goalPos, k);
    this.curTarget.lerp(this.goalTarget, k);
    this.curFov += (this.goalFov - this.curFov) * k;

    camera.position.copy(this.curPos);
    camera.lookAt(this.curTarget);
    if (Math.abs(camera.fov - this.curFov) > 0.01) {
      camera.fov = this.curFov;
      camera.updateProjectionMatrix();
    }
  }
}
