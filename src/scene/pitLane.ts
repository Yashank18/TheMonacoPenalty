import * as THREE from 'three';

export interface PitLane {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  length: number;
  roadWidth: number;
}

const ROAD_WIDTH = 10;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Builds a flat ribbon that follows the curve between two arc-length
 * positions, offset laterally (+ = harbor side, - = garage side).
 * Shared by the road surface, painted lines, loop strips and brackets.
 */
export function ribbonGeometry(
  curve: THREE.CatmullRomCurve3,
  curveLength: number,
  sStart: number,
  sEnd: number,
  lateralOffset: number,
  width: number,
  y: number,
  segments = 64,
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

/** Point on the lane at arc length s, with lateral offset. */
export function pointAt(
  lane: PitLane,
  s: number,
  lateralOffset = 0,
  y = 0,
  target = new THREE.Vector3(),
): THREE.Vector3 {
  const u = THREE.MathUtils.clamp(s / lane.length, 0, 1);
  lane.curve.getPointAt(u, target);
  if (lateralOffset !== 0) {
    const tangent = lane.curve.getTangentAt(u, new THREE.Vector3());
    const side = new THREE.Vector3().crossVectors(tangent, UP).normalize();
    target.addScaledVector(side, lateralOffset);
  }
  target.y = y;
  return target;
}

export function buildPitLane(): PitLane {
  const group = new THREE.Group();

  // gentle harbor-front sweep, ~150 m of pit lane
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-75, 0, 10),
      new THREE.Vector3(-40, 0, 3),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(40, 0, 3),
      new THREE.Vector3(75, 0, 12),
    ],
    false,
    'centripetal',
  );
  const length = curve.getLength();
  const lane: PitLane = { group, curve, length, roadWidth: ROAD_WIDTH };

  // ── asphalt ────────────────────────────────────────────────────
  const asphalt = new THREE.Mesh(
    ribbonGeometry(curve, length, 0, length, 0, ROAD_WIDTH, 0, 160),
    new THREE.MeshStandardMaterial({ color: 0x17181f, roughness: 0.92, metalness: 0.05 }),
  );
  group.add(asphalt);

  // surrounding ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 260),
    new THREE.MeshStandardMaterial({ color: 0x0a0b12, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  group.add(ground);

  // ── painted lines ──────────────────────────────────────────────
  const paint = new THREE.MeshBasicMaterial({ color: 0xcdd2e0 });
  const paintDim = new THREE.MeshBasicMaterial({ color: 0x6a6f80 });

  // edges
  group.add(new THREE.Mesh(ribbonGeometry(curve, length, 0, length, -4.8, 0.14, 0.012, 160), paint));
  group.add(new THREE.Mesh(ribbonGeometry(curve, length, 0, length, 4.8, 0.14, 0.012, 160), paint));
  // fast-lane demarcation line (the one drivers cut near pit exit)
  group.add(new THREE.Mesh(ribbonGeometry(curve, length, 0, length, 2.5, 0.16, 0.012, 160), paint));

  // pit box markings on the garage side
  for (let s = 8; s < length - 14; s += 13) {
    group.add(new THREE.Mesh(ribbonGeometry(curve, length, s, s + 6.5, -3.6, 2.0, 0.01, 6), paintDim));
  }

  // ── garages (inner side) ───────────────────────────────────────
  const garageMat = new THREE.MeshStandardMaterial({ color: 0x14161f, roughness: 0.85 });
  const windowMat = new THREE.MeshBasicMaterial({ color: 0x9a7848 });
  const teamColors = [0x3a8fe8, 0xff4fc8, 0xe8e8e8, 0xff7b3a, 0x34e07c, 0xffd34f];
  const tmpPoint = new THREE.Vector3();
  const tmpTangent = new THREE.Vector3();

  let bay = 0;
  for (let s = 6; s < length - 20; s += 14, bay++) {
    const u = s / length;
    curve.getPointAt(u, tmpPoint);
    curve.getTangentAt(u, tmpTangent);
    const side = new THREE.Vector3().crossVectors(tmpTangent, UP).normalize();

    const garage = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 9), garageMat);
    garage.position.copy(tmpPoint).addScaledVector(side, -11.5);
    garage.position.y = 3.5;
    garage.lookAt(garage.position.clone().add(tmpTangent));
    group.add(garage);

    // lit garage opening facing the lane
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), windowMat);
    opening.position.copy(tmpPoint).addScaledVector(side, -6.95);
    opening.position.y = 2.0;
    opening.lookAt(opening.position.clone().addScaledVector(side, 1));
    group.add(opening);

    // team color strip above the opening
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 0.5),
      new THREE.MeshBasicMaterial({ color: teamColors[bay % teamColors.length] }),
    );
    strip.position.copy(tmpPoint).addScaledVector(side, -6.94);
    strip.position.y = 4.2;
    strip.lookAt(strip.position.clone().addScaledVector(side, 1));
    group.add(strip);
  }

  // ── barriers (harbor side), with the open gap near pit exit ───
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x2a2d3a, roughness: 0.8 });
  const barrierGeo = new THREE.BoxGeometry(2.4, 1.0, 0.35);
  const gapStart = length * 0.78; // the "Cadillac hospitality" open area
  const gapEnd = length * 0.92;
  const barrierCount = Math.floor(length / 2.6);
  const barriers = new THREE.InstancedMesh(barrierGeo, barrierMat, barrierCount);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let bi = 0;
  for (let i = 0; i < barrierCount; i++) {
    const s = i * 2.6 + 1.3;
    if (s > gapStart && s < gapEnd) continue;
    const u = THREE.MathUtils.clamp(s / length, 0, 1);
    curve.getPointAt(u, tmpPoint);
    curve.getTangentAt(u, tmpTangent);
    const side = new THREE.Vector3().crossVectors(tmpTangent, UP).normalize();
    const pos = tmpPoint.clone().addScaledVector(side, 6.2);
    pos.y = 0.5;
    q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tmpTangent.clone().setY(0).normalize());
    m.compose(pos, q, new THREE.Vector3(1, 1, 1));
    barriers.setMatrixAt(bi++, m);
  }
  barriers.count = bi;
  group.add(barriers);

  // hospitality block sitting in the open area
  const hosp = new THREE.Mesh(
    new THREE.BoxGeometry(14, 5, 8),
    new THREE.MeshStandardMaterial({ color: 0x1b1e2a, roughness: 0.7 }),
  );
  const hospU = THREE.MathUtils.clamp((gapStart + gapEnd) / 2 / length, 0, 1);
  curve.getPointAt(hospU, tmpPoint);
  curve.getTangentAt(hospU, tmpTangent);
  const hospSide = new THREE.Vector3().crossVectors(tmpTangent, UP).normalize();
  hosp.position.copy(tmpPoint).addScaledVector(hospSide, 14);
  hosp.position.y = 2.5;
  group.add(hosp);
  const hospGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 1.2),
    new THREE.MeshBasicMaterial({ color: 0x9fc7ff }),
  );
  hospGlow.position.copy(hosp.position).addScaledVector(hospSide, -4.05);
  hospGlow.position.y = 3.4;
  hospGlow.lookAt(hospGlow.position.clone().addScaledVector(hospSide, -1));
  group.add(hospGlow);

  // ── harbor: dark water + scattered yacht lights ────────────────
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 120),
    new THREE.MeshStandardMaterial({ color: 0x0a1422, roughness: 0.35, metalness: 0.6 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.4, 75);
  group.add(water);

  const lightGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffe1a8 });
  const yachtLights = new THREE.InstancedMesh(lightGeo, lightMat, 60);
  // deterministic scatter (no Math.random — keeps renders reproducible)
  for (let i = 0; i < 60; i++) {
    const x = ((i * 73) % 360) - 180;
    const z = 28 + ((i * 37) % 80);
    const y = 0.3 + ((i * 13) % 7) * 0.45;
    m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    yachtLights.setMatrixAt(i, m);
  }
  group.add(yachtLights);

  // city glow backdrop behind the garages
  const cityGeo = new THREE.BoxGeometry(3, 1, 3);
  const cityMat = new THREE.MeshStandardMaterial({
    color: 0x10121c,
    roughness: 0.9,
    emissive: 0x223052,
    emissiveIntensity: 0.5,
  });
  const blocks = new THREE.InstancedMesh(cityGeo, cityMat, 40);
  for (let i = 0; i < 40; i++) {
    const x = ((i * 91) % 320) - 160;
    const z = -40 - ((i * 53) % 60);
    const h = 6 + ((i * 29) % 22);
    m.compose(
      new THREE.Vector3(x, h / 2, z),
      new THREE.Quaternion(),
      new THREE.Vector3(2 + (i % 3), h, 2 + ((i + 1) % 3)),
    );
    blocks.setMatrixAt(i, m);
  }
  group.add(blocks);

  return lane;
}
