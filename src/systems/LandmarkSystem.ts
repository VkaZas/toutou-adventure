import type { Rng } from '../core/rng';

/**
 * 地标交互管理（spec §3.3，审查 #2/#5 修正）：
 * 奖励型地标每局限次；Boss 战全体歇业；T 站 delay 掷骰；TJ 断货掷骰。
 * 地标 uid 来自 ChunkMap（chunk 唯一），同一地标重复进入按类型规则处理。
 */
export type EnterResult =
  | { kind: 'teashop_open' }
  | { kind: 'reward' }
  | { kind: 'event'; event: string }
  | { kind: 'closed'; reason: 'boss' | 'visited' }
  | { kind: 'exhausted' };

export interface LandmarkLimits {
  /** 类型 → 每局限次（undefined = 无限） */
  [type: string]: number | undefined;
}

const T_DELAY_CHANCE = 0.15;
const TJ_OUT_OF_STOCK = 0.2;

export class LandmarkSystem {
  private usedPerType = new Map<string, number>();
  private visitedUids = new Set<string>();
  private bossLockdown = false;
  /** 已发现地标（小地图/传送目标） */
  discovered: { uid: string; type: string; x: number; y: number }[] = [];

  constructor(
    private limits: LandmarkLimits,
    private rng: Rng,
  ) {}

  discover(uid: string, type: string, x: number, y: number): void {
    if (this.discovered.some((d) => d.uid === uid)) return;
    this.discovered.push({ uid, type, x, y });
  }

  /** 浮动原点平移时同步已发现地标坐标 */
  shiftOrigin(dx: number, dy: number): void {
    for (const d of this.discovered) {
      d.x += dx;
      d.y += dy;
    }
  }

  setBossLockdown(on: boolean): void {
    this.bossLockdown = on;
  }

  get lockdown(): boolean {
    return this.bossLockdown;
  }

  enter(uid: string, type: string): EnterResult {
    if (this.bossLockdown) return { kind: 'closed', reason: 'boss' };
    const limit = this.limits[type];
    if (limit !== undefined) {
      const used = this.usedPerType.get(type) ?? 0;
      if (used >= limit) return { kind: 'exhausted' };
    }
    if (type !== 'teashop' && type !== 'dunkin' && this.visitedUids.has(uid)) {
      return { kind: 'closed', reason: 'visited' };
    }
    this.visitedUids.add(uid);
    if (limit !== undefined) this.usedPerType.set(type, (this.usedPerType.get(type) ?? 0) + 1);

    // 类型键以 landmarks.ts 的地标 id 为准（tStation/traderJoes）——
    // 发布前审查修正：原小写 'tstation'/'tjs' 永远匹配不上，delay/断货事件形同虚设
    switch (type) {
      case 'teashop':
      case 'dunkin':
        return { kind: 'teashop_open' };
      case 'tStation':
        return this.rng.chance(T_DELAY_CHANCE) ? { kind: 'event', event: 'red_line_delay' } : { kind: 'reward' };
      case 'traderJoes':
        return this.rng.chance(TJ_OUT_OF_STOCK) ? { kind: 'event', event: 'out_of_stock' } : { kind: 'reward' };
      default:
        return { kind: 'reward' };
    }
  }

  /** 剩余次数（HUD 提示用） */
  remaining(type: string): number {
    const limit = this.limits[type];
    if (limit === undefined) return Infinity;
    return Math.max(0, limit - (this.usedPerType.get(type) ?? 0));
  }

  /**
   * T 站传送目标：最近的未访问地标优先，否则最近的奶茶店（审查 #10 简化：单键、无选择 UI）。
   * 返回 null = 无可用目标（原地补偿）。
   */
  pickTeleportTarget(fromX: number, fromY: number, currentUid: string): { x: number; y: number; uid: string } | null {
    const candidates = this.discovered.filter((d) => d.uid !== currentUid && d.type !== 'tStation');
    if (candidates.length === 0) return null;
    const unvisited = candidates.filter((d) => !this.visitedUids.has(d.uid));
    const pool = unvisited.length > 0 ? unvisited : candidates;
    let best = pool[0];
    let bestD = Infinity;
    for (const d of pool) {
      const dist = (d.x - fromX) ** 2 + (d.y - fromY) ** 2;
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return { x: best.x, y: best.y, uid: best.uid };
  }
}
