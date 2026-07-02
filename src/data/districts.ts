// 街区 biome（spec §3.2）：district 噪声 8×8 chunk 一块，机制=地标/敌人权重按街区覆盖。
// HUD 显示当前街区名。

export interface DistrictDef {
  id: string;
  nameZh: string;
  /** 地面基调色（4 街区地面调色板 §11） */
  groundTint: number;
  ground: string;
  /** 地标权重倍率（乘在全局频度上） */
  landmarkWeightMult: Record<string, number>;
  /** 敌种权重倍率 */
  enemyWeightMult: Record<string, number>;
  /** 科研卡出现率加成（Longwood 专属 +10%） */
  scienceCardBonus?: number;
  /** 街区专属装饰集（chunk 装饰池） */
  decorations: string[];
  flavor: string;
}

export const DISTRICTS: DistrictDef[] = [
  {
    id: 'longwood', nameZh: 'Longwood', groundTint: 0xb0bec5, ground: 'ground_longwood',
    landmarkWeightMult: { dfci: 4 },
    enemyWeightMult: {},
    scienceCardBonus: 0.1,
    decorations: ['deco_ambulance', 'deco_labSign', 'deco_scrubsPerson', 'deco_coffeeCart'],
    flavor: '医学区：救护车呼啸而过，人人步履匆匆，头头的主场',
  },
  {
    id: 'chinatown', nameZh: 'Chinatown', groundTint: 0xef9a9a, ground: 'ground_chinatown',
    landmarkWeightMult: { teashop: 2 },
    enemyWeightMult: {},
    decorations: ['deco_paifang', 'deco_hmart', 'deco_lantern', 'deco_menuBoard'],
    flavor: '奶茶店密度全城第一，HMart 门口永远在排队',
  },
  {
    id: 'backbay', nameZh: 'Back Bay', groundTint: 0xa1887f, ground: 'ground_backbay',
    landmarkWeightMult: { swanBoat: 3 },
    enemyWeightMult: { seagull: 2 },
    decorations: ['deco_brownstone', 'deco_gaslamp', 'deco_flowerbox', 'deco_cobblestone'],
    flavor: 'Brownstone 与海鸥齐飞——看好你的金币',
  },
  {
    id: 'cambridge', nameZh: 'Cambridge', groundTint: 0x90caf9, ground: 'ground_cambridge',
    landmarkWeightMult: { mitDome: 3 },
    enemyWeightMult: {},
    decorations: ['deco_bikeRack', 'deco_chalkFormula', 'deco_freeBooks', 'deco_squirrel'],
    flavor: '河对岸的免费知识之城，路边黑板上写满公式',
  },
];

export const DISTRICT_BY_ID = new Map(DISTRICTS.map((d) => [d.id, d]));

/** district 噪声块尺寸：8×8 chunk 一块（§3.2） */
export const DISTRICT_BLOCK_CHUNKS = 8;
