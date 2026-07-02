import type { SaveStore } from '../meta/save';
import type { StatKey } from '../data/unlocks';

/**
 * 行为统计（spec §8.2 解锁矩阵地基）：
 * 全部统计写入 SaveData.unlockStats 并立即持久化——局中崩溃/关页也不丢进度。
 * 键集以 unlocks.ts 的 STAT_KEYS 为唯一合法枚举。
 */
export class StatTracker {
  constructor(private store: SaveStore) {}

  inc(key: StatKey, n = 1): void {
    const s = this.store.load();
    s.unlockStats[key] = (s.unlockStats[key] ?? 0) + n;
    this.store.persist(s);
  }

  get(key: StatKey): number {
    return this.store.load().unlockStats[key] ?? 0;
  }
}
