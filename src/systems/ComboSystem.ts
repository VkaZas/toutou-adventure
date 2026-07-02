/**
 * 连击"下班进度"槽（spec §6）：2.5s 续杀，档位 25/50/100/200；受击扣半不清零。
 * 档位事件由 GameScene 转发为 ON_COMBO_TIER + 播报。
 */
export const COMBO_WINDOW = 2.5;
export const COMBO_TIERS = [25, 50, 100, 200] as const;
export const COMBO_TIER_LINES = ['小有产出！', '数据翻倍！', '绩效拉满！', '年度最佳员工！！'];

export class ComboSystem {
  count = 0;
  private lastKillAt = -Infinity;
  private reachedTiers = new Set<number>();

  /** 击杀时调用；返回新达成的档位（无则 null） */
  onKill(now: number): number | null {
    if (now - this.lastKillAt > COMBO_WINDOW) {
      this.count = 0;
      this.reachedTiers.clear();
    }
    this.lastKillAt = now;
    this.count++;
    for (const tier of COMBO_TIERS) {
      if (this.count >= tier && !this.reachedTiers.has(tier)) {
        this.reachedTiers.add(tier);
        return tier;
      }
    }
    return null;
  }

  /** 受击扣半不清零（休闲减挫败） */
  onHurt(): void {
    this.count = Math.floor(this.count / 2);
    // 掉档：低于档位的成就位重开，可再次触发
    for (const tier of [...this.reachedTiers]) {
      if (this.count < tier) this.reachedTiers.delete(tier);
    }
  }

  /** 窗口过期检查（HUD 显示衰减用） */
  isActive(now: number): boolean {
    return this.count > 0 && now - this.lastKillAt <= COMBO_WINDOW;
  }

  /** 当前档位带来的增益（拾取范围/金币掉率） */
  tierBonus(): { pickupPct: number; goldPct: number } {
    const tiers = this.reachedTiers.size;
    return { pickupPct: tiers * 0.1, goldPct: tiers * 0.02 };
  }

  reset(): void {
    this.count = 0;
    this.reachedTiers.clear();
    this.lastKillAt = -Infinity;
  }
}
