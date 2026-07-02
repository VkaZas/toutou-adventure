// 解锁矩阵（spec §8.2）：StatTracker 行为统计 + 22 条，全可见带进度条。
// 结算页只高亮离完成最近的 2 条；阈值按“顺玩 3-8 局可达”校准。
// rewardType: blessing=技能进池 / landmark=店/地标上架 / furniture=家具上架 /
//             attrCard=通用属性卡进池 / dialogue=台词包 / hidden=隐藏内容（真形/终信）

/** 统计键统一枚举（StatTracker 唯一合法键集；存档 unlockStats 以此为键） */
export const STAT_KEYS = [
  'kills_total',      // 总击杀
  'kills_volcano',    // 火山图引爆击杀
  'kills_stink',      // 臭臭（DoT）致死
  'dash_count',       // 冲刺次数
  'perfect_dodges',   // 完美闪避次数
  'marks_applied',    // 标记施加次数
  'executes',         // 处决数
  'posture_breaks',   // 破防次数
  'tea_visits',       // 进奶茶店次数
  'tea_cups',         // 奶茶购买杯数
  'gold_earned',      // 累计获得金币
  'gold_spent',       // 累计花掉金币
  'niben_counter',    // “你笨”counter 成功次数
  'niben_total',      // “你笨”触发总数
  'cat_pets',         // 家中摸猫成功次数
  'swan_rides',       // 天鹅船乘坐次数
  'landmarks_found',  // 发现地标数
  'boss_dave_kills',  // 击败小 Dave 次数
  'wins',             // 通关（成功下班）次数
  'runs',             // 出门上班次数
  'pigs_owned',       // 已收集猪玩具数
  'letters_found',    // 已发现信件数
] as const;

export type StatKey = (typeof STAT_KEYS)[number];

export type UnlockRewardType = 'blessing' | 'landmark' | 'furniture' | 'attrCard' | 'dialogue' | 'hidden';

export interface UnlockDef {
  id: string;
  statKey: StatKey;
  threshold: number;
  rewardType: UnlockRewardType;
  /** blessing/attrCard→blessings.ts id；landmark→teaMenus.ts 店 id；furniture→furniture.ts id；dialogue→dialogue.ts 包 id；hidden→隐藏内容 id */
  rewardId: string;
  hintText: string;
}

export const UNLOCKS: UnlockDef[] = [
  // ─── 每来源第 5 技 + 传奇（10 条）───
  {
    id: 'u_ligament', statKey: 'dash_count', threshold: 100,
    rewardType: 'blessing', rewardId: 'ligament',
    hintText: '冲刺 100 次——韧带拉开了，新姿势解锁',
  },
  {
    id: 'u_tripleAxel', statKey: 'perfect_dodges', threshold: 15,
    rewardType: 'blessing', rewardId: 'tripleAxel',
    hintText: '完美闪避 15 次——裁判打出了艺术分',
  },
  {
    id: 'u_cytof', statKey: 'marks_applied', threshold: 300,
    rewardType: 'blessing', rewardId: 'cytof',
    hintText: '标记 300 个样本——申请到了多通道机时',
  },
  {
    id: 'u_rstudio', statKey: 'kills_volcano', threshold: 100,
    rewardType: 'blessing', rewardId: 'rstudioSuite',
    hintText: '火山图引爆 100 杀——流水线可以自动化了',
  },
  {
    id: 'u_buyDress', statKey: 'gold_spent', threshold: 1000,
    rewardType: 'blessing', rewardId: 'buyDress',
    hintText: '累计花掉 1000 金币——购物车里多了条小裙子',
  },
  {
    id: 'u_refactor', statKey: 'niben_counter', threshold: 5,
    rewardType: 'blessing', rewardId: 'refactor',
    hintText: 'counter“你笨”5 次——嘴赢了，代码也该赢',
  },
  {
    id: 'u_catAssist', statKey: 'cat_pets', threshold: 20,
    rewardType: 'blessing', rewardId: 'catAssist',
    hintText: '在家摸猫成功 20 次——蛋挞勉强认可了你',
  },
  {
    id: 'u_demolition', statKey: 'kills_stink', threshold: 150,
    rewardType: 'blessing', rewardId: 'demolition',
    hintText: '臭臭熏倒 150 个敌人——蛋挞看到了拆家的更多可能',
  },
  {
    id: 'u_boarBlood', statKey: 'executes', threshold: 100,
    rewardType: 'blessing', rewardId: 'boarBlood',
    hintText: '处决 100 个敌人——野猪血脉隐隐发烫',
  },
  {
    id: 'u_boarKing', statKey: 'posture_breaks', threshold: 10,
    rewardType: 'blessing', rewardId: 'boarKing',
    hintText: '破防 10 次——哼哼声在远方回应',
  },

  // ─── 奶茶品牌上架（3 条）───
  {
    id: 'u_tigersugar', statKey: 'tea_visits', threshold: 10,
    rewardType: 'landmark', rewardId: 'tigersugar',
    hintText: '进店 10 次——老虎堂堂嗅到了商机，决定开分店',
  },
  {
    id: 'u_cixi', statKey: 'tea_cups', threshold: 15,
    rewardType: 'landmark', rewardId: 'cixi',
    hintText: '喝掉 15 杯——太后听闻此地有豪客，御驾开店',
  },
  {
    id: 'u_kungfupanda', statKey: 'landmarks_found', threshold: 15,
    rewardType: 'landmark', rewardId: 'kungfupanda',
    hintText: '发现 15 处地标——功夫熊茶认定你是有缘人',
  },

  // ─── 家具上架（3 条）───
  {
    id: 'u_fishTank', statKey: 'swan_rides', threshold: 3,
    rewardType: 'furniture', rewardId: 'fishTank',
    hintText: '乘天鹅船 3 次——爱上水景，想在家搞一个',
  },
  {
    id: 'u_medalWall', statKey: 'boss_dave_kills', threshold: 1,
    rewardType: 'furniture', rewardId: 'medalWall',
    hintText: '击败小 Dave——这面墙就是最好的绩效证明',
  },
  {
    id: 'u_bigBed', statKey: 'wins', threshold: 1,
    rewardType: 'furniture', rewardId: 'bigBed',
    hintText: '成功下班 1 次——犒劳自己一张大床',
  },

  // ─── 通用属性卡进池（2 条）───
  {
    id: 'u_attrGold', statKey: 'gold_earned', threshold: 2000,
    rewardType: 'attrCard', rewardId: 'attrGold',
    hintText: '累计赚 2000 金币——开始记账了不起',
  },
  {
    id: 'u_attrHp', statKey: 'kills_total', threshold: 1000,
    rewardType: 'attrCard', rewardId: 'attrHp',
    hintText: '击杀 1000 个日常之怪——学会按时吃饭',
  },

  // ─── 台词包（2 条）───
  {
    id: 'u_vkazasExtra', statKey: 'niben_total', threshold: 10,
    rewardType: 'dialogue', rewardId: 'vkazas_extra',
    hintText: '被“你笨”10 次——vkazas 决定换一批新词',
  },
  {
    id: 'u_dantaExtra', statKey: 'runs', threshold: 5,
    rewardType: 'dialogue', rewardId: 'danta_extra',
    hintText: '出门上班 5 次——蛋挞终于肯多说两句',
  },

  // ─── 隐藏（2 条：防剧透，进度条只显示 ??? §8.8）───
  {
    id: 'u_boarTrueForm', statKey: 'pigs_owned', threshold: 12,
    rewardType: 'hidden', rewardId: 'boarTrueForm',
    hintText: '???（收集似乎还没有结束……）',
  },
  {
    id: 'u_letterFinal', statKey: 'letters_found', threshold: 3,
    rewardType: 'hidden', rewardId: 'letterFinal',
    hintText: '???（邮筒的灯还会再亮一次）',
  },
];

export const UNLOCK_BY_ID = new Map(UNLOCKS.map((u) => [u.id, u]));
