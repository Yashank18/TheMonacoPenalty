import * as THREE from 'three';
import { addLights } from './lights';
import { buildPitLane, pointAt, type PitLane } from './pitLane';
import { F1Car } from './car';
import { TimingLoops } from './timingLoops';
import { MeasureOverlay } from './measureOverlay';
import type { CamKey } from './cameraRig';
import { MONACO } from '../sim/presets';

export interface World {
  lane: PitLane;
  car: F1Car;
  loops: TimingLoops;
  overlay: MeasureOverlay;
  camKeys: Record<string, CamKey>;
  /** arc lengths of loop 1 / loop 2 */
  s1: number;
  s2: number;
}

export function buildWorld(scene: THREE.Scene): World {
  scene.background = new THREE.Color(0x07070d);
  scene.fog = new THREE.Fog(0x07070d, 70, 190);
  addLights(scene);

  const lane = buildPitLane();
  scene.add(lane.group);

  // loops at "pit entry": loop 1 ~38% in, loop 2 the real 26.15 m later
  const s1 = lane.length * 0.38;
  const s2 = s1 + MONACO.REAL_M;

  const car = new F1Car();
  car.place(lane, 4);
  scene.add(car.group);

  const loops = new TimingLoops(lane, s1, s2);
  scene.add(loops.group);

  const overlay = new MeasureOverlay(lane, s1, s2);
  scene.add(overlay.group);

  // named camera keyframes, derived from real scene positions
  const v = (s: number, lateral: number, y: number) => pointAt(lane, s, lateral, y, new THREE.Vector3());
  const midLane = lane.length / 2;
  const midLoops = (s1 + s2) / 2;

  const camKeys: Record<string, CamKey> = {
    hero:        { pos: v(midLane - 30, 34, 17), target: v(midLane, 0, 1),        fov: 48 },
    heroEnd:     { pos: v(midLane - 12, 26, 12), target: v(midLane + 8, 0, 1),    fov: 48 },
    entryHigh:   { pos: v(8, 16, 9),             target: v(34, 0, 1),             fov: 50 },
    entryLow:    { pos: v(s1 - 26, 7, 2.6),      target: v(s1 + 4, 0, 0.8),       fov: 46 },
    loopsApproach: { pos: v(s1 - 14, 17, 9),     target: v(midLoops, 0, 0.5),     fov: 48 },
    loopsTop:    { pos: v(midLoops, 5, 40),      target: v(midLoops, 0, 0.5),     fov: 42 },
    errorWide:   { pos: v(midLoops - 6, 22, 14), target: v(midLoops, 0, 1),       fov: 46 },
    errorClose:  { pos: v(s2 - 1, 11, 3.6),      target: v(s2 + 0.5, 0, 1.7),     fov: 42 },
    mathView:    { pos: v(midLoops - 10, 16, 9), target: v(midLoops, 0, 1),       fov: 46 },
    verdictWide: { pos: v(midLane + 10, 48, 30), target: v(midLane, 0, 0),        fov: 46 },
    playground:  { pos: v(s1 - 20, 8, 7),        target: v(midLoops + 4, 0, 0),   fov: 50 },
  };

  return { lane, car, loops, overlay, camKeys, s1, s2 };
}
