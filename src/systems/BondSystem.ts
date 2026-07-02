import type { SaveData } from '../meta/save';
import { BONDS, BOND_PER_RUN_CAP, type BondTrackId, type BondLevel } from '../data/bonds';
import type { SourceId } from '../data/blessingTypes';

/** 一次选卡记录（GameScene 在 take 时收集，结算时喂给 settleRun） */
export interface CardPick {
  source: SourceId | 'duo' | 'generic';
  isLegendary?: boolean;
  /** duo 卡按 duoPair 拆成两条 pick（每个涉及来源一条） */
  isDuo?: boolean;
}

export interface BondSettlement {
  /** 各轨本局实际增量（封顶后） */
  gains: Record<BondTrackId, number>;
  /** 本局新达成的等级（含奖励定义，供结算页展示与发放） */
  newLevels: { track: BondTrackId; level: BondLevel }[];
}

/** 选卡点数：普通 +1 / duo +2 / 传奇 +3 */
const PICK_POINTS = { normal: 1, duo: 2, legendary: 3 } as const;
/** 小小猫轨换算：每 10 次宠物击杀 +1、每 5 次粘人回血 tick +1 */
const KITTEN_KILLS_PER_POINT = 10;
const KITTEN_HEALS_PER_POINT = 5;

/**
 * 羁绊系统（spec §8.3）：4 轨 × 3 级，选卡喂点数，每局每轨上限 +6。
 * vkazas/蛋挞/野猪轨吃对应来源选卡；小小猫轨由 petKills/petHeals 换算。
 * settleRun 写 save.bonds 并返回增量 + 新达成等级；持久化由调用方负责。
 */
export class BondSystem {
  settleRun(
    save: SaveData,
    cardPicks: CardPick[],
    pet: { petKills: number; petHeals: number } = { petKills: 0, petHeals: 0 },
  ): BondSettlement {
    const raw: Record<BondTrackId, number> = { vkazas: 0, danta: 0, boar: 0, kitten: 0 };
    for (const p of cardPicks) {
      if (p.source !== 'vkazas' && p.source !== 'danta' && p.source !== 'boar') continue;
      raw[p.source] += p.isLegendary
        ? PICK_POINTS.legendary
        : p.isDuo
          ? PICK_POINTS.duo
          : PICK_POINTS.normal;
    }
    raw.kitten =
      Math.floor(pet.petKills / KITTEN_KILLS_PER_POINT) +
      Math.floor(pet.petHeals / KITTEN_HEALS_PER_POINT);

    const gains = { ...raw };
    const newLevels: BondSettlement['newLevels'] = [];
    for (const bond of BONDS) {
      const track = bond.id;
      gains[track] = Math.min(raw[track], BOND_PER_RUN_CAP);
      const before = save.bonds[track] ?? 0;
      const after = before + gains[track];
      save.bonds[track] = after;
      for (const lv of bond.levels) {
        const need = bond.thresholds[lv.level - 1];
        if (before < need && after >= need) newLevels.push({ track, level: lv });
      }
    }
    return { gains, newLevels };
  }

  /** 当前等级（0..3） */
  levelOf(save: SaveData, track: BondTrackId): number {
    const bond = BONDS.find((b) => b.id === track);
    if (!bond) return 0;
    const pts = save.bonds[track] ?? 0;
    let lv = 0;
    for (const t of bond.thresholds) if (pts >= t) lv++;
    return lv;
  }

  /** 已达 Lv2 的微被动汇总（key → value，进 run-start 修正） */
  passives(save: SaveData): Record<string, number> {
    const out: Record<string, number> = {};
    for (const bond of BONDS) {
      const lv = this.levelOf(save, bond.id);
      for (const level of bond.levels) {
        if (level.passive && lv >= level.level) {
          out[level.passive.key] = (out[level.passive.key] ?? 0) + level.passive.value;
        }
      }
    }
    return out;
  }
}
