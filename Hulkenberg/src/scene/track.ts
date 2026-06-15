import * as THREE from 'three';

export interface Track {
  group: THREE.Group;
  /** Hülkenberg's racing line through the Turn 12 complex toward pit entry. */
  curve: THREE.CatmullRomCurve3;
  length: number;
  roadWidth: number;
  /** arc length (0..1 of curve) where Turn 12 bites — the gravel point. */
  cornerS: number;
  /** arc length where the car finally coasts to a stop in the pits. */
  pitS: number;
  /** world centre of the gravel trap, for spawning the stone burst. */
  gravelCentre: THREE.Vector3;
}

const ROAD_WIDTH = 14;
const UP = new THREE.Vector3(0, 1, 0);

/** Flat ribbon following the curve between two arc-lengths, offset laterally. */
export function ribbonGeometry(
  curve: THREE.CatmullRomCurve3,
  curveLength: number,
  sStart: number,
  sEnd: number,
  lateralOffset: number,
  width: number,
  y: number,
  segments = 80,
): THREE.BufferGeometry {
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const indices: number[] = [];
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const s = sStart + ((sEnd - sStart) * i) / segments;
    const u = THREE.MathUtils.clamp(s / curveLength, 0, 1);
    curve.getPointAt(u, point);
    curve.getTangentAt(u, tangent);
    side.crossVectors(tangent, UP).normalize();

    const cx = point.x + side.x * lateralOffset;
    const cz = point.z + side.z * lateralOffset;
    const hw = width / 2;
    const o = i * 6;
    positions[o + 0] = cx - side.x * hw;
    positions[o + 1] = y;
    positions[o + 2] = cz - side.z * hw;
    positions[o + 3] = cx + side.x * hw;
    positions[o + 4] = y;
    positions[o + 5] = cz + side.z * hw;

    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Point on the track at arc length s, with lateral offset. */
export function pointAt(
  track: Track,
  s: number,
  lateralOffset = 0,
  y = 0,
  target = new THREE.Vector3(),
): THREE.Vector3 {
  const u = THREE.MathUtils.clamp(s / track.length, 0, 1);
  track.curve.getPointAt(u, target);
  if (lateralOffset !== 0) {
    const tangent = track.curve.getTangentAt(u, new THREE.Vector3());
    const side = new THREE.Vector3().crossVectors(tangent, UP).normalize();
    target.addScaledVector(side, lateralOffset);
  }
  target.y = y;
  return target;
}

export function buildTrack(): Track {
  const group = new THREE.Group();

  // Hülkenberg's line: sweep through the Turn 12 right-hander, then run
  // down toward the pit-lane entry where the dead car finally stops.
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-95, 0, -6),
      new THREE.Vector3(-58, 0, -1),
      new THREE.Vector3(-22, 0, 3),
      new THREE.Vector3(8, 0, 1),
      new THREE.Vector3(40, 0, -7),
      new THREE.Vector3(78, 0, -22),
      new THREE.Vector3(104, 0, -34),
    ],
    false,
    'centripetal',
  );
  const length = curve.getLength();

  // the corner bites ~40% along; the dead car rolls to a stop near the end
  const cornerS = length * 0.4;
  const pitS = length * 0.9;

  // outside of the corner = +lateral side; that's where the gravel sits
  const gravelCentre = new THREE.Vector3();
  {
    const u = cornerS / length;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(t, UP).normalize();
    gravelCentre.copy(p).addScaledVector(side, ROAD_WIDTH / 2 + 9);
  }

  const track: Track = { group, curve, length, roadWidth: ROAD_WIDTH, cornerS, pitS, gravelCentre };

  // ── grass / run-off ground ─────────────────────────────────────
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 360),
    new THREE.MeshStandardMaterial({ color: 0x33401d, roughness: 1 }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.06;
  grass.receiveShadow = true;
  group.add(grass);

  // ── asphalt ────────────────────────────────────────────────────
  const asphalt = new THREE.Mesh(
    ribbonGeometry(curve, length, 0, length, 0, ROAD_WIDTH, 0, 200),
    new THREE.MeshStandardMaterial({ color: 0x303138, roughness: 0.95, metalness: 0.02 }),
  );
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // tarmac run-off ring on the outside of the corner (lighter grey)
  const runoff = new THREE.Mesh(
    ribbonGeometry(curve, length, cornerS - 26, cornerS + 26, ROAD_WIDTH / 2 + 5, 12, -0.01, 48),
    new THREE.MeshStandardMaterial({ color: 0x3c3d44, roughness: 0.95 }),
  );
  runoff.receiveShadow = true;
  group.add(runoff);

  // ── painted edge lines + racing-line markers ───────────────────
  const paint = new THREE.MeshBasicMaterial({ color: 0xe8ecf2 });
  group.add(new THREE.Mesh(ribbonGeometry(curve, length, 0, length, -6.6, 0.18, 0.012, 200), paint));
  group.add(new THREE.Mesh(ribbonGeometry(curve, length, 0, length, 6.6, 0.18, 0.012, 200), paint));

  // ── red/white kerb on the inside of the corner ─────────────────
  const kerbRed = new THREE.MeshStandardMaterial({ color: 0xcc2b2b, roughness: 0.7 });
  const kerbWhite = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.7 });
  let flip = false;
  for (let s = cornerS - 16; s < cornerS + 16; s += 2.4, flip = !flip) {
    const seg = new THREE.Mesh(
      ribbonGeometry(curve, length, s, s + 2.4, -(ROAD_WIDTH / 2 + 0.9), 1.8, 0.02, 3),
      flip ? kerbRed : kerbWhite,
    );
    group.add(seg);
  }

  // ── the gravel trap (outside of Turn 12) ───────────────────────
  const gravelMat = new THREE.MeshStandardMaterial({ color: 0xb9a06a, roughness: 1 });
  const gravel = new THREE.Mesh(
    ribbonGeometry(curve, length, cornerS - 22, cornerS + 22, ROAD_WIDTH / 2 + 16, 22, -0.02, 48),
    gravelMat,
  );
  gravel.receiveShadow = true;
  group.add(gravel);

  // scattered surface stones so the trap reads as loose gravel, not sand
  const stoneGeo = new THREE.IcosahedronGeometry(0.18, 0);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9c8758, roughness: 1 });
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, 220);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sgl = new THREE.Vector3();
  for (let i = 0; i < 220; i++) {
    // deterministic scatter around the gravel centre (no Math.random)
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 2 + ((i * 7) % 17);
    sgl.set(
      gravelCentre.x + Math.cos(a) * r + ((i * 13) % 5) - 2,
      0.05 + ((i * 5) % 3) * 0.04,
      gravelCentre.z + Math.sin(a) * r * 0.7 + ((i * 11) % 5) - 2,
    );
    q.setFromAxisAngle(UP, a);
    const sc = 0.6 + ((i * 17) % 9) * 0.12;
    m.compose(sgl, q, new THREE.Vector3(sc, sc, sc));
    stones.setMatrixAt(i, m);
  }
  stones.castShadow = true;
  group.add(stones);

  // ── tyre barrier behind the gravel ─────────────────────────────
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.95 });
  const tyreGeo = new THREE.TorusGeometry(0.7, 0.32, 8, 16);
  const barrierCount = 26;
  const tyres = new THREE.InstancedMesh(tyreGeo, tyreMat, barrierCount * 2);
  let ti = 0;
  for (let k = 0; k < barrierCount; k++) {
    const s = cornerS - 24 + (k / barrierCount) * 48;
    const u = THREE.MathUtils.clamp(s / length, 0, 1);
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(t, UP).normalize();
    for (let row = 0; row < 2; row++) {
      const pos = p.clone().addScaledVector(side, ROAD_WIDTH / 2 + 28 + row * 1.5);
      pos.y = 0.7;
      q.setFromUnitVectors(UP, side);
      m.compose(pos, q, new THREE.Vector3(1, 1, 1));
      tyres.setMatrixAt(ti++, m);
    }
  }
  group.add(tyres);

  // ── distant grandstand backdrop ────────────────────────────────
  const standMat = new THREE.MeshStandardMaterial({ color: 0x4a4f5e, roughness: 0.9 });
  const stand = new THREE.Mesh(new THREE.BoxGeometry(150, 16, 6), standMat);
  stand.position.set(-10, 8, 70);
  group.add(stand);
  const standRoof = new THREE.Mesh(
    new THREE.BoxGeometry(150, 1, 16),
    new THREE.MeshStandardMaterial({ color: 0xced3dd, roughness: 0.8 }),
  );
  standRoof.position.set(-10, 16, 64);
  group.add(standRoof);

  // ── pit-entry marker line where the dead car coasts in ─────────
  const pitLine = new THREE.Mesh(
    ribbonGeometry(curve, length, pitS - 1, pitS + 1, 0, ROAD_WIDTH, 0.014, 4),
    new THREE.MeshBasicMaterial({ color: 0x3a8fe8, transparent: true, opacity: 0.5 }),
  );
  group.add(pitLine);

  return track;
}
