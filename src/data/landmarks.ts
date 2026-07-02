// 地标表（spec §3.3）：奖励型每局限次；Boss 战期间全部歇业（复用打烊视觉）。
// limitPerRun=Infinity 表示无限（奶茶店/Dunkin' 由全局购买 CD 管控）。
// effect.key 由 LandmarkSystem 消费。

export interface LandmarkDef {
  id: string;
  nameZh: string;
  freq: 'high' | 'mid' | 'low';
  /** 每局交互上限 */
  limitPerRun: number;
  desc: string;
  sprite: string;
  effect: { key: string; params?: Record<string, number> };
}

export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'teashop', nameZh: '奶茶店', freq: 'high', limitPerRun: Infinity,
    desc: '六大品牌轮番驻场，进店全局暂停（§4）', sprite: 'lm_teashop',
    effect: { key: 'teashop_open' },
  },
  {
    id: 'dunkin', nameZh: "Dunkin'", freq: 'mid', limitPerRun: Infinity,
    desc: '免费寒酸补给：冰美式或 munchkin，无选择权，附赠冷笑话', sprite: 'lm_dunkin',
    effect: { key: 'dunkin_supply', params: { cd: 90 } },
  },
  {
    id: 'mailbox', nameZh: '亮灯邮筒', freq: 'low', limitPerRun: 1,
    desc: 'vkazas 的信藏在这里（§8.4）；特殊日期必刷且发光', sprite: 'lm_mailbox',
    effect: { key: 'open_letter' },
  },
  {
    id: 'fenway', nameZh: 'Fenway 绿墙', freq: 'low', limitPerRun: 2,
    desc: '棒球雨 20 秒——全垒打打的都是怪', sprite: 'lm_fenway',
    effect: { key: 'baseball_rain', params: { durationSec: 20 } },
  },
  {
    id: 'swanBoat', nameZh: '天鹅船', freq: 'low', limitPerRun: 2,
    desc: '乘船 5 秒无敌 + 回血 25%，天鹅面无表情', sprite: 'lm_swanBoat',
    effect: { key: 'swan_ride', params: { invulnSec: 5, healPct: 0.25 } },
  },
  {
    id: 'mitDome', nameZh: 'MIT 圆顶', freq: 'low', limitPerRun: 2,
    desc: '免费知识！领取一张属性小卡', sprite: 'lm_mitDome',
    effect: { key: 'free_attr_card' },
  },
  {
    id: 'tStation', nameZh: 'T 站', freq: 'low', limitPerRun: 3,
    desc: '单键传送至最近的已打烊奶茶店/上一地标；15% 触发 Red Line Delay：被困 4 秒后收到 MBTA 式道歉补偿', sprite: 'lm_tStation',
    effect: { key: 'teleport', params: { delayChance: 0.15, trapSec: 4 } },
  },
  {
    id: 'quincyMarket', nameZh: 'Quincy Market', freq: 'low', limitPerRun: 2,
    desc: '金币圈 + 随机奶茶 buff 一杯（游客不会错过）', sprite: 'lm_quincy',
    effect: { key: 'gold_ring_plus_tea', params: { gold: 40 } },
  },
  {
    id: 'traderJoes', nameZh: "Trader Joe's", freq: 'low', limitPerRun: 3,
    desc: '花金币抽福袋（属性卡/金币/奶茶）；20% “断货”空手 + 店员真诚道歉', sprite: 'lm_traderJoes',
    effect: { key: 'lucky_bag', params: { cost: 60, soldOutChance: 0.2 } },
  },
  {
    id: 'dfci', nameZh: 'DFCI 大楼', freq: 'low', limitPerRun: 2,
    desc: '回老东家蹭一手数据：随机一件已持有科研技能 +1 级', sprite: 'lm_dfci',
    effect: { key: 'science_level_up' },
  },
];

export const LANDMARK_BY_ID = new Map(LANDMARKS.map((l) => [l.id, l]));

/** 地标密度目标：约 1/9 chunk（ChunkMap 校准用，§3 与 Task 4 测试对齐） */
export const LANDMARK_DENSITY = 1 / 9;
/** 奶茶店占地标比例 ~50%（ChunkMap 权重基准） */
export const TEASHOP_SHARE = 0.5;
