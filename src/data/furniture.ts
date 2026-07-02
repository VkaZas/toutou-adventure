// 家具表（spec §8.1）：金币购买 → 出现在家 → 开局 buff。10 件。
// buff.key 由 FurnitureSystem 汇总为 run-start 钩子集；unlockable=true 需解锁矩阵上架。

export interface FurnitureDef {
  id: string;
  nameZh: string;
  price: number;
  desc: string;
  icon: string;
  /** 家场景贴片 */
  sprite: string;
  buff: { key: string; value: number };
  /** 需解锁矩阵条目达成后才上架（unlocks.ts 对应 rewardId） */
  unlockable?: boolean;
}

export const FURNITURE: FurnitureDef[] = [
  {
    id: 'tv', nameZh: '电视机', price: 300, icon: 'furn_tv', sprite: 'home_tv',
    desc: '开局金币 +60——看财经频道学的（首件引导）',
    buff: { key: 'startGold', value: 60 },
  },
  {
    id: 'sofa', nameZh: '新沙发', price: 400, icon: 'furn_sofa', sprite: 'home_sofa',
    desc: '开局自带一层护盾——睡饱了出门皮实',
    buff: { key: 'startShield', value: 20 },
  },
  {
    id: 'catTree', nameZh: '猫爬架', price: 500, icon: 'furn_catTree', sprite: 'home_catTree',
    desc: '小小猫自带 1 级猫猫协力——它终于有自己的房产了',
    buff: { key: 'petAssistLevel', value: 1 },
  },
  {
    id: 'fishTank', nameZh: '鱼缸', price: 600, icon: 'furn_fishTank', sprite: 'home_fishTank',
    desc: '小小猫粘人回血 ×2——看鱼看的心平气和', unlockable: true, // 天鹅船 3 次解锁上架
    buff: { key: 'petHealMult', value: 2 },
  },
  {
    id: 'scratchBoard', nameZh: '蛋挞的抓板', price: 600, icon: 'furn_scratchBoard', sprite: 'home_scratchBoard',
    desc: '蛋挞系技能 CD -10%——有正经东西可抓就不拆家',
    buff: { key: 'dantaCdPct', value: 0.1 },
  },
  {
    id: 'bookshelf', nameZh: '书架', price: 700, icon: 'furn_bookshelf', sprite: 'home_bookshelf',
    desc: '首次三选一必含科研卡——书中自有火山图',
    buff: { key: 'firstRollScience', value: 1 },
  },
  {
    id: 'medalWall', nameZh: '奖牌墙', price: 700, icon: 'furn_medalWall', sprite: 'home_medalWall',
    desc: '冲刺 CD -15%——看着奖牌就有劲', unlockable: true, // 败小 Dave 解锁
    buff: { key: 'dashCdPct', value: 0.15 },
  },
  {
    id: 'fridge', nameZh: '双门冰箱', price: 800, icon: 'furn_fridge', sprite: 'home_fridge',
    desc: '出门自带随机一杯外带奶茶——冰箱里永远有存货',
    buff: { key: 'startTakeoutTea', value: 1 },
  },
  {
    id: 'balconyGarden', nameZh: '阳台花园', price: 900, icon: 'furn_balconyGarden', sprite: 'home_balconyGarden',
    desc: '地标权重 +10%——种花的人运气不会太差',
    buff: { key: 'landmarkWeightPct', value: 0.1 },
  },
  {
    id: 'bigBed', nameZh: '大床', price: 1000, icon: 'furn_bigBed', sprite: 'home_bigBed',
    desc: '复活血量 50% → 75%——睡得好，命就硬', unlockable: true, // 首通解锁
    buff: { key: 'reviveHpPct', value: 0.75 },
  },
];

export const FURNITURE_BY_ID = new Map(FURNITURE.map((f) => [f.id, f]));
