import { Rng } from '../../core/rng';
import { WEATHERS, WEATHER_BY_ID, type WeatherDef } from '../../data/weather';

// 出门天气预报（Task 16：出门按钮的当日天气横幅）+ 每日挑战种子。
// 纯逻辑模块（无 Phaser 依赖），可无头测试。

/**
 * 预演某个种子开局会掷出的主天气。
 * ⚠ 与 GameScene.create 的 rng 消耗顺序耦合：
 *   1. director 消耗 `rng.next()` 一次
 *   2. weather 用 `new Rng(`${rng.next()}|weather`)`，构造时 `pick(WEATHERS)` 一次
 * 若 GameScene 系统构造顺序变动，需同步此处（浏览器泵帧实测校验横幅与局内一致）。
 */
export function forecastWeather(seed: string, weatherUnlocked: boolean): WeatherDef {
  if (!weatherUnlocked) return WEATHER_BY_ID.get('overcast')!;
  const r = new Rng(seed);
  r.next(); // SpawnDirector 的种子消耗
  const wr = new Rng(`${r.next()}|weather`);
  return wr.pick(WEATHERS);
}

/** 每日挑战种子（spec §8.7：日期种子 + 个人最佳） */
export function dailySeed(date = new Date()): string {
  return `daily-${date.toISOString().slice(0, 10)}`;
}

/** 出门种子：8 位小写字母数字（与 core/rng randomSeedString 同风格；发生在局前允许 Math.random） */
export function rollRunSeed(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
