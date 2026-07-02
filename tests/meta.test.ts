import { describe, it, expect } from 'vitest';
import { SaveStore, defaultSave, type SaveData } from '../src/meta/save';
import { StatTracker } from '../src/systems/StatTracker';
import { UnlockRegistry } from '../src/systems/UnlockRegistry';
import { BondSystem } from '../src/systems/BondSystem';
import { FurnitureSystem } from '../src/systems/FurnitureSystem';
import { settleRunRewards, hasBento, pigPityActive } from '../src/systems/Comfort';

class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('StatTracker', () => {
  it('inc 写入 unlockStats 并持久化', () => {
    const mem = new MemoryStorage();
    const tracker = new StatTracker(new SaveStore(mem));
    tracker.inc('dash_count', 3);
    tracker.inc('dash_count'); // 默认 n=1
    expect(tracker.get('dash_count')).toBe(4);
    // 新 store 从同一 storage 读回 → 已持久化
    const reloaded = new SaveStore(mem).load();
    expect(reloaded.unlockStats.dash_count).toBe(4);
  });

  it('跨局（跨实例）累计', () => {
    const mem = new MemoryStorage();
    new StatTracker(new SaveStore(mem)).inc('kills_total', 500);
    const second = new StatTracker(new SaveStore(mem));
    second.inc('kills_total', 500);
    expect(second.get('kills_total')).toBe(1000);
  });
});

describe('UnlockRegistry', () => {
  it('阈值达成返回新解锁并写 save.unlocked，只触发一次', () => {
    const reg = new UnlockRegistry();
    const save = defaultSave();
    save.unlockStats.perfect_dodges = 15; // u_tripleAxel 阈值 15
    const fresh = reg.check(save);
    expect(fresh.map((u) => u.id)).toContain('u_tripleAxel');
    expect(save.unlocked).toContain('u_tripleAxel');
    expect(reg.isUnlocked(save, 'u_tripleAxel')).toBe(true);
    // 再查不重复触发
    expect(reg.check(save).length).toBe(0);
  });

  it('跨局累计后才触发', () => {
    const reg = new UnlockRegistry();
    const save = defaultSave();
    save.unlockStats.dash_count = 60;
    expect(reg.check(save).map((u) => u.id)).not.toContain('u_ligament'); // 阈值 100
    save.unlockStats.dash_count = 105;
    expect(reg.check(save).map((u) => u.id)).toContain('u_ligament');
  });

  it('nearest 返回离完成最近的 2 条（按进度比例，排除已达成）', () => {
    const reg = new UnlockRegistry();
    const save = defaultSave();
    save.unlockStats.perfect_dodges = 15; // 达成
    save.unlockStats.dash_count = 90;     // 90/100
    save.unlockStats.tea_visits = 7;      // 7/10
    save.unlockStats.executes = 10;       // 10/100
    reg.check(save);
    const near = reg.nearest(save);
    expect(near.length).toBe(2);
    expect(near[0].def.id).toBe('u_ligament');
    expect(near[1].def.id).toBe('u_tigersugar');
    expect(near[0].progress).toBe(90);
  });
});

describe('BondSystem', () => {
  it('选卡喂点数：普通 +1 / 传奇 +3 / duo +2，写入 save.bonds', () => {
    const sys = new BondSystem();
    const save = defaultSave();
    const r = sys.settleRun(save, [
      { source: 'vkazas' },
      { source: 'danta', isLegendary: true },
      { source: 'boar', isDuo: true },
      { source: 'sport' },   // 无羁绊轨，忽略
      { source: 'generic' }, // 忽略
    ]);
    expect(r.gains.vkazas).toBe(1);
    expect(r.gains.danta).toBe(3);
    expect(r.gains.boar).toBe(2);
    expect(save.bonds.vkazas).toBe(1);
    expect(save.bonds.danta).toBe(3);
  });

  it('每轨每局封顶 +6', () => {
    const sys = new BondSystem();
    const save = defaultSave();
    const picks = Array(10).fill({ source: 'vkazas' as const });
    const r = sys.settleRun(save, picks);
    expect(r.gains.vkazas).toBe(6);
    expect(save.bonds.vkazas).toBe(6);
  });

  it('小小猫轨由 petKills/petHeals 计（同样封顶）', () => {
    const sys = new BondSystem();
    const save = defaultSave();
    const r = sys.settleRun(save, [], { petKills: 25, petHeals: 10 });
    expect(r.gains.kitten).toBe(4); // 25/10=2 + 10/5=2
    const r2 = sys.settleRun(save, [], { petKills: 200, petHeals: 100 });
    expect(r2.gains.kitten).toBe(6); // 封顶
  });

  it('跨局累计触及阈值时上报新等级（每级一次）', () => {
    const sys = new BondSystem();
    const save = defaultSave();
    save.bonds.vkazas = 7;
    const r = sys.settleRun(save, [{ source: 'vkazas' }]); // 7→8 触 Lv1（阈值 8）
    expect(r.newLevels.length).toBe(1);
    expect(r.newLevels[0].track).toBe('vkazas');
    expect(r.newLevels[0].level.level).toBe(1);
    // 再结算一次少量点数：不重复上报 Lv1
    const r2 = sys.settleRun(save, [{ source: 'vkazas' }]);
    expect(r2.newLevels.length).toBe(0);
  });

  it('Lv2 微被动按已达等级汇总', () => {
    const sys = new BondSystem();
    const save = defaultSave();
    save.bonds.danta = 20; // Lv2（阈值 20）
    save.bonds.vkazas = 8; // Lv1
    const p = sys.passives(save);
    expect(p.stinkDmgPct).toBe(0.05);
    expect(p.lectureRadiusPct).toBeUndefined();
  });
});

describe('FurnitureSystem', () => {
  it('购买扣金币并入 furniture；重复/钱不够拒绝', () => {
    const sys = new FurnitureSystem();
    const save = defaultSave();
    save.gold = 350;
    expect(sys.buy(save, 'tv')).toBe(true); // 300
    expect(save.gold).toBe(50);
    expect(save.furniture).toContain('tv');
    expect(sys.buy(save, 'tv')).toBe(false);   // 已购
    expect(sys.buy(save, 'sofa')).toBe(false); // 400 > 50
    expect(save.gold).toBe(50);
  });

  it('unlockable 家具需解锁矩阵达成后才可购买', () => {
    const sys = new FurnitureSystem();
    const save = defaultSave();
    save.gold = 9999;
    expect(sys.buy(save, 'fishTank')).toBe(false); // 未解锁 u_fishTank
    save.unlocked.push('u_fishTank');
    expect(sys.buy(save, 'fishTank')).toBe(true);
  });

  it('runStartMods 汇总数值 buff + 特殊钩子键列表', () => {
    const sys = new FurnitureSystem();
    const save = defaultSave();
    save.furniture = ['tv', 'sofa', 'bookshelf', 'fridge', 'medalWall'];
    const r = sys.runStartMods(save);
    expect(r.mods.startGold).toBe(60);
    expect(r.mods.startShield).toBe(20);
    expect(r.mods.dashCdPct).toBe(0.15);
    expect(r.hooks).toContain('firstRollScience');
    expect(r.hooks).toContain('startTakeoutTea');
    expect(r.hooks).not.toContain('startGold');
  });
});

describe('Comfort — 防挫败结算', () => {
  const run = (over: Partial<Parameters<typeof settleRunRewards>[1]> = {}) => ({
    goldEarned: 1000, won: true, date: '2026-07-02', newPigFound: false, ...over,
  });

  function saveOnDay(date = '2026-07-02'): SaveData {
    const s = defaultSave();
    s.daily.date = date; // 非每日首局
    return s;
  }

  it('带回 = 总获得 ×70%', () => {
    const save = saveOnDay();
    const r = settleRunRewards(save, run());
    expect(r.goldFinal).toBe(700);
    expect(save.gold).toBe(700);
  });

  it('败局加班费 +20%', () => {
    const save = saveOnDay();
    const r = settleRunRewards(save, run({ won: false }));
    expect(r.goldFinal).toBe(840); // 1000×0.7×1.2
    expect(r.comforts).toContain('overtime_pay');
  });

  it('每日首局早安头头 ×1.5，同日第二局无', () => {
    const save = defaultSave(); // daily.date 为空 → 首局
    const r1 = settleRunRewards(save, run());
    expect(r1.goldFinal).toBe(1050); // 1000×0.7×1.5
    expect(r1.comforts).toContain('morning_bonus');
    const r2 = settleRunRewards(save, run());
    expect(r2.goldFinal).toBe(700);
    expect(r2.comforts).not.toContain('morning_bonus');
  });

  it('连败 2 局标记下局爱心便当，通关清零', () => {
    const save = saveOnDay();
    settleRunRewards(save, run({ won: false }));
    expect(hasBento(save)).toBe(false);
    const r = settleRunRewards(save, run({ won: false }));
    expect(r.comforts).toContain('bento_next');
    expect(hasBento(save)).toBe(true);
    settleRunRewards(save, run({ won: true }));
    expect(save.streak.losses).toBe(0);
    expect(hasBento(save)).toBe(false);
  });

  it('猪玩具保底：5 局未掉新猪触发，掉新猪重置', () => {
    const save = saveOnDay();
    for (let i = 0; i < 4; i++) {
      settleRunRewards(save, run());
      expect(pigPityActive(save)).toBe(false);
    }
    const r = settleRunRewards(save, run());
    expect(save.streak.pigDrought).toBe(5);
    expect(pigPityActive(save)).toBe(true);
    expect(r.comforts).toContain('pig_pity');
    settleRunRewards(save, run({ newPigFound: true }));
    expect(save.streak.pigDrought).toBe(0);
    expect(pigPityActive(save)).toBe(false);
  });
});
