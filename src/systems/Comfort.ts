import type { SaveData } from '../meta/save';
import { PIG_PITY_RUNS } from '../data/charms';

/** 一局的结算输入（GameScene → ResultScene 传入） */
export interface RunResult {
  /** 本局总获得金币（局内消费不影响带回，spec §4） */
  goldEarned: number;
  won: boolean;
  /** 当日日期串（如 '2026-07-02'，测试可注入） */
  date: string;
  /** 本局是否掉落新猪玩具（猪保底计数用） */
  newPigFound?: boolean;
}

export interface ComfortSettlement {
  /** 最终带回金币（各系数已乘） */
  goldFinal: number;
  /**
   * 触发的防挫败项（spec §8.6）：
   * overtime_pay=败局加班费 +20% / morning_bonus=每日首局 ×1.5 /
   * bento_next=连败 2 局，下局爱心便当 / pig_pity=猪玩具保底已激活
   */
  comforts: string[];
}

/** 带回比例（spec §4：局外带回 = 本局总获得 ×70%） */
const TAKE_HOME_RATE = 0.7;
/** 加班费：败局金币 +20% */
const OVERTIME_MULT = 1.2;
/** 早安头头：每日首局金币 ×1.5 */
const MORNING_MULT = 1.5;
/** 爱心便当触发线：连败 2 局 */
const BENTO_LOSSES = 2;

/**
 * 防挫败四件套结算（spec §8.6）：写 save.gold/streak/daily.date，持久化由调用方负责。
 * 顺序固定：先算金币系数，再更新连败/猪 drought 计数。
 */
export function settleRunRewards(save: SaveData, run: RunResult): ComfortSettlement {
  const comforts: string[] = [];

  // ── 金币：带回 70% × 加班费 × 早安头头 ──
  const firstOfDay = save.daily.date !== run.date;
  save.daily.date = run.date;
  let gold = run.goldEarned * TAKE_HOME_RATE;
  if (!run.won) {
    gold *= OVERTIME_MULT;
    comforts.push('overtime_pay');
  }
  if (firstOfDay) {
    gold *= MORNING_MULT;
    comforts.push('morning_bonus');
  }
  const goldFinal = Math.round(gold);
  save.gold += goldFinal;

  // ── 爱心便当：连败 2 局 → 下局开局奶茶 + 重掷 +1（hasBento 读取）──
  save.streak.losses = run.won ? 0 : save.streak.losses + 1;
  if (save.streak.losses >= BENTO_LOSSES) comforts.push('bento_next');

  // ── 猪玩具保底：连续 5 局未掉新猪 → 下局必掉（pigPityActive 读取）──
  save.streak.pigDrought = run.newPigFound ? 0 : save.streak.pigDrought + 1;
  if (save.streak.pigDrought >= PIG_PITY_RUNS) comforts.push('pig_pity');

  return { goldFinal, comforts };
}

/** 下局开局是否发爱心便当（开局奶茶 + 重掷 +1，"头头辛苦了"） */
export function hasBento(save: SaveData): boolean {
  return save.streak.losses >= BENTO_LOSSES;
}

/** 猪玩具保底是否激活（本局掉落判定必出新猪） */
export function pigPityActive(save: SaveData): boolean {
  return save.streak.pigDrought >= PIG_PITY_RUNS;
}
