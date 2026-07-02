import { describe, it, expect } from 'vitest';
import {
  WeaponSystem, arcTargets, chainTargets, selectNearest,
  PIPETTE_INTERVAL, PIPETTE_DAMAGE,
  type WeaponContext, type TargetRef, type FireOrder,
} from '../src/systems/WeaponSystem';
import {
  PetSystem, PET_ATTACK_CD, PET_BITE_DAMAGE, PET_FLUFF_DURATION,
  type PetContext,
} from '../src/systems/PetSystem';
import { MarkCluster } from '../src/systems/MarkCluster';
import { BLESSING_BY_ID } from '../src/data/blessings';
import { UPGRADE_BY_ID } from '../src/data/upgrades';
import type { BlessingInstance } from '../src/data/blessingTypes';

function inst(id: string, level = 1, rarity: 0 | 1 | 2 = 0): BlessingInstance {
  const def = BLESSING_BY_ID.get(id) ?? UPGRADE_BY_ID.get(id);
  if (!def) throw new Error(`no def ${id}`);
  return { def, level: Math.min(level, def.maxLevel), rarity };
}

function mkCtx(enemies: TargetRef[], over: Partial<WeaponContext> = {}): WeaponContext {
  return {
    now: 0,
    playerX: 0, playerY: 0,
    playerMoved: false, playerDashing: false,
    facingX: 1, facingY: 0,
    cooldownPct: 0,
    query: (x, y, r) => enemies.filter((t) => (t.x - x) ** 2 + (t.y - y) ** 2 <= r * r),
    all: () => enemies,
    ...over,
  };
}

const E = (id: number, x: number, y: number): TargetRef => ({ id, x, y });

describe('WeaponSystem — 默认武器移液枪', () => {
  it('选最近目标，0.75s 冷却', () => {
    const ws = new WeaponSystem();
    const enemies = [E(1, 300, 0), E(2, 100, 0)];
    const o1 = ws.update(mkCtx(enemies, { now: 0 }));
    const pip = o1.find((o) => o.kind === 'projectile');
    expect(pip).toBeDefined();
    if (pip?.kind === 'projectile') {
      expect(pip.weapon).toBe('pipette');
      expect(pip.target.id).toBe(2);
      expect(pip.damage).toBe(PIPETTE_DAMAGE);
    }
    // 冷却中不再开火
    expect(ws.update(mkCtx(enemies, { now: 0.3 })).length).toBe(0);
    // 冷却结束再开火
    const o2 = ws.update(mkCtx(enemies, { now: PIPETTE_INTERVAL + 0.01 }));
    expect(o2.some((o) => o.kind === 'projectile')).toBe(true);
  });

  it('无目标/超射程不开火不耗冷却', () => {
    const ws = new WeaponSystem();
    expect(ws.update(mkCtx([], { now: 0 })).length).toBe(0);
    expect(ws.update(mkCtx([E(1, 5000, 0)], { now: 0.1 })).length).toBe(0);
    // 目标进入射程立即开火（冷却未被空转消耗）
    expect(ws.update(mkCtx([E(1, 50, 0)], { now: 0.2 })).some((o) => o.kind === 'projectile')).toBe(true);
  });
});

describe('WeaponSystem — 测序扇形与标记链路', () => {
  it('arcTargets 只收集扇形范围内目标', () => {
    const all = [E(1, 100, 0), E(2, -100, 0), E(3, 200, 100), E(4, 0, 300), E(5, 100, 400)];
    const hits = arcTargets(all, 0, 0, 1, 0, 100, 260);
    expect(hits.map((t) => t.id)).toEqual([1, 3]);
  });

  it('scan_sequencing 返回 FireOrder{kind:scan, targets}，可直接喂 MarkCluster', () => {
    const ws = new WeaponSystem();
    ws.add(inst('scSeq'));
    const enemies = [E(1, 100, 0), E(2, -100, 0), E(3, 200, 100)];
    const orders = ws.update(mkCtx(enemies, { now: 0 }));
    const scan = orders.find((o): o is Extract<FireOrder, { kind: 'scan' }> => o.kind === 'scan')!;
    expect(scan.targets.map((t) => t.id)).toEqual([1, 3]);
    // 分群由 GameScene 调 MarkCluster
    const mc = new MarkCluster();
    mc.assign(scan.targets.map((t) => t.id), 0);
    expect(mc.largestGroup(0)!.memberIds.sort()).toEqual([1, 3]);
    // 冷却 3s
    expect(ws.update(mkCtx(enemies, { now: 1 })).some((o) => o.kind === 'scan')).toBe(false);
    expect(ws.update(mkCtx(enemies, { now: 3.1 })).some((o) => o.kind === 'scan')).toBe(true);
  });

  it('volcano 周期发令，目标群选择留给 GameScene（largestGroup）', () => {
    const ws = new WeaponSystem();
    ws.add(inst('volcanoPlot'));
    const o1 = ws.update(mkCtx([], { now: 0 }));
    const v = o1.find((o): o is Extract<FireOrder, { kind: 'volcano' }> => o.kind === 'volcano')!;
    expect(v.damage).toBe(16);
    expect(v.radius).toBe(90);
    expect(ws.update(mkCtx([], { now: 2 })).some((o) => o.kind === 'volcano')).toBe(false);
    expect(ws.update(mkCtx([], { now: 2.9 })).some((o) => o.kind === 'volcano')).toBe(true);
  });

  it('cluster_pull 周期发令带拉拽半径', () => {
    const ws = new WeaponSystem();
    ws.add(inst('clustering'));
    const o = ws.update(mkCtx([], { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'clusterPull' }> => x.kind === 'clusterPull',
    )!;
    expect(o.pullRadius).toBe(220);
  });
});

describe('WeaponSystem — 链击与升阶合并', () => {
  it('chain_for 复用 chainTargets：按跳跃顺序返回并施说教', () => {
    const ws = new WeaponSystem();
    ws.add(inst('forLoop'));
    const enemies = [E(1, 100, 0), E(2, 200, 0), E(3, 290, 0), E(4, 900, 0)]; // 4 超出 range
    const o = ws.update(mkCtx(enemies, { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'chain' }> => x.kind === 'chain',
    )!;
    expect(o.targets.map((t) => t.id)).toEqual([1, 2, 3]);
    expect(o.lecturedStacks).toBe(1);
  });

  it('while(true) 升阶：链击目标 +2（jumps 6）', () => {
    const ws = new WeaponSystem();
    ws.add(inst('forLoop'));
    ws.add(inst('forWhileTrue'));
    const enemies = [1, 2, 3, 4, 5, 6].map((i) => E(i, i * 50, 0)); // 全部在 range 300 内
    const o = ws.update(mkCtx(enemies, { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'chain' }> => x.kind === 'chain',
    )!;
    expect(o.targets.length).toBe(6);
  });

  it('递归调用升阶：链到末端后原路弹回', () => {
    const ws = new WeaponSystem();
    ws.add(inst('forLoop'));
    ws.add(inst('forRecursion'));
    const enemies = [E(1, 100, 0), E(2, 200, 0), E(3, 290, 0)];
    const o = ws.update(mkCtx(enemies, { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'chain' }> => x.kind === 'chain',
    )!;
    expect(o.targets.map((t) => t.id)).toEqual([1, 2, 3, 2, 1]);
  });

  it('黑天鹅升阶：半径 ×1.6、击退 ×2、伤害取升阶卡数值', () => {
    const ws = new WeaponSystem();
    ws.add(inst('ballet'));
    ws.add(inst('balletBlack'));
    const o = ws.update(mkCtx([], { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'sweep' }> => x.kind === 'sweep',
    )!;
    expect(o.radius).toBeCloseTo(192);
    expect(o.knockback).toBeCloseTo(280);
    expect(o.damage).toBe(40);
    expect(o.pull).toBe(false);
  });

  it('白天鹅升阶：吸附拉怪 + 每敌回血', () => {
    const ws = new WeaponSystem();
    ws.add(inst('ballet'));
    ws.add(inst('balletWhite'));
    const o = ws.update(mkCtx([], { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'sweep' }> => x.kind === 'sweep',
    )!;
    expect(o.pull).toBe(true);
    expect(o.healPerEnemy).toBe(1);
  });

  it('贴脸输出升阶：半径 ×0.6、伤害 ×2.2', () => {
    const ws = new WeaponSystem();
    ws.add(inst('lectureAura'));
    ws.add(inst('lecturePointBlank'));
    const o = ws.update(mkCtx([], { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'pulse' }> => x.kind === 'pulse',
    )!;
    expect(o.weapon).toBe('lecture');
    expect(o.radius).toBeCloseTo(78);
    expect(o.damage).toBeCloseTo(26.4);
  });

  it('升阶伤害继承基卡稀有度倍率（史诗基卡进化不降伤）', () => {
    const ws = new WeaponSystem();
    ws.add(inst('volcanoPlot', 3, 2)); // L3 史诗基卡：38 × 2.2 = 83.6
    ws.add(inst('volcanoTwoTail', 1, 2)); // 升阶卡（BlessingPool 出卡时继承稀有度）
    const o = ws.update(mkCtx([], { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'volcano' }> => x.kind === 'volcano',
    )!;
    // 升阶卡 rarityScale 为 FLAT，须用基卡 rarityScale 折算：38 × 2.2，而非裸 38
    expect(o.damage).toBeCloseTo(83.6);
    const baseDef = BLESSING_BY_ID.get('volcanoPlot')!;
    expect(o.damage).toBeGreaterThanOrEqual(baseDef.levelValues[2] * baseDef.rarityScale[2]);
  });

  it('生化地雷升阶：臭臭叠层 ×2；连环猫雷 split=3', () => {
    const ws = new WeaponSystem();
    ws.add(inst('pooMine'));
    ws.add(inst('mineBio'));
    const o = ws.update(mkCtx([], { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'mine' }> => x.kind === 'mine',
    )!;
    expect(o.stinkStacks).toBe(4);
    expect(o.split).toBe(1);

    const ws2 = new WeaponSystem();
    ws2.add(inst('pooMine'));
    ws2.add(inst('mineChain'));
    const o2 = ws2.update(mkCtx([], { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'mine' }> => x.kind === 'mine',
    )!;
    expect(o2.split).toBe(3);
  });
});

describe('WeaponSystem — 冷却型指令与持续型', () => {
  it('六个冷却型指令各按 interval 发令一次', () => {
    const ws = new WeaponSystem();
    for (const id of ['pigCharge', 'pigStomp', 'rootUp', 'humWave', 'howl', 'dantaDash']) {
      ws.add(inst(id));
    }
    const enemies = [E(1, 50, 0)];
    const kinds = ws.update(mkCtx(enemies, { now: 0 })).map((o) => o.kind);
    for (const k of ['pigCharge', 'nova', 'shove', 'wave', 'howl', 'dantaDash']) {
      expect(kinds).toContain(k);
    }
    // 全部进入冷却
    expect(ws.update(mkCtx(enemies, { now: 0.5 })).length).toBe(0); // 移液枪也在 CD
    // 足够久后全部再发
    const again = ws.update(mkCtx(enemies, { now: 10 })).map((o) => o.kind);
    for (const k of ['pigCharge', 'nova', 'shove', 'wave', 'howl', 'dantaDash']) {
      expect(again).toContain(k);
    }
  });

  it('hum_wave 需要目标：无敌人不发令不耗冷却', () => {
    const ws = new WeaponSystem();
    ws.add(inst('humWave'));
    expect(ws.update(mkCtx([], { now: 0 })).length).toBe(0);
    const o = ws.update(mkCtx([E(7, 80, 0)], { now: 0.1 })).find(
      (x): x is Extract<FireOrder, { kind: 'wave' }> => x.kind === 'wave',
    )!;
    expect(o.target.id).toBe(7);
    expect(o.pierce).toBe(8);
  });

  it('蛮荒冲撞升阶：伤害 ×1.6、韧性积累 ×2', () => {
    const ws = new WeaponSystem();
    ws.add(inst('pigCharge'));
    ws.add(inst('chargeWild'));
    const o = ws.update(mkCtx([], { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'pigCharge' }> => x.kind === 'pigCharge',
    )!;
    expect(o.damage).toBeCloseTo(57.6); // 36 × 1.6
    expect(o.postureAdd).toBe(40);
    expect(o.count).toBe(1);
  });

  it('cytof 多通道齐射', () => {
    const ws = new WeaponSystem();
    ws.add(inst('cytof'));
    const o = ws.update(mkCtx([], { now: 0 })).find(
      (x): x is Extract<FireOrder, { kind: 'volley' }> => x.kind === 'volley',
    )!;
    expect(o.channels).toBe(5);
    expect(o.speed).toBe(360);
  });

  it('orbit_bug 为持续型：不发令，实例与参数暴露给 GameScene', () => {
    const ws = new WeaponSystem();
    ws.add(inst('summonBug'));
    expect(ws.update(mkCtx([], { now: 0 })).length).toBe(0);
    expect(ws.has('summonBug')).toBe(true);
    const p = ws.paramsOf('summonBug')!;
    expect(p.count).toBe(2);
    expect(p.rotSpeed).toBe(2.2);
  });
});

describe('WeaponSystem — 尾迹类（移动/冲刺触发）', () => {
  it('dash_swim 只在冲刺时甩水痕，按 dropInterval 节流', () => {
    const ws = new WeaponSystem();
    ws.add(inst('freestyle'));
    // 移动但没冲刺 → 无水痕
    expect(ws.update(mkCtx([], { now: 0, playerMoved: true })).length).toBe(0);
    const o = ws.update(mkCtx([], { now: 0.1, playerDashing: true })).find(
      (x): x is Extract<FireOrder, { kind: 'trailDrop' }> => x.kind === 'trailDrop',
    )!;
    expect(o.trail).toBe('water');
    expect(o.life).toBe(2.0);
    expect(o.radius).toBe(26);
    expect(ws.update(mkCtx([], { now: 0.15, playerDashing: true })).length).toBe(0); // 0.08 节流
    expect(ws.update(mkCtx([], { now: 0.2, playerDashing: true })).length).toBe(1);
  });

  it('ice_trail 移动触发；蝶泳爆发加宽水痕并暴露 dashDamage', () => {
    const ws = new WeaponSystem();
    ws.add(inst('iceStep'));
    expect(ws.update(mkCtx([], { now: 0 })).length).toBe(0); // 静止不留冰
    const o = ws.update(mkCtx([], { now: 0.1, playerMoved: true })).find(
      (x): x is Extract<FireOrder, { kind: 'trailDrop' }> => x.kind === 'trailDrop',
    )!;
    expect(o.trail).toBe('ice');
    expect(o.life).toBe(2.5);

    const ws2 = new WeaponSystem();
    ws2.add(inst('freestyle'));
    ws2.add(inst('dashButterfly'));
    const w = ws2.update(mkCtx([], { now: 0, playerDashing: true })).find(
      (x): x is Extract<FireOrder, { kind: 'trailDrop' }> => x.kind === 'trailDrop',
    )!;
    expect(w.radius).toBeCloseTo(39); // 26 × 1.5
    expect(ws2.paramsOf('freestyle')!.dashDamage).toBe(20); // DashSystem/GameScene 读取
  });
});

describe('WeaponSystem — 工具函数', () => {
  it('selectNearest / chainTargets 行为沿用前作', () => {
    const all = [E(1, 100, 0), E(2, 30, 0), E(3, 500, 0)];
    expect(selectNearest(all, 0, 0)!.id).toBe(2);
    const chain = chainTargets(all, 0, 0, 3, 300, 160);
    expect(chain.map((t) => t.id)).toEqual([2, 1]); // 3 超出首跳 range
  });
});

describe('PetSystem — 小小猫状态机', () => {
  function pctx(over: Partial<PetContext> = {}): PetContext {
    return {
      now: 0, petX: 0, petY: 0, playerX: 0, playerY: 0,
      playerMoved: false, nearestEnemy: null, ...over,
    };
  }

  it('300px 内追最近敌，超出则回位', () => {
    const pet = new PetSystem();
    const near = pet.update(pctx({ nearestEnemy: E(1, 200, 0), petX: -50 }));
    expect(pet.state).toBe('seek');
    expect(near).toEqual({ kind: 'moveTo', x: 200, y: 0 });
    // 敌人离玩家 >300 → 不追，回玩家身边
    const far = pet.update(pctx({ nearestEnemy: E(1, 400, 0), petX: 100 }));
    expect(pet.state).toBe('return');
    expect(far).toEqual({ kind: 'moveTo', x: 0, y: 0 });
  });

  it('贴近敌人扑咬，0.9s 冷却低伤', () => {
    const pet = new PetSystem();
    const ctx = (now: number) => pctx({ now, nearestEnemy: E(1, 100, 0), petX: 100, petY: 10 });
    const bite = pet.update(ctx(0));
    expect(pet.state).toBe('attack');
    expect(bite.kind).toBe('attack');
    if (bite.kind === 'attack') expect(bite.damage).toBe(PET_BITE_DAMAGE);
    expect(pet.update(ctx(0.5)).kind).toBe('idle'); // 冷却中
    expect(pet.update(ctx(PET_ATTACK_CD + 0.01)).kind).toBe('attack');
  });

  it('贴身 <40px 且玩家静止才回血 tick', () => {
    const pet = new PetSystem();
    // 玩家在动 → 不回血
    expect(pet.update(pctx({ petX: 20, playerMoved: true })).kind).toBe('idle');
    // 静止 → 回血
    const heal = pet.update(pctx({ now: 0.1, petX: 20 }));
    expect(heal.kind).toBe('heal');
    if (heal.kind === 'heal') expect(heal.amount).toBe(1);
    // tick 间隔内不重复
    expect(pet.update(pctx({ now: 0.5, petX: 20 })).kind).toBe('idle');
    expect(pet.update(pctx({ now: 1.2, petX: 20 })).kind).toBe('heal');
    // 离太远 → 走回去
    expect(pet.update(pctx({ now: 3, petX: 90 })).kind).toBe('moveTo');
  });

  it('受击炸毛 3s：不攻击只回位，结束后恢复', () => {
    const pet = new PetSystem();
    pet.onHit(0);
    const during = pet.update(pctx({ now: 1, nearestEnemy: E(1, 100, 0), petX: 100 }));
    expect(pet.state).toBe('fluffed');
    expect(during.kind).toBe('moveTo');
    const after = pet.update(pctx({ now: PET_FLUFF_DURATION + 0.01, nearestEnemy: E(1, 100, 0), petX: 100 }));
    expect(after.kind).toBe('attack');
  });

  it('猫猫协力强化扑咬，鱼缸/羁绊放大回血', () => {
    const pet = new PetSystem();
    pet.setPower(0.3);
    pet.setHealMult(2);
    const bite = pet.update(pctx({ nearestEnemy: E(1, 30, 0), petX: 30 }));
    if (bite.kind === 'attack') expect(bite.damage).toBeCloseTo(PET_BITE_DAMAGE * 1.3);
    const heal = pet.update(pctx({ now: 5, petX: 10 }));
    if (heal.kind === 'heal') expect(heal.amount).toBe(2);
    expect([bite.kind, heal.kind]).toEqual(['attack', 'heal']);
  });
});
