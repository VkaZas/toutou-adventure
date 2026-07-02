import type { BlessingDef } from './blessingTypes';

// 全部技能数据（spec §5.4）：每来源 6 条 = 初始 4 + 解锁 2（其中恰 1 条传奇）。
// weapon 的行为由 WeaponSystem 按 weaponKey 实现（Task 10 键名约定）；custom 动作由 GameScene runtime 按 key 实现。
// 数值锚点：基础伤害 10-16（§9），levelValues 为主数值（伤害/治疗/乘区）。

const R: [number, number, number] = [1, 1.5, 2.2];
const FLAT: [number, number, number] = [1, 1, 1];

export const BLESSINGS: BlessingDef[] = [
  // ─── 运动系（头头本人·湿滑 chill）───
  {
    id: 'freestyle', god: 'sport', kind: 'weapon', nameZh: '自由泳强化',
    desc: '冲刺时甩出一路水花，划过的敌人湿滑打滑', icon: 'ic_freestyle',
    maxLevel: 3, levelValues: [9, 15, 23], rarityScale: R,
    weaponKey: 'dash_swim', weaponParams: { dropInterval: 0.08, life: 2.0, radius: 26 },
  },
  {
    id: 'ballet', god: 'sport', kind: 'weapon', nameZh: '芭蕾旋转',
    desc: '周期性优雅转圈，把周围敌人转得晕头转向并击退', icon: 'ic_ballet',
    maxLevel: 3, levelValues: [16, 25, 38], rarityScale: R,
    weaponKey: 'sweep_ballet', weaponParams: { interval: 2.4, radius: 120, knockback: 140 },
  },
  {
    id: 'iceStep', god: 'sport', kind: 'weapon', nameZh: '花滑冰步',
    desc: '移动留下冰面，踩上去的敌人开始表演劈叉', icon: 'ic_iceStep',
    maxLevel: 3, levelValues: [6, 10, 15], rarityScale: R,
    weaponKey: 'ice_trail', weaponParams: { dropInterval: 0.3, life: 2.5, radius: 24 },
  },
  {
    id: 'breathe', god: 'sport', kind: 'triggered', nameZh: '蛙泳换气',
    desc: '受击时深吸一口气回血——换气是蛙泳的灵魂', icon: 'ic_breathe',
    maxLevel: 3, levelValues: [8, 13, 20], rarityScale: R,
    trigger: 'ON_HURT', cooldown: 6, actions: [{ kind: 'heal' }],
  },
  {
    id: 'ligament', god: 'sport', kind: 'modifier', nameZh: '韧带拉伸', unlockable: true,
    desc: '冲刺充能 +1，冲刺后身轻如燕跑得更快', icon: 'ic_ligament',
    maxLevel: 3, levelValues: [0.15, 0.25, 0.35], rarityScale: FLAT,
    statMods: { dashCharges: 1, dashSpeedPct: 0.15 },
  },
  {
    id: 'tripleAxel', god: 'sport', kind: 'triggered', nameZh: '三周半跳', legendary: true, unlockable: true,
    desc: '每 25 秒腾空三周半，落地大范围践踏，全场地面变滑冰场', icon: 'ic_tripleAxel',
    maxLevel: 1, levelValues: [50], rarityScale: R,
    trigger: 'ON_TIMER', interval: 25, actions: [{ kind: 'custom', key: 'tripleAxel' }],
  },

  // ─── 科研系（头头本人·标记 marked）───
  {
    id: 'scSeq', god: 'science', kind: 'weapon', nameZh: '单细胞测序',
    desc: '扇形扫描线掠过敌群，逐个标记并自动分群', icon: 'ic_scSeq',
    maxLevel: 3, levelValues: [6, 10, 15], rarityScale: R,
    weaponKey: 'scan_sequencing', weaponParams: { interval: 3.0, arcDeg: 100, range: 260 },
  },
  {
    id: 'volcanoPlot', god: 'science', kind: 'weapon', nameZh: '火山图',
    desc: '对最近的标记群画一张火山图——然后它真的喷发了', icon: 'ic_volcanoPlot',
    maxLevel: 3, levelValues: [16, 25, 38], rarityScale: R,
    weaponKey: 'volcano', weaponParams: { interval: 2.8, radius: 90 },
  },
  {
    id: 'diffExpr', god: 'science', kind: 'modifier', nameZh: '差异表达',
    desc: '对已标记的敌人伤害显著提升（p<0.05）', icon: 'ic_diffExpr',
    maxLevel: 3, levelValues: [1.35, 1.5, 1.65], rarityScale: FLAT,
    condMult: { when: { targetHas: ['marked'] }, mult: 1.35 },
  },
  {
    id: 'clustering', god: 'science', kind: 'weapon', nameZh: '聚类分析',
    desc: '周期性把标记敌人聚拢到质心——同一 cluster 就该站一起', icon: 'ic_clustering',
    maxLevel: 3, levelValues: [4, 7, 11], rarityScale: R,
    weaponKey: 'cluster_pull', weaponParams: { interval: 4.0, pullRadius: 220 },
  },
  {
    id: 'cytof', god: 'science', kind: 'weapon', nameZh: 'CyTOF 多通道', unlockable: true,
    desc: '多通道同时上样：向多个方向齐射检测弹幕', icon: 'ic_cytof',
    maxLevel: 3, levelValues: [10, 16, 24], rarityScale: R,
    weaponKey: 'cytof_channels', weaponParams: { interval: 2.2, channels: 5, speed: 360 },
  },
  {
    id: 'rstudioSuite', god: 'science', kind: 'triggered', nameZh: 'RStudio 全家桶', legendary: true, unlockable: true,
    desc: '每 25 秒自动跑一遍流水线：标记→聚类→火山图三连，无人值守', icon: 'ic_rstudioSuite',
    maxLevel: 1, levelValues: [40], rarityScale: R,
    trigger: 'ON_TIMER', interval: 25, actions: [{ kind: 'custom', key: 'rstudioSuite' }],
  },

  // ─── vkazas（说教 lectured）───
  {
    id: 'summonBug', god: 'vkazas', kind: 'weapon', nameZh: '召唤小 bug',
    desc: '写代码必有产物：几只小 bug 绕着你转圈护体', icon: 'ic_summonBug',
    maxLevel: 3, levelValues: [8, 13, 20], rarityScale: R,
    weaponKey: 'orbit_bug', weaponParams: { count: 2, radius: 80, rotSpeed: 2.2 },
  },
  {
    id: 'forLoop', god: 'vkazas', kind: 'weapon', nameZh: 'for 循环',
    desc: '一次遍历 4 个敌人，每个都被顺路说教一句', icon: 'ic_forLoop',
    maxLevel: 3, levelValues: [13, 20, 30], rarityScale: R,
    weaponKey: 'chain_for', weaponParams: { interval: 2.2, jumps: 4, range: 300, jumpRange: 160, lectured: 1 },
  },
  {
    id: 'lectureAura', god: 'vkazas', kind: 'weapon', nameZh: '口头说教',
    desc: '以你为圆心的碎碎念光环，听久了会被说到破防', icon: 'ic_lectureAura',
    maxLevel: 3, levelValues: [5, 8, 12], rarityScale: R,
    weaponKey: 'aura_lecture', weaponParams: { interval: 1.2, radius: 130, lectured: 1 },
  },
  {
    // triggered 特例：无 trigger 字段，选卡瞬间由 QteOverlay 拉起（spec §8.5）
    id: 'niben', god: 'vkazas', kind: 'triggered', nameZh: '“你笨”',
    desc: 'vkazas 发起灵魂拷问“你——笨——”，窗口内按键反驳“你才笨！”→全属性 +15%', icon: 'ic_niben',
    maxLevel: 3, levelValues: [0.15, 0.3, 0.45], rarityScale: FLAT,
    actions: [{ kind: 'custom', key: 'niben' }],
  },
  {
    id: 'buyDress', god: 'vkazas', kind: 'modifier', nameZh: '买小裙子', unlockable: true,
    desc: '快乐购物：生命上限提升，并获得一层常驻护盾（好看就是防御力）', icon: 'ic_buyDress',
    maxLevel: 3, levelValues: [0.15, 0.22, 0.3], rarityScale: FLAT,
    statMods: { maxHpPct: 0.15, shield: 15 },
  },
  {
    id: 'refactor', god: 'vkazas', kind: 'triggered', nameZh: '重构', legendary: true, unlockable: true,
    desc: '每 30 秒重构一次世界：直接删除 30% 普通敌人——代码变得好干净', icon: 'ic_refactor',
    maxLevel: 1, levelValues: [0.3], rarityScale: FLAT,
    trigger: 'ON_TIMER', interval: 30, actions: [{ kind: 'custom', key: 'refactor' }],
  },

  // ─── 蛋挞（臭臭 burn）───
  {
    id: 'pooMine', god: 'danta', kind: 'weapon', nameZh: '猫屎地雷',
    desc: '在身后埋下气味地雷，踩到的敌人臭臭缠身', icon: 'ic_pooMine',
    maxLevel: 3, levelValues: [12, 19, 29], rarityScale: R,
    weaponKey: 'mine_poop', weaponParams: { interval: 2.6, life: 6, radius: 60, stinkStacks: 2 },
  },
  {
    id: 'howl', god: 'danta', kind: 'weapon', nameZh: '深夜嚎叫',
    desc: '凌晨三点的猫叫穿透一切，全场敌人被吓得腿软减速', icon: 'ic_howl',
    maxLevel: 3, levelValues: [6, 10, 15], rarityScale: R,
    weaponKey: 'howl', weaponParams: { interval: 6, slowSec: 2 },
  },
  {
    id: 'dantaDash', god: 'danta', kind: 'weapon', nameZh: '半夜乱跑',
    desc: '蛋挞以不明原因高速横穿屏幕，撞飞路径上的所有敌人', icon: 'ic_dantaDash',
    maxLevel: 3, levelValues: [18, 28, 42], rarityScale: R,
    weaponKey: 'dante_dash', weaponParams: { interval: 7, speed: 700 },
  },
  {
    id: 'furAura', god: 'danta', kind: 'weapon', nameZh: '掉毛光环',
    desc: '猫毛无处不在：靠近你的敌人持续沾毛并叠臭臭', icon: 'ic_furAura',
    maxLevel: 3, levelValues: [4, 7, 11], rarityScale: R,
    weaponKey: 'aura_fur', weaponParams: { interval: 1.5, radius: 110, stinkStacks: 1 },
  },
  {
    id: 'catAssist', god: 'danta', kind: 'modifier', nameZh: '猫猫协力', unlockable: true,
    desc: '蛋挞勉为其难指导小小猫：宠物全面强化', icon: 'ic_catAssist',
    maxLevel: 3, levelValues: [0.3, 0.45, 0.6], rarityScale: FLAT,
    statMods: { petPowerPct: 0.3 },
  },
  {
    id: 'demolition', god: 'danta', kind: 'triggered', nameZh: '拆家时刻', legendary: true, unlockable: true,
    desc: '每 28 秒蛋挞进入拆家模式，在屏幕里弹射五次撞碎一切', icon: 'ic_demolition',
    maxLevel: 1, levelValues: [45], rarityScale: R,
    trigger: 'ON_TIMER', interval: 28, actions: [{ kind: 'custom', key: 'demolition' }],
  },

  // ─── 野猪仙女（野性标记 wither）───
  {
    id: 'pigCharge', god: 'boar', kind: 'weapon', nameZh: '小猪冲锋',
    desc: '召唤小猪向最密集处猪突猛进，撞得又疼又积韧性', icon: 'ic_pigCharge',
    maxLevel: 3, levelValues: [15, 24, 36], rarityScale: R,
    weaponKey: 'pig_charge', weaponParams: { interval: 3.2, speed: 520, postureAdd: 20 },
  },
  {
    id: 'pigStomp', god: 'boar', kind: 'weapon', nameZh: '猪猪践踏',
    desc: '猪蹄新星震荡四方，被踏中的敌人染上野性标记', icon: 'ic_pigStomp',
    maxLevel: 3, levelValues: [14, 22, 34], rarityScale: R,
    weaponKey: 'pig_nova', weaponParams: { interval: 3.5, radius: 110, witherStacks: 1 },
  },
  {
    id: 'rootUp', god: 'boar', kind: 'weapon', nameZh: '拱地',
    desc: '猪鼻铲地把前方敌人整排掀飞，顺便盖个野性标记章', icon: 'ic_rootUp',
    maxLevel: 3, levelValues: [10, 16, 24], rarityScale: R,
    weaponKey: 'pig_shove', weaponParams: { interval: 2.8, arcDeg: 120, knockback: 160, witherStacks: 1 },
  },
  {
    id: 'humWave', god: 'boar', kind: 'weapon', nameZh: '哼哼声波',
    desc: '仙女深情一哼，声波穿透成排敌人', icon: 'ic_humWave',
    maxLevel: 3, levelValues: [12, 19, 29], rarityScale: R,
    weaponKey: 'hum_wave', weaponParams: { interval: 2.4, speed: 380, pierce: 8 },
  },
  {
    id: 'boarBlood', god: 'boar', kind: 'modifier', nameZh: '野猪之血', unlockable: true,
    desc: '血脉觉醒：生命上限提升，处决线上移', icon: 'ic_boarBlood',
    maxLevel: 3, levelValues: [0.2, 0.28, 0.36], rarityScale: FLAT,
    statMods: { maxHpPct: 0.2, executeLineAdd: 0.05 },
  },
  {
    id: 'boarKing', god: 'boar', kind: 'triggered', nameZh: '野猪王驾到', legendary: true, unlockable: true,
    desc: '每 30 秒野猪王横穿战场，碾过之处全体敌人染上野性标记', icon: 'ic_boarKing',
    maxLevel: 1, levelValues: [60], rarityScale: R,
    trigger: 'ON_TIMER', interval: 30, actions: [{ kind: 'custom', key: 'boarKing' }],
  },

  // ─── 隐藏（集齐 12 猪玩具解锁；解锁前任何列表不可见 §5.4/§8.8）───
  {
    id: 'boarTrueForm', god: 'boar', kind: 'triggered', nameZh: '野猪仙女的真形',
    legendary: true, unlockable: true, hidden: true,
    desc: '仙女卸下伪装：每 20 秒真形降临，践踏+全场标记+金币雨', icon: 'ic_boarTrueForm',
    maxLevel: 1, levelValues: [80], rarityScale: FLAT,
    trigger: 'ON_TIMER', interval: 20, actions: [{ kind: 'custom', key: 'boarTrueForm' }],
  },

  // ─── 通用属性小卡（婉拒补偿/MIT 圆顶/解锁矩阵注入）───
  // levelValues 为累计值（computeStats 只读当前等级一档）
  {
    id: 'attrAtk', god: 'generic', kind: 'modifier', nameZh: '蛋白粉加餐',
    desc: '攻击力提升', icon: 'ic_attrAtk',
    maxLevel: 5, levelValues: [0.08, 0.16, 0.24, 0.32, 0.4], rarityScale: [1, 1.5, 2.2],
    statMods: { atkPct: 0.08 },
  },
  {
    id: 'attrSpeed', god: 'generic', kind: 'modifier', nameZh: '新跑鞋',
    desc: '移动速度提升', icon: 'ic_attrSpeed',
    maxLevel: 5, levelValues: [0.05, 0.1, 0.15, 0.2, 0.25], rarityScale: [1, 1.5, 2.2],
    statMods: { moveSpeedPct: 0.05 },
  },
  {
    id: 'attrCooldown', god: 'generic', kind: 'modifier', nameZh: '时间管理大师',
    desc: '技能冷却缩短', icon: 'ic_attrCooldown',
    maxLevel: 5, levelValues: [0.06, 0.12, 0.18, 0.24, 0.3], rarityScale: [1, 1.5, 2.2],
    statMods: { cooldownPct: 0.06 },
  },
  {
    id: 'attrPickup', god: 'generic', kind: 'modifier', nameZh: '长臂捞金',
    desc: '拾取范围扩大', icon: 'ic_attrPickup',
    maxLevel: 5, levelValues: [0.2, 0.4, 0.6, 0.8, 1.0], rarityScale: [1, 1.5, 2.2],
    statMods: { pickupPct: 0.2 },
  },
  {
    id: 'attrCrit', god: 'generic', kind: 'modifier', nameZh: '火眼金睛',
    desc: '暴击几率提升', icon: 'ic_attrCrit',
    maxLevel: 5, levelValues: [0.05, 0.1, 0.15, 0.2, 0.25], rarityScale: [1, 1.5, 2.2],
    statMods: { critChance: 0.05 },
  },
  {
    id: 'attrGold', god: 'generic', kind: 'modifier', nameZh: '记账小能手', unlockable: true,
    desc: '金币获取提升', icon: 'ic_attrGold',
    maxLevel: 5, levelValues: [0.08, 0.16, 0.24, 0.32, 0.4], rarityScale: [1, 1.5, 2.2],
    statMods: { goldPct: 0.08 },
  },
  {
    id: 'attrHp', god: 'generic', kind: 'modifier', nameZh: '按时吃饭',
    unlockable: true,
    desc: '生命上限提升', icon: 'ic_attrHp',
    maxLevel: 5, levelValues: [0.06, 0.12, 0.18, 0.24, 0.3], rarityScale: [1, 1.5, 2.2],
    statMods: { maxHpPct: 0.06 },
  },
];

export const BLESSING_BY_ID = new Map(BLESSINGS.map((b) => [b.id, b]));
