import type { BlessingDef } from './blessingTypes';

// 双重祝福（spec §5.6）：8 条，两来源各持有 ≥2 条技能后解锁，保底进下次三选一。
// duoPair 覆盖 5 来源中的 8 对（共 C(5,2)=10 对，留 2 对给 v1.1）。首次触发记入图鉴。

export const DUOS: BlessingDef[] = [
  {
    id: 'iceBallet', god: 'duo', duoPair: ['sport', 'vkazas'], kind: 'triggered', nameZh: '冰上芭蕾',
    desc: '湿滑打滑的敌人会被顺势点评一句（命中即施说教）', icon: 'ic_iceBallet',
    maxLevel: 1, levelValues: [1], rarityScale: [1, 1, 1],
    trigger: 'ON_HIT', condition: { targetHas: ['chill'] },
    actions: [{ kind: 'applyStatus', status: 'lectured', stacks: 1 }],
  },
  {
    id: 'seqStorm', god: 'duo', duoPair: ['science', 'sport'], kind: 'triggered', nameZh: '测序风暴',
    desc: '水痕划过的敌人被顺手测个序：施加湿滑时自动标记', icon: 'ic_seqStorm',
    maxLevel: 1, levelValues: [1], rarityScale: [1, 1, 1],
    trigger: 'ON_STATUS_APPLIED', condition: { appliedStatus: 'chill' },
    actions: [{ kind: 'applyStatus', status: 'marked', stacks: 1 }],
  },
  {
    id: 'scooperAlliance', god: 'duo', duoPair: ['vkazas', 'danta'], kind: 'triggered', nameZh: '铲屎官同盟',
    desc: '臭臭敌人倒下时，铲屎官的抱怨向四周传染说教', icon: 'ic_scooperAlliance',
    maxLevel: 1, levelValues: [1], rarityScale: [1, 1, 1],
    trigger: 'ON_KILL', condition: { targetHas: ['burn'] },
    actions: [{ kind: 'spreadStatus', status: 'lectured', radius: 90, stacks: 1 }],
  },
  {
    id: 'codePigRush', god: 'duo', duoPair: ['vkazas', 'boar'], kind: 'triggered', nameZh: '代码猪突',
    desc: '被说教到自闭的敌人露出破绽，野性标记趁虚而入', icon: 'ic_codePigRush',
    maxLevel: 1, levelValues: [1], rarityScale: [1, 1, 1],
    trigger: 'ON_STATUS_APPLIED', condition: { appliedStatus: 'lectured' },
    actions: [{ kind: 'applyStatus', status: 'wither', stacks: 1 }],
  },
  {
    id: 'catQuake', god: 'duo', duoPair: ['danta', 'boar'], kind: 'triggered', nameZh: '猫拱地动',
    desc: '染上野性标记的敌人脚下同时冒出可疑的臭臭', icon: 'ic_catQuake',
    maxLevel: 1, levelValues: [1], rarityScale: [1, 1, 1],
    trigger: 'ON_STATUS_APPLIED', condition: { appliedStatus: 'wither' },
    actions: [{ kind: 'applyStatus', status: 'burn', stacks: 2 }],
  },
  {
    id: 'labBoar', god: 'duo', duoPair: ['science', 'boar'], kind: 'triggered', nameZh: '实验野猪',
    desc: '处决已标记的敌人时，它所在的整群样本当场引爆', icon: 'ic_labBoar',
    maxLevel: 1, levelValues: [26], rarityScale: [1, 1, 1],
    trigger: 'ON_EXECUTE', condition: { targetHas: ['marked'] },
    actions: [{ kind: 'custom', key: 'labDetonate' }],
  },
  {
    id: 'poolParty', god: 'duo', duoPair: ['sport', 'danta'], kind: 'modifier', nameZh: '泳池派对',
    desc: '又湿又臭的敌人受到的伤害提升 50%（蛋挞非常嫌弃）', icon: 'ic_poolParty',
    maxLevel: 1, levelValues: [1.5], rarityScale: [1, 1, 1],
    condMult: { when: { targetHas: ['chill', 'burn'] }, mult: 1.5 },
  },
  {
    id: 'icedBoba', god: 'duo', duoPair: ['vkazas', 'science'], kind: 'modifier', nameZh: '冰镇奶茶',
    desc: '奶茶 buff 时长 +50%——经同行评审，冰的确实更好喝', icon: 'ic_icedBoba',
    maxLevel: 1, levelValues: [0.5], rarityScale: [1, 1, 1],
    statMods: { teaBuffDurPct: 0.5 },
  },
];

export const DUO_BY_ID = new Map(DUOS.map((d) => [d.id, d]));
