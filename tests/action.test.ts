import { describe, it, expect } from 'vitest';
import { DashSystem } from '../src/systems/DashSystem';
import { ComboSystem, COMBO_WINDOW } from '../src/systems/ComboSystem';
import { PostureSystem, POSTURE_BREAK_STUN, BROKEN_DURATION } from '../src/systems/PostureSystem';

describe('DashSystem', () => {
  it('consumes charges and recharges on schedule', () => {
    const d = new DashSystem();
    expect(d.tryDash(0)).toBe(true);
    expect(d.tryDash(0.5)).toBe(true);
    expect(d.tryDash(1)).toBe(false); // 空了
    d.update(3.9);
    expect(d.currentCharges).toBe(0);
    d.update(4.1); // 第一次回充（0s 消耗时定的 4s）
    expect(d.currentCharges).toBe(1);
    d.update(8.2);
    expect(d.currentCharges).toBe(2);
  });

  it('invuln window is 0.25s', () => {
    const d = new DashSystem();
    d.tryDash(10);
    expect(d.isInvuln(10.2)).toBe(true);
    expect(d.isInvuln(10.3)).toBe(false);
  });

  it('perfect dodge triggers at most once per dash', () => {
    const d = new DashSystem();
    d.tryDash(0);
    expect(d.onOverlapDuringInvuln(0.1)).toBe('perfect_dodge');
    expect(d.onOverlapDuringInvuln(0.15)).toBeNull();
    d.tryDash(1);
    expect(d.onOverlapDuringInvuln(1.1)).toBe('perfect_dodge');
    // 窗口外无效
    d.tryDash(5);
    expect(d.onOverlapDuringInvuln(5.5)).toBeNull();
  });

  it('addMaxCharge expands pool', () => {
    const d = new DashSystem();
    d.addMaxCharge(1);
    expect(d.tryDash(0)).toBe(true);
    expect(d.tryDash(0.1)).toBe(true);
    expect(d.tryDash(0.2)).toBe(true);
    expect(d.tryDash(0.3)).toBe(false);
  });
});

describe('ComboSystem', () => {
  it('reaches tiers and reports each once', () => {
    const c = new ComboSystem();
    let tiers: number[] = [];
    for (let i = 0; i < 60; i++) {
      const t = c.onKill(i * 0.1);
      if (t) tiers.push(t);
    }
    expect(tiers).toEqual([25, 50]);
  });

  it('window expiry resets count', () => {
    const c = new ComboSystem();
    c.onKill(0);
    c.onKill(0.5);
    expect(c.count).toBe(2);
    c.onKill(0.5 + COMBO_WINDOW + 0.1);
    expect(c.count).toBe(1);
  });

  it('hurt halves count and re-opens tier', () => {
    const c = new ComboSystem();
    for (let i = 0; i < 30; i++) c.onKill(i * 0.05);
    expect(c.count).toBe(30);
    c.onHurt();
    expect(c.count).toBe(15);
    // 再杀 10 只重新过 25 档，应再次触发
    let again = null;
    for (let i = 0; i < 10; i++) again = c.onKill(2 + i * 0.05) ?? again;
    expect(again).toBe(25);
  });

  it('tierBonus scales with reached tiers', () => {
    const c = new ComboSystem();
    for (let i = 0; i < 50; i++) c.onKill(i * 0.04);
    expect(c.tierBonus().pickupPct).toBeCloseTo(0.2);
  });
});

describe('PostureSystem', () => {
  it('breaks at max and stuns', () => {
    const p = new PostureSystem();
    p.register(1, 100);
    expect(p.addPosture(1, 60, 0)).toBeNull();
    expect(p.addPosture(1, 50, 1)).toBe('break');
    expect(p.isStunned(1, 1 + POSTURE_BREAK_STUN - 0.1)).toBe(true);
    expect(p.isStunned(1, 1 + POSTURE_BREAK_STUN + 0.1)).toBe(false);
  });

  it('no accumulation during stun+broken window', () => {
    const p = new PostureSystem();
    p.register(1, 100);
    p.addPosture(1, 100, 0); // break at t=0
    expect(p.addPosture(1, 100, 1)).toBeNull(); // 眩晕中
    expect(p.addPosture(1, 100, POSTURE_BREAK_STUN + BROKEN_DURATION - 0.5)).toBeNull(); // 破绽期
    expect(p.addPosture(1, 100, POSTURE_BREAK_STUN + BROKEN_DURATION + 0.5)).toBe('break'); // 恢复后可再破
  });

  it('ratio reads for HUD and release cleans up', () => {
    const p = new PostureSystem();
    p.register(9, 200);
    p.addPosture(9, 50, 0);
    expect(p.ratio(9)).toBeCloseTo(0.25);
    p.release(9);
    expect(p.ratio(9)).toBe(0);
  });
});
