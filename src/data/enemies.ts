import type { EnemyFlags } from '../systems/StatusManager';

// 日常之怪（spec §7.1）：5 敌种 + 6 词缀精英。Boss 定义另见 bosses.ts。
// Task 18 调参注：金币掉落走独立的 gold 字段（发布前审查：原先由 killEnemy 按 xp>=2
// 硬编码推导，改为数据字段），经验与金币经济解耦：xp 总量对齐升级曲线，
// 金币对齐 §9 的 40-60/分钟（balance.sim.test 经济护栏同步读取 gold）。
// 基础数值锚点沿用前作调优版；HP/ATK 随时间成长在 SpawnDirector 中按曲线缩放（§9）。

export interface EnemyDef {
  id: string;
  nameZh: string;
  hp: number;
  atk: number;
  speed: number;
  xp: number;
  /** 击杀基础掉落金币（词缀精英另有 +15 保底、goldChance 彩蛋在 killEnemy 叠加） */
  gold: number;
  radius: number;
  flags: EnemyFlags;
  sprite: string;
  /** 特殊行为键（GameScene/SpawnDirector 消费）：fan_knockback / stink_trail / ranged_tape / steal_gold */
  behavior?: string;
  /** 死亡时分裂（搬家箱蹦火鸡） */
  onDeathSpawn?: { id: string; count: number };
  /** 远程敌人的射击参数 */
  ranged?: { interval: number; projectileSpeed: number; range: number };
  goldChance: number;
  /** 击杀掉落倍率（海鸥吐赃款 +20%） */
  lootMult?: number;
}

export const ENEMIES: Record<string, EnemyDef> = {
  turkeySmall: {
    // 波士顿名物：横行霸道的野火鸡（快群）
    id: 'turkeySmall', nameZh: '小火鸡', hp: 10, atk: 6, speed: 100, xp: 1.4, gold: 1, radius: 10,
    flags: {}, sprite: 'turkeySmall', goldChance: 0.01,
  },
  turkeyBig: {
    // 肉盾，靠近时开屏把玩家扇开
    id: 'turkeyBig', nameZh: '大火鸡', hp: 55, atk: 12, speed: 40, xp: 1.9, gold: 1, radius: 18,
    flags: {}, sprite: 'turkeyBig', behavior: 'fan_knockback', goldChance: 0.03,
  },
  poopMan: {
    // 走过必留痕：尾迹持续施加臭臭
    id: 'poopMan', nameZh: '大便人', hp: 30, atk: 10, speed: 50, xp: 1.8, gold: 1, radius: 14,
    flags: {}, sprite: 'poopMan', behavior: 'stink_trail', goldChance: 0.03,
  },
  movingBox: {
    // 远程胶带枪；碎裂后蹦出两只小火鸡（波士顿 9 月搬家季恐怖故事）
    id: 'movingBox', nameZh: '搬家箱', hp: 45, atk: 12, speed: 30, xp: 1.9, gold: 1, radius: 16,
    flags: {}, sprite: 'movingBox', behavior: 'ranged_tape',
    ranged: { interval: 3.0, projectileSpeed: 140, range: 300 },
    onDeathSpawn: { id: 'turkeySmall', count: 2 }, goldChance: 0.03,
  },
  seagull: {
    // 俯冲叼走地上金币飞走；击杀吐赃款 +20%。Back Bay 权重高（§7.1）
    id: 'seagull', nameZh: '海鸥', hp: 12, atk: 4, speed: 130, xp: 1, gold: 1, radius: 11,
    flags: {}, sprite: 'seagull', behavior: 'steal_gold', goldChance: 0, lootMult: 1.2,
  },
};

// ─── 词缀精英（§7.1）：普通敌小概率升格，体型×1.4 + 词缀色 tint + 保底金币 + 猪玩具掉率×2 ───

export interface AffixDef {
  id: string;
  nameZh: string;
  emoji: string;
  tint: number;
  desc: string;
  hpMult?: number;
  speedMult?: number;
  /** 词缀行为键：split_on_death / explode_telegraph / stink_trail / first_hit_shield / gold_magnet */
  behavior?: string;
}

export const AFFIXES: AffixDef[] = [
  { id: 'giant', nameZh: '巨大', emoji: '🔴', tint: 0xff5252, desc: 'HP×4，死亡裂成 2 只小的', hpMult: 4, behavior: 'split_on_death' },
  { id: 'rampage', nameZh: '狂奔', emoji: '🟡', tint: 0xffee58, desc: '移速 ×1.8，刹不住车', speedMult: 1.8 },
  { id: 'volatile', nameZh: '自爆', emoji: '🟠', tint: 0xffab40, desc: '死前红圈预警后爆炸', behavior: 'explode_telegraph' },
  { id: 'stinky', nameZh: '臭臭尾迹', emoji: '🟢', tint: 0x9ccc65, desc: '一路留臭臭，走过寸草不生', behavior: 'stink_trail' },
  { id: 'shielded', nameZh: '成果护盾', emoji: '🔵', tint: 0x42a5f5, desc: '首次受击抵消，破盾后眩晕', behavior: 'first_hit_shield' },
  { id: 'magnetic', nameZh: '磁力', emoji: '🟣', tint: 0xab47bc, desc: '吸走附近金币，杀了全吐出来', behavior: 'gold_magnet' },
];

export const AFFIX_BY_ID = new Map(AFFIXES.map((a) => [a.id, a]));

/** 词缀精英通用参数（§7.1） */
export const ELITE_SIZE_MULT = 1.4;
export const ELITE_PIG_DROP_MULT = 2;
/** 升格概率 1% → 4% 随时间线性（SpawnDirector 消费） */
export const ELITE_CHANCE_START = 0.01;
export const ELITE_CHANCE_END = 0.02; // Task 18：精英保底 15 金对总收入影响大，4% → 2%

/** 敌人 HP 成长曲线：前 4:30 平缓，之后陡峭（§9 沿用前作调优版） */
export function hpScale(tSec: number): number {
  const early = Math.min(tSec, 270) / 90;
  let s = Math.pow(1.15, early);
  if (tSec > 270) s *= Math.pow(1.34, (tSec - 270) / 90);
  return s;
}

/** 敌人攻击成长：+7%/90s（§9 原 +8%，Task 18 实测中期接触伤害压垮休闲曲线，微调） */
export function atkScale(tSec: number): number {
  return Math.pow(1.07, tSec / 90);
}
