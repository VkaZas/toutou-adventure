import type { BlessingDef } from './blessingTypes';

// 升阶分支（spec §5.5）：技能满 3 级后下次出卡变升阶二选一。
// v1 = 每来源 2 条主力技能 × 2 分支 = 20 条。upgradeOf 指向基技能 id（maxLevel 必须为 3）。
// weapon 升阶沿用基技能 weaponKey，weaponParams 为覆盖/追加参数（WeaponSystem 合并）。

const FLAT: [number, number, number] = [1, 1, 1];

export const UPGRADES: BlessingDef[] = [
  // ─── 运动系：芭蕾旋转 / 自由泳强化 ───
  {
    id: 'balletBlack', god: 'sport', kind: 'weapon', nameZh: '黑天鹅', upgradeOf: 'ballet',
    desc: '旋转半径 ×1.6，击退翻倍——气场全开谁都别靠近', icon: 'ic_up_balletBlack',
    maxLevel: 1, levelValues: [40], rarityScale: FLAT,
    weaponKey: 'sweep_ballet', weaponParams: { radiusMult: 1.6, knockbackMult: 2 },
  },
  {
    id: 'balletWhite', god: 'sport', kind: 'weapon', nameZh: '白天鹅', upgradeOf: 'ballet',
    desc: '旋转改为吸附拉怪，每卷入一名敌人回复 1 点生命', icon: 'ic_up_balletWhite',
    maxLevel: 1, levelValues: [34], rarityScale: FLAT,
    weaponKey: 'sweep_ballet', weaponParams: { pull: 1, healPerEnemy: 1 },
  },
  {
    id: 'dashButterfly', god: 'sport', kind: 'weapon', nameZh: '蝶泳爆发', upgradeOf: 'freestyle',
    desc: '水痕加宽 50%，冲刺本体撞击造成伤害', icon: 'ic_up_dashButterfly',
    maxLevel: 1, levelValues: [24], rarityScale: FLAT,
    weaponKey: 'dash_swim', weaponParams: { trailWidthMult: 1.5, dashDamage: 20 },
  },
  {
    id: 'dashBackstroke', god: 'sport', kind: 'weapon', nameZh: '仰泳漂流', upgradeOf: 'freestyle',
    desc: '水痕留存翻倍，冲刺回充速度 +50%——躺着也在前进', icon: 'ic_up_dashBackstroke',
    maxLevel: 1, levelValues: [20], rarityScale: FLAT,
    weaponKey: 'dash_swim', weaponParams: { trailLifeMult: 2, rechargeBonus: 0.5 },
  },

  // ─── 科研系：单细胞测序 / 火山图 ───
  {
    id: 'seqWholeGenome', god: 'science', kind: 'weapon', nameZh: '全基因组测序', upgradeOf: 'scSeq',
    desc: '扫描扇形扩大到 160°，一次测个痛快', icon: 'ic_up_seqWholeGenome',
    maxLevel: 1, levelValues: [15], rarityScale: FLAT,
    weaponKey: 'scan_sequencing', weaponParams: { arcDeg: 160, markCap: 99 },
  },
  {
    id: 'seqSpatial', god: 'science', kind: 'weapon', nameZh: '空间转录组', upgradeOf: 'scSeq',
    desc: '标记附带位置信息：被标记的敌人同时湿滑减速，标记时长 +50%', icon: 'ic_up_seqSpatial',
    maxLevel: 1, levelValues: [15], rarityScale: FLAT,
    weaponKey: 'scan_sequencing', weaponParams: { chillOnMark: 1, durMult: 1.5 },
  },
  {
    id: 'volcanoTwoTail', god: 'science', kind: 'weapon', nameZh: '双尾检验', upgradeOf: 'volcanoPlot',
    desc: '每次喷发 0.5 秒后回响再炸一次——两边都要检验', icon: 'ic_up_volcanoTwoTail',
    maxLevel: 1, levelValues: [38], rarityScale: FLAT,
    weaponKey: 'volcano', weaponParams: { echo: 1, echoDelay: 0.5 },
  },
  {
    id: 'volcanoSignif', god: 'science', kind: 'weapon', nameZh: 'p<0.001', upgradeOf: 'volcanoPlot',
    desc: '对 5 只以上的大群伤害 ×1.5——样本量越大越显著', icon: 'ic_up_volcanoSignif',
    maxLevel: 1, levelValues: [38], rarityScale: FLAT,
    weaponKey: 'volcano', weaponParams: { bigGroupMult: 1.5, bigGroupSize: 5 },
  },

  // ─── vkazas：for 循环 / 口头说教 ───
  {
    id: 'forWhileTrue', god: 'vkazas', kind: 'weapon', nameZh: 'while(true)', upgradeOf: 'forLoop',
    desc: '循环条件写错了：链击目标 +2，根本停不下来', icon: 'ic_up_forWhileTrue',
    maxLevel: 1, levelValues: [30], rarityScale: FLAT,
    weaponKey: 'chain_for', weaponParams: { jumps: 6 },
  },
  {
    id: 'forRecursion', god: 'vkazas', kind: 'weapon', nameZh: '递归调用', upgradeOf: 'forLoop',
    desc: '链击到末端后原路弹回，每个敌人被说教两遍', icon: 'ic_up_forRecursion',
    maxLevel: 1, levelValues: [30], rarityScale: FLAT,
    weaponKey: 'chain_for', weaponParams: { bounceBack: 1 },
  },
  {
    id: 'lectureMegaphone', god: 'vkazas', kind: 'weapon', nameZh: '扩音喇叭', upgradeOf: 'lectureAura',
    desc: '说教半径 ×1.5，整条街都听得见', icon: 'ic_up_lectureMegaphone',
    maxLevel: 1, levelValues: [12], rarityScale: FLAT,
    weaponKey: 'aura_lecture', weaponParams: { radiusMult: 1.5 },
  },
  {
    id: 'lecturePointBlank', god: 'vkazas', kind: 'weapon', nameZh: '贴脸输出', upgradeOf: 'lectureAura',
    desc: '半径缩小但伤害 ×2.2——凑近了说才有效果', icon: 'ic_up_lecturePointBlank',
    maxLevel: 1, levelValues: [12], rarityScale: FLAT,
    weaponKey: 'aura_lecture', weaponParams: { radiusMult: 0.6, dmgMult: 2.2 },
  },

  // ─── 蛋挞：猫屎地雷 / 掉毛光环 ───
  {
    id: 'mineBio', god: 'danta', kind: 'weapon', nameZh: '生化地雷', upgradeOf: 'pooMine',
    desc: '气味浓度翻倍：臭臭叠层 ×2（spec §5.5 原案）', icon: 'ic_up_mineBio',
    maxLevel: 1, levelValues: [29], rarityScale: FLAT,
    weaponKey: 'mine_poop', weaponParams: { stinkMult: 2 },
  },
  {
    id: 'mineChain', god: 'danta', kind: 'weapon', nameZh: '连环猫雷', upgradeOf: 'pooMine',
    desc: '一颗地雷一分为三，蛋挞今天状态很好', icon: 'ic_up_mineChain',
    maxLevel: 1, levelValues: [29], rarityScale: FLAT,
    weaponKey: 'mine_poop', weaponParams: { split: 3 },
  },
  {
    id: 'furMoltSeason', god: 'danta', kind: 'weapon', nameZh: '换毛季', upgradeOf: 'furAura',
    desc: '毛量激增：光环半径 +50%', icon: 'ic_up_furMoltSeason',
    maxLevel: 1, levelValues: [11], rarityScale: FLAT,
    weaponKey: 'aura_fur', weaponParams: { radiusMult: 1.5 },
  },
  {
    id: 'furStatic', god: 'danta', kind: 'weapon', nameZh: '毛絮静电', upgradeOf: 'furAura',
    desc: '猫毛蹭出静电：光环 tick 同时施加感电', icon: 'ic_up_furStatic',
    maxLevel: 1, levelValues: [11], rarityScale: FLAT,
    weaponKey: 'aura_fur', weaponParams: { joltOnTick: 1 },
  },

  // ─── 野猪仙女：小猪冲锋 / 猪猪践踏 ───
  {
    id: 'chargeWild', god: 'boar', kind: 'weapon', nameZh: '蛮荒冲撞', upgradeOf: 'pigCharge',
    desc: '冲锋伤害 ×1.6，韧性积累翻倍——专治各种嘴硬', icon: 'ic_up_chargeWild',
    maxLevel: 1, levelValues: [36], rarityScale: FLAT,
    weaponKey: 'pig_charge', weaponParams: { dmgMult: 1.6, postureMult: 2 },
  },
  {
    id: 'chargeTwin', god: 'boar', kind: 'weapon', nameZh: '猪队友', upgradeOf: 'pigCharge',
    desc: '两只小猪一起冲——这次是褒义的猪队友', icon: 'ic_up_chargeTwin',
    maxLevel: 1, levelValues: [36], rarityScale: FLAT,
    weaponKey: 'pig_charge', weaponParams: { count: 2 },
  },
  {
    id: 'stompQuake', god: 'boar', kind: 'weapon', nameZh: '大地震颤', upgradeOf: 'pigStomp',
    desc: '新星半径 ×1.6，整个街区跟着哼哼', icon: 'ic_up_stompQuake',
    maxLevel: 1, levelValues: [34], rarityScale: FLAT,
    weaponKey: 'pig_nova', weaponParams: { radiusMult: 1.6 },
  },
  {
    id: 'stompTreasure', god: 'boar', kind: 'weapon', nameZh: '掘地寻宝', upgradeOf: 'pigStomp',
    desc: '践踏有 20% 概率刨出金币，顺便多盖一个野性标记', icon: 'ic_up_stompTreasure',
    maxLevel: 1, levelValues: [34], rarityScale: FLAT,
    weaponKey: 'pig_nova', weaponParams: { goldChance: 0.2, witherStacks: 2 },
  },
];

export const UPGRADE_BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));

/** 按基技能 id 查升阶二选一（BlessingPool 保底通道用） */
export function upgradesFor(baseId: string): BlessingDef[] {
  return UPGRADES.filter((u) => u.upgradeOf === baseId);
}
