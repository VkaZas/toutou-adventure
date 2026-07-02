import type { SourceId } from './blessingTypes';

// 守护者实况台词（沿用前作 OracleSystem 通道）：局内事件触发，按来源+结缘状态抽取。
// sport/science 两轨为头头本人的内心 OS。

export type OracleEvent =
  | 'level_up'          // 升级选了本来源
  | 'declined'          // 玩家婉拒了整轮
  | 'duo_unlocked'      // 双重祝福解锁
  | 'low_hp'            // 玩家血量 <20%
  | 'elite_killed'      // 击杀词缀精英
  | 'boss_start'        // Boss 登场
  | 'perfect_dodge'     // 完美闪避
  | 'combo_tier'        // 连击档位播报
  | 'posture_break'     // 破防
  | 'tea_purchase'      // 买了奶茶
  | 'seagull_steal'     // 海鸥叼走金币
  | 'execute_milestone'; // 处决数达标

export const ORACLE_LINES: Record<SourceId, Partial<Record<OracleEvent, string[]>>> = {
  sport: {
    perfect_dodge: ['（OS）这个侧闪，裁判亮出 10 分！', '（OS）完美！录像回放都挑不出毛病！'],
    combo_tier: ['（OS）节奏来了，别停！', '（OS）这套连招，教练看了会哭。'],
    low_hp: ['（OS）呼——调整呼吸，还能游完这一程。', '（OS）抽筋了也要划完这趟。'],
    level_up: ['（OS）状态越来越好了！', '（OS）肌肉记忆已上线。'],
    boss_start: ['（OS）决赛圈了，压压腿。'],
    tea_purchase: ['（OS）运动员也需要碳水！这是战术补给！'],
  },
  science: {
    level_up: ['（OS）实验方案更新，继续采样。', '（OS）这个变量加得漂亮。'],
    execute_milestone: ['（OS）样本处理数达标，效率惊人。', '（OS）这批数据干净得能直接投稿。'],
    elite_killed: ['（OS）离群值已剔除。', '（OS）异常样本，处理完毕。'],
    low_hp: ['（OS）警告：实验体（我）血条告急。', '（OS）需要立即补充对照组奶茶。'],
    boss_start: ['（OS）大样本来了。正好，功效分析嫌样本不够。'],
    seagull_steal: ['（OS）数据丢失！谁动了我的金币列！'],
  },
  vkazas: {
    level_up: ['“不错的选择。我教的。”', '“这卡我 debug 过，放心用。”', '“构筑思路清晰，像我。”'],
    declined: ['“全都不要？行吧，你有主见……哼。”', '“婉拒三张卡，头头长大了。”'],
    duo_unlocked: ['“跨模块联动跑通了！记得写文档。”', '“这个组合我锁进版本库了。”'],
    low_hp: ['“血条！看血条！说了多少遍要看血条！”', '“撑住，回血逻辑马上到。”'],
    boss_start: ['“这个 Boss 的需求文档我看过，全是坑。小心。”'],
    perfect_dodge: ['“闪避写得好，零帧出错。”'],
    posture_break: ['“它崩溃了。堆栈溢出的那种。”'],
    seagull_steal: ['“海鸥！把资产还回来！那是要进决算的！”'],
  },
  danta: {
    level_up: ['“喵。”（翻译：勉强认可）', '“咕噜咕噜。”（翻译：这张有猫的含量）'],
    elite_killed: ['“哈——！”（翻译：大的也不过如此）'],
    low_hp: ['（蛋挞露出了罕见的关切表情，0.5 秒后收回。）'],
    boss_start: ['“嗷呜。”（翻译：这个人类的味道很讨厌）'],
    combo_tier: ['（蛋挞的尾巴打出了节拍。）'],
    tea_purchase: ['“喵？”（翻译：没有猫条？差评）'],
    posture_break: ['“喵！”（翻译：拆！就是现在！）'],
  },
  boar: {
    level_up: ['“哼哼！好卡！”', '“哼哼哼～猪运昌隆！”'],
    execute_milestone: ['“哼！干净利落，有猪风范！”', '“处决数达标！奖励一个哼哼！”'],
    posture_break: ['“破绽！拱它——！”', '“它站不稳啦！哼哼哼！”'],
    low_hp: ['“头头别倒下！仙女罩你！”', '“哼哼！（着急地拱你起来）”'],
    boss_start: ['“大家伙？野猪家族没在怕的！”'],
    perfect_dodge: ['“灵活得像头小猪！这是最高级的夸奖！”'],
    seagull_steal: ['“那只鸟！仙女记仇名单 +1！”'],
    duo_unlocked: ['“猪与万物皆可联动！”'],
  },
};

/** 全局节流：两条实况之间的最小间隔（秒） */
export const ORACLE_MIN_INTERVAL = 8;

/** 事件优先级（高者可打断展示队列） */
export const ORACLE_PRIORITY: Record<OracleEvent, number> = {
  boss_start: 10,
  duo_unlocked: 9,
  low_hp: 7,
  posture_break: 6,
  declined: 6,
  elite_killed: 5,
  seagull_steal: 5,
  perfect_dodge: 4,
  execute_milestone: 4,
  combo_tier: 3,
  tea_purchase: 2,
  level_up: 2,
};
