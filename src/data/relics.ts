// 遗物（spec §5.8）：拾取即生效被动，独立于奖池，HUD 一排小图标。
// slot='boss' 为 Boss 必掉专属（嘲讽掉落者），slot='trinket' 为词缀精英掉的小物件（v1 共 6 件）。
// effect.key 由 RelicSystem/GameScene 消费。

export interface RelicDef {
  id: string;
  nameZh: string;
  desc: string;
  icon: string;
  slot: 'boss' | 'trinket';
  /** 掉落来源 Boss id（boss 槽专用） */
  fromBoss?: string;
  effect: { key: string; value?: number };
}

export const RELICS: RelicDef[] = [
  // ─── Boss 遗物（必掉，嘲讽掉落者）───
  {
    id: 'joannaEarplugs', nameZh: 'Joanna 的耳塞', slot: 'boss', fromBoss: 'joanna',
    desc: '免疫一切光环减速——世界终于安静了', icon: 'relic_earplugs',
    effect: { key: 'auraSlowImmune' },
  },
  {
    id: 'daveBigPie', nameZh: '小 Dave 的大饼', slot: 'boss', fromBoss: 'dave',
    desc: '假金币全部变成真金币——画的饼自己吃', icon: 'relic_bigPie',
    effect: { key: 'fakeGoldToReal' },
  },
  {
    id: 'giuseppeFork', nameZh: '古赛皮的意面叉', slot: 'boss', fromBoss: 'giuseppe',
    desc: '暴击附带小范围溅射——叉一口分大家尝尝', icon: 'relic_pastaFork',
    effect: { key: 'critSplash', value: 60 },
  },
  {
    id: 'bossOoo', nameZh: '老板的 OOO 自动回复', slot: 'boss', fromBoss: 'bigBoss',
    desc: '每 60 秒自动免疫一次 debuff：“I am currently out of office.”', icon: 'relic_ooo',
    effect: { key: 'debuffImmuneCd', value: 60 },
  },

  // ─── 小物件（词缀精英掉落，v1 六件）───
  {
    id: 'coffeeCoupon', nameZh: '咖啡券', slot: 'trinket',
    desc: '奶茶购买 CD -15 秒（咖啡因社会人特权）', icon: 'relic_coffeeCoupon',
    effect: { key: 'purchaseCdReduce', value: 15 },
  },
  {
    id: 'labGloves', nameZh: '实验手套', slot: 'trinket',
    desc: '标记引爆连锁 +1 跳——戴手套操作更规范', icon: 'relic_labGloves',
    effect: { key: 'detonateChainPlus', value: 1 },
  },
  {
    id: 'redSoxCap', nameZh: 'Red Sox 帽', slot: 'trinket',
    desc: 'Fenway 棒球雨时长翻倍——主场优势', icon: 'relic_redSoxCap',
    effect: { key: 'baseballRainMult', value: 2 },
  },
  {
    id: 'charlieCard', nameZh: 'CharlieCard', slot: 'trinket',
    desc: 'T 站传送次数翻倍（充过值的卡就是快）', icon: 'relic_charlieCard',
    effect: { key: 'tStationCdHalf' },
  },
  {
    id: 'pigHairpin', nameZh: '猪猪发卡', slot: 'trinket',
    desc: '野猪系技能效果 +10%——仙女看到会开心', icon: 'relic_pigHairpin',
    effect: { key: 'boarPowerPct', value: 0.1 },
  },
  {
    id: 'waterproofBuds', nameZh: '防水耳机', slot: 'trinket',
    desc: '冲刺充能上限 +0.5（两次冲刺攒一格）——游泳也要听歌', icon: 'relic_waterproofBuds',
    effect: { key: 'dashChargePlus', value: 0.5 },
  },
];

export const RELIC_BY_ID = new Map(RELICS.map((r) => [r.id, r]));
