/**
 * 韧性/破防（spec §6）：精英与 Boss 有韧性条；击退/减速/标记类命中积累，
 * 积满 → 破防（眩晕 + broken 状态 + ON_POSTURE_BREAK）。破防期间不再积累。
 * v1 只对 Boss 启用（GameScene 只对 isBoss 主机调用 addPosture）。
 */
export const POSTURE_BREAK_STUN = 2;
export const BROKEN_DURATION = 4;

interface PostureState {
  value: number;
  max: number;
  brokenUntil: number;
}

export class PostureSystem {
  private hosts = new Map<number, PostureState>();

  register(hostId: number, max: number): void {
    this.hosts.set(hostId, { value: 0, max, brokenUntil: -Infinity });
  }

  /** 控制类命中积累韧性；积满返回 'break'（调用方发 ON_POSTURE_BREAK + 施 broken + 眩晕） */
  addPosture(hostId: number, amount: number, now: number): 'break' | null {
    const s = this.hosts.get(hostId);
    if (!s) return null;
    if (now < s.brokenUntil + BROKEN_DURATION) return null; // 破防+破绽期间不积累
    s.value += amount;
    if (s.value >= s.max) {
      s.value = 0;
      s.brokenUntil = now + POSTURE_BREAK_STUN;
      return 'break';
    }
    return null;
  }

  isStunned(hostId: number, now: number): boolean {
    const s = this.hosts.get(hostId);
    return !!s && now < s.brokenUntil;
  }

  /** HUD 读数（0-1） */
  ratio(hostId: number): number {
    const s = this.hosts.get(hostId);
    return s ? s.value / s.max : 0;
  }

  release(hostId: number): void {
    this.hosts.delete(hostId);
  }
}
