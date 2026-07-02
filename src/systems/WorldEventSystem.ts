import type { Rng } from '../core/rng';
import { WORLD_EVENTS, type WorldEventDef } from '../data/worldEvents';

/**
 * 世界事件调度（spec §3.4）：演出型事件模板，v1 只启用 Storrowed!。
 * 每个 enabled 事件在 [minTime, minTime+240] 内 seeded 掷一个触发时刻；
 * update 返回本帧应触发的事件（限次由本系统扣账），演出由 GameScene 落地。
 */
export class WorldEventSystem {
  private schedule: { def: WorldEventDef; at: number; firedCount: number }[] = [];

  constructor(rng: Rng) {
    for (const def of WORLD_EVENTS) {
      if (!def.enabled) continue;
      this.schedule.push({ def, at: def.minTime + rng.between(0, 240), firedCount: 0 });
    }
  }

  update(now: number): WorldEventDef[] {
    const out: WorldEventDef[] = [];
    for (const s of this.schedule) {
      if (s.firedCount >= s.def.maxPerRun || now < s.at) continue;
      s.firedCount++;
      out.push(s.def);
    }
    return out;
  }
}
