// 羁绊（spec §8.3）：4 轨 × 3 级。选卡喂点数（每局每轨上限 +6）。
// Lv1=大立绘+台词包 A；Lv2=微被动（≤5% 等效）；Lv3=该角色写给头头的一封信（家中出现角落摆件）。

export type BondTrackId = 'vkazas' | 'danta' | 'boar' | 'kitten';

export interface BondLevel {
  level: 1 | 2 | 3;
  rewardType: 'portrait' | 'passive' | 'letter';
  rewardId: string;
  rewardDesc: string;
  /** Lv2 微被动的机器可读修正（≤5% 等效） */
  passive?: { key: string; value: number };
}

export interface BondDef {
  id: BondTrackId;
  nameZh: string;
  /** 各级所需累计点数（严格递增） */
  thresholds: [number, number, number];
  levels: BondLevel[];
  /** 家中角落摆件（Lv3 解锁） */
  homeProp: string;
}

export const BONDS: BondDef[] = [
  {
    id: 'vkazas', nameZh: 'vkazas', thresholds: [8, 20, 40], homeProp: 'prop_keyboard',
    levels: [
      { level: 1, rewardType: 'portrait', rewardId: 'vkazas_a', rewardDesc: '大立绘 + 台词包 A（说教含量提升）' },
      {
        level: 2, rewardType: 'passive', rewardId: 'bp_vkazas', rewardDesc: '说教光环半径 +5%',
        passive: { key: 'lectureRadiusPct', value: 0.05 },
      },
      { level: 3, rewardType: 'letter', rewardId: 'bondLetterVkazas', rewardDesc: 'vkazas 写给头头的一封信（家中出现机械键盘摆件）' },
    ],
  },
  {
    id: 'danta', nameZh: '蛋挞', thresholds: [8, 20, 40], homeProp: 'prop_furball',
    levels: [
      { level: 1, rewardType: 'portrait', rewardId: 'danta_a', rewardDesc: '大立绘 + 台词包 A（高冷含量不变）' },
      {
        level: 2, rewardType: 'passive', rewardId: 'bp_danta', rewardDesc: '臭臭伤害 +5%',
        passive: { key: 'stinkDmgPct', value: 0.05 },
      },
      { level: 3, rewardType: 'letter', rewardId: 'bondLetterDanta', rewardDesc: '蛋挞的信（代笔：vkazas；家中出现毛球摆件）' },
    ],
  },
  {
    id: 'boar', nameZh: '野猪仙女', thresholds: [8, 20, 40], homeProp: 'prop_acorn',
    levels: [
      { level: 1, rewardType: 'portrait', rewardId: 'boar_a', rewardDesc: '大立绘 + 台词包 A（哼哼频率提升）' },
      {
        level: 2, rewardType: 'passive', rewardId: 'bp_boar', rewardDesc: '处决线 +1%',
        passive: { key: 'executeLineAdd', value: 0.01 },
      },
      { level: 3, rewardType: 'letter', rewardId: 'bondLetterBoar', rewardDesc: '野猪仙女的信（蹄印签名；家中出现橡果摆件）' },
    ],
  },
  {
    id: 'kitten', nameZh: '小小猫', thresholds: [6, 16, 32], homeProp: 'prop_yarn',
    levels: [
      { level: 1, rewardType: 'portrait', rewardId: 'kitten_a', rewardDesc: '大立绘 + 台词包 A（内容均为“喵”）' },
      {
        level: 2, rewardType: 'passive', rewardId: 'bp_kitten', rewardDesc: '小小猫贴身回血 +5%',
        passive: { key: 'petHealPct', value: 0.05 },
      },
      { level: 3, rewardType: 'letter', rewardId: 'bondLetterKitten', rewardDesc: '小小猫的信（爪印+翻译对照版；家中出现毛线球摆件）' },
    ],
  },
];

export const BOND_BY_ID = new Map(BONDS.map((b) => [b.id, b]));

/** 每局每轨羁绊点数上限（§8.3） */
export const BOND_PER_RUN_CAP = 6;
