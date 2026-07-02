import { describe, it, expect } from 'vitest';
import { Rng } from '../src/core/rng';
import { SpawnDirector } from '../src/systems/SpawnDirector';
import { ELITE_CHANCE_START, ELITE_CHANCE_END } from '../src/data/enemies';
import { RUN_DURATION, TIMELINE } from '../src/data/waves';

function collect(d: SpawnDirector, from: number, seconds: number, dt = 0.05) {
  const out: { type: string; affixId: string | null }[] = [];
  for (let t = from; t < from + seconds; t += dt) {
    out.push(...d.update(t, dt, 0, 400));
  }
  return out;
}

describe('SpawnDirector', () => {
  it('phase 0 只出小火鸡，速率 ≈1.2/s', () => {
    const d = new SpawnDirector(new Rng('t1'));
    const reqs = collect(d, 0, 30);
    expect(reqs.length).toBeGreaterThanOrEqual(33); // 1.2*30=36，允许流量削减
    expect(reqs.length).toBeLessThanOrEqual(39);
    expect(reqs.every((r) => r.type === 'turkeySmall')).toBe(true);
  });

  it('时间线事件各触发一次（钟声/喘息/终 Boss）', () => {
    const d = new SpawnDirector(new Rng('t2'));
    const events: string[] = [];
    d.onEvent = (e) => events.push(`${e.kind}:${e.bossId ?? ''}`);
    for (let t = 0; t <= RUN_DURATION; t += 0.5) d.update(t, 0.5, 400, 400); // 满员也要发事件
    expect(events).toEqual([
      'bell:joanna', 'bell:dave', 'bell:giuseppe', 'breather:', 'boss:bigBoss',
    ]);
    expect(TIMELINE.length).toBe(5);
  });

  it('suppress 抑制刷怪到指定时刻', () => {
    const d = new SpawnDirector(new Rng('t3'));
    d.suppress(10);
    expect(collect(d, 0, 9.5).length).toBe(0);
    expect(collect(d, 10, 10).length).toBeGreaterThan(0);
  });

  it('倍率通道相乘（Boss -50% × 契约 +30%）', () => {
    const base = new SpawnDirector(new Rng('t4'));
    const modded = new SpawnDirector(new Rng('t4'));
    modded.setRateMult('boss', 0.5);
    modded.setRateMult('contract', 1.3);
    const a = collect(base, 0, 40).length;
    const b = collect(modded, 0, 40).length;
    expect(b / a).toBeGreaterThan(0.55);
    expect(b / a).toBeLessThan(0.75); // 0.5*1.3=0.65
  });

  it('词缀精英升格概率随时间线性（Task 18 调参后 1% → 2%）', () => {
    const d = new SpawnDirector(new Rng('t5'));
    expect(d.eliteChance(0)).toBeCloseTo(ELITE_CHANCE_START, 5);
    expect(d.eliteChance(RUN_DURATION)).toBeCloseTo(ELITE_CHANCE_END, 5);
    expect(d.eliteChance(RUN_DURATION / 2)).toBeCloseTo((ELITE_CHANCE_START + ELITE_CHANCE_END) / 2, 5);
  });

  it('后期精英占比显著高于前期（统计验证，定格时刻刷大样本）', () => {
    // 固定 tSec 反复喂 dt 积累生成债——同一时刻概率恒定，样本量 ~3000
    const sample = (tSec: number, seed: string) => {
      const d = new SpawnDirector(new Rng(seed));
      const reqs: { affixId: string | null }[] = [];
      for (let i = 0; i < 2500; i++) reqs.push(...d.update(tSec, 1, 0, 400));
      return reqs.filter((r) => r.affixId !== null).length / reqs.length;
    };
    const earlyElite = sample(30, 't6');
    const lateElite = sample(680, 't6'); // 11:30 清场（rate=0）之前的最后阶段
    expect(earlyElite).toBeLessThan(0.022); // 期望 ~1.1%
    expect(lateElite).toBeGreaterThan(0.014); // 期望 ~1.9%（Task 18 调参后精英率封顶 2%）
    expect(lateElite).toBeGreaterThan(earlyElite * 1.5);
  });

  it('海鸥不升格精英', () => {
    const d = new SpawnDirector(new Rng('t7'));
    const reqs = collect(d, 620, 40, 0.01).filter((r) => r.type === 'seagull');
    expect(reqs.length).toBeGreaterThan(5); // Task 18 调参后后期 rate 4.0 → 3.0
    expect(reqs.every((r) => r.affixId === null)).toBe(true);
  });

  it('街区敌种权重覆盖（Back Bay 海鸥 ×2）', () => {
    const plain = new SpawnDirector(new Rng('t8'));
    const backbay = new SpawnDirector(new Rng('t8'));
    backbay.setEnemyWeightMult({ seagull: 2 });
    const a = collect(plain, 300, 80, 0.01);
    const b = collect(backbay, 300, 80, 0.01);
    const ra = a.filter((r) => r.type === 'seagull').length / a.length;
    const rb = b.filter((r) => r.type === 'seagull').length / b.length;
    expect(rb).toBeGreaterThan(ra * 1.4);
  });

  it('同屏上限与 11:30 清场阶段不出怪', () => {
    const d = new SpawnDirector(new Rng('t9'));
    expect(d.update(100, 1, 400, 400).length).toBe(0); // 满员
    const d2 = new SpawnDirector(new Rng('t9'));
    for (let t = 0; t < 695; t += 1) d2.update(t, 0, 0, 400); // 快进不积债
    expect(collect(d2, 695, 20).length).toBe(0); // breather rate=0
  });
});
