import type { SaveData } from '../meta/save';
import { UNLOCKS, type UnlockDef } from '../data/unlocks';

export interface UnlockProgress {
  def: UnlockDef;
  /** 当前统计值（钳到阈值） */
  progress: number;
  /** 完成比例 0..1 */
  ratio: number;
}

/**
 * 解锁矩阵（spec §8.2）：22 条全可见带进度条。
 * check() 在结算/回家时调用：新达成的写入 save.unlocked 并返回（每条只触发一次）。
 * 持久化由调用方负责（与 StatTracker 的 store 同一份 save）。
 */
export class UnlockRegistry {
  /** 扫描全部解锁条，返回本次新达成的；同时写入 save.unlocked */
  check(save: SaveData): UnlockDef[] {
    const fresh: UnlockDef[] = [];
    for (const u of UNLOCKS) {
      if (save.unlocked.includes(u.id)) continue;
      if ((save.unlockStats[u.statKey] ?? 0) >= u.threshold) {
        save.unlocked.push(u.id);
        fresh.push(u);
      }
    }
    return fresh;
  }

  isUnlocked(save: SaveData, id: string): boolean {
    return save.unlocked.includes(id);
  }

  /** 已解锁技能/属性卡 id 列表（BlessingPool 构造参数 unlockedIds 的来源） */
  unlockedBlessingIds(save: SaveData): string[] {
    return UNLOCKS.filter(
      (u) =>
        save.unlocked.includes(u.id) &&
        (u.rewardType === 'blessing' || u.rewardType === 'attrCard' || u.rewardType === 'hidden'),
    ).map((u) => u.rewardId);
  }

  /** 离完成最近的 n 条（结算页高亮，按完成比例降序，排除已达成） */
  nearest(save: SaveData, n = 2): UnlockProgress[] {
    const open = UNLOCKS.filter((u) => !save.unlocked.includes(u.id)).map((u) => {
      const raw = save.unlockStats[u.statKey] ?? 0;
      const progress = Math.min(raw, u.threshold);
      return { def: u, progress, ratio: progress / u.threshold };
    });
    open.sort((a, b) => b.ratio - a.ratio);
    return open.slice(0, n);
  }
}
