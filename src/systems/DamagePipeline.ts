import type { StatusHost } from './StatusManager';
import { StatusManager } from './StatusManager';
import type { Rng } from '../core/rng';
import { BROKEN_MULT } from '../data/statusDefs';

export type DamageType = 'melee' | 'fire' | 'lightning' | 'bolt' | 'frost' | 'soul' | 'dot';

export interface DamageCtx {
  base: number;
  atkPct: number;
  critChance: number;
  critMult: number;
  damageType: DamageType;
  source: 'player' | 'proc';
  procDepth: number;
}

export interface CalcModifier {
  id: string;
  when: (target: StatusHost, ctx: DamageCtx, sm: StatusManager) => boolean;
  mult: number;
  /** 动态乘区（如众神之眷按状态数缩放）；存在时覆盖 mult */
  dynMult?: (target: StatusHost, ctx: DamageCtx, sm: StatusManager) => number;
}

/**
 * 伤害结算管线（spec §3.3）：
 * 基础 × (1+攻击%) × 暴击倍率 × Π(条件乘区) 。
 * 感电目标必暴（消耗 1 层，joltPreserve 时不消耗）；
 * 暴击率 >100% 的部分按 2:1 转化为暴击伤害。
 */
export class DamagePipeline {
  private modifiers = new Map<string, CalcModifier>();

  /** 雷霆余韵：暴击不消耗感电层数 */
  joltPreserve = false;

  addModifier(m: CalcModifier): void {
    this.modifiers.set(m.id, m);
  }

  removeModifier(id: string): void {
    this.modifiers.delete(id);
  }

  resolve(
    target: StatusHost,
    ctx: DamageCtx,
    sm: StatusManager,
    rng: Rng,
  ): { amount: number; isCrit: boolean } {
    let amount = ctx.base * (1 + ctx.atkPct);

    // 条件乘区先按"命中瞬间"的状态求值——必须在感电消耗之前，
    // 否则读感电的乘区（等离子风暴）永远看不到触发它的那次命中
    for (const m of this.modifiers.values()) {
      if (m.when(target, ctx, sm)) amount *= m.dynMult ? m.dynMult(target, ctx, sm) : m.mult;
    }

    // 破绽：受伤 ×1.5（spec §5.2，内建乘区）
    if (sm.has(target, 'broken')) amount *= BROKEN_MULT;

    // 暴击判定：被说教/破绽必暴（不消耗）> 感电必暴（消耗层）> 常规判定；超暴击溢出统一转化
    let critMult = ctx.critMult;
    if (ctx.critChance > 1) critMult += (ctx.critChance - 1) / 2; // 超暴击 2:1 转暴伤
    let isCrit = false;
    if (sm.has(target, 'lectured') || sm.has(target, 'broken')) {
      isCrit = true;
    } else if (sm.has(target, 'jolt')) {
      isCrit = true;
      if (!this.joltPreserve) sm.consumeStack(target, 'jolt');
    } else if (ctx.critChance >= 1) {
      isCrit = true;
    } else {
      isCrit = rng.chance(ctx.critChance);
    }
    if (isCrit) amount *= critMult;

    return { amount, isCrit };
  }
}
