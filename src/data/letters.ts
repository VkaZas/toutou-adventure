// 邮筒信件（spec §8.4）：打包进构建的信，按发现顺序开出；日期信按真实日期解锁；
// 终信集齐前 3 封解锁。家中信箱页回看。
//
// ✍️ 给 vkazas 的替换指南（她看不到这段）：
//   1. 直接改下面每封信的 body（\n 换行），落款随意
//   2. 日期信：把 dateLock 的 '00-00' 改成真实 'MM-DD'（如生日 '03-14'）——
//      当天邮筒必刷且发光；'00-00' 表示休眠（永不出现）
//   3. 改完 npm run build，把 dist 推到 gh-pages 分支即上线

export interface LetterDef {
  id: string;
  title: string;
  /** 一屏文字 */
  body: string;
  /** 信件小图（预留，当前纯文字渲染） */
  image: string;
  /** 发现顺序（普通信按此序开出） */
  order: number;
  /** 按真实日期解锁：'MM-DD'（当天邮筒必刷且发光）。'00-00' = 休眠待配置 */
  dateLock?: string;
  /** 终信：集齐前 N 封后解锁 */
  finalGate?: boolean;
  /** 待 vkazas 亲笔替换的标记（不影响展示） */
  placeholder?: boolean;
}

export const LETTERS: LetterDef[] = [
  {
    id: 'letter1', title: '第一封信', order: 1, image: 'letter_img_1', placeholder: true,
    body: '头头：\n\n如果你捡到这封信，说明你已经在下班的路上了。\n\n今天不管实验顺不顺、老板讲不讲理，\n反正走到这个邮筒的人是你，很了不起。\n\n路上小心火鸡。它们知道自己在波士顿没有天敌。\n\n—— V',
  },
  {
    id: 'letter2', title: '第二封信', order: 2, image: 'letter_img_2', placeholder: true,
    body: '头头：\n\n听说你今天又喝了一杯奶茶。\n没事，我记账上了。\n账本在蛋挞那儿，它说它不识字。\n\n多喝水（奶茶算半杯水）。\n\n—— V',
  },
  {
    id: 'letter3', title: '第三封信', order: 3, image: 'letter_img_3', placeholder: true,
    body: '头头：\n\n通报两件家事：\n一、蛋挞半夜又跑酷了，路线已用猫毛标注在沙发上。\n二、小小猫在你出门后盯着门口坐了十分钟，然后去吃了两口饭，又回来坐着。\n\n它们都在等你。我也是。\n早点回家。\n\n—— V',
  },
  {
    // 日期信槽 1（生日）：dateLock 填真实日期后生效
    id: 'letterBirthday', title: '特别的一天', order: 101, image: 'letter_img_bday',
    dateLock: '00-00', placeholder: true,
    body: '头头：\n\n今天的火鸡都休战，奶茶都免单（游戏里的话）。\n\n生日快乐。\n愿新的一岁里，测序永远一遍过，\n老板的需求永远合理（好吧这条是许愿）。\n\n—— V',
  },
  {
    // 日期信槽 2（纪念日）：dateLock 填真实日期后生效
    id: 'letterAnniversary', title: '纪念日', order: 102, image: 'letter_img_anniv',
    dateLock: '00-00', placeholder: true,
    body: '头头：\n\n还记得今天吗？\n我记得。证据是你现在正拿着这封信。\n\n为了写进这个游戏，我把日子核对了三遍，\n比对实验数据都认真。\n\n—— V',
  },
  {
    // 终信：集齐前 3 封解锁
    id: 'letterFinal', title: '最后一封信', order: 999, finalGate: true,
    image: 'letter_img_final', placeholder: true,
    body: '头头：\n\n你把前面的信都找到了。\n这个游戏里所有的怪、所有的奶茶店、\n每一只猪和每一句台词，都是为你一个人做的。\n\n至于最想说的那句话——\n要当面说。\n\n—— V',
  },
];

export const LETTER_BY_ID = new Map(LETTERS.map((l) => [l.id, l]));

/** 终信解锁所需的前置信件数（§8.4） */
export const FINAL_LETTER_REQUIRES = 3;
