// 状态黑板规则表（spec §5.2）
// 复用位：chill=湿滑 / burn=臭臭 / wither=野性标记（展示名在 UI 层映射）
// 新增位：marked=已标记（科研分群载体）/ lectured=被说教 / broken=破绽（破防产物）
export type StatusId = 'wither' | 'burn' | 'jolt' | 'chill' | 'freeze' | 'marked' | 'lectured' | 'broken';

export interface StatusDef {
  maxStacks: number;
  duration: number; // 秒；apply 时刷新
  /** 每层每秒对最大生命的百分比伤害（DoT 类才有） */
  dotPctPerStack?: number;
  /** 精英/Boss 的每秒 DoT 封顶（绝对值） */
  dotCapElite?: number;
  damageType?: 'dot';
}

export const STATUS_DEFS: Record<StatusId, StatusDef> = {
  wither: { maxStacks: 5, duration: 4, dotPctPerStack: 0.008, dotCapElite: 12, damageType: 'dot' },
  burn: { maxStacks: 10, duration: 3, dotPctPerStack: 0.005, dotCapElite: 12, damageType: 'dot' },
  jolt: { maxStacks: 3, duration: 4 },
  chill: { maxStacks: 1, duration: 2.5 },
  freeze: { maxStacks: 1, duration: 2 },
  // 已标记：分群数据在 MarkCluster 独立 Map；本状态只做"身上有标记"的可读位，暴击不消耗
  marked: { maxStacks: 1, duration: 8 },
  // 被说教：受击必暴，不消耗层数（与 jolt 的消耗语义区分）
  lectured: { maxStacks: 1, duration: 4 },
  // 破绽：破防产物，受伤×1.5 且必暴
  broken: { maxStacks: 1, duration: 4 },
};

/** 湿滑减速系数；Boss 减半（spec §5.2） */
export const CHILL_SLOW = 0.4;
export const CHILL_SLOW_BOSS = 0.2;

/** UI 层状态展示名 */
export const STATUS_NAMES: Partial<Record<StatusId, string>> = {
  wither: '野性标记',
  burn: '臭臭',
  chill: '湿滑',
  marked: '已标记',
  lectured: '被说教',
  broken: '破绽',
};

/** 破绽伤害乘区 */
export const BROKEN_MULT = 1.5;
