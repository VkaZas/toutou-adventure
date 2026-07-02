import { describe, it, expect, beforeEach } from 'vitest';
import { StatusManager, type StatusHost } from '../src/systems/StatusManager';

function makeHost(overrides: Partial<StatusHost> = {}): StatusHost {
  return {
    id: 1,
    flags: {},
    maxHp: 100,
    hp: 100,
    isElite: false,
    isBoss: false,
    ...overrides,
  };
}

describe('StatusManager', () => {
  let sm: StatusManager;
  let host: StatusHost;

  beforeEach(() => {
    sm = new StatusManager();
    host = makeHost();
  });

  it('caps wither at 5 stacks', () => {
    for (let i = 0; i < 8; i++) sm.apply(host, 'wither', 1, 0);
    expect(sm.stacks(host, 'wither')).toBe(5);
  });

  it('caps burn at 10 stacks', () => {
    sm.apply(host, 'burn', 20, 0);
    expect(sm.stacks(host, 'burn')).toBe(10);
  });

  it('jolt caps at 3 and consumeStack decrements', () => {
    sm.apply(host, 'jolt', 5, 0);
    expect(sm.stacks(host, 'jolt')).toBe(3);
    sm.consumeStack(host, 'jolt');
    expect(sm.stacks(host, 'jolt')).toBe(2);
    sm.consumeStack(host, 'jolt');
    sm.consumeStack(host, 'jolt');
    expect(sm.has(host, 'jolt')).toBe(false);
  });

  it('chill does not stack, apply refreshes duration', () => {
    sm.apply(host, 'chill', 1, 0);
    sm.apply(host, 'chill', 1, 2); // 刷新于 t=2, 持续 2.5 → 到 4.5
    expect(sm.stacks(host, 'chill')).toBe(1);
    sm.tick([host], 4.0, 0.016);
    expect(sm.has(host, 'chill')).toBe(true);
    sm.tick([host], 4.6, 0.016);
    expect(sm.has(host, 'chill')).toBe(false);
  });

  it('statuses expire after duration', () => {
    sm.apply(host, 'wither', 3, 0);
    sm.tick([host], 3.9, 0.016);
    expect(sm.has(host, 'wither')).toBe(true);
    sm.tick([host], 4.1, 0.016);
    expect(sm.has(host, 'wither')).toBe(false);
  });

  it('wither DoT: 0.8% maxHp per stack per second on normals', () => {
    sm.apply(host, 'wither', 5, 0);
    const dmg = sm.tick([host], 0.5, 1.0); // dt=1s
    expect(dmg).toHaveLength(1);
    expect(dmg[0].amount).toBeCloseTo(100 * 0.008 * 5, 5);
    expect(dmg[0].damageType).toBe('dot');
  });

  it('DoT capped for elites and bosses', () => {
    const elite = makeHost({ id: 2, isElite: true, maxHp: 5000 });
    sm.apply(elite, 'wither', 5, 0);
    const dmg = sm.tick([elite], 0.5, 1.0);
    // 5000*0.008*5=200/s，封顶 12/s
    expect(dmg[0].amount).toBeCloseTo(12, 5);
  });

  it('freezeImmune host ignores freeze but accepts chill', () => {
    const boss = makeHost({ id: 3, isBoss: true, flags: { freezeImmune: true } });
    sm.apply(boss, 'freeze', 1, 0);
    expect(sm.has(boss, 'freeze')).toBe(false);
    sm.apply(boss, 'chill', 1, 0);
    expect(sm.has(boss, 'chill')).toBe(true);
  });

  it('statusCount counts distinct statuses', () => {
    sm.apply(host, 'wither', 1, 0);
    sm.apply(host, 'burn', 2, 0);
    sm.apply(host, 'chill', 1, 0);
    expect(sm.statusCount(host)).toBe(3);
  });

  it('onApply fires for new applications', () => {
    const seen: string[] = [];
    sm.onApply = (_h, s) => seen.push(s);
    sm.apply(host, 'burn', 1, 0);
    sm.apply(host, 'burn', 1, 0.5);
    expect(seen).toEqual(['burn', 'burn']);
  });

  it('clear removes everything', () => {
    sm.apply(host, 'burn', 3, 0);
    sm.apply(host, 'jolt', 1, 0);
    sm.clear(host);
    expect(sm.statusCount(host)).toBe(0);
  });
});

describe('new statuses (toutou §5.2)', () => {
  it('marked is not consumed by crits and lasts 8s', async () => {
    const { StatusManager } = await import('../src/systems/StatusManager');
    const { DamagePipeline } = await import('../src/systems/DamagePipeline');
    const { Rng } = await import('../src/core/rng');
    const sm = new StatusManager();
    const dp = new DamagePipeline();
    const rng = new Rng('marked');
    const h = { id: 1, flags: {}, maxHp: 100, hp: 100, isElite: false, isBoss: false };
    sm.apply(h, 'marked', 1, 0);
    dp.resolve(h, { base: 10, atkPct: 0, critChance: 1, critMult: 2, damageType: 'melee', source: 'player', procDepth: 0 }, sm, rng);
    expect(sm.has(h, 'marked')).toBe(true);
    sm.tick([h], 7.9, 0.016);
    expect(sm.has(h, 'marked')).toBe(true);
    sm.tick([h], 8.1, 0.016);
    expect(sm.has(h, 'marked')).toBe(false);
  });

  it('lectured guarantees crit without consuming stacks', async () => {
    const { StatusManager } = await import('../src/systems/StatusManager');
    const { DamagePipeline } = await import('../src/systems/DamagePipeline');
    const { Rng } = await import('../src/core/rng');
    const sm = new StatusManager();
    const dp = new DamagePipeline();
    const rng = new Rng('lect');
    const h = { id: 2, flags: {}, maxHp: 100, hp: 100, isElite: false, isBoss: false };
    sm.apply(h, 'lectured', 1, 0);
    const r1 = dp.resolve(h, { base: 10, atkPct: 0, critChance: 0, critMult: 2, damageType: 'melee', source: 'player', procDepth: 0 }, sm, rng);
    const r2 = dp.resolve(h, { base: 10, atkPct: 0, critChance: 0, critMult: 2, damageType: 'melee', source: 'player', procDepth: 0 }, sm, rng);
    expect(r1.isCrit).toBe(true);
    expect(r2.isCrit).toBe(true);
    expect(sm.stacks(h, 'lectured')).toBe(1);
  });

  it('broken multiplies damage 1.5x and guarantees crit', async () => {
    const { StatusManager } = await import('../src/systems/StatusManager');
    const { DamagePipeline } = await import('../src/systems/DamagePipeline');
    const { Rng } = await import('../src/core/rng');
    const sm = new StatusManager();
    const dp = new DamagePipeline();
    const rng = new Rng('broken');
    const h = { id: 3, flags: {}, maxHp: 100, hp: 100, isElite: false, isBoss: false };
    sm.apply(h, 'broken', 1, 0);
    const r = dp.resolve(h, { base: 10, atkPct: 0, critChance: 0, critMult: 2, damageType: 'melee', source: 'player', procDepth: 0 }, sm, rng);
    expect(r.isCrit).toBe(true);
    expect(r.amount).toBeCloseTo(10 * 1.5 * 2);
  });
});
