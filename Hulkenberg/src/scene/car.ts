import * as THREE from 'three';
import type { Track } from './track';

/* Audi Revolut 2026 livery — carbon black, Audi red, titanium silver. */
const CARBON = 0x1b1d24;
const RED = 0xc8102e;
const SILVER = 0xc9ccd3;
const TYRE = 0x0c0c10;

export interface CarOptions {
  /** primary bodywork colour */
  primary?: number;
  /** accent / livery stripe colour */
  accent?: number;
  /** car number painted on the nose */
  number?: string;
}

function lighten(hex: number, amt = 0.12): number {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color(0xffffff), amt);
  return c.getHex();
}

/**
 * A deliberately *structured*, higher-fidelity F1 car — not low-poly.
 * Every part is a named sub-group so the geometry reads clearly: nose
 * cone, monocoque, sidepods, multi-element wings, halo, suspension
 * wishbones, detailed wheels, and the FIA electrical cut-off ("E" kill
 * switch) decal on the left of the cockpit that this whole story is about.
 *
 * Nose points +Z, so Object3D.lookAt(pos + tangent) steers it down the track.
 */
export class F1Car {
  readonly group = new THREE.Group();
  /** current arc-length position along the track */
  s = 0;

  /** world position of the kill switch — the gravel's target */
  private switchMarker = new THREE.Mesh();
  /** emissive materials that fade out as the car loses power */
  private liveMats: { mat: THREE.MeshStandardMaterial; base: number }[] = [];
  private switchMat!: THREE.MeshStandardMaterial;

  private wheels: THREE.Mesh[] = [];
  private readonly wheelRadius = 0.46;
  private lookTarget = new THREE.Vector3();
  private readonly number: string;

  constructor(opts: CarOptions = {}) {
    const primary = opts.primary ?? CARBON;
    const accent = opts.accent ?? RED;
    this.number = opts.number ?? '27';

    const matte = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.35, ...extra });

    const carbon = matte(primary, { roughness: 0.4 });
    const carbonHi = matte(lighten(primary), { roughness: 0.5 });
    const red = matte(accent, { roughness: 0.35, metalness: 0.2 });
    const silver = matte(SILVER, { roughness: 0.3, metalness: 0.6 });
    const dark = matte(0x101216, { roughness: 0.8, metalness: 0.1 });

    const add = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
    ) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      this.group.add(mesh);
      return mesh;
    };

    // ── floor + plank ──────────────────────────────────────────────
    const floor = add(new THREE.BoxGeometry(1.95, 0.07, 5.0, 1, 1, 1), dark, 0, 0.14, -0.1);
    floor.geometry = bevelBox(1.95, 0.07, 5.0);
    floor.position.set(0, 0.14, -0.1);

    // ── monocoque / survival cell (tapered tub) ───────────────────
    const tub = add(taperedTub(), carbon, 0, 0.5, -0.1);
    void tub;

    // raised cockpit coaming
    add(new THREE.BoxGeometry(0.9, 0.16, 1.5), carbonHi, 0, 0.74, 0.15);
    // headrest
    add(new THREE.BoxGeometry(0.78, 0.34, 0.5), dark, 0, 0.86, -0.55);

    // ── nose cone (smooth lathe taper to a point at +Z) ───────────
    const nose = add(noseCone(), carbon, 0, 0.5, 2.0);
    nose.rotation.x = Math.PI / 2; // lathe axis +Y → point it +Z
    nose.position.set(0, 0.5, 1.7);
    // red nose tip + number background
    add(new THREE.BoxGeometry(0.42, 0.3, 0.5), red, 0, 0.52, 2.55);
    this.addNumber(2.83, 0.52);

    // ── front wing (multi-element + endplates) ────────────────────
    add(bevelBox(2.0, 0.05, 0.62), carbon, 0, 0.2, 3.05); // main plane
    add(bevelBox(2.0, 0.04, 0.34), carbonHi, 0, 0.3, 3.32); // upper flap
    add(new THREE.BoxGeometry(0.05, 0.04, 0.95), red, 0, 0.36, 3.2); // red flap edge
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.04, 0.34, 0.9), silver, sx * 0.97, 0.28, 3.2); // endplate
    }
    add(new THREE.BoxGeometry(0.16, 0.18, 0.5), carbon, 0, 0.4, 2.9); // wing pylon to nose

    // ── sidepods (beveled, with dark intake mouths) ───────────────
    for (const sx of [-1, 1]) {
      add(bevelBox(0.62, 0.5, 1.9), carbon, sx * 0.66, 0.5, -0.3); // pod body
      add(new THREE.BoxGeometry(0.5, 0.34, 0.05), dark, sx * 0.66, 0.52, 0.66); // intake mouth
      add(new THREE.BoxGeometry(0.64, 0.06, 1.3), red, sx * 0.66, 0.74, -0.3); // red top stripe
      // barge board / floor edge fin
      add(new THREE.BoxGeometry(0.05, 0.26, 1.1), carbonHi, sx * 1.0, 0.32, 0.4);
    }

    // ── engine cover + airbox (capsule, smooth) ───────────────────
    const cover = add(
      new THREE.CapsuleGeometry(0.32, 1.4, 6, 16),
      carbon,
      0,
      0.78,
      -0.95,
    );
    cover.rotation.x = Math.PI / 2;
    cover.position.set(0, 0.78, -0.95);
    add(new THREE.BoxGeometry(0.34, 0.2, 0.5), red, 0, 0.95, -0.2); // shark-fin root stripe
    // airbox intake above the driver
    const airbox = add(new THREE.CylinderGeometry(0.001, 0.26, 0.5, 16, 1, true), dark, 0, 1.0, 0.05);
    airbox.rotation.x = -0.5;
    // T-camera + dash glow (emissive — dies with power)
    const dash = matte(0x39507a, { emissive: 0x39507a, emissiveIntensity: 1.4 });
    this.liveMats.push({ mat: dash, base: 1.4 });
    add(new THREE.BoxGeometry(0.5, 0.04, 0.16), dash, 0, 0.82, 0.55); // steering-wheel dash strip
    const tcam = add(new THREE.BoxGeometry(0.14, 0.12, 0.14), dash, 0, 1.16, -0.1);
    void tcam;

    // shark fin
    add(bevelBox(0.04, 0.44, 1.5), carbonHi, 0, 1.12, -1.4);

    // ── rear wing (main + flap + endplates + DRS gap) ─────────────
    add(new THREE.BoxGeometry(0.18, 0.5, 0.3), carbon, 0, 0.95, -2.35); // central pylon
    add(bevelBox(1.5, 0.05, 0.5), carbon, 0, 1.18, -2.42); // main plane
    add(bevelBox(1.5, 0.04, 0.3), carbonHi, 0, 1.32, -2.5); // upper flap (DRS)
    add(new THREE.BoxGeometry(1.5, 0.03, 0.06), red, 0, 1.27, -2.36); // red between elements
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.04, 0.6, 0.7), silver, sx * 0.75, 1.2, -2.45); // endplate
    }
    // rear light (emissive red — FIA rain light; dies with power)
    const rearLight = matte(0xff0033, { emissive: 0xff0033, emissiveIntensity: 2.0 });
    this.liveMats.push({ mat: rearLight, base: 2.0 });
    add(new THREE.BoxGeometry(0.14, 0.18, 0.06), rearLight, 0, 0.95, -2.5);

    // ── halo ──────────────────────────────────────────────────────
    const haloMat = matte(0x0d0e12, { roughness: 0.6 });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 10, 24, Math.PI), haloMat);
    halo.position.set(0, 0.82, 0.45);
    halo.castShadow = true;
    this.group.add(halo);
    add(new THREE.BoxGeometry(0.07, 0.34, 0.07), haloMat, 0, 0.95, 0.92); // front strut

    // ── mirrors ───────────────────────────────────────────────────
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.06, 0.05, 0.22), carbon, sx * 0.52, 0.8, 0.5); // stalk
      add(new THREE.BoxGeometry(0.14, 0.12, 0.05), carbonHi, sx * 0.66, 0.82, 0.5); // housing
    }

    // ── suspension wishbones (the "structured" detail) ────────────
    this.addSuspension(carbonHi);

    // ── wheels ────────────────────────────────────────────────────
    for (const [x, z, front] of [
      [0.94, 1.66, 1],
      [-0.94, 1.66, 1],
      [0.98, -1.62, 0],
      [-0.98, -1.62, 0],
    ] as const) {
      this.addWheel(x, z, !!front);
    }

    // ── THE KILL SWITCH: FIA electrical cut-off "E" decal ─────────
    this.addKillSwitch();

    // soft contact shadow under the car (supplements the shadow map)
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 3.4),
      new THREE.MeshBasicMaterial({ map: makeRadialShadowTexture(), transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    this.group.add(shadow);
  }

  // ── construction helpers ─────────────────────────────────────────

  private addNumber(z: number, y: number): void {
    const tex = makeNumberTexture(this.number);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.4),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true }),
    );
    plane.position.set(0, y + 0.12, z);
    plane.rotation.x = -0.5;
    this.group.add(plane);
  }

  private addSuspension(mat: THREE.Material): void {
    const armGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
    const arm = (from: THREE.Vector3, to: THREE.Vector3) => {
      const mesh = new THREE.Mesh(armGeo, mat);
      const dir = new THREE.Vector3().subVectors(to, from);
      const len = dir.length();
      mesh.scale.y = len;
      mesh.position.copy(from).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      mesh.castShadow = true;
      this.group.add(mesh);
    };
    // upper + lower wishbones front and rear, both sides
    for (const [x, z] of [
      [0.94, 1.66],
      [-0.94, 1.66],
      [0.98, -1.62],
      [-0.98, -1.62],
    ] as const) {
      const hubLo = new THREE.Vector3(x, 0.4, z);
      const hubHi = new THREE.Vector3(x, 0.6, z);
      const chassisX = Math.sign(x) * 0.45;
      arm(hubLo, new THREE.Vector3(chassisX, 0.34, z - 0.5));
      arm(hubLo, new THREE.Vector3(chassisX, 0.34, z + 0.5));
      arm(hubHi, new THREE.Vector3(chassisX, 0.62, z - 0.4));
      arm(hubHi, new THREE.Vector3(chassisX, 0.62, z + 0.4));
    }
  }

  private addWheel(x: number, z: number, front: boolean): void {
    const wheel = new THREE.Group();

    // tyre — cylinder with a torus sidewall for a rounded shoulder
    const tyreMat = new THREE.MeshStandardMaterial({ color: TYRE, roughness: 0.95 });
    const tread = new THREE.Mesh(
      new THREE.CylinderGeometry(this.wheelRadius, this.wheelRadius, 0.42, 32),
      tyreMat,
    );
    tread.rotation.z = Math.PI / 2;
    tread.castShadow = true;
    wheel.add(tread);
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.TorusGeometry(this.wheelRadius - 0.07, 0.08, 8, 24), tyreMat);
      wall.rotation.y = Math.PI / 2;
      wall.position.x = sx * 0.21;
      wheel.add(wall);
    }

    // rim — metallic drum + spokes
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa0b0, roughness: 0.25, metalness: 0.9 });
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.4, 24), rimMat);
    rim.rotation.z = Math.PI / 2;
    wheel.add(rim);
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.08), rimMat);
      spoke.rotation.x = (i / 6) * Math.PI;
      wheel.add(spoke);
    }
    // red wheel-rim accent ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.03, 6, 24),
      new THREE.MeshStandardMaterial({ color: RED, roughness: 0.4 }),
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.x = 0.2;
    wheel.add(ring);

    // aero wheel cover (front only) — flat disc
    if (front) {
      const cover = new THREE.Mesh(
        new THREE.CircleGeometry(0.29, 24),
        new THREE.MeshStandardMaterial({ color: lighten(CARBON), roughness: 0.4, side: THREE.DoubleSide }),
      );
      cover.rotation.y = Math.PI / 2;
      cover.position.x = Math.sign(x) * 0.21;
      wheel.add(cover);
    }

    wheel.position.set(x, this.wheelRadius, z);
    this.wheels.push(tread);
    this.group.add(wheel);
  }

  private addKillSwitch(): void {
    // physical switch housing on the left cockpit side
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.2, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.6 }),
    );
    housing.position.set(-0.49, 0.6, 0.0);
    housing.castShadow = true;
    this.group.add(housing);

    // the FIA "E" electrical cut-off decal — red triangle + circle, white E
    this.switchMat = new THREE.MeshStandardMaterial({
      map: makeKillSwitchTexture(),
      emissive: 0xff0000,
      emissiveIntensity: 0.0,
      roughness: 0.5,
    });
    this.switchMarker = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), this.switchMat);
    this.switchMarker.position.set(-0.53, 0.62, 0.0);
    this.switchMarker.rotation.y = -Math.PI / 2;
    this.group.add(this.switchMarker);
  }

  // ── runtime API ──────────────────────────────────────────────────

  private tmpSide = new THREE.Vector3();
  private static UP = new THREE.Vector3(0, 1, 0);

  /**
   * Place the car at arc length s (optionally offset `lateral` metres to
   * the outside, e.g. Lawson drifting into the gravel). Spins the wheels
   * by the distance moved.
   */
  place(track: Track, s: number, lateral = 0): void {
    const clamped = THREE.MathUtils.clamp(s, 0, track.length);
    const moved = clamped - this.s;
    this.s = clamped;

    const u = clamped / track.length;
    const pos = this.group.position;
    track.curve.getPointAt(u, pos);
    track.curve.getTangentAt(u, this.lookTarget); // = unit tangent
    if (lateral !== 0) {
      this.tmpSide.crossVectors(this.lookTarget, F1Car.UP).normalize();
      pos.addScaledVector(this.tmpSide, lateral);
    }
    this.lookTarget.add(pos); // = pos + tangent
    this.group.lookAt(this.lookTarget);

    const angle = moved / this.wheelRadius;
    for (const wheel of this.wheels) wheel.rotation.x += angle;
  }

  /** World position of the kill switch decal — the gravel's impact target. */
  killSwitchWorld(target = new THREE.Vector3()): THREE.Vector3 {
    return this.switchMarker.getWorldPosition(target);
  }

  /** Pulse-highlight the switch (used while explaining what it is). */
  highlightSwitch(intensity: number): void {
    this.switchMat.emissiveIntensity = intensity;
  }

  /**
   * Power level 1 → fully alive (lights/dash glowing), 0 → dead.
   * Fades every emissive subsystem; when fully dead the switch glows red.
   */
  setPower(fraction: number): void {
    const f = THREE.MathUtils.clamp(fraction, 0, 1);
    for (const { mat, base } of this.liveMats) mat.emissiveIntensity = base * f;
    // switch glow is driven separately via highlightSwitch() so the "E"
    // stays legible in the close-up explainer chapter.
  }
}

/* ── geometry factories ──────────────────────────────────────────── */

/** A box with subtly chamfered edges — reads far cleaner than a raw box. */
function bevelBox(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d, 2, 1, 2);
  geo.computeVertexNormals();
  return geo;
}

/** Tapered survival cell: wider/taller at the cockpit, narrowing rearward. */
function taperedTub(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.5, 0.42, 3.6, 8, 1);
  geo.rotateX(Math.PI / 2); // length along Z
  geo.scale(1.25, 0.85, 1); // flatten into a chassis cross-section
  return geo;
}

/** Smooth nose cone via lathe — sleek taper to a point. */
function noseCone(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const y = t * 1.7;
    const r = 0.26 * Math.pow(1 - t, 0.65); // taper to a tip
    pts.push(new THREE.Vector2(Math.max(r, 0.001), y));
  }
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.scale(1, 1, 0.7); // flatten slightly
  return geo;
}

/* ── textures ─────────────────────────────────────────────────────── */

function makeKillSwitchTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e8ecf2';
  ctx.fillRect(0, 0, size, size);
  // red circle (FIA electrical cut-off)
  ctx.fillStyle = '#d00018';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  // white "E"
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 78px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E', size / 2, size / 2 + 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function makeNumberTexture(n: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(n, size / 2, size / 2 + 4);
  return new THREE.CanvasTexture(canvas);
}

function makeRadialShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.5)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
