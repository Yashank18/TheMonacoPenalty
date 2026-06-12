/**
 * Pure pit-lane timing math. No imports, no DOM, no Three.js.
 *
 * F1 never reads speed from the car. Timing loops in the asphalt
 * timestamp the transponder at two points; the system divides a
 * *configured* distance by the measured time. The car, however,
 * physically covers the *real* distance — when the two differ,
 * every reported speed is wrong by exactly configured/real.
 */

export interface TimingInput {
  /** Actual ground speed of the car, km/h. */
  trueSpeedKmh: number;
  /** True shortest path between the two loops, metres. */
  realDistanceM: number;
  /** Distance the timing system believes separates the loops, metres. */
  configuredDistanceM: number;
  /** Pit lane speed limit, km/h. */
  limitKmh: number;
}

export type Verdict = 'OK' | 'PENALTY';

export interface TimingResult {
  /** Time the car physically takes between loop pings, seconds. */
  measuredTimeS: number;
  /** Speed the system reports: configuredDistance / measuredTime, km/h. */
  reportedSpeedKmh: number;
  /** Echo of the input, km/h. */
  trueSpeedKmh: number;
  /** reportedSpeedKmh - limitKmh; positive means flagged. */
  overBy: number;
  verdict: Verdict;
  /** configured / real — 1.0 means the system is honest. */
  errorRatio: number;
}

export function kmhToMs(kmh: number): number {
  return kmh / 3.6;
}

export function msToKmh(ms: number): number {
  return ms * 3.6;
}

/** FIA timing-screen style: one decimal place. */
export function formatKmh(v: number): string {
  return v.toFixed(1);
}

export function computeTiming(input: TimingInput): TimingResult {
  const { trueSpeedKmh, realDistanceM, configuredDistanceM, limitKmh } = input;
  if (trueSpeedKmh <= 0) throw new RangeError(`trueSpeedKmh must be > 0, got ${trueSpeedKmh}`);
  if (realDistanceM <= 0) throw new RangeError(`realDistanceM must be > 0, got ${realDistanceM}`);
  if (configuredDistanceM <= 0)
    throw new RangeError(`configuredDistanceM must be > 0, got ${configuredDistanceM}`);

  const measuredTimeS = realDistanceM / kmhToMs(trueSpeedKmh);
  const reportedSpeedKmh = msToKmh(configuredDistanceM / measuredTimeS);
  const overBy = reportedSpeedKmh - limitKmh;

  // Tolerance absorbs float noise so a car at exactly the limit is legal;
  // far below any physically meaningful margin (0.1 km/h flags are real).
  const EPSILON_KMH = 1e-9;

  return {
    measuredTimeS,
    reportedSpeedKmh,
    trueSpeedKmh,
    overBy,
    verdict: reportedSpeedKmh > limitKmh + EPSILON_KMH ? 'PENALTY' : 'OK',
    errorRatio: configuredDistanceM / realDistanceM,
  };
}
