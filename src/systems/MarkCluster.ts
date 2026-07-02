/**
 * 标记分群与批量引爆（spec §5.3，审查 #4 修正）。
 * - 科研系"单细胞测序"一次扫描把命中的敌人分为一群（groupId）
 * - 任何 AOE 命中被标记敌人 → 该群整体引爆一次；同群引爆有冷却（覆盖"同帧去重"且防高频重触发）
 * - 分群数据独立于 StatusManager（marked 状态只是可读位），必须接入对象池 release 流程
 */
const MARK_DURATION = 8;
/** 同群引爆冷却：同帧多路 AOE 命中同群只引爆一次 */
const GROUP_DETONATE_CD = 0.25;

export interface DetonationOrder {
  groupId: number;
  /** 引爆时仍存活且未过期的群成员 */
  memberIds: number[];
}

interface MemberInfo {
  group: number;
  expiresAt: number;
}

export class MarkCluster {
  private members = new Map<number, MemberInfo>();
  private groups = new Map<number, Set<number>>();
  private groupDetonatedAt = new Map<number, number>();
  private nextGroup = 1;

  /** 一次扫描命中的主机分为一群；已属其他群的主机改隶新群 */
  assign(hostIds: number[], now: number): number {
    if (hostIds.length === 0) return -1;
    const groupId = this.nextGroup++;
    const set = new Set<number>();
    for (const id of hostIds) {
      const prev = this.members.get(id);
      if (prev) this.groups.get(prev.group)?.delete(id);
      this.members.set(id, { group: groupId, expiresAt: now + MARK_DURATION });
      set.add(id);
    }
    this.groups.set(groupId, set);
    return groupId;
  }

  isMarked(hostId: number, now: number): boolean {
    const m = this.members.get(hostId);
    return !!m && now < m.expiresAt;
  }

  groupOf(hostId: number): number | null {
    return this.members.get(hostId)?.group ?? null;
  }

  /** 群成员数最多的群（火山图目标选择用） */
  largestGroup(now: number): { groupId: number; memberIds: number[] } | null {
    let best: { groupId: number; memberIds: number[] } | null = null;
    for (const [gid, set] of this.groups) {
      const alive = [...set].filter((id) => this.isMarked(id, now));
      if (alive.length > 0 && (!best || alive.length > best.memberIds.length)) {
        best = { groupId: gid, memberIds: alive };
      }
    }
    return best;
  }

  /**
   * AOE 命中集合 → 待引爆群单（同群去重 + 群引爆 CD）。
   * 调用方负责对每单的 memberIds 结算连锁伤害（占一层 procDepth）。
   */
  collectDetonations(hitIds: number[], now: number): DetonationOrder[] {
    const seen = new Set<number>();
    const orders: DetonationOrder[] = [];
    for (const id of hitIds) {
      const m = this.members.get(id);
      if (!m || now >= m.expiresAt) continue;
      if (seen.has(m.group)) continue;
      seen.add(m.group);
      const lastAt = this.groupDetonatedAt.get(m.group) ?? -Infinity;
      if (now - lastAt < GROUP_DETONATE_CD) continue;
      const set = this.groups.get(m.group);
      if (!set) continue;
      const alive = [...set].filter((mid) => this.isMarked(mid, now));
      if (alive.length === 0) continue;
      this.groupDetonatedAt.set(m.group, now);
      orders.push({ groupId: m.group, memberIds: alive });
    }
    return orders;
  }

  /** 对象池回收前调用，防止 id 复用串群 */
  release(hostId: number): void {
    const m = this.members.get(hostId);
    if (!m) return;
    this.members.delete(hostId);
    const set = this.groups.get(m.group);
    if (set) {
      set.delete(hostId);
      if (set.size === 0) {
        this.groups.delete(m.group);
        this.groupDetonatedAt.delete(m.group);
      }
    }
  }

  /** 周期清理过期成员（每秒级调用即可） */
  prune(now: number): void {
    for (const [id, m] of this.members) {
      if (now >= m.expiresAt) this.release(id);
    }
  }

  clear(): void {
    this.members.clear();
    this.groups.clear();
    this.groupDetonatedAt.clear();
  }
}
