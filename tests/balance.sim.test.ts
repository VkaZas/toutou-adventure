import { describe, it, expect } from 'vitest';
import {
  ENEMIES, hpScale, atkScale, ELITE_CHANCE_START, ELITE_CHANCE_END,
} from '../src/data/enemies';
import { BLESSING_BY_ID } from '../src/data/blessings';
import { UPGRADE_BY_ID } from '../src/data/upgrades';
import { SPAWN_PHASES, RUN_DURATION, xpForLevel } from '../src/data/waves';
import { BOSS_BY_ID } from '../src/data/bosses';
import { TEA_SHOPS, PURCHASE_CD, TAKEOUT_MULT, GOLD_CARRY_PCT } from '../src/data/teaMenus';
import { SHOP_ITEMS } from '../src/data/shop';
import { PIPETTE_DAMAGE, PIPETTE_INTERVAL } from '../src/systems/WeaponSystem';
import { computeStats } from '../src/scenes/game/PlayerStats';
import { defaultSave } from '../src/meta/save';

/**
 * 数值回归护栏（spec §9，Task 18）。
 *
 * 模型常数标定自浏览器泵帧机器人实测（2026-07，science/boar/contract 三构筑共 10+ 局）：
 * - 标准击杀率 KILL_SHARE：机器人实测 0.44（弱 roll 运动系）~ 0.87（科研真空流），取 0.60
 * - 标准拾取率 PICKUP_EFF：磁吸 130px 下实测 0.60~0.97，风筝走位标准取 0.70
 * - Boss 战 DPS 有效系数：机器人 Boss 战实测（Joanna 23.8~154s 等）反推的技能命中率/增益乘区
 * 改 data 表导致这里红掉 = 平衡回归；先重跑机器人核对体感再动模型常数。
 */

// ─── 实测标定常数 ───
const KILL_SHARE = 0.6;
const PICKUP_EFF = 0.7;
const EARLY_PICKUP_EFF = 0.65; // 前 6 分钟构筑未成型（无聚类/拾取卡）

function mag(id: string, level: number, rarity: 0 | 1 | 2): number {
  const def = BLESSING_BY_ID.get(id) ?? UPGRADE_BY_ID.get(id);
  if (!def) throw new Error(`unknown blessing ${id}`);
  return def.levelValues[level - 1] * def.rarityScale[rarity];
}

// ─── 刷怪/击杀/掉落静态模型 ───

function phaseAt(t: number) {
  let cur = SPAWN_PHASES[0];
  for (const p of SPAWN_PHASES) {
    if (t >= p.t) cur = p;
    else break;
  }
  return cur;
}

/** 时段平均每杀掉落（xp / gold），按权重加权（裂出的小火鸡并入权重） */
function dropPerKill(t: number): { xp: number; gold: number } {
  const p = phaseAt(t);
  let wSum = 0;
  let xp = 0;
  let gold = 0;
  for (const [id, w0] of Object.entries(p.weights)) {
    const def = ENEMIES[id];
    let w = w0;
    if (id === 'movingBox') w = w0 * 3; // 箱子本体 + 2 只小火鸡按 3 杀近似
    const childXp = id === 'movingBox' ? (def.xp + 2 * ENEMIES.turkeySmall.xp) / 3 : def.xp;
    const childGold = id === 'movingBox' ? (def.gold + 2 * ENEMIES.turkeySmall.gold) / 3 : def.gold;
    wSum += w;
    xp += w * childXp;
    // killEnemy：EnemyDef.gold 基础掉落 + goldChance 的 3 金彩蛋
    gold += w * (childGold + def.goldChance * 3);
  }
  const elite = ELITE_CHANCE_START + (ELITE_CHANCE_END - ELITE_CHANCE_START) * Math.min(1, t / RUN_DURATION);
  return { xp: xp / wSum, gold: gold / wSum + elite * 15 };
}

/** 全程经济积分：Boss 战刷怪 -50% 按每场 ~70s × 3 场近似 */
function runEconomy(untilSec: number, pickup: number): { xp: number; gold: number; kills: number } {
  let xp = 0;
  let gold = 0;
  let kills = 0;
  const bossSuppressed = new Set<number>();
  for (const bell of [180, 360, 540]) {
    for (let t = bell; t < bell + 70; t++) bossSuppressed.add(t);
  }
  for (let t = 0; t < untilSec; t++) {
    const p = phaseAt(t);
    if (p.rate <= 0) continue;
    const total = Object.values(p.weights).reduce((s, w) => s + w, 0);
    const boxShare = (p.weights.movingBox ?? 0) / (total || 1);
    let rate = p.rate * (1 + boxShare * 2);
    if (bossSuppressed.has(t)) rate *= 0.5;
    const killRate = rate * KILL_SHARE;
    const d = dropPerKill(t);
    kills += killRate;
    xp += killRate * d.xp * pickup;
    gold += killRate * d.gold * pickup;
  }
  return { xp, gold, kills };
}

function levelsFromXp(totalXp: number): number {
  let level = 1;
  let spent = 0;
  while (spent + xpForLevel(level) <= totalXp && level < 40) {
    spent += xpForLevel(level);
    level++;
  }
  return level;
}

// ─── 标准构筑 Boss 战 DPS 模型（科研主轴 + 通用卡，实测中位 roll）───
// 有效系数：扇形/朝向类命中率 0.6，火山图对 Boss 群命中 0.8，引爆链 0.6；
// 乘区：差异表达（marked）、蛋白粉、韧性破防窗口均摊 ×1.15、奶茶 buff 均摊 ×1.08。
function standardBossDps(bellSec: number): number {
  const pipette = PIPETTE_DAMAGE / PIPETTE_INTERVAL;
  const postureWindow = 1.15;
  const teaAvg = 1.08;
  if (bellSec <= 180) {
    // 3:00 标准 L8：测序 L2 普通 + 火山图 L2 稀有 + 差异表达 L1 + 蛋白粉 L2 普通
    const scan = (mag('scSeq', 2, 0) / 3.0) * 0.6;
    const volcano = (mag('volcanoPlot', 2, 1) / 2.8) * 0.8;
    const detonate = ((mag('scSeq', 2, 0) * 2.2) / 2.8) * 0.6;
    const atk = 1 + mag('attrAtk', 2, 0);
    return (pipette + scan + volcano + detonate) * mag('diffExpr', 1, 0) * atk * postureWindow * teaAvg;
  }
  if (bellSec <= 360) {
    // 6:00 标准 L13：火山图 L3 稀有 + 测序 L3 + CyTOF L2 + 差异表达 L2 + 蛋白粉 L3 稀有
    const scan = (mag('scSeq', 3, 0) / 3.0) * 0.6;
    const volcano = (mag('volcanoPlot', 3, 1) / 2.8) * 0.8;
    const detonate = ((mag('scSeq', 3, 0) * 2.2) / 2.8) * 0.6;
    const cytof = (mag('cytof', 2, 0) / 2.2) * 0.5; // 多通道对单体部分命中
    const atk = 1 + mag('attrAtk', 3, 1);
    return (pipette + scan + volcano + detonate + cytof) * mag('diffExpr', 2, 0) * atk * postureWindow * teaAvg;
  }
  if (bellSec <= 540) {
    // 9:00 标准 L16：升阶双尾检验（echo ×1.7）+ 满差异表达 + 暴击卡 + 冷却卡
    const cd = 1 - mag('attrCooldown', 3, 0);
    const scan = (mag('scSeq', 3, 1) / (3.0 * cd)) * 0.6;
    const volcanoBase = mag('volcanoTwoTail', 1, 0) * 1.7; // 回响 0.7 折算
    const volcano = (volcanoBase / (2.8 * cd)) * 0.8;
    const detonate = ((mag('scSeq', 3, 1) * 2.2) / (2.8 * cd)) * 0.6;
    const cytof = (mag('cytof', 3, 1) / (2.2 * cd)) * 0.5;
    const atk = 1 + mag('attrAtk', 4, 1);
    const crit = 1 + mag('attrCrit', 3, 0) * 0.5; // 暴伤 1.5 折算期望
    return (pipette / cd + scan + volcano + detonate + cytof) * mag('diffExpr', 3, 0) * atk * crit * postureWindow * teaAvg;
  }
  // 12:00 终局 L18-19：传奇 RStudio 全家桶 + 群体引爆对 Boss+侍从回流 + 遗物/契约成型
  const cd = 1 - mag('attrCooldown', 4, 1);
  const scan = (mag('scSeq', 3, 2) / (3.0 * cd)) * 0.65;
  const volcanoBase = mag('volcanoTwoTail', 1, 0) * 1.7;
  const volcano = (volcanoBase / (2.8 * cd)) * 0.85;
  const detonate = ((mag('scSeq', 3, 2) * 2.2) / (2.8 * cd)) * 0.7;
  const cytof = (mag('cytof', 3, 2) / (2.2 * cd)) * 0.5;
  const suite = mag('rstudioSuite', 1, 1) / 25 + 3; // 全家桶三连均摊
  const atk = 1 + mag('attrAtk', 5, 1);
  const crit = 1 + mag('attrCrit', 4, 1) * 0.5;
  return (pipette / cd + scan + volcano + detonate + cytof + suite) * mag('diffExpr', 3, 0) * atk * crit * postureWindow * teaAvg * 1.1; // 遗物层
}

describe('balance guards (§9)', () => {
  // ── 经济：分钟收入 / 一局总获得 ──

  it('gold income: first 6 minutes averages 40-60/min for a standard run', () => {
    const eco = runEconomy(360, EARLY_PICKUP_EFF);
    const perMin = eco.gold / 6;
    expect(perMin).toBeGreaterThanOrEqual(40);
    expect(perMin).toBeLessThanOrEqual(60);
  });

  it('gold income rises over time (late-half minute income > early-half)', () => {
    const early = runEconomy(360, PICKUP_EFF).gold / 6;
    const full = runEconomy(RUN_DURATION, PICKUP_EFF).gold;
    const late = (full - runEconomy(360, PICKUP_EFF).gold) / 6;
    expect(late).toBeGreaterThan(early);
  });

  it('full-run gold total lands in 600-900 for a standard run', () => {
    const eco = runEconomy(RUN_DURATION, PICKUP_EFF);
    expect(eco.gold).toBeGreaterThanOrEqual(600);
    expect(eco.gold).toBeLessThanOrEqual(900);
  });

  it('carry-home keeps shop progression at 5-12 runs (casual macro pacing)', () => {
    const totalShopCost = SHOP_ITEMS.reduce((s, i) => s + i.costs.reduce((a, b) => a + b, 0), 0);
    const carryPerRun = runEconomy(RUN_DURATION, PICKUP_EFF).gold * GOLD_CARRY_PCT;
    const runsToMax = totalShopCost / carryPerRun;
    expect(runsToMax).toBeGreaterThanOrEqual(5);
    expect(runsToMax).toBeLessThanOrEqual(12);
  });

  // ── 升级曲线 ──

  it('first level-up requires <= 9 xp (fast first blessing)', () => {
    expect(xpForLevel(1)).toBeLessThanOrEqual(9);
  });

  it('xp economy: a standard full run lands at level 16-19', () => {
    const eco = runEconomy(RUN_DURATION, PICKUP_EFF);
    const level = levelsFromXp(eco.xp);
    expect(level).toBeGreaterThanOrEqual(16);
    expect(level).toBeLessThanOrEqual(19);
  });

  it('magnet radius >= 120px (kiting must not orphan the xp economy)', () => {
    const stats = computeStats(defaultSave(), [], []);
    expect(stats.pickupRadius).toBeGreaterThanOrEqual(120);
  });

  // ── 奶茶经济 ──

  it('tea menu prices: normal 60-90, signature 120, dunkin free', () => {
    for (const shop of TEA_SHOPS) {
      for (const item of shop.menu) {
        if (item.free) {
          expect(item.price).toBe(0);
        } else if (item.signature) {
          expect(item.price).toBe(120);
        } else {
          expect(item.price).toBeGreaterThanOrEqual(60);
          expect(item.price).toBeLessThanOrEqual(90);
        }
      }
    }
    expect(TAKEOUT_MULT).toBeCloseTo(1.3);
    expect(PURCHASE_CD).toBe(45);
  });

  it('one normal cup costs 1-2 minutes of standard income (meaningful choice)', () => {
    const incomePerMin = runEconomy(RUN_DURATION, PICKUP_EFF).gold / (RUN_DURATION / 60);
    const prices = TEA_SHOPS.flatMap((s) => s.menu.filter((m) => !m.free && !m.signature).map((m) => m.price));
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
    expect(avgPrice / incomePerMin).toBeGreaterThanOrEqual(1);
    expect(avgPrice / incomePerMin).toBeLessThanOrEqual(2);
  });

  // ── 四 Boss 战时长 40-90s（标准构筑 DPS 推算，HP 数据档）──

  it.each([
    ['joanna', 180],
    ['dave', 360],
    ['giuseppe', 540],
    ['bigBoss', 720],
  ])('%s fight lasts 40-90s for the standard build', (id, bell) => {
    const boss = BOSS_BY_ID.get(id)!;
    const dps = standardBossDps(bell);
    const killTime = boss.hp / dps;
    expect(killTime).toBeGreaterThanOrEqual(40);
    expect(killTime).toBeLessThanOrEqual(90);
  });

  it('boss atk ladder stays survivable: 2 hits never one-cycle a shop-armored casual', () => {
    // 休闲玩家档：瑜伽垫 L2（+20HP）+ 护膝 L1（护甲 2）；终 Boss 允许 3 击线（威胁感）
    const save = defaultSave();
    save.shopLevels = { maxHp: 2, armor: 1 };
    const stats = computeStats(save, [], []);
    for (const id of ['joanna', 'dave', 'giuseppe', 'bigBoss']) {
      const boss = BOSS_BY_ID.get(id)!;
      const hit = boss.atk * atkScale(boss.bellTime) - stats.armor;
      expect(hit * 2).toBeLessThan(stats.maxHp);
    }
  });

  // ── 裸头头（含冲刺）伤害账：活过 6:00 ──

  it('naked toutou with dash survives past 6:00 on the damage budget', () => {
    // 风筝接触模型（机器人实测标定）：接触命中率随密度线性上升 0.5 → 2.5 次/分钟，
    // 冲刺 2 充能 + 完美闪避把可躲窗口再压 ~20%（只按 hits×0.8 计）
    const stats = computeStats(defaultSave(), [], []);
    let damage = 0;
    for (let m = 0; m < 6; m++) {
      const t = m * 60 + 30;
      const hitsPerMin = (0.5 + m * 0.4) * 0.8;
      const p = phaseAt(t);
      const wSum = Object.values(p.weights).reduce((s, w) => s + w, 0);
      const avgAtk = Object.entries(p.weights).reduce((s, [id, w]) => s + ENEMIES[id].atk * w, 0) / (wSum || 1);
      damage += hitsPerMin * avgAtk * atkScale(t);
    }
    expect(damage).toBeLessThan(stats.maxHp * 0.9);
  });

  it('naked pipette clears the opening influx (first-minute inflow)', () => {
    const nakedDps = PIPETTE_DAMAGE / PIPETTE_INTERVAL;
    const inflow0 = SPAWN_PHASES[0].rate * ENEMIES.turkeySmall.hp * hpScale(45);
    expect(nakedDps).toBeGreaterThan(inflow0);
  });

  // ── 标记引爆流后期 ≥ 前作火神流 ×1.2 ──

  it('late mark-detonate farm DPS >= 1.2x grim-harvest fire build', () => {
    // 前作火神流后期单体 DPS（vkazas tests/balance.sim.test.ts 同款推算）：
    // (火球 L3 史诗 83.6/1.8 + 镰刀 20/0.95) × 1.35 × 1.6 × 1.5 ≈ 219
    const GRIM_FIRE_LATE_DPS = 219;
    // 本作后期对 8 只标记群：火山图 L3 稀有 + 引爆链 + 差异表达 L3 + 蛋白粉 L4 稀有
    const group = 8;
    const volcano = (mag('volcanoPlot', 3, 1) / 2.8) * group;
    const detonate = ((mag('scSeq', 3, 1) * 2.2) / 2.8) * group * 0.6;
    const farmDps = (volcano + detonate) * mag('diffExpr', 3, 0) * (1 + mag('attrAtk', 4, 1));
    expect(farmDps).toBeGreaterThanOrEqual(GRIM_FIRE_LATE_DPS * 1.2);
  });

  // ── 小 Dave 单盾循环 ≤ 40% 血量 ──

  it('one shield cycle deals <= 40% of Dave HP (mechanics must matter)', () => {
    const dave = BOSS_BY_ID.get('dave')!;
    const shield = dave.moves.find((m) => m.key === 'achievement_shield')!;
    const dps = standardBossDps(360);
    // 一轮：盾内 10s（减伤 dmgReduction）+ 破盾返还（封顶 18%）+ 眩晕窗口全额
    const inShield = dps * (1 - shield.params.dmgReduction) * 10;
    const breakReturn = dave.hp * shield.params.breakReturnCapPct;
    const stunBurst = dps * shield.params.stunSec * 1.5; // 破防乘区
    const cycle = inShield + breakReturn + stunBurst;
    expect(cycle / dave.hp).toBeLessThanOrEqual(0.4);
  });

  // ── 敌人曲线锚点（沿用前作调优版的回归锚）──

  it('hp/atk growth anchors: gentle before 4:30, steep after', () => {
    expect(hpScale(90)).toBeCloseTo(1.15, 2);
    expect(hpScale(360) / hpScale(270)).toBeGreaterThan(1.2); // 4:30 后转陡
    expect(atkScale(720)).toBeLessThan(1.9); // 攻击成长封顶体感（12 分钟 <×1.9）
  });

  it('early turkey dies within 2 pipette hits', () => {
    expect(ENEMIES.turkeySmall.hp).toBeLessThanOrEqual(PIPETTE_DAMAGE * 2);
  });
});
