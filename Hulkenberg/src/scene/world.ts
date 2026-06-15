import * as THREE from 'three';
import { addLights } from './lights';
import { buildTrack, pointAt, type Track } from './track';
import { F1Car } from './car';
import { GravelBurst } from './gravel';
import type { CamKey } from './cameraRig';

export interface World {
  track: Track;
  /** Hülkenberg's Audi — the victim. */
  car: F1Car;
  /** Lawson's car — the unwitting trigger. */
  lawson: F1Car;
  gravel: GravelBurst;
  camKeys: Record<string, CamKey>;
}

export function buildWorld(scene: THREE.Scene): World {
  scene.background = new THREE.Color(0x9fc4e8); // Catalunya blue sky
  scene.fog = new THREE.Fog(0x9fc4e8, 140, 320);
  addLights(scene);

  const track = buildTrack();
  scene.add(track.group);

  // Hülkenberg — Audi Revolut, #27
  const car = new F1Car({ primary: 0x1b1d24, accent: 0xc8102e, number: '27' });
  car.place(track, track.cornerS);
  scene.add(car.group);

  // Lawson — Racing Bulls navy/red, #30 (runs wide into the gravel)
  const lawson = new F1Car({ primary: 0x21306e, accent: 0xe2293b, number: '30' });
  lawson.place(track, track.cornerS - 9);
  scene.add(lawson.group);

  const gravel = new GravelBurst();
  scene.add(gravel.group);

  const v = (s: number, lateral: number, y: number) =>
    pointAt(track, s, lateral, y, new THREE.Vector3());
  const corner = track.cornerS;
  const mid = track.length / 2;

  // positive lateral = outside of the corner (the gravel / switch side)
  const camKeys: Record<string, CamKey> = {
    hero:        { pos: v(corner - 48, 12, 14), target: v(corner - 14, 0, 1.2), fov: 46 },
    heroEnd:     { pos: v(corner - 22, 8, 8),   target: v(corner + 4, 0, 1.2),  fov: 48 },
    coast:       { pos: v(track.pitS - 34, 9, 8), target: v(track.pitS, 0, 1),  fov: 50 },
    pitStop:     { pos: v(track.pitS - 4, 4.5, 9), target: v(track.pitS, 0, 1), fov: 44 },
    cornerWide:  { pos: v(corner - 8, 20, 24),  target: v(corner + 4, 0, 1),    fov: 48 },
    cornerLow:   { pos: v(corner - 14, 3.5, 15), target: v(corner + 2, 0, 1),   fov: 46 },
    stoneClose:  { pos: v(corner + 2, 2.4, 6),  target: v(corner, 1.2, 0.6),    fov: 42 },
    switchMacro: { pos: v(corner - 1.2, 1.5, 4.6), target: v(corner, 0.6, 0.45), fov: 36 },
    systemsView: { pos: v(corner - 5, 4.5, 10), target: v(corner, 0.6, 0),      fov: 44 },
    playground:  { pos: v(corner - 6, 3.6, 11), target: v(corner, 0.6, 0.2),    fov: 46 },
  };
  void mid;

  return { track, car, lawson, gravel, camKeys };
}
