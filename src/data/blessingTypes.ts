import type { StatusId } from './statusDefs';
import type { DamageType } from '../systems/DamagePipeline';

export type TriggerType =
  | 'ON_HIT'
  | 'ON_KILL'
  | 'ON_CRIT'
  | 'ON_HURT'
  | 'ON_EXECUTE'
  | 'ON_STATUS_APPLIED'
  | 'ON_TIMER'
  | 'ON_ENEMY_HP_CHANGED'
  | 'ON_PERFECT_DODGE'
  | 'ON_COMBO_TIER'
  | 'ON_POSTURE_BREAK';

// 五大构筑来源（spec §5.1）：运动/科研=头头本人，其余为守护者
export type SourceId = 'sport' | 'science' | 'vkazas' | 'danta' | 'boar';
/** @deprecated 前作命名，仅为引擎测试兼容保留别名 */
export type GodId = SourceId;
export type BlessingKind = 'weapon' | 'modifier' | 'triggered';

export interface Condition {
  /** 目标须同时具有的全部状态 */
  targetHas?: StatusId[];
  /** 处决线：目标血量百分比低于该值（精英自动减半判定，noExecute 不适用由引擎另行拦截） */
  targetHpPctBelow?: number;
  /** 伤害来源类型（如超导要求 bolt） */
  sourceDamageType?: DamageType;
  /** 刚施加的状态（ON_STATUS_APPLIED 用） */
  appliedStatus?: StatusId;
  /** 目标至少具有的不同状态数 */
  minStatusCount?: number;
}

export type ActionDef =
  | { kind: 'damage'; baseMult?: number; damageType: DamageType }
  | {
      kind: 'aoe';
      radius: number;
      baseMult?: number;
      damageType: DamageType;
      applyStatus?: StatusId;
      stacks?: number;
    }
  | { kind: 'applyStatus'; status: StatusId; stacks: number }
  | { kind: 'spreadStatus'; status: StatusId; radius: number; stacks: number }
  | { kind: 'heal'; baseMult?: number }
  | { kind: 'execute'; fallback?: ActionDef }
  | { kind: 'custom'; key: string };

/** 玩家全局属性修正（modifier 类祝福汇总进 PlayerStats） */
export interface StatMods {
  atkPct?: number;
  critChance?: number;
  critMult?: number;
  cooldownPct?: number;
  moveSpeedPct?: number;
  pickupPct?: number;
  maxHpPct?: number;
  joltPreserve?: boolean;
  // ── 本作扩展（全部可选，向后兼容）──
  /** 冲刺充能上限 +N（韧带拉伸） */
  dashCharges?: number;
  /** 冲刺结束后的短暂移速加成 */
  dashSpeedPct?: number;
  /** 常驻护盾点数（买小裙子/新沙发共用通道） */
  shield?: number;
  /** 宠物（小小猫）强化百分比（猫猫协力） */
  petPowerPct?: number;
  /** 处决线绝对值加成（野猪之血） */
  executeLineAdd?: number;
  /** 奶茶 buff 时长百分比加成（冰镇奶茶） */
  teaBuffDurPct?: number;
  /** 金币获取百分比加成 */
  goldPct?: number;
}

/** 条件伤害乘区（modifier 类，进 DamagePipeline） */
export interface CondMult {
  when: { targetHas?: StatusId[]; perStatusCount?: boolean };
  mult: number; // perStatusCount 时表示每种状态的加成
}

export interface BlessingDef {
  id: string;
  god: SourceId | 'duo' | 'generic';
  /** 升阶卡：指向被进化的技能 id（3 级后二选一，spec §5.5） */
  upgradeOf?: string;
  /** 需解锁矩阵解锁后才进池（初始池=每来源 4 技） */
  unlockable?: boolean;
  /** 隐藏技能：解锁前不出现在任何列表/图鉴（防剧透 §8.8，如野猪仙女的真形） */
  hidden?: boolean;
  /** 猪护符被动（spec §5.9）：绝不进奖池，由佩戴系统（CharmSystem）处理 */
  charm?: boolean;
  kind: BlessingKind;
  nameZh: string;
  desc: string;
  icon: string;
  maxLevel: number;
  /** 每级主数值（伤害/治疗量等），长度 = maxLevel */
  levelValues: number[];
  /** 稀有度倍率 普通/稀有/史诗 */
  rarityScale: [number, number, number];
  legendary?: boolean;

  // triggered
  trigger?: TriggerType;
  condition?: Condition;
  /** 处决线随等级提升（如死亡低语），优先于 condition.targetHpPctBelow */
  conditionHpPctByLevel?: number[];
  actions?: ActionDef[];
  cooldown?: number;
  chance?: number;
  interval?: number; // ON_TIMER 专用

  // modifier
  statMods?: StatMods;
  condMult?: CondMult;

  // weapon
  weaponKey?: string; // WeaponSystem 中的实现键
  weaponParams?: Record<string, number>;

  // duo
  duoPair?: [SourceId, SourceId];
}

export interface BlessingInstance {
  def: BlessingDef;
  level: number; // 1..maxLevel
  rarity: 0 | 1 | 2;
}

export function magnitude(b: BlessingInstance): number {
  return b.def.levelValues[b.level - 1] * b.def.rarityScale[b.rarity];
}
