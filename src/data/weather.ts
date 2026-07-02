// 天气系统（spec §3.5）：开局掷一条（seeded）。第 2 次通关后解锁（首局信息降载，此前固定阴天）。
// exclusiveSpawns 为该天气专属生成物挂点（雪天占位椅/铲雪车等 v1.1 内容）。

export interface WeatherDef {
  id: string;
  nameZh: string;
  icon: string;
  desc: string;
  effects: {
    /** 刷怪倍率 */
    enemyRateMult?: number;
    /** 金币倍率 */
    goldMult?: number;
    /** 全场地面湿滑（敌我同减速；运动系冰面技能免疫） */
    globalSlippery?: boolean;
    /** 视野倍率 */
    visionMult?: number;
    /** 热饮 buff 时长加成 */
    hotDrinkDurPct?: number;
    /** 臭臭类时长倍率 */
    stinkDurMult?: number;
    /** 湿滑范围倍率 */
    slipperyRadiusMult?: number;
    /** 玩家移速修正 */
    moveSpeedPct?: number;
    /** 臭臭叠层速率倍率 */
    stinkStackRateMult?: number;
    /** 每 N 分钟重掷小天气（一日四季） */
    rerollMinutes?: number;
  };
  exclusiveSpawns: string[];
}

export const WEATHERS: WeatherDef[] = [
  {
    id: 'overcast', nameZh: '平平无奇的阴天', icon: 'wx_overcast',
    desc: '波士顿默认皮肤。没有修正，没有惊喜，很波士顿。',
    effects: {}, exclusiveSpawns: [],
  },
  {
    id: 'sunny', nameZh: '晴好', icon: 'wx_sunny',
    desc: '难得的好天气，怪也出来晒太阳：敌人 +15%、金币 +30%',
    effects: { enemyRateMult: 1.15, goldMult: 1.3 }, exclusiveSpawns: [],
  },
  {
    id: 'noreaster', nameZh: "Nor'easter 暴雪", icon: 'wx_noreaster',
    desc: '全场湿滑（敌我同减速，运动系冰面免疫）、视野缩小、热饮 buff 时长 +50%',
    effects: { globalSlippery: true, visionMult: 0.75, hotDrinkDurPct: 0.5 },
    exclusiveSpawns: ['spaceSaverChair', 'snowPlow'], // v1.1：占位椅/铲雪车
  },
  {
    id: 'rainy', nameZh: '雨天', icon: 'wx_rainy',
    desc: '雨水冲淡气味：臭臭类时长减半，但湿滑范围 +50%',
    effects: { stinkDurMult: 0.5, slipperyRadiusMult: 1.5 }, exclusiveSpawns: [],
  },
  {
    id: 'muggy', nameZh: '夏日湿热', icon: 'wx_muggy',
    desc: '黏糊糊的一天：移速 -10%，臭臭叠层加快',
    effects: { moveSpeedPct: -0.1, stinkStackRateMult: 1.5 }, exclusiveSpawns: [],
  },
  {
    id: 'fourSeasons', nameZh: '一日四季', icon: 'wx_fourSeasons',
    desc: '新英格兰特色：每 3 分钟重掷一次小天气，穿什么都不对',
    effects: { rerollMinutes: 3 }, exclusiveSpawns: [],
  },
];

export const WEATHER_BY_ID = new Map(WEATHERS.map((w) => [w.id, w]));

/** 天气解锁：第 2 次通关后（此前固定 overcast，首局信息降载 §3.5） */
export const WEATHER_UNLOCK_RUNS = 2;

// ─── 昼夜（§3.4）───
/** 12 分钟 = 下午到夜晚，色调渐变 */
export const DUSK_START_PCT = 0.6;
/** 冬季（暴雪天）天黑提前到局程 40%，视野光圈化；奶茶店灯牌黑暗中远距发光成为导航信标 */
export const WINTER_DUSK_START_PCT = 0.4;
