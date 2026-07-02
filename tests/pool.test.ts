import { describe, it, expect } from 'vitest';
import { BlessingPool, type Offer } from '../src/systems/BlessingPool';
import { Rng } from '../src/core/rng';
import { BLESSINGS } from '../src/data/blessings';
import { CHARMS } from '../src/data/charms';
import type { SourceId } from '../src/data/blessingTypes';

function pool(seed = 'pool', unlocked: string[] = []): BlessingPool {
  return new BlessingPool(new Rng(seed), unlocked);
}

/** 反复 roll 直到出现满足条件的 offer（seeded 确定，找不到返回 null） */
function rollUntil(p: BlessingPool, pred: (o: Offer) => boolean, tries = 200): Offer | null {
  for (let i = 0; i < tries; i++) {
    const found = p.rollLevelUp().offers.find(pred);
    if (found) return found;
  }
  return null;
}

const REAL_SOURCES: SourceId[] = ['sport', 'science', 'vkazas', 'danta', 'boar'];

describe('BlessingPool — 混合出卡与结缘', () => {
  it('三选一可跨来源混合（同一轮出现 ≥2 个不同来源）', () => {
    const p = pool('mix');
    let mixed = false;
    for (let i = 0; i < 50 && !mixed; i++) {
      const sources = new Set(
        p.rollLevelUp().offers
          .map((o) => o.source)
          .filter((s): s is SourceId => REAL_SOURCES.includes(s as SourceId)),
      );
      if (sources.size >= 2) mixed = true;
    }
    expect(mixed).toBe(true);
  });

  it('未结缘来源的卡带 isNewSource 标记，结缘后消失', () => {
    const p = pool('newsrc');
    const fresh = rollUntil(p, (o) => o.source === 'sport');
    expect(fresh?.isNewSource).toBe(true);
    p.grant('ballet', 1); // 结缘运动系
    const after = rollUntil(p, (o) => o.source === 'sport');
    expect(after?.isNewSource).toBe(false);
  });

  it('满 3 结缘后只出已结缘来源 + 通用 + duo', () => {
    const p = pool('full3');
    p.grant('ballet', 1);
    p.grant('scSeq', 1);
    p.grant('forLoop', 1);
    expect(p.bondedSources).toEqual(['sport', 'science', 'vkazas']);
    const allowed = new Set(['sport', 'science', 'vkazas', 'generic', 'duo']);
    for (let i = 0; i < 50; i++) {
      for (const o of p.rollLevelUp().offers) {
        expect(allowed.has(o.source)).toBe(true);
      }
    }
  });

  it('第 4 槽契约后可结缘第 4 来源', () => {
    const p = pool('slot4');
    p.grant('ballet', 1);
    p.grant('scSeq', 1);
    p.grant('forLoop', 1);
    p.grantContractSlot();
    const fourth = rollUntil(p, (o) => o.source === 'danta' || o.source === 'boar');
    expect(fourth).not.toBeNull();
    expect(fourth!.isNewSource).toBe(true);
    p.take(fourth!);
    expect(p.bondedSources.length).toBe(4);
  });

  it('婉拒返回通用属性小卡，不消耗结缘位', () => {
    const p = pool('decline');
    p.grant('ballet', 1);
    const before = [...p.bondedSources];
    const o = p.decline();
    expect(o.blessing.id.startsWith('attr')).toBe(true);
    expect(o.source).toBe('generic');
    expect(p.bondedSources).toEqual(before);
    expect(p.owned.get(o.blessing.id)).toBe(1);
  });
});

describe('BlessingPool — 解锁与隐藏门控', () => {
  it('unlockable 技能未注入解锁时绝不进池', () => {
    const p = pool('locked');
    const lockedIds = new Set(BLESSINGS.filter((b) => b.unlockable).map((b) => b.id));
    for (let i = 0; i < 200; i++) {
      for (const o of p.rollLevelUp().offers) {
        expect(lockedIds.has(o.blessing.id)).toBe(false);
      }
    }
  });

  it('注入 unlockedIds 后解锁技能进池', () => {
    const p = pool('inject', ['ligament']);
    expect(rollUntil(p, (o) => o.blessing.id === 'ligament')).not.toBeNull();
  });

  it('隐藏技能解锁前不在池，解锁后可出现', () => {
    const locked = pool('hid1');
    for (let i = 0; i < 200; i++) {
      for (const o of locked.rollLevelUp().offers) {
        expect(o.blessing.id).not.toBe('boarTrueForm');
      }
    }
    const open = pool('hid2', ['boarTrueForm']);
    open.grant('pigCharge', 1); // 结缘野猪系提高命中率
    expect(rollUntil(open, (o) => o.blessing.id === 'boarTrueForm', 400)).not.toBeNull();
  });
});

describe('BlessingPool — 升阶保底通道', () => {
  it('技能满 3 级后下次 roll 必出两个升阶分支 + 第三张正常卡', () => {
    const p = pool('upg');
    p.grant('ballet', 3);
    const roll = p.rollLevelUp();
    const ids = roll.offers.map((o) => o.blessing.id);
    expect(ids).toContain('balletBlack');
    expect(ids).toContain('balletWhite');
    const branches = roll.offers.filter((o) => o.isUpgrade);
    expect(branches.length).toBe(2);
    const third = roll.offers.find((o) => !o.isUpgrade)!;
    expect(third.blessing.upgradeOf).toBeUndefined();
  });

  it('升阶二选一互斥：取黑天鹅后白天鹅永不再现', () => {
    const p = pool('excl');
    p.grant('ballet', 3);
    const roll = p.rollLevelUp();
    const black = roll.offers.find((o) => o.blessing.id === 'balletBlack')!;
    p.take(black);
    expect(p.owned.get('balletBlack')).toBe(1);
    for (let i = 0; i < 100; i++) {
      for (const o of p.rollLevelUp().offers) {
        expect(o.blessing.id).not.toBe('balletWhite');
        expect(o.blessing.id).not.toBe('balletBlack');
        expect(o.blessing.id).not.toBe('ballet'); // 满级基技能同时离池
      }
    }
  });

  it('升阶保底未取则持续保留，直至选走一支', () => {
    const p = pool('persist');
    p.grant('scSeq', 3);
    for (let i = 0; i < 3; i++) {
      const ids = p.rollLevelUp().offers.map((o) => o.blessing.id);
      expect(ids).toContain('seqWholeGenome');
      expect(ids).toContain('seqSpatial');
    }
  });
});

describe('BlessingPool — duo 保底与护符隔离', () => {
  it('双重祝福解锁后下次 roll 必含（沿用 duo pity）', () => {
    const p = pool('duo');
    p.grant('ballet', 1);
    p.grant('freestyle', 1); // sport ×2
    p.grant('forLoop', 1);
    p.grant('lectureAura', 1); // vkazas ×2 → 冰上芭蕾解锁
    const roll = p.rollLevelUp();
    const duo = roll.offers.find((o) => o.blessing.id === 'iceBallet');
    expect(duo).toBeDefined();
    expect(duo!.source).toBe('duo');
    p.take(duo!);
    for (let i = 0; i < 50; i++) {
      for (const o of p.rollLevelUp().offers) {
        expect(o.blessing.id).not.toBe('iceBallet'); // 已取走不再出
      }
    }
  });

  it('猪护符绝不进池（由佩戴系统处理）', () => {
    const p = pool('charm');
    const charmIds = new Set(CHARMS.map((c) => c.id));
    for (let i = 0; i < 100; i++) {
      for (const o of p.rollLevelUp().offers) {
        expect(charmIds.has(o.blessing.id)).toBe(false);
      }
    }
  });
});
