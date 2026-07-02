/**
 * 冲刺与完美闪避（spec §6）：Space 冲刺，2 充能/4s 回充/0.25s 无敌帧；
 * 无敌帧内吃到攻击判定 → 完美闪避（每次冲刺最多一次）。只奖不罚。
 */
export const DASH_INVULN = 0.25;
export const DASH_DISTANCE = 150;

export class DashSystem {
  maxCharges = 2;
  rechargeSec = 4;
  private charges: number;
  private rechargeAt = 0;
  private invulnUntil = -Infinity;
  private dodgeConsumed = true;

  constructor() {
    this.charges = this.maxCharges;
  }

  get currentCharges(): number {
    return this.charges;
  }

  /** 每帧调用推进回充 */
  update(now: number): void {
    if (this.charges < this.maxCharges && now >= this.rechargeAt) {
      this.charges++;
      this.rechargeAt = now + this.rechargeSec;
    }
  }

  tryDash(now: number): boolean {
    if (this.charges <= 0) return false;
    if (this.charges === this.maxCharges) this.rechargeAt = now + this.rechargeSec;
    this.charges--;
    this.invulnUntil = now + DASH_INVULN;
    this.dodgeConsumed = false;
    return true;
  }

  isInvuln(now: number): boolean {
    return now < this.invulnUntil;
  }

  /** 无敌窗内被攻击判定命中时调用；每次冲刺只触发一次完美闪避 */
  onOverlapDuringInvuln(now: number): 'perfect_dodge' | null {
    if (!this.isInvuln(now) || this.dodgeConsumed) return null;
    this.dodgeConsumed = true;
    return 'perfect_dodge';
  }

  /** 韧带拉伸等祝福：充能上限+ */
  addMaxCharge(n: number): void {
    this.maxCharges += n;
    this.charges = Math.min(this.charges + n, this.maxCharges);
  }

  refund(now: number): void {
    this.charges = Math.min(this.maxCharges, this.charges + 1);
    void now;
  }
}
