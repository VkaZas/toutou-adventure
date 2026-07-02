import { describe, it, expect } from 'vitest';
import { LandmarkSystem } from '../src/systems/LandmarkSystem';
import { Rng } from '../src/core/rng';

const LIMITS = { fenway: 2, swanboat: 2, mit: 2, tstation: 3, quincy: 2, tjs: 3, dfci: 2, mailbox: 1 };

function sys(seed = 'lm'): LandmarkSystem {
  return new LandmarkSystem(LIMITS, new Rng(seed));
}

describe('LandmarkSystem', () => {
  it('reward landmarks exhaust after per-run limit', () => {
    const s = sys();
    expect(s.enter('a', 'mit').kind).toBe('reward');
    expect(s.enter('b', 'mit').kind).toBe('reward');
    expect(s.enter('c', 'mit').kind).toBe('exhausted');
    expect(s.remaining('mit')).toBe(0);
  });

  it('same landmark uid cannot be re-farmed (non-shop)', () => {
    const s = sys();
    expect(s.enter('x', 'fenway').kind).toBe('reward');
    expect(s.enter('x', 'fenway').kind).toBe('closed');
  });

  it('teashops are unlimited and revisitable', () => {
    const s = sys();
    for (let i = 0; i < 10; i++) {
      expect(s.enter('shop1', 'teashop').kind).toBe('teashop_open');
    }
  });

  it('boss lockdown closes everything', () => {
    const s = sys();
    s.setBossLockdown(true);
    expect(s.enter('a', 'teashop').kind).toBe('closed');
    expect(s.enter('b', 'mit').kind).toBe('closed');
    s.setBossLockdown(false);
    expect(s.enter('a', 'teashop').kind).toBe('teashop_open');
  });

  it('t-station delay is seeded-deterministic at ~15%', () => {
    const count = (seed: string) => {
      const s = new LandmarkSystem({ tstation: 999 }, new Rng(seed));
      let delays = 0;
      for (let i = 0; i < 200; i++) {
        const r = s.enter(`t${i}`, 'tstation');
        if (r.kind === 'event' && r.event === 'red_line_delay') delays++;
      }
      return delays;
    };
    expect(count('same')).toBe(count('same'));
    const n = count('rate');
    expect(n).toBeGreaterThan(10);
    expect(n).toBeLessThan(60);
  });

  it('teleport prefers nearest unvisited discovered landmark', () => {
    const s = sys();
    s.discover('far', 'teashop', 5000, 0);
    s.discover('near', 'mit', 100, 0);
    s.discover('self', 'tstation', 0, 0);
    const t = s.pickTeleportTarget(0, 0, 'self')!;
    expect(t.uid).toBe('near');
    // 访问过 near 后改选 far
    s.enter('near', 'mit');
    const t2 = s.pickTeleportTarget(0, 0, 'self')!;
    expect(t2.uid).toBe('far');
  });

  it('shiftOrigin moves discovered coordinates', () => {
    const s = sys();
    s.discover('a', 'teashop', 1000, 500);
    s.shiftOrigin(-512, -512);
    expect(s.discovered[0].x).toBe(488);
    expect(s.discovered[0].y).toBe(-12);
  });
});
