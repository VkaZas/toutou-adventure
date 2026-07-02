import type { Rng } from '../core/rng';
import { SPAWN_PHASES, TIMELINE, type TimelineEvent } from '../data/waves';
import { AFFIXES, ELITE_CHANCE_START, ELITE_CHANCE_END } from '../data/enemies';
import { RUN_DURATION } from '../data/waves';

export interface SpawnRequest {
  type: string;
  /** 词缀精英升格（1% → 4% 随时间，spec §7.1）；null = 普通 */
  affixId: string | null;
}

/**
 * 刷怪导演 v2（spec §2/§7.1）：waves.ts 时间线 + 词缀精英升格 + 街区/天气/契约/Boss 倍率。
 * 纯逻辑无渲染依赖；时间只吃 GameScene 累计 gameTime。
 */
export class SpawnDirector {
  /** 时间线事件出口：bell/breather/boss，由 GameScene 订阅 */
  onEvent: ((e: TimelineEvent) => void) | null = null;

  private fired = new Set<TimelineEvent>();
  private spawnDebt = 0;
  private suppressedUntil = 0;
  /** 命名倍率通道：boss 战 0.5 / 996 契约 1.3 / 天气 enemyRateMult */
  private rateMults = new Map<string, number>();
  /** 街区敌种权重覆盖（DISTRICTS.enemyWeightMult） */
  private enemyWeightMult: Record<string, number> = {};

  constructor(private rng: Rng) {}

  /** 临时停止刷怪到指定时刻（Boss 登场演出/清场用） */
  suppress(untilSec: number): void {
    this.suppressedUntil = Math.max(this.suppressedUntil, untilSec);
  }

  setRateMult(key: string, mult: number): void {
    if (mult === 1) this.rateMults.delete(key);
    else this.rateMults.set(key, mult);
  }

  setEnemyWeightMult(mult: Record<string, number>): void {
    this.enemyWeightMult = mult;
  }

  /** 词缀精英升格概率：1% → 4% 线性（spec §7.1） */
  eliteChance(tSec: number): number {
    const p = Math.min(1, Math.max(0, tSec / RUN_DURATION));
    return ELITE_CHANCE_START + (ELITE_CHANCE_END - ELITE_CHANCE_START) * p;
  }

  /** 每帧调用；返回本帧要生成的敌人 */
  update(tSec: number, dtSec: number, aliveCount: number, maxEnemies: number): SpawnRequest[] {
    for (const e of TIMELINE) {
      if (!this.fired.has(e) && tSec >= e.t) {
        this.fired.add(e);
        this.onEvent?.(e);
      }
    }

    const phase = this.currentPhase(tSec);
    if (phase.rate <= 0 || aliveCount >= maxEnemies || tSec < this.suppressedUntil) return [];

    let rate = phase.rate;
    for (const m of this.rateMults.values()) rate *= m;
    this.spawnDebt += rate * dtSec;

    const out: SpawnRequest[] = [];
    while (this.spawnDebt >= 1) {
      this.spawnDebt -= 1;
      const type = this.pickType(phase.weights);
      // 海鸥不升格精英（叼金币 AI 与词缀行为冲突）
      const affixId =
        type !== 'seagull' && this.rng.chance(this.eliteChance(tSec))
          ? this.rng.pick(AFFIXES).id
          : null;
      out.push({ type, affixId });
    }
    return out;
  }

  private currentPhase(tSec: number) {
    let cur = SPAWN_PHASES[0];
    for (const p of SPAWN_PHASES) {
      if (tSec >= p.t) cur = p;
      else break;
    }
    return cur;
  }

  private pickType(weights: Record<string, number>): string {
    const entries = Object.entries(weights).map(
      ([type, w]) => [type, w * (this.enemyWeightMult[type] ?? 1)] as const,
    );
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let roll = this.rng.next() * total;
    for (const [type, w] of entries) {
      roll -= w;
      if (roll <= 0) return type;
    }
    return entries[entries.length - 1][0];
  }
}
