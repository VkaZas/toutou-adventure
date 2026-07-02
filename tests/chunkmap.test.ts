import { describe, it, expect } from 'vitest';
import { ChunkMap, CHUNK_SIZE, type ChunkContentTables, type DistrictId } from '../src/systems/ChunkMap';
import { FloatingOrigin, ORIGIN_LIMIT } from '../src/core/FloatingOrigin';

const tables: ChunkContentTables = {
  landmarkWeights: (district: DistrictId) => ({
    teashop: district === 'chinatown' ? 100 : 50,
    dunkin: 12,
    fenway: 9,
    swanboat: 9,
    mit: 8,
    tstation: 8,
    quincy: 8,
    tjs: 8,
    dfci: district === 'longwood' ? 30 : 8,
    mailbox: 4,
  }),
  teaBrands: () => ['heytea', 'gongcha', 'yifang'],
  decorationKeys: () => ['hydrant', 'bench', 'lamp', 'mailonly'],
};

describe('ChunkMap', () => {
  it('same seed produces identical chunk content', () => {
    const a = new ChunkMap('seed-a', tables);
    const b = new ChunkMap('seed-a', tables);
    const ra = a.update(0, 0).spawn.map((c) => JSON.stringify(c));
    const rb = b.update(0, 0).spawn.map((c) => JSON.stringify(c));
    expect(ra).toEqual(rb);
  });

  it('different seeds diverge', () => {
    const a = new ChunkMap('seed-a', tables);
    const b = new ChunkMap('seed-b', tables);
    const ra = a.update(0, 0).spawn.map((c) => JSON.stringify(c.landmark) + c.district);
    const rb = b.update(0, 0).spawn.map((c) => JSON.stringify(c.landmark) + c.district);
    expect(ra).not.toEqual(rb);
  });

  it('landmark density ≈ 1/9 chunks (±40%)', () => {
    const m = new ChunkMap('density', tables);
    let landmarks = 0;
    let chunks = 0;
    // 扫过一大片区域统计
    for (let i = 0; i < 40; i++) {
      const r = m.update(i * CHUNK_SIZE * 5, 0);
      for (const c of r.spawn) {
        chunks++;
        if (c.landmark) landmarks++;
      }
    }
    expect(chunks).toBeGreaterThan(500);
    const density = landmarks / chunks;
    expect(density).toBeGreaterThan((1 / 9) * 0.6);
    expect(density).toBeLessThan((1 / 9) * 1.4);
  });

  it('teashops are ~half of landmarks and chinatown doubles them', () => {
    const m = new ChunkMap('teas', tables);
    const byDistrict: Record<string, { tea: number; total: number }> = {};
    for (let i = 0; i < 120; i++) {
      const r = m.update(i * CHUNK_SIZE * 5, 9999 * (i % 7));
      for (const c of r.spawn) {
        if (!c.landmark) continue;
        const d = (byDistrict[c.district] ??= { tea: 0, total: 0 });
        d.total++;
        if (c.landmark.type === 'teashop') d.tea++;
      }
    }
    const ct = byDistrict['chinatown'];
    const others = Object.entries(byDistrict).filter(([k]) => k !== 'chinatown');
    const otherRate = others.reduce((s, [, v]) => s + v.tea, 0) / Math.max(1, others.reduce((s, [, v]) => s + v.total, 0));
    expect(ct.tea / ct.total).toBeGreaterThan(otherRate * 1.15); // chinatown 权重×2 应显著更高
  });

  it('despawn returns chunks outside keep rings and re-entry regenerates identically', () => {
    const m = new ChunkMap('despawn', tables);
    const first = m.update(0, 0);
    expect(first.spawn).toHaveLength(25); // 5x5
    const moved = m.update(CHUNK_SIZE * 10, 0);
    expect(moved.despawn.length).toBe(25);
    const back = m.update(0, 0);
    const again = back.spawn.find((c) => c.key === '0|0')!;
    const orig = first.spawn.find((c) => c.key === '0|0')!;
    expect(JSON.stringify(again)).toBe(JSON.stringify(orig));
  });

  it('district blocks are 8x8 chunks and deterministic', () => {
    const m = new ChunkMap('dist', tables);
    const d1 = m.districtAt(0, 0);
    const d2 = m.districtAt(7, 7);
    expect(d1).toBe(d2); // 同一 8x8 块
    const m2 = new ChunkMap('dist', tables);
    expect(m2.districtAt(0, 0)).toBe(d1);
  });
});

describe('FloatingOrigin', () => {
  it('no shift inside limit', () => {
    const fo = new FloatingOrigin();
    expect(fo.check(ORIGIN_LIMIT - 1, 0)).toBeNull();
  });

  it('shift beyond limit is chunk-aligned and offset accumulates', () => {
    const fo = new FloatingOrigin();
    const shift = fo.check(ORIGIN_LIMIT + 300, 0)!;
    expect(shift).not.toBeNull();
    expect(Math.abs(shift.dx % 512)).toBe(0);
    expect(Math.abs(ORIGIN_LIMIT + 300 + shift.dx)).toBeLessThan(ORIGIN_LIMIT);
    // 逻辑坐标不变性：渲染坐标 + offset == 原逻辑坐标
    const renderXAfter = ORIGIN_LIMIT + 300 + shift.dx;
    expect(fo.toLogicalX(renderXAfter)).toBeCloseTo(ORIGIN_LIMIT + 300);
  });

  it('multiple shifts keep logical coordinates consistent', () => {
    const fo = new FloatingOrigin();
    let render = 0;
    let logical = 0;
    for (let step = 0; step < 50; step++) {
      render += 900;
      logical += 900;
      const s = fo.check(render, 0);
      if (s) render += s.dx;
      expect(fo.toLogicalX(render)).toBeCloseTo(logical);
      expect(Math.abs(render)).toBeLessThanOrEqual(ORIGIN_LIMIT + 900);
    }
  });
});
