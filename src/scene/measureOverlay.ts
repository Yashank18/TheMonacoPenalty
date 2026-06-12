import * as THREE from 'three';
import { pointAt, type PitLane } from './pitLane';
import { MONACO } from '../sim/presets';

export interface LabelAnchor {
  id: string;
  text: string;
  className: string;
  position: THREE.Vector3;
  /** overlay progress at which this label appears */
  appearAt: number;
}

const SEGMENTS = 48;

/**
 * Vertical banner wall following the curve between two arc lengths,
 * spanning y0..y1 — readable side-on from the harbor-side camera,
 * unlike flat strips which vanish edge-on.
 */
function wallGeometry(
  lane: PitLane,
  sStart: number,
  sEnd: number,
  y0: number,
  y1: number,
  segments = SEGMENTS,
): THREE.BufferGeometry {
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const indices: number[] = [];
  const p = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const s = sStart + ((sEnd - sStart) * i) / segments;
    pointAt(lane, s, 0, 0, p);
    const o = i * 6;
    positions[o + 0] = p.x;
    positions[o + 1] = y0;
    positions[o + 2] = p.z;
    positions[o + 3] = p.x;
    positions[o + 4] = y1;
    positions[o + 5] = p.z;
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Engineering-drawing dimension banners floating over the track:
 * the real 26.15 m span (white), the configured 26.92 m the system
 * believed (red) — overshooting loop 2 — and a translucent pink
 * connector marking the 77 cm gap. Draw-in via setProgress(0..1).
 */
export class MeasureOverlay {
  readonly group = new THREE.Group();
  readonly anchors: LabelAnchor[];

  private realWall: THREE.Mesh;
  private confWall: THREE.Mesh;
  private gapWall: THREE.Mesh;
  private posts: { mesh: THREE.Mesh; appearAt: number }[] = [];
  private cutLine: THREE.Line;
  private wallIndexCount: number;

  constructor(lane: PitLane, s1: number, s2: number) {
    const sConfEnd = s1 + MONACO.CONFIGURED_M; // overshoots s2 by 0.77 m
    const REAL_Y = [1.15, 1.38] as const;
    const CONF_Y = [2.05, 2.28] as const;

    const mat = (color: number, opacity = 1) =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        side: THREE.DoubleSide,
      });
    const realMat = mat(0xe8ecf8);
    const confMat = mat(0xff3b3b);
    const gapMat = mat(0xff4fc8, 0.6);

    this.realWall = new THREE.Mesh(wallGeometry(lane, s1, s2, REAL_Y[0], REAL_Y[1]), realMat);
    this.confWall = new THREE.Mesh(wallGeometry(lane, s1, sConfEnd, CONF_Y[0], CONF_Y[1]), confMat);
    // full-height connector across the 77 cm overshoot
    this.gapWall = new THREE.Mesh(wallGeometry(lane, s2, sConfEnd, REAL_Y[0], CONF_Y[1], 8), gapMat);
    this.wallIndexCount = this.realWall.geometry.index!.count;
    this.group.add(this.realWall, this.confWall, this.gapWall);

    const postGeo = new THREE.BoxGeometry(0.14, 1, 0.14);
    const mkPost = (s: number, topY: number, material: THREE.MeshBasicMaterial, appearAt: number) => {
      const post = new THREE.Mesh(postGeo, material);
      const p = pointAt(lane, s, 0, 0);
      post.position.set(p.x, topY / 2 + 0.04, p.z);
      post.scale.y = topY;
      this.posts.push({ mesh: post, appearAt });
      this.group.add(post);
    };
    mkPost(s1, REAL_Y[1], realMat, 0.02);
    mkPost(s2, REAL_Y[1], realMat, 0.38);
    mkPost(s1, CONF_Y[1], confMat, 0.42);
    mkPost(sConfEnd, CONF_Y[1], confMat, 0.72);

    // dashed "drivers cut the line here" path near pit exit
    const cutPoints: THREE.Vector3[] = [];
    const cutStart = lane.length * 0.76;
    const cutEnd = lane.length * 0.93;
    for (let i = 0; i <= 24; i++) {
      const s = cutStart + ((cutEnd - cutStart) * i) / 24;
      const swing = Math.sin((i / 24) * Math.PI);
      cutPoints.push(pointAt(lane, s, 2.5 - swing * 2.4, 0.06, new THREE.Vector3()));
    }
    const cutGeo = new THREE.BufferGeometry().setFromPoints(cutPoints);
    this.cutLine = new THREE.Line(
      cutGeo,
      new THREE.LineDashedMaterial({
        color: 0xffb02e,
        dashSize: 0.8,
        gapSize: 0.5,
        transparent: true,
        opacity: 0,
      }),
    );
    this.cutLine.computeLineDistances();
    this.group.add(this.cutLine);

    const mid = (a: number, b: number) => (a + b) / 2;
    this.anchors = [
      {
        id: 'real',
        text: 'REAL · 2615 cm',
        className: 'white',
        position: pointAt(lane, mid(s1, s2), 0, REAL_Y[0] - 0.35, new THREE.Vector3()),
        appearAt: 0.38,
      },
      {
        id: 'configured',
        text: 'CONFIGURED · 2692 cm',
        className: 'red',
        position: pointAt(lane, mid(s1, sConfEnd), 0, CONF_Y[1] + 0.5, new THREE.Vector3()),
        appearAt: 0.72,
      },
      {
        id: 'gap',
        text: '⟵ 77 cm ⟶',
        className: 'pink',
        position: pointAt(lane, mid(s2, sConfEnd), 0, CONF_Y[1] + 1.1, new THREE.Vector3()),
        appearAt: 0.85,
      },
    ];

    this.setProgress(0);
  }

  /**
   * 0 → nothing; 0.0–0.4 real banner draws; 0.4–0.75 configured banner;
   * 0.75–1 the 77 cm connector lights up.
   */
  setProgress(p: number): void {
    const phase = (from: number, to: number) =>
      THREE.MathUtils.clamp((p - from) / (to - from), 0, 1);

    const setRange = (mesh: THREE.Mesh, frac: number) => {
      const count = mesh.geometry.index!.count;
      mesh.geometry.setDrawRange(0, Math.floor((count / 6) * frac) * 6);
      mesh.visible = frac > 0;
    };
    void this.wallIndexCount;
    setRange(this.realWall, phase(0.02, 0.38));
    setRange(this.confWall, phase(0.42, 0.72));
    setRange(this.gapWall, phase(0.78, 0.92));

    for (const { mesh, appearAt } of this.posts) {
      mesh.visible = p >= appearAt;
    }
    this.group.visible = p > 0.001;
  }

  setCutPathOpacity(opacity: number): void {
    (this.cutLine.material as THREE.LineDashedMaterial).opacity = opacity;
  }
}
