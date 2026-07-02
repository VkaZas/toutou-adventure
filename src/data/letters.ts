// 邮筒信件（spec §8.4）：打包进构建的信，按发现顺序开出；若干封按真实日期解锁；
// 最后一封集齐前 3 封解锁。家中信箱页回看。
// ⚠️ 全部为占位稿（待 vkazas 亲笔）——上线前由 vkazas 提供真实内容与日期直接替换本表。

export interface LetterDef {
  id: string;
  title: string;
  /** 一屏文字（占位稿标注“待 vkazas 亲笔”） */
  body: string;
  /** 信件小图（pro 档生成 §11） */
  image: string;
  /** 发现顺序（普通信按此序开出） */
  order: number;
  /** 按真实日期解锁：'MM-DD'（当天邮筒必刷且发光）。占位 '01-01'，待替换 */
  dateLock?: string;
  /** 终信：集齐前 N 封后解锁（走解锁矩阵 u_letterFinal） */
  finalGate?: boolean;
  /** 占位稿标记：true=待 vkazas 亲笔替换 */
  placeholder: true;
}

export const LETTERS: LetterDef[] = [
  {
    id: 'letter1', title: '第一封信', order: 1, image: 'letter_img_1', placeholder: true,
    body: '【占位稿·待 vkazas 亲笔】\n头头：\n如果你捡到这封信，说明你已经在下班的路上了。\n路上小心火鸡。\n—— V',
  },
  {
    id: 'letter2', title: '第二封信', order: 2, image: 'letter_img_2', placeholder: true,
    body: '【占位稿·待 vkazas 亲笔】\n头头：\n听说你今天又喝了一杯奶茶。\n没事，我记账上了。\n—— V',
  },
  {
    id: 'letter3', title: '第三封信', order: 3, image: 'letter_img_3', placeholder: true,
    body: '【占位稿·待 vkazas 亲笔】\n头头：\n蛋挞半夜又跑酷了，路线已标注在冰箱上。\n早点回家。\n—— V',
  },
  {
    // 日期信槽 1（生日）：日期占位 '01-01'，待 vkazas 提供真实日期
    id: 'letterBirthday', title: '特别的一天', order: 101, image: 'letter_img_bday',
    dateLock: '01-01', placeholder: true,
    body: '【占位稿·待 vkazas 亲笔】\n（这封信只在某个特别的日子出现。）\n生日快乐，头头。\n—— V',
  },
  {
    // 日期信槽 2（纪念日）：日期占位 '01-01'，待 vkazas 提供真实日期
    id: 'letterAnniversary', title: '纪念日', order: 102, image: 'letter_img_anniv',
    dateLock: '01-01', placeholder: true,
    body: '【占位稿·待 vkazas 亲笔】\n（这封信只在某个值得纪念的日子出现。）\n还记得今天吗？\n—— V',
  },
  {
    // 终信：集齐前 3 封解锁（unlocks.ts u_letterFinal → rewardId 'letterFinal'）
    id: 'letterFinal', title: '最后一封信', order: 999, finalGate: true,
    image: 'letter_img_final', placeholder: true,
    body: '【占位稿·待 vkazas 亲笔】\n头头：\n你把前面的信都找到了。\n那接下来这句话，要当面说。\n—— V',
  },
];

export const LETTER_BY_ID = new Map(LETTERS.map((l) => [l.id, l]));

/** 终信解锁所需的前置信件数（§8.4） */
export const FINAL_LETTER_REQUIRES = 3;
