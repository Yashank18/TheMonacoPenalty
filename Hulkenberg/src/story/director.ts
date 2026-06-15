import * as THREE from 'three';
import type { Stage } from '../scene/renderer';
import type { World } from '../scene/world';
import { CameraRig } from '../scene/cameraRig';
import { ScrollManager } from './scrollManager';
import { Hud } from '../ui/hud';
import { VerdictFlash } from '../ui/verdictFlash';
import { LabelLayer } from '../ui/labels';
import { Playground } from '../ui/playground';
import { systemsAt, powerFraction, isFullyDead } from '../sim/killswitch';
import { BARCELONA, PLAYGROUND } from '../sim/presets';

const mapRange = (p: number, p0: number, p1: number, a: number, b: number) =>
  a + (b - a) * THREE.MathUtils.clamp((p - p0) / (p1 - p0), 0, 1);

/**
 * The single integration point: every frame it reads scroll state and
 * poses the scene, camera, HUD, labels and flashes for the active
 * chapter. All scene state derives from scroll position (or, in the
 * playground, from a deterministic kill timer), so scrubbing backwards
 * always stays consistent.
 */
export class Director {
  private rig: CameraRig;
  private scroll = new ScrollManager();
  private progressBar = document.getElementById('progress')!;
  private beatsByChapter = new Map<number, HTMLElement[]>();

  private switchTarget = new THREE.Vector3();
  private gravelArmed = false;
  private cruiseMs = 26;

  // labels used in the kill-switch explainer chapter
  private switchLabels: { el: HTMLElement; offset: THREE.Vector3 }[] = [];

  // playground kill timer
  private playKill = { active: false, t: 0 };
  private playground: Playground;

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

    for (const section of document.querySelectorAll<HTMLElement>('[data-chapter]')) {
      this.beatsByChapter.set(
        Number(section.dataset.chapter),
        [...section.querySelectorAll<HTMLElement>('.beat')],
      );
    }

    // explainer call-outs, anchored relative to the switch each frame
    const make = (text: string, cls: string, offset: THREE.Vector3) => {
      const el = this.labels.add(text, cls, new THREE.Vector3(), 0.99);
      this.switchLabels.push({ el, offset });
    };
    make('ELECTRICAL CUT-OFF “E”', 'pink', new THREE.Vector3(0, 1.4, 0));
    make(`ISOLATES ${BARCELONA.ERS_VOLTAGE} V ERS`, 'white', new THREE.Vector3(2.6, 0.6, 0));
    make('CUTS IGNITION · ENGINE STOPS', 'white', new THREE.Vector3(2.6, -0.2, 0));
    make('TRIPPED BY A FLUNG STONE', 'red', new THREE.Vector3(-2.4, 0.2, 0));

    this.playground = new Playground(
      () => this.tripKill(),
      () => this.resetKill(),
    );
  }

  // ── playground control ───────────────────────────────────────────
  private tripKill(): void {
    this.playKill = { active: true, t: 0 };
    this.armGravel();
  }
  private resetKill(): void {
    this.playKill = { active: false, t: 0 };
    this.world.gravel.hide();
    this.gravelArmed = false;
  }

  private armGravel(): void {
    this.world.car.killSwitchWorld(this.switchTarget);
    this.world.gravel.arm(this.world.track.gravelCentre, this.switchTarget);
    this.gravelArmed = true;
  }

  update(dt: number, elapsed: number): void {
    const { world } = this;
    const state = this.scroll.read();
    const p = state.progress;

    this.progressBar.style.transform = `scaleX(${state.overall.toFixed(4)})`;
    this.revealBeats(state.index, p);

    let flashState: 'red' | 'green' | 'off' = 'off';
    let hudVisible = false;
    let labelReveal = 0;
    let gravelP = -1; // -1 = don't pose gravel this frame
    let killT = -1; // -1 = full power; >=0 = seconds into shutdown
    let switchGlow = 0; // emissive on the "E" decal

    const track = world.track;

    switch (state.index) {
      case 0: {
        // HERO — Hülkenberg cruising through the Turn 12 complex, alive
        this.rig.setGoalLerp('hero', 'heroEnd', p);
        const span = 70;
        world.car.place(track, track.cornerS - 35 + ((elapsed * this.cruiseMs) % span));
        this.parkLawson(track.cornerS - 60);
        world.car.setPower(1);
        break;
      }

      case 1: {
        // THE FREAK — the dead car coasting silently into the pits
        this.rig.setGoalLerp('coast', 'pitStop', p);
        world.car.place(track, mapRange(p, 0, 0.85, track.pitS - 40, track.pitS));
        this.parkLawson(track.cornerS - 60);
        killT = 1; // fully dead
        switchGlow = 0.5;
        hudVisible = true;
        break;
      }

      case 2: {
        // NO CONTACT — Lawson runs wide into the gravel at Turn 12
        this.rig.setGoalLerp('cornerWide', 'cornerLow', p);
        world.car.place(track, track.cornerS);
        // Lawson drifts off-line into the trap, no contact
        const ls = track.cornerS - 9 + p * 12;
        const lat = mapRange(p, 0.25, 0.95, 0, track.roadWidth / 2 + 9);
        world.lawson.place(track, ls, lat);
        world.car.setPower(1);
        break;
      }

      case 3: {
        // THE STONE — gravel flung off Lawson's wheels strikes the cut-off
        this.rig.setGoalLerp('cornerLow', 'stoneClose', p);
        world.car.place(track, track.cornerS);
        this.parkLawson(track.cornerS + 4, track.roadWidth / 2 + 9);
        if (!this.gravelArmed) this.armGravel();
        gravelP = mapRange(p, 0.05, 0.85, 0, 1);
        // car dies as the stones land (impact ramps in over the burst)
        killT = mapRange(p, 0.45, 0.95, 0, PLAYGROUND.cascadeSeconds);
        switchGlow = mapRange(p, 0.45, 0.95, 0, 0.7);
        hudVisible = true;
        if (p > 0.5 && p < 0.7) flashState = 'red';
        break;
      }

      case 4: {
        // THE KILL SWITCH — what the “E” cut-off actually does
        this.rig.setGoalLerp('switchMacro', 'switchMacro', 0);
        world.car.place(track, track.cornerS);
        this.parkLawson(track.cornerS + 4, track.roadWidth / 2 + 9);
        killT = PLAYGROUND.cascadeSeconds; // dead
        labelReveal = 1;
        // gentle pulse so the eye goes to the switch but the "E" stays legible
        switchGlow = 0.4 + 0.18 * Math.sin(elapsed * 4);
        break;
      }

      case 5: {
        // GAME OVER — powerless, he coasts away to retire. Not his fault.
        this.rig.setGoalLerp('systemsView', 'coast', p);
        world.car.place(track, mapRange(p, 0.1, 1, track.cornerS, track.pitS));
        this.parkLawson(track.cornerS + 4, track.roadWidth / 2 + 9);
        killT = PLAYGROUND.cascadeSeconds;
        switchGlow = 0.6;
        hudVisible = true;
        break;
      }

      case 6: {
        // INTERACTIVE — trip it yourself
        this.rig.setGoalLerp('playground', 'playground', 0);
        world.car.place(track, track.cornerS);
        this.parkLawson(track.cornerS + 4, track.roadWidth / 2 + 9);
        if (this.playKill.active) {
          this.playKill.t += dt;
          const t = this.playKill.t;
          gravelP = THREE.MathUtils.clamp(t / 0.6, 0, 1);
          killT = THREE.MathUtils.clamp(t - 0.2, 0, PLAYGROUND.cascadeSeconds);
          this.playground.report(systemsAt(Math.max(0, killT)));
          switchGlow = mapRange(t, 0.4, 0.7, 0, 0.7);
          if (t > 0.55 && t < 0.75) flashState = 'red';
        } else {
          killT = -1;
          switchGlow = 0;
          world.car.setPower(1);
        }
        hudVisible = true;
        break;
      }
    }

    // ── apply derived state ────────────────────────────────────────
    if (gravelP >= 0) world.gravel.setProgress(gravelP);
    else world.gravel.hide();

    if (killT >= 0) this.applyKill(killT, hudVisible);
    else if (hudVisible) this.hud.reset();

    world.car.highlightSwitch(switchGlow);

    // keep the explainer call-outs glued to the (moving) switch
    if (labelReveal > 0) {
      world.car.killSwitchWorld(this.switchTarget);
      for (const { el, offset } of this.switchLabels) {
        this.labels.setAnchor(el, this.switchTarget.clone().add(offset));
      }
    }
    this.labels.setProgress(labelReveal);

    this.hud.setVisible(hudVisible);
    this.flash.set(flashState);

    this.rig.update(dt, this.stage.camera);
    this.labels.update(this.stage.camera);
  }

  /** Pose the car's power + HUD from `t` seconds into the shutdown. */
  private applyKill(t: number, hudVisible: boolean): void {
    this.world.car.setPower(1 - powerFraction(t));
    if (!hudVisible) return;
    const states = systemsAt(t);
    this.hud.setStates(states);
    const dead = isFullyDead(t);
    this.hud.setStatus(dead ? `DEAD · DNF LAP ${BARCELONA.RETIREMENT_LAP}` : 'SHUTTING DOWN…', dead);
  }

  private parkLawson(s: number, lateral = 0): void {
    this.world.lawson.place(this.world.track, s, lateral);
  }

  private revealBeats(activeIndex: number, progress: number): void {
    for (const [index, beats] of this.beatsByChapter) {
      beats.forEach((beat, i) => {
        const on =
          index < activeIndex || (index === activeIndex && progress > 0.06 + i * 0.14);
        beat.classList.toggle('on', on);
      });
    }
  }
}
