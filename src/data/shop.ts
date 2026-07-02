// 网购页（spec §8.1）：原 6 项属性商店保留为“网购”入口，金币购买永久升级。

export interface ShopItem {
  id: string;
  nameZh: string;
  desc: string;
  maxLevel: number;
  /** 每级价格 */
  costs: number[];
  /** 每级效果值 */
  values: number[];
  icon: string;
}

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'maxHp', nameZh: '瑜伽垫', desc: '生命上限 +10/级（拉伸有益健康）', maxLevel: 5,
    costs: [20, 45, 90, 160, 260], values: [10, 20, 30, 40, 50], icon: 'shop_yogaMat',
  },
  {
    id: 'atk', nameZh: '蛋白粉', desc: '攻击力 +5%/级（巧克力味）', maxLevel: 5,
    costs: [25, 55, 110, 190, 300], values: [0.05, 0.1, 0.15, 0.2, 0.25], icon: 'shop_protein',
  },
  {
    id: 'armor', nameZh: '运动护膝', desc: '受击伤害 -2 起步/级（进货价包邮）', maxLevel: 5,
    costs: [30, 60, 120, 200, 320], values: [2, 3, 4, 6, 8], icon: 'shop_kneePad',
  },
  {
    id: 'goldGain', nameZh: '记账 App 会员', desc: '金币获取 +10%/级（年费真的值）', maxLevel: 5,
    costs: [40, 80, 150, 250, 400], values: [0.1, 0.2, 0.3, 0.4, 0.5], icon: 'shop_ledgerApp',
  },
  {
    id: 'reroll', nameZh: '幸运骰子', desc: '每局重掷次数 +1/级（手感玄学认证）', maxLevel: 3,
    costs: [60, 150, 320], values: [1, 2, 3], icon: 'shop_dice',
  },
  {
    id: 'revive', nameZh: '家庭急救包', desc: '每局可复活一次（内含创可贴与勇气）', maxLevel: 1,
    costs: [500], values: [1], icon: 'shop_firstAid',
  },
];

export const SHOP_BY_ID = new Map(SHOP_ITEMS.map((s) => [s.id, s]));
