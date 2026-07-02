import type { TargetRef } from './WeaponSystem';

export type PetStateId = 'seek' | 'attack' | 'return' | 'fluffed';

export interface PetContext {
  now: number;
  petX: number;
  petY: number;
  playerX: number;
  playerY: number;
  /** 玩家本帧是否移动（贴身回血要求玩家静止） */
  playerMoved: boolean;
  /** 最近敌人（GameScene 查好传入；无则 null） */
  nearestEnemy: TargetRef | null;
}

/** 行为意图：位置推进/伤害结算/回血由 GameScene 落地 */
export type PetIntent =
  | { kind: 'moveTo'; x: number; y: number }
  | { kind: 'attack'; target: TargetRef; damage: number }
  | { kind: 'heal'; amount: number }
  | { kind: 'idle' };

/** 追击半径：敌人离玩家 300px 内才出击（拴绳圈） */
export const PET_SEEK_RANGE = 300;
/** 扑咬距离 */
export const PET_ATTACK_RANGE = 36;
export const PET_ATTACK_CD = 0.9;
/** 低伤基准（猫猫协力 petPowerPct 放大） */
export const PET_BITE_DAMAGE = 6;
/** 粘人回血距离：贴身 <40px */
export const PET_STICKY_RANGE = 40;
export const PET_HEAL_INTERVAL = 1.0;
export const PET_HEAL_AMOUNT = 1;
/** 受击炸毛：3s 不攻击 */
export const PET_FLUFF_DURATION = 3;

/**
 * 小小猫状态机（spec §10 PetSystem，纯逻辑无头）：
 * seek（追最近敌）→ attack（0.9s CD 扑咬）→ return（回玩家身边）→ 粘人回血；
 * 受击炸毛 3s 只回位不攻击。返回意图，位置推进由 GameScene。
 */
export class PetSystem {
  state: PetStateId = 'return';
  private nextAttack = 0;
  private nextHeal = 0;
  private fluffedUntil = -Infinity;
  private powerPct = 0;
  private healMult = 1;

  /** 猫猫协力/猫爬架：扑咬强化百分比 */
  setPower(pct: number): void {
    this.powerPct = pct;
  }

  /** 鱼缸（×2）/小小猫羁绊 Lv2（+5%）：回血倍率 */
  setHealMult(mult: number): void {
    this.healMult = mult;
  }

  /** 宠物受击 → 炸毛 */
  onHit(now: number): void {
    this.fluffedUntil = now + PET_FLUFF_DURATION;
    this.state = 'fluffed';
  }

  update(ctx: PetContext): PetIntent {
    // 炸毛中：只回位不攻击
    if (ctx.now < this.fluffedUntil) {
      this.state = 'fluffed';
      return { kind: 'moveTo', x: ctx.playerX, y: ctx.playerY };
    }

    const e = ctx.nearestEnemy;
    if (e && dist2(e.x - ctx.playerX, e.y - ctx.playerY) <= PET_SEEK_RANGE ** 2) {
      // 出击：敌人在拴绳圈内
      if (dist2(e.x - ctx.petX, e.y - ctx.petY) <= PET_ATTACK_RANGE ** 2) {
        this.state = 'attack';
        if (ctx.now >= this.nextAttack) {
          this.nextAttack = ctx.now + PET_ATTACK_CD;
          return { kind: 'attack', target: e, damage: PET_BITE_DAMAGE * (1 + this.powerPct) };
        }
        return { kind: 'idle' }; // 挥爪冷却中
      }
      this.state = 'seek';
      return { kind: 'moveTo', x: e.x, y: e.y };
    }

    // 无威胁：回玩家身边
    this.state = 'return';
    if (dist2(ctx.playerX - ctx.petX, ctx.playerY - ctx.petY) <= PET_STICKY_RANGE ** 2) {
      // 粘人回血：贴身且玩家静止
      if (!ctx.playerMoved && ctx.now >= this.nextHeal) {
        this.nextHeal = ctx.now + PET_HEAL_INTERVAL;
        return { kind: 'heal', amount: PET_HEAL_AMOUNT * this.healMult };
      }
      return { kind: 'idle' };
    }
    return { kind: 'moveTo', x: ctx.playerX, y: ctx.playerY };
  }
}

function dist2(dx: number, dy: number): number {
  return dx * dx + dy * dy;
}
