import { describe, it, expect } from 'vitest';
import {
  systemsAt,
  powerFraction,
  isFullyDead,
  coastSpeed,
  coastDistance,
} from './killswitch';
import { POWER_SYSTEMS } from './presets';

describe('kill-switch shutdown model', () => {
  it('reports everything online before the switch trips', () => {
    const states = systemsAt(0);
    expect(states.every((s) => s.state === 'online')).toBe(true);
    expect(powerFraction(0)).toBe(0);
    expect(isFullyDead(0)).toBe(false);
  });

  it('drops systems in their configured order', () => {
    // sample just after the first system's drop time
    const first = POWER_SYSTEMS[0];
    const states = systemsAt(first.dropAt + 0.001);
    expect(states[0].state).toBe('offline');
    expect(states[states.length - 1].state).toBe('online');
  });

  it('is fully dead once past the last drop time', () => {
    const last = Math.max(...POWER_SYSTEMS.map((s) => s.dropAt));
    expect(isFullyDead(last + 0.001)).toBe(true);
    expect(powerFraction(last + 0.001)).toBe(1);
  });

  it('power fraction is monotonic over the cascade', () => {
    let prev = -1;
    for (let t = 0; t <= 1; t += 0.05) {
      const f = powerFraction(t);
      expect(f).toBeGreaterThanOrEqual(prev);
      prev = f;
    }
  });
});

describe('coast physics', () => {
  it('starts at the shutdown speed and decays toward zero', () => {
    const v0 = 70; // ~250 km/h
    expect(coastSpeed(v0, 0)).toBeCloseTo(v0, 5);
    expect(coastSpeed(v0, 100)).toBeLessThan(0.01);
  });

  it('distance is zero at t=0 and grows monotonically', () => {
    expect(coastDistance(70, 0)).toBeCloseTo(0, 5);
    expect(coastDistance(70, 2)).toBeGreaterThan(coastDistance(70, 1));
  });
});
