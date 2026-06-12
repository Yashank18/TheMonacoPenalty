import { describe, expect, test } from 'vitest';
import { computeTiming, formatKmh, kmhToMs } from './timing';
import { MONACO } from './presets';

describe('computeTiming — Monaco 2026 headline case', () => {
  const result = computeTiming({
    trueSpeedKmh: MONACO.GASLY_TRUE_KMH,
    realDistanceM: MONACO.REAL_M,
    configuredDistanceM: MONACO.CONFIGURED_M,
    limitKmh: MONACO.LIMIT_KMH,
  });

  test('car physically takes ~1.612 s over the real 26.15 m', () => {
    expect(result.measuredTimeS).toBeCloseTo(1.612, 3);
  });

  test('system reports ~60.1 km/h from the wrong 26.92 m distance', () => {
    expect(result.reportedSpeedKmh).toBeCloseTo(60.1, 1);
  });

  test('verdict is PENALTY despite the car being under the limit', () => {
    expect(result.trueSpeedKmh).toBeLessThan(MONACO.LIMIT_KMH);
    expect(result.verdict).toBe('PENALTY');
    expect(result.overBy).toBeGreaterThan(0);
  });

  test('error ratio is ~1.0294 (the ~3% inflation)', () => {
    expect(result.errorRatio).toBeCloseTo(1.0294, 3);
  });
});

describe('computeTiming — corrected distance (the review outcome)', () => {
  test('with the real 26.15 m configured, reported speed equals true speed → OK', () => {
    const result = computeTiming({
      trueSpeedKmh: MONACO.GASLY_TRUE_KMH,
      realDistanceM: MONACO.REAL_M,
      configuredDistanceM: MONACO.REAL_M,
      limitKmh: MONACO.LIMIT_KMH,
    });
    expect(result.reportedSpeedKmh).toBeCloseTo(MONACO.GASLY_TRUE_KMH, 6);
    expect(result.verdict).toBe('OK');
    expect(result.overBy).toBeLessThan(0);
  });
});

describe('computeTiming — verdict boundary', () => {
  const at = (trueSpeedKmh: number) =>
    computeTiming({
      trueSpeedKmh,
      realDistanceM: 26.15,
      configuredDistanceM: 26.15,
      limitKmh: 60,
    });

  test('reported exactly 60.0 is OK (limit is not exceeded)', () => {
    expect(at(60).verdict).toBe('OK');
  });

  test('reported 60.01 is PENALTY', () => {
    expect(at(60.01).verdict).toBe('PENALTY');
  });
});

describe('computeTiming — reproduces Gasly’s two real flags', () => {
  test('a car at ~58.38 true km/h gets reported as 60.1 (+0.1 flag)', () => {
    const r = computeTiming({
      trueSpeedKmh: 60.1 / (MONACO.CONFIGURED_M / MONACO.REAL_M),
      realDistanceM: MONACO.REAL_M,
      configuredDistanceM: MONACO.CONFIGURED_M,
      limitKmh: MONACO.LIMIT_KMH,
    });
    expect(r.reportedSpeedKmh).toBeCloseTo(60.1, 6);
    expect(r.verdict).toBe('PENALTY');
  });

  test('a car at ~58.67 true km/h gets reported as 60.4 (+0.4 flag)', () => {
    const r = computeTiming({
      trueSpeedKmh: 60.4 / (MONACO.CONFIGURED_M / MONACO.REAL_M),
      realDistanceM: MONACO.REAL_M,
      configuredDistanceM: MONACO.CONFIGURED_M,
      limitKmh: MONACO.LIMIT_KMH,
    });
    expect(r.reportedSpeedKmh).toBeCloseTo(60.4, 6);
    expect(r.verdict).toBe('PENALTY');
  });
});

describe('computeTiming — input guards', () => {
  test('throws on zero or negative true speed', () => {
    expect(() =>
      computeTiming({ trueSpeedKmh: 0, realDistanceM: 26.15, configuredDistanceM: 26.92, limitKmh: 60 }),
    ).toThrow();
    expect(() =>
      computeTiming({ trueSpeedKmh: -5, realDistanceM: 26.15, configuredDistanceM: 26.92, limitKmh: 60 }),
    ).toThrow();
  });

  test('throws on zero or negative distances', () => {
    expect(() =>
      computeTiming({ trueSpeedKmh: 58, realDistanceM: 0, configuredDistanceM: 26.92, limitKmh: 60 }),
    ).toThrow();
    expect(() =>
      computeTiming({ trueSpeedKmh: 58, realDistanceM: 26.15, configuredDistanceM: -1, limitKmh: 60 }),
    ).toThrow();
  });
});

describe('unit helpers', () => {
  test('kmhToMs converts 36 km/h to 10 m/s', () => {
    expect(kmhToMs(36)).toBeCloseTo(10, 9);
  });

  test('formatKmh renders one decimal, FIA style', () => {
    expect(formatKmh(60.12)).toBe('60.1');
    expect(formatKmh(58.4)).toBe('58.4');
    expect(formatKmh(59.95)).toBe('60.0');
    expect(formatKmh(60)).toBe('60.0');
  });
});

describe('presets — ground truth constants', () => {
  test('Monaco figures match the FIA review evidence', () => {
    expect(MONACO.CONFIGURED_M).toBe(26.92);
    expect(MONACO.REAL_M).toBe(26.15);
    expect(MONACO.LIMIT_KMH).toBe(60);
    expect(MONACO.CONFIGURED_M - MONACO.REAL_M).toBeCloseTo(0.77, 9);
  });
});
