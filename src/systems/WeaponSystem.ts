import type { BlessingInstance } from '../data/blessingTypes';
import { magnitude } from '../data/blessingTypes';

export interface TargetRef {
  id: number;
  x: number;
  y: number;
}

type WeaponParams = Record<string, number>;

/**
 * 武器开火指令：由 GameScene 落地为弹幕/特效/伤害（渲染无关）。
 * - scan：扇形收集的目标集合，分群由 GameScene 调 MarkCluster.assign
 * - volcano：目标群选择由 GameScene 调 MarkCluster.largestGroup
 * - orbit_bug 为持续型：不发令，实例/参数经 get()/paramsOf() 暴露
 */
export type FireOrder =
  | { kind: 'projectile'; weapon: 'pipette'; damage: number; target: TargetRef }
  | { kind: 'volley'; weapon: 'cytof'; damage: number; channels: number; speed: number }
  | { kind: 'sweep'; damage: number; radius: number; knockback: number; pull: boolean; healPerEnemy: number }
  | { kind: 'scan'; damage: number; targets: TargetRef[]; params: WeaponParams }
  | { kind: 'volcano'; damage: number; radius: number; params: WeaponParams }
  | { kind: 'clusterPull'; damage: number; pullRadius: number }
  | { kind: 'chain'; damage: number; targets: TargetRef[]; lecturedStacks: number }
  | { kind: 'pulse'; weapon: 'lecture' | 'fur'; damage: number; radius: number; params: WeaponParams }
  | { kind: 'trailDrop'; trail: 'water' | 'ice'; damage: number; radius: number; life: number }
  | { kind: 'mine'; damage: number; radius: number; life: number; stinkStacks: number; split: number }
  | { kind: 'howl'; damage: number; slowSec: number }
  | { kind: 'dantaDash'; damage: number; speed: number }
  | { kind: 'pigCharge'; damage: number; speed: number; postureAdd: number; count: number }
  | { kind: 'nova'; damage: number; radius: number; witherStacks: number; goldChance: number }
  | { kind: 'shove'; damage: number; arcDeg: number; knockback: number; witherStacks: number }
  | { kind: 'wave'; damage: number; speed: number; pierce: number; target: TargetRef };

export interface WeaponContext {
  now: number;
  playerX: number;
  playerY: number;
  /** 本帧是否移动（冰面尾迹触发） */
  playerMoved: boolean;
  /** 是否处于冲刺（自由泳水痕触发） */
  playerDashing: boolean;
  /** 面朝方向（归一化，扇形技能用） */
  facingX: number;
  facingY: number;
  cooldownPct: number;
  /** 半径查询（空间哈希包一层） */
  query(x: number, y: number, r: number): TargetRef[];
  /** 全场敌人（少量遍历用） */
  all(): TargetRef[];
}

interface WeaponState {
  instance: BlessingInstance;
  /** 升阶卡（同 weaponKey，参数覆盖合并，伤害取升阶数值） */
  upgrade?: BlessingInstance;
  nextFire: number;
}

/** 默认武器：移液枪连射（spec §5.4 前置，最近目标） */
export const PIPETTE_INTERVAL = 0.75;
export const PIPETTE_RANGE = 420;
export const PIPETTE_DAMAGE = 10;

/** 升阶乘数参数 → 作用到基参数键的映射（其余升阶参数为覆盖/追加） */
const MULT_MAP: Record<string, string> = {
  radiusMult: 'radius',
  knockbackMult: 'knockback',
  trailWidthMult: 'radius',
  trailLifeMult: 'life',
  stinkMult: 'stinkStacks',
  postureMult: 'postureAdd',
};

export function selectNearest(targets: TargetRef[], x: number, y: number): TargetRef | null {
  let best: TargetRef | null = null;
  let bestD = Infinity;
  for (const t of targets) {
    const d = (t.x - x) ** 2 + (t.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

/** 链击（for 循环）：从最近目标起跳 jumps 次，不重复命中——算法沿用前作 */
export function chainTargets(
  all: TargetRef[],
  fromX: number,
  fromY: number,
  jumps: number,
  range: number,
  jumpRange: number,
): TargetRef[] {
  const pool = all.filter((t) => (t.x - fromX) ** 2 + (t.y - fromY) ** 2 <= range * range);
  const chain: TargetRef[] = [];
  let cx = fromX;
  let cy = fromY;
  let reach = range;
  const used = new Set<number>();
  for (let i = 0; i < jumps; i++) {
    const candidates = pool.filter(
      (t) => !used.has(t.id) && (t.x - cx) ** 2 + (t.y - cy) ** 2 <= reach * reach,
    );
    const next = selectNearest(candidates, cx, cy);
    if (!next) break;
    chain.push(next);
    used.add(next.id);
    cx = next.x;
    cy = next.y;
    reach = jumpRange;
  }
  return chain;
}

/** 扇形目标收集（单细胞测序/拱地）：以 dir 为轴、arcDeg 张角、range 半径 */
export function arcTargets(
  all: TargetRef[],
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  arcDeg: number,
  range: number,
): TargetRef[] {
  const halfRad = (arcDeg * Math.PI) / 360;
  const out: TargetRef[] = [];
  for (const t of all) {
    const dx = t.x - x;
    const dy = t.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 > range * range) continue;
    if (d2 === 0) {
      out.push(t); // 重叠视为命中
      continue;
    }
    const cos = (dx * dirX + dy * dirY) / Math.sqrt(d2);
    if (Math.acos(Math.min(1, Math.max(-1, cos))) <= halfRad) out.push(t);
  }
  return out;
}

/**
 * 武器系统 v2：管理默认移液枪 + weapon 类祝福的冷却与目标选择（渲染无关）。
 * - 升阶卡经 add() 合并到基武器：Mult 参数乘到基参数，其余覆盖，伤害取升阶数值
 * - 目标型武器（移液枪/测序/链击/声波）无目标不发令、不空耗冷却
 * - 尾迹类由移动/冲刺状态触发（dropInterval 节流，不吃冷却缩减）
 */
export class WeaponSystem {
  private weapons: WeaponState[] = [];
  private pipetteNext = 0;

  /** 基技能或升阶卡入列（升阶卡按 upgradeOf 挂到基武器上） */
  add(instance: BlessingInstance): void {
    const def = instance.def;
    if (def.upgradeOf) {
      const base = this.weapons.find((w) => w.instance.def.id === def.upgradeOf);
      if (base) base.upgrade = instance;
      return;
    }
    const existing = this.weapons.find((w) => w.instance.def.id === def.id);
    if (existing) {
      existing.instance = instance; // 升级替换
      return;
    }
    this.weapons.push({ instance, nextFire: 0 });
  }

  has(id: string): boolean {
    return this.weapons.some((w) => w.instance.def.id === id);
  }

  get(id: string): BlessingInstance | undefined {
    return this.weapons.find((w) => w.instance.def.id === id)?.instance;
  }

  /** 升阶合并后的有效参数（orbit_bug 环绕参数、dashDamage/rechargeBonus 等由此读取） */
  paramsOf(id: string): WeaponParams | undefined {
    const w = this.weapons.find((x) => x.instance.def.id === id);
    return w ? this.effectiveParams(w) : undefined;
  }

  update(ctx: WeaponContext): FireOrder[] {
    const orders: FireOrder[] = [];
    const cd = Math.max(0.4, 1 - ctx.cooldownPct);

    // 默认武器：移液枪连射最近目标
    if (ctx.now >= this.pipetteNext) {
      const target = selectNearest(ctx.query(ctx.playerX, ctx.playerY, PIPETTE_RANGE), ctx.playerX, ctx.playerY);
      if (target) {
        this.pipetteNext = ctx.now + PIPETTE_INTERVAL * cd;
        orders.push({ kind: 'projectile', weapon: 'pipette', damage: PIPETTE_DAMAGE, target });
      }
    }

    for (const w of this.weapons) {
      const def = w.instance.def;
      const p = this.effectiveParams(w);
      const dmg = this.damageOf(w, p);
      const interval = (p.interval ?? 2) * cd;
      const ready = ctx.now >= w.nextFire;

      switch (def.weaponKey) {
        case 'sweep_ballet': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({
            kind: 'sweep', damage: dmg, radius: p.radius ?? 120,
            knockback: p.knockback ?? 0, pull: (p.pull ?? 0) > 0, healPerEnemy: p.healPerEnemy ?? 0,
          });
          break;
        }
        case 'scan_sequencing': {
          if (!ready) break;
          let targets = arcTargets(
            ctx.all(), ctx.playerX, ctx.playerY, ctx.facingX, ctx.facingY,
            p.arcDeg ?? 100, p.range ?? 260,
          );
          if (targets.length === 0) break; // 空扫不耗冷却
          if (p.markCap) targets = targets.slice(0, p.markCap);
          w.nextFire = ctx.now + interval;
          orders.push({ kind: 'scan', damage: dmg, targets, params: p });
          break;
        }
        case 'volcano': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({ kind: 'volcano', damage: dmg, radius: p.radius ?? 90, params: p });
          break;
        }
        case 'cluster_pull': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({ kind: 'clusterPull', damage: dmg, pullRadius: p.pullRadius ?? 220 });
          break;
        }
        case 'cytof_channels': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({ kind: 'volley', weapon: 'cytof', damage: dmg, channels: p.channels ?? 5, speed: p.speed ?? 360 });
          break;
        }
        case 'chain_for': {
          if (!ready) break;
          const chain = chainTargets(
            ctx.all(), ctx.playerX, ctx.playerY,
            p.jumps ?? 4, p.range ?? 300, p.jumpRange ?? 160,
          );
          if (chain.length === 0) break; // 无目标不耗冷却
          const targets = p.bounceBack ? [...chain, ...chain.slice(0, -1).reverse()] : chain;
          w.nextFire = ctx.now + interval;
          orders.push({ kind: 'chain', damage: dmg, targets, lecturedStacks: p.lectured ?? 0 });
          break;
        }
        case 'aura_lecture':
        case 'aura_fur': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({
            kind: 'pulse', weapon: def.weaponKey === 'aura_lecture' ? 'lecture' : 'fur',
            damage: dmg, radius: p.radius ?? 120, params: p,
          });
          break;
        }
        case 'mine_poop': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({
            kind: 'mine', damage: dmg, radius: p.radius ?? 60, life: p.life ?? 6,
            stinkStacks: p.stinkStacks ?? 1, split: p.split ?? 1,
          });
          break;
        }
        case 'dash_swim':
        case 'ice_trail': {
          // 尾迹类：冲刺/移动触发，dropInterval 节流（不吃冷却缩减）
          const active = def.weaponKey === 'dash_swim' ? ctx.playerDashing : ctx.playerMoved;
          if (!active || ctx.now < w.nextFire) break;
          w.nextFire = ctx.now + (p.dropInterval ?? 0.25);
          orders.push({
            kind: 'trailDrop', trail: def.weaponKey === 'dash_swim' ? 'water' : 'ice',
            damage: dmg, radius: p.radius ?? 24, life: p.life ?? 2.5,
          });
          break;
        }
        case 'howl': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({ kind: 'howl', damage: dmg, slowSec: p.slowSec ?? 2 });
          break;
        }
        case 'dante_dash': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({ kind: 'dantaDash', damage: dmg, speed: p.speed ?? 700 });
          break;
        }
        case 'pig_charge': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({
            kind: 'pigCharge', damage: dmg, speed: p.speed ?? 520,
            postureAdd: p.postureAdd ?? 20, count: p.count ?? 1,
          });
          break;
        }
        case 'pig_nova': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({
            kind: 'nova', damage: dmg, radius: p.radius ?? 110,
            witherStacks: p.witherStacks ?? 1, goldChance: p.goldChance ?? 0,
          });
          break;
        }
        case 'pig_shove': {
          if (!ready) break;
          w.nextFire = ctx.now + interval;
          orders.push({
            kind: 'shove', damage: dmg, arcDeg: p.arcDeg ?? 120,
            knockback: p.knockback ?? 160, witherStacks: p.witherStacks ?? 1,
          });
          break;
        }
        case 'hum_wave': {
          if (!ready) break;
          const target = selectNearest(ctx.all(), ctx.playerX, ctx.playerY);
          if (!target) break; // 无目标不耗冷却
          w.nextFire = ctx.now + interval;
          orders.push({ kind: 'wave', damage: dmg, speed: p.speed ?? 380, pierce: p.pierce ?? 8, target });
          break;
        }
        // orbit_bug 为持续环绕型：GameScene 每帧经 get()/paramsOf() 读取（无冷却指令）
      }
    }
    return orders;
  }

  // ── internals ──

  /** 基参数 + 升阶参数合并：Mult 键乘到映射的基参数，其余覆盖/追加 */
  private effectiveParams(w: WeaponState): WeaponParams {
    const out: WeaponParams = { ...(w.instance.def.weaponParams ?? {}) };
    const up = w.upgrade?.def.weaponParams;
    if (!up) return out;
    for (const [k, v] of Object.entries(up)) {
      const target = MULT_MAP[k];
      if (target) out[target] = (out[target] ?? 1) * v;
      else out[k] = v;
    }
    return out;
  }

  /**
   * 伤害：升阶后取升阶卡数值，并继承基卡稀有度倍率（取两者较高档）。
   * 升阶卡自身 rarityScale 全为 FLAT——若不用基卡的 rarityScale 折算，
   * 史诗/稀有基卡进化后伤害反而低于 L3 基卡（Task 18 平衡审查遗留 bug）。
   */
  private damageOf(w: WeaponState, p: WeaponParams): number {
    let base: number;
    if (w.upgrade) {
      const rarity = Math.max(w.upgrade.rarity, w.instance.rarity) as 0 | 1 | 2;
      base = w.upgrade.def.levelValues[w.upgrade.level - 1] * w.instance.def.rarityScale[rarity];
    } else {
      base = magnitude(w.instance);
    }
    return base * (p.dmgMult ?? 1);
  }
}
