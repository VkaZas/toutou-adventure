// 加班契约（spec §5.7）：每次钟声 Boss 战胜后弹一张，可拒绝、完全 opt-in。
// cost/reward 的 mods 为机器可读修正（ContractSystem 消费），布尔语义用 1 表示。

export interface ContractSide {
  desc: string;
  mods: Record<string, number>;
}

export interface ContractDef {
  id: string;
  nameZh: string;
  icon: string;
  /** 代价 */
  cost: ContractSide;
  /** 报酬 */
  reward: ContractSide;
  flavor: string;
}

export const CONTRACTS: ContractDef[] = [
  {
    id: 'contract996', nameZh: '996 合同', icon: 'ic_contract996',
    cost: { desc: '刷怪 +30%', mods: { spawnRateMult: 1.3 } },
    reward: { desc: '金币获取 ×1.5', mods: { goldMult: 1.5 } },
    flavor: '“加班是福报。”——某位不愿透露姓名的老板',
  },
  {
    id: 'scapegoat', nameZh: '背锅协议', icon: 'ic_scapegoat',
    cost: { desc: '受到伤害 +25%', mods: { damageTakenMult: 1.25 } },
    reward: { desc: '立刻获得一张传奇卡', mods: { legendaryCard: 1 } },
    flavor: '锅很重，但传奇更香。',
  },
  {
    id: 'crossDept', nameZh: '跨部门借调', icon: 'ic_crossDept',
    cost: { desc: '本局不可重掷', mods: { noReroll: 1 } },
    reward: { desc: '解锁第 4 个结缘槽', mods: { extraSourceSlot: 1 } },
    flavor: '身兼四职，掷骰的手已经没空了。',
  },
  {
    id: 'inflation', nameZh: '通胀条款', icon: 'ic_inflation',
    cost: { desc: '奶茶全线涨价 50%', mods: { teaPriceMult: 1.5 } },
    reward: { desc: '全属性 +12%', mods: { allStatsPct: 0.12 } },
    flavor: '波士顿的奶茶，本来也没便宜过。',
  },
];

export const CONTRACT_BY_ID = new Map(CONTRACTS.map((c) => [c.id, c]));
