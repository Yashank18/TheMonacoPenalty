import { POWER_SYSTEMS, type PowerSystem } from './presets';

/**
 * Pure model of what the emergency cut-off ("kill switch") does to the
 * car once a flung stone trips it. Zero imports beyond the data table,
 * fully deterministic, unit-tested — the visuals read from this, never
 * the other way round.
 *
 * The switch opens the main battery isolation relay. Electrically the car
 * is dead at once; we expose a tiny staggered cascade purely so the HUD
 * and 3D shutdown can animate a believable "lights going out" sequence.
 */

export type SystemState = 'online' | 'offline';

export interface SystemStatus {
  system: PowerSystem;
  state: SystemState;
}

/** State of every subsystem `t` seconds after the switch trips. */
export function systemsAt(t: number): SystemStatus[] {
  return POWER_SYSTEMS.map((system) => ({
    system,
    state: t >= system.dropAt ? 'offline' : 'online',
  }));
}

/** 0 → all systems live, 1 → all systems dead. Drives emissive fade. */
export function powerFraction(t: number): number {
  const offline = POWER_SYSTEMS.filter((s) => t >= s.dropAt).length;
  return offline / POWER_SYSTEMS.length;
}

/** True once nothing is left running — the car is fully dead. */
export function isFullyDead(t: number): boolean {
  return POWER_SYSTEMS.every((s) => t >= s.dropAt);
}

/**
 * A car that loses all drive coasts: no engine, no ERS deployment, just
 * drag + rolling resistance bleeding speed. Simple exponential decay is
 * plenty for the visual — it captures "rolls a long way, then stops."
 *
 * @param v0      speed at the instant of shutdown, m/s
 * @param t       seconds since shutdown
 * @param tau     coast time-constant (bigger = rolls further)
 */
export function coastSpeed(v0: number, t: number, tau = 9): number {
  return v0 * Math.exp(-t / tau);
}

/** Distance coasted after `t` seconds from speed `v0` (integral of the above). */
export function coastDistance(v0: number, t: number, tau = 9): number {
  return v0 * tau * (1 - Math.exp(-t / tau));
}
