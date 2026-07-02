import { describe, expect, it } from 'vitest';
import type { SourceId } from '../src/data/blessingTypes';
import { SOURCES } from '../src/data/sources';
import { BLESSINGS, BLESSING_BY_ID } from '../src/data/blessings';
import { UPGRADES } from '../src/data/upgrades';
import { DUOS } from '../src/data/duos';
import { CONTRACTS } from '../src/data/contracts';
import { RELICS } from '../src/data/relics';
import { CHARMS } from '../src/data/charms';
import { ENEMIES, AFFIXES } from '../src/data/enemies';
import { BOSSES, BOSS_BY_ID } from '../src/data/bosses';
import { SPAWN_PHASES, TIMELINE, RUN_DURATION, xpForLevel } from '../src/data/waves';
import { TEA_SHOPS, TEA_SHOP_BY_ID } from '../src/data/teaMenus';
import { LANDMARKS } from '../src/data/landmarks';
import { DISTRICTS } from '../src/data/districts';
import { WEATHERS } from '../src/data/weather';
import { WORLD_EVENTS } from '../src/data/worldEvents';
import { FURNITURE, FURNITURE_BY_ID } from '../src/data/furniture';
import { UNLOCKS, STAT_KEYS } from '../src/data/unlocks';
import { BONDS, BOND_PER_RUN_CAP } from '../src/data/bonds';
import { CARD_PICK_LINES, QTE_LINES, DIALOGUE_PACK_BY_ID } from '../src/data/dialogue';
import { LETTERS, LETTER_BY_ID } from '../src/data/letters';
import { SHOP_ITEMS } from '../src/data/shop';
import { ORACLE_LINES, ORACLE_PRIORITY } from '../src/data/oracleLines';

const SOURCE_IDS: SourceId[] = ['sport', 'science', 'vkazas', 'danta', 'boar'];

/** 来源技能（非隐藏、非通用、非双重） */
const sourceSkills = BLESSINGS.filter((b) => b.god !== 'generic' && !b.hidden);

describe('sources', () => {
  it('五来源定义齐全且 id 匹配 SourceId', () => {
    expect(SOURCES.map((s) => s.id).sort()).toEqual([...SOURCE_IDS].sort());
  });
});

describe('blessings（spec §5.4）', () => {
  it('30 条来源技能：每来源恰 6 条（4 初始 + 2 解锁）', () => {
    expect(sourceSkills).toHaveLength(30);
    for (const src of SOURCE_IDS) {
      const skills = sourceSkills.filter((b) => b.god === src);
      expect(skills, src).toHaveLength(6);
      expect(skills.filter((b) => !b.unlockable), `${src} 初始`).toHaveLength(4);
      expect(skills.filter((b) => b.unlockable), `${src} 解锁`).toHaveLength(2);
    }
  });

  it('每来源恰 1 条传奇，且该传奇是 unlockable', () => {
    for (const src of SOURCE_IDS) {
      const legendaries = sourceSkills.filter((b) => b.god === src && b.legendary);
      expect(legendaries, src).toHaveLength(1);
      expect(legendaries[0].unlockable, `${src} 传奇需走解锁矩阵`).toBe(true);
    }
  });

  it('weapon 类技能必须有 weaponKey；levelValues 长度 = maxLevel', () => {
    for (const b of [...BLESSINGS, ...UPGRADES, ...DUOS]) {
      if (b.kind === 'weapon') expect(b.weaponKey, b.id).toBeTruthy();
      expect(b.levelValues, b.id).toHaveLength(b.maxLevel);
    }
  });

  it('“你笨”为 triggered 特例：custom 动作 key=niben，无引擎 trigger（选卡瞬间 QTE）', () => {
    const niben = BLESSING_BY_ID.get('niben')!;
    expect(niben.kind).toBe('triggered');
    expect(niben.trigger).toBeUndefined();
    expect(niben.actions).toEqual([{ kind: 'custom', key: 'niben' }]);
  });

  it('隐藏技能存在且不计入来源池（防剧透 §8.8）', () => {
    const hidden = BLESSINGS.filter((b) => b.hidden);
    expect(hidden.map((b) => b.id)).toEqual(['boarTrueForm']);
    expect(hidden[0].unlockable).toBe(true);
  });

  it('全卡池 id 唯一（blessings + upgrades + duos）', () => {
    const ids = [...BLESSINGS, ...UPGRADES, ...DUOS].map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('upgrades（spec §5.5）', () => {
  it('20 条升阶卡：upgradeOf 指向存在的技能且其 maxLevel=3', () => {
    expect(UPGRADES).toHaveLength(20);
    for (const u of UPGRADES) {
      const base = BLESSING_BY_ID.get(u.upgradeOf!);
      expect(base, `${u.id} 的 upgradeOf=${u.upgradeOf}`).toBeTruthy();
      expect(base!.maxLevel, `${u.upgradeOf} 需为满 3 级主力技能`).toBe(3);
      expect(base!.god, `${u.id} 升阶与基技能同来源`).toBe(u.god);
    }
  });

  it('每来源 2 条主力 × 2 分支（二选一互斥对）', () => {
    const byBase = new Map<string, number>();
    for (const u of UPGRADES) byBase.set(u.upgradeOf!, (byBase.get(u.upgradeOf!) ?? 0) + 1);
    expect(byBase.size).toBe(10);
    for (const [base, n] of byBase) expect(n, `${base} 的分支数`).toBe(2);
    for (const src of SOURCE_IDS) {
      const bases = new Set(UPGRADES.filter((u) => u.god === src).map((u) => u.upgradeOf));
      expect(bases.size, `${src} 主力技能数`).toBe(2);
    }
  });
});

describe('duos（spec §5.6）', () => {
  it('8 条双重祝福，duoPair 覆盖 5 来源中 8 个不同对', () => {
    expect(DUOS).toHaveLength(8);
    const pairKeys = new Set<string>();
    for (const d of DUOS) {
      expect(d.god).toBe('duo');
      const [a, b] = d.duoPair!;
      expect(SOURCE_IDS).toContain(a);
      expect(SOURCE_IDS).toContain(b);
      expect(a, `${d.id} 两来源需不同`).not.toBe(b);
      pairKeys.add([a, b].sort().join('+'));
    }
    expect(pairKeys.size).toBe(8);
  });
});

describe('contracts（spec §5.7）', () => {
  it('4 条契约均有代价与报酬（desc + 机器可读 mods）', () => {
    expect(CONTRACTS).toHaveLength(4);
    for (const c of CONTRACTS) {
      expect(c.cost.desc, c.id).toBeTruthy();
      expect(c.reward.desc, c.id).toBeTruthy();
      expect(Object.keys(c.cost.mods).length, `${c.id} 代价 mods`).toBeGreaterThan(0);
      expect(Object.keys(c.reward.mods).length, `${c.id} 报酬 mods`).toBeGreaterThan(0);
    }
  });
});

describe('relics & charms（spec §5.8/§5.9）', () => {
  it('遗物 10 件 = Boss 4 + 小物件 6；Boss 遗物挂钩有效 Boss', () => {
    expect(RELICS).toHaveLength(10);
    const bossRelics = RELICS.filter((r) => r.slot === 'boss');
    expect(bossRelics).toHaveLength(4);
    expect(RELICS.filter((r) => r.slot === 'trinket')).toHaveLength(6);
    for (const r of bossRelics) expect(BOSS_BY_ID.has(r.fromBoss!), r.id).toBe(true);
  });

  it('猪护符 12 只，id 唯一且均有被动', () => {
    expect(CHARMS).toHaveLength(12);
    expect(new Set(CHARMS.map((c) => c.id)).size).toBe(12);
    for (const c of CHARMS) expect(c.passive.key, c.id).toBeTruthy();
  });
});

describe('enemies & bosses（spec §7）', () => {
  it('5 敌种 + 6 词缀', () => {
    expect(Object.keys(ENEMIES)).toHaveLength(5);
    expect(AFFIXES).toHaveLength(6);
  });

  it('4 Boss：HP/钟点符合 §9，遗物必掉挂钩有效', () => {
    expect(BOSSES).toHaveLength(4);
    const byId = Object.fromEntries(BOSSES.map((b) => [b.id, b]));
    expect(byId.joanna.hp).toBe(3500);
    expect(byId.dave.hp).toBe(6000);
    // Task 18 实测调参：后期玩家 DPS 超线性上扬，古赛皮/老板 HP 上调保住 §9 的 40-90s 战斗时长
    expect(byId.giuseppe.hp).toBe(9500);
    expect(byId.bigBoss.hp).toBe(22000);
    expect(BOSSES.map((b) => b.bellTime)).toEqual([180, 360, 540, 720]);
    for (const b of BOSSES) {
      expect(RELICS.some((r) => r.id === b.relicId && r.fromBoss === b.id), b.id).toBe(true);
      expect(b.moves.length, b.id).toBeGreaterThanOrEqual(2);
      expect(b.postureMax, b.id).toBeGreaterThan(0);
    }
  });

  it('刷怪表引用有效敌种，时间线钟声挂钩有效 Boss', () => {
    for (const p of SPAWN_PHASES) {
      for (const id of Object.keys(p.weights)) expect(ENEMIES[id], `t=${p.t} 的 ${id}`).toBeTruthy();
    }
    for (let i = 1; i < SPAWN_PHASES.length; i++) {
      expect(SPAWN_PHASES[i].t).toBeGreaterThan(SPAWN_PHASES[i - 1].t);
    }
    const bells = TIMELINE.filter((e) => e.kind === 'bell' || e.kind === 'boss');
    expect(bells).toHaveLength(4);
    for (const e of bells) expect(BOSS_BY_ID.has(e.bossId!), `t=${e.t}`).toBe(true);
    expect(RUN_DURATION).toBe(720);
    expect(xpForLevel(1)).toBeGreaterThan(0);
  });
});

describe('teaMenus（spec §4/§9）', () => {
  it('7 店型（6 品牌 + Dunkin），品牌菜单价格 >0 且在 60-120 区间', () => {
    expect(TEA_SHOPS).toHaveLength(7);
    const brands = TEA_SHOPS.filter((s) => s.id !== 'dunkin');
    expect(brands).toHaveLength(6);
    for (const shop of brands) {
      for (const item of shop.menu) {
        expect(item.price, `${shop.id}/${item.id}`).toBeGreaterThan(0);
        expect(item.price, `${shop.id}/${item.id}`).toBeGreaterThanOrEqual(60);
        expect(item.price, `${shop.id}/${item.id}`).toBeLessThanOrEqual(120);
      }
      const sig = shop.menu.filter((i) => i.signature);
      expect(sig, `${shop.id} 招牌款`).toHaveLength(1);
      expect(sig[0].price, `${shop.id} 招牌价`).toBe(120);
    }
  });

  it("Dunkin' 为免费寒酸补给；恰 3 家品牌走解锁上架", () => {
    const dunkin = TEA_SHOP_BY_ID.get('dunkin')!;
    for (const item of dunkin.menu) expect(item.free, item.id).toBe(true);
    expect(TEA_SHOPS.filter((s) => s.unlockable)).toHaveLength(3);
  });
});

describe('landmarks & districts（spec §3.2/§3.3）', () => {
  it('10 地标均有 limitPerRun 字段（>0；无限=Infinity）', () => {
    expect(LANDMARKS).toHaveLength(10);
    for (const l of LANDMARKS) {
      expect(typeof l.limitPerRun, l.id).toBe('number');
      expect(l.limitPerRun, l.id).toBeGreaterThan(0);
    }
    const byId = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));
    expect(byId.teashop.limitPerRun).toBe(Infinity);
    expect(byId.mailbox.limitPerRun).toBe(1);
    expect(byId.tStation.limitPerRun).toBe(3);
  });

  it('4 街区：权重覆盖引用有效地标/敌种', () => {
    expect(DISTRICTS).toHaveLength(4);
    const landmarkIds = new Set(LANDMARKS.map((l) => l.id));
    for (const d of DISTRICTS) {
      for (const key of Object.keys(d.landmarkWeightMult)) expect(landmarkIds.has(key), `${d.id}/${key}`).toBe(true);
      for (const key of Object.keys(d.enemyWeightMult)) expect(ENEMIES[key], `${d.id}/${key}`).toBeTruthy();
    }
    expect(DISTRICTS.find((d) => d.id === 'chinatown')!.landmarkWeightMult.teashop).toBe(2);
  });
});

describe('weather & worldEvents（spec §3.4/§3.5）', () => {
  it('6 天气，id 唯一，暴雪带 exclusiveSpawns 挂点', () => {
    expect(WEATHERS).toHaveLength(6);
    expect(new Set(WEATHERS.map((w) => w.id)).size).toBe(6);
    expect(WEATHERS.find((w) => w.id === 'noreaster')!.exclusiveSpawns.length).toBeGreaterThan(0);
  });

  it('Storrowed! 启用且一局最多一次；v1.1 事件占位不启用', () => {
    const storrowed = WORLD_EVENTS.find((e) => e.id === 'storrowed')!;
    expect(storrowed.enabled).toBe(true);
    expect(storrowed.maxPerRun).toBe(1);
    expect(WORLD_EVENTS.filter((e) => e.enabled)).toHaveLength(1);
  });
});

describe('furniture & shop（spec §8.1）', () => {
  it('10 件家具价格 >0，3 件走解锁上架', () => {
    expect(FURNITURE).toHaveLength(10);
    for (const f of FURNITURE) expect(f.price, f.id).toBeGreaterThan(0);
    expect(FURNITURE.filter((f) => f.unlockable)).toHaveLength(3);
  });

  it('网购 6 项：每级价格递增且长度=maxLevel', () => {
    expect(SHOP_ITEMS).toHaveLength(6);
    for (const s of SHOP_ITEMS) {
      expect(s.costs, s.id).toHaveLength(s.maxLevel);
      expect(s.values, s.id).toHaveLength(s.maxLevel);
      for (let i = 1; i < s.costs.length; i++) expect(s.costs[i], s.id).toBeGreaterThan(s.costs[i - 1]);
    }
  });
});

describe('unlocks（spec §8.2）', () => {
  it('22 条解锁：statKey 属于统一枚举，阈值 >0，带提示文案', () => {
    expect(UNLOCKS).toHaveLength(22);
    for (const u of UNLOCKS) {
      expect(STAT_KEYS, `${u.id} 的 statKey=${u.statKey}`).toContain(u.statKey);
      expect(u.threshold, u.id).toBeGreaterThan(0);
      expect(u.hintText, u.id).toBeTruthy();
    }
    expect(new Set(UNLOCKS.map((u) => u.id)).size).toBe(22);
  });

  it('rewardId 按 rewardType 全部有效', () => {
    for (const u of UNLOCKS) {
      switch (u.rewardType) {
        case 'blessing': {
          const b = BLESSING_BY_ID.get(u.rewardId);
          expect(b, u.id).toBeTruthy();
          expect(b!.unlockable, `${u.id} 奖励技能需为 unlockable`).toBe(true);
          break;
        }
        case 'attrCard': {
          const b = BLESSING_BY_ID.get(u.rewardId);
          expect(b, u.id).toBeTruthy();
          expect(b!.god, u.id).toBe('generic');
          expect(b!.unlockable, u.id).toBe(true);
          break;
        }
        case 'landmark':
          expect(TEA_SHOP_BY_ID.get(u.rewardId)?.unlockable, u.id).toBe(true);
          break;
        case 'furniture':
          expect(FURNITURE_BY_ID.get(u.rewardId)?.unlockable, u.id).toBe(true);
          break;
        case 'dialogue':
          expect(DIALOGUE_PACK_BY_ID.has(u.rewardId), u.id).toBe(true);
          break;
        case 'hidden':
          expect(
            BLESSING_BY_ID.get(u.rewardId)?.hidden === true || LETTER_BY_ID.get(u.rewardId)?.finalGate === true,
            u.id,
          ).toBe(true);
          break;
      }
    }
    // 每来源的 2 条 unlockable 技能都有对应解锁条
    const blessingRewards = new Set(UNLOCKS.filter((u) => u.rewardType === 'blessing').map((u) => u.rewardId));
    for (const b of sourceSkills.filter((s) => s.unlockable)) {
      expect(blessingRewards.has(b.id), `${b.id} 缺解锁条`).toBe(true);
    }
  });
});

describe('bonds（spec §8.3）', () => {
  it('4 轨 × 3 级，阈值严格递增，单局封顶常量就位', () => {
    expect(BONDS).toHaveLength(4);
    expect(BONDS.map((b) => b.id).sort()).toEqual(['boar', 'danta', 'kitten', 'vkazas']);
    for (const b of BONDS) {
      expect(b.thresholds, b.id).toHaveLength(3);
      expect(b.thresholds[1], b.id).toBeGreaterThan(b.thresholds[0]);
      expect(b.thresholds[2], b.id).toBeGreaterThan(b.thresholds[1]);
      expect(b.levels.map((l) => l.level), b.id).toEqual([1, 2, 3]);
      expect(b.levels[0].rewardType, b.id).toBe('portrait');
      expect(b.levels[1].passive?.key, b.id).toBeTruthy();
      expect(b.levels[2].rewardType, b.id).toBe('letter');
    }
    expect(BOND_PER_RUN_CAP).toBe(6);
    // Lv1 台词包 id 在台词表中存在
    for (const b of BONDS) expect(DIALOGUE_PACK_BY_ID.has(b.levels[0].rewardId), b.id).toBe(true);
  });
});

describe('dialogue & letters（spec §8.4/§8.5）', () => {
  it('每来源 ≥8 句选卡台词 + QTE 台词齐全', () => {
    for (const src of SOURCE_IDS) {
      expect(CARD_PICK_LINES[src].length, src).toBeGreaterThanOrEqual(8);
    }
    expect(QTE_LINES.windup.length).toBeGreaterThan(0);
    expect(QTE_LINES.success.length).toBeGreaterThan(0);
    expect(QTE_LINES.miss.length).toBeGreaterThan(0);
  });

  it('信件：3 封常规信 + 2 个日期信槽（休眠或有效 MM-DD）+ 终信；正文不得泄漏占位标注', () => {
    const plain = LETTERS.filter((l) => !l.dateLock && !l.finalGate);
    expect(plain.length).toBeGreaterThanOrEqual(3);
    const dated = LETTERS.filter((l) => l.dateLock);
    expect(dated).toHaveLength(2);
    for (const l of dated) expect(l.dateLock, l.id).toMatch(/^\d{2}-\d{2}$/); // '00-00'=休眠哨兵
    expect(LETTERS.filter((l) => l.finalGate)).toHaveLength(1);
    for (const l of LETTERS) {
      // 玩家可见正文绝不允许出现占位/开发标注（发布阻断项）
      expect(l.body, l.id).not.toContain('占位');
      expect(l.body, l.id).not.toContain('待 vkazas');
      expect(l.body.length, l.id).toBeGreaterThan(20);
    }
  });
});

describe('oracleLines', () => {
  it('五来源都有实况台词，优先级表覆盖全部事件', () => {
    for (const src of SOURCE_IDS) {
      const events = Object.values(ORACLE_LINES[src]);
      expect(events.length, src).toBeGreaterThanOrEqual(4);
      for (const lines of events) expect(lines!.length).toBeGreaterThan(0);
    }
    for (const [event, prio] of Object.entries(ORACLE_PRIORITY)) {
      expect(prio, event).toBeGreaterThan(0);
    }
  });
});
