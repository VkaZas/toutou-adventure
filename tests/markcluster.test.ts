import { describe, it, expect } from 'vitest';
import { MarkCluster } from '../src/systems/MarkCluster';

describe('MarkCluster', () => {
  it('assign groups hosts and re-assign moves membership', () => {
    const mc = new MarkCluster();
    const g1 = mc.assign([1, 2, 3], 0);
    expect(mc.groupOf(2)).toBe(g1);
    const g2 = mc.assign([3, 4], 1);
    expect(mc.groupOf(3)).toBe(g2);
    expect(mc.collectDetonations([1], 1.5)[0].memberIds.sort()).toEqual([1, 2]);
  });

  it('same-frame multi-hit on one group detonates once', () => {
    const mc = new MarkCluster();
    mc.assign([1, 2, 3, 4, 5], 0);
    const orders = mc.collectDetonations([1, 2, 3, 4, 5], 0.5);
    expect(orders).toHaveLength(1);
    expect(orders[0].memberIds).toHaveLength(5);
    // 冷却期内再次命中不引爆
    expect(mc.collectDetonations([2], 0.6)).toHaveLength(0);
    // 冷却过后可再引爆
    expect(mc.collectDetonations([2], 0.9)).toHaveLength(1);
  });

  it('cross-group hits produce one order per group', () => {
    const mc = new MarkCluster();
    mc.assign([1, 2], 0);
    mc.assign([3, 4], 0);
    const orders = mc.collectDetonations([1, 3], 0.5);
    expect(orders).toHaveLength(2);
  });

  it('expired marks neither detonate nor count as members', () => {
    const mc = new MarkCluster();
    mc.assign([1, 2], 0);
    expect(mc.collectDetonations([1], 8.5)).toHaveLength(0);
    expect(mc.isMarked(1, 8.5)).toBe(false);
  });

  it('release removes host from group (pool reuse safety)', () => {
    const mc = new MarkCluster();
    mc.assign([1, 2, 3], 0);
    mc.release(2);
    const orders = mc.collectDetonations([1], 0.5);
    expect(orders[0].memberIds.sort()).toEqual([1, 3]);
  });

  it('largestGroup picks the biggest living group', () => {
    const mc = new MarkCluster();
    mc.assign([1, 2], 0);
    const gBig = mc.assign([3, 4, 5], 0);
    expect(mc.largestGroup(1)!.groupId).toBe(gBig);
    mc.release(3);
    mc.release(4);
    mc.release(5);
    expect(mc.largestGroup(1)!.memberIds.sort()).toEqual([1, 2]);
  });

  it('stress: 250 hosts in 30 groups, full detonation sweep under 50ms', () => {
    const mc = new MarkCluster();
    let id = 1;
    for (let g = 0; g < 30; g++) {
      const ids = Array.from({ length: 8 + (g % 3) }, () => id++);
      mc.assign(ids, 0);
    }
    const allIds = Array.from({ length: id - 1 }, (_, i) => i + 1);
    const t0 = performance.now();
    const orders = mc.collectDetonations(allIds, 1);
    const elapsed = performance.now() - t0;
    expect(orders).toHaveLength(30);
    expect(elapsed).toBeLessThan(50);
  });
});
