// 一个工作日的时间线（spec §2/§7）：12 分钟 = 720 秒，下午到夜晚。SpawnDirector 逐条消费。

export interface SpawnPhase {
  /** 生效起始秒 */
  t: number;
  /** 每秒生成数（基准，随时间微增由 director 处理） */
  rate: number;
  /** 敌种权重表（街区 enemyWeightMult 覆盖后生效） */
  weights: Record<string, number>;
}

export interface TimelineEvent {
  t: number;
  kind: 'bell' | 'breather' | 'boss';
  /** 钟声/终 Boss 对应的 Boss id（bosses.ts） */
  bossId?: string;
}

export const SPAWN_PHASES: SpawnPhase[] = [
  { t: 0, rate: 1.2, weights: { turkeySmall: 1 } },
  { t: 60, rate: 1.6, weights: { turkeySmall: 3, seagull: 0.5 } },
  { t: 120, rate: 2.0, weights: { turkeySmall: 3, turkeyBig: 1, seagull: 0.5 } },
  { t: 210, rate: 2.4, weights: { turkeySmall: 3, turkeyBig: 1.5, poopMan: 1, seagull: 0.5 } },
  { t: 300, rate: 2.6, weights: { turkeySmall: 2, turkeyBig: 2, poopMan: 1.5, seagull: 0.8 } },
  { t: 390, rate: 3.0, weights: { turkeySmall: 2, turkeyBig: 2, poopMan: 2, movingBox: 1, seagull: 0.8 } },
  { t: 480, rate: 2.8, weights: { turkeySmall: 3, turkeyBig: 2.5, poopMan: 2, movingBox: 1.5, seagull: 1 } },
  { t: 570, rate: 3.0, weights: { turkeySmall: 3, turkeyBig: 3, poopMan: 2.5, movingBox: 2, seagull: 1 } },
  { t: 630, rate: 3.1, weights: { turkeySmall: 2, turkeyBig: 3, poopMan: 3, movingBox: 2.5, seagull: 1 } },
  { t: 690, rate: 0, weights: {} }, // 11:30 喘息：清场、渐暗，等待终 Boss 锚定演出区（§7.2）
];

export const TIMELINE: TimelineEvent[] = [
  { t: 180, kind: 'bell', bossId: 'joanna' },    // 3:00
  { t: 360, kind: 'bell', bossId: 'dave' },      // 6:00
  { t: 540, kind: 'bell', bossId: 'giuseppe' },  // 9:00
  { t: 690, kind: 'breather' },                  // 11:30 喘息清场
  { t: 720, kind: 'boss', bossId: 'bigBoss' },   // 12:00 下班之战
];

/** 一局时长（秒）：12 分钟下班 */
export const RUN_DURATION = 720;
/** 同屏敌人硬上限（对象池尺寸） */
export const MAX_ENEMIES = 400;

/**
 * 升级曲线（§9）：一局约 16-19 级，比前作略快。
 * Task 18 实测调参：原 6+2.6L+0.75L² 在实测金币拾取率（风筝走位 ~50-65%）下只到 4-8 级，
 * 降到 5+2.2L+0.5L²（L17 累计 ≈1127 xp，与实测可收 xp 对齐）。
 */
export function xpForLevel(level: number): number {
  return 5 + 2.2 * level + 0.5 * level * level;
}
