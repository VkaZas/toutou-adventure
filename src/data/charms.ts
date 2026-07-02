// 猪玩具护符（spec §5.9）：12 只收藏猪，出门可佩戴 1 只，各带小被动。
// 收集=每局第一个构筑决策。passive.key 由 CharmSystem 消费。

export interface CharmDef {
  id: string;
  nameZh: string;
  desc: string;
  icon: string;
  passive: { key: string; value?: number };
}

export const CHARMS: CharmDef[] = [
  {
    id: 'frostMane', nameZh: '霜鬃冲撞者',
    desc: '冲刺撞到的敌人自动湿滑打滑', icon: 'charm_frostMane',
    passive: { key: 'dashChill' },
  },
  {
    id: 'flameHoof', nameZh: '烈焰蹄',
    desc: '臭臭持续时间 +2 秒（蹄子踩过味道更持久）', icon: 'charm_flameHoof',
    passive: { key: 'stinkDurPlus', value: 2 },
  },
  {
    id: 'moonHum', nameZh: '月光哼哼',
    desc: '局程过半后暴击率 +10%——夜猪型选手', icon: 'charm_moonHum',
    passive: { key: 'lateCritPct', value: 0.1 },
  },
  {
    id: 'kingPig', nameZh: '大王猪猪',
    desc: '野猪系卡出现率 ×2——排面必须拉满', icon: 'charm_kingPig',
    passive: { key: 'boarCardWeightMult', value: 2 },
  },
  {
    id: 'mudRoller', nameZh: '泥地滚滚',
    desc: '受击后 1 秒内减伤 20%（泥壳护体）', icon: 'charm_mudRoller',
    passive: { key: 'postHitArmorPct', value: 0.2 },
  },
  {
    id: 'goldTooth', nameZh: '金牙小猪',
    desc: '金币获取 +8%——笑起来闪闪发光', icon: 'charm_goldTooth',
    passive: { key: 'goldPct', value: 0.08 },
  },
  {
    id: 'pajamaPig', nameZh: '睡衣猪猪',
    desc: '开局 3 秒无敌——刚睡醒的猪不接受伤害', icon: 'charm_pajamaPig',
    passive: { key: 'startInvulnSec', value: 3 },
  },
  {
    id: 'scholarPig', nameZh: '学者猪猪',
    desc: '科研系卡出现率 +15%（戴眼镜的猪懂统计）', icon: 'charm_scholarPig',
    passive: { key: 'scienceCardWeightPct', value: 0.15 },
  },
  {
    id: 'springPig', nameZh: '弹簧猪猪',
    desc: '冲刺距离 +15%——弹力十足', icon: 'charm_springPig',
    passive: { key: 'dashRangePct', value: 0.15 },
  },
  {
    id: 'bobaPig', nameZh: '波霸猪猪',
    desc: '奶茶全线 9 折（和店员很熟）', icon: 'charm_bobaPig',
    passive: { key: 'teaDiscountPct', value: 0.1 },
  },
  {
    id: 'gardenPig', nameZh: '拱花园猪',
    desc: '罗盘探测范围 +20%——鼻子就是雷达', icon: 'charm_gardenPig',
    passive: { key: 'compassRangePct', value: 0.2 },
  },
  {
    id: 'discoPig', nameZh: '蹦迪猪猪',
    desc: '连击维持窗口 +0.5 秒——节奏不能停', icon: 'charm_discoPig',
    passive: { key: 'comboWindowPlus', value: 0.5 },
  },
];

export const CHARM_BY_ID = new Map(CHARMS.map((c) => [c.id, c]));

/** 猪玩具保底（spec §8.6）：连续 5 局未掉新猪 → 必掉 */
export const PIG_PITY_RUNS = 5;
