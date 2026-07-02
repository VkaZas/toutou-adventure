import type { SaveData } from '../../meta/save';
import type { BlessingInstance } from '../../data/blessingTypes';
import { SHOP_BY_ID } from '../../data/shop';

/** 面板汇总（每次构筑/奶茶/契约变动后重算一次，帧内只读） */
export interface PlayerStats {
  maxHp: number;
  atkPct: number;
  critChance: number;
  critMult: number;
  cooldownPct: number;
  moveSpeed: number;
  pickupRadius: number;
  armor: number;
  goldGain: number;
  revives: number;
  rerolls: number;
  /** 处决线：wither 目标 HP% 低于此值被处决（精英减半，noExecute 免疫） */
  executeLine: number;
  /** 受到伤害乘区（契约/奶茶/护符汇总，≥0） */
  damageTakenMult: number;
  /** 奶茶 buff 时长加成（冰镇奶茶 duo 等） */
  teaBuffDurPct: number;
  dashSpeedPct: number;
  petPowerPct: number;
}

/**
 * 临时修正通道（奶茶 buff / 契约 / 你笨 / 护符 / 天气汇总）：
 * 数值键与 StatMods 同名的做加法；damageTakenMult 做乘法。
 */
export type ExtraMods = Partial<{
  atkPct: number;
  critChance: number;
  critMult: number;
  cooldownPct: number;
  moveSpeedPct: number;
  pickupPct: number;
  maxHpPct: number;
  goldPct: number;
  allStatsPct: number;
  executeLineAdd: number;
  damageTakenMult: number;
  teaBuffDurPct: number;
}>;

const BASE_HP = 100;
const BASE_SPEED = 230;
const BASE_PICKUP = 130; // Task 18 实测调参：70 → 130（放风筝时金币遗留过多，升级节奏跟不上 §9 曲线）
const BASE_EXECUTE_LINE = 0.1;

/** 面板计算：网购永久层 + modifier 祝福层 + 临时层（奶茶/契约/你笨/天气） */
export function computeStats(
  save: SaveData,
  modifiers: BlessingInstance[],
  extras: ExtraMods[],
): PlayerStats {
  let maxHpFlat = BASE_HP;
  let maxHpPct = 0;
  let atkPct = 0;
  let critChance = 0.05;
  let critMult = 1.5;
  let cooldownPct = 0;
  let moveSpeedPct = 0;
  let pickupPct = 0;
  let goldPct = 0;
  let armor = 0;
  let revives = 0;
  let rerolls = 1;
  let executeLine = BASE_EXECUTE_LINE;
  let damageTakenMult = 1;
  let teaBuffDurPct = 0;
  let dashSpeedPct = 0;
  let petPowerPct = 0;

  // ── 网购永久层（shop.ts）──
  for (const [id, level] of Object.entries(save.shopLevels)) {
    if (level <= 0) continue;
    const item = SHOP_BY_ID.get(id);
    if (!item) continue;
    const v = item.values[Math.min(level, item.maxLevel) - 1];
    switch (id) {
      case 'maxHp': maxHpFlat += v; break;
      case 'atk': atkPct += v; break;
      case 'armor': armor += v; break;
      case 'goldGain': goldPct += v; break;
      case 'reroll': rerolls += v; break;
      case 'revive': revives += v; break;
    }
  }

  // ── modifier 祝福层 ──
  // 约定（数据表 §5.4）：statMods 声明形状；levelValues 为"主进阶键"的每级数值。
  // 主进阶键 = statMods 中数值等于 levelValues[0] 的第一个键（如 buyDress 的 maxHpPct、
  // ligament 的 dashSpeedPct）；其余键按 statMods 固定值生效（dashCharges/shield 由获取时处理）。
  for (const inst of modifiers) {
    const def = inst.def;
    const sm = def.statMods;
    if (!sm) continue;
    const v = def.levelValues[inst.level - 1] * def.rarityScale[inst.rarity];
    const entries = Object.entries(sm).filter(([, val]) => typeof val === 'number') as [string, number][];
    const primary = entries.find(([, val]) => val === def.levelValues[0])?.[0] ?? null;
    const read = (k: string, flat: number): number => (primary === k ? v : flat);
    if (sm.atkPct !== undefined) atkPct += read('atkPct', sm.atkPct);
    if (sm.critChance !== undefined) critChance += read('critChance', sm.critChance);
    if (sm.critMult !== undefined) critMult += read('critMult', sm.critMult);
    if (sm.cooldownPct !== undefined) cooldownPct += read('cooldownPct', sm.cooldownPct);
    if (sm.moveSpeedPct !== undefined) moveSpeedPct += read('moveSpeedPct', sm.moveSpeedPct);
    if (sm.pickupPct !== undefined) pickupPct += read('pickupPct', sm.pickupPct);
    if (sm.maxHpPct !== undefined) maxHpPct += read('maxHpPct', sm.maxHpPct);
    if (sm.goldPct !== undefined) goldPct += read('goldPct', sm.goldPct);
    if (sm.executeLineAdd !== undefined) executeLine += sm.executeLineAdd;
    if (sm.teaBuffDurPct !== undefined) teaBuffDurPct += read('teaBuffDurPct', sm.teaBuffDurPct);
    if (sm.dashSpeedPct !== undefined) dashSpeedPct += read('dashSpeedPct', sm.dashSpeedPct);
    if (sm.petPowerPct !== undefined) petPowerPct += read('petPowerPct', sm.petPowerPct);
  }

  // ── 临时层 ──
  for (const ex of extras) {
    atkPct += ex.atkPct ?? 0;
    critChance += ex.critChance ?? 0;
    critMult += ex.critMult ?? 0;
    cooldownPct += ex.cooldownPct ?? 0;
    moveSpeedPct += ex.moveSpeedPct ?? 0;
    pickupPct += ex.pickupPct ?? 0;
    maxHpPct += ex.maxHpPct ?? 0;
    goldPct += ex.goldPct ?? 0;
    executeLine += ex.executeLineAdd ?? 0;
    damageTakenMult *= ex.damageTakenMult ?? 1;
    teaBuffDurPct += ex.teaBuffDurPct ?? 0;
    const all = ex.allStatsPct ?? 0;
    if (all !== 0) {
      atkPct += all;
      critChance += all;
      cooldownPct += all;
      moveSpeedPct += all;
      maxHpPct += all;
      pickupPct += all;
    }
  }

  return {
    maxHp: Math.round(maxHpFlat * (1 + maxHpPct)),
    atkPct,
    critChance,
    critMult,
    cooldownPct: Math.min(0.6, cooldownPct),
    moveSpeed: BASE_SPEED * (1 + moveSpeedPct),
    pickupRadius: BASE_PICKUP * (1 + pickupPct),
    armor,
    goldGain: 1 + goldPct,
    revives,
    rerolls,
    executeLine: Math.min(0.3, executeLine),
    damageTakenMult: Math.max(0, damageTakenMult),
    teaBuffDurPct,
    dashSpeedPct,
    petPowerPct,
  };
}
