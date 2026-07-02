import type { SaveData } from '../meta/save';
import { FURNITURE, FURNITURE_BY_ID } from '../data/furniture';
import { UNLOCKS } from '../data/unlocks';

/** 开局修正汇总：数值型累加 + 特殊钩子键（GameScene 开局时消费） */
export interface RunStartMods {
  /** startGold / startShield / dashCdPct / dantaCdPct / petAssistLevel / petHealMult / landmarkWeightPct / reviveHpPct */
  mods: Record<string, number>;
  /** 布尔语义钩子：firstRollScience（首次三选一必含科研卡）/ startTakeoutTea（出门自带外带奶茶） */
  hooks: string[];
}

/** 布尔语义的家具 buff 键（进 hooks 而非 mods） */
const HOOK_KEYS = new Set(['firstRollScience', 'startTakeoutTea']);

/**
 * 家具系统（spec §8.1）：金币购买 → 出现在家 → 开局 buff。
 * unlockable 家具需解锁矩阵对应条目达成后才上架（fishTank/medalWall/bigBed）。
 * 写 save.gold/save.furniture；持久化由调用方负责。
 */
export class FurnitureSystem {
  /** 是否已上架（unlockable 家具查解锁矩阵） */
  isAvailable(save: SaveData, id: string): boolean {
    const def = FURNITURE_BY_ID.get(id);
    if (!def) return false;
    if (!def.unlockable) return true;
    const gate = UNLOCKS.find((u) => u.rewardType === 'furniture' && u.rewardId === id);
    return !gate || save.unlocked.includes(gate.id);
  }

  canBuy(save: SaveData, id: string): boolean {
    const def = FURNITURE_BY_ID.get(id);
    if (!def) return false;
    if (save.furniture.includes(id)) return false;
    if (!this.isAvailable(save, id)) return false;
    return save.gold >= def.price;
  }

  buy(save: SaveData, id: string): boolean {
    if (!this.canBuy(save, id)) return false;
    save.gold -= FURNITURE_BY_ID.get(id)!.price;
    save.furniture.push(id);
    return true;
  }

  /** 网购页目录：已上架的家具（含已购标记由 UI 自行判断） */
  catalog(save: SaveData) {
    return FURNITURE.filter((f) => this.isAvailable(save, f.id));
  }

  /** 已购家具的 buff 汇总为 run-start 修正集 */
  runStartMods(save: SaveData): RunStartMods {
    const mods: Record<string, number> = {};
    const hooks: string[] = [];
    for (const id of save.furniture) {
      const def = FURNITURE_BY_ID.get(id);
      if (!def) continue;
      if (HOOK_KEYS.has(def.buff.key)) {
        hooks.push(def.buff.key);
      } else {
        mods[def.buff.key] = (mods[def.buff.key] ?? 0) + def.buff.value;
      }
    }
    return { mods, hooks };
  }
}
