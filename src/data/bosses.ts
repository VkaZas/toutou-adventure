import type { EnemyFlags } from '../systems/StatusManager';

// 四位同事 Boss（spec §7.2）。钟声接力：3:00 Joanna → 6:00 小Dave → 9:00 古赛皮 → 12:00 印度老板。
// Boss 战期间：常规刷怪 -50%、地标歇业、软圈 900px；开战拖过 BOSS_OVERTIME_SEC
// 未击破 → “提前下班跑路”（掉落减半）。终 Boss 无下一钟声，不适用逃逸（否则局无法结束）。
// moves 为数据化招式（BossDirector 按 key 实现），evalLines 为战后恶搞绩效评估表（3 行蠢萌统计模板）。

export interface BossMove {
  key: string;
  nameZh: string;
  params: Record<string, number>;
}

export interface BossDef {
  id: string;
  nameZh: string;
  title: string;
  /** 登场钟声（局内秒） */
  bellTime: number;
  hp: number;
  atk: number;
  speed: number;
  radius: number;
  /** 韧性条上限（破防系统 §6；Boss 独立读数） */
  postureMax: number;
  flags: EnemyFlags;
  sprite: string;
  portrait: string;
  /** 必掉专属遗物 */
  relicId: string;
  moves: BossMove[];
  /** 绩效评估表模板（{n} 由 BossDirector 填充统计值） */
  evalLines: string[];
  intro: string;
}

const BOSS_FLAGS: EnemyFlags = { noExecute: true, noInstakill: true, freezeImmune: true, ccResist: true };

export const BOSSES: BossDef[] = [
  {
    id: 'joanna', nameZh: 'Joanna', title: '唠叨的和善同事', bellTime: 180,
    hp: 3500, atk: 18, speed: 46, radius: 24, postureMax: 100,
    flags: BOSS_FLAGS, sprite: 'boss_joanna', portrait: 'portrait_joanna', relicId: 'joannaEarplugs',
    moves: [
      // 2 招复用模板（§7.2）
      { key: 'nag_aura', nameZh: '唠叨光环', params: { radius: 220, slowPct: 0.35 } },
      { key: 'slow_surround', nameZh: '缓慢包围', params: { orbitSpeed: 40, closeRate: 8 } },
      { key: 'chat_bubbles', nameZh: '闲聊气泡', params: { interval: 2.5, projectileSpeed: 90, count: 3 } },
    ],
    evalLines: [
      '本次谈话时长：{n} 秒（其中有效信息 0 秒）',
      '你礼貌点头次数：{n} 次',
      '绩效评语：善于倾听，建议佩戴耳塞',
    ],
    intro: '“头头～正好碰到你，我跟你说件小事哈——”',
  },
  {
    id: 'dave', nameZh: '小 Dave', title: '画饼与甩锅艺术家', bellTime: 360,
    hp: 6000, atk: 22, speed: 52, radius: 26, postureMax: 160,
    flags: BOSS_FLAGS, sprite: 'boss_dave', portrait: 'portrait_dave', relicId: 'daveBigPie',
    moves: [
      // 完整设计（§7.2）：护盾走 Posture 特化，破盾返还封顶其最大生命 18%
      { key: 'sticky_notes', nameZh: '需求便签', params: { interval: 4, count: 3, slowPerStack: 0.1, shakeOffDist: 200 } },
      { key: 'fake_gold', nameZh: '画大饼', params: { interval: 6, count: 5, turkeyOnPickup: 1 } },
      { key: 'achievement_shield', nameZh: '成果无视护盾', params: { dmgReduction: 0.6, breakReturnCapPct: 0.18, stunSec: 2 } },
    ],
    evalLines: [
      '收到需求便签：{n} 张（其中写清楚的 0 张）',
      '踩爆假金币：{n} 枚，无一上当',
      '绩效评语：抗甩锅能力优秀，建议继续保持',
    ],
    intro: '“这个需求很简单，怎么实现我不管——哎你别走啊！”',
  },
  {
    id: 'giuseppe', nameZh: '古赛皮', title: '毒舌 Review 大厨', bellTime: 540,
    // Task 18 实测：9:00 玩家 DPS 曲线超线性上扬（升阶+奶茶+遗物成型），7000 被秒杀（10.9s）；
    // 11000 又让中等 roll 拖到提前下班（148s 逃逸）——取 9500 让标准构筑落在 §9 的 40-90s 带内
    hp: 9500, atk: 26, speed: 58, radius: 25, postureMax: 180,
    flags: BOSS_FLAGS, sprite: 'boss_giuseppe', portrait: 'portrait_giuseppe', relicId: 'giuseppeFork',
    moves: [
      // 2 招复用模板（§7.2）
      { key: 'review_cone', nameZh: '毒舌 Review', params: { interval: 3.5, arcDeg: 60, projectiles: 7, projectileSpeed: 180 } },
      { key: 'pasta_boomerang', nameZh: '意面回旋镖', params: { interval: 5, speed: 320, returnDelay: 1.2 } },
    ],
    evalLines: [
      '收到辛辣点评：{n} 条，你一条也没往心里去',
      '躲过回旋意面：{n} 碗（al dente）',
      '绩效评语：抗压能力 molto bene',
    ],
    intro: '“Mamma mia，这代码……不，这世界写得一塌糊涂！”',
  },
  {
    id: 'bigBoss', nameZh: '印度老板', title: 'Pushy 终面官', bellTime: 720,
    // Task 18 实测：同上，14000 在 12:00 构筑面前 14.2s 蒸发，上调至 22000
    hp: 22000, atk: 32, speed: 62, radius: 30, postureMax: 240,
    flags: BOSS_FLAGS, sprite: 'boss_bigBoss', portrait: 'portrait_bigBoss', relicId: 'bossOoo',
    moves: [
      // 完整设计（§7.2）：11:30 喘息清场后锚定演出区开战
      { key: 'deadline_mail', nameZh: 'Deadline 邮件', params: { interval: 7, rows: 4, warnSec: 1.2, projectileSpeed: 240 } },
      { key: 'one_more_thing', nameZh: 'Just one more thing', params: { interval: 9, dashes: 3, dashSpeed: 480 } },
      { key: 'push_wave', nameZh: 'Push 强推', params: { interval: 6, knockback: 260, radius: 180 } },
      { key: 'meeting_invite', nameZh: '会议邀请', params: { interval: 8, count: 3, dotPerSec: 6, stompToClear: 1 } },
    ],
    evalLines: [
      '拒绝“最后一件小事”：{n} 次',
      '踩掉会议邀请：{n} 个（全部婉拒成功）',
      '绩效评语：下班执行力满分，明天请假吧',
    ],
    intro: '“Before you go——just one more thing. It will only take a minute.”',
  },
];

export const BOSS_BY_ID = new Map(BOSSES.map((b) => [b.id, b]));

/** Boss 战软圈：拉开超过此距离 Boss 突进拉近（§7.2） */
export const BOSS_SOFT_LEASH = 900;
/** Boss 战期间常规刷怪倍率 */
export const BOSS_SPAWN_MULT = 0.5;
/** 拖过下一钟声 Boss “提前下班跑路”的掉落倍率 */
export const BOSS_ESCAPE_LOOT_MULT = 0.5;
/**
 * Boss 加班上限（发布前审查修正）：开战超过此秒数未击破 → 提前下班（掉落减半）。
 * 原规则“拖过下一钟声才跑路”意味着弱构筑要顶着 150-180s 的地标全城歇业，
 * 且钟声接力时几乎无缝衔接下一场——地标近乎永久歇业。终 Boss 不适用（无下一钟声，
 * 跑了这局就没有胜负结算路径）。
 */
export const BOSS_OVERTIME_SEC = 90;
