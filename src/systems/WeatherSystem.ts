import type { Rng } from '../core/rng';
import { WEATHERS, WEATHER_BY_ID, type WeatherDef } from '../data/weather';

/**
 * 天气系统（spec §3.5）：开局掷一条（seeded）；未解锁（settings.weatherUnlocked=false）固定阴天。
 * 一日四季：每 rerollMinutes 分钟重掷一次"小天气"（从非一日四季池里抽）。
 * 效果读数全部经 effects() 汇总——GameScene 只消费数值不做判定。
 */
export class WeatherSystem {
  /** 本局主天气 */
  readonly rolled: WeatherDef;
  /** 当前生效天气（一日四季时为子天气） */
  private current: WeatherDef;
  private nextRerollAt = Infinity;

  constructor(
    private rng: Rng,
    weatherUnlocked: boolean,
  ) {
    this.rolled = weatherUnlocked ? this.rng.pick(WEATHERS) : WEATHER_BY_ID.get('overcast')!;
    this.current = this.rolled;
    if (this.rolled.effects.rerollMinutes) {
      this.current = this.pickSub();
      this.nextRerollAt = this.rolled.effects.rerollMinutes * 60;
    }
  }

  /** 每帧推进；返回 true = 刚发生了小天气重掷（HUD 播报用） */
  update(now: number): boolean {
    if (now < this.nextRerollAt) return false;
    this.nextRerollAt = now + (this.rolled.effects.rerollMinutes ?? 3) * 60;
    this.current = this.pickSub();
    return true;
  }

  get active(): WeatherDef {
    return this.current;
  }

  effects(): WeatherDef['effects'] {
    return this.current.effects;
  }

  private pickSub(): WeatherDef {
    return this.rng.pick(WEATHERS.filter((w) => !w.effects.rerollMinutes));
  }
}
