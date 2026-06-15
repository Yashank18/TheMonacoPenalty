import * as THREE from 'three';

export interface FrameInfo {
  dt: number;
  elapsed: number;
}

export type FrameCallback = (info: FrameInfo) => void;

/**
 * Owns the WebGLRenderer, camera and frame loop.
 * Caps DPR at 2 and auto-degrades to 1.5 if the rolling
 * frame rate dips, so mid-tier phones stay smooth.
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly scene: THREE.Scene;

  private callbacks: FrameCallback[] = [];
  private clock = new THREE.Clock();
  private elapsed = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private degraded = false;

  constructor(canvas: HTMLCanvasElement) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: dpr <= 1.5,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 800);

    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      // discard time spent hidden so animations don't jump
      if (!document.hidden) this.clock.getDelta();
    });
  }

  onFrame(cb: FrameCallback): void {
    this.callbacks.push(cb);
  }

  start(): void {
    this.renderer.setAnimationLoop(() => this.tick());
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.visualViewport?.height ?? window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private tick(): void {
    if (document.hidden) return;
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.elapsed += dt;

    for (const cb of this.callbacks) cb({ dt, elapsed: this.elapsed });
    this.renderer.render(this.scene, this.camera);
    this.sampleFps(dt);
  }

  private sampleFps(dt: number): void {
    if (this.degraded || dt <= 0) return;
    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsFrames >= 90) {
      const avgFps = this.fpsFrames / this.fpsAccum;
      if (avgFps < 45 && this.renderer.getPixelRatio() > 1.5) {
        this.renderer.setPixelRatio(1.5);
        this.degraded = true;
      }
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
  }
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
