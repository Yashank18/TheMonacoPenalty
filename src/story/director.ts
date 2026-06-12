import * as THREE from 'three';
import type { Stage } from '../scene/renderer';
import type { World } from '../scene/world';
import { CameraRig } from '../scene/cameraRig';
import { ScrollManager } from './scrollManager';
import { Hud } from '../ui/hud';
import { VerdictFlash } from '../ui/verdictFlash';
import { LabelLayer } from '../ui/labels';
import { computeTiming, kmhToMs, type TimingResult } from '../sim/timing';
import { MONACO } from '../sim/presets';

const BLUE = 0x3a8fe8;
const RED = 0xff3b3b;
const GREEN = 0x34e07c;

interface DriveRun {
  speedMs: number;
  result: TimingResult;
  resolved: boolean;
  onResolve: (r: TimingResult) => void;
  onDone: () => void;
}

const mapRange = (p: number, p0: number, p1: number, a: number, b: number) =>
  a + (b - a) * THREE.MathUtils.clamp((p - p0) / (p1 - p0), 0, 1);

/**
 * The single integration point: reads scroll state every frame and
 * poses the scene, camera, HUD, labels and flashes for the active
 * chapter. All values derive from scroll position, so scrubbing
 * backwards always stays consistent.
 */
export class Director {
  private rig: CameraRig;
  private scroll = new ScrollManager();
  private progressBar = document.getElementById('progress')!;
  private beatsByChapter = new Map<number, HTMLElement[]>();

  private brokenResult: TimingResult;
  private fixedResult: TimingResult;
  private trueSpeedMs = kmhToMs(MONACO.GASLY_TRUE_KMH);

  private prevCarS = 0;
  private drive: DriveRun | null = null;

  private stage: Stage;
  private world: World;
  private hud: Hud;
  private flash: VerdictFlash;
  private labels: LabelLayer;

  constructor(stage: Stage, world: World, hud: Hud, flash: VerdictFlash, labels: LabelLayer) {
    this.stage = stage;
    this.world = world;
    this.hud = hud;
    this.flash = flash;
    this.labels = labels;
    this.rig = new CameraRig(world.camKeys);

    this.brokenResult = computeTiming({
      trueSpeedKmh: MONACO.GASLY_TRUE_KMH,
      realDistanceM: MONACO.REAL_M,
      configuredDistanceM: MONACO.CONFIGURED_M,
      limitKmh: MONACO.LIMIT_KMH,
    });
    this.fixedResult = computeTiming({
      trueSpeedKmh: MONACO.GASLY_TRUE_KMH,
      realDistanceM: MONACO.REAL_M,
      configuredDistanceM: MONACO.REAL_M,
      limitKmh: MONACO.LIMIT_KMH,
    });

    for (const section of document.querySelectorAll<HTMLElement>('[data-chapter]')) {
      this.beatsByChapter.set(
        Number(section.dataset.chapter),
        [...section.querySelectorAll<HTMLElement>('.beat')],
      );
    }

    for (const anchor of world.overlay.anchors) {
      labels.add(anchor.text, anchor.className, anchor.position, anchor.appearAt);
    }
  }

  /** Playground: physically drive the car through the trap at trueSpeedKmh. */
  startDrive(
    trueSpeedKmh: number,
    configuredDistanceM: number,
    onResolve: (r: TimingResult) => void,
    onDone: () => void,
  ): void {
    if (this.drive) return;
    this.drive = {
      speedMs: kmhToMs(trueSpeedKmh),
      result: computeTiming({
        trueSpeedKmh,
        realDistanceM: MONACO.REAL_M,
        configuredDistanceM,
        limitKmh: MONACO.LIMIT_KMH,
      }),
      resolved: false,
      onResolve,
      onDone,
    };
    this.world.car.place(this.world.lane, this.world.s1 - 14);
    this.prevCarS = this.world.car.s;
  }

  update(dt: number, elapsed: number): void {
    const { world, hud, flash, labels } = this;
    const state = this.scroll.read();
    const p = state.progress;

    this.progressBar.style.transform = `scaleX(${state.overall.toFixed(4)})`;
    this.revealBeats(state.index, p);

    // defaults each frame; chapters override below
    let loopColor = BLUE;
    let overlayProgress = 0;
    let cutOpacity = 0;
    let flashState: 'red' | 'green' | 'off' = 'off';
    let hudVisible = false;

    switch (state.index) {
      case 0: {
        // hero: ambient cruise down the full lane
        this.rig.setGoalLerp('hero', 'heroEnd', p);
        const span = world.lane.length + 30;
        this.placeCar(((elapsed * this.trueSpeedMs) % span) - 15);
        break;
      }

      case 1: {
        // the penalties: low chase toward pit entry
        this.rig.setGoalLerp('entryHigh', 'entryLow', p);
        this.placeCar(mapRange(p, 0.02, 0.95, 2, world.s1 - 10));
        break;
      }

      case 2: {
        // how the trap works: top-down over the loops, live timestamps
        this.rig.setGoalLerp('loopsApproach', 'loopsTop', p);
        this.placeCar(mapRange(p, 0.05, 0.85, world.s1 - 18, world.s2 + 14));
        hudVisible = true;
        hud.setDistance(MONACO.CONFIGURED_M);
        this.deriveHudFromCar(this.brokenResult);
        break;
      }

      case 3: {
        // the 77 cm: brackets draw in at track level
        this.rig.setGoalLerp('errorWide', 'errorClose', p);
        this.placeCar(world.s1 - 24);
        overlayProgress = mapRange(p, 0.05, 0.8, 0, 1);
        cutOpacity = mapRange(p, 0.82, 0.95, 0, 0.85);
        break;
      }

      case 4: {
        // the false positive: run the trap, resolve red
        this.rig.setGoalLerp('mathView', 'loopsApproach', p * 0.25);
        this.placeCar(mapRange(p, 0.05, 0.7, world.s1 - 10, world.s2 + 8));
        overlayProgress = 1;
        hudVisible = true;
        hud.setDistance(MONACO.CONFIGURED_M);
        const resolved = this.deriveHudFromCar(this.brokenResult);
        if (resolved) {
          loopColor = RED;
          flashState = 'red';
        }
        break;
      }

      case 5: {
        // the reversal: pull wide, recompute green
        this.rig.setGoalLerp('mathView', 'verdictWide', p);
        this.placeCar(mapRange(p, 0, 0.6, world.s2 + 8, world.lane.length - 6));
        loopColor = GREEN;
        hudVisible = true;
        hud.setDistance(MONACO.REAL_M);
        if (p > 0.2) {
          hud.resolve(this.fixedResult);
          if (p < 0.9) flashState = 'green';
        } else {
          hud.reset();
        }
        break;
      }

      case 6: {
        // playground
        this.rig.setGoalLerp('playground', 'playground', 0);
        if (this.drive) {
          this.updateDrive(dt);
          if (this.drive && this.drive.resolved) loopColor = this.drive.result.verdict === 'PENALTY' ? RED : GREEN;
        } else {
          this.placeCar(world.s1 - 14);
        }
        break;
      }
    }

    world.loops.setColor(loopColor);
    world.overlay.setProgress(overlayProgress);
    world.overlay.setCutPathOpacity(cutOpacity);
    labels.setProgress(overlayProgress);
    flash.set(flashState);
    hud.setVisible(hudVisible);

    world.loops.update(dt);
    this.rig.update(dt, this.stage.camera);
    labels.update(this.stage.camera);
  }

  /** Place the car and fire transponder pings on loop crossings. */
  private placeCar(s: number): void {
    const { world } = this;
    world.car.place(world.lane, s);
    const crossings = world.loops.checkCrossing(this.prevCarS, world.car.s);
    // suppress pings on big scroll jumps (chapter switches)
    if (Math.abs(world.car.s - this.prevCarS) < 8) {
      for (const i of crossings) world.loops.ping(i, world.car.group.position);
    }
    this.prevCarS = world.car.s;
  }

  /**
   * HUD values derived from the car's arc position, not events —
   * scrubbing backwards always shows a consistent readout.
   * Returns true once the measurement has resolved (car past loop 2).
   */
  private deriveHudFromCar(result: TimingResult): boolean {
    const { world, hud } = this;
    const s = world.car.s;
    if (s < world.s1) {
      hud.reset();
      return false;
    }
    if (s < world.s2) {
      hud.reset();
      hud.stampT1(0);
      hud.setElapsed((s - world.s1) / this.trueSpeedMs);
      hud.setVerdictPending('MEASURING…');
      return false;
    }
    hud.resolve(result);
    return true;
  }

  private updateDrive(dt: number): void {
    const run = this.drive;
    if (!run) return;
    this.placeCar(this.world.car.s + run.speedMs * dt);

    const { world, hud } = this;
    const s = world.car.s;
    if (!run.resolved && s >= world.s2) {
      run.resolved = true;
      run.onResolve(run.result);
    }
    void hud;
    if (s >= world.s2 + 14) {
      this.drive = null;
      run.onDone();
    }
  }

  private revealBeats(activeIndex: number, progress: number): void {
    for (const [index, beats] of this.beatsByChapter) {
      beats.forEach((beat, i) => {
        const on =
          index < activeIndex ||
          (index === activeIndex && progress > 0.06 + i * 0.14);
        beat.classList.toggle('on', on);
      });
    }
  }
}
