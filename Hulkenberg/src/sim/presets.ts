/**
 * Ground-truth figures for the 2026 Spanish Grand Prix (Circuit de
 * Catalunya, Barcelona) — Nico Hülkenberg's freak retirement.
 *
 * On lap 31 Liam Lawson ran wide at the exit of Turn 12 and put a wheel
 * into the gravel. There was NO contact between the cars. The launched
 * gravel peppered Hülkenberg's Audi and struck the fire-extinguisher /
 * ERS emergency cut-off ("kill switch") on the side of the chassis,
 * which tripped and shut the entire car down. He coasted to the pits and
 * retired — "a complete switch off and game over," in his words.
 *
 * Single source of truth — copy, story chapters, the playground and the
 * tests all read from here. Sources linked in the page footer.
 */
export const BARCELONA = {
  EVENT: '2026 Spanish Grand Prix',
  CIRCUIT: 'Circuit de Catalunya',
  DRIVER: 'N. HÜLKENBERG',
  CAR_NUMBER: 27,
  TEAM: 'Audi Revolut F1 Team',
  /** The other car — the unwitting trigger. */
  TRIGGER_DRIVER: 'L. LAWSON',
  /** Corner where Lawson ran wide and launched the gravel. */
  CORNER: 'Turn 12 exit',
  /** Lap on which the car shut down. */
  RETIREMENT_LAP: 31,
  /** There was no car-to-car contact — purely a flung stone. */
  CONTACT: false,
  /** Approximate hybrid (ERS) high-voltage bus the cut-off isolates. */
  ERS_VOLTAGE: 800,
} as const;

/**
 * The car's electrical/mechanical subsystems, in the order they fall
 * silent once the master cut-off trips. The cut-off opens the main
 * battery isolation relay, so everything downstream dies near-instantly;
 * the small per-system delays are only for the cascade animation.
 */
export interface PowerSystem {
  key: string;
  /** short label shown in the HUD */
  label: string;
  /** seconds after the switch trips that this system reads OFFLINE */
  dropAt: number;
  /** one-line note on what dying means for the car */
  note: string;
}

export const POWER_SYSTEMS: readonly PowerSystem[] = [
  { key: 'ers', label: 'ERS · HV BATTERY', dropAt: 0.04, note: 'High-voltage hybrid bus isolated' },
  { key: 'ice', label: 'ICE · ENGINE', dropAt: 0.18, note: 'Ignition + fuel cut — engine stops' },
  { key: 'ecu', label: 'ECU · CONTROL', dropAt: 0.30, note: 'Engine control unit loses power' },
  { key: 'hyd', label: 'HYDRAULICS', dropAt: 0.46, note: 'Power steering + shift pressure gone' },
  { key: 'bbw', label: 'BRAKE-BY-WIRE', dropAt: 0.58, note: 'Rear brake control reverts to fail-safe' },
  { key: 'tel', label: 'TELEMETRY', dropAt: 0.72, note: 'Dash + radio + data link dead' },
] as const;

export const PLAYGROUND = {
  /** how long the full shutdown cascade takes, seconds */
  cascadeSeconds: 0.9,
} as const;
