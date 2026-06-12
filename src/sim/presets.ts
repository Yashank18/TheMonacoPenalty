/**
 * Ground-truth figures from the FIA right-of-review evidence,
 * Monaco GP 2026 (Alpine / car 10, Pierre Gasly).
 *
 * Single source of truth — copy, story chapters, playground and
 * tests all read from here.
 */
export const MONACO = {
  /** Distance FOM configured between timing loops 1 and 2 at pit entry. */
  CONFIGURED_M: 26.92,
  /** Real shortest path between the loops, per the post-event laser scan. */
  REAL_M: 26.15,
  /** Monaco pit lane speed limit. */
  LIMIT_KMH: 60,
  /**
   * Representative true speed for the headline math beat:
   * 58.4 km/h over 26.15 m takes 1.612 s; the system computes
   * 26.92 / 1.612 ≈ 60.1 km/h → false positive.
   */
  GASLY_TRUE_KMH: 58.4,
  /** Penalty per in-race speeding flag. */
  PENALTY_SECONDS: 5,
} as const;

export const PLAYGROUND_RANGES = {
  trueSpeedKmh: { min: 50, max: 65, step: 0.1, initial: MONACO.GASLY_TRUE_KMH },
  configuredDistanceM: { min: 25.5, max: 28.0, step: 0.01, initial: MONACO.CONFIGURED_M },
} as const;
